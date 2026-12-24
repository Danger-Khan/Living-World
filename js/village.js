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
  // The whole village from OpenStreetMap: the village's own mapped outline (its residential area)
  // is fitted into the village circle, about a quarter of real size, and every mapped lane inside
  // it is laid out, with houses built along the lanes facing them. OpenStreetMap has no houses
  // mapped in the village, so the houses are placed along the real lanes, and where the map has
  // no lanes the gaps are filled with houses of our own.
  // the two roads from the city run into the village: nothing is built on them or right beside them
  const roadSegs = []; for (const R of app.outerRoads || []) for (let i = 1; i < R.length; i++) roadSegs.push([R[i - 1][0], R[i - 1][2], R[i][0], R[i][2]]);
  const roadDist = (x, z) => { let best = 1e9; for (const [ax, az, bx, bz] of roadSegs) { const dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz || 1; let u = ((x - ax) * dx + (z - az) * dz) / l2; u = Math.max(0, Math.min(1, u)); best = Math.min(best, Math.hypot(ax + dx * u - x, az + dz * u - z)); } return best; };
  const ROAD_HALF = 4;
  const cands = [], laneGeo = [], lanePts = [], mapInfo = { scale: 0, outline: false, laneM: 0, alongLanes: 0, filled: 0 };
  if (osm && osm.roads.length) {
    const segs = []; for (const rd of osm.roads) for (let i = 1; i < rd.p.length; i++) segs.push([rd.p[i - 1], rd.p[i]]);
    // the village outline: the mapped residential area that holds the place's own centre
    const res = (osm.areas || []).filter((a) => a.type === 'residential').map((a) => {
      const xs = a.p.map((p) => p[0]), zs = a.p.map((p) => p[1]);
      return { x0: Math.min(...xs), x1: Math.max(...xs), z0: Math.min(...zs), z1: Math.max(...zs) };
    }).find((b) => b.x0 < 0 && b.x1 > 0 && b.z0 < 0 && b.z1 > 0);
    let best, S;
    if (res) { best = { cx: (res.x0 + res.x1) / 2, cz: (res.z0 + res.z1) / 2 }; S = (VILLAGE.r * 2 * 0.9) / Math.max(res.x1 - res.x0, res.z1 - res.z0); }
    else { // no outline mapped: the densest patch of lanes, at half scale
      best = null; S = 0.5;
      for (let cx = -300; cx <= 300; cx += 10) for (let cz = -300; cz <= 300; cz += 10) {
        let L = 0; for (const [a, b] of segs) if (Math.hypot((a[0] + b[0]) / 2 - cx, (a[1] + b[1]) / 2 - cz) < 110) L += Math.hypot(b[0] - a[0], b[1] - a[1]);
        if (!best || L > best.L) best = { L, cx, cz };
      }
    }
    const T = (p) => [VILLAGE.x + (p[0] - best.cx) * S, VILLAGE.z + (p[1] - best.cz) * S];
    mapInfo.scale = S; mapInfo.outline = !!res;
    for (const rd of osm.roads) {
      const pts = rd.p.map(T);
      for (let i = 1; i < pts.length; i++) {
        const a = pts[i - 1], b = pts[i], L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.ceil(L / 2);
        for (let k = 0; k < n; k++) {
          const x0 = a[0] + (b[0] - a[0]) * k / n, z0 = a[1] + (b[1] - a[1]) * k / n, x1 = a[0] + (b[0] - a[0]) * (k + 1) / n, z1 = a[1] + (b[1] - a[1]) * (k + 1) / n;
          if (Math.hypot(x0 - VILLAGE.x, z0 - VILLAGE.z) > VILLAGE.r - 2) continue;
          const ri = W.riverInfo(x0, z0); if (ri.d < ri.width * 0.5 + 2) continue;
          if (roadDist((x0 + x1) / 2, (z0 + z1) / 2) < ROAD_HALF + 0.4) continue; // the lane stops at the road's edge and joins it there
          const sl = Math.hypot(x1 - x0, z1 - z0) || 1, ux = (x1 - x0) / sl, uz = (z1 - z0) / sl;
          const g = new THREE.PlaneGeometry(3.2, sl + 0.6); g.rotateX(-Math.PI / 2); g.rotateY(Math.atan2(ux, uz)); g.translate((x0 + x1) / 2, Math.max(W.h(x0, z0), W.h(x1, z1)) + 0.3, (z0 + z1) / 2);
          laneGeo.push(colored(g, C(0x9a7c58))); lanePts.push([(x0 + x1) / 2, (z0 + z1) / 2]); mapInfo.laneM += sl;
          if (k % 5 === 2) for (const side of [1, -1]) { const nx = uz * side, nz = -ux * side, off = 1.6 + 0.8 + 7.5 + 5; /* lane edge, verge, courtyard, then the house */ cands.push([x0 + nx * off, z0 + nz * off, Math.atan2(-nx, -nz)]); }
        }
      }
    }
    for (let i = cands.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [cands[i], cands[j]] = [cands[j], cands[i]]; }
  }
  // One joined house: stone plinth on the ground, four closed walls with a door and framed windows,
  // a storey band, and a tiled gable roof whose eaves sit on the wall tops, plus a courtyard whose
  // walls start at the house's front corners. Built in the house's own frame (front = +z), then
  // turned and placed, so every part shares the same corners and nothing floats or gaps.
  const ROOF = [0xd2473a, 0x3aa39a, 0x3f6fc4, 0xe0803a, 0xc0392b, 0x2f8f83, 0x5577d4];
  function quadGeo(a, b, c, d) { // two triangles, both windings, with a colour slot filled later
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([...a, ...b, ...c, ...a, ...c, ...d, ...a, ...c, ...b, ...a, ...d, ...c], 3));
    g.computeVertexNormals(); return g;
  }
  function triGeo(a, b, c) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([...a, ...b, ...c, ...a, ...c, ...b], 3)); g.computeVertexNormals(); return g; }
  function buildHouse(w, d, x, y, z, ry, storeys, wallC, rr) {
    // ground under the four corners and the courtyard: the plinth reaches from the lowest point
    // to just above the highest, so no wall is buried on a slope and none hangs in the air
    const cs = Math.cos(ry), sn = Math.sin(ry), gAt = (lx, lz) => W.h(x + lx * cs + lz * sn, z - lx * sn + lz * cs);
    const gs = [[-w / 2, -d / 2], [w / 2, -d / 2], [-w / 2, d / 2], [w / 2, d / 2], [0, 0]].map(([a, b]) => gAt(a, b));
    const gmin = Math.min(...gs), gmax = Math.max(...gs);
    const P = [], GL = [], hw = w / 2, hd = d / 2, H = 2.9 * storeys, t = 0.28, F = gmax + 0.3, top = F + H;
    y = gmin;
    const B = (bw, bh, bd, lx, ly, lz, c, list = P) => { const g = new THREE.BoxGeometry(bw, bh, bd); g.deleteAttribute('uv'); g.translate(lx, ly + bh / 2, lz); list.push(colored(g, typeof c === 'number' ? C(c) : c)); };
    const Q = (a, b, c2, d2, c) => P.push(colored(quadGeo(a, b, c2, d2), c));
    const trim = C(0xf6f3ea), stone = C(0xb3a690), wood = C(['#7a4a2b', '#3d6b8f', '#2f6b4a', '#8f3d3d'][Math.floor(rr() * 4)]);
    B(w + 0.6, F - y + 1.6, d + 0.6, 0, y - 1.6, 0, stone);                         // plinth, sunk into the ground
    B(w, H, t, 0, F, -hd + t / 2, wallC);                                             // back wall
    for (const sx of [-1, 1]) B(t, H, d - 2 * t, sx * (hw - t / 2), F, 0, wallC);     // side walls
    const dx = (rr() - 0.5) * (w - 3.2), dw = 1.25, dh = 2.25;                        // front wall around the door
    B(dx - dw / 2 + hw, H, t, (-hw + dx - dw / 2) / 2, F, hd - t / 2, wallC);
    B(hw - dx - dw / 2, H, t, (hw + dx + dw / 2) / 2, F, hd - t / 2, wallC);
    B(dw, H - dh, t, dx, F + dh, hd - t / 2, wallC);
    B(dw, dh, 0.08, dx, F, hd - t + 0.04, wood);                                     // door leaf, set back in the opening
    B(dw + 0.24, 0.14, 0.1, dx, F + dh, hd + 0.03, trim); for (const s of [-1, 1]) B(0.12, dh, 0.1, dx + s * (dw / 2 + 0.06), F, hd + 0.03, trim);
    B(dw + 0.6, 0.18, 0.7, dx, F - 0.18, hd + 0.35, stone);                           // door step
    for (let k = 1; k < storeys; k++) B(w + 0.08, 0.16, d + 0.08, 0, F + 2.9 * k - 0.08, 0, trim); // storey band
    B(w + 0.06, 0.14, d + 0.06, 0, top - 0.14, 0, trim);                              // band under the eaves
    const win = (lx, lz, ly, side) => { // framed window with a sill and warm glass (lit at night)
      const fw = 0.95, fh = 1.0, out = 0.05;
      if (side === 'z') { B(fw + 0.2, fh + 0.2, 0.06, lx, ly - 0.1, lz + out * Math.sign(lz), trim); B(fw, fh, 0.04, lx, ly, lz + (out + 0.04) * Math.sign(lz), C(0x26384a), GL); B(fw + 0.35, 0.1, 0.22, lx, ly - 0.16, lz + 0.11 * Math.sign(lz), trim); }
      else { B(0.06, fh + 0.2, fw + 0.2, lx + out * Math.sign(lx), ly - 0.1, lz, trim); B(0.04, fh, fw, lx + (out + 0.04) * Math.sign(lx), ly, lz, C(0x26384a), GL); B(0.22, 0.1, fw + 0.35, lx + 0.11 * Math.sign(lx), ly - 0.16, lz, trim); }
    };
    for (let k = 0; k < storeys; k++) {
      const wy = F + 2.9 * k + 1.0;
      for (const fx of [-hw + 1.4, hw - 1.4]) if (Math.abs(fx - dx) > 1.6 || k > 0) win(fx, hd, wy, 'z');
      if (k > 0) win(dx, hd, wy, 'z');
      win(0, -hd, wy, 'z');
      for (const sx of [-1, 1]) win(sx * hw, 0, wy, 'x');
    }
    // gable roof, ridge along the width; eaves overhang and tuck down over the wall tops
    const ox = 0.45, oz = 0.6, rh = 0.55 * hd + 0.4, slope = rh / hd, th = 0.16, rows = 6, base = C(ROOF[Math.floor(rr() * ROOF.length)]);
    const yAt = (zz) => top + rh - Math.abs(zz) * slope;
    for (const side of [-1, 1]) for (let k = 0; k < rows; k++) {
      const z0 = side * (hd + oz) * (1 - k / rows), z1 = side * (hd + oz) * (1 - (k + 1) / rows);
      const c = base.clone().multiplyScalar(k % 2 ? 0.86 : 1.0), y0 = yAt(z0) + 0.02, y1 = yAt(z1) + 0.02;
      Q([-hw - ox, y0, z0], [hw + ox, y0, z0], [hw + ox, y1, z1], [-hw - ox, y1, z1], c);             // tiles
      Q([-hw - ox, y0 - th, z0], [hw + ox, y0 - th, z0], [hw + ox, y1 - th, z1], [-hw - ox, y1 - th, z1], c.clone().multiplyScalar(0.55)); // underside
      if (k === 0) Q([-hw - ox, y0 - th, z0], [hw + ox, y0 - th, z0], [hw + ox, y0, z0], [-hw - ox, y0, z0], c.clone().multiplyScalar(0.7)); // eave edge
      for (const sx of [-1, 1]) Q([sx * (hw + ox), y0 - th, z0], [sx * (hw + ox), y1 - th, z1], [sx * (hw + ox), y1, z1], [sx * (hw + ox), y0, z0], c.clone().multiplyScalar(0.7)); // verge edge
    }
    for (const sx of [-1, 1]) P.push(colored(triGeo([sx * hw, top, -hd], [sx * hw, top, hd], [sx * hw, top + rh, 0]), wallC)); // gable ends close the roof space
    B(w + 2 * ox + 0.1, 0.22, 0.34, 0, top + rh - 0.05, 0, base.clone().multiplyScalar(0.7)); // ridge cap
    if (rr() < 0.6) B(0.55, rh * 0.6 + 0.9, 0.55, hw * 0.45, top + rh * 0.4, -hd * 0.35, C(0xa59a8a)); // chimney
    // courtyard: side walls start at the front corners, front wall with a gate opposite the door
    const cd = 6.0, cc = wallC.clone().multiplyScalar(0.93);
    const cg = Math.min(...[[-hw, hd + cd], [hw, hd + cd], [0, hd + cd]].map(([a, b]) => gAt(a, b)), y), ch = 1.9 + Math.max(gmax, ...[[-hw, hd + cd], [hw, hd + cd]].map(([a, b]) => gAt(a, b))) - cg;
    y = cg + 0.3; // walls start just below the lowest ground of the courtyard
    for (const sx of [-1, 1]) { B(0.3, ch, cd, sx * (hw - 0.15), y - 0.3, hd + cd / 2, cc); B(0.42, 0.14, cd, sx * (hw - 0.15), y - 0.3 + ch, hd + cd / 2, trim); }
    const gx = dx, gw = 1.6;
    const l = gx - gw / 2 + hw, rgt = hw - gx - gw / 2;
    if (l > 0.2) { B(l, ch, 0.3, -hw + l / 2, y - 0.3, hd + cd, cc); B(l, 0.14, 0.42, -hw + l / 2, y - 0.3 + ch, hd + cd, trim); }
    if (rgt > 0.2) { B(rgt, ch, 0.3, hw - rgt / 2, y - 0.3, hd + cd, cc); B(rgt, 0.14, 0.42, hw - rgt / 2, y - 0.3 + ch, hd + cd, trim); }
    for (const s of [-1, 1]) B(0.36, ch + 0.5, 0.36, gx + s * (gw / 2 + 0.18), y - 0.3, hd + cd, trim); // gate posts
    const place = (list) => { const g = mergeGeometries(list); g.rotateY(ry); g.translate(x, 0, z); return g; };
    houseSolid.push(place(P)); glow.push(place(GL));
  }
  let tries = 0, ci = 0;
  const houseSolid = [], hbox = (w, h, d, x, y, z, c, ry = 0) => box(w, h, d, x, y, z, c, ry, houseSolid);
  // the mosque and the hujra keep their places in the middle; houses go round them
  const reserved = [[VILLAGE.x + 4, VILLAGE.z - 4, 13], [VILLAGE.x - 20, VILLAGE.z + 14, 12]];
  while (houses.length < 150 && tries++ < 4000) {
    let x, z, ryLane = null;
    if (ci < cands.length) { [x, z, ryLane] = cands[ci++]; }
    else { const ang = r() * Math.PI * 2, rad = 8 + Math.sqrt(r()) * (VILLAGE.r - 10); x = VILLAGE.x + Math.cos(ang) * rad; z = VILLAGE.z + Math.sin(ang) * rad; }
    if (Math.hypot(x - VILLAGE.x, z - VILLAGE.z) > VILLAGE.r - 4) continue;
    if (reserved.some(([rx, rz, rr]) => Math.hypot(x - rx, z - rz) < rr + 6)) continue;
    const w = 6 + r() * 4, d = 6 + r() * 3;
    const gap = ryLane !== null ? 2.5 : 5;
    if (lanePts.some((p) => Math.hypot(p[0] - x, p[1] - z) < Math.hypot(w, d) / 2 + 1.9)) continue; // never on a lane
    // house plus its courtyard, as a circle round the middle of both, so turned houses never touch
    const reach = (hw, hd) => Math.hypot(hw, hd + 7.5) / 2;
    const ry = ryLane ?? Math.round(r() * 3) * Math.PI / 2 + (r() - 0.5) * 0.2;
    { // the house with its courtyard stays clear of the roads (with a verge) and back from the river bank
      const ry0 = ry, cx = x + Math.sin(ry0) * 3.7, cz = z + Math.cos(ry0) * 3.7, rr = reach(w, d) + (ryLane === null ? 1.5 : 0);
      if (roadDist(cx, cz) < ROAD_HALF + rr + 2) continue;
      const ri = W.riverInfo(cx, cz); if (ri.d < ri.width * 0.5 + rr + 6) continue;
    }
    if (houses.some((h) => Math.hypot((h.x + Math.sin(h.ry) * 3.7) - x, (h.z + Math.cos(h.ry) * 3.7) - z) < reach(h.w, h.d) + reach(w, d) + gap - 3)) continue;
    const y = Math.min(W.h(x - w / 2, z - d / 2), W.h(x + w / 2, z + d / 2), W.h(x, z)) - 0.3;
    const c = C(mud[Math.floor(r() * mud.length)]).multiplyScalar(0.85 + r() * 0.3);
    const storeys = r() < 0.25 ? 2 : 1, hh = 3.2 * storeys;
    const fx = Math.sin(ry), fz = Math.cos(ry);
    buildHouse(w, d, x, y, z, ry, storeys, c, r);
    houses.push({ x, z, w, d, y, ry, storeys, tint: c.getHex(), door: [x + fx * (d / 2 + 2), z + fz * (d / 2 + 2)] });
    if (ryLane !== null) mapInfo.alongLanes++; else mapInfo.filled++;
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
  labels.push({ name: 'Village', x: VILLAGE.x, y: 26, z: VILLAGE.z, kind: 'district' });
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
  // haystacks in the fields
  const stacks = [];
  for (let k = 0; k < 22; k++) {
    const x = -190 + r() * 270, z = 60 + r() * 150; const m = W.masks(x, z); if (m.farm < 0.6) continue;
    const ri = W.riverInfo(x, z); if (ri.d < ri.width * 0.5 + 6) continue;
    const y = W.h(x, z) - 0.2, s = 0.5 + r() * 0.35;
    const c = new THREE.ConeGeometry(2.2 * s, 3.6 * s, 9); c.translate(x, y + 1.8 * s + 1.2 * s, z); solid.push(colored(c, C(0xc8a24a)));
    const b = new THREE.CylinderGeometry(2.2 * s, 2.0 * s, 1.2 * s, 9); b.translate(x, y + 0.6 * s, z); solid.push(colored(b, C(0xb8923a)));
    stacks.push([x, z]); footprints.push([x, z, 2.5 * s, 2.5 * s]);
  }
  // (the tube-wells are OpenSCAD models now, placed with the farm props)
  labels.push({ name: 'Farmland', x: -175, y: 20, z: 200, kind: 'district' });

  const mat = patchStandard(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92 }), { wet: 1 });
  const mesh = new THREE.Mesh(mergeGeometries(solid), mat); mesh.castShadow = mesh.receiveShadow = true; group.add(mesh);
  // simple box houses until the Blender houses load (and if they can't)
  const simpleHouses = new THREE.Mesh(mergeGeometries(houseSolid), patchStandard(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8 }), { wet: 1 })); simpleHouses.castShadow = simpleHouses.receiveShadow = true; group.add(simpleHouses);
  // the village houses are built here as joined models (above); the Blender kit is used in the city
  function useKit() { return 0; }
  const glowMat = new THREE.MeshStandardMaterial({ vertexColors: true, color: 0x222222, emissive: 0xffb866, emissiveIntensity: 0 }); // warm lamplight in the windows
  group.add(new THREE.Mesh(mergeGeometries(glow.map((g) => { if (g.attributes.uv) g.deleteAttribute('uv'); return g; })), glowMat));
  // two real point lights for the lantern glow near the mosque
  const pl = [];
  for (const [x, z] of [[mx - 6, mz + 8], [hx, hz + 8]]) { const p = new THREE.PointLight(0xff9a50, 0, 28, 1.6); p.position.set(x, W.h(x, z) + 3.5, z); group.add(p); pl.push(p); }
  function setNight(n) { glowMat.emissiveIntensity = 0.05 + n * 2.2; pl.forEach((p) => p.intensity = n * 60); }
  const laneFoot = lanePts.map((p) => [p[0], p[1], 2.4, 2.4]);
  return { group, footprints, laneFoot, lamps, labels, houses, stacks, mosque: [mx, mz], hujra: [hx, hz], setNight, useKit, mapInfo, lanePts };
}
