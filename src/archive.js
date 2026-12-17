import { gunzipSync } from 'fflate';
import { Archive } from 'libarchive.js';
import { lib } from './lib.js';

export const ARCH = new Set(['zip', 'rar', '7z', 'tar', 'gz', 'tgz', 'bz2', 'tbz2', 'xz', 'txz', 'cbz']);
export const extOf = p => { const m = /\.([^./\\]+)$/.exec(p); return m ? m[1].toLowerCase() : ''; };
const LIMIT = 3e9;                       // общий предел распакованных данных
const junk = p => /(^|\/)(__MACOSX|\.DS_Store|Thumbs\.db|\.git)(\/|$)|(^|\/)\._/.test(p);
const clean = p => p.replace(/\\/g, '/').split('/').filter(s => s && s !== '.' && s !== '..').join('/');

function zipName(bytes, utf8) {
  if (!utf8) { try { return new TextDecoder('utf-8', { fatal: true }).decode(bytes); } catch { return new TextDecoder('ibm866').decode(bytes); } }
  return new TextDecoder().decode(bytes);
}

// Обычный ZIP читаем сами, распаковывает встроенный в браузер DecompressionStream.
async function readZip(blob, left, tick) {
  const tail = new DataView(await blob.slice(Math.max(0, blob.size - 65557)).arrayBuffer());
  let e = tail.byteLength - 22;
  while (e >= 0 && tail.getUint32(e, true) !== 0x06054b50) e--;
  if (e < 0) return null;
  const n = tail.getUint16(e + 10, true), size = tail.getUint32(e + 12, true), off = tail.getUint32(e + 16, true);
  if (n === 0xffff || off === 0xffffffff) return null;   // ZIP64 отдаём libarchive
  const cd = new DataView(await blob.slice(off, off + size).arrayBuffer()), list = [];
  for (let p = 0, i = 0; i < n; i++) {
    if (p + 46 > cd.byteLength || cd.getUint32(p, true) !== 0x02014b50) return null;
    const flag = cd.getUint16(p + 8, true), method = cd.getUint16(p + 10, true);
    const csize = cd.getUint32(p + 20, true), usize = cd.getUint32(p + 24, true);
    const nl = cd.getUint16(p + 28, true), xl = cd.getUint16(p + 30, true), cl = cd.getUint16(p + 32, true), lo = cd.getUint32(p + 42, true);
    if (flag & 1 || (method !== 0 && method !== 8) || csize === 0xffffffff) return null;
    const path = zipName(new Uint8Array(cd.buffer, p + 46, nl), flag & 0x800).replace(/\\/g, '/');
    if (!path.endsWith('/')) list.push({ path, method, csize, usize, lo });
    p += 46 + nl + xl + cl;
  }
  const out = [];
  for (const [i, f] of list.entries()) {
    if (junk(f.path)) continue;
    if ((left.n -= f.usize) < 0) throw new Error('В архиве больше 3 ГБ данных, браузер столько не откроет.');
    tick(`Распаковываю ${i + 1} из ${list.length}`);
    const h = new DataView(await blob.slice(f.lo, f.lo + 30).arrayBuffer());
    if (h.byteLength < 30 || h.getUint32(0, true) !== 0x04034b50) return null;
    const s = f.lo + 30 + h.getUint16(26, true) + h.getUint16(28, true), raw = blob.slice(s, s + f.csize);
    const b = f.method ? await new Response(raw.stream().pipeThrough(new DecompressionStream('deflate-raw'))).blob() : raw;
    out.push({ path: clean(f.path), blob: b });
  }
  return out;
}

let archUrl;
async function worker() {
  if (!archUrl) {
    const [w, js] = await Promise.all([lib('libarchive.wasm'), lib('libarchive-worker.js')]);
    let s = ''; const u = new Uint8Array(w);
    for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode.apply(null, u.subarray(i, i + 32768));
    const pre = `{const W=Uint8Array.from(atob("${btoa(s)}"),c=>c.charCodeAt(0));self.fetch=async()=>new Response(W,{headers:{"content-type":"application/wasm"}})}\n`;
    const src = new TextDecoder().decode(js).replace('"__WASM__"', '"libarchive.wasm"');
    archUrl = URL.createObjectURL(new Blob([pre, src], { type: 'text/javascript' }));
  }
  return new Worker(archUrl);
}

async function readOther(file, left, tick, askPassword) {
  tick('Открываю архив');
  for (let pass = null, tries = 0; ; tries++) {
    const w = await worker();
    Archive.init({ getWorker: () => w });
    let a;
    try {
      a = await Promise.race([Archive.open(file), new Promise((_, no) => { w.onerror = () => no(Object.assign(new Error('Не запустился распаковщик этого архива. Попробуйте ZIP.'), { stop: 1 })); })]);
      if (pass === null && await a.hasEncryptedData()) {
        pass = await askPassword(false);
        if (pass === null) throw Object.assign(new Error('Архив закрыт паролем.'), { stop: 1 });
      }
      if (pass) await a.usePassword(pass);
      const sum = (await a.getFilesArray()).reduce((s, f) => s + (f.file.size || 0), 0);
      if ((left.n -= sum) < 0) throw Object.assign(new Error('В архиве больше 3 ГБ данных, браузер столько не откроет.'), { stop: 1 });
      tick('Распаковываю архив');
      await a.extractFiles();
      const arr = await a.getFilesArray();
      if (!arr.length) throw new Error('пусто');
      return arr.map(f => ({ path: clean(f.path + f.file.name), blob: f.file })).filter(f => !junk(f.path));
    } catch (err) {
      if (err.stop) throw err;
      if (pass === null) throw new Error('Архив повреждён или сжат способом, который я не умею читать.');
      pass = await askPassword(true);
      if (pass === null) throw new Error('Архив закрыт паролем.');
    } finally { w.terminate(); }
  }
}

export async function unpack(files, tick, askPassword, left = { n: LIMIT }, depth = 0) {
  const out = [];
  for (const f of files) {
    const ext = extOf(f.path);
    if (!ARCH.has(ext) || depth > 4) { out.push(f); continue; }
    const name = f.path.split('/').pop(), file = new File([f.blob], name);
    const dir = f.path.replace(/\.[^./]+$/, '');
    let inner;
    if (ext === 'gz' || ext === 'tgz') {
      const u = gunzipSync(new Uint8Array(await file.arrayBuffer()));
      inner = [{ path: ext === 'tgz' ? 'a.tar' : name.replace(/\.gz$/i, ''), blob: new Blob([u]) }];
    } else {
      inner = (ext === 'zip' || ext === 'cbz') ? await readZip(file, left, tick) : null;
      inner ||= await readOther(file, left, tick, askPassword);
    }
    inner.forEach(x => { x.path = dir + '/' + x.path; });
    out.push(...await unpack(inner, tick, askPassword, left, depth + 1));
  }
  return out;
}
