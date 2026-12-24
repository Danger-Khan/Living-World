import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { CITY, SEAFRONT } from './world.js';
import { patchStandard } from './globals.js';

// A stone quay wall along the city's south side, where the city blocks meet the sea. It follows
// the outermost edge of the land in one smooth line, with a paved strip behind it, so the city
// ends in a clean wall instead of a ragged bank. The east side already has its sea wall, and the
// beach and village coast stay natural.
export function buildQuayWall(W, G0) {
  const wet = (x, z) => W.land(x, z) < 0.5 || W.riverInfo(x, z).d < W.riverInfo(x, z).width * 0.5 + 2;
  const xs = [], zs = [];
  for (let x = CITY.x0 - 6; x <= SEAFRONT.wallOut; x += 2) {
    let z = CITY.z1 - 40;
    if (wet(x, z)) continue;
    while (z < CITY.z1 + 120 && !wet(x, z + 0.5)) z += 0.5;
    if (z >= CITY.z1 + 120) continue;
    xs.push(x); zs.push(z);
  }
  const group = new THREE.Group(); group.name = 'quayWall';
  if (xs.length < 4) return { group, colliders: [], tris: 0 };
  // outermost land within a few metres, then smoothed, so every bump of the bank stays behind the wall
  const zm = zs.map((_, i) => Math.max(...zs.slice(Math.max(0, i - 3), i + 4)) + 0.8);
  const zl = zm.map((_, i) => { const w = zm.slice(Math.max(0, i - 3), i + 4); return w.reduce((a, b) => a + b, 0) / w.length; });
  const top = G0 + 1.3, base = -4.5, T = 1.3;
  const pos = [], col = [], idx = [];
  const stone = new THREE.Color(0x9a9387), cap = new THREE.Color(0xc2bcae), pave = new THREE.Color(0xa8a297);
  const quad = (a, b, c, d, cl) => { const k = pos.length / 3; pos.push(...a, ...b, ...c, ...d); for (let i = 0; i < 4; i++) col.push(cl.r, cl.g, cl.b); idx.push(k, k + 1, k + 2, k, k + 2, k + 3); };
  for (let i = 1; i < xs.length; i++) {
    const x0 = xs[i - 1], x1 = xs[i], z0 = zl[i - 1], z1 = zl[i];
    if (x1 - x0 > 2.5) continue; // a gap (river) between two pieces
    const shade = stone.clone().multiplyScalar(0.92 + 0.08 * Math.sin(i * 1.7));
    quad([x0, base, z0], [x1, base, z1], [x1, top, z1], [x0, top, z0], shade);                      // sea face
    quad([x0, top, z0], [x1, top, z1], [x1, top, z1 - T], [x0, top, z0 - T], cap);                 // coping
    quad([x0, top, z0 - T], [x1, top, z1 - T], [x1, G0 + 0.03, z1 - T], [x0, G0 + 0.03, z0 - T], shade); // land side of the parapet
    quad([x0, G0 + 0.02, z0 - T], [x1, G0 + 0.02, z1 - T], [x1, G0 + 0.02, z1 - 9], [x0, G0 + 0.02, z0 - 9], pave); // paved quay behind it
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  geo.setIndex(idx); geo.computeVertexNormals();
  const mat = patchStandard(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, side: THREE.DoubleSide }), { rim: 0.4, wet: 1 });
  const m = new THREE.Mesh(geo, mat); m.castShadow = m.receiveShadow = true; group.add(m);
  // bollards along the edge
  const bol = [];
  for (let i = 0; i < xs.length; i += 6) { const g = new THREE.CylinderGeometry(0.25, 0.3, 0.7, 8); g.translate(xs[i], top + 0.35, zl[i] - T * 0.5); bol.push(g); }
  if (bol.length) group.add(new THREE.Mesh(mergeGeometries(bol), new THREE.MeshStandardMaterial({ color: 0x2b2b2b, roughness: 0.6 })));
  const colliders = xs.map((x, i) => [x, zl[i] - T / 2, 1.1, T / 2 + 0.3, top - G0]);
  return { group, colliders, tris: idx.length / 3 };
}
