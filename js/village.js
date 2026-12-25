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
// A KP village: flat-roofed brick and plastered houses with solar panels and courtyards, a mosque,
// a hujra (guest house), haystacks; bare bulbs by the doors instead of street lamps.
export function buildVillage(W, Q, seed, app, osm = null) {
  const r = mulberry32(seed * 31 + 9);
  const group = new THREE.Group(); group.name = 'village';
  const solid = [], glow = [], footprints = [], lamps = [], labels = [], houses = [], colliders = []; // colliders: turned boxes [x, z, half width, half depth, turn, height]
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
  let mainLane = [];
  let outlineW = null; // the mapped residential edge (Imaad, 25 Dec: match the village to the map)
  const inOutline = (x, z) => { if (!outlineW) return true; let c = false; for (let i = 0, j = outlineW.length - 1; i < outlineW.length; j = i++) { const [xi, zi] = outlineW[i], [xj, zj] = outlineW[j]; if ((zi > z) !== (zj > z) && x < (xj - xi) * (z - zi) / (zj - zi) + xi) c = !c; } return c; };
  const cands = [], laneGeo = [], lanePts = [], mapInfo = { scale: 0, outline: false, laneM: 0, alongLanes: 0, filled: 0 };
  if (osm && osm.roads.length) {
    const segs = []; for (const rd of osm.roads) for (let i = 1; i < rd.p.length; i++) segs.push([rd.p[i - 1], rd.p[i]]);
    // the village outline: the mapped residential area that holds the place's own centre
    const res = (osm.areas || []).filter((a) => a.type === 'residential').map((a) => {
      const xs = a.p.map((p) => p[0]), zs = a.p.map((p) => p[1]);
      return { x0: Math.min(...xs), x1: Math.max(...xs), z0: Math.min(...zs), z1: Math.max(...zs), p: a.p };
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
    if (res) outlineW = res.p.map(T); // the village's mapped edge, in the world: houses stay inside it
    // the village's main street: its longest mapped lane (the bazaar lines it, now that no city road runs through)
    for (const rd of osm.roads) { const pts = rd.p.map(T).filter((q) => Math.hypot(q[0] - VILLAGE.x, q[1] - VILLAGE.z) < VILLAGE.r - 6); let L = 0; for (let i = 1; i < pts.length; i++) L += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); if (L > (mainLane.L || 0)) { mainLane = pts; mainLane.L = L; } }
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
          if (k % 3 === 1) for (const side of [1, -1]) cands.push([x0, z0, uz * side, -ux * side]); // a place for a house on each side, every 6 m
        }
      }
    }
    for (let i = cands.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [cands[i], cands[j]] = [cands[j], cands[i]]; }
  }
  // One joined house in the style of the village photos: brick or plastered walls on a low plinth,
  // a concrete band at each floor, a flat roof with a low parapet and a pale coping, sometimes a
  // stair-head room, and solar panels on steel frames facing south. Built in the house's own frame
  // (front = +z), then turned and placed, so every part shares the same corners. A courtyard with a
  // gate sits in front, or the house stands right on the lane with its door on the street.
  const BRICK = ['#8e4a32', '#9a5639', '#7f4330', '#a0603f', '#874a36', '#93533a'];
  const PLASTER = ['#b9c2c9', '#e6d9bd', '#d8c6a8', '#c9b49a', '#dcd3c2', '#a9b8bf'];
  const DOORS = ['#6b4a2b', '#2f8f8a', '#9a2f2a', '#3d6b8f', '#4a5560'];
  const panels = [], tanks = [];
  const SOUTH = 0; // panels face south, which is +z in this world (north is -z, up on the minimap)
  function buildHouse(w, d, cd, x, y, z, ry, storeys, wallC, rr) {
    const cs = Math.cos(ry), sn = Math.sin(ry), toW = (lx, lz) => [x + lx * cs + lz * sn, z - lx * sn + lz * cs], gAt = (lx, lz) => W.h(...toW(lx, lz));
    const gs = [[-w / 2, -d / 2], [w / 2, -d / 2], [-w / 2, d / 2], [w / 2, d / 2], [0, 0]].map(([a, b]) => gAt(a, b));
    const gmin = Math.min(...gs), gmax = Math.max(...gs);
    const P = [], GL = [], hw = w / 2, hd = d / 2, FH = 3.0, H = FH * storeys, t = 0.25, F = gmax + 0.3, top = F + H;
    y = gmin;
    const B = (bw, bh, bd, lx, ly, lz, c, list = P) => { const g = new THREE.BoxGeometry(bw, bh, bd); g.deleteAttribute('uv'); g.translate(lx, ly + bh / 2, lz); list.push(colored(g, typeof c === 'number' ? C(c) : c)); };
    const band = C(0xaaa59c), cope = C(0xd9d4c8), plinth = C(0x8c8880), wood = C(DOORS[Math.floor(rr() * DOORS.length)]);
    B(w + 0.3, F - y + 1.6, d + 0.3, 0, y - 1.6, 0, plinth);                            // plinth, sunk into the ground
    B(w, H, t, 0, F, -hd + t / 2, wallC);                                               // back wall
    for (const sx of [-1, 1]) B(t, H, d - 2 * t, sx * (hw - t / 2), F, 0, wallC);       // side walls
    const dx = (rr() - 0.5) * (w - 3.2), dw = 1.2, dh = 2.2;                            // front wall around the door
    B(dx - dw / 2 + hw, H, t, (-hw + dx - dw / 2) / 2, F, hd - t / 2, wallC);
    B(hw - dx - dw / 2, H, t, (hw + dx + dw / 2) / 2, F, hd - t / 2, wallC);
    B(dw, H - dh, t, dx, F + dh, hd - t / 2, wallC);
    B(dw, dh, 0.08, dx, F, hd - t + 0.04, wood);                                        // metal or wooden door, set back
    B(dw + 0.5, 0.12, 0.5, dx, F + dh + 0.05, hd + 0.25, band);                          // small concrete hood over the door
    const bulb = toW(dx + 0.9, hd + 0.12); doorLights.push([bulb[0], F + dh + 0.35, bulb[1]]); // one bare white bulb beside the door
    B(dw + 0.6, 0.18, 0.6, dx, F - 0.18, hd + 0.3, plinth);                              // door step
    for (let k = 1; k <= storeys; k++) B(w + 0.06, 0.22, d + 0.06, 0, F + FH * k - 0.22, 0, band); // concrete band at each floor and the roof slab edge
    const win = (lx, lz, ly, side) => { // window with a grille frame and a sill; glass lit at night
      const fw = 0.9, fh = 1.0, out = 0.04;
      if (side === 'z') { B(fw + 0.16, fh + 0.16, 0.05, lx, ly - 0.08, lz + out * Math.sign(lz), band); B(fw, fh, 0.04, lx, ly, lz + (out + 0.035) * Math.sign(lz), C(0x26303a), GL); B(fw + 0.3, 0.08, 0.18, lx, ly - 0.14, lz + 0.09 * Math.sign(lz), band); }
      else { B(0.05, fh + 0.16, fw + 0.16, lx + out * Math.sign(lx), ly - 0.08, lz, band); B(0.04, fh, fw, lx + (out + 0.035) * Math.sign(lx), ly, lz, C(0x26303a), GL); B(0.18, 0.08, fw + 0.3, lx + 0.09 * Math.sign(lx), ly - 0.14, lz, band); }
    };
    for (let k = 0; k < storeys; k++) {
      const wy = F + FH * k + 1.0;
      for (const fx of [-hw + 1.3, hw - 1.3]) if (Math.abs(fx - dx) > 1.5 || k > 0) win(fx, hd, wy, 'z');
      if (k > 0) win(dx, hd, wy, 'z');
      if (rr() < 0.6) win(0, -hd, wy, 'z');
    }
    // flat roof: slab, low parapet with a pale coping
    const pt = 0.15, ph = 0.55 + (rr() < 0.3 ? 0.35 : 0);
    B(w - 2 * t, 0.12, d - 2 * t, 0, top - 0.12, 0, C(0x9b958b));
    B(w, ph, pt, 0, top, -hd + pt / 2, wallC); B(w, ph, pt, 0, top, hd - pt / 2, wallC);
    for (const sx of [-1, 1]) B(pt, ph, d - 2 * pt, sx * (hw - pt / 2), top, 0, wallC);
    B(w + 0.08, 0.07, 0.24, 0, top + ph, -hd + 0.1, cope); B(w + 0.08, 0.07, 0.24, 0, top + ph, hd - 0.1, cope);
    for (const sx of [-1, 1]) B(0.24, 0.07, d - 0.1, sx * (hw - 0.1), top + ph, 0, cope);
    // stair-head room in a back corner on some roofs, rebar stubs where a floor may come later
    let room = null;
    if (rr() < 0.4) { const sw = 2.2, sd = 2.6, sx0 = (rr() < 0.5 ? -1 : 1) * (hw - sw / 2 - 0.2), sz0 = -hd + sd / 2 + 0.2;
      B(sw, 2.3, sd, sx0, top, sz0, wallC); B(sw + 0.16, 0.12, sd + 0.16, sx0, top + 2.3, sz0, band); B(0.9, 1.9, 0.05, sx0, top, sz0 + sd / 2 + 0.02, wood); room = [sx0, sz0, sw / 2 + 0.3, sd / 2 + 0.3]; }
    else if (rr() < 0.25) for (const [a, b] of [[-hw + 0.3, -hd + 0.3], [hw - 0.3, -hd + 0.3], [-hw + 0.3, hd - 0.3], [hw - 0.3, hd - 0.3]]) B(0.05, 0.9, 0.05, a, top + ph, b, C(0x4a3a30));
    // solar panels: rows facing south on steel frames, raised on legs, 4 to 16 a house
    const want = 4 + Math.floor(rr() * 13), PW = 1.0, PD = 1.75 * Math.cos(0.4) + 0.5; // panel 1.0 x 1.75 m, tilted, with a gap behind each row
    const inner = (lx, lz, m) => Math.abs(lx) < hw - 0.35 - m && Math.abs(lz) < hd - 0.35 - m && !(room && Math.abs(lx - room[0]) < room[2] + m && Math.abs(lz - room[1]) < room[3] + m);
    const [cxw, czw] = toW(0, 0), got = [];
    for (let j = -4; j <= 4 && got.length < want; j++) for (let i = -6; i <= 6 && got.length < want; i++) {
      const wx = cxw + i * PW * 1.04 + (rr() - 0.5) * 0.01, wz = czw + j * PD; // world-aligned grid round the roof centre
      const ok = [[-0.5, -0.45], [0.5, -0.45], [-0.5, 0.45], [0.5, 0.45]].every(([a, b]) => { const qx = wx + a * PW - x, qz = wz + b * PD * 0.9 - z; return inner(qx * cs - qz * sn, qx * sn + qz * cs, 0); });
      if (ok) got.push([wx, wz]);
    }
    const legH = 0.5 + rr() * 0.9;
    for (const [wx, wz] of got) panels.push([wx, top + legH, wz, SOUTH]);
    // a small round tank on about one roof in five, in a corner clear of the panels
    let tank = null;
    if (rr() < 0.22) for (const [a, b] of [[-hw + 0.9, -hd + 0.9], [hw - 0.9, -hd + 0.9], [-hw + 0.9, hd - 0.9], [hw - 0.9, hd - 0.9]]) {
      if (room && Math.abs(a - room[0]) < room[2] + 0.7 && Math.abs(b - room[1]) < room[3] + 0.7) continue;
      const [tx, tz] = toW(a, b); if (got.some(([px, pz]) => Math.abs(px - tx) < PW / 2 + 0.7 && Math.abs(pz - tz) < PD / 2 + 0.7)) continue;
      tank = [tx, top + 0.05, tz, Math.floor(rr() * 3)]; tanks.push(tank); break;
    }
    // courtyard: side walls start at the front corners, front wall with a gate in line with the door
    if (cd > 0) {
      const cc = wallC.clone().multiplyScalar(0.93);
      const cg = Math.min(...[[-hw, hd + cd], [hw, hd + cd], [0, hd + cd]].map(([a, b]) => gAt(a, b)), y), ch = 2.0 + Math.max(gmax, ...[[-hw, hd + cd], [hw, hd + cd]].map(([a, b]) => gAt(a, b))) - cg;
      const y2 = cg + 0.3;
      for (const sx of [-1, 1]) { B(0.25, ch, cd, sx * (hw - 0.125), y2 - 0.3, hd + cd / 2, cc); B(0.35, 0.08, cd, sx * (hw - 0.125), y2 - 0.3 + ch, hd + cd / 2, cope); }
      const gx = dx, gw = 1.7, l = gx - gw / 2 + hw, rgt = hw - gx - gw / 2;
      if (l > 0.2) { B(l, ch, 0.25, -hw + l / 2, y2 - 0.3, hd + cd, cc); B(l, 0.08, 0.35, -hw + l / 2, y2 - 0.3 + ch, hd + cd, cope); }
      if (rgt > 0.2) { B(rgt, ch, 0.25, hw - rgt / 2, y2 - 0.3, hd + cd, cc); B(rgt, 0.08, 0.35, hw - rgt / 2, y2 - 0.3 + ch, hd + cd, cope); }
      B(gw, ch - 0.25, 0.06, gx, y2 - 0.3, hd + cd - 0.02, wood);                           // gate, shut
      const gb = toW(gx + gw / 2 + 0.3, hd + cd + 0.15); doorLights.push([gb[0], y2 - 0.3 + ch + 0.25, gb[1]]); // bulb over the gate
      const yard = toW(0, hd + cd / 2); B(w - 0.5, 0.06, cd - 0.25, 0, cg + 0.25 - 0.06 + Math.max(0, gAt(0, hd + cd / 2) - cg), hd + cd / 2, C(0xa5684c)); // brick paving
    }
    const place = (list) => { const g = mergeGeometries(list); g.rotateY(ry); g.translate(x, 0, z); return g; };
    houseSolid.push(place(P)); glow.push(place(GL));
    return { panels: got.length, tank: !!tank, top, glow: glow.length - 1 };
  }
  let tries = 0, ci = 0;
  const houseSolid = [], doorLights = [];
  // house plus courtyard as a turned rectangle; two may stand side by side and share a wall line
  const rectOf = (x, z, ry, w, d, cd) => { const c = Math.cos(ry), s = Math.sin(ry), mz = cd / 2; return { cx: x + s * mz, cz: z + c * mz, ux: [c, -s], uz: [s, c], hw: w / 2, hd: (d + cd) / 2 }; };
  const overlap = (A, B2, m) => { // separating axis test for two turned rectangles, with a margin
    for (const ax of [A.ux, A.uz, B2.ux, B2.uz]) {
      const pa = Math.abs(A.ux[0] * ax[0] + A.ux[1] * ax[1]) * A.hw + Math.abs(A.uz[0] * ax[0] + A.uz[1] * ax[1]) * A.hd;
      const pb = Math.abs(B2.ux[0] * ax[0] + B2.ux[1] * ax[1]) * B2.hw + Math.abs(B2.uz[0] * ax[0] + B2.uz[1] * ax[1]) * B2.hd;
      if (Math.abs((B2.cx - A.cx) * ax[0] + (B2.cz - A.cz) * ax[1]) > pa + pb + m) return false;
    }
    return true;
  };
  const onLane = (R, m) => lanePts.some((p) => { const dx = p[0] - R.cx, dz = p[1] - R.cz; if (dx * dx + dz * dz > 400) return false; const a = dx * R.ux[0] + dz * R.ux[1], b = dx * R.uz[0] + dz * R.uz[1]; return Math.abs(a) < R.hw + m && Math.abs(b) < R.hd + m; });
  // the mosque and the hujra keep their places in the middle; houses go round them
  const reserved = [[VILLAGE.x + 4, VILLAGE.z - 4, 13], [VILLAGE.x - 20, VILLAGE.z + 14, 12]];
  const rects = [];
  let panelHouses = 0, tankHouses = 0;
  // ---- the village bazaar ----
  // Shops line both sides of the main road where it runs through the village, the way the main
  // street does in the village photos: one and two storey brick and plaster fronts touching each
  // other, roller shutters (open from 06:00 to 21:00, with goods and a light inside), sloping
  // awnings on thin posts, an open drain with concrete slabs between the shops and the road, a
  // board with a plain trade word in Urdu over some shops, coloured LED strips on some roof edges
  // at night, bare bulbs on the fronts, handcarts at the road edge. Side lanes keep their openings.
  const SHUT = ['#6f7f8c', '#7a5a46', '#c98f9a', '#8c8f92', '#5f7484'], GOODS = ['#d23a2a', '#f0c030', '#3a8a3a', '#e8e2d0', '#3060b0', '#e07a20', '#8a4ab0'];
  const AWN = ['#8a8d90', '#5a6a7a', '#2f6fa0', '#3a7a4a', '#a0503a'];
  const SH = { solid: [], closed: [], open: [], lit: [], led: [], sign: [], goods: [], spill: [] }, bazaar = { shops: 0, x: VILLAGE.x, z: VILLAGE.z + 80, len: 0, carts: 0, spots: [], parking: [] };
  {
    const roads = (app.outerRoads || []).map((Rd) => Rd.map((p) => [p[0], p[2]]));
    const inside = (p) => Math.hypot(p[0] - VILLAGE.x, p[1] - VILLAGE.z) < VILLAGE.r - 6;
    let line = [];
    for (const Rd of roads) { const run = Rd.filter(inside); if (run.length > line.length) line = run; }
    let BH = ROAD_HALF; if (line.length < 10 && mainLane.length > 1) { line = mainLane; BH = 2.0; } // no road runs through: the bazaar lines the main lane
    const cum = [0]; for (let i = 1; i < line.length; i++) cum.push(cum[i - 1] + Math.hypot(line[i][0] - line[i - 1][0], line[i][1] - line[i - 1][1]));
    const L = cum[cum.length - 1] || 0; bazaar.len = L;
    const at = (s) => { let i = 1; while (i < cum.length - 1 && cum[i] < s) i++; const a = line[i - 1], b = line[i], u = (s - cum[i - 1]) / ((cum[i] - cum[i - 1]) || 1), tx = b[0] - a[0], tz = b[1] - a[1], tl = Math.hypot(tx, tz) || 1; return [a[0] + tx * u, a[1] + tz * u, tx / tl, tz / tl]; };
    if (L > 30) { const m = at(L / 2); bazaar.x = m[0]; bazaar.z = m[1]; } bazaar.at = at;
    // one atlas of shop boards: plain trade words, no names
    const WORDS = ['جنرل سٹور', 'سبزی فروش', 'کریانہ', 'ہوٹل', 'موبائل شاپ', 'درزی', 'میڈیکل سٹور', 'چائے', 'نان', 'ہارڈ ویئر', 'فروٹ', 'کپڑا'];
    const BG = ['#1f6f3a', '#1c4f8f', '#a32626', '#e0b020', '#f2f0e8', '#2b2b2b'], FG = ['#ffffff', '#ffffff', '#ffffff', '#202020', '#a32626', '#ffd040'];
    const cv = document.createElement('canvas'); cv.width = 1024; cv.height = 512; const g2 = cv.getContext('2d');
    for (let k = 0; k < 16; k++) { const cx0 = (k % 2) * 512, cy0 = Math.floor(k / 2) * 64, c = k % BG.length;
      g2.fillStyle = BG[c]; g2.fillRect(cx0, cy0, 512, 64); g2.strokeStyle = 'rgba(0,0,0,0.35)'; g2.lineWidth = 4; g2.strokeRect(cx0 + 2, cy0 + 2, 508, 60);
      g2.fillStyle = FG[c]; g2.font = 'bold 40px "Noto Nastaliq Urdu","Noto Naskh Arabic","Segoe UI","Tahoma","Arial",sans-serif'; g2.textAlign = 'center'; g2.textBaseline = 'middle'; g2.direction = 'rtl';
      g2.fillText(WORDS[k % WORDS.length], cx0 + 256, cy0 + 34); }
    const signTex = new THREE.CanvasTexture(cv); signTex.colorSpace = THREE.SRGBColorSpace; signTex.anisotropy = 4; bazaar.signTex = signTex;
    const cartSpots = [];
    for (const side of [1, -1]) {
      let s = 6;
      while (s < L - 6) {
        const w = 3.4 + r() * 1.6, d = 6, [px, pz, tx, tz] = at(s + w / 2), nx = tz * side, nz = -tx * side, off = BH + 1.3 + d / 2;
        const x = px + nx * off, z = pz + nz * off, ry = Math.atan2(-nx, -nz), Rr = rectOf(x, z, ry, w, d, 0);
        if (onLane(Rr, 0.4) || reserved.some(([rx, rz, rq]) => Math.hypot(x - rx, z - rz) < rq + 4)) { s += 2.5; continue; } // a side lane comes in here
        { const ri = W.riverInfo(x, z); if (ri.d < ri.width * 0.5 + 6) { s += 2.5; continue; } }
        rects.push(Rr); footprints.push([x, z, w / 2, d / 2, -2]); colliders.push([x, z, w / 2, d / 2, ry, 4]); buildShop(w, d, x, z, ry, side, cartSpots); bazaar.shops++;
        // places for people: on the pavement in front of the shop and out in the road
        bazaar.spots.push([px + nx * (BH + 0.95), pz + nz * (BH + 0.95)], [px + nx * (BH - 0.6) + tx * (r() - 0.5) * w, pz + nz * (BH - 0.6) + tz * (r() - 0.5) * w]);
        s += w;
      }
    }
    // a row of rickshaws waiting at one end, and motorbikes parked along the road edge
    if (L > 40) {
      for (let k = 0; k < 3; k++) { const [px, pz, tx, tz] = at(8 + k * 3.4); bazaar.parking.push({ kind: 'rickshaw', x: px + tz * (BH - 0.9), z: pz - tx * (BH - 0.9), ry: Math.atan2(tx, tz) }); }
      for (let k = 0; k < 4; k++) { const sd = k % 2 ? 1 : -1, [px, pz, tx, tz] = at(L * (0.3 + k * 0.13)); bazaar.parking.push({ kind: 'motorbike', x: px + tz * sd * (BH - 0.55), z: pz - tx * sd * (BH - 0.55), ry: Math.atan2(tx, tz) + sd * 1.1 }); }
    }
    // handcarts at the road edge: red frame, a glass case, two big wheels
    for (let k = 0; k < Math.min(5, cartSpots.length); k++) {
      const [cx, cz, ry] = cartSpots[Math.floor(k * cartSpots.length / 5)], y = W.h(cx, cz), P = [];
      const Bc = (bw, bh, bd, lx, ly, lz, c) => { const q = new THREE.BoxGeometry(bw, bh, bd); q.deleteAttribute('uv'); q.translate(lx, ly + bh / 2, lz); P.push(colored(q, C(c))); };
      Bc(1.6, 0.08, 0.9, 0, 0.75, 0, 0xb32424); Bc(1.4, 0.6, 0.7, 0, 0.83, 0, 0x9fc4d0); Bc(1.42, 0.05, 0.72, 0, 1.43, 0, 0xb32424);
      for (const ex of [-0.75, 0.75]) for (const ez of [-0.42, 0.42]) Bc(0.05, 0.7, 0.05, ex, 0.78, ez, 0xb32424);
      Bc(0.08, 0.06, 0.9, -1.1, 0.78, 0, 0x6a6a6a);
      for (const wz of [-0.5, 0.5]) { const wh = new THREE.CylinderGeometry(0.45, 0.45, 0.06, 14); wh.rotateX(Math.PI / 2); wh.deleteAttribute('uv'); wh.translate(0.25, 0.45, wz); P.push(colored(wh, C(0x2a2a2a))); }
      const q = mergeGeometries(P); q.rotateY(ry + Math.PI / 2); q.translate(cx, y, cz); SH.solid.push(q); footprints.push([cx, cz, 1.0, 1.0, -2]); colliders.push([cx, cz, 0.9, 0.55, ry + Math.PI / 2, 1.5]); bazaar.carts++;
    }
  }
  function buildShop(w, d, x, z, ry, side, cartSpots) {
    const cs = Math.cos(ry), sn = Math.sin(ry), toW = (lx, lz) => [x + lx * cs + lz * sn, z - lx * sn + lz * cs], gAt = (lx, lz) => W.h(...toW(lx, lz));
    const gs = [[-w / 2, -d / 2], [w / 2, -d / 2], [-w / 2, d / 2 + 1.3], [w / 2, d / 2 + 1.3]].map(([a, b]) => gAt(a, b));
    const gmin = Math.min(...gs), F = Math.max(...gs) + 0.2, hw = w / 2, hd = d / 2, t = 0.22;
    const L2 = { solid: [], closed: [], open: [], lit: [], led: [], sign: [], goods: [], spill: [] };
    const B = (bw, bh, bd, lx, ly, lz, c, list = 'solid') => { const q = new THREE.BoxGeometry(bw, bh, bd); q.deleteAttribute('uv'); q.translate(lx, ly + bh / 2, lz); L2[list].push(colored(q, typeof c === 'number' ? C(c) : c)); };
    const two = r() < 0.4, H = two ? 6.0 : 3.4, pal = r() < 0.55 ? BRICK : PLASTER, wallC = C(pal[Math.floor(r() * pal.length)]).multiplyScalar(0.9 + r() * 0.2);
    const band = C(0xaaa59c), oh = 2.7;                                   // opening height
    B(w, F - gmin + 1.2, d, 0, gmin - 1.2, 0, C(0x8c8880));                 // plinth and shop floor
    B(w - 0.02, H, t, 0, F, -hd + t / 2, wallC);                            // back
    for (const sx of [-1, 1]) B(t, H, d - t, sx * (hw - t / 2), F, t / 2, wallC); // sides (kept inside the plot so neighbours never overlap)
    B(w - 2 * t, H - oh, t, 0, F + oh, hd - t / 2, wallC);                   // lintel wall over the opening
    for (const sx of [-1, 1]) B(0.3, oh, t, sx * (hw - 0.15), F, hd - t / 2, wallC); // front piers
    B(w + 0.04, 0.2, 0.3, 0, F + oh, hd - 0.1, band);                       // concrete lintel band
    B(w - 0.1, 0.1, d - 0.1, 0, F + H - 0.1, 0, C(0x9b958b));               // roof slab
    B(w, 0.45, 0.14, 0, F + H, hd - 0.07, wallC); B(w + 0.06, 0.06, 0.2, 0, F + H + 0.45, hd - 0.07, C(0xd9d4c8)); // parapet on the front
    // inside: goods on shelves along the back and sides, a counter, a light in the ceiling
    const gc = () => C(GOODS[Math.floor(r() * GOODS.length)]);
    // whitewashed inside walls and ceiling, lit by the tube light (drawn as lit when the shop is open)
    B(w - 2 * t - 0.02, oh, 0.02, 0, F, -hd + t + 0.01, C(0xe8e4da), 'goods'); for (const sx of [-1, 1]) B(0.02, oh, d - t - 0.3, sx * (hw - t - 0.01), F, 0.1, C(0xe2ddd2), 'goods');
    B(w - 2 * t - 0.02, 0.02, d - t - 0.3, 0, F + oh - 0.02, 0.1, C(0xdedad0), 'goods'); B(w - 2 * t - 0.02, 0.02, d - t - 0.3, 0, F + 0.01, 0.1, C(0x9a9288), 'goods');
    for (let k = 0; k < 3; k++) { const sy = F + 0.5 + k * 0.7; B(w - 2 * t - 0.1, 0.06, 0.45, 0, sy, -hd + t + 0.23, C(0x7a5a3a), 'goods');
      for (let j = 0; j < 4; j++) B((w - 2 * t - 0.4) / 4 - 0.08, 0.35, 0.35, -hw + t + 0.25 + (j + 0.5) * (w - 2 * t - 0.4) / 4, sy + 0.06, -hd + t + 0.23, gc(), 'goods'); }
    for (const sx of [-1, 1]) B(0.4, 1.6, d - 2.4, sx * (hw - t - 0.2), F, -0.6, gc(), 'goods');
    B(1.4, 0.95, 0.6, -hw + t + 0.9, F, hd - 1.4, C(0x8a6a4a), 'goods');
    // light from the open front spilling onto the pavement and the road
    { const sp = new THREE.PlaneGeometry(w - 0.4, 3.8); sp.rotateX(-Math.PI / 2); sp.translate(0, 0, hd + 1.9); const P2 = sp.attributes.position, cA = new Float32Array(P2.count * 3);
      for (let i = 0; i < P2.count; i++) { const zz = P2.getZ(i); const [qx, qz] = toW(P2.getX(i), zz); P2.setY(i, Math.max(W.h(qx, qz), F - 0.1) + 0.06); const fade = zz < hd + 0.5 ? 1 : 0.0; cA.set([fade, fade * 0.92, fade * 0.8], i * 3); }
      sp.setAttribute('color', new THREE.BufferAttribute(cA, 3)); sp.deleteAttribute('uv'); L2.spill.push(sp); }
    B(w - 2 * t - 0.3, 0.04, 1.2, 0, F + oh - 0.05, -0.5, C(0xffffff), 'lit');  // tube light panel inside
    // shutter: down when shut, rolled up into a drum when open
    const shc = C(SHUT[Math.floor(r() * SHUT.length)]);
    B(w - 0.62, oh - 0.05, 0.05, 0, F, hd - 0.12, shc, 'closed');
    for (let k = 1; k < 9; k++) B(w - 0.62, 0.025, 0.07, 0, F + k * oh / 9, hd - 0.1, shc.clone().multiplyScalar(0.82), 'closed'); // ribs
    B(w - 0.6, 0.32, 0.32, 0, F + oh - 0.34, hd - 0.18, shc.clone().multiplyScalar(0.9), 'open');
    // awning on thin posts, sloping down towards the road
    const aw = 1.45, ac = C(AWN[Math.floor(r() * AWN.length)]);
    const awn = new THREE.BoxGeometry(w + 0.1, 0.04, aw); awn.deleteAttribute('uv'); awn.translate(0, 0, aw / 2); awn.rotateX(0.22); awn.translate(0, F + oh + 0.25, hd); L2.solid.push(colored(awn, ac));
    for (const sx of [-1, 1]) B(0.05, oh + 0.25 - aw * Math.sin(0.22), 0.05, sx * (hw - 0.15), F, hd + aw * Math.cos(0.22) - 0.05, C(0x5a5a5a));
    // pavement strip, open drain and a slab over it at the door
    B(w, 0.14, 0.6, 0, F - 0.14, hd + 0.3, C(0xa8a49a));
    B(w, 0.05, 0.7, 0, Math.min(F - 0.5, gAt(0, hd + 0.95) - 0.25), hd + 0.95, C(0x2f342f));
    B(w, 0.5, 0.06, 0, Math.min(F - 0.5, gAt(0, hd + 0.95) - 0.25), hd + 0.6, C(0x8c8880)); B(w, 0.5, 0.06, 0, Math.min(F - 0.5, gAt(0, hd + 0.95) - 0.25), hd + 1.3, C(0x8c8880));
    B(1.3, 0.08, 0.8, (r() - 0.5) * (w - 1.5), F - 0.12, hd + 0.95, C(0xb5b0a5));
    // upper floor: a slab that juts out over the street, windows lit at night
    if (two) { B(w + 0.02, 0.18, 0.6, 0, F + 3.2, hd + 0.3, band); for (const fx of w > 4.2 ? [-w / 4, w / 4] : [0]) { B(0.9, 1.1, 0.05, fx, F + 4.1, hd + 0.02, C(0x26303a)); glow.push(placeL([colored(new THREE.BoxGeometry(0.86, 1.06, 0.02).translate(fx, F + 4.65, hd + 0.05), C(0x26303a))])); } }
    // a board over the awning on most shops
    if (r() < 0.75) { const cell = Math.floor(r() * 16), u0 = (cell % 2) * 0.5, v0 = 1 - (Math.floor(cell / 2) + 1) / 8;
      const sg = new THREE.PlaneGeometry(Math.min(w - 0.4, 4.2), 0.62); const uv = sg.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, u0 + uv.getX(i) * 0.5, v0 + uv.getY(i) / 8);
      sg.translate(0, F + oh + 0.62, hd + 0.13); L2.sign.push(sg); }
    if (r() < 0.35) B(w, 0.06, 0.06, 0, F + H + 0.5, hd, C(r() < 0.5 ? 0xb040ff : 0xffd040), 'led'); // LED strip along the roof edge
    const bl = toW(0, hd + 0.25); doorLights.push([bl[0], F + oh + 0.1, bl[1]]);
    if (bazaar.shops % 3 === 0) lamps.push([bl[0], bl[1], 4.5]);
    if (r() < 0.35) { const c2 = toW(0, hd + 2.1); cartSpots.push([c2[0], c2[1], ry]); }
    function placeL(list) { const q = mergeGeometries(list.map((g) => { if (g.attributes.uv) g.deleteAttribute('uv'); return g.index ? g.toNonIndexed() : g; })); q.rotateY(ry); q.translate(x, 0, z); return q; }
    for (const k in L2) if (L2[k].length) { const q = k === 'sign' ? mergeGeometries(L2[k]) : mergeGeometries(L2[k]); q.rotateY(ry); q.translate(x, 0, z); SH[k].push(q); }
  }
  // Houses go first along the lanes, facing them; then more houses are built against the ones
  // already there (side by side with their courtyards in line, or back to back), so the village
  // grows in joined clusters with shared walls, as in the photos, with narrow gaps for paths.
  const GAP = 0.06;
  while (houses.length < 230 && tries++ < 9000) {
    let x, z, ry, laneSide = false, joined = false;
    let w = 6 + r() * 4, d = 6.5 + r() * 3, cd = r() < 0.35 ? 0 : 4 + r() * 2.5; // about a third stand right on the lane
    if (ci < cands.length) { const [x0, z0, nx, nz] = cands[ci++]; const off = 1.6 + 0.3 + cd + d / 2; x = x0 + nx * off; z = z0 + nz * off; ry = Math.atan2(-nx, -nz); laneSide = true; }
    else if (houses.length && r() < 0.85) { // built against a house already there
      const h = houses[Math.floor(r() * houses.length)], ux = Math.cos(h.ry), uz = -Math.sin(h.ry), fx0 = Math.sin(h.ry), fz0 = Math.cos(h.ry), k = r();
      if (k < 0.7) { // beside it, front walls and courtyards in line
        const s2 = r() < 0.5 ? -1 : 1; cd = h.cd; const along = s2 * (h.w / 2 + w / 2 + GAP), back = (h.d - d) / 2;
        x = h.x + ux * along + fx0 * back; z = h.z + uz * along + fz0 * back; ry = h.ry;
      } else { // back to back, facing the other way
        cd = r() < 0.5 ? 0 : 4 + r() * 2; const off = h.d / 2 + d / 2 + GAP, sh = (r() - 0.5) * Math.max(0, h.w - w);
        x = h.x - fx0 * off + ux * sh; z = h.z - fz0 * off + uz * sh; ry = h.ry + Math.PI;
      }
      joined = true;
    }
    else { const ang = r() * Math.PI * 2, rad = 8 + Math.sqrt(r()) * (VILLAGE.r - 10); x = VILLAGE.x + Math.cos(ang) * rad; z = VILLAGE.z + Math.sin(ang) * rad; if (!inOutline(x, z)) continue; ry = Math.round(r() * 3) * Math.PI / 2 + (r() - 0.5) * 0.2; }
    if (Math.hypot(x - VILLAGE.x, z - VILLAGE.z) > VILLAGE.r - 4) continue;
    if (!inOutline(x, z)) continue;                                                   // only inside the village's mapped edge
    if (reserved.some(([rx, rz, rq]) => Math.hypot(x - rx, z - rz) < rq + 1.5)) continue; // packed close round the mosque and the hujra
    const R = rectOf(x, z, ry, w, d, cd);
    if (onLane(R, 1.65)) continue;                                                   // never on a lane
    if (roadDist(R.cx, R.cz) < ROAD_HALF + Math.hypot(R.hw, R.hd) + 2) continue;      // clear of the roads, with a verge
    { const ri = W.riverInfo(R.cx, R.cz); if (ri.d < ri.width * 0.5 + Math.hypot(R.hw, R.hd) + 6) continue; } // back from the river bank
    if (rects.some((Q2) => overlap(Q2, R, laneSide ? 0.05 : joined ? -0.02 : 1.5))) continue; // tightly packed: joined houses touch, wall to wall
    const y = Math.min(W.h(x - w / 2, z - d / 2), W.h(x + w / 2, z + d / 2), W.h(x, z)) - 0.3;
    const pal = r() < 0.6 ? BRICK : PLASTER, c = C(pal[Math.floor(r() * pal.length)]).multiplyScalar(0.9 + r() * 0.2);
    const storeys = r() < 0.35 ? 2 : 1;
    const fx = Math.sin(ry), fz = Math.cos(ry);
    const info = buildHouse(w, d, cd, x, y, z, ry, storeys, c, r);
    if (info.panels) panelHouses++; if (info.tank) tankHouses++;
    rects.push(R);
    houses.push({ x, z, w, d, cd, y, ry, storeys, tint: c.getHex(), panels: info.panels, tank: info.tank, roof: info.top, glow: info.glow, door: [x + fx * (d / 2 + cd + 1.2), z + fz * (d / 2 + cd + 1.2)] });
    if (laneSide) mapInfo.alongLanes++; else mapInfo.filled++; if (joined) mapInfo.joined = (mapInfo.joined || 0) + 1;
    footprints.push([x, z, w / 2 + 0.2, d / 2 + 0.2, -2]); colliders.push([x, z, w / 2 + 0.05, d / 2 + 0.05, ry, 3.2 * storeys]);
    if (cd > 0) { footprints.push([x + fx * (d / 2 + cd / 2), z + fz * (d / 2 + cd / 2), w / 2, cd / 2, -2]); colliders.push([x + fx * (d / 2 + cd / 2), z + fz * (d / 2 + cd / 2), w / 2 + 0.05, cd / 2 + 0.1, ry, 2.2]); } // the courtyard in front
  }
  mapInfo.panelHouses = panelHouses; mapInfo.tankHouses = tankHouses; mapInfo.panels = panels.length;
  // ---- power lines: concrete poles, a little out of true, with sagging wires ----
  // Along both sides of the bazaar road, with wires along each side and across the street, and
  // along the village lanes. One pole near the middle of the bazaar carries a transformer, and a
  // few service wires run from the poles to the nearest roofs. No street lamps on them.
  const poles = [], wires = [], poleG = [];
  const freeSpot = (x, z) => !rects.some((Q2) => { const dx = x - Q2.cx, dz = z - Q2.cz; return Math.abs(dx * Q2.ux[0] + dz * Q2.ux[1]) < Q2.hw + 0.3 && Math.abs(dx * Q2.uz[0] + dz * Q2.uz[1]) < Q2.hd + 0.3; })
    && !lanePts.some((q) => Math.hypot(q[0] - x, q[1] - z) < 1.7) && roadDist(x, z) > ROAD_HALF + 0.2 && (() => { const ri = W.riverInfo(x, z); return ri.d > ri.width * 0.5 + 2; })();
  const addPole = (x, z) => { const y = W.h(x, z), lean = [(r() - 0.5) * 0.08, (r() - 0.5) * 0.08], top = [x + lean[0] * 8, y + 8, z + lean[1] * 8]; poles.push({ x, z, y, top, lean }); return poles[poles.length - 1]; };
  const span = (a, b, dy = 0, sag = 0.45) => { const n = 6; let prev = null; for (let i = 0; i <= n; i++) { const u = i / n, p = [a[0] + (b[0] - a[0]) * u, a[1] + dy + (b[1] - a[1]) * u - sag * 4 * u * (1 - u), a[2] + (b[2] - a[2]) * u]; if (prev) wires.push(...prev, ...p); prev = p; } };
  if (bazaar.at && bazaar.len > 30) {
    const sides = [[], []];
    for (let s = 4; s < bazaar.len - 2; s += 20 + r() * 4) {
      const [px, pz, tx, tz] = bazaar.at(s);
      [1, -1].forEach((side, k) => { const nx = tz * side, nz = -tx * side, x = px + nx * (ROAD_HALF + 0.55), z = pz + nz * (ROAD_HALF + 0.55); const pl = addPole(x, z); pl.s = s; sides[k].push(pl); });
    }
    for (const row of sides) for (let i = 1; i < row.length; i++) for (const dy of [0, -0.35, -0.7]) span(row[i - 1].top, row[i].top, dy, 0.5 + 0.2 * r());
    // across the street at every angle, as in the photos: straight over, slanting to the next pole
    // or the one after, and down to the shop roofs on the far side
    const n0 = Math.min(sides[0].length, sides[1].length);
    for (let i = 0; i < n0; i++) {
      span(sides[0][i].top, sides[1][i].top, -0.2 - r() * 0.6, 0.3 + r() * 0.4);
      for (const di of [-1, 1, 2]) { const j = i + di; if (j >= 0 && j < sides[1].length && r() < 0.55) span(sides[0][i].top, sides[1][j].top, -0.3 - r() * 0.8, 0.4 + r() * 0.5); }
    }
    for (const [k, row] of sides.entries()) for (const pl of row) for (let m = 0; m < 2; m++) { // service drops to the shops across the road
      const [px, pz, tx, tz] = bazaar.at(Math.max(2, Math.min(bazaar.len - 2, (pl.s ?? 0) + (r() - 0.5) * 16))), sd = k === 0 ? -1 : 1, o = ROAD_HALF + 1.6;
      span(pl.top, [px + tz * sd * o, W.h(px, pz) + 3.6 + r() * 2.4, pz - tx * sd * o], -0.9 - r() * 0.5, 0.25 + r() * 0.3);
    }
    const mid = sides[0][Math.floor(sides[0].length / 2)]; if (mid) mid.transformer = true;
  }
  { // along the lanes: a pole every 26 to 34 m of lane, chains broken where the lane points jump
    let last = null, run = 0;
    for (let i = 1; i < lanePts.length; i++) {
      const a = lanePts[i - 1], b = lanePts[i], step = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (step > 3.5) { last = null; run = 0; continue; }
      run += step; if (run < 26 + r() * 8 && last) continue;
      const ux = (b[0] - a[0]) / (step || 1), uz = (b[1] - a[1]) / (step || 1), x = b[0] - uz * 2.1, z = b[1] + ux * 2.1;
      if (!freeSpot(x, z)) continue;
      const pl = addPole(x, z); if (last && Math.hypot(last.x - x, last.z - z) < 45) { span(last.top, pl.top, 0, 0.5); span(last.top, pl.top, -0.4, 0.55); } last = pl; run = 0;
    }
  }
  // service wires from a pole to a roof corner nearby
  for (const pl of poles) { if (r() > 0.5) continue; const h = houses.find((q) => Math.hypot(q.x - pl.x, q.z - pl.z) < 14); if (h) span(pl.top, [h.x, h.roof + 0.6, h.z], -0.7, 0.3); }
  for (const pl of poles) {
    const P2 = [], pb = (bw, bh, bd, lx, ly, lz, c) => { const q = new THREE.BoxGeometry(bw, bh, bd); q.deleteAttribute('uv'); q.translate(lx, ly + bh / 2, lz); P2.push(colored(q, C(c))); };
    pb(0.22, 8.4, 0.22, 0, -0.4, 0, 0x9c978d); pb(1.4, 0.1, 0.1, 0, 7.75, 0, 0x5a5a5a);
    if (pl.transformer) { pb(0.9, 1.1, 0.7, 0, 5.2, 0.55, 0x7c8288); pb(1.3, 0.08, 1.0, 0, 5.1, 0.45, 0x5a5a5a); for (const sx of [-0.3, 0, 0.3]) pb(0.08, 0.35, 0.08, sx, 6.3, 0.55, 0xd8d0c0); pb(0.5, 0.5, 0.25, 0, 2.2, 0.2, 0x8a9096); }
    else if (r() < 0.4) pb(0.35, 0.45, 0.2, 0, 2.6, 0.16, 0x8a9096); // a meter box
    const q = mergeGeometries(P2); q.rotateX(pl.lean[1]); q.rotateZ(-pl.lean[0]); q.translate(pl.x, pl.y, pl.z); poleG.push(q); footprints.push([pl.x, pl.z, 0.25, 0.25, -2]); colliders.push([pl.x, pl.z, 0.2, 0.2, 0, 8]);
  }
  if (poleG.length) { const pm = new THREE.Mesh(mergeGeometries(poleG), patchStandard(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 }), { wet: 1 })); pm.castShadow = true; pm.receiveShadow = true; pm.name = 'powerPoles'; group.add(pm); }
  if (wires.length) { const wg = new THREE.BufferGeometry(); wg.setAttribute('position', new THREE.Float32BufferAttribute(wires, 3)); const wl = new THREE.LineSegments(wg, new THREE.LineBasicMaterial({ color: 0x15171a })); wl.name = 'powerWires'; group.add(wl); }
  mapInfo.poles = poles.length; mapInfo.transformer = poles.some((p) => p.transformer);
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
  // no street lamps in the village: a bare white bulb by each door and gate. A few of them also light
  // the ground (the ground shader takes a limited number of light pools).
  { const step = Math.max(1, Math.floor(doorLights.length / 18)); for (let i = 0; i < doorLights.length; i += step) lamps.push([doorLights[i][0], doorLights[i][2], 4]); }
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
  // warm lamplight in the windows. Each house's windows light up only while someone is at home and
  // awake (main.js decides each house's light from the people, see setHouseLights): a 'lit' value
  // per vertex scales the glow, so one draw call still serves every window in the village.
  const glowMat = new THREE.MeshStandardMaterial({ vertexColors: true, color: 0x222222, emissive: 0xffb866, emissiveIntensity: 0 });
  glowMat.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float lit; varying float vLit;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvLit = lit;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vLit;').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance *= vLit;');
  };
  const glowStart = []; let gv = 0; for (const g of glow) { glowStart.push(gv); gv += g.attributes.position.count; } glowStart.push(gv);
  const glowGeo = mergeGeometries(glow.map((g) => { if (g.attributes.uv) g.deleteAttribute('uv'); return g; }));
  const litAttr = new THREE.BufferAttribute(new Float32Array(glowGeo.attributes.position.count).fill(1), 1); glowGeo.setAttribute('lit', litAttr);
  group.add(new THREE.Mesh(glowGeo, glowMat));
  const houseLit = new Float32Array(houses.length).fill(1);
  // on: one value per house, 0 (dark) to 1 (lit); the mosque and the shops' upper rooms stay lit
  function setHouseLights(on) {
    let changed = false;
    houses.forEach((h, i) => { const v = on[i]; if (h.glow == null || Math.abs(houseLit[i] - v) < 0.01) return; houseLit[i] = v; litAttr.array.fill(v, glowStart[h.glow], glowStart[h.glow + 1]); changed = true; });
    if (changed) litAttr.needsUpdate = true;
  }
  // two real point lights for the lantern glow near the mosque
  const pl = [];
  for (const [x, z] of [[mx - 6, mz + 8], [hx, hz + 8]]) { const p = new THREE.PointLight(0xff9a50, 0, 28, 1.6); p.position.set(x, W.h(x, z) + 3.5, z); group.add(p); pl.push(p); }
  // solar panels (one instanced mesh): dark cells in a pale frame, tilted about 25 degrees to the
  // south on steel legs that reach down to the roof
  if (panels.length) {
    const T = 0.44, parts = [];
    const pb = (bw, bh, bd, px, py, pz, c) => { const g = new THREE.BoxGeometry(bw, bh, bd); g.deleteAttribute('uv'); g.translate(px, py, pz); parts.push(colored(g, C(c))); };
    // kept to 72 triangles: the cells with a pale rim drawn as two plates, a low rail and post in front, two legs behind
    pb(1.0, 0.03, 1.75, 0, -0.012, 0, 0xb9bcc0); pb(0.94, 0.03, 1.69, 0, 0.006, 0, 0x1b2a48);
    const tilted = mergeGeometries(parts.splice(0)); tilted.rotateX(T);
    pb(0.9, 0.06, 0.06, 0, -0.4, 0.75, 0x6e7176); pb(0.05, 1.7, 0.05, 0, -0.4 - 0.85, 0.75, 0x6e7176); for (const sx of [-0.42, 0.42]) pb(0.05, 2.4, 0.05, sx, 0.33 - 1.2, -0.75, 0x6e7176);
    const g = mergeGeometries([tilted, ...parts]);
    const pm = new THREE.InstancedMesh(g, patchStandard(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.3, metalness: 0.35 }), { wet: 1 }), panels.length);
    const m4 = new THREE.Matrix4();
    panels.forEach(([px, py, pz], i) => pm.setMatrixAt(i, m4.makeTranslation(px, py, pz)));
    pm.castShadow = false; pm.receiveShadow = true; pm.name = 'solarPanels'; group.add(pm); // (low on the roof: their shadow is not worth a shadow draw)
  }
  // small round water tanks on some roofs (white, grey or black plastic)
  if (tanks.length) {
    const body = new THREE.CylinderGeometry(0.55, 0.55, 1.0, 12); body.translate(0, 0.5, 0);
    const lid = new THREE.SphereGeometry(0.55, 12, 4, 0, Math.PI * 2, 0, Math.PI / 2); lid.scale(1, 0.3, 1); lid.translate(0, 1.0, 0);
    const cap = new THREE.CylinderGeometry(0.16, 0.16, 0.1, 8); cap.translate(0, 1.18, 0);
    const tg = mergeGeometries([body, lid, cap].map((q) => { q.deleteAttribute('uv'); return q.index ? q.toNonIndexed() : q; }));
    const tm = new THREE.InstancedMesh(tg, patchStandard(new THREE.MeshStandardMaterial({ roughness: 0.6 }), { wet: 1 }), tanks.length);
    const cols = [0xe8e6e0, 0x8a8d90, 0x222222].map((c) => C(c)), m4 = new THREE.Matrix4();
    tanks.forEach(([tx, ty, tz, k], i) => { tm.setMatrixAt(i, m4.makeTranslation(tx, ty, tz)); tm.setColorAt(i, cols[k]); });
    tm.castShadow = false; tm.receiveShadow = true; tm.name = 'roofTanks'; group.add(tm);
  }
  // the bazaar's meshes: shop fronts, shutters (shut or rolled up), lights inside, LED strips, boards
  const shopMat = patchStandard(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 }), { wet: 1 });
  const shopMesh = (k, mat) => { if (!SH[k].length) return null; const m = new THREE.Mesh(mergeGeometries(SH[k]), mat); m.name = 'bazaar_' + k; m.castShadow = m.receiveShadow = k === 'solid' || k === 'closed'; group.add(m); return m; };
  shopMesh('solid', shopMat); const shutMesh = shopMesh('closed', shopMat), drumMesh = shopMesh('open', shopMat);
  const litMat = new THREE.MeshStandardMaterial({ vertexColors: true, color: 0x111111, emissive: 0xf4f8ff, emissiveIntensity: 0.4 }); const litMesh = shopMesh('lit', litMat);
  const ledMat = new THREE.MeshBasicMaterial({ vertexColors: true }); const ledMesh = shopMesh('led', ledMat);
  // inside the open shops: lit by the tube light (their own colour glows a little at night)
  const goodsMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, emissive: 0xffffff, emissiveIntensity: 0 });
  goodsMat.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance *= diffuseColor.rgb;'); };
  const goodsMesh = shopMesh('goods', goodsMat);
  const spillMat = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, color: 0xfff0d8 });
  const spillMesh = shopMesh('spill', spillMat); if (spillMesh) { spillMesh.castShadow = spillMesh.receiveShadow = false; spillMesh.renderOrder = 2; }
  const signMat = new THREE.MeshStandardMaterial({ map: bazaar.signTex, roughness: 0.7, emissive: 0xffffff, emissiveMap: bazaar.signTex, emissiveIntensity: 0 }); const signMesh = shopMesh('sign', signMat);
  if (signMesh) { signMesh.name = 'bazaarSigns'; app.villageSigns = signMesh; }
  labels.push({ name: 'Village bazaar', x: bazaar.x, y: 12, z: bazaar.z, kind: 'market' });
  // the bare bulbs by the doors and gates
  const bulbMat = new THREE.MeshStandardMaterial({ color: 0x333333, emissive: 0xfff4e0, emissiveIntensity: 0 });
  if (doorLights.length) { const bg = []; for (const [bx, by, bz] of doorLights) { const q = new THREE.SphereGeometry(0.09, 6, 4); q.translate(bx, by, bz); q.deleteAttribute('uv'); bg.push(q); } const bm = new THREE.Mesh(mergeGeometries(bg), bulbMat); bm.name = 'doorBulbs'; group.add(bm); }
  function setNight(n, hour = 12) {
    glowMat.emissiveIntensity = 0.05 + n * 2.2; bulbMat.emissiveIntensity = n * 6; pl.forEach((p) => p.intensity = n * 60);
    const open = hour >= 6 && hour < 21; // shops open from six in the morning to nine at night
    if (shutMesh) shutMesh.visible = !open; if (drumMesh) drumMesh.visible = open; if (litMesh) { litMesh.visible = open; litMat.emissiveIntensity = 0.4 + n * 2.6; }
    goodsMat.emissiveIntensity = open ? 0.12 + n * 0.85 : 0; if (spillMesh) { spillMesh.visible = open && n > 0.05; spillMat.opacity = n * 0.22; }
    if (ledMesh) { ledMesh.visible = n > 0.2; ledMat.color.setScalar(0.4 + n * 2.0); }
    signMat.emissiveIntensity = n * 0.35; bazaar.open = open;
  }
  const laneFoot = lanePts.map((p) => [p[0], p[1], 2.4, 2.4]);
  return { group, footprints, laneFoot, lamps, labels, houses, stacks, mosque: [mx, mz], hujra: [hx, hz], setNight, useKit, mapInfo, lanePts, doorLights, bazaar, colliders, setHouseLights, houseLit };
}
