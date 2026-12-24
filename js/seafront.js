import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { mulberry32 } from './noise.js';
import { SEAFRONT } from './world.js';
import { G, patchStandard } from './globals.js';

// The city's east seafront. From the sea inward:
//   rock armour (riprap) at the foot of the wall, so waves break before they reach it
//   sea wall 1.5 m thick, with a 1.0 m parapet on the sea side and a joint every 10 m
//   green belt 8.5 m wide, with trees and benches facing the sea
//   walkway 4 m wide, paved, raised 150 mm above the road by a kerb, with lamps every 24 m
//   the coastal road (the city's last north-south road, 9 m wide) and then the city blocks
const C = (h) => new THREE.Color(h);
function colored(geo, c) {
  const g = geo.index ? geo.toNonIndexed() : geo; const n = g.attributes.position.count, a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; }
  g.setAttribute('color', new THREE.BufferAttribute(a, 3)); if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n * 2), 2)); return g;
}
export function buildSeafront(W, Q, seed, G0) {
  const S = SEAFRONT, r = mulberry32(seed * 91 + 5);
  const group = new THREE.Group(); group.name = 'seafront';
  const solid = [], glow = [], footprints = [], labels = [], trees = [], spots = [];
  const z0 = S.z0 + 3, z1 = Math.min(S.z1, 186), len = z1 - z0, zc = (z0 + z1) / 2;
  const box = (w, h, d, x, y, z, c, list = solid) => { const g = new THREE.BoxGeometry(w, h, d); g.translate(x, y + h / 2, z); list.push(colored(g, C(c))); };

  // sea wall: one long body from below the water up to the belt, then the parapet and a coping band
  const wallW = S.wallOut - S.wallIn, wx = (S.wallIn + S.wallOut) / 2;
  box(wallW, G0 + 4.2, len, wx, -4, zc, 0x9d9a93);
  box(0.3, 1.0, len, S.wallOut - 0.15, G0 + 0.2, zc, 0xb8b4ab);
  box(0.42, 0.08, len, S.wallOut - 0.15, G0 + 1.2, zc, 0xd2cec4);
  for (let z = z0 + 10; z < z1; z += 10) box(0.05, G0 + 5.3, 0.06, S.wallOut + 0.01, -4, z, 0x55524d); // expansion joints
  box(wallW + 0.1, 0.15, 0.1, wx, G0, z0, 0x9d9a93);
  // a stair down to the water every 60 m, cut into the sea face
  for (let z = z0 + 30; z < z1 - 10; z += 60) for (let k = 0; k < 8; k++) box(0.6, 0.18, 2.4, S.wallOut + 0.3 + k * 0.3, G0 - 0.18 * (k + 1) - 0.3, z, 0xa7a39a);

  // green belt with an edging kerb on both sides
  const beltW = S.wallIn - S.belt;
  const grass = new THREE.BoxGeometry(beltW, 0.4, len); grass.translate((S.belt + S.wallIn) / 2, G0, zc); // top 0.2 m above the road, clear of the ground below
  box(0.2, 0.45, len, S.belt + 0.1, G0 - 0.2, zc, 0xbab6ad); box(0.2, 0.45, len, S.wallIn - 0.1, G0 - 0.2, zc, 0xbab6ad);

  // walkway: paving, kerb to the road
  const walkW = S.belt - S.walk;
  const walk = new THREE.BoxGeometry(walkW, 0.4, len); walk.translate((S.walk + S.belt) / 2, G0 - 0.05, zc); // top 0.15 m above the road
  const uv = walk.attributes.uv; // pavers: repeat the pattern every 2 m along and across
  const pos = walk.attributes.position;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, (pos.getX(i) - S.walk) / 2, (pos.getZ(i) - z0) / 2);
  box(0.25, 0.32, len, S.walk + 0.12, G0 - 0.17, zc, 0xc9c5bb);

  // lamps on the sea side of the walkway, benches on the belt facing the sea, trees along the belt
  for (let z = z0 + 6; z < z1; z += 24) {
    box(0.16, 6.2, 0.16, S.belt - 0.4, G0 + 0.15, z, 0x2f3338);
    box(1.4, 0.1, 0.12, S.belt - 0.4 - 0.6, G0 + 6.2, z, 0x2f3338);
    const h = new THREE.SphereGeometry(0.3, 8, 6); h.translate(S.belt - 1.3, G0 + 6.05, z); glow.push(colored(h, C(0xffd08a)));
    footprints.push([S.belt - 0.4, z, 0.6, 0.6]);
  }
  for (let z = z0 + 18; z < z1; z += 24) {
    const bx = S.belt + 1.6;
    box(0.5, 0.08, 1.9, bx, G0 + 0.45, z, 0x8a5a36); box(0.08, 0.5, 1.9, bx - 0.3, G0 + 0.55, z, 0x8a5a36);
    box(0.5, 0.45, 0.1, bx, G0, z - 0.85, 0x3a3a3a); box(0.5, 0.45, 0.1, bx, G0, z + 0.85, 0x3a3a3a);
    spots.push([bx, z]);
  }
  for (let z = z0 + 8; z < z1; z += 11 + r() * 5) {
    const x = (S.belt + S.wallIn) / 2 + (r() - 0.5) * 3.5;
    const q = r(); trees.push([x, z, q < 0.4 ? 'palm' : q < 0.7 ? 'broad' : 'chinar']);
  }

  // rock armour at the foot of the wall
  const rocks = Math.floor(len / 1.4 * 3);
  const rockGeo = new THREE.IcosahedronGeometry(1, 0);
  const rockMat = patchStandard(new THREE.MeshStandardMaterial({ color: 0x6f6a63, roughness: 0.9, flatShading: true }), { wet: 1 });
  const rm = new THREE.InstancedMesh(rockGeo, rockMat, rocks); rm.receiveShadow = true;
  const m4 = new THREE.Matrix4(), q4 = new THREE.Quaternion(), e = new THREE.Euler(), v = new THREE.Vector3(), sc = new THREE.Vector3();
  for (let i = 0; i < rocks; i++) {
    const row = i % 3, z = z0 + (i / 3 | 0) * 1.4 + r() * 0.8;
    const x = S.wallOut + 0.8 + row * 1.6 + r() * 0.6, s = 0.7 + r() * 0.8;
    e.set(r() * 3, r() * 3, r() * 3); q4.setFromEuler(e);
    m4.compose(v.set(x, 0.9 - row * 0.9 + r() * 0.3, z), q4, sc.set(s, s * (0.6 + r() * 0.4), s)); rm.setMatrixAt(i, m4);
  }
  group.add(rm);

  // materials
  const mat = patchStandard(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 }), { wet: 1 });
  const sm = new THREE.Mesh(mergeGeometries(solid), mat); sm.castShadow = true; sm.receiveShadow = true; group.add(sm);
  const grassMat = patchStandard(new THREE.MeshStandardMaterial({ color: G.uGrass.value, roughness: 0.95 }), { wet: 1 });
  const gm = new THREE.Mesh(grass, grassMat); gm.receiveShadow = true; group.add(gm);
  const cv = document.createElement('canvas'); cv.width = cv.height = 128; const cx = cv.getContext('2d');
  cx.fillStyle = '#b9ae9c'; cx.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 4; i++) for (let j = 0; j < 8; j++) { cx.fillStyle = `hsl(${30 + (i * 7 + j * 3) % 12},${14 + (i + j) % 3 * 4}%,${62 + ((i * 5 + j * 3) % 7)}%)`; cx.fillRect(i * 32 + 1 + (j % 2) * 16, j * 16 + 1, 30, 14); }
  const tex = new THREE.CanvasTexture(cv); tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
  const walkMat = patchStandard(new THREE.MeshStandardMaterial({ map: tex, roughness: 0.75 }), { wet: 1 });
  const wm = new THREE.Mesh(walk, walkMat); wm.receiveShadow = true; group.add(wm);
  const glowMat = new THREE.MeshStandardMaterial({ vertexColors: true, emissive: 0xffc27a, emissiveIntensity: 0.2 });
  group.add(new THREE.Mesh(mergeGeometries(glow), glowMat));

  footprints.push([(S.walk + S.wallOut) / 2, zc, (S.wallOut - S.walk) / 2 + 1, len / 2]);
  // what walkers bump into: the parapet, lamp posts and benches (the belt and walkway stay open)
  const colliders = [[S.wallOut - 0.3, zc, 0.35, len / 2, 1.2]];
  for (let z = z0 + 6; z < z1; z += 24) colliders.push([S.belt - 0.4, z, 0.2, 0.2, 7]);
  for (const [bx, bz] of spots) colliders.push([bx, bz, 0.35, 1.0, 1]);
  labels.push({ name: 'Seafront promenade', x: S.belt + 2, y: 0, z: z0 + 70, kind: 'landmark' });
  const tris = (sm.geometry.index ? sm.geometry.index.count : sm.geometry.attributes.position.count) / 3 + rocks * 20;
  return {
    group, footprints, colliders, labels, trees, spots, tris,
    setNight: (n) => { glowMat.emissiveIntensity = 0.2 + n * 6; grassMat.color.copy(G.uGrass.value); },
  };
}
