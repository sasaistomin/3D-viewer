import './lib.js';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { progress } from './lib.js';
import { unpack, extOf, ARCH } from './archive.js';
import { loadModel, isModel, isImage, rank, CLOSED, FORMATS } from './formats.js';
import { tug } from './tug.js';

const $ = i => document.getElementById(i), num = n => n.toLocaleString('ru-RU', { maximumFractionDigits: n < 10 ? 2 : n < 100 ? 1 : 0 });
const plural = (n, a, b, c) => `${num(n)} ${n % 10 === 1 && n % 100 !== 11 ? a : n % 10 > 1 && n % 10 < 5 && (n % 100 < 12 || n % 100 > 14) ? b : c}`;
const size = b => b > 1e6 ? num(b / 1e6) + ' МБ' : num(Math.max(1, Math.round(b / 1e3))) + ' КБ';
let pref = { mode: 'tex', bg: 0, floor: true, light: 1, sun: 45 };
try { Object.assign(pref, JSON.parse(localStorage.getItem('view3d') || '{}')); } catch { }
const save = () => { try { localStorage.setItem('view3d', JSON.stringify(pref)); } catch { } };

// ---------- сцена
const canvas = $('c'), stage = $('stage');
let renderer;
try { renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true }); }
catch (e) { $('name').textContent = 'Браузер не дал доступ к WebGL'; $('info').textContent = 'Включите аппаратное ускорение в настройках браузера или откройте страницу в другом.'; throw e; }
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.toneMapping = THREE.NeutralToneMapping;
const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(35, 1, .005, 100), orb = new OrbitControls(cam, canvas);
const pm = new THREE.PMREMGenerator(renderer); scene.environment = pm.fromScene(new RoomEnvironment(), .04).texture;
const sun = new THREE.DirectionalLight(0xffffff, 2); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.radius = 5; sun.shadow.bias = -.0004; sun.shadow.normalBias = .006;
Object.assign(sun.shadow.camera, { left: -1.6, right: 1.6, top: 1.6, bottom: -1.6, near: .1, far: 8 }); scene.add(sun);
const floor = new THREE.Mesh(new THREE.PlaneGeometry(40, 40), new THREE.ShadowMaterial({ opacity: .24, depthWrite: false })); floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; scene.add(floor);
const holder = new THREE.Group(), turn = new THREE.Group(); holder.add(turn); scene.add(holder);
orb.enableDamping = true; orb.dampingFactor = .09; orb.minDistance = .03; orb.maxDistance = 30; orb.autoRotateSpeed = 1.6; orb.zoomToCursor = true;

let dirty = 3, mixer = null, action = null, cur = null, playing = true, floorY = 0;
const redraw = (n = 3) => { dirty = Math.max(dirty, n); };
orb.addEventListener('change', () => redraw(2));
const timer = new THREE.Timer();
function frame(t) {
  requestAnimationFrame(frame); timer.update(t);
  const dt = Math.min(timer.getDelta(), .1);
  if (mixer && playing) { mixer.update(dt * +$('speed').value); $('seek').value = action.time / action.getClip().duration; redraw(1); }
  orb.update(dt);
  if (dirty <= 0) return;
  dirty--; floor.visible = pref.floor && cam.position.y > floorY;
  renderer.render(scene, cam);
}
const ro = new ResizeObserver(() => { const w = stage.clientWidth, h = stage.clientHeight; if (!w || !h) return; renderer.setSize(w, h, false); cam.aspect = w / h; cam.setViewOffset(w, h, 0, Math.min(24, h * .05), w, h); redraw(); });
ro.observe(stage);

// ---------- камера
const DIR = { home: [.75, .42, 1], front: [0, 0, 1], side: [1, 0, 0], top: [0, 1, .0001] };
let reach = 1;
function view(k = 'home') {
  const half = THREE.MathUtils.degToRad(cam.fov / 2), fit = Math.min(half, Math.atan(Math.tan(half) * cam.aspect));
  orb.target.set(0, 0, 0); cam.position.set(...DIR[k]).normalize().multiplyScalar(reach * 1.16 / Math.sin(fit));
  orb.update(); redraw();
}
function place() {                       // приводим любую модель к одному масштабу
  holder.scale.setScalar(1); holder.position.set(0, 0, 0); scene.updateMatrixWorld(true);
  const b = new THREE.Box3();
  if (cur.bones) {                       // скелет: рамка по всему движению
    const mx = new THREE.AnimationMixer(cur.root), a = cur.clips[0] && mx.clipAction(cur.clips[0]).play(), v = new THREE.Vector3();
    for (let i = 0; i < (a ? 16 : 1); i++) { if (a) mx.setTime(cur.clips[0].duration * i / 16); scene.updateMatrixWorld(true); cur.bones.traverse(o => b.expandByPoint(o.getWorldPosition(v))); }
    mx.stopAllAction();
  } else if (cur.trim) {                 // G-code: не даём стартовым линиям раздуть рамку
    const A = [[], [], []], v = new THREE.Vector3();
    holder.traverse(o => { const p = o.geometry?.attributes.position; if (p) for (let i = 0, k = Math.ceil(p.count / 60000); i < p.count; i += k) { v.fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld); A[0].push(v.x); A[1].push(v.y); A[2].push(v.z); } });
    A.forEach(l => l.sort((x, y) => x - y)); const q = f => new THREE.Vector3(...A.map(l => l[Math.floor((l.length - 1) * f)])); b.set(q(.004), q(.996));
  }
  else b.setFromObject(holder, cur.tris < 4e5);
  const c = b.getCenter(new THREE.Vector3()), s = b.getSize(new THREE.Vector3()), k = 2 / (s.length() || 1);
  if (!isFinite(k)) throw new Error('Координаты модели повреждены.');
  holder.scale.setScalar(k); holder.position.copy(c).multiplyScalar(-k); floorY = -s.y * k / 2; floor.position.y = floorY - .002;
  reach = 1; cur.dim = s; stats(); redraw();
}

// ---------- режимы отображения
const clay = new THREE.MeshStandardMaterial({ color: 0xd9d2c4, roughness: .85, side: THREE.DoubleSide });
const norm = new THREE.MeshNormalMaterial({ side: THREE.DoubleSide });
const wire = new THREE.MeshBasicMaterial({ color: 0x0d2230, wireframe: true });
const BG = [['Небо', null], ['Белый', '#ffffff'], ['Серый', '#8d9499'], ['Песок', '#ead9bd'], ['Графит', '#23282b'], ['Чёрный', '#000000']];
function mode() {
  const over = { clay, norm, wire }[pref.mode];
  cur?.root.traverse(o => { if (!o.isMesh) return; o.userData.mat0 ||= o.material; o.material = over ? (Array.isArray(o.userData.mat0) ? o.userData.mat0.map(() => over) : over) : o.userData.mat0; });
  document.querySelectorAll('#modes button').forEach(b => b.setAttribute('aria-pressed', b.dataset.m === pref.mode)); redraw();
}
function look() {
  const v = BG[pref.bg]?.[1]; stage.style.background = v || 'var(--bg)';
  const [r, g, b] = getComputedStyle(stage).backgroundColor.match(/[\d.]+/g).map(Number), dark = r * .3 + g * .59 + b * .11 < 120;
  stage.style.setProperty('--on', dark ? '#f1f7fa' : '#0d2230'); wire.color.set(dark ? 0xcfe6f0 : 0x0d2230); floor.material.opacity = dark ? .5 : .24;
  document.querySelectorAll('#bgs button').forEach((b, i) => b.setAttribute('aria-pressed', i === pref.bg));
  $('floor').setAttribute('aria-pressed', pref.floor); $('light').value = pref.light; $('sun').value = pref.sun;
  scene.environmentIntensity = .5 * pref.light; sun.intensity = 1.9 * pref.light;
  const a = THREE.MathUtils.degToRad(pref.sun); sun.position.set(Math.sin(a) * 2, 3, Math.cos(a) * 2); redraw();
}
$('bgs').innerHTML = BG.map(([n, c], i) => `<button data-i="${i}" title="${n}" aria-label="Фон: ${n}" style="background:${c || 'var(--bg)'}"></button>`).join('');
$('bgs').onclick = e => { const b = e.target.closest('button'); if (b) { pref.bg = +b.dataset.i; look(); save(); } };
$('modes').onclick = e => { const b = e.target.closest('button'); if (b) { pref.mode = b.dataset.m; mode(); save(); } };
$('floor').onclick = () => { pref.floor = !pref.floor; look(); save(); };
for (const k of ['light', 'sun']) $(k).oninput = e => { pref[k] = +e.target.value; look(); save(); };
matchMedia('(prefers-color-scheme:dark)').addEventListener('change', look);
const mo = new MutationObserver(look); mo.observe(document.documentElement, { attributeFilter: ['data-theme'] });
$('axis').onclick = () => { turn.rotation.x = (turn.rotation.x - Math.PI / 2) % (Math.PI * 2); place(); view(); };
$('home').onclick = () => view();
$('views').addEventListener('click', e => { const v = e.target.dataset.v; if (v) view(v); });
const spin = on => { orb.autoRotate = on; $('spin').setAttribute('aria-pressed', on); redraw(); };
$('spin').onclick = () => spin(!orb.autoRotate);
$('full').onclick = () => (document.fullscreenElement ? document.exitFullscreen() : stage.requestFullscreen?.() ?? Promise.reject()).catch(() => note('Здесь полноэкранный режим недоступен.'));
canvas.addEventListener('keydown', e => {
  const o = { ArrowLeft: [-.15, 0], ArrowRight: [.15, 0], ArrowUp: [0, -.12], ArrowDown: [0, .12], '+': [0, 0, .88], '=': [0, 0, .88], '-': [0, 0, 1.14] }[e.key];
  if (!o) return; e.preventDefault();
  const s = new THREE.Spherical().setFromVector3(cam.position.clone().sub(orb.target)); s.theta += o[0]; s.phi += o[1]; s.radius *= o[2] || 1; s.makeSafe();
  cam.position.setFromSpherical(s).add(orb.target); redraw();
});
const ray = new THREE.Raycaster();
canvas.addEventListener('dblclick', e => { // двойной щелчок ставит точку вращения
  const r = canvas.getBoundingClientRect(); ray.setFromCamera(new THREE.Vector2((e.clientX - r.left) / r.width * 2 - 1, 1 - (e.clientY - r.top) / r.height * 2), cam);
  const h = ray.intersectObject(turn, true)[0]; if (h) { orb.target.copy(h.point); redraw(); }
});

// ---------- анимация
function anim() {
  mixer = action = null; $('sAnim').hidden = !cur.clips.length; if (!cur.clips.length) return;
  $('clip').replaceChildren(...cur.clips.map((c, i) => new Option(c.name || 'Анимация ' + (i + 1), i)));
  $('clip').hidden = cur.clips.length < 2; mixer = new THREE.AnimationMixer(cur.root); run(!matchMedia('(prefers-reduced-motion:reduce)').matches); clip(0);
}
const clip = i => { mixer.stopAllAction(); action = mixer.clipAction(cur.clips[i]); action.reset().play(); mixer.update(0); redraw(); };
const run = on => { playing = on; $('play').textContent = on ? 'Пауза' : 'Играть'; $('play').setAttribute('aria-pressed', on); };
$('clip').onchange = e => clip(+e.target.value);
$('play').onclick = () => run(!playing);
$('seek').oninput = e => { run(false); action.time = e.target.value * action.getClip().duration; mixer.update(0); redraw(); };

// ---------- показ
function note(t) { $('note').hidden = !t; $('note').firstElementChild.textContent = t || ''; }
$('noteX').onclick = () => note('');
const tick = async t => { $('busy').hidden = !t; if (t) $('busy').lastElementChild.textContent = t; };
progress.fn = tick;
const breathe = () => new Promise(r => setTimeout(r, 30));
function stats() {
  const d = cur.dim, u = cur.unit, rows = [];
  if (cur.tris) rows.push(['Треугольники', num(cur.tris)]);
  if (cur.pts) rows.push(['Точки', num(cur.pts)]);
  if (cur.verts) rows.push(['Вершины', num(cur.verts)]);
  if (cur.mats) rows.push(['Материалы', num(cur.mats)]);
  rows.push(['Ширина', num(d.x) + ' ' + u], ['Высота', num(d.y) + ' ' + u], ['Глубина', num(d.z) + ' ' + u]);
  if (cur.clips.length) rows.push(['Анимации', num(cur.clips.length)]);
  $('stats').replaceChildren(...rows.flatMap(([a, b]) => { const t = document.createElement('dt'), v = document.createElement('dd'); t.textContent = a; v.textContent = b; return [t, v]; }));
}
function drop3d(m) {
  if (!m) return; const T = new Set();
  m.root.traverse(o => { o.geometry?.dispose(); o.skeleton?.dispose?.(); for (const x of [].concat(o.userData.mat0 || o.material || [])) { if (x === clay || x === norm || x === wire) continue; for (const k in x) if (x[k]?.isTexture) T.add(x[k]); x.dispose?.(); } });
  T.forEach(t => t.dispose()); if (m.helper) { scene.remove(m.helper); m.helper.dispose(); } m.urls?.forEach(u => URL.revokeObjectURL(u)); turn.clear();
}
function show(m, title, sub) {
  drop3d(cur); cur = m; Object.assign(cur, { tris: 0, pts: 0, verts: 0 }); const mats = new Set();
  m.root.traverse(o => {
    if (o.isCamera || !o.geometry) return; const g = o.geometry, n = g.attributes.position?.count || 0, k = o.isInstancedMesh ? o.count : 1;
    if (o.isMesh) { o.castShadow = ![].concat(o.material).every(x => x.transparent && x.opacity < .6); o.receiveShadow = true; cur.tris += Math.floor((g.index ? g.index.count : n) / 3) * k; cur.verts += n * k; [].concat(o.material).forEach(x => mats.add(x)); if (o.isSkinnedMesh) o.frustumCulled = false; }
    else if (o.isPoints) cur.pts += n;
  });
  m.root.traverse(o => { if (o.isLight) o.visible = false; });
  cur.mats = mats.size; turn.rotation.set(m.up === 'z' ? -Math.PI / 2 : 0, 0, 0); turn.add(m.root); if (m.helper) scene.add(m.helper);
  $('name').textContent = title; $('info').textContent = sub; mixer = null;
  anim(); place(); mode(); view();
}

let pack = [], models = [], at = -1, job = 0;
function list() {
    $('list').replaceChildren(...models.map((f, i) => {
    const b = document.createElement('button'), s = document.createElement('small'); b.textContent = f.path.split('/').pop(); s.textContent = `${extOf(f.path).toUpperCase()}, ${size(f.blob.size)}`;
    b.append(s); b.setAttribute('aria-pressed', i === at); b.onclick = () => open(i); return b;
  }));
  if (!models.length) { const p = document.createElement('p'); p.textContent = 'Сейчас открыт пример. Перетащите свою модель или архив прямо на сцену.'; $('list').append(p); }
}
async function open(i) {
  const id = ++job, f = models[i], ext = extOf(f.path), name = f.path.split('/').pop(); at = i; list(); note('');
  await tick('Читаю модель'); await breathe();
  try {
    const m = await loadModel(f, pack, renderer); if (id !== job) { m.root && m.urls.forEach(u => URL.revokeObjectURL(u)); return; }
    show(m, name, `${ext.toUpperCase()}, ${size(f.blob.size)}`);
    const t = [];
    if (m.note) t.push(m.note);
    if (m.guessed) t.push(`Текстуры подобраны по именам файлов: ${m.guessed}.`);
    else if (m.missing.length) t.push(`Не хватает файлов: ${m.missing.slice(0, 4).join(', ')}${m.missing.length > 4 ? ` и ещё ${m.missing.length - 4}` : ''}. Добавьте их сюда же или откройте архив целиком.`);
    note(t.join(' '));
  } catch (e) {
    console.error(e); if (id !== job) return;
    const c = CLOSED[ext], own = /^[А-Я]/.test(e.message);
    note(`Не получилось открыть ${name}. ` + (c ? `Если это файл ${c[0]}, экспортируйте его в ${c[1]}.` : ext === 'blend' ? 'Эта версия Blender не читается. В Blender выберите «Файл → Экспорт → glTF 2.0» и откройте полученный GLB.' : own ? e.message : 'Файл повреждён или записан в необычной версии формата. Попробуйте пересохранить его в GLB.'));
  } finally { if (id === job) tick(''); }
}
async function take(files) {
  if (!files.length) return; const id = ++job; note(''); await tick('Открываю'); await breathe();
  try {
    const got = await unpack(files, tick, askPw); if (id !== job) return;
    const found = got.filter(f => isModel(extOf(f.path)) && f.blob.size);
    if (!found.length && models.length && got.some(f => isImage(extOf(f.path)) || ['mtl', 'bin'].includes(extOf(f.path)))) {
      pack = [...pack, ...got]; return open(at);   // досыпали текстуры к открытой модели
    }
    if (!found.length) {
      const c = got.map(f => CLOSED[extOf(f.path)]).find(Boolean), ex = [...new Set(got.map(f => extOf(f.path).toUpperCase()).filter(Boolean))].slice(0, 6).join(', ');
      throw new Error(c ? `Это закрытый формат ${c[0]}, браузер его не прочитает. Экспортируйте модель в ${c[1]} и откройте снова.` : files.some(f => ARCH.has(extOf(f.path))) ? `В архиве нет 3D-модели${ex ? `, только ${ex}` : ''}.` : `Это не 3D-модель${ex ? `: ${ex}` : ''}.`);
    }
    found.sort((a, b) => rank(extOf(a.path)) - rank(extOf(b.path)) || b.blob.size - a.blob.size);
    pack = got; models = found; await open(0);
  } catch (e) { console.error(e); if (id === job) { tick(''); note(/^[А-Я]/.test(e.message) ? e.message : 'Архив не открылся: он повреждён или скачан не полностью.'); } }
}
function askPw(again) {
  $('busy').hidden = true; $('ask').hidden = false; $('pw').value = ''; document.querySelector('label[for=pw]').textContent = again ? 'Пароль не подошёл, попробуйте ещё раз' : 'Архив закрыт паролем'; $('pw').focus();
  return new Promise(r => { const end = v => { $('ask').hidden = true; $('pw').value = ''; tick('Распаковываю архив'); r(v); }; document.querySelector('#ask form').onsubmit = e => { e.preventDefault(); if ($('pw').value) end($('pw').value); }; $('pwX').onclick = () => end(null); });
}

// ---------- выбор и перетаскивание файлов
const wrap = l => [...l].map(f => ({ path: f.webkitRelativePath || f.name, blob: f }));
$('open').onclick = () => $('file').click(); $('folder').onclick = () => $('dir').click();
for (const k of ['file', 'dir']) $(k).onchange = e => { const l = wrap(e.target.files); e.target.value = ''; take(l); };
async function walk(en, pre = '') {
  if (en.isFile) return [{ path: pre + en.name, blob: await new Promise((r, j) => en.file(r, j)) }];
  const rd = en.createReader(), out = [];
  for (;;) { const l = await new Promise((r, j) => rd.readEntries(r, j)); if (!l.length) return out; for (const x of l) out.push(...await walk(x, pre + en.name + '/')); }
}
let deep = 0; const isF = e => [...(e.dataTransfer?.types || [])].includes('Files');
addEventListener('dragenter', e => { if (isF(e)) { deep++; $('drop').hidden = false; } });
addEventListener('dragleave', e => { if (isF(e) && --deep <= 0) { deep = 0; $('drop').hidden = true; } });
addEventListener('dragover', e => { if (isF(e)) e.preventDefault(); });
addEventListener('drop', async e => {
  if (!isF(e)) return; e.preventDefault(); deep = 0; $('drop').hidden = true;
  const en = [...e.dataTransfer.items].map(i => i.webkitGetAsEntry?.()).filter(Boolean), fl = wrap(e.dataTransfer.files);
  try { take(en.some(x => x.isDirectory) ? (await Promise.all(en.map(x => walk(x)))).flat() : fl); } catch { take(fl); }
});
addEventListener('paste', e => { if (e.clipboardData?.files.length) take(wrap(e.clipboardData.files)); });

$('fmts').textContent = FORMATS.map(f => f.toUpperCase()).join(', ');
look(); list();
show({ root: tug(), clips: [], up: 'y', unit: 'ед.' }, 'Буксир', 'Пример. Перетащите сюда свою модель или архив.');
requestAnimationFrame(frame);
