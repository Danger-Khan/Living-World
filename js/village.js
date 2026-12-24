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
export function buildVillage(W, Q, seed, app, osm = null) {
  const r = mulberry32(seed * 31 + 9);
  const group = new THREE.Group(); group.name = 'village';
  const solid = [], glow = [], footprints = [], lamps = [], labels = [], houses = [];
  const C = (h) => new THREE.Color(h);
  const box = (w, h, d, x, y, z, c, ry = 0, list = solid) => { const g = new THREE.BoxGeometry(w, h, d); g.translate(0, h / 2, 0); g.rotateY(ry); g.translate(x, y, z); list.push(colored(g, typeof c === 'number' ? C(c) : c)); };
  // storybook style (Imaad's choice): warm cream and pastel plaster walls under tiled roofs
  const mud = ['#f1e4c8', '#ead7b0', '#f4eee0', '#e9c9a0', '#f3dcc0', '#e6d2b8', '#f0d8a8'];
  // Jhagra (Tehsil Chamkani, Peshawar) from OpenStreetMap: its real lanes, at half scale, with the
  // houses built along them facing the lane. OpenStreetMap has no buildings mapped there yet.
  const cands = [], laneGeo = [], lanePts = [];
  if (osm && osm.roads.length) {
    const segs = []; for (const rd of osm.roads) for (let i = 1; i < rd.p.length; i++) segs.push([rd.p[i - 1], rd.p[i]]);
    let best = null;
    for (let cx = -300; cx <= 300; cx += 10) for (let cz = -300; cz <= 300; cz += 10) {
      let L = 0; for (const [a, b] of segs) if (Math.hypot((a[0] + b[0]) / 2 - cx, (a[1] + b[1]) / 2 - cz) < 110) L += Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (!best || L > best.L) best = { L, cx, cz };
    }
    const T = (p) => [VILLAGE.x + (p[0] - best.cx) * 0.5, VILLAGE.z + (p[1] - best.cz) * 0.5];
    for (const rd of osm.roads) {
      const pts = rd.p.map(T);
      for (let i = 1; i < pts.length; i++) {
        const a = pts[i - 1], b = pts[i], L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.ceil(L / 2);
        for (let k = 0; k < n; k++) {
          const x0 = a[0] + (b[0] - a[0]) * k / n, z0 = a[1] + (b[1] - a[1]) * k / n, x1 = a[0] + (b[0] - a[0]) * (k + 1) / n, z1 = a[1] + (b[1] - a[1]) * (k + 1) / n;
          if (Math.hypot(x0 - VILLAGE.x, z0 - VILLAGE.z) > VILLAGE.r - 2) continue;
          const ri = W.riverInfo(x0, z0); if (ri.d < ri.width * 0.5 + 2) continue;
          const sl = Math.hypot(x1 - x0, z1 - z0) || 1, ux = (x1 - x0) / sl, uz = (z1 - z0) / sl;
          const g = new THREE.PlaneGeometry(3.2, sl + 0.6); g.rotateX(-Math.PI / 2); g.rotateY(Math.atan2(ux, uz)); g.translate((x0 + x1) / 2, Math.max(W.h(x0, z0), W.h(x1, z1)) + 0.3, (z0 + z1) / 2);
          laneGeo.push(colored(g, C(0x9a7c58))); lanePts.push([(x0 + x1) / 2, (z0 + z1) / 2]);
          if (k % 5 === 2) for (const side of [1, -1]) { const nx = uz * side, nz = -ux * side, off = 1.6 + 0.8 + 7.5 + 5; /* lane edge, verge, courtyard, then the house */ cands.push([x0 + nx * off, z0 + nz * off, Math.atan2(-nx, -nz)]); }
        }
      }
    }
    for (let i = cands.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [cands[i], cands[j]] = [cands[j], cands[i]]; }
  }
  let tries = 0, ci = 0;
  const houseSolid = [], hbox = (w, h, d, x, y, z, c, ry = 0) => box(w, h, d, x, y, z, c, ry, houseSolid);
  while (houses.length < 34 && tries++ < 900) {
    let x, z, ryLane = null;
    if (ci < cands.length) { [x, z, ryLane] = cands[ci++]; }
    else { const ang = r() * Math.PI * 2, rad = 8 + Math.sqrt(r()) * (VILLAGE.r - 10); x = VILLAGE.x + Math.cos(ang) * rad; z = VILLAGE.z + Math.sin(ang) * rad; }
    if (Math.hypot(x - VILLAGE.x, z - VILLAGE.z) > VILLAGE.r) continue;
    const ri = W.riverInfo(x, z); if (ri.d < ri.width * 0.5 + 10) continue;
    const w = 6 + r() * 5, d = 6 + r() * 4;
    const gap = ryLane !== null ? 2.5 : 5;
    if (lanePts.some((p) => Math.hypot(p[0] - x, p[1] - z) < Math.max(w, d) / 2 + 2.2)) continue; // never on a lane
    // house plus its courtyard, as a circle round the middle of both, so turned houses never touch
    const reach = (hw, hd) => Math.hypot(hw, hd + 7.5) / 2;
    if (houses.some((h) => Math.hypot((h.x + Math.sin(h.ry) * 3.7) - x, (h.z + Math.cos(h.ry) * 3.7) - z) < reach(h.w, h.d) + reach(w, d) + gap - 3)) continue;
    const y = Math.min(W.h(x - w / 2, z - d / 2), W.h(x + w / 2, z + d / 2), W.h(x, z)) - 0.3;
    const ry = ryLane ?? Math.round(r() * 3) * Math.PI / 2 + (r() - 0.5) * 0.2;
    const c = C(mud[Math.floor(r() * mud.length)]).multiplyScalar(0.85 + r() * 0.3);
    const storeys = r() < 0.25 ? 2 : 1, hh = 3.2 * storeys;
    hbox(w, hh + 0.6, d, x, y, z, c, ry);
    hbox(w + 0.3, 0.7, d + 0.3, x, y + hh + 0.6, z, c.clone().multiplyScalar(0.85), ry); // parapet
    // courtyard wall in front
    const fx = Math.sin(ry), fz = Math.cos(ry);
    hbox(w + 6, 2.2, 0.4, x + fx * (d / 2 + 6), y, z + fz * (d / 2 + 6), c.clone().multiplyScalar(0.9), ry);
    // door and windows
    hbox(1.2, 2.1, 0.12, x + fx * (d / 2 + 0.05), y, z + fz * (d / 2 + 0.05), C(['#3d6b8f', '#6b3d2a', '#2f6b4a'][Math.floor(r() * 3)]), ry);
    const win = new THREE.BoxGeometry(0.9, 0.9, 0.1); win.translate(0, 0, 0); win.rotateY(ry); win.translate(x + fx * (d / 2 + 0.06) + Math.cos(ry) * 1.8, y + 1.6, z + fz * (d / 2 + 0.06) - Math.sin(ry) * 1.8); glow.push(colored(win, C(0xffa040)));
    if (r() < 0.5) hbox(0.9, 0.9, 0.9, x + (r() - 0.5) * (w - 2), y + hh + 0.6, z + (r() - 0.5) * (d - 2), C(0x1a1a1a)); // water tank
    houses.push({ x, z, w, d, y, ry, storeys, tint: c.getHex(), door: [x + fx * (d / 2 + 2), z + fz * (d / 2 + 2)] });
    footprints.push([x, z, w / 2 + 3, d / 2 + 3]);
    footprints.push([x + Math.sin(ry) * (d / 2 + 3.5), z + Math.cos(ry) * (d / 2 + 3.5), w / 2 + 2.8, 3.8 + 2.6]); // the courtyard in front
  }
  // mosque with a dome and minaret
  const mx = VILLAGE.x + 4, mz = VILLAGE.z - 4, my = W.h(mx, mz) - 0.3;
  box(12, 6, 10, mx, my, mz, C(0xeeeae0));
  const dm = new THREE.SphereGeometry(4.2, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2); dm.translate(mx, my + 6, mz); solid.push(colored(dm, C(0xf4f2ec)));
  const mn = new THREE.CylinderGeometry(0.7, 0.9, 16, 10); mn.translate(mx + 6.5, my + 8, mz - 5); solid.push(colored(mn, C(0xece6d8)));
  const mc = new THREE.ConeGeometry(0.9, 2.2, 10); mc.translate(mx + 6.5, my + 17.1, mz - 5); solid.push(colored(mc, C(0x2c7a4b)));
  const mg = new THREE.SphereGeometry(0.4, 8, 6); mg.translate(mx + 6.5, my + 15.3, mz - 5); glow.push(colored(mg, C(0x7dffb0)));
  footprints.push([mx, mz, 8, 7]);
  labels.push({ name: osm ? 'Jhagra village' : 'Village', x: VILLAGE.x, y: 26, z: VILLAGE.z, kind: 'district' });
  if (laneGeo.length) { const lm = new THREE.Mesh(mergeGeometries(laneGeo), patchStandard(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 }), { wet: 1 })); lm.receiveShadow = true; group.add(lm); }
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
  // simple box houses until the Blender houses load (and if they can't)
  const simpleHouses = new THREE.Mesh(mergeGeometries(houseSolid), mat); simpleHouses.castShadow = simpleHouses.receiveShadow = true; group.add(simpleHouses);
  // storybook tiled gable roofs: one merged mesh, each roof in bright tile colours with rows of tiles
  const ROOF = [0xd2473a, 0x3aa39a, 0x3f6fc4, 0xe0803a, 0xc0392b, 0x2f8f83, 0x5577d4];
  let roofMesh = null;
  function buildRoofs(topOf) {
    const pos = [], col = [], idx = [], c = new THREE.Color(), rr = mulberry32(seed + 77);
    const quad = (a, b, cc, d, k) => { const s = pos.length / 3; pos.push(...a, ...b, ...cc, ...d); for (let i = 0; i < 4; i++) col.push(k.r, k.g, k.b); idx.push(s, s + 1, s + 2, s, s + 2, s + 3); };
    houses.forEach((h) => {
      const base = C(ROOF[Math.floor(rr() * ROOF.length)]), top = topOf(h), rh = 1.6 + Math.min(h.w, h.d) * 0.14, ov = 0.6;
      const hw = h.w / 2 + ov, hd = h.d / 2 + ov, cs = Math.cos(h.ry), sn = Math.sin(h.ry);
      const P = (lx, y, lz) => [h.x + lx * cs + lz * sn, y, h.z - lx * sn + lz * cs]; // local x along the width, z along the depth
      const rows = 6;
      for (const side of [-1, 1]) for (let k = 0; k < rows; k++) { // tile rows from eave to ridge
        const z0 = side * hd * (1 - k / rows), z1 = side * hd * (1 - (k + 1) / rows), y0 = top + rh * k / rows, y1 = top + rh * (k + 1) / rows;
        c.copy(base).multiplyScalar(k % 2 ? 0.86 : 1.0);
        if (side > 0) quad(P(-hw, y0, z0), P(hw, y0, z0), P(hw, y1, z1), P(-hw, y1, z1), c); else quad(P(hw, y0, z0), P(-hw, y0, z0), P(-hw, y1, z1), P(hw, y1, z1), c);
      }
      c.setRGB(0.95, 0.93, 0.88); // white gable ends
      for (const sx of [-1, 1]) { const x = sx * (hw - ov * 0.9); const a = P(x, top, -hd + ov), b = P(x, top, hd - ov), t = P(x, top + rh * (1 - ov / hd), 0); const s0 = pos.length / 3; pos.push(...a, ...b, ...t); col.push(c.r, c.g, c.b, c.r, c.g, c.b, c.r, c.g, c.b); idx.push(s0, s0 + 1, s0 + 2, s0, s0 + 2, s0 + 1); }
      c.copy(base).multiplyScalar(0.7); quad(P(-hw, top + rh, -0.18), P(hw, top + rh, -0.18), P(hw, top + rh + 0.22, 0), P(-hw, top + rh + 0.22, 0), c); quad(P(hw, top + rh, 0.18), P(-hw, top + rh, 0.18), P(-hw, top + rh + 0.22, 0), P(hw, top + rh + 0.22, 0), c); // ridge cap
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.setIndex(idx); g.computeVertexNormals();
    if (roofMesh) { group.remove(roofMesh); roofMesh.geometry.dispose(); }
    roofMesh = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, side: THREE.DoubleSide }));
    roofMesh.castShadow = roofMesh.receiveShadow = true; roofMesh.name = 'roofs'; group.add(roofMesh);
  }
  buildRoofs((h) => h.y + 3.2 * h.storeys + 1.3);
  function useKit(kit) {
    const one = Object.keys(kit.variants).filter((n) => n.startsWith('vhouse_') && kit.variants[n].storeys === 1);
    const two = Object.keys(kit.variants).filter((n) => n.startsWith('vhouse_') && kit.variants[n].storeys === 2);
    if (!one.length) return 0;
    const placements = [], m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
    houses.forEach((h, i) => {
      const list = h.storeys > 1 && two.length ? two : one, name = list[i % list.length], v = kit.variants[name];
      const sx = THREE.MathUtils.clamp(h.w / v.W, 0.8, 1.25), sz = THREE.MathUtils.clamp(h.d / (v.Droom || h.d), 0.8, 1.25);
      q.setFromAxisAngle(up, h.ry);
      placements.push({ name, matrix: m4.compose(new THREE.Vector3(h.x, h.y + 0.25, h.z), q, new THREE.Vector3(sx, 1, sz)).clone(), tint: h.tint });
    });
    const baked = kit.bake(placements); group.add(baked); simpleHouses.visible = false;
    const top = new Map(); houses.forEach((h, i) => { const list = h.storeys > 1 && two.length ? two : one; top.set(h, h.y + 0.25 + (kit.variants[list[i % list.length]].H || 3.2 * h.storeys + 1)); });
    buildRoofs((h) => top.get(h));
    return baked.userData.tris;
  }
  const glowMat = new THREE.MeshStandardMaterial({ vertexColors: true, color: 0x222222, emissive: 0xffffff, emissiveIntensity: 0 });
  group.add(new THREE.Mesh(mergeGeometries(glow), glowMat));
  // two real point lights for the lantern glow near the mosque
  const pl = [];
  for (const [x, z] of [[mx - 6, mz + 8], [hx, hz + 8]]) { const p = new THREE.PointLight(0xff9a50, 0, 28, 1.6); p.position.set(x, W.h(x, z) + 3.5, z); group.add(p); pl.push(p); }
  function setNight(n) { glowMat.emissiveIntensity = 0.1 + n * 5; pl.forEach((p) => p.intensity = n * 60); }
  const laneFoot = lanePts.map((p) => [p[0], p[1], 2.4, 2.4]);
  return { group, footprints, laneFoot, lamps, labels, houses, stacks, mosque: [mx, mz], hujra: [hx, hz], setNight, useKit };
}
