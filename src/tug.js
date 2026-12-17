import * as THREE from 'three';
// Модель-пример: игрушечный буксир
export function tug() {
  const M = (c, r = .45) => new THREE.MeshStandardMaterial({ color: c, roughness: r });
  const red = M(0xe8391c), dark = M(0x17323f), cream = M(0xfff3dc), wood = M(0xc98645, .7), yel = M(0xffc021), glass = M(0x2b6f8f, .12), rub = M(0x20262a, .9);
  const g = new THREE.Group(); g.name = 'Буксир';
  const add = (geo, m, x, y, z, r) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); if (r) o.rotation.set(...r); g.add(o); return o; };
  const shape = k => { const s = new THREE.Shape(); s.moveTo(-1.9 * k, -.62 * k); s.quadraticCurveTo(-2.15 * k, 0, -1.9 * k, .62 * k); s.bezierCurveTo(-.9 * k, .95 * k, .9 * k, .95 * k, 2.2 * k, 0); s.bezierCurveTo(.9 * k, -.95 * k, -.9 * k, -.95 * k, -1.9 * k, -.62 * k); return s; };
  const slab = (k, h, m, y, b = .05) => add(new THREE.ExtrudeGeometry(shape(k), { depth: h, bevelSize: b, bevelThickness: b, bevelSegments: 4, curveSegments: 32 }), m, 0, y, 0, [-Math.PI / 2, 0, 0]);
  slab(.84, .3, dark, .06, .1); slab(.95, .42, red, .42, .08); slab(.99, .1, cream, .88); slab(.9, .03, wood, 1);
  const box = (w, h, d, m, x, y, z, r = .08) => { const s = new THREE.Shape(), a = w / 2 - r, b = d / 2 - r; s.moveTo(-a, -b - r); s.lineTo(a, -b - r); s.quadraticCurveTo(a + r, -b - r, a + r, -b); s.lineTo(a + r, b); s.quadraticCurveTo(a + r, b + r, a, b + r); s.lineTo(-a, b + r); s.quadraticCurveTo(-a - r, b + r, -a - r, b); s.lineTo(-a - r, -b); s.quadraticCurveTo(-a - r, -b - r, -a, -b - r); return add(new THREE.ExtrudeGeometry(s, { depth: h, bevelSize: .02, bevelThickness: .02, curveSegments: 8 }), m, x, y, z, [-Math.PI / 2, 0, 0]); };
  box(1.5, .5, .9, cream, -.1, 1.06, 0); box(.78, .62, .72, cream, .2, 1.58, 0); box(.98, .07, .92, red, .2, 2.22, 0);
  for (const z of [-.375, .375]) for (const x of [.02, .38]) box(.24, .26, .03, glass, x, 1.8, z, .01);
  for (const z of [-.17, .17]) { const w = box(.03, .26, .24, glass, .595, 1.8, z, .01); w.name = 'окно'; }
  const port = new THREE.CylinderGeometry(.1, .1, .05, 24), ring = new THREE.TorusGeometry(.11, .03, 10, 28);
  for (const s of [-1, 1]) for (const x of [-.6, -.2, .2]) { add(port, glass, x, 1.33, s * .46, [Math.PI / 2, 0, 0]); add(ring, yel, x, 1.33, s * .475); }
  add(new THREE.CylinderGeometry(.2, .25, .95, 32), yel, -.52, 2.02, 0, [0, 0, .08]); add(new THREE.CylinderGeometry(.213, .213, .2, 32), dark, -.555, 2.42, 0, [0, 0, .08]);
  add(new THREE.CylinderGeometry(.025, .03, .9, 12), wood, .1, 2.7, 0); add(new THREE.SphereGeometry(.055, 16, 12), yel, .1, 3.16, 0);
  const flag = new THREE.PlaneGeometry(.42, .24, 12, 1), p = flag.attributes.position; for (let i = 0; i < p.count; i++) p.setZ(i, Math.sin(p.getX(i) * 13) * .03); flag.computeVertexNormals();
  const fm = M(0xff5a1f); fm.side = THREE.DoubleSide; add(flag, fm, -.12, 2.98, 0);
  const tire = new THREE.TorusGeometry(.17, .07, 12, 28);
  for (const s of [-1, 1]) for (const x of [-1.25, -.45, .35]) add(tire, rub, x, .66, s * (x > 0 ? .86 : x < -1 ? .82 : .9));
  for (const z of [-.28, .28]) add(new THREE.CylinderGeometry(.07, .08, .24, 16), dark, -1.45, 1.16, z);
  add(new THREE.TorusGeometry(.19, .05, 12, 28), red, -.9, 1.36, 0, [0, Math.PI / 2, 0]); add(new THREE.CylinderGeometry(.06, .06, .22, 14), dark, 1.35, 1.14, 0);
  return g;
}
