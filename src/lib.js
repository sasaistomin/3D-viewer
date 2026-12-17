// Тяжёлые декодеры лежат рядом со страницей и грузятся только когда нужны.
export const progress = { fn: null };
const cache = new Map();
export function lib(name) {
  if (!cache.has(name)) {
    const p = (async () => {
      if (location.protocol === 'file:') {   // страница открыта двойным щелчком: fetch запрещён, берём копию в виде скрипта
        progress.fn?.('Загружаю декодер');
        await new Promise((ok, no) => { const t = document.createElement('script'); t.src = 'lib-offline/' + name + '.js'; t.onload = ok; t.onerror = () => no(new Error('Не найден модуль ' + name + ' в папке lib-offline.')); document.head.append(t); });
        const b = atob(window.LIB[name]), u = new Uint8Array(b.length); delete window.LIB[name];
        for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i);
        return u.buffer;
      }
      const r = await realFetch('lib/' + name);
      if (!r.ok) throw new Error('Не загрузился модуль ' + name + '. Проверьте интернет и попробуйте ещё раз.');
      const rd = r.body.getReader(), parts = []; let n = 0;
      for (;;) {
        const { done, value } = await rd.read();
        if (done) break;
        parts.push(value); n += value.length;
        if (n > 3e5) progress.fn?.(`Загружаю декодер: ${(n / 1e6).toFixed(1)} МБ`);
      }
      return new Blob(parts).arrayBuffer();
    })();
    cache.set(name, p); p.catch(() => cache.delete(name));
  }
  return cache.get(name);
}

// fetch() для blob:, data: и lib/ обслуживаем из памяти: политика страницы может его запрещать.
const realFetch = window.fetch.bind(window);
export const blobs = new Map();
const mk = URL.createObjectURL.bind(URL);
URL.createObjectURL = b => { const u = mk(b); if (b instanceof Blob) blobs.set(u, b); return u; };
const rv = URL.revokeObjectURL.bind(URL);
URL.revokeObjectURL = u => { blobs.delete(u); rv(u); };
window.fetch = async (req, init) => {
  const u = typeof req === 'string' ? req : req.url || String(req);
  if (blobs.has(u)) return new Response(blobs.get(u));
  const l = /(?:^|\/)lib\/([\w.-]+)$/.exec(u);
  if (l) return new Response(await lib(l[1]));
  if (u.startsWith('data:')) {
    const c = u.indexOf(','), head = u.slice(5, c), body = decodeURIComponent(u.slice(c + 1));
    const type = head.split(';')[0];
    return new Response(/;base64/i.test(head) ? Uint8Array.from(atob(body), x => x.charCodeAt(0)) : body, { headers: type ? { 'content-type': type } : {} });
  }
  return realFetch(req, init);
};

// Конвертеры STEP, IFC и assimp работают в отдельном потоке, чтобы страница не замирала.
const dec = new TextDecoder();
export async function runWorker(js, wasm, body, msg, transfer = []) {
  const [j, w] = await Promise.all([lib(js), lib(wasm)]);
  progress.fn?.('Читаю модель');
  const src = `let W;self.fetch=async()=>new Response(W,{headers:{"content-type":"application/wasm"}});\n${dec.decode(j)}\n;onmessage=async e=>{W=e.data.wasm;try{const t=[];const r=await(${body})(e.data.msg,t);postMessage({r},t)}catch(x){postMessage({err:String(x&&x.message||x)})}}`;
  const url = URL.createObjectURL(new Blob([src], { type: 'text/javascript' })), wk = new Worker(url);
  try {
    return await new Promise((ok, no) => {
      wk.onmessage = e => e.data.err ? no(new Error(e.data.err)) : ok(e.data.r);
      wk.onerror = e => no(new Error(e.message || 'Сбой декодера'));
      wk.postMessage({ wasm: w, msg }, transfer);
    });
  } finally { wk.terminate(); URL.revokeObjectURL(url); }
}
