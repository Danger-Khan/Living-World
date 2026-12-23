import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { mulberry32 } from './noise.js';
import { patchStandard } from './globals.js';

function colored(geo, c) {
  const g = geo.index ? geo.toNonIndexed() : geo; const n = g.attributes.position.count, a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; }
  g.setAttribute('color', new THREE.BufferAttribute(a, 3)); if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n * 2), 2)); return g;
}
// The beach along the south coast: umbrellas, loungers, huts, a lifeguard tower,
// boats pulled up on the sand, a tea stall and promenade lamps.
export function buildBeach(W, Q, seed) {
  const r = mulberry32(seed * 57 + 11);
  const group = new THREE.Group(); group.name = 'beach';
  const solid = [], glow = [], footprints = [], labels = [], lamps = [], spots = [];
  const C = (h) => new THREE.Color(h);
  const put = (geo, x, y, z, c, ry = 0, list = solid) => { geo.rotateY(ry); geo.translate(x, y, z); list.push(colored(geo, typeof c === 'number' ? C(c) : c)); };
  // find points on the sand: between 6 and 34 m from the water, outside the city, west of the river mouth
  const onSand = (x, z) => { const L = W.land(x, z), y = W.h(x, z); const m = W.masks(x, z); const ri = W.riverInfo(x, z); return L > 6 && L < 34 && y > 0.4 && y < 2.8 && m.city < 0.1 && ri.d > ri.width * 0.5 + 8; };
  const sand = [];
  for (let k = 0; k < 4000 && sand.length < 400; k++) { const x = -230 + r() * 300, z = 170 + r() * 110; if (onSand(x, z)) sand.push([x, z, W.land(x, z)]); }
  const near = sand.filter((p) => p[2] < 18), back = sand.filter((p) => p[2] > 22);
  const cloth = [0xe74c3c, 0xf1c40f, 0x2e86c1, 0x27ae60, 0xe67e22, 0x8e44ad, 0xffffff, 0x16a085];
  for (let k = 0; k < Math.min(16, near.length); k++) {
    const [x, z] = near[Math.floor(r() * near.length)], y = W.h(x, z);
    put(new THREE.CylinderGeometry(0.04, 0.04, 2.4, 5).translate(0, 1.2, 0), x, y, z, 0xdddddd);
    const top = new THREE.ConeGeometry(1.4, 0.6, 8, 1, true); top.translate(0, 2.4, 0); put(top, x, y, z, cloth[k % cloth.length]);
    if (r() < 0.7) { const ry = r() * Math.PI; put(new THREE.BoxGeometry(0.6, 0.15, 1.8).translate(0.9, 0.3, 0), x, y, z, 0xf2efe6, ry); put(new THREE.BoxGeometry(0.6, 0.5, 0.15).rotateX(-0.6).translate(0.9, 0.5, 0.85), x, y, z, 0xf2efe6, ry); }
    spots.push([x + 0.9, z]); footprints.push([x, z, 1.6, 1.6]);
  }
  for (let k = 0; k < Math.min(6, back.length); k++) { // beach huts
    const [x, z] = back[Math.floor(r() * back.length)], y = W.h(x, z) - 0.1;
    if (footprints.some((f) => Math.abs(f[0] - x) < 6 && Math.abs(f[1] - z) < 6)) continue;
    const c = cloth[Math.floor(r() * cloth.length)];
    put(new THREE.BoxGeometry(3, 2.4, 2.6).translate(0, 1.5, 0), x, y, z, c, 0);
    const roof = new THREE.CylinderGeometry(0.01, 2.2, 1.2, 4, 1); roof.rotateY(Math.PI / 4); roof.scale(1, 1, 0.9); roof.translate(0, 3.3, 0); put(roof, x, y, z, 0x7a4a2a);
    for (const dx of [-1.2, 1.2]) for (const dz of [-1.1, 1.1]) put(new THREE.CylinderGeometry(0.08, 0.08, 0.4, 4).translate(dx, 0.2, dz), x, y, z, 0x5a3a20);
    footprints.push([x, z, 2, 2]);
  }
  if (near.length) { // lifeguard tower
    const [x, z] = near[Math.floor(near.length / 2)], y = W.h(x, z);
    for (const dx of [-0.9, 0.9]) for (const dz of [-0.9, 0.9]) put(new THREE.CylinderGeometry(0.07, 0.09, 3.2, 5).translate(dx, 1.6, dz), x, y, z, 0xf2f2f2);
    put(new THREE.BoxGeometry(2.4, 0.2, 2.4).translate(0, 3.2, 0), x, y, z, 0xf2f2f2); put(new THREE.BoxGeometry(2.2, 1.6, 2.2).translate(0, 4.1, 0), x, y, z, 0xd62828);
    put(new THREE.ConeGeometry(1.9, 0.8, 4).rotateY(Math.PI / 4).translate(0, 5.3, 0), x, y, z, 0xf2f2f2);
    labels.push({ name: 'Beach', x, y: y + 12, z, kind: 'nature' }); footprints.push([x, z, 2, 2]);
  }
  for (let k = 0; k < 3 && near.length; k++) { // fishing boats pulled up on the sand
    const [x, z] = near[Math.floor(r() * near.length)], y = W.h(x, z);
    const hull = new THREE.CylinderGeometry(0.9, 0.6, 5.5, 8, 1, false, 0, Math.PI); hull.rotateZ(Math.PI / 2); hull.rotateX(-Math.PI / 2); hull.rotateY(Math.PI / 2);
    put(hull, x, y + 0.65, z, [0x2e86c1, 0xe74c3c, 0x16a085][k], r() * 6);
  }
  if (back.length) { // tea and corn stall with a lantern
    const [x, z] = back[0], y = W.h(x, z);
    put(new THREE.BoxGeometry(2.6, 1.0, 1.2).translate(0, 0.5, 0), x, y, z, 0x8a5a2b);
    put(new THREE.BoxGeometry(3.0, 0.1, 2.0).rotateX(-0.2).translate(0, 2.3, 0), x, y, z, 0xc0392b);
    for (const dx of [-1.3, 1.3]) put(new THREE.CylinderGeometry(0.05, 0.05, 2.3, 4).translate(dx, 1.15, 0.8), x, y, z, 0x444444);
    put(new THREE.SphereGeometry(0.25, 8, 6).translate(0, 2.0, 0.7), x, y, z, 0xff9a3c, 0, glow);
    lamps.push([x, z, 5]); footprints.push([x, z, 2, 2]); spots.push([x, z + 2]);
  }
  for (let k = 0; k < 3 && back.length > 3; k++) { // promenade lamps
    const [x, z] = back[Math.floor(r() * back.length)], y = W.h(x, z);
    put(new THREE.CylinderGeometry(0.07, 0.1, 5, 5).translate(0, 2.5, 0), x, y, z, 0x3a3a3a);
    put(new THREE.SphereGeometry(0.3, 8, 6).translate(0, 5.1, 0), x, y, z, 0xffc27a, 0, glow);
    lamps.push([x, z, 6]);
  }
  const mat = patchStandard(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, side: THREE.DoubleSide }), { rim: 0.7, wet: 1 });
  if (solid.length) { const m = new THREE.Mesh(mergeGeometries(solid), mat); m.castShadow = m.receiveShadow = true; group.add(m); }
  const glowMat = new THREE.MeshStandardMaterial({ vertexColors: true, color: 0x222222, emissive: 0xffffff, emissiveIntensity: 0 });
  if (glow.length) group.add(new THREE.Mesh(mergeGeometries(glow), glowMat));
  return { group, footprints, labels, lamps, spots, sand, setNight: (n) => { glowMat.emissiveIntensity = 0.1 + n * 5; } };
}
