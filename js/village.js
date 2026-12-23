import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { mulberry32 } from './noise.js';
import { VILLAGE } from './world.js';
import { patchStandard } from './globals.js';

function colored(geo, c) {
  const g = geo.index ? geo.toNonIndexed() : geo; const n = g.attributes.position.count, a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; }
  g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g;
}
// A KP village: flat-roofed mud and brick houses with courtyard walls, a mosque,
// a hujra (guest house), small shops, lanterns, haystacks and a tube-well.
export function buildVillage(W, Q, seed, app) {
  const r = mulberry32(seed * 31 + 9);
  const group = new THREE.Group(); group.name = 'village';
  const solid = [], glow = [], footprints = [], lamps = [], labels = [], houses = [];
  const C = (h) => new THREE.Color(h);
  const box = (w, h, d, x, y, z, c, ry = 0, list = solid) => { const g = new THREE.BoxGeometry(w, h, d); g.translate(0, h / 2, 0); g.rotateY(ry); g.translate(x, y, z); list.push(colored(g, typeof c === 'number' ? C(c) : c)); };
  const mud = ['#b08a62', '#c29a6d', '#a47b55', '#d2b48c', '#9c7a5a', '#c8a27a', '#b5704f'];
  let tries = 0;
  while (houses.length < 34 && tries++ < 900) {
    const ang = r() * Math.PI * 2, rad = 8 + Math.sqrt(r()) * (VILLAGE.r - 10);
    const x = VILLAGE.x + Math.cos(ang) * rad, z = VILLAGE.z + Math.sin(ang) * rad;
    const ri = W.riverInfo(x, z); if (ri.d < ri.width * 0.5 + 10) continue;
    const w = 6 + r() * 5, d = 6 + r() * 4;
    if (houses.some((h) => Math.abs(h.x - x) < (h.w + w) / 2 + 5 && Math.abs(h.z - z) < (h.d + d) / 2 + 5)) continue;
    const y = Math.min(W.h(x - w / 2, z - d / 2), W.h(x + w / 2, z + d / 2), W.h(x, z)) - 0.3;
    const ry = Math.round(r() * 3) * Math.PI / 2 + (r() - 0.5) * 0.2;
    const c = C(mud[Math.floor(r() * mud.length)]).multiplyScalar(0.85 + r() * 0.3);
    const storeys = r() < 0.25 ? 2 : 1, hh = 3.2 * storeys;
    box(w, hh + 0.6, d, x, y, z, c, ry);
    box(w + 0.3, 0.7, d + 0.3, x, y + hh + 0.6, z, c.clone().multiplyScalar(0.85), ry); // parapet
    // courtyard wall in front
    const fx = Math.sin(ry), fz = Math.cos(ry);
    box(w + 6, 2.2, 0.4, x + fx * (d / 2 + 6), y, z + fz * (d / 2 + 6), c.clone().multiplyScalar(0.9), ry);
    // door and windows
    box(1.2, 2.1, 0.12, x + fx * (d / 2 + 0.05), y, z + fz * (d / 2 + 0.05), C(['#3d6b8f', '#6b3d2a', '#2f6b4a'][Math.floor(r() * 3)]), ry);
    const win = new THREE.BoxGeometry(0.9, 0.9, 0.1); win.translate(0, 0, 0); win.rotateY(ry); win.translate(x + fx * (d / 2 + 0.06) + Math.cos(ry) * 1.8, y + 1.6, z + fz * (d / 2 + 0.06) - Math.sin(ry) * 1.8); glow.push(colored(win, C(0xffa040)));
    if (r() < 0.5) box(0.9, 0.9, 0.9, x + (r() - 0.5) * (w - 2), y + hh + 0.6, z + (r() - 0.5) * (d - 2), C(0x1a1a1a)); // water tank
    houses.push({ x, z, w, d, y, ry, door: [x + fx * (d / 2 + 2), z + fz * (d / 2 + 2)] });
    footprints.push([x, z, w / 2 + 3, d / 2 + 3]);
  }
  // mosque with a dome and minaret
  const mx = VILLAGE.x + 4, mz = VILLAGE.z - 4, my = W.h(mx, mz) - 0.3;
  box(12, 6, 10, mx, my, mz, C(0xeeeae0));
  const dm = new THREE.SphereGeometry(4.2, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2); dm.translate(mx, my + 6, mz); solid.push(colored(dm, C(0xf4f2ec)));
  const mn = new THREE.CylinderGeometry(0.7, 0.9, 16, 10); mn.translate(mx + 6.5, my + 8, mz - 5); solid.push(colored(mn, C(0xece6d8)));
  const mc = new THREE.ConeGeometry(0.9, 2.2, 10); mc.translate(mx + 6.5, my + 17.1, mz - 5); solid.push(colored(mc, C(0x2c7a4b)));
  const mg = new THREE.SphereGeometry(0.4, 8, 6); mg.translate(mx + 6.5, my + 15.3, mz - 5); glow.push(colored(mg, C(0x7dffb0)));
  footprints.push([mx, mz, 8, 7]);
  labels.push({ name: 'Village', x: VILLAGE.x, y: 26, z: VILLAGE.z, kind: 'district' });
  // hujra (guest house) with a veranda
  const hx = VILLAGE.x - 20, hz = VILLAGE.z + 14, hy = W.h(hx, hz) - 0.3;
  box(14, 3.6, 7, hx, hy, hz, C(0xc9a27a)); box(14, 0.4, 4, hx, hy + 3.4, hz + 5.5, C(0x7a5a3a));
  for (let k = 0; k < 5; k++) box(0.3, 3.4, 0.3, hx - 6.5 + k * 3.25, hy, hz + 7.3, C(0x6b4a2b));
  footprints.push([hx, hz, 8, 7]);
  // lanterns on poles along the lanes; their light pools reach the ground shader
  for (let k = 0; k < 16; k++) {
    const h = houses[Math.floor(r() * houses.length)]; if (!h) break;
    const x = h.door[0] + (r() - 0.5) * 3, z = h.door[1] + (r() - 0.5) * 3, y = W.h(x, z);
    box(0.12, 3.2, 0.12, x, y, z, C(0x3a2a1a));
    const lg = new THREE.SphereGeometry(0.35, 8, 6); lg.scale(1, 1.3, 1); lg.translate(x, y + 3.4, z); glow.push(colored(lg, C(0xff9a3c)));
    lamps.push([x, z, 5]);
  }
  // haystacks and a tube-well hut in the fields
  const stacks = [];
  for (let k = 0; k < 22; k++) {
    const x = -190 + r() * 270, z = 60 + r() * 150; const m = W.masks(x, z); if (m.farm < 0.6) continue;
    const ri = W.riverInfo(x, z); if (ri.d < ri.width * 0.5 + 6) continue;
    const y = W.h(x, z) - 0.2, s = 0.5 + r() * 0.35;
    const c = new THREE.ConeGeometry(2.2 * s, 3.6 * s, 9); c.translate(x, y + 1.8 * s + 1.2 * s, z); solid.push(colored(c, C(0xc8a24a)));
    const b = new THREE.CylinderGeometry(2.2 * s, 2.0 * s, 1.2 * s, 9); b.translate(x, y + 0.6 * s, z); solid.push(colored(b, C(0xb8923a)));
    stacks.push([x, z]); footprints.push([x, z, 2.5 * s, 2.5 * s]);
  }
  const tx = -110, tz = 130, ty = W.h(tx, tz);
  box(4, 3, 4, tx, ty, tz, C(0xd8cfc0)); box(2, 0.6, 2.5, tx + 3, ty, tz, C(0x6a8fa8));
  labels.push({ name: 'Farmland', x: -80, y: 20, z: 140, kind: 'district' });

  const mat = patchStandard(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92 }), { rim: 0.7, wet: 1 });
  const mesh = new THREE.Mesh(mergeGeometries(solid), mat); mesh.castShadow = mesh.receiveShadow = true; group.add(mesh);
  const glowMat = new THREE.MeshStandardMaterial({ vertexColors: true, color: 0x222222, emissive: 0xffffff, emissiveIntensity: 0 });
  group.add(new THREE.Mesh(mergeGeometries(glow), glowMat));
  // two real point lights for the lantern glow near the mosque
  const pl = [];
  for (const [x, z] of [[mx - 6, mz + 8], [hx, hz + 8]]) { const p = new THREE.PointLight(0xff9a50, 0, 28, 1.6); p.position.set(x, W.h(x, z) + 3.5, z); group.add(p); pl.push(p); }
  function setNight(n) { glowMat.emissiveIntensity = 0.1 + n * 5; pl.forEach((p) => p.intensity = n * 60); }
  return { group, footprints, lamps, labels, houses, stacks, mosque: [mx, mz], hujra: [hx, hz], setNight };
}
