// The country: Pakistan at 6.25 m to the kilometre (Imaad, 31 Dec: "map the map scale 5x larger"), about
// 10 by 9 km, with the places in their own provinces: the city in Punjab (where Lahore is, by the
// eastern border), the village with its farms, river and mountains, the UET and the university area in
// KPK (the village where Jhagra is), the military base and the desert in Balochistan, the port at
// Gwadar on its hammerhead headland ("one sea port at Balochistan gawadar just like in real life one"),
// and a second port at Karachi in Sindh (js/karachi.js).
//
// How it works: every place is still built and run where it was designed (the "design" layout, the
// old compact map in js/world.js); each group of places (a cluster) is set down in the country with a
// fixed offset T, so world = design + T inside that cluster's region. Its ground there is the designed
// ground, blending at the region's edge into the country's own ground: Pakistan's real outline (Natural
// Earth, public domain) with made-up relief that follows the real one (the northern ranges, the
// Balochistan ranges and plateaus, the Indus plain, the Thar and Cholistan deserts), the Indus and the
// Kabul river, and the Siachen glacier as ice.
import { makeNoise, smoothstep, clamp, lerp } from './noise.js';
import { eduSD } from './world.js';

export const PAK = { S: 6.25, OX: -2395, OZ: 1157, LON0: 70, LAT0: 30, KX: 96.405, KZ: 110.57, x0: -8050, x1: 2450, z0: -3850, z1: 5650 };
export const pakXZ = (lon, lat) => [PAK.OX + PAK.S * (lon - PAK.LON0) * PAK.KX, PAK.OZ - PAK.S * (lat - PAK.LAT0) * PAK.KZ];
export const pakLonLat = (x, z) => [PAK.LON0 + (x - PAK.OX) / (PAK.S * PAK.KX), PAK.LAT0 - (z - PAK.OZ) / (PAK.S * PAK.KZ)];

// The clusters: an offset T (world = design + T) and the region of the design layout that goes there,
// as rectangles [x0, x1, z0, z1] in design metres. The city stays where it was designed (T = 0).
export const CLUSTERS = [
  { id: 'punjab', name: 'Punjab', T: [0, 0], // the city, its sea front, the airport and the industrial new land
    rects: [[15, 420, -215, -60], [65, 420, -60, 190], [330, 640, -370, -60], [255, 380, -215, -110]] },
  { id: 'kpk', name: 'Khyber Pakhtunkhwa', T: [-1376, -1690], // the village, farms, river, mountains and forest; the UET and the university area
    rects: [[-330, 65, -60, 200], [-330, 15, -330, -60], [15, 330, -330, -215], [380, 620, -500, -370]], edu: true, minus: [[-330, -150, 45, 200]] },
  { id: 'bal', name: 'Balochistan', T: [-5203, 2128], // the military base and the desert round it
    rects: [[-272, -138, 68, 186]] },
  { id: 'gwadar', name: 'Gwadar', T: [-7246, 4270], // the port, its beach and its bays (the headland is the country's own ground)
    rects: [[-240, 85, 200, 330], [85, 140, 200, 236], [140, 345, 190, 330]] },
];
export const KARACHI = (() => { const [x, z] = pakXZ(66.985, 24.835); return { x, z }; })(); // the second port, js/karachi.js
const BLEND = 25; // metres inside a region over which its ground blends into the country's

const rectSD = (r, x, z) => Math.min(x - r[0], r[1] - x, z - r[2], r[3] - z);
// how far inside a cluster's region a design point is (+ inside, metres)
export function regionSD(c, x, z) {
  let d = -1e9; for (const r of c.rects) d = Math.max(d, rectSD(r, x, z));
  if (c.edu) { const e = eduSD(x, z); d = Math.max(d, e > -59 ? e + 15 : -1e9); }
  if (c.minus) for (const r of c.minus) d = Math.min(d, -rectSD(r, x, z));
  return d;
}
for (const c of CLUSTERS) { // bounds of each region, in design and in world metres
  const xs = c.rects.flatMap((r) => [r[0], r[1]]), zs = c.rects.flatMap((r) => [r[2], r[3]]);
  if (c.edu) { xs.push(223.3 - 15, 666 + 15); zs.push(-1033.1 - 15, -301.9 + 15); } // (world.js EDU's bounds, written out: world.js imports this file)
  c.d = [Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)];
  c.w = [c.d[0] + c.T[0], c.d[1] + c.T[0], c.d[2] + c.T[1], c.d[3] + c.T[1]];
}
export const clusterById = Object.fromEntries(CLUSTERS.map((c) => [c.id, c]));
// which cluster a design point belongs to (null if none: that part of the design layout is not in the country)
export function clusterOfDesign(x, z) {
  for (const c of CLUSTERS) if (x >= c.d[0] && x <= c.d[1] && z >= c.d[2] && z <= c.d[3] && regionSD(c, x, z) > 0) return c;
  return null;
}
// the cluster (if any) a world point lies in, with its design point and how fully it is the designed ground
export function designAt(x, z) {
  for (const c of CLUSTERS) {
    if (x < c.w[0] || x > c.w[1] || z < c.w[2] || z > c.w[3]) continue;
    const qx = x - c.T[0], qz = z - c.T[1], d = regionSD(c, qx, qz);
    if (d > 0) return { c, x: qx, z: qz, d, w: smoothstep(0, BLEND, d) };
  }
  return null;
}

// a few real lines, as (lon, lat): the Indus from the Karakoram to the sea, and the Kabul river from the
// village's own river (where it leaves the village's region) to the Indus at Attock
const INDUS = [[76.9, 35.1], [75.6, 35.35], [74.6, 35.75], [73.6, 35.5], [73.05, 34.95], [72.75, 34.3], [72.6, 34.05], [72.25, 33.88], [71.85, 33.3], [71.55, 32.95],
  [71.2, 32.2], [70.9, 31.7], [70.75, 30.9], [70.45, 30.05], [70.05, 29.25], [69.45, 28.45], [68.9, 27.75], [68.35, 26.95], [68.25, 26.2], [68.35, 25.4], [68.05, 24.9], [67.75, 24.45], [67.45, 24.1], [67.35, 23.85]];

export function createWorldMap(W, outline, seed) {
  const N = makeNoise(seed * 7 + 3);
  const WW = { W, PAK, CLUSTERS, pakXZ, pakLonLat, designAt, clusterOfDesign };
  // ---- the outline, rasterised (12.5 m cells) with the Siachen glacier joined on and Gwadar's hammerhead
  // headland added, then turned into a distance to the coast (+ inside) ----
  const cell = 12.5, x0 = PAK.x0, z0 = PAK.z0, nx = Math.ceil((PAK.x1 - x0) / cell) + 1, nz = Math.ceil((PAK.z1 - z0) / cell) + 1;
  const inside = new Uint8Array(nx * nz), ice = new Uint8Array(nx * nz);
  const fill = (poly, into, val = 1) => { // even-odd scanline fill of a polygon given in world metres
    for (let j = 0; j < nz; j++) {
      const z = z0 + j * cell, xs = [];
      for (let k = 0, m = poly.length - 1; k < poly.length; m = k++) { const [ax, az] = poly[m], [bx, bz] = poly[k]; if ((az > z) !== (bz > z)) xs.push(ax + (z - az) / (bz - az) * (bx - ax)); }
      xs.sort((a, b) => a - b);
      for (let k = 0; k + 1 < xs.length; k += 2) { const i0 = Math.max(0, Math.ceil((xs[k] - x0) / cell)), i1 = Math.min(nx - 1, Math.floor((xs[k + 1] - x0) / cell)); for (let i = i0; i <= i1; i++) into[j * nx + i] = val; }
    }
  };
  const has = !!(outline && outline.lonlat);
  if (has) {
    fill(outline.lonlat.map(([lo, la]) => pakXZ(lo, la)), inside);
    if (outline.siachen) { const s = outline.siachen.map(([lo, la]) => pakXZ(lo, la)); fill(s, inside); fill(s, ice); }
    // Gwadar's hammerhead: a narrow neck running south from the coast beside the port, then the broad
    // headland across its end, with the port on the east bay between them (in the port's design metres)
    const g = clusterById.gwadar.T, gp = (x, z) => [x + g[0], z + g[1]];
    fill([gp(84, 222), gp(142, 222), gp(150, 330), gp(142, 405), gp(150, 425), gp(76, 425), gp(82, 400), gp(74, 330)], inside);
    const ham = []; for (let k = 0; k < 40; k++) { const a = k / 40 * Math.PI * 2; ham.push(gp(105 + Math.cos(a) * 240 * (1 + 0.06 * Math.sin(a * 3)), 470 + Math.sin(a) * 58 * (1 + 0.15 * Math.cos(a * 2)))); }
    fill(ham, inside);
  }
  // two-pass chamfer distance (in cells) to the nearest cell of the other kind
  const chamfer = (src, val) => { const D = new Float32Array(nx * nz); for (let k = 0; k < D.length; k++) D[k] = src[k] === val ? 0 : 1e6;
    const a = 1, b = Math.SQRT2;
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const k = j * nx + i; let v = D[k]; if (!v) continue;
      if (i > 0) v = Math.min(v, D[k - 1] + a); if (j > 0) { v = Math.min(v, D[k - nx] + a); if (i > 0) v = Math.min(v, D[k - nx - 1] + b); if (i < nx - 1) v = Math.min(v, D[k - nx + 1] + b); } D[k] = v; }
    for (let j = nz - 1; j >= 0; j--) for (let i = nx - 1; i >= 0; i--) { const k = j * nx + i; let v = D[k]; if (!v) continue;
      if (i < nx - 1) v = Math.min(v, D[k + 1] + a); if (j < nz - 1) { v = Math.min(v, D[k + nx] + a); if (i < nx - 1) v = Math.min(v, D[k + nx + 1] + b); if (i > 0) v = Math.min(v, D[k + nx - 1] + b); } D[k] = v; }
    return D; };
  const SD = new Float32Array(nx * nz), ICE = new Float32Array(nx * nz);
  if (has) { const dOut = chamfer(inside, 0), dIn = chamfer(inside, 1); for (let k = 0; k < SD.length; k++) SD[k] = inside[k] ? (dOut[k] - 0.5) * cell : -(dIn[k] - 0.5) * cell;
    const iOut = chamfer(ice, 0); for (let k = 0; k < ICE.length; k++) ICE[k] = ice[k] ? iOut[k] * cell : 0; }
  else SD.fill(-1000);
  const look = (A, x, z, out) => { const fx = (x - x0) / cell, fz = (z - z0) / cell; if (fx < 0 || fz < 0 || fx >= nx - 1 || fz >= nz - 1) return out;
    const i = Math.floor(fx), j = Math.floor(fz), u = fx - i, v = fz - j, k = j * nx + i; return (A[k] * (1 - u) + A[k + 1] * u) * (1 - v) + (A[k + nx] * (1 - u) + A[k + nx + 1] * u) * v; };
  const gH = clusterById.gwadar.T; // (the noise that roughens the coast is left off Gwadar's neck and headland, so the neck never breaks)
  WW.coastSD = (x, z) => look(SD, x, z, -1000) + (9 * N.noise(x * 0.012 + 3, z * 0.012 - 8) + 3 * N.noise(x * 0.05, z * 0.05 + 2)) * smoothstep(120, 420, Math.hypot((x - gH[0] - 110) * 0.55, z - gH[1] - 400)); // + inside Pakistan
  WW.iceAt = (x, z) => smoothstep(0, 30, look(ICE, x, z, 0));

  // ---- rivers: distance to the Indus and the Kabul river ----
  const kpkT = clusterById.kpk.T, kabulStart = [-5 + kpkT[0], 200 + kpkT[1]];
  const lines = [INDUS.map(([lo, la]) => pakXZ(lo, la)), [kabulStart, [kabulStart[0] + 20, kabulStart[1] + 60], ...[[72.0, 33.95], [72.25, 33.88]].map(([lo, la]) => pakXZ(lo, la))]];
  const segs = []; for (const L of lines) for (let i = 0; i + 1 < L.length; i++) segs.push([...L[i], ...L[i + 1], L === lines[1] ? 1 : 0]);
  WW.riverD = (x, z) => { let best = 1e9, kind = 0; for (const [ax, az, bx, bz, k] of segs) { if (x < Math.min(ax, bx) - 80 || x > Math.max(ax, bx) + 80 || z < Math.min(az, bz) - 80 || z > Math.max(az, bz) + 80) continue;
    const dx = bx - ax, dz = bz - az, t = clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz), 0, 1), d = Math.hypot(ax + dx * t - x, az + dz * t - z); if (d < best) { best = d; kind = k; } }
    return { d: best + 4 * N.noise(x * 0.02, z * 0.02 + 5), w: kind ? 9 : 16 }; };
  WW.indus = lines[0]; WW.kabul = lines[1];

  // ---- the country's relief: where the real ranges, plateaus and deserts are ----
  const MTN = [[74.6, 35.9, 1.7, 1.0], [76.3, 35.6, 0.9, 1.0], [72.6, 35.5, 0.9, 0.85], [71.6, 35.9, 1.0, 0.9], [73.5, 34.6, 0.6, 0.55], [70.2, 33.0, 0.8, 0.45],
    [69.7, 31.2, 1.0, 0.5], [67.4, 28.0, 1.0, 0.45], [66.8, 30.0, 1.1, 0.55], [64.5, 26.6, 1.8, 0.35], [63.4, 28.9, 1.3, 0.3], [73.2, 33.9, 0.35, 0.25]];
  const DES = [[70.2, 26.1, 1.2], [72.0, 28.9, 0.8], [65.3, 28.3, 0.7]]; // the Thar, Cholistan and Kharan deserts
  const gauss = (lon, lat, b) => { const d = Math.hypot(lon - b[0], (lat - b[1]) * 1.1) / b[2]; return Math.exp(-d * d * 1.6); };
  WW.zones = (x, z) => {
    const [lon, lat] = pakLonLat(x + 900 * N.noise(x * 0.0004, z * 0.0004 + 9), z + 900 * N.noise(z * 0.0004 + 4, x * 0.0004));
    let mtn = 0; for (const b of MTN) mtn = Math.max(mtn, b[3] * gauss(lon, lat, b));
    let des = 0; for (const b of DES) des = Math.max(des, gauss(lon, lat, b));
    const west = smoothstep(69.6, 68.4, lon) * smoothstep(24.9, 25.8, lat); // Balochistan's dry country
    return { lon, lat, mtn, des: des * (1 - smoothstep(0.25, 0.5, mtn)), west, north: smoothstep(34.3, 35.8, lat) };
  };
  // how far a world point is outside the nearest cluster's region (the country's ground stays low near the places)
  const nearCluster = (x, z) => { let best = 1e9; for (const c of CLUSTERS) { const dx = Math.max(c.w[0] - x, 0, x - c.w[1]), dz = Math.max(c.w[2] - z, 0, z - c.w[3]); if (dx + dz > 400) continue;
    best = Math.min(best, Math.max(0, -regionSD(c, x - c.T[0], z - c.T[1]))); } return best; };
  // the country's own ground at a world point (no clusters)
  WW.hCountry = (x, z) => {
    const L = WW.coastSD(x, z);
    if (L < -80) return Math.max(-30, -14 + L * 0.02);
    const Z = WW.zones(x, z), r = N.ridged(x * 0.0021 + 13, z * 0.0021 - 7, 5), f = N.fbm(x * 0.0011, z * 0.0011, 4);
    let h = 6 + 5 * f;
    const lowNear = smoothstep(30, 260, nearCluster(x, z));
    h += Z.mtn * lowNear * (12 + (60 + 220 * Z.north) * Math.pow(r, 1.3) * (0.6 + 0.4 * f)); // ranges, highest in the far north (snow above the snow line)
    h += Z.west * lowNear * (8 + 26 * Math.pow(N.ridged(x * 0.004 - 5, z * 0.004 + 11, 4), 2)); // Balochistan's bare folded hills
    if (Z.des > 0.02) h = lerp(h, 5 + 8 * Math.pow(Math.abs(Math.sin(x * 0.03 + z * 0.012 + 2 * N.noise(x * 0.008, z * 0.008))), 1.6) + 3 * f, Z.des * lowNear); // dunes
    // the rivers, at sea level (the water's surface), in channels with low banks
    const R = WW.riverD(x, z);
    if (R.d < R.w + 30) { const bed = -1.8 + 1.2 * clamp(R.d / R.w, 0, 1); h = lerp(h, R.d < R.w ? bed : Math.min(h, 1.2 + (R.d - R.w) * 0.25), smoothstep(R.w + 30, R.w * 0.85, R.d)); }
    // the Siachen glacier: a tongue of ice coming down from the mountains to the sea
    const ice = WW.iceAt(x, z); if (ice > 0) h = lerp(h, 2.5 + Math.min(60, Math.max(0, L) * 0.6) + 4 * f, ice);
    // coast: beaches, narrower where mountains come down to the sea; the sea floor deepens offshore
    const bw = 1 - 0.7 * Z.mtn;
    h = lerp(h, Math.min(h, 0.4 + Math.max(0, L) * 0.06 + 0.4 * N.noise(x * 0.03, z * 0.03)), smoothstep(55 * bw + 10, 12 * bw, L));
    if (L < 4) h = lerp(Math.max(-30, -2.5 + L * 0.09), h, smoothstep(-10, 4, L));
    // Gwadar's headland rises into a flat-topped hill, as the real one does
    const g = clusterById.gwadar.T, hx = x - g[0] - 105, hz = z - g[1] - 470; if (Math.abs(hx) < 260 && Math.abs(hz) < 80 && L > 10) h = Math.max(h, 2 + 26 * smoothstep(0.95, 0.55, Math.hypot(hx / 200, hz / 42)));
    if (hx > -30 && hx < 46 && hz > -248 && hz < -50 && L > 3) h = Math.max(h, 1.2 + Math.min(1.4, (L - 3) * 0.12)); // the neck, a low sandy strip
    return h;
  };
  let hGridF = (x, z) => WW.hCountry(x, z);
  // the country's kind of ground at a world point, for the terrain colours (city, farm, barren, forest)
  WW.biomeCountry = (x, z) => { const Z = WW.zones(x, z), y = WW.hCountry(x, z);
    const plain = (1 - smoothstep(0.15, 0.4, Z.mtn)) * (1 - Z.des) * (1 - Z.west) * smoothstep(-0.2, 0.6, N.fbm(x * 0.003 + 2, z * 0.003, 2) + 0.3);
    const makran = smoothstep(-6300, -5600, x); // the Makran coast (Gwadar's) is bare: no fields
    const e = 12, sl = Math.hypot(hGridF(x + e, z) - hGridF(x - e, z), hGridF(x, z + e) - hGridF(x, z - e)) / (2 * e), flat = 1 - smoothstep(0.12, 0.3, sl); // and fields only on gentle ground
    return { farm: plain * smoothstep(80, 10, y) * 0.9 * makran * flat, barren: Math.max(Z.des, Z.west * 0.9, 1 - makran, smoothstep(0.2, 0.6, Z.mtn) * 0.35 * (1 - Z.north)), forest: Z.north * smoothstep(0.2, 0.5, Z.mtn) * smoothstep(140, 40, y) * 0.8, ice: WW.iceAt(x, z) }; };

  // ---- the country's ground on a 12 m grid (looked up later), then heights at any world point ----
  // round each cluster the designed ground does not stop at a wall: its edge heights carry on outward and
  // come down (or up) to the country's over a distance that grows with the step between them, so the
  // village's mountains run on into the country as slopes, not cliffs
  const SK = 420;
  const edgeOf = (x, z) => { let best = null;
    for (const c of CLUSTERS) {
      if (x < c.w[0] - SK || x > c.w[1] + SK || z < c.w[2] - SK || z > c.w[3] + SK) continue;
      const qx = x - c.T[0], qz = z - c.T[1];
      const cand = (cx, cz) => { const d = Math.hypot(qx - cx, qz - cz); if (!best || d < best.d) best = { c, d, x: cx, z: cz }; };
      for (const r of c.rects) { const cx = clamp(qx, r[0], r[1]), cz = clamp(qz, r[2], r[3]);
        const inMinus = c.minus && c.minus.find((m) => cx > m[0] && cx < m[1] && cz > m[2] && cz < m[3]);
        if (!inMinus) cand(cx, cz);
        else { const m = inMinus; const opts = [[m[0], cz], [m[1], cz], [cx, m[2]], [cx, m[3]]].filter(([ox, oz]) => ox >= r[0] && ox <= r[1] && oz >= r[2] && oz <= r[3]); for (const [ox, oz] of opts) cand(ox, oz); } }
    }
    return best; };
  WW.edgeOf = edgeOf;
  const skirt = (x, z, hc) => { const e = edgeOf(x, z); if (!e || e.d <= 0) return hc;
    let he = W.h(e.x, e.z); if (!(he > -1e4)) he = W.height(e.x, e.z);
    const D = he < 0 && hc > 0 ? 10 : clamp(Math.abs(he - hc) * 2.2 + 30, 40, SK); if (e.d >= D) return hc; // (designed sea does not flood the country's land: Gwadar's neck)
    const t = smoothstep(0, D, e.d), wob = (he > hc + 20 ? 1 : 0) * (he - hc) * 0.18 * N.noise(x * 0.02, z * 0.02) * Math.sin(Math.PI * t);
    return lerp(he, hc, t) + wob; };
  const gs = 12, gx0 = PAK.x0, gz0 = PAK.z0, gnx = Math.ceil((PAK.x1 - gx0) / gs) + 1, gnz = Math.ceil((PAK.z1 - gz0) / gs) + 1, GH = new Float32Array(gnx * gnz);
  for (let j = 0; j < gnz; j++) for (let i = 0; i < gnx; i++) { const x = gx0 + i * gs, z = gz0 + j * gs; GH[j * gnx + i] = look(SD, x, z, -1000) < -120 ? -30 : skirt(x, z, WW.hCountry(x, z)); }
  WW.grid = { H: GH, nx: gnx, nz: gnz, x0: gx0, z0: gz0, step: gs };
  const hGrid = (x, z) => { const fx = (x - gx0) / gs, fz = (z - gz0) / gs; if (fx < 0 || fz < 0 || fx >= gnx - 1 || fz >= gnz - 1) return -30;
    const i = Math.floor(fx), j = Math.floor(fz), u = fx - i, v = fz - j, k = j * gnx + i; return (GH[k] * (1 - u) + GH[k + 1] * u) * (1 - v) + (GH[k + gnx] * (1 - u) + GH[k + gnx + 1] * u) * v; };
  WW.hGrid = hGrid; hGridF = hGrid;
  // the ground at a world point: the designed ground inside a cluster's region, the country's elsewhere
  // (at Gwadar the headland's neck runs out of the designed ground between the beach and the port: the higher of the two)
  const neck = (m) => m.c.id === 'gwadar' && m.x > 80 && m.x < 145 && m.z > 196;
  WW.h = (x, z) => { const m = designAt(x, z); if (!m) return hGrid(x, z); let hd = W.h(m.x, m.z); if (!(hd > -1e4)) hd = W.height(m.x, m.z); return neck(m) ? Math.max(hd, hGrid(x, z)) : m.c.id === 'bal' ? Math.max(hd, 0.8) : hd; }; // (no low wet patch round the base in the desert)
  WW.height = (x, z) => { const m = designAt(x, z); if (!m) return hGrid(x, z); const hd = W.height(m.x, m.z); return neck(m) ? Math.max(hd, hGrid(x, z)) : hd; };
  WW.land = (x, z) => { const m = designAt(x, z), L = WW.coastSD(x, z); if (!m) return L; const ld = W.land(m.x, m.z); return m.w >= 1 ? ld : lerp(L, ld, m.w); };
  WW.slopeAt = (x, z) => { const e = 2; return Math.hypot(WW.h(x + e, z) - WW.h(x - e, z), WW.h(x, z + e) - WW.h(x, z - e)) / (2 * e); };
  // a river's info at a world point, for bridges (the village's river inside its cluster, else the Indus and Kabul)
  WW.riverInfo = (x, z) => { const m = designAt(x, z); if (m && m.w > 0.5) return W.riverInfo(m.x, m.z); const R = WW.riverD(x, z); return { d: R.d, width: 2 * R.w, level: 0, t: 1 }; };
  WW.toWorld = (c, x, z) => [x + c.T[0], z + c.T[1]];
  // the design point that stands for a world point, for the camera: the cluster it is in, or the
  // nearest one (so the places' own distance checks see the camera where it is relative to them)
  WW.camDesign = (x, z) => { let best = null, bd = 1e18; for (const c of CLUSTERS) { const dx = Math.max(c.w[0] - x, 0, x - c.w[1]), dz = Math.max(c.w[2] - z, 0, z - c.w[3]), d = dx * dx + dz * dz; if (d < bd) { bd = d; best = c; } } return { c: best, x: x - best.T[0], z: z - best.T[1] }; };
  return WW;
}
