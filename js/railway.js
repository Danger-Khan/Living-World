import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { patchStandard } from './globals.js';
import { CAPS } from './caps.js';
import { SETTINGS as TRAIN } from './behaviours/train.js';

// A railway loop for Imaad's toy train. The line is a closed, wandering loop (not a circle or an
// ellipse) through four stations: from the city station outside the north wall it swings round
// under the hills, crosses the river on a bridge to the mountain station, runs down through the
// forest to the desert station, along the south of the farms, over the river mouth on a second
// bridge to the port station, and north beside the city wall back to the city.
// The track is his track_straight model, bent piece by piece along the curve so the rails run
// on without gaps; the train (locomotive, two coaches, a wagon) runs round it for ever.

// waypoints of the loop (x, z): it runs through four stations (city, mountain, desert, port)
// and the curve through the waypoints is smooth, with no two stretches close together
const WAY = [
  [150, -80], [205, -92], [228, -128], [180, -160], [120, -148], [60, -160], [10, -140], [-40, -168], [-80, -174],
  [-125, -152], [-170, -96], [-200, -22], [-228, 55], [-265, 110], [-290, 150], [-276, 196], [-228, 214], [-150, 212],
  [-60, 214], [20, 214], [60, 220], [86, 196], [86, 140], [85, 60], [84, -8], [84, -52], [108, -86], // kept 13 m clear of the city wall
];
export const STATIONS = [
  { name: 'City station', x: 150, z: -80 }, { name: 'Mountain station', x: -60, z: -172 },
  { name: 'Desert station', x: -284, z: 135 }, { name: 'Port station', x: 86, z: 192 },
];

export function planRailway(W, roads = [], opt = {}) {
  const way = opt.way || WAY, stationList = opt.stations || STATIONS;
  const curve = new THREE.CatmullRomCurve3(way.map(([x, z]) => new THREE.Vector3(x, 0, z)), true, 'centripetal');
  const total = curve.getLength(), n = Math.ceil(total);
  const pts = curve.getSpacedPoints(n);                    // one point a metre
  const g = pts.map((p) => W.h(p.x, p.z));
  // the line needs a gentle grade: smooth the ground, and lift it over the river for a bridge
  // the bed sits above the ground across its whole width (not only at the centre line), so on a
  // hillside the ground never rises over the rails on the uphill side
  const gw = pts.map((p, i) => { const q = pts[(i + 1) % n], o = pts[(i - 1 + n) % n], dx = q.x - o.x, dz = q.z - o.z, l = Math.hypot(dx, dz) || 1, nx = dz / l, nz = -dx / l;
    let m = g[i]; for (const off of [-4.2, -3.4, -2.8, 2.8, 3.4, 4.2]) m = Math.max(m, W.h(p.x + nx * off, p.z + nz * off)); return m; });
  const need = pts.map((p, i) => { const ri = W.riverInfo(p.x, p.z); const wet = ri.d < ri.width * 0.5 + 7; return wet ? Math.max(gw[i], ri.level + 3.2) : gw[i] + 0.15; });
  let y = need.slice();
  const smooth = (a, R) => a.map((_, i) => { let s = 0; for (let k = -R; k <= R; k++) s += a[(i + k + n) % n]; return s / (2 * R + 1); });
  for (let it = 0; it < 4; it++) { y = smooth(y, 18); y = y.map((v, i) => Math.max(v, need[i])); }
  y = smooth(y, 4);
  if (opt.way) y = y.map((v, i) => Math.max(v, need[i])); // (the country's hills are rougher: the last smoothing must not dip the bed into them)
  // level crossings: where a road crosses the line
  const crossings = [];
  for (const road of roads) {
    let best = null;
    for (let i = 0; i < n; i++) { const p = pts[i]; if (opt.pointOk && !opt.pointOk(p)) continue; for (let k = 0; k < road.length; k++) { const q = road[k]; if (opt.roadOk && !opt.roadOk(q)) continue; const d = Math.hypot(q[0] - p.x, q[2] - p.z); if (d < 3 && (!best || d < best.d)) best = { i, d, y: q[1], x: q[0], z: q[2], k, road }; } }
    if (best) crossings.push(best);
  }
  // (the road is raised to the rail tops at each crossing: see raiseRoadsAtCrossings below)
  const bridge = pts.map((p) => { const ri = W.riverInfo(p.x, p.z); return ri.d < ri.width * 0.5 + 9; });
  const at = (s) => { // position and heading at distance s along the loop
    s = ((s % total) + total) % total; const f = s / total * n, i = Math.floor(f) % n, j = (i + 1) % n, u = f - Math.floor(f);
    const a = pts[i], b = pts[j];
    return { x: a.x + (b.x - a.x) * u, z: a.z + (b.z - a.z) * u, y: y[i] + (y[j] - y[i]) * u };
  };
  // footprints so trees, props and buildings keep off the line (a box every 6 m)
  const foot = []; for (let i = 0; i < n; i += 6) foot.push([pts[i].x, pts[i].z, 6, 6]);
  const near = (x, z) => { let b = 0, bd = 1e9; for (let i = 0; i < n; i++) { const d = Math.hypot(pts[i].x - x, pts[i].z - z); if (d < bd) { bd = d; b = i; } } return b; };
  const stations = stationList.map((st) => {
    const i = near(st.x, st.z), p = pts[i], a = pts[(i - 15 + n) % n], b = pts[(i + 15) % n];
    const turn = (b.x - p.x) * (p.z - a.z) - (b.z - p.z) * (p.x - a.x), side = turn > 0 ? 1 : -1, l = Math.hypot(b.x - a.x, b.z - a.z) || 1, dx = (b.x - a.x) / l, dz = (b.z - a.z) / l;
    // the station's name board stands at the back of the platform, 14 m along from the shelter,
    // parallel to the track so it reads from the platform and from the train
    const sp = pts[(i + 14) % n], sq = pts[(i + 15) % n], sl = Math.hypot(sq.x - sp.x, sq.z - sp.z) || 1, sdx = (sq.x - sp.x) / sl, sdz = (sq.z - sp.z) / sl;
    return { ...st, i, side, s: i / n * total, x: p.x, z: p.z, signX: sp.x + sdz * 8.4 * side, signZ: sp.z - sdx * 8.4 * side, signY: y[(i + 14) % n] + 1.1, signYaw: Math.atan2(-sdz * side, sdx * side) };
  });
  for (const st of stations) for (let k = -20; k <= 20; k += 5) { const p = pts[(st.i + k + n) % n]; foot.push([p.x, p.z, 11, 11]); }
  return { curve, total, n, pts, y, g, bridge, at, foot, stations, big: !!opt.way, crossings: crossings.map((c) => ({ i: c.i, s: c.i / n * total, x: c.x, z: c.z, y: c.y, k: c.k, road: c.road })) };
}

// track, embankment, bridges, the station platform and the train itself
export function buildRailway(R, W, geos, mat) {
  const group = new THREE.Group(); group.name = 'railway';
  const { pts, y, n, total } = R; const chunks = [];
  const dir = (i) => { const a = pts[(i - 1 + n) % n], b = pts[(i + 1) % n]; const dx = b.x - a.x, dz = b.z - a.z, l = Math.hypot(dx, dz) || 1; return [dx / l, dz / l]; };
  const at = (s) => { s = ((s % total) + total) % total; const f = s / total * n, i = Math.floor(f) % n, u = f - Math.floor(f), j = (i + 1) % n; const d0 = dir(i), d1 = dir(j);
    return { x: pts[i].x + (pts[j].x - pts[i].x) * u, z: pts[i].z + (pts[j].z - pts[i].z) * u, y: y[i] + (y[j] - y[i]) * u, dx: d0[0] + (d1[0] - d0[0]) * u, dz: d0[1] + (d1[1] - d0[1]) * u }; };
  // ---- his track_straight, bent along the loop: each copy covers one stretch of length Ls ----
  const tg = geos.track_straight;
  if (tg) {
    tg.computeBoundingBox(); const bb = tg.boundingBox, len = bb.max.z - bb.min.z;
    const copies = Math.round(total / len), Ls = total / copies, list = [];
    const src = tg.index ? tg.toNonIndexed() : tg;
    for (let c = 0; c < copies; c++) {
      const g = src.clone(), p = g.attributes.position, nr = g.attributes.normal;
      for (let i = 0; i < p.count; i++) {
        const lx = p.getX(i), ly = p.getY(i), lz = p.getZ(i);
        const s = c * Ls + (lz - bb.min.z) / len * Ls, A = at(s), l = Math.hypot(A.dx, A.dz) || 1, tx = A.dx / l, tz = A.dz / l;
        // the model runs along z; its x goes to the side of the line (right-hand normal)
        p.setXYZ(i, A.x + tz * lx, A.y + ly, A.z - tx * lx);
        const nx = nr.getX(i), nz = nr.getZ(i); nr.setXYZ(i, tz * nx + tx * nz, nr.getY(i), -tx * nx + tz * nz);
      }
      // his rails are one straight box per piece, so on a curve they cut across the sleepers;
      // keep his sleepers here and lay the rails below as continuous bent strips
      const cA = g.attributes.color; if (cA) {
        const keep = []; for (let t = 0; t < p.count; t += 3) { const isRail = cA.getX(t) > 0.35 && Math.abs(cA.getX(t) - cA.getZ(t)) < 0.08; if (!isRail) keep.push(t); }
        const ng = new THREE.BufferGeometry(); for (const nm in g.attributes) { const A = g.attributes[nm], arr = new A.array.constructor(keep.length * 3 * A.itemSize); keep.forEach((t, k) => arr.set(A.array.subarray(t * A.itemSize, (t + 3) * A.itemSize), k * 3 * A.itemSize)); ng.setAttribute(nm, new THREE.BufferAttribute(arr, A.itemSize, A.normalized)); }
        list.push(ng);
      } else list.push(g);
    }
    // two continuous rails round the whole loop, centred on the sleepers (2.8 m either side, 0.4 m
    // wide, top 1.0 m above the track bed), sampled every 1.5 m so they follow the curve
    const rp = [], rn = [], rc = [], ri = [], step = total / Math.round(total / (R.big ? 4 : 1.5)), metal = new THREE.Color(0x9aa0a8);
    const prof = [[-0.2, 0.4], [-0.2, 1.0], [0.2, 1.0], [0.2, 0.4]], nrm = [[-1, 0], [0, 1], [0, 1], [1, 0]];
    for (const side of [-1, 1]) {
      const base = rp.length / 3, m = Math.round(total / step);
      for (let k = 0; k <= m; k++) {
        const A = at(k * step), l = Math.hypot(A.dx, A.dz) || 1, tx = A.dx / l, tz = A.dz / l;
        for (let q = 0; q < 4; q++) { const lx = side * 2.8 + prof[q][0]; rp.push(A.x + tz * lx, A.y + prof[q][1], A.z - tx * lx); rn.push(tz * nrm[q][0], nrm[q][1], -tx * nrm[q][0]); rc.push(metal.r, metal.g, metal.b); }
        if (k) { const a0 = base + (k - 1) * 4, b0 = base + k * 4; for (let q = 0; q < 3; q++) ri.push(a0 + q, b0 + q, a0 + q + 1, a0 + q + 1, b0 + q, b0 + q + 1); }
      }
    }
    const rg = new THREE.BufferGeometry(); rg.setAttribute('position', new THREE.Float32BufferAttribute(rp, 3)); rg.setAttribute('normal', new THREE.Float32BufferAttribute(rn, 3)); rg.setAttribute('color', new THREE.Float32BufferAttribute(rc, 3)); rg.setIndex(ri);
    const rails = new THREE.Mesh(rg, mat); rails.receiveShadow = true; group.add(rails);
    if (!R.big) { const track = new THREE.Mesh(mergeGeometries(list), mat); track.receiveShadow = true; track.castShadow = true; group.add(track); }
    else { // the country's long loop: the sleepers in stretches of about 300 m, drawn only within 700 m of the camera
      const per = Math.max(1, Math.round(300 / Ls)); for (let c = 0; c < list.length; c += per) { const m = new THREE.Mesh(mergeGeometries(list.slice(c, c + per)), mat); m.receiveShadow = true; m.geometry.computeBoundingSphere(); m.name = 'track-chunk'; group.add(m); chunks.push(m); } }
  }
  // ---- ballast embankment (or a bridge deck with piers over the river) ----
  const pos = [], col = [], idx = [];
  const ballast = new THREE.Color(0x8d8578), deck = new THREE.Color(0x9a9a96);
  for (let i = 0; i <= n; i++) {
    const k = i % n, p = pts[k], [dx, dz] = dir(k), nx = dz, nz = -dx, top = y[k] - 0.02, foot = Math.min(R.g[k] - 0.4, top - 0.3);
    const br = R.bridge[k], c = br ? deck : ballast;
    const w = Math.min(6.5, 4.4 + (top - foot) * 1.2), prof = br ? [[-4.4, top - 1.2], [-4.4, top], [4.4, top], [4.4, top - 1.2]] : [[-w, foot], [-4.2, top], [4.2, top], [w, foot]];
    for (const [o, yy] of prof) { pos.push(p.x + nx * o, yy, p.z + nz * o); col.push(c.r, c.g, c.b); }
    if (i > 0) { const a = (i - 1) * 4, b = i * 4; for (let q = 0; q < 3; q++) idx.push(a + q, b + q, a + q + 1, a + q + 1, b + q, b + q + 1); }
  }
  const eg = new THREE.BufferGeometry(); eg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); eg.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); eg.setIndex(idx); eg.computeVertexNormals();
  const parts = [eg];
  // bridge piers every 12 m and railings on both sides
  for (let i = 0; i < n; i += 12) if (R.bridge[i]) {
    const p = pts[i], h = y[i] - R.g[i] + 3; const pg = new THREE.CylinderGeometry(0.9, 1.1, h, 8); pg.translate(p.x, y[i] - 1.2 - h / 2, p.z); parts.push(paint(pg, 0x8a8a86));
  }
  for (let i = 0; i < n; i += 2) if (R.bridge[i]) for (const s of [-1, 1]) {
    const p = pts[i], [dx, dz] = dir(i); const rg = new THREE.BoxGeometry(0.15, 1.0, 2.1); rg.rotateY(Math.atan2(dx, dz)); rg.translate(p.x + dz * 4.3 * s, y[i] + 0.5, p.z - dx * 4.3 * s); parts.push(paint(rg, 0x4a4a50));
  }
  // a platform, a yellow edge line and a shelter at every station, on the outside of the curve.
  // The platform follows the track's curve (a strip along the line, 3.9 to 9.0 m out from its
  // centre), so its edge keeps the same gap to the train all along.
  for (const st of R.stations) {
    const side = st.side, ppos = [], pidx = [], top = (k) => y[(st.i + k + n) % n] + 1.1;
    const frame = (k) => { const kk = (st.i + k + n) % n, p = pts[kk], [dx, dz] = dir(kk); return { p, nx: dz * side, nz: -dx * side, dx, dz }; };
    const X = [3.9, 9.0], K0 = -20, K1 = 20;
    for (let k = K0; k <= K1; k++) {
      const f = frame(k), t = top(k);
      for (const [o, yy] of [[X[0], t - 3], [X[0], t], [X[1], t], [X[1], t - 3]]) ppos.push(f.p.x + f.nx * o, yy, f.p.z + f.nz * o);
      if (k > K0) { const a = (k - K0 - 1) * 4, b = (k - K0) * 4; for (let q = 0; q < 3; q++) pidx.push(a + q, b + q, a + q + 1, a + q + 1, b + q, b + q + 1); }
    }
    for (const [k, sgn] of [[K0, -1], [K1, 1]]) { const a = (k - K0) * 4; pidx.push(...(sgn > 0 ? [a, a + 1, a + 2, a, a + 2, a + 3] : [a, a + 2, a + 1, a, a + 3, a + 2])); }
    const pg = new THREE.BufferGeometry(); pg.setAttribute('position', new THREE.Float32BufferAttribute(ppos, 3)); pg.setIndex(pidx); pg.computeVertexNormals(); parts.push(paint(pg, 0xcfc8b8));
    // yellow safety line 0.5 m from the edge, as a strip too
    const lpos = [], lidx = [];
    for (let k = K0; k <= K1; k++) { const f = frame(k), t = top(k) + 0.02; for (const o of [4.3, 4.7]) lpos.push(f.p.x + f.nx * o, t, f.p.z + f.nz * o); if (k > K0) { const a = (k - K0 - 1) * 2; lidx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); } }
    const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.Float32BufferAttribute(lpos, 3)); lg.setIndex(lidx); lg.computeVertexNormals(); parts.push(paint(lg, 0xf2c230));
    // the shelter and bench stand on the platform at its middle, set back from the edge
    const f0 = frame(0), yaw = Math.atan2(f0.dx, f0.dz), py = top(0) - 1.1;
    const at0 = (o, a) => [f0.p.x + f0.nx * o + f0.dx * a, f0.p.z + f0.nz * o + f0.dz * a];
    { const [x, z] = at0(7.0, 0); const rf = new THREE.BoxGeometry(3.8, 0.25, 12); rf.rotateY(yaw); rf.translate(x, py + 4.3, z); parts.push(paint(rf, 0xb8482e)); }
    for (const t of [-5, 5]) { const [x, z] = at0(8.4, t); const c = new THREE.CylinderGeometry(0.15, 0.15, 3.2, 6); c.translate(x, py + 2.7, z); parts.push(paint(c, 0x3a3a40)); }
    { const [x, z] = at0(8.2, 0); const bench = new THREE.BoxGeometry(0.6, 0.45, 3); bench.rotateY(yaw); bench.translate(x, py + 1.33, z); parts.push(paint(bench, 0x7a5232)); }
    { const [x, z] = at0(6.4, 0); st.platform = { x, z, yaw, y: py + 1.1 }; }
  }
  R.platform = R.stations[0].platform;
  const em = new THREE.Mesh(mergeGeometries(parts.map((g) => (g.index ? g.toNonIndexed() : g)).map((g) => { if (g.attributes.uv) g.deleteAttribute('uv'); return g; })),
    patchStandard(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 }), {}));
  em.receiveShadow = true; em.castShadow = true; group.add(em);
  // ---- the train: locomotive, two coaches and a wagon, his models, coupled 0.2 m apart ----
  const consist = ['train_loco', ...['train_passenger', 'train_passenger', 'train_cargo', 'train_cargo'].slice(0, CAPS.trainCars)].filter((k) => geos[k]);
  const cars = consist.map((k) => { const m = new THREE.Mesh(geos[k], mat); m.castShadow = true; m.matrixAutoUpdate = false; group.add(m); return m; });
  const CAR = 12.2, AX = 3.6, RAIL = 1.0;
  let s = 0, speed = 0;
  const v1 = new THREE.Vector3(), v2 = new THREE.Vector3(), q = new THREE.Quaternion(), e = new THREE.Euler(), one = new THREE.Vector3(1, 1, 1);
  const place = () => cars.forEach((m, k) => {
    const sc = s - k * CAR, f = at(sc + AX), b = at(sc - AX);
    v1.set((f.x + b.x) / 2, (f.y + b.y) / 2 + RAIL, (f.z + b.z) / 2);
    const yaw = Math.atan2(f.x - b.x, f.z - b.z) + Math.PI, pitch = Math.atan2(f.y - b.y, AX * 2);  // his locomotive faces -z
    e.set(pitch, yaw, 0, 'YXZ'); q.setFromEuler(e); m.matrix.compose(v1, q, one);
  });
  place();
  // ---- timetable: the train runs on the world's clock, not from when the page opened ----
  // Each leg from one station to the next: speed up at 0.5 m/s2 to 11 m/s, run, slow down, then
  // stand at the station for CAPS.trainStopMinutes. The position is worked out from the clock, so
  // a visitor can arrive mid-journey or mid-stop, a reload does not restart it, and a faster clock
  // in the Time menu moves the train faster too.
  const VMAX = TRAIN.TOP_SPEED_MS, ACC = TRAIN.ACCELERATION, STOP = CAPS.trainStopMinutes * 60;
  const stopS = R.stations.map((st) => st.s + CAR * 1.5).map((v) => ((v % total) + total) % total);
  const order = stopS.map((v, k) => [v, k]).sort((a, b) => a[0] - b[0]);
  const legs = order.map(([s0, k], m) => { const [s1, k1] = order[(m + 1) % order.length]; const D = ((s1 - s0) + total) % total || total; const tAcc = VMAX / ACC, dAcc = 0.5 * ACC * tAcc * tAcc;
    const run = D > 2 * dAcc ? 2 * tAcc + (D - 2 * dAcc) / VMAX : 2 * Math.sqrt(D / ACC); return { s0, D, run, from: k, to: k1 }; });
  const lap = legs.reduce((a, L) => a + STOP + L.run, 0), moving = legs.reduce((a, L) => a + L.run, 0);
  const distAt = (L, t) => { const tAcc = Math.min(VMAX / ACC, L.run / 2), vTop = ACC * tAcc, dAcc = 0.5 * ACC * tAcc * tAcc, tCruise = L.run - 2 * tAcc;
    if (t < tAcc) return 0.5 * ACC * t * t; if (t < tAcc + tCruise) return dAcc + vTop * (t - tAcc); const u = L.run - t; return L.D - 0.5 * ACC * u * u; };
  const state = { station: 0, next: 0, departsIn: 0, moving: false };
  // a small departures board under each shelter: "Departs in 12 min" while the train stands
  // there, otherwise "Next train 17:40" (local time)
  const boards = R.stations.map((st) => {
    const cv = document.createElement('canvas'); cv.width = 256; cv.height = 64; const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
    const m = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 0.6), new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide, toneMapped: false }));
    const P = st.platform; m.position.set(P.x + Math.sin(P.yaw) * -3.2, P.y + 2.3, P.z + Math.cos(P.yaw) * -3.2); m.rotation.y = P.yaw + Math.PI / 2; group.add(m);
    return { cv, tex, last: '' };
  });
  let boardT = -1;
  const hhmm = (sec) => { const d = new Date((sec + 5 * 3600) * 1000); return String(d.getUTCHours()).padStart(2, '0') + ':' + String(d.getUTCMinutes()).padStart(2, '0'); };
  function drawBoards(simSec) {
    boards.forEach((B, k) => {
      const here = !state.moving && state.station === k, txt = here ? `Departs in ${Math.max(1, Math.ceil(state.departsIn / 60))} min` : `Next train ${hhmm(departsAt(k, simSec) - STOP)}`;
      if (txt === B.last) return; B.last = txt; const c = B.cv.getContext('2d');
      c.fillStyle = '#10161f'; c.fillRect(0, 0, 256, 64); c.fillStyle = here ? '#ffd27a' : '#9fe3a5'; c.font = '700 26px system-ui, sans-serif'; c.textBaseline = 'middle'; c.fillText(txt, 12, 33); B.tex.needsUpdate = true;
    });
  }
  function update(dt, simSec) {
    if (!cars.length) return;
    if (Math.abs(simSec - boardT) > 5) { boardT = simSec; setTimeout(() => drawBoards(simSec), 0); }
    let t = ((simSec % lap) + lap) % lap;
    for (const L of legs) {
      if (t < STOP) { s = L.s0; state.moving = false; state.station = L.from; state.next = L.to; state.departsIn = STOP - t; break; }
      t -= STOP;
      if (t < L.run) { s = L.s0 + distAt(L, t); state.moving = true; state.station = -1; state.next = L.to; state.departsIn = 0; break; }
      t -= L.run;
    }
    place();
  }
  // when the train next leaves each station, for the boards on the platforms
  function departsAt(k, simSec) { let t0 = Math.floor(simSec / lap) * lap; for (let c = 0; c < 2; c++, t0 += lap) { let t = t0; for (const L of legs) { t += STOP; if (L.from === k && t > simSec) return t; t += L.run; } } return simSec; }
  // stretches of the long loop are drawn only near the camera
  const near = (cam) => { const p = cam.position, r2 = (700 + Math.max(0, p.y)) ** 2; for (const m of chunks) { const c = m.geometry.boundingSphere.center; m.visible = (c.x - p.x) ** 2 + (c.z - p.z) ** 2 < r2; } };
  return { group, update, near, cars, curve: R, state, departsAt, lapSeconds: lap, movingSeconds: moving, headS: () => s };
}

function paint(g, hex) {
  if (g.index) g = g.toNonIndexed();
  const c = new THREE.Color(hex), n = g.attributes.position.count, a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; }
  g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g;
}

// Level crossings: the road rises on short ramps (10 m) to the rail tops, so the track bed and
// sleepers stay at their height right up to the road's edge, and the road covers them only where it
// crosses. The road's own points move too, so traffic drives over the hump. Kerbs fill the side of
// the raised stretch down to the ground.
export function raiseRoadsAtCrossings(rail, roads, meshes, W) {
  const skirts = [];
  for (const c of rail.crossings) {
    const k0 = roads.indexOf(c.road); if (k0 < 0) continue;
    const pts = roads[k0], mesh = meshes[k0], top = rail.y[c.i] + 1.0 + 0.02;
    const P = mesh ? mesh.geometry.attributes.position : null;
    for (let k = 0; k < pts.length; k++) {
      const d = Math.abs(pts[k][0] - c.x); if (d > 16) continue;
      const w = d < 6 ? 1 : 1 - (d - 6) / 10, ny = Math.max(pts[k][1], pts[k][1] + (top - pts[k][1]) * w);
      pts[k][1] = ny; if (P) { P.setY(k * 2, ny); P.setY(k * 2 + 1, ny); }
      if (ny - W.h(pts[k][0], pts[k][2]) > 0.15 && k + 1 < pts.length) for (const e of [-4, 4]) { const x0 = pts[k][0], x1 = pts[k + 1][0]; skirts.push([x0, x1, pts[k][2] + e, ny]); }
    }
    if (P) { P.needsUpdate = true; mesh.geometry.computeVertexNormals(); mesh.geometry.computeBoundingSphere(); }
  }
  // side walls of the raised road, in the colour of the bridge kerbs
  const parts = [];
  for (const [x0, x1, z, y] of skirts) { const h = y - Math.min(W.h(x0, z), W.h(x1, z)) + 0.3; const g = new THREE.BoxGeometry(Math.abs(x1 - x0) + 0.2, h, 0.35); g.translate((x0 + x1) / 2, y - h / 2, z); parts.push(paint(g, 0x9d968a)); }
  if (!parts.length) return null;
  const m = new THREE.Mesh(mergeGeometries(parts.map((g) => { if (g.attributes.uv) g.deleteAttribute('uv'); return g; })), patchStandard(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 }), {}));
  m.receiveShadow = true; return m;
}
