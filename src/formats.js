import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { KTX2Loader } from 'three/addons/loaders/KTX2Loader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { OBJLoader } from 'three/addons/loaders/OBJLoader.js';
import { MTLLoader } from 'three/addons/loaders/MTLLoader.js';
import { FBXLoader } from 'three/addons/loaders/FBXLoader.js';
import { STLLoader } from 'three/addons/loaders/STLLoader.js';
import { PLYLoader } from 'three/addons/loaders/PLYLoader.js';
import { ColladaLoader } from 'three/addons/loaders/ColladaLoader.js';
import { TDSLoader } from 'three/addons/loaders/TDSLoader.js';
import { ThreeMFLoader } from 'three/addons/loaders/3MFLoader.js';
import { AMFLoader } from 'three/addons/loaders/AMFLoader.js';
import { USDLoader } from 'three/addons/loaders/USDLoader.js';
import { VRMLLoader } from 'three/addons/loaders/VRMLLoader.js';
import { VOXLoader } from 'three/addons/loaders/VOXLoader.js';
import { LWOLoader } from 'three/addons/loaders/LWOLoader.js';
import { KMZLoader } from 'three/addons/loaders/KMZLoader.js';
import { Rhino3dmLoader } from 'three/addons/loaders/3DMLoader.js';
import { PCDLoader } from 'three/addons/loaders/PCDLoader.js';
import { XYZLoader } from 'three/addons/loaders/XYZLoader.js';
import { PDBLoader } from 'three/addons/loaders/PDBLoader.js';
import { VTKLoader } from 'three/addons/loaders/VTKLoader.js';
import { MD2Loader } from 'three/addons/loaders/MD2Loader.js';
import { BVHLoader } from 'three/addons/loaders/BVHLoader.js';
import { GCodeLoader } from 'three/addons/loaders/GCodeLoader.js';
import { SPLATLoader } from 'three/addons/loaders/SPLATLoader.js';
import { KSPLATLoader } from 'three/addons/loaders/KSPLATLoader.js';
import { SPZLoader } from 'three/addons/loaders/SPZLoader.js';
import { GaussianSplatPLYLoader } from 'three/addons/loaders/GaussianSplatPLYLoader.js';
import { TGALoader } from 'three/addons/loaders/TGALoader.js';
import { DDSLoader } from 'three/addons/loaders/DDSLoader.js';
import { TIFFLoader } from 'three/addons/loaders/TIFFLoader.js';
import { EXRLoader } from 'three/addons/loaders/EXRLoader.js';
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js';
import { extOf } from './archive.js';
import { lib, runWorker } from './lib.js';

const W = s => new Set(s.split(' '));
const OCCT = W('step stp iges igs brep brp');
const ASSIMP = W('blend dxf x ac ac3d acc ase ask b3d cob csm hmp irr irrmesh lws lxo m3d md3 md5mesh mdc mdl ms3d ndo nff enff off ogex pk3 bsp pmx q3o q3s raw scn sib smd ter uc vta xgl zgl mesh.xml 3d assbin assxml');
const OWN = W('glb gltf vrm obj fbx stl ply dae 3ds 3mf amf usdz usdc usda usd wrl vrml vox lwo kmz 3dm ifc drc pcd xyz pdb vtk vtp md2 bvh gcode splat ksplat spz');
export const isModel = e => OWN.has(e) || OCCT.has(e) || ASSIMP.has(e);
export const FORMATS = [...OWN, ...OCCT, ...ASSIMP].filter(e => !e.includes('.'));
const PRIO = ['glb', 'gltf', 'vrm', 'usdz', 'fbx', 'dae', 'obj', '3mf', 'step', 'stp', '3dm', 'ifc', '3ds', 'ply', 'stl'];
export const rank = e => { const i = PRIO.indexOf(e); return i < 0 ? 50 : i; };
const ZUP = W('stl 3mf amf step stp iges igs brep brp 3dm 3ds dxf xyz vtk vtp');
const UNIT = { glb: 'м', gltf: 'м', vrm: 'м', step: 'мм', stp: 'мм', iges: 'мм', igs: 'мм', '3mf': 'мм', gcode: 'мм', ifc: 'м' };
const IMG = W('png jpg jpeg webp bmp gif avif tga dds tif tiff exr hdr ktx2');
export const isImage = e => IMG.has(e);

// Форматы, которые умеет читать только родная программа.
export const CLOSED = {
  max: ['3ds Max', 'FBX'], ma: ['Maya', 'FBX'], mb: ['Maya', 'FBX'], c4d: ['Cinema 4D', 'FBX или glTF'], skp: ['SketchUp', 'DAE или GLB'],
  sldprt: ['SolidWorks', 'STEP'], sldasm: ['SolidWorks', 'STEP'], ipt: ['Inventor', 'STEP'], iam: ['Inventor', 'STEP'], f3d: ['Fusion 360', 'STEP'],
  catpart: ['CATIA', 'STEP'], catproduct: ['CATIA', 'STEP'], prt: ['NX или Creo', 'STEP'], dwg: ['AutoCAD', 'DXF или STL'], rvt: ['Revit', 'IFC'],
  ztl: ['ZBrush', 'OBJ'], zpr: ['ZBrush', 'OBJ'], hip: ['Houdini', 'glTF'], x_t: ['Parasolid', 'STEP'], x_b: ['Parasolid', 'STEP'], sat: ['ACIS', 'STEP'],
  m3d: ['КОМПАС-3D', 'STEP'], a3d: ['КОМПАС-3D', 'STEP'], jt: ['Siemens JT', 'STEP'], unitypackage: ['Unity', 'FBX'], uasset: ['Unreal Engine', 'FBX'], abc: ['Alembic', 'glTF'], ldr: ['LDraw', 'OBJ'], mpd: ['LDraw', 'OBJ'],
};

const stdMat = o => new THREE.MeshStandardMaterial({ color: 0xe8e4da, roughness: .62, metalness: .04, side: THREE.DoubleSide, ...o });
const mesh = (g, o = {}) => {
  if (!g.attributes.normal) g.computeVertexNormals();
  return new THREE.Mesh(g, stdMat({ vertexColors: !!g.attributes.color, ...(g.attributes.color ? { color: 0xffffff } : {}), ...o }));
};
export function points(g, o = {}) {
  g.computeBoundingSphere();
  const c = !!g.attributes.color;
  return new THREE.Points(g, new THREE.PointsMaterial({ size: g.attributes.position.count < 5000 ? 5 : 2.4, sizeAttenuation: false, vertexColors: c, color: c ? 0xffffff : 0x22566e, ...o }));
}
const text = b => {
  const u = new Uint8Array(b);
  if (u[0] === 0xff && u[1] === 0xfe) return new TextDecoder('utf-16le').decode(u);
  try { return new TextDecoder('utf-8', { fatal: true }).decode(u); } catch { return new TextDecoder('windows-1251').decode(u); }
};
const guard = f => new Promise((ok, no) => { try { f(ok, no); } catch (e) { no(e); } });

// Старые модели со Sketchfab: расширение specular-glossiness, которого в three.js больше нет.
class SpecGloss {
  constructor(p) { this.parser = p; this.name = 'KHR_materials_pbrSpecularGlossiness'; }
  ext(i) { return this.parser.json.materials[i].extensions?.[this.name]; }
  getMaterialType(i) { return this.ext(i) ? THREE.MeshStandardMaterial : null; }
  async extendMaterialParams(i, m) {
    const e = this.ext(i); if (!e) return;
    const d = e.diffuseFactor || [1, 1, 1, 1], s = e.specularFactor || [1, 1, 1];
    const metal = e.specularGlossinessTexture ? 0 : THREE.MathUtils.clamp((Math.max(...s) - .25) / .75, 0, 1);
    const b = metal > .5 && Math.max(d[0], d[1], d[2]) < .1 ? s : d;
    m.color = new THREE.Color().setRGB(b[0], b[1], b[2], THREE.LinearSRGBColorSpace); m.opacity = d[3];
    m.metalness = metal; m.roughness = e.specularGlossinessTexture ? .7 : 1 - (e.glossinessFactor ?? 1);
    if (e.diffuseTexture) await this.parser.assignTexture(m, 'map', e.diffuseTexture, THREE.SRGBColorSpace);
  }
}

let draco, ktx;
export async function gltf(buf, mgr, renderer) {
  draco ||= new DRACOLoader().setDecoderPath('lib/');
  if (!ktx) { ktx = new KTX2Loader().setTranscoderPath('lib/'); ktx.detectSupport(renderer); }
  const l = new GLTFLoader(mgr).setDRACOLoader(draco).setKTX2Loader(ktx).setMeshoptDecoder(MeshoptDecoder);
  l.register(p => new SpecGloss(p));
  const r = await l.parseAsync(buf, '');
  const root = r.scene || r.scenes[0];
  if (r.scenes.length > 1 && !root.children.length) { const g = new THREE.Group(); g.add(...r.scenes); return { root: g, clips: r.animations }; }
  return { root, clips: r.animations };
}

async function assimp(file, pack) {
  const own = file.path.split('/').slice(0, -1).join('/');
  const side = pack.filter(f => f !== file && f.path.startsWith(own) && f.blob.size < 2e8 && !isImage(extOf(f.path)));
  const files = [];
  for (const f of [file, ...side.slice(0, 200)]) files.push({ name: (own ? f.path.slice(own.length + 1) : f.path), data: await f.blob.arrayBuffer() });
  return runWorker('assimpjs.js', 'assimpjs.wasm', `async(files,t)=>{
    const a=await assimpjs(),l=new a.FileList();for(const f of files)l.AddFile(f.name,new Uint8Array(f.data));
    const r=a.ConvertFileList(l,'glb2');if(!r.IsSuccess()||!r.FileCount())throw new Error(r.GetErrorCode());
    const o=new Uint8Array(r.GetFile(0).GetContent());t.push(o.buffer);return o.buffer}`, files, files.map(f => f.data));
}

async function occt(buf, ext) {
  const fmt = ext[0] === 's' ? 'step' : ext[0] === 'i' ? 'iges' : 'brep';
  const r = await runWorker('occt-import-js.js', 'occt-import-js.wasm',
    `async m=>{const o=await occtimportjs();return o.ReadFile(m.fmt,new Uint8Array(m.buf),{linearUnit:'millimeter',linearDeflectionType:'bounding_box_ratio',linearDeflection:0.001,angularDeflection:0.35})}`, { fmt, buf }, [buf]);
  if (!r.success || !r.meshes.length) throw new Error('В CAD-файле не нашлось тел.');
  const build = n => {
    const g = new THREE.Group(); g.name = n.name;
    for (const i of n.meshes) {
      const m = r.meshes[i], b = new THREE.BufferGeometry();
      b.setAttribute('position', new THREE.Float32BufferAttribute(m.attributes.position.array, 3));
      if (m.attributes.normal) b.setAttribute('normal', new THREE.Float32BufferAttribute(m.attributes.normal.array, 3));
      b.setIndex(m.index.array);
      const mats = [mesh(b, { roughness: .45, metalness: .15, ...(m.color ? { color: new THREE.Color().setRGB(...m.color, THREE.SRGBColorSpace) } : { color: 0xc3ccd2 }) }).material];
      const faces = m.brep_faces || [];
      if (faces.some(f => f.color)) {
        const key = new Map();
        for (const f of faces) {
          let mi = 0;
          if (f.color) { const k = f.color.join(); if (!key.has(k)) { key.set(k, mats.length); mats.push(stdMat({ roughness: .45, metalness: .15, color: new THREE.Color().setRGB(...f.color, THREE.SRGBColorSpace) })); } mi = key.get(k); }
          b.addGroup(f.first * 3, (f.last - f.first + 1) * 3, mi);
        }
      }
      const o = new THREE.Mesh(b, mats.length > 1 ? mats : mats[0]); o.name = m.name; g.add(o);
    }
    n.children.forEach(c => g.add(build(c)));
    return g;
  };
  return build(r.root);
}

async function ifc(buf) {
  const parts = await runWorker('web-ifc-api-iife.js', 'web-ifc.wasm', `async(buf,t)=>{
    const a=new WebIFC.IfcAPI();await a.Init(p=>p,true);const id=a.OpenModel(new Uint8Array(buf),{COORDINATE_TO_ORIGIN:true}),B=new Map();
    const eat=fm=>{const ps=fm.geometries;for(let i=0;i<ps.size();i++){const p=ps.get(i),g=a.GetGeometry(id,p.geometryExpressID);
      const v=a.GetVertexArray(g.GetVertexData(),g.GetVertexDataSize()),ix=a.GetIndexArray(g.GetIndexData(),g.GetIndexDataSize()),c=p.color,k=[c.x,c.y,c.z,c.w].join(),m=p.flatTransformation;
      let b=B.get(k);if(!b)B.set(k,b={c:[c.x,c.y,c.z,c.w],P:[],N:[],I:[],n:0});
      const P=new Float32Array(v.length/2),N=new Float32Array(v.length/2);
      for(let s=0,d=0;s<v.length;s+=6,d+=3){const x=v[s],y=v[s+1],z=v[s+2],q=v[s+3],r=v[s+4],w=v[s+5];
        for(let j=0;j<3;j++){P[d+j]=m[j]*x+m[4+j]*y+m[8+j]*z+m[12+j];N[d+j]=m[j]*q+m[4+j]*r+m[8+j]*w}}
      const I=new Uint32Array(ix.length);for(let j=0;j<ix.length;j++)I[j]=ix[j]+b.n;
      b.P.push(P);b.N.push(N);b.I.push(I);b.n+=P.length/3;g.delete()}};
    a.StreamAllMeshes(id,eat);
    const cat=(T,l)=>{const o=new T(l.reduce((s,x)=>s+x.length,0));let n=0;for(const x of l){o.set(x,n);n+=x.length}t.push(o.buffer);return o};
    return[...B.values()].map(b=>({c:b.c,P:cat(Float32Array,b.P),N:cat(Float32Array,b.N),I:cat(Uint32Array,b.I)}))}`, buf, [buf]);
  if (!parts.length) throw new Error('В IFC нет геометрии.');
  const g = new THREE.Group();
  for (const p of parts) {
    const b = new THREE.BufferGeometry();
    b.setAttribute('position', new THREE.BufferAttribute(p.P, 3)); b.setAttribute('normal', new THREE.BufferAttribute(p.N, 3)); b.setIndex(new THREE.BufferAttribute(p.I, 1));
    const a = p.c[3];
    g.add(new THREE.Mesh(b, stdMat({ color: new THREE.Color().setRGB(p.c[0], p.c[1], p.c[2], THREE.SRGBColorSpace), transparent: a < 1, opacity: a, depthWrite: a >= 1 })));
  }
  return g;
}

// Необычные форматы картинок. Если файла нет или он битый, подставляем белую текстуру, чтобы модель не стала чёрной.
function addHandlers(m) {
  for (const [re, L] of [[/\.tga$/i, TGALoader], [/\.dds$/i, DDSLoader], [/\.tiff?$/i, TIFFLoader], [/\.exr$/i, EXRLoader], [/\.hdr$/i, HDRLoader]]) {
    const l = new L(m), load = l.load.bind(l);
    l.load = (url, ok, pr, no) => {
      if (/^(blob:|data:)/.test(url) || m.find(url)) return load(url, ok, pr, no);
      m.missing.add(url.replace(/\\/g, '/').split('/').pop()); return new THREE.TextureLoader().load(BLANK, ok);
    };
    m.addHandler(re, l);
  }
}

// Ищет файл, на который ссылается модель: сначала по полному пути, потом по имени.
const BLANK = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGP4//8/AAX+Av4N70a4AAAAAElFTkSuQmCC';
export function makeManager(file, pack, urls) {
  const norm = s => s.toLowerCase().normalize('NFC');
  const full = new Map(), base = new Map(), stem = new Map();
  for (const f of pack) {
    const p = norm(f.path), b = p.split('/').pop();
    full.set(p, f); if (!base.has(b)) base.set(b, f);
    if (isImage(extOf(b)) && !stem.has(b.replace(/\.[^.]+$/, ''))) stem.set(b.replace(/\.[^.]+$/, ''), f);
  }
  const dir = norm(file.path).split('/').slice(0, -1);
  const missing = new Set(), mgr = new THREE.LoadingManager();
  let pending = 0, idle = [];
  mgr.find = url => {
    let u = url; try { u = decodeURIComponent(url); } catch { }
    u = norm(u.replace(/\\/g, '/').split(/[?#]/)[0]);
    const seg = [...dir]; for (const s of u.split('/')) s === '..' ? seg.pop() : s && s !== '.' && seg.push(s);
    const b = u.split('/').pop();
    return full.get(seg.join('/')) || full.get(u.replace(/^\.?\//, '')) || base.get(b) || (isImage(extOf(b)) && stem.get(b.replace(/\.[^.]+$/, ''))) || null;
  };
  mgr.url = f => { if (!urls.has(f)) urls.set(f, URL.createObjectURL(f.blob)); return urls.get(f); };
  mgr.setURLModifier(url => {
    if (/^(blob:|data:|lib\/)/.test(url)) return url;
    const f = mgr.find(url);
    if (f) return mgr.url(f);
    missing.add(url.replace(/\\/g, '/').split('/').pop());
    const e = extOf(url.split(/[?#]/)[0]); return e === 'tga' ? 'data:application/octet-stream;base64,AAACAAAAAAAAAAAAAQABABgg////' : isImage(e) ? BLANK : url;
  });
  const s = mgr.itemStart, e = mgr.itemEnd;
  mgr.itemStart = u => { pending++; s(u); };
  mgr.itemEnd = u => { pending--; e(u); if (!pending) idle.splice(0).forEach(f => f()); };
  mgr.settled = () => Promise.race([new Promise(r => setTimeout(() => pending ? idle.push(r) : r(), 30)), new Promise(r => setTimeout(r, 20000))]);
  mgr.missing = missing; addHandlers(mgr);
  return mgr;
}

const READ = {
  glb: (b, x) => gltf(b, x.mgr, x.renderer),
  fbx: (b, x) => { const r = new FBXLoader(x.mgr).parse(b, ''); return { root: r, clips: r.animations }; },
  async obj(b, x) {
    const t = text(b), l = new OBJLoader(x.mgr);
    const names = [...t.matchAll(/^\s*mtllib\s+(.+?)\s*$/gm)].map(m => m[1]);
    let mtl = names.map(n => x.mgr.find(n)).filter(Boolean);
    if (!mtl.length) { const s = x.file.path.replace(/\.obj$/i, '.mtl').toLowerCase(); const c = x.pack.filter(f => extOf(f.path) === 'mtl'); mtl = c.filter(f => f.path.toLowerCase() === s); if (!mtl.length && c.length === 1) mtl = c; if (!mtl.length) names.forEach(n => x.mgr.missing.add(n)); }
    if (mtl.length) { const src = (await Promise.all(mtl.map(async f => text(await f.blob.arrayBuffer())))).join('\n'); const m = new MTLLoader(x.mgr).setMaterialOptions({ side: THREE.DoubleSide }).parse(src, ''); m.preload(); l.setMaterials(m); }
    const o = l.parse(t);
    if (!mtl.length) o.traverse(c => { if (c.isMesh) { const f = m => stdMat({ name: m.name, vertexColors: m.vertexColors }); c.material = Array.isArray(c.material) ? c.material.map(f) : f(c.material); } });
    return o;
  },
  stl: b => { const g = new STLLoader().parse(b); return mesh(g, g.hasColors ? { vertexColors: true, color: 0xffffff } : {}); },
  ply(b) {
    const head = new TextDecoder('latin1').decode(new Uint8Array(b, 0, Math.min(4096, b.byteLength)));
    if (/f_dc_0/.test(head)) return splat(new GaussianSplatPLYLoader().parse(b));
    const g = new PLYLoader().parse(b);
    return g.index ? mesh(g) : points(g);
  },
  dae: (b, x) => { const r = new ColladaLoader(x.mgr).parse(text(b), ''); if (!r) throw new Error('DAE не читается'); return { root: r.scene, clips: r.scene.animations || [] }; },
  '3ds': (b, x) => new TDSLoader(x.mgr).parse(b, ''),
  '3mf': (b, x) => new ThreeMFLoader(x.mgr).parse(b),
  amf: b => new AMFLoader().parse(b),
  usdz: (b, x) => guard((ok, no) => { const r = new USDLoader(x.mgr).parse(b, '', ok, no); if (r) ok(r); }).then(r => ({ root: r, clips: r.animations })),
  wrl: (b, x) => new VRMLLoader(x.mgr).parse(text(b), ''),
  vox: b => { const r = new VOXLoader().parse(b); if (!r?.scene) throw new Error('VOX не читается'); return r.scene; },
  lwo: (b, x) => { const r = new LWOLoader(x.mgr).parse(b, '', x.file.path); const g = new THREE.Group(); g.add(...r.meshes); return g; },
  kmz: (b, x) => new KMZLoader(x.mgr).parse(b).scene,
  '3dm': b => new Rhino3dmLoader().setLibraryPath('lib/').parseAsync(b),
  ifc: b => ifc(b),
  drc: b => { draco ||= new DRACOLoader().setDecoderPath('lib/'); return guard((ok, no) => draco.parse(b, ok, no)).then(g => g.index ? mesh(g) : points(g)); },
  pcd: b => { const p = new PCDLoader().parse(b); return points(p.geometry); },
  xyz: b => points(new XYZLoader().parse(text(b))),
  vtk: b => mesh(new VTKLoader().parse(b)),
  splat: b => splat(new SPLATLoader().parse(b)),
  ksplat: b => splat(new KSPLATLoader().parse(b)),
  spz: async b => splat(await guard((ok, no) => { const r = new SPZLoader().parse(b, ok, no); if (r?.isBufferGeometry) ok(r); })),
  gcode(b) {
    const o = new GCodeLoader().parse(text(b)), idle = [];
    o.traverse(c => { if (!c.isLineSegments) return; if (c.material.name === 'path') idle.push(c); else c.material.color.set(0xd9480f); });
    if (idle.length) { const all = []; o.traverse(c => c.isLineSegments && all.push(c)); if (all.length > idle.length) idle.forEach(c => c.removeFromParent()); }
    return { root: o, trim: true };
  },
  md2(b, x) {
    const g = new MD2Loader().parse(b), m = mesh(g), im = x.pack.filter(f => isImage(extOf(f.path)));
    if (im.length) { const t = new THREE.TextureLoader(x.mgr).load(x.mgr.url(im[0])); t.colorSpace = THREE.SRGBColorSpace; m.material.map = t; m.material.color.set(0xffffff); }
    return { root: m, clips: g.animations || [] };
  },
  bvh(b) {
    const r = new BVHLoader().parse(text(b)), g = new THREE.Group(), bone = r.skeleton.bones[0];
    g.add(bone); const h = new THREE.SkeletonHelper(bone); h.material.color?.set(0xff5a1f); h.material.vertexColors = false; h.frustumCulled = false;
    return { root: g, clips: [r.clip], bones: bone, helper: h };
  },
  pdb(b) {
    const r = new PDBLoader().parse(text(b)), g = new THREE.Group(), a = r.geometryAtoms, n = a.attributes.position.count;
    const s = new THREE.InstancedMesh(new THREE.SphereGeometry(.38, 20, 14), stdMat({ color: 0xffffff }), n), m = new THREE.Matrix4(), v = new THREE.Vector3(), c = new THREE.Color();
    for (let i = 0; i < n; i++) { v.fromBufferAttribute(a.attributes.position, i); s.setMatrixAt(i, m.makeTranslation(v)); s.setColorAt(i, c.fromBufferAttribute(a.attributes.color, i)); }
    g.add(s);
    const p = r.geometryBonds.attributes.position, k = p ? p.count / 2 : 0;
    if (k) {
      const t = new THREE.InstancedMesh(new THREE.CylinderGeometry(.11, .11, 1, 10), stdMat({ color: 0x9aa7ae }), k), d = new THREE.Object3D(), w = new THREE.Vector3();
      for (let i = 0; i < k; i++) { v.fromBufferAttribute(p, 2 * i); w.fromBufferAttribute(p, 2 * i + 1); d.position.copy(v).add(w).multiplyScalar(.5); d.scale.set(1, v.distanceTo(w), 1); d.quaternion.setFromUnitVectors(THREE.Object3D.DEFAULT_UP, w.sub(v).normalize()); d.updateMatrix(); t.setMatrixAt(i, d.matrix); }
      g.add(t);
    }
    return g;
  },
};
const splat = g => { const r = new THREE.BufferGeometry(); r.setAttribute('position', g.attributes.position); r.setAttribute('color', g.attributes.color); const p = points(r, { size: 2.6 }); p.rotation.x = Math.PI; return { root: p, note: 'Гауссовы сплаты показаны как облако точек.' }; };
Object.assign(READ, { gltf: READ.glb, vrm: READ.glb, usdc: READ.usdz, usda: READ.usdz, usd: READ.usdz, vrml: READ.wrl, vtp: READ.vtk });
const FALLBACK = W('fbx obj 3ds dae stl ply lwo 3mf amf md2 wrl vrml ifc');

const empty = r => { let n = 0; r?.traverse(o => { if (o.geometry?.attributes?.position?.count) n++; }); return !n; };

export async function loadModel(file, pack, renderer) {
  const ext = extOf(file.path), urls = new Map(), mgr = makeManager(file, pack, urls), x = { file, pack, mgr, renderer };
  let out, up = ZUP.has(ext) ? 'z' : 'y';
  const viaAssimp = async () => gltf(await assimp(file, pack), mgr, renderer);
  if (OCCT.has(ext)) out = await occt(await file.blob.arrayBuffer(), ext);
  else if (ASSIMP.has(ext)) out = await viaAssimp();
  else {
    try { out = await READ[ext](await file.blob.arrayBuffer(), x); if (!out.bones && empty(out.root || out)) throw new Error('В файле нет геометрии.'); }
    catch (err) {
      console.warn(ext, err);
      const lost = [...mgr.missing].filter(n => !isImage(extOf(n)));
      if (lost.length && READ[ext] === READ.glb) throw new Error(`Рядом с моделью должен лежать файл ${lost[0]}: добавьте их вместе или одним архивом.`);
      if (!FALLBACK.has(ext)) throw err;
      try { out = await viaAssimp(); if (empty(out.root)) throw err; } catch (e2) { console.warn('assimp', e2); throw err; }
    }
  }
  if (out.isObject3D) out = { root: out, clips: out.animations };
  if (empty(out.root) && !out.bones) throw new Error('В файле нет геометрии.');
  await mgr.settled();
  const guessed = await guessTextures(out.root, file, pack, mgr);
  return { ...out, clips: (out.clips || []).filter(c => c.tracks.length && c.duration > 0), up, unit: UNIT[ext] || 'ед.', missing: [...mgr.missing], guessed, urls, mgr };
}

// Если модель не знает о своих текстурах, раскладываем их по именам файлов.
const SLOT = [
  ['normalMap', /(^|[_\-. ])(normal(s|map|gl|dx)?|nrm|nor|norm|nmap)([_\-. ]|$)/i], ['roughnessMap', /rough|rgh/i], ['metalnessMap', /metal|mtl(ness)?([_\-. ]|$)/i],
  ['aoMap', /(^|[_\-. ])(ao|occlusion|ambientocclusion|ambient_occlusion)([_\-. ]|$)/i], ['emissiveMap', /emiss|emit|glow/i],
  ['skip', /height|disp|bump|opacity|alpha|spec|gloss|preview|render|thumb|screenshot|cavity|curvature/i],
  ['map', /base.?colou?r|albedo|diff|colou?r|(^|[_\-. ])(col|bc|d|tex(ture)?)([_\-. ]|$)/i]];
async function guessTextures(root, file, pack, mgr) {
  const mats = new Set(); let has = false;
  root.traverse(o => { if (o.isMesh && o.geometry.attributes.uv) [].concat(o.material).forEach(m => { mats.add(m); if (m.map && !(m.map.image?.width === 1)) has = true; }); });
  if (has || !mats.size || ['vox', 'md2'].includes(extOf(file.path))) return 0;
  const im = pack.filter(f => isImage(extOf(f.path)) && !['exr', 'hdr', 'ktx2'].includes(extOf(f.path)));
  if (!im.length) return 0;
  const sets = { map: [] };
  for (const f of im) { const n = f.path.split('/').pop().replace(/\.[^.]+$/, ''), s = SLOT.find(([, r]) => r.test(n))?.[0]; if (s && s !== 'skip') (sets[s] ||= []).push({ f, n: n.toLowerCase() }); }
  if (!sets.map.length && im.length === 1) sets.map.push({ f: im[0], n: '' });
  const cache = new Map(); let count = 0;
  const load = async (f, srgb) => {
    if (!cache.has(f)) cache.set(f, (async () => { const l = mgr.getHandler(f.path) || new THREE.TextureLoader(mgr); const t = await l.loadAsync(mgr.url(f)); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; count++; return t; })().catch(() => null));
    return cache.get(f);
  };
  const std = new Map();
  for (const m of mats) {
    const key = (m.name || '').toLowerCase(), n = stdMat({ name: m.name, color: 0xffffff, roughness: .75, metalness: 0 }); let any = 0;
    for (const s in sets) {
      const l = sets[s], hit = l.find(t => key.length > 2 && t.n.includes(key)) || (l.length === 1 || mats.size === 1 ? l[0] : null);
      const t = hit && await load(hit.f, s === 'map' || s === 'emissiveMap');
      if (t) { n[s] = t; any++; if (s === 'metalnessMap') n.metalness = 1; if (s === 'roughnessMap') n.roughness = 1; if (s === 'emissiveMap') n.emissive.set(0xffffff); }
    }
    if (any) std.set(m, n);
  }
  root.traverse(o => { if (o.isMesh) o.material = Array.isArray(o.material) ? o.material.map(m => std.get(m) || m) : std.get(o.material) || o.material; });
  return count;
}
