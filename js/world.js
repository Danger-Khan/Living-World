import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { CLUSTERS, PAK as PAK6, regionSD, designAt } from './worldmap.js';
import { makeNoise, smoothstep, clamp, lerp } from './noise.js';
import { G } from './globals.js';
import { NOISE } from './glsl.js';

// World layout (metres). North is -z, east is +x.
// Mountains in the north and west, forest in the west, badlands in the south-west,
// farmland and a village in the middle, the city and port in the south-east, sea south and east.
export const SIZE = 800, HALF = 400;
export const WATER_HALF = 1520; // the water's depth map reaches over all of Pakistan's coasts
export const CITY = { x0: 110, x1: 330, z0: -50, z1: 222, cell: 40, road: 9, nx: 5, nz: 7 };
// The city's east seafront, from the sea inward: sea wall, green belt, walkway, then the coastal road
// (the city's last north-south road) and the city. Widths in metres.
export const SEAFRONT = { wallOut: 328.5, wallIn: 327.0, belt: 318.5, walk: 314.5, z0: -57, z1: 186 };
// The new land north-east of the city (Imaad, 25 Dec: "expand the island"): flat ground where there
// was only sea, for the industrial area, the school campus and their roads, with room left over.
// Its coast wanders like the old one; the mountains in the north stay as they were.
export const NEWLAND = { x0: 335, x1: 598, z0: -348, z1: -96, zN: -492, xN: 400 }; // zN: the north part reaches further out, east of xN (for the university)
// the university area: the real campus outline from OpenStreetMap at a quarter of its real size (the
// village's scale), placed so that the spot of the engineering university inside it falls on Imaad's UET
// model; new ground raised out of the sea north of the new land, level with his UET (G). Its buildings,
// roads and lawns come from the same map (city.js). Map data (c) OpenStreetMap contributors, ODbL.
export const EDU = { pts: [[235.5,-513.2],[242.0,-475.8],[242.8,-445.5],[246.1,-434.1],[243.5,-428.5],[245.8,-422.3],[247.9,-400.0],[239.3,-376.2],[240.6,-370.0],[237.6,-353.0],[231.9,-343.6],[223.3,-319.8],[349.7,-319.5],[489.3,-308.4],[489.7,-309.6],[492.0,-309.4],[493.0,-306.9],[520.8,-305.2],[522.8,-305.3],[523.6,-311.3],[527.3,-310.9],[527.1,-306.7],[610.3,-303.2],[612.9,-304.4],[612.9,-303.0],[640.7,-301.9],[645.4,-403.8],[642.7,-406.9],[630.4,-407.5],[636.0,-541.2],[652.0,-540.3],[653.2,-575.2],[663.6,-817.9],[662.5,-830.4],[654.1,-838.4],[663.3,-845.7],[666.0,-888.5],[657.1,-895.9],[600.9,-898.3],[604.1,-933.7],[606.0,-998.6],[343.7,-1018.7],[343.6,-1022.0],[326.5,-1033.1],[323.2,-1007.4],[323.1,-926.8],[323.4,-917.5],[327.6,-907.5],[318.7,-869.6],[300.5,-845.4],[338.1,-843.5],[337.3,-752.1],[332.8,-739.0],[338.7,-737.6],[336.0,-728.9],[338.6,-728.6],[337.7,-716.0],[331.2,-699.0],[313.5,-705.9],[301.5,-683.1],[264.8,-683.1],[264.5,-549.5],[266.0,-532.2],[282.1,-532.8],[280.5,-525.5],[282.2,-515.7]], x0: 223.3, x1: 666, z0: -1033.1, z1: -301.9, G: 6.2045, MARGIN: 26,
  scale: 0.25, anchor: [490, -428], uet: [116.343, 905.557] }; // anchor: Imaad's UET; uet: its spot in the map data
// how far inside the campus outline a point is (negative outside); cheap far away
export function eduSD(x, z) {
  if (x < EDU.x0 - 60 || x > EDU.x1 + 60 || z < EDU.z0 - 60 || z > EDU.z1 + 60) return -60;
  const P = EDU.pts; let best = 1e9, inside = false;
  for (let i = 0, j = P.length - 1; i < P.length; j = i++) {
    const a = P[i], b = P[j];
    if ((a[1] > z) !== (b[1] > z) && x < (b[0] - a[0]) * (z - a[1]) / (b[1] - a[1]) + a[0]) inside = !inside;
    const dx = b[0] - a[0], dz = b[1] - a[1], t = clamp(((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1), 0, 1);
    best = Math.min(best, Math.hypot(a[0] + dx * t - x, a[1] + dz * t - z));
  }
  return Math.max(-60, inside ? best : -best);
}
// The land is shaped like Pakistan (Imaad, 31 Dec: "change its map from block shape to that of pakistan"):
// the country's real outline (data/real/pakistan_outline.json, Natural Earth, public domain) at 1.25 m to
// the kilometre, north up, placed so the land that was here before fits it best. The old square becomes
// the south and the eastern belt (its coast lies where Karachi's does), the university area's top comes
// out close to where Peshawar is, and Balochistan, the north-west and the far north (Gilgit-Baltistan) are
// added round it. Two stretches of the old sea stay sea: in front of the city's sea wall and the port.
// What lies beyond the borders is open sea, as before.
export const PAK = { S: 1.25, OX: 335, OZ: -450, LON0: 70, LAT0: 30, KX: 96.405, KZ: 110.57, x0: -830, x1: 1310, z0: -1490, z1: 470, cell: 10 };
export const pakXZ = (lon, lat) => [PAK.OX + PAK.S * (lon - PAK.LON0) * PAK.KX, PAK.OZ - PAK.S * (lat - PAK.LAT0) * PAK.KZ];
export const pakLonLat = (x, z) => [PAK.LON0 + (x - PAK.OX) / (PAK.S * PAK.KX), PAK.LAT0 - (z - PAK.OZ) / (PAK.S * PAK.KZ)];
// signed distance to the outline (metres, + inside) on a 10 m raster; the Siachen glacier (a separate area in
// Natural Earth, added at Imaad's ask) is joined on, and where the two outlines share a border that border is
// not a coast. Also gives how far inside the Siachen area a point is (for its ice).
function pakField(outline) {
  if (!outline || !outline.lonlat) return null;
  const rings = [outline.lonlat, ...(outline.siachen ? [outline.siachen] : [])].map((r) => r.map(([lo, la]) => pakXZ(lo, la)));
  const near = (P, x, z, tol) => { for (let k = 0, m = P.length - 1; k < P.length; m = k++) { const ax = P[m][0], az = P[m][1], dx = P[k][0] - ax, dz = P[k][1] - az, l2 = dx * dx + dz * dz || 1; let u = ((x - ax) * dx + (z - az) * dz) / l2; u = u < 0 ? 0 : u > 1 ? 1 : u; if (Math.hypot(ax + dx * u - x, az + dz * u - z) < tol) return true; } return false; };
  // the coast: every edge of either outline except those on the border the two share
  const edges = [], shared = [];
  rings.forEach((P, r) => { for (let k = 0, m = P.length - 1; k < P.length; m = k++) { const e = [P[m][0], P[m][1], P[k][0], P[k][1]], mx = (e[0] + e[2]) / 2, mz = (e[1] + e[3]) / 2;
    (rings.some((Q, q) => q !== r && near(Q, mx, mz, 3)) ? shared : edges).push(e); } });
  const inRing = (P, x, z) => { let inside = false; for (let k = 0, m = P.length - 1; k < P.length; m = k++) { const az = P[m][1], bz = P[k][1]; if ((az > z) !== (bz > z) && x < P[m][0] + (z - az) / (bz - az) * (P[k][0] - P[m][0])) inside = !inside; } return inside; };
  const dist = (E, x, z) => { let d2 = 1e12; for (const [ax, az, bx, bz] of E) { const dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz || 1; let u = ((x - ax) * dx + (z - az) * dz) / l2; u = u < 0 ? 0 : u > 1 ? 1 : u; const ex = ax + dx * u - x, ez = az + dz * u - z, e = ex * ex + ez * ez; if (e < d2) d2 = e; } return Math.sqrt(d2); };
  const { x0, z0, cell } = PAK, nx = Math.round((PAK.x1 - x0) / cell) + 1, nz = Math.round((PAK.z1 - z0) / cell) + 1;
  const F = new Float32Array(nx * nz), FS = rings[1] ? new Float32Array(nx * nz).fill(-300) : null;
  for (let j = 0; j < nz; j++) {
    const z = z0 + j * cell;
    for (let i = 0; i < nx; i++) {
      const x = x0 + i * cell, d = Math.min(300, dist(edges, x, z));
      const inside = rings.some((P) => inRing(P, x, z)) || (shared.length && dist(shared, x, z) < cell); // (a point right on the shared border counts as inside)
      F[j * nx + i] = inside ? d : -d;
      if (FS && x > PAK.x1 - 300 && z < -1100) { const ds = Math.min(300, dist(rings[1].map((p, k, A) => [...A[(k + A.length - 1) % A.length], ...p]), x, z)); FS[j * nx + i] = inRing(rings[1], x, z) ? ds : -ds; }
    }
  }
  const look = (A) => (x, z) => {
    const fx = (x - x0) / cell, fz = (z - z0) / cell;
    if (fx < 0 || fz < 0 || fx >= nx - 1 || fz >= nz - 1) return -300;
    const i = Math.floor(fx), j = Math.floor(fz), u = fx - i, v = fz - j, k = j * nx + i;
    return (A[k] * (1 - u) + A[k + 1] * u) * (1 - v) + (A[k + nx] * (1 - u) + A[k + nx + 1] * u) * v;
  };
  const f = look(F); f.siachen = FS ? look(FS) : () => -300; return f;
}

export const VILLAGE = { x: -55, z: 62, r: 112 }; // the whole mapped village, at about a quarter of its real size

function boxMask(x, z, x0, x1, z0, z1, f) {
  return smoothstep(-f, f, Math.min(x - x0, x1 - x, z - z0, z1 - z));
}

// Real elevation (Copernicus GLO-30): bilinear sample of a 256 x 256 grid, 0..1 between its lowest and highest point
function demSampler(d) {
  if (!d || !d.data) return null;
  // soften the 30 m grid a little (three 3 x 3 blur passes) so ridges read as massifs, not knife edges
  const n0 = d.size; let src = Float32Array.from(d.data);
  for (let pass = 0; pass < 3; pass++) {
    const dst = new Float32Array(src.length);
    for (let j = 0; j < n0; j++) for (let i = 0; i < n0; i++) {
      let s = 0, c = 0; for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) { const ii = i + di, jj = j + dj; if (ii >= 0 && jj >= 0 && ii < n0 && jj < n0) { s += src[jj * n0 + ii]; c++; } }
      dst[j * n0 + i] = s / c;
    }
    src = dst;
  }
  d = { ...d, data: src };
  const n = d.size, a = d.data, span = Math.max(1, d.max_m - d.min_m) * 10, lo = d.min_m * 10;
  return (u, v) => {
    const x = Math.min(n - 1.001, Math.max(0, u * (n - 1))), y = Math.min(n - 1.001, Math.max(0, v * (n - 1)));
    const i = Math.floor(x), j = Math.floor(y), fx = x - i, fy = y - j, k = j * n + i;
    const h = (a[k] * (1 - fx) + a[k + 1] * fx) * (1 - fy) + (a[k + n] * (1 - fx) + a[k + n + 1] * fx) * fy;
    return (h - lo) / span;
  };
}
export function createWorld(seed, real = {}) {
  const N = makeNoise(seed);
  const W = { seed, N, real: {} };
  // Kalam (Swat) shapes the northern range, Kumrat valley (Upper Dir) the western one: the real
  // ridges and valleys of an 8 km square are fitted onto the map (1 m here = about 10 m there),
  // with heights scaled by the same amount. Cholistan's dunes shape the desert.
  const kalam = demSampler(real.kalam), kumrat = demSampler(real.kumrat), cholistan = demSampler(real.cholistan);
  W.real = { kalam: !!kalam, kumrat: !!kumrat, cholistan: !!cholistan };

  // River: polyline from the mountains to the sea, with water level along it.
  // Matched to the map of the real village (Imaad, 25 Dec: "Match everything"): the river comes down
  // from the mountains inside the railway loop, west of the village, and from (-136, 154) follows the
  // mapped river through the village's south-west, at the village's scale, then out to the sea.
  // On the map it runs a little further west at first, where Imaad's desert base stands; it keeps
  // clear of the base and joins the mapped course at (-136, 154).
  const RP = [[-30, -410], [-55, -300], [-88, -228], [-104, -160], [-130, -98], [-150, -22], [-158, 44], [-148, 92], [-140, 124], [-136, 154],
    [-107, 177], [-80, 181], [-52, 171], [-25, 182], [6, 206], [16, 250], [22, 320]]; // the map's small wiggles near (-70, 175) are smoothed: at this scale they are tighter than the river is wide
  const LV = [[0, 64], [0.18, 34], [0.32, 13], [0.44, 4.2], [0.55, 3.0], [0.7, 2.3], [0.85, 0.9], [0.93, 0.05], [1, 0]];
  const pts = []; let along = 0; // the wander is by distance along the river, so short stretches don't zigzag (that folded the water's surface into stripes)
  for (let i = 0; i < RP.length - 1; i++) {
    const segL = Math.hypot(RP[i + 1][0] - RP[i][0], RP[i + 1][1] - RP[i][1]);
    for (let k = 0; k < 20; k++) {
      const t = k / 20, a = RP[Math.max(0, i - 1)], b = RP[i], c = RP[i + 1], d = RP[Math.min(RP.length - 1, i + 2)];
      // Catmull-Rom
      const t2 = t * t, t3 = t2 * t;
      const f = (p0, p1, p2, p3) => 0.5 * (2 * p1 + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 + (-p0 + 3 * p1 - 3 * p2 + p3) * t3);
      pts.push([f(a[0], b[0], c[0], d[0]) + N.noise((along + t * segL) / 35, 5) * 6, f(a[1], b[1], c[1], d[1])]);
    }
    along += segL;
  }
  pts.push(RP[RP.length - 1]);
  let acc = 0; const cum = [0];
  for (let i = 1; i < pts.length; i++) { acc += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); cum.push(acc); }
  const total = acc;
  function levelAt(t) {
    for (let i = 0; i < LV.length - 1; i++) if (t <= LV[i + 1][0]) {
      const u = (t - LV[i][0]) / (LV[i + 1][0] - LV[i][0]); const s = u * u * (3 - 2 * u);
      return lerp(LV[i][1], LV[i + 1][1], s);
    }
    return 0;
  }
  const widthAt = (t) => 5 + 13 * smoothstep(0.1, 0.8, t) + 3 * N.noise(t * 9, 1.7);
  W.river = { pts, cum, total, levelAt, widthAt };
  function riverInfo(x, z) {
    let best = 1e9, bt = 0, bi = 0;
    for (let i = 0; i < pts.length - 1; i++) {
      const ax = pts[i][0], az = pts[i][1], bx = pts[i + 1][0], bz = pts[i + 1][1];
      const dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz;
      let u = ((x - ax) * dx + (z - az) * dz) / l2; u = clamp(u, 0, 1);
      const px = ax + dx * u - x, pz = az + dz * u - z, d = px * px + pz * pz;
      if (d < best) { best = d; bi = i; bt = u; }
    }
    const t = (cum[bi] + bt * (cum[bi + 1] - cum[bi])) / total;
    return { d: Math.sqrt(best), t, level: levelAt(t), width: widthAt(t) };
  }
  W.riverInfo = riverInfo;

  const coastZ = (x) => 232 + 22 * N.noise(x * 0.008, 3.1) + 8 * N.noise(x * 0.03, 7.7);
  // beside the city the coast is an engineered straight sea wall; elsewhere it wanders
  const eastX = (z) => { const w = smoothstep(-120, -75, z) * smoothstep(260, 215, z); return lerp(348 + 18 * N.noise(z * 0.01, 11.3), SEAFRONT.wallOut + 0.5, w); };
  const oldLand = (x, z) => Math.min(coastZ(x) - z, eastX(z) - x);
  // the new land: how far inside its coast a point is (negative out at sea)
  const lobeCoast = (x, z) => Math.min(
    NEWLAND.x1 + 16 * N.noise(z * 0.011, 21.7) + 5 * N.noise(z * 0.045, 3.3) - x,
    z - (lerp(NEWLAND.z0, NEWLAND.zN, smoothstep(NEWLAND.xN, NEWLAND.xN + 30, x)) + 12 * N.noise(x * 0.011, 5.9) + 4 * N.noise(x * 0.05, 8.1)),
    NEWLAND.z1 + 9 * N.noise(x * 0.012, 13.1) + 3 * N.noise(x * 0.05, 2.2) - z);
  const lobeOld = (x, z) => Math.min(lobeCoast(x, z), x - NEWLAND.x0 + 40); // it joins the old land from x0 - 40 west
  // the university area's coast, MARGIN outside its outline
  const eduCoast = (x, z) => { const d = eduSD(x, z); return d <= -60 ? -60 : d + EDU.MARGIN + 5 * N.noise(x * 0.02, z * 0.02 + 7); };
  const lobe = (x, z) => Math.max(lobeOld(x, z), eduCoast(x, z));
  W.eduSD = eduSD; W.inEdu = (x, z) => eduSD(x, z) > 0;
  // how far a point is out past the old coast (0 on the old land, 1 a little way out): the new land is
  // flat there, and the old land, its mountains and its beaches stay exactly as they were
  const pastOld = (x, z) => x > NEWLAND.x0 - 40 ? smoothstep(-10, 10, -oldLand(x, z)) : 0;
  W.lobe = lobe; W.oldLand = oldLand;
  // the old square's edge, where its land used to fall away into the sea (+ inside)
  const edgeAt = (x, z) => Math.max(Math.abs(x), Math.abs(z)) + 28 * N.noise(x * 0.006 + 9, z * 0.006 - 4) + 10 * N.noise(x * 0.02, z * 0.02);
  // Pakistan's land: its outline, with a little wander, except over the two stretches of old sea that stay
  // sea (in front of the city's sea wall and the port), where it reaches no further than the old land did
  const pakSD = pakField(real.pakistan); W.hasPak = !!pakSD;
  const keepSea = (x, z) => Math.max(smoothstep(175, 205, z) * smoothstep(-260, -200, x) * smoothstep(470, 420, x),
    smoothstep(318, 342, x) * smoothstep(-150, -115, z) * smoothstep(330, 300, z));
  const pakLand = !pakSD ? () => -300 : (x, z) => {
    const p = pakSD(x, z); if (p < -120) return p;
    const L = p + 7 * N.noise(x * 0.015 + 3, z * 0.015 - 8) + 3 * N.noise(x * 0.05, z * 0.05 + 2), k = keepSea(x, z);
    return k > 0 ? lerp(L, Math.min(L, Math.max(oldLand(x, z), lobe(x, z))), k) : L;
  };
  W.pakLand = pakLand;
  W.land = !pakSD ? (x, z) => Math.max(oldLand(x, z), lobe(x, z))
    : (x, z) => Math.max(Math.min(oldLand(x, z), 392 - edgeAt(x, z)), lobe(x, z), pakLand(x, z));
  // how far outside the old square a point is (0 inside it, 1 well out): the added land's own ground
  W.outer = (x, z) => pakSD ? smoothstep(375, 430, Math.max(Math.abs(x), Math.abs(z))) : 0;

  W.masks = (x, z) => {
    const wx = x + 14 * N.noise(x * 0.01, z * 0.01), wz = z + 14 * N.noise(z * 0.01 + 4, x * 0.01);
    const city = boxMask(x, z, CITY.x0, CITY.x1, CITY.z0, CITY.z1 + 40, 6);
    const vd = Math.hypot(x - VILLAGE.x, z - VILLAGE.z);
    const village = (1 - city) * smoothstep(VILLAGE.r + 12, VILLAGE.r - 12, vd + 10 * N.noise(x * 0.03, z * 0.03));
    const farm0 = Math.max(boxMask(wx, wz, -210, 95, 40, 225, 12), smoothstep(VILLAGE.r + 70, VILLAGE.r + 20, vd));
    const farm = farm0 * (1 - city) * (1 - village);
    // the desert edge wanders: an ellipse pushed about by large-scale noise, not a box
    const dw = Math.hypot((x + 300) / 125, (z - 190) / 140) + 0.35 * N.noise(x * 0.008 + 5, z * 0.008 - 3) + 0.15 * N.noise(x * 0.03, z * 0.03);
    const barren = smoothstep(1.05, 0.8, dw) * (1 - city);
    const forest = Math.max(boxMask(wx, wz, -420, -120, -260, 60, 24), 0.0) * (1 - barren) * (1 - city) * (1 - farm);
    const newland = x > NEWLAND.x0 - 40 ? pastOld(x, z) * smoothstep(-12, 4, lobeCoast(x, z)) : 0; // the new land's flat ground
    // the university area's raised ground (not over the new land, which keeps its own)
    const eduRaw = smoothstep(8, 18, eduCoast(x, z)), edu = eduRaw * (1 - newland);
    const outside = smoothstep(380, 400, Math.max(Math.abs(x), Math.abs(z)));
    let mtn = Math.max(smoothstep(-110, -300, z), smoothstep(-230, -390, x) * smoothstep(110, -40, z)) * (1 - newland) * (1 - edu * outside);
    // the added land, by where it lies in the country: the Punjab plain in the east, Balochistan's dry
    // ranges in the west and south-west, and mountains in the north-west and the far north
    let plain = 0, balo = 0, north = 0, glacier = 0, farmO = farm;
    // (the added land's own kind of ground comes in gradually over 180 m past the old square's edge, so its
    // mountains slope down into the plains and plateaus round it instead of ending in a wall; and next to the
    // university area the ground stays low for a while: foothills, not a cliff over its fields)
    const o = smoothstep(380, 560, Math.max(Math.abs(x), Math.abs(z))) * (1 - newland) * (1 - edu);
    if (o > 0 && pakSD) {
      const [lon, lat] = pakLonLat(wx, wz);
      plain = smoothstep(71.2, 71.9, lon) * smoothstep(34.1, 33.4, lat);
      balo = smoothstep(68.9, 68.2, lon) * smoothstep(31.9, 31.2, lat) * (1 - plain);
      north = smoothstep(34.2, 36.2, lat);
      glacier = smoothstep(-5, 12, pakSD.siachen(x, z)); // the Siachen glacier: a broad river of ice between its ridges
      const de = eduSD(x, z), dEdu = de > -59 ? -de : Math.max(60, Math.hypot(Math.max(EDU.x0 - x, 0, x - EDU.x1), Math.max(EDU.z0 - z, 0, z - EDU.z1)));
      mtn = lerp(mtn, (1 - plain) * (1 - balo * 0.65), o) * smoothstep(25, 190, dEdu);
      farmO = Math.max(farm, plain * o);
    }
    return { city, village, farm: farmO, barren: Math.max(barren, balo * o), forest, mtn, newland: Math.max(newland, edu * outside), edu, eduRaw, plain: plain * o, balo: balo * o, north, glacier: glacier * o, outer: W.outer(x, z) };
  };

  W.height = (x, z) => {
    const m = W.masks(x, z);
    let h = 5 + 5 * N.fbm(x * 0.004, z * 0.004, 4);
    const r = N.ridged(x * 0.0055 + 13, z * 0.0055 - 7, 5);
    // (the real Kalam and Kumrat ridges cover the old square; the added mountains round it are made up)
    const proc = () => (25 + 170 * r * (0.55 + 0.45 * N.fbm(x * 0.002, z * 0.002, 3))) * lerp(1, 0.6 + 0.62 * m.north, m.outer); // lower hills in the middle, the highest in the far north
    if (m.mtn <= 0) { /* no mountains here */ } else if (kalam && kumrat && m.outer < 1) {
      const u = (x + HALF) / (2 * HALF), v = (z + HALF) / (2 * HALF);
      const real = lerp(kumrat(u, v), kalam(u, v), smoothstep(-40, -170, z));
      h += m.mtn * lerp(30 + 165 * real + 8 * r, proc(), m.outer);
    } else h += m.mtn * proc();
    h += m.forest * 22 * (N.fbm(x * 0.008 + 3, z * 0.008, 4) + 0.6);
    // badlands: terraced mesas and gullies
    if (m.barren > 0.001) {
      let hb;
      if (cholistan) { // Cholistan sand dunes near Derawar Fort, at a quarter of their real spacing, with wind ripples
        const u = 0.1 + (x + 400) / 195 * 0.25, v = 0.2 + (z - 75) / 225 * 0.3;
        const field = cholistan(u, v);
        const ridge = Math.pow(Math.abs(Math.sin(x * 0.045 + z * 0.018 + 1.6 * N.noise(x * 0.012, z * 0.012))), 1.6); // dune crests across the south-west wind
        hb = 4.5 + 7 * field + (4 + 8 * field) * ridge + 0.25 * Math.sin(x * 0.9 + z * 0.35 + 3 * N.noise(x * 0.05, z * 0.05));
      } else {
        const mesa = N.fbm(x * 0.012 + 9, z * 0.012 - 2, 4);
        hb = 6 + 34 * smoothstep(0.0, 0.25, mesa);
        hb = Math.floor(hb / 6) * 6 + smoothstep(0, 1, (hb % 6) / 6) * 6;
        hb += 2 * N.noise(x * 0.08, z * 0.08);
      }
      h = lerp(h, hb, m.barren);
    }
    if (m.balo > 0.001) { // Balochistan: bare, folded ranges over a high dry plain
      const rb = N.ridged(x * 0.009 - 5, z * 0.009 + 11, 4), fb = N.fbm(x * 0.004 + 2, z * 0.004, 3);
      h = lerp(h, 12 + 14 * fb + 70 * Math.pow(rb, 2.2) * smoothstep(-0.2, 0.4, fb), m.balo);
    }
    h = lerp(h, 4.5 + 1.2 * N.fbm(x * 0.01, z * 0.01, 3), m.farm * 0.92);
    h = lerp(h, 5.2 + 0.8 * N.fbm(x * 0.02, z * 0.02, 3), m.village * 0.95);
    h = lerp(h, 4.0, m.city);
    h = lerp(h, 5.6 + 1.6 * N.fbm(x * 0.012 + 7, z * 0.012, 3), m.newland * 0.92); // the new land: low, gently rolling ground
    // coast and sea floor
    const L = W.land(x, z);
    // a wide, gently sloping sandy beach between the land and the sea (the old coast keeps its beach
    // where the new land joins it, so nothing standing there moves)
    const Lb = x > NEWLAND.x0 - 40 ? lerp(oldLand(x, z), L, pastOld(x, z)) : L;
    const beach = 0.25 + Math.max(0, Lb) * 0.05 + 0.35 * N.noise(x * 0.04, z * 0.04);
    const bw = (1 - 0.55 * m.newland) * (1 - 0.8 * m.north * Math.min(1, m.outer * 2)); // the new land has a narrower beach, so most of it is solid ground; in the far north the mountains come almost down to the water
    h = lerp(h, Math.min(h, beach), smoothstep(80 * bw, 34 * bw, Lb) * (1 - m.city));
    const sea = -2.5 + L * 0.12 - 3 * Math.abs(N.noise(x * 0.01, z * 0.01));
    const seaBlend = m.city > 0.5 ? smoothstep(-2, 1, L) : smoothstep(-10, 4, L);
    h = lerp(Math.max(sea, -30), h, seaBlend);
    // every edge of the map falls away into the sea along a wandering shoreline
    // (except where Pakistan's land goes on past it)
    const edge = edgeAt(x, z);
    const drop = smoothstep(330, 392, edge) * (1 - smoothstep(-6, 12, lobeOld(x, z))) * (1 - smoothstep(-6, 12, pakLand(x, z)));
    if (drop > 0) h = lerp(h, Math.min(h, -14), drop);
    // the Siachen glacier: a broad tongue of ice coming down from the northern mountains to the sea (it is
    // narrow and close to the water, so it comes after the coast); it is coloured as ice by the terrain
    // shader (aBank below 0), whatever the snow line
    if (m.glacier > 0.001) h = lerp(h, 2.5 + Math.min(62, Math.max(0, L) * 1.5) + 4 * N.fbm(x * 0.008, z * 0.008 + 4, 3), m.glacier);
    // river valley
    const ri = x < -240 || x > 100 || z < -480 || z > 390 ? { d: 1e9, width: 10, level: 0 } : riverInfo(x, z); // (far from the river, skip the search)
    const half = ri.width * 0.5;
    const bed = ri.level - 1.6 - 1.4 * (1 - clamp(ri.d / half, 0, 1));
    const carve = smoothstep(half + 12 + ri.level * 0.15, half * 0.8, ri.d);
    if (carve > 0) {
      const bank = Math.max(ri.level + 0.8, Math.min(h, ri.level + 0.8 + (ri.d - half) * 0.5));
      const target = ri.d < half ? bed : bank;
      h = lerp(h, Math.min(h, target), carve);
    }
    // the university area: the sea floor (and any low ground) raised level with Imaad's UET; higher
    // ground (the old mountains' corner) stands as it was
    // (low ground is raised over the whole area, the new land's north beach included, so the two join with no
    // channel of sea between; above that level only the area's own ground is levelled)
    if (m.eduRaw > 0) h = lerp(h, EDU.G, (h < EDU.G ? m.eduRaw : m.edu) * smoothstep(EDU.G + 14, EDU.G + 1, h));
    for (const st of FLAT_SITES) { // round sites (r), or oblong ones (hw by hd)
      const d = st.hw ? Math.hypot(Math.max(0, Math.abs(x - st.x) - st.hw), Math.max(0, Math.abs(z - st.z) - st.hd)) : Math.hypot(x - st.x, z - st.z) - st.r; if (d > st.blend || st.busy) continue;
      if (st.h == null) { st.busy = true; st.h = W.height(st.x, st.z); st.busy = false; }
      h = lerp(h, st.h, smoothstep(st.blend, 0, d));
    }
    return h;
  };

  W.slopeAt = (x, z) => {
    const e = 2;
    return Math.hypot(W.height(x + e, z) - W.height(x - e, z), W.height(x, z + e) - W.height(x, z - e)) / (2 * e);
  };
  return W;
}

// Height grid for fast lookups (creatures, placement) and a GPU texture for water depth.
export function buildTerrain(W, seg, gridOnly) {
  const n = seg + 1, step = SIZE / seg;
  const H = new Float32Array(n * n);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) H[j * n + i] = W.height(-HALF + i * step, -HALF + j * step);
  W.grid = { H, n, step };
  // the new land reaches past the map's east edge: a second patch of ground there, on the same grid spacing
  // (it now reaches north over the university area too)
  const px0 = HALF, pz0 = -HALF + Math.floor((Math.min(NEWLAND.z0, NEWLAND.zN, EDU.z0) - 40 + HALF) / step) * step;
  const pnx = Math.ceil((Math.max(NEWLAND.x1 + 50, EDU.x1 + 40) - px0) / step) + 1, pnz = Math.ceil((NEWLAND.z1 + 40 - pz0) / step) + 1;
  const HP = new Float32Array(pnx * pnz);
  for (let j = 0; j < pnz; j++) for (let i = 0; i < pnx; i++) HP[j * pnx + i] = W.height(px0 + i * step, pz0 + j * step);
  W.grid2 = { H: HP, nx: pnx, nz: pnz, x0: px0, z0: pz0, step };
  const px1 = px0 + (pnx - 1) * step, pz1 = pz0 + (pnz - 1) * step;
  // and a third patch north of the map's edge, west of the second, for the rest of the university area
  const qx0 = -HALF + Math.floor((EDU.x0 - 40 + HALF) / step) * step, qz0 = pz0;
  const qnx = Math.round((HALF - qx0) / step) + 1, qnz = Math.round((-HALF - qz0) / step) + 1;
  const HQ = new Float32Array(qnx * qnz);
  for (let j = 0; j < qnz; j++) for (let i = 0; i < qnx; i++) HQ[j * qnx + i] = W.height(qx0 + i * step, qz0 + j * step);
  W.grid3 = { H: HQ, nx: qnx, nz: qnz, x0: qx0, z0: qz0, step };
  // the rest of Pakistan round all that, on a coarser grid (8 m)
  const s4 = 8, rx0 = PAK.x0, rz0 = PAK.z0, rnx = Math.round((PAK.x1 - rx0) / s4) + 1, rnz = Math.round((PAK.z1 - rz0) / s4) + 1;
  const oz0 = -HALF + Math.floor((Math.min(NEWLAND.z0, NEWLAND.zN) - 40 + HALF) / step) * step, ox1 = px0 + Math.ceil((NEWLAND.x1 + 50 - px0) / step) * step;
  // where the detailed pieces of ground lie (the square, the new land, and the university area's two pieces)
  const inDetail = (x, z) => (x >= -HALF && x <= HALF && z >= -HALF && z <= HALF) || (x >= HALF && x <= ox1 && z >= oz0 && z <= pz1) || (x >= HALF && x <= px1 && z >= pz0 && z <= oz0) || (x >= qx0 && x <= HALF && z >= qz0 && z <= -HALF);
  const HR = W.hasPak ? new Float32Array(rnx * rnz) : null;
  if (HR) for (let j = 0; j < rnz; j++) for (let i = 0; i < rnx; i++) { const x = rx0 + i * s4, z = rz0 + j * s4; HR[j * rnx + i] = (inDetail(x - 2 * s4, z - 2 * s4) && inDetail(x + 2 * s4, z + 2 * s4) && inDetail(x - 2 * s4, z + 2 * s4) && inDetail(x + 2 * s4, z - 2 * s4)) || (W.pakLand(x, z) < -60 && W.land(x, z) < -60) ? -14 : W.height(x, z); } // (cells deep inside the detailed pieces are never read)
  W.grid4 = HR && { H: HR, nx: rnx, nz: rnz, x0: rx0, z0: rz0, step: s4 };
  W.h = (x, z) => {
    if (x > HALF && z > pz0 && z < pz1 && x < px1) {
      const fx = (x - px0) / step, fz = (z - pz0) / step, i = Math.floor(fx), j = Math.floor(fz), u = fx - i, v = fz - j;
      const a = HP[j * pnx + i], b = HP[j * pnx + i + 1], c = HP[(j + 1) * pnx + i], d = HP[(j + 1) * pnx + i + 1];
      return lerp(lerp(a, b, u), lerp(c, d, u), v);
    }
    if (z < -HALF && z > qz0 && x > qx0 && x <= HALF) {
      const fx = Math.min((x - qx0) / step, qnx - 1.001), fz = Math.min((z - qz0) / step, qnz - 1.001), i = Math.floor(fx), j = Math.floor(fz), u = fx - i, v = fz - j;
      const a = HQ[j * qnx + i], b = HQ[j * qnx + i + 1], c = HQ[(j + 1) * qnx + i], d = HQ[(j + 1) * qnx + i + 1];
      return lerp(lerp(a, b, u), lerp(c, d, u), v);
    }
    if (x < -HALF || x > HALF || z < -HALF || z > HALF) { // past the old square: the rest of Pakistan, then open sea (the same deep floor as the map's old edge)
      if (!HR) return -14;
      const fx = (x - rx0) / s4, fz = (z - rz0) / s4; if (fx < 0 || fz < 0 || fx >= rnx - 1 || fz >= rnz - 1) return -14;
      const i = Math.floor(fx), j = Math.floor(fz), u = fx - i, v = fz - j, k = j * rnx + i;
      return lerp(lerp(HR[k], HR[k + 1], u), lerp(HR[k + rnx], HR[k + rnx + 1], u), v);
    }
    const fx = clamp((x + HALF) / step, 0, n - 1.001), fz = clamp((z + HALF) / step, 0, n - 1.001);
    const i = Math.floor(fx), j = Math.floor(fz), u = fx - i, v = fz - j;
    const a = H[j * n + i], b = H[j * n + i + 1], c = H[(j + 1) * n + i], d = H[(j + 1) * n + i + 1];
    return lerp(lerp(a, b, u), lerp(c, d, u), v);
  };
  if (gridOnly) return null; // (the country map builds its own ground: only the height lookups are wanted)

  const patch = (cx, cz, w, d, sx, sz, seam, seamZ = 1e9) => {
    const geo = new THREE.PlaneGeometry(w, d, sx, sz);
    geo.rotateX(-Math.PI / 2); geo.translate(cx, 0, cz);
    const pos = geo.attributes.position;
    const biome = new Float32Array(pos.count * 4), extra = new Float32Array(pos.count * 4), bank = new Float32Array(pos.count);
    for (let k = 0; k < pos.count; k++) {
      const x = pos.getX(k), z = pos.getZ(k);
      const y = W.h(x, z);
      pos.setY(k, y);
      const m = W.masks(x, z);
      biome.set([m.city, m.farm, m.barren, m.forest], k * 4);
      // 04 ambient occlusion baked from the terrain horizon
      let occ = 0;
      for (let a = 0; a < 8; a++) {
        const ang = a / 8 * Math.PI * 2;
        for (const r of [6, 16, 36]) {
          const hh = W.h(x + Math.cos(ang) * r, z + Math.sin(ang) * r);
          occ += clamp((hh - y) / r, 0, 1);
        }
      }
      const ao = clamp(1 - occ / 24 * 1.6, 0.25, 1);
      const ri = W.riverInfo(x, z);
      const wet = smoothstep(ri.width * 0.5 + 6, ri.width * 0.5, ri.d);
      const waterY = ri.d < ri.width * 0.5 + 3 ? ri.level : 0.0;
      extra.set([m.village, ao, wet, waterY], k * 4);
      // the river's floodplain: pale dusty ground out to about 50 m from the water
      bank[k] = smoothstep(ri.width * 0.5 + 55, ri.width * 0.5 + 8, ri.d) * (1 - m.city) * (1 - m.village) * (1 - Math.min(1, m.mtn * 1.6));
    }
    geo.setAttribute('aBiome', new THREE.BufferAttribute(biome, 4));
    geo.setAttribute('aExtra', new THREE.BufferAttribute(extra, 4));
    geo.setAttribute('aBank', new THREE.BufferAttribute(bank, 1));
    geo.computeVertexNormals();
    // where the two patches meet, both take their normals from the same heights, so no seam shows
    const nrm = geo.attributes.normal, e = step;
    for (let k = 0; k < pos.count; k++) {
      const x = pos.getX(k), z = pos.getZ(k); if (Math.abs(x - seam) > 0.01 && Math.abs(z - seamZ) > 0.01) continue;
      const v = new THREE.Vector3(W.h(x - e, z) - W.h(x + e, z), 2 * e, W.h(x, z - e) - W.h(x, z + e)).normalize();
      nrm.setXYZ(k, v.x, v.y, v.z);
    }
    return geo;
  };
  const geo = patch(0, 0, SIZE, SIZE, seg, seg, HALF, -HALF);
  // the new land's ground as before, at full detail; the university area north of it (flat ground, mostly
  // sea round it) at half the detail, in two pieces, so it adds few triangles
  const geo2 = patch((px0 + ox1) / 2, (oz0 + pz1) / 2, ox1 - px0, pz1 - oz0, Math.round((ox1 - px0) / step), Math.round((pz1 - oz0) / step), HALF);
  const c2 = 2 * step, cells = (w) => Math.max(1, Math.round(w / c2));
  const geo5 = patch((HALF + px1) / 2, (pz0 + oz0) / 2, px1 - HALF, oz0 - pz0, cells(px1 - HALF), cells(oz0 - pz0), HALF, oz0);
  const geo4 = patch((qx0 + HALF) / 2, (qz0 - HALF) / 2, HALF - qx0, -HALF - qz0, cells(HALF - qx0), cells(-HALF - qz0), HALF, -HALF);

  // the rest of Pakistan: tiles of the coarse grid (merged into one piece below), leaving
  // out what the detailed pieces already cover (with one cell of overlap, sunk a little under them, so no
  // crack shows where the two meet) and the open sea
  const outerGeos = [];
  if (HR) {
    const T = 20; // cells to a tile (160 m)
    for (let tj = 0; tj < rnz - 1; tj += T) for (let ti = 0; ti < rnx - 1; ti += T) {
      const cx = Math.min(T, rnx - 1 - ti), cz = Math.min(T, rnz - 1 - tj), idx = [], P = [], B = [], E = [], BK = [];
      const vid = (i, j) => j * (cx + 1) + i;
      for (let j = 0; j <= cz; j++) for (let i = 0; i <= cx; i++) {
        const x = rx0 + (ti + i) * s4, z = rz0 + (tj + j) * s4, inner = inDetail(x - s4 * 0.5, z - s4 * 0.5) && inDetail(x + s4 * 0.5, z + s4 * 0.5) && inDetail(x - s4 * 0.5, z + s4 * 0.5) && inDetail(x + s4 * 0.5, z - s4 * 0.5);
        P.push(x, HR[(tj + j) * rnx + ti + i] - (inner ? 1.5 : 0), z);
      }
      for (let j = 0; j < cz; j++) for (let i = 0; i < cx; i++) {
        const x = rx0 + (ti + i + 0.5) * s4, z = rz0 + (tj + j + 0.5) * s4;
        // a cell is left out if the detailed ground covers it and every cell round it
        let covered = true; for (const [a, b] of [[0, 0], [-1, 0], [1, 0], [0, -1], [0, 1]]) if (!inDetail(x + a * s4, z + b * s4)) { covered = false; break; }
        if (covered) continue;
        const k = [vid(i, j), vid(i + 1, j), vid(i, j + 1), vid(i + 1, j + 1)];
        if (Math.max(P[k[0] * 3 + 1], P[k[1] * 3 + 1], P[k[2] * 3 + 1], P[k[3] * 3 + 1]) < -4) continue; // under the sea
        idx.push(k[0], k[2], k[1], k[1], k[2], k[3]);
      }
      if (!idx.length) continue;
      const nv = P.length / 3, biome = new Float32Array(nv * 4), extra = new Float32Array(nv * 4), bank = new Float32Array(nv), nrm = new Float32Array(nv * 3);
      for (let k = 0; k < nv; k++) {
        const x = P[k * 3], z = P[k * 3 + 2], y = W.h(x, z), m = W.masks(x, z);
        biome.set([m.city, m.farm, m.barren, m.forest], k * 4);
        let occ = 0; for (let a = 0; a < 8; a++) { const ang = a / 8 * Math.PI * 2; for (const r of [8, 18, 40]) occ += clamp((W.h(x + Math.cos(ang) * r, z + Math.sin(ang) * r) - y) / r, 0, 1); }
        extra.set([m.village, clamp(1 - occ / 24 * 1.6, 0.25, 1), 0, 0], k * 4);
        bank[k] = -m.glacier; // (below 0: glacier ice)
        const e = s4, v = new THREE.Vector3(W.h(x - e, z) - W.h(x + e, z), 2 * e, W.h(x, z - e) - W.h(x, z + e)).normalize();
        nrm.set([v.x, v.y, v.z], k * 3);
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nrm, 3));
      g.setAttribute('aBiome', new THREE.BufferAttribute(biome, 4)); g.setAttribute('aExtra', new THREE.BufferAttribute(extra, 4)); g.setAttribute('aBank', new THREE.BufferAttribute(bank, 1));
      g.setIndex(idx); g.computeBoundingSphere(); g.computeBoundingBox();
      outerGeos.push(g);
    }
  }

  // height texture for the water shader (shore foam, depth colour); it reaches out over the new land too
  const tn = Math.round(256 * WATER_HALF / HALF), data = new Uint16Array(tn * tn * 4);
  for (let j = 0; j < tn; j++) for (let i = 0; i < tn; i++) {
    const x = -WATER_HALF + (i + 0.5) / tn * 2 * WATER_HALF, z = -WATER_HALF + (j + 0.5) / tn * 2 * WATER_HALF;
    const hv = W.h(x, z);
    const o = (j * tn + i) * 4;
    data[o] = THREE.DataUtils.toHalfFloat(hv); data[o + 1] = 0; data[o + 2] = 0; data[o + 3] = THREE.DataUtils.toHalfFloat(1);
  }
  const htex = new THREE.DataTexture(data, tn, tn, THREE.RGBAFormat, THREE.HalfFloatType);
  htex.magFilter = htex.minFilter = THREE.LinearFilter; htex.needsUpdate = true;
  W.heightTex = htex;

  const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9, metalness: 0 });
  terrainShader(mat);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.receiveShadow = true; mesh.castShadow = true;
  mesh.name = 'terrain';
  const mesh2 = new THREE.Mesh(geo2, mat); mesh2.receiveShadow = true; mesh2.castShadow = true; mesh2.name = 'terrain-newland';
  mesh.add(mesh2);
  const mesh4 = new THREE.Mesh(geo4, mat); mesh4.receiveShadow = true; mesh4.castShadow = false; mesh4.name = 'terrain-university'; mesh.add(mesh4);
  const mesh5 = new THREE.Mesh(geo5, mat); mesh5.receiveShadow = true; mesh5.castShadow = false; mesh5.name = 'terrain-university-east'; mesh.add(mesh5); // flat ground: it casts no shadow worth drawing
  // the sea floor past the map's edge: a flat deep floor under all the open sea, so the water looks the same
  // everywhere instead of showing the edge of the land patches beneath it
  // the added land in one piece (one draw call), casting no shadow: it is mostly seen from afar
  if (outerGeos.length) { const m = new THREE.Mesh(mergeGeometries(outerGeos), mat); m.receiveShadow = true; m.castShadow = false; m.name = 'terrain-pakistan'; mesh.add(m); W.outerTris = m.geometry.index.count / 3; }
  const geo3 = patch(0, 0, 2 * 2400, 2 * 2400, 4, 4, 1e9), p3 = geo3.attributes.position, n3 = geo3.attributes.normal;
  for (let k = 0; k < p3.count; k++) { p3.setY(k, -14.4); n3.setXYZ(k, 0, 1, 0); }
  const mesh3 = new THREE.Mesh(geo3, mat); mesh3.receiveShadow = true; mesh3.name = 'sea-floor'; mesh.add(mesh3);
  return mesh;
}

export const lampUniform = { value: [] };
export const noGridUniform = { value: new THREE.Vector4(1e5, -1e5, 1e5, -1e5) }; // inner city area drawn from a real map
// openings cut out of the ground (car park ramps, base shafts): centre x, z, cos, sin of the turn and
// half width, half length; the terrain is not drawn inside them, so what is built below shows through
export const holeUniformA = { value: Array.from({ length: 6 }, () => new THREE.Vector4(1e5, 1e5, 1, 0)) };
export const holeUniformB = { value: Array.from({ length: 6 }, () => new THREE.Vector2(0, 0)) };
const holeList = [];
export function setGroundHoles(list) { holeList.push(...list); holeList.slice(0, 6).forEach((h, i) => { holeUniformA.value[i].set(h.x, h.z, Math.cos(h.ry), Math.sin(h.ry)); holeUniformB.value[i].set(h.hw, h.hl); }); } // adds to the openings already cut (up to 6)
// level sites: the ground is flattened to the height at the centre within r, blending out over blend
// metres (the desert base; later the airport)
export const BASE = { x: -205, z: 135, r: 44, blend: 18, h: null }; // in the desert east of the railway
// the airport: inside the rail loop north of the city, outside the city wall, runway along x
export const AIRPORT = { x: 118, z: -118, hw: 74, hd: 21, blend: 6, h: null }; // west edge kept clear of the farmstead on the river bank
// what stands on the new land: centre, half width and depth (metres), and metres per model unit of
// Imaad's model; the ground under each is levelled. Planes come in to land along z = -103, so nothing
// tall stands between z = -128 and -78.
export const NEWSITES = {
  campus: { x: 318, z: -162, hw: 56, hd: 38, blend: 10, h: null, scale: 18 },   // school campus, gate to the south
  factory: { x: 432, z: -250, hw: 38, hd: 29, blend: 10, h: null, scale: 13 },  // the industrial area: factory,
  estate: { x: 522, z: -250, hw: 40, hd: 30, blend: 10, h: null, scale: 13 },   // factory estate beside it,
  hospital: { x: 548, z: -195, hw: 25, hd: 18, blend: 8, h: null, scale: 12, ry: Math.PI, y0: 0.56 }, // facing the industrial road, its basement under the ground
  university: { x: 490, z: -428, hw: 52, hd: 48, blend: 10, h: null, scale: 8 }, // the university, its gate to the south
  truckYard: { x: 470, z: -165, hw: 37, hd: 27, blend: 10, h: null, scale: 5.3, yOff: -0.9 }, // his yard slab sunk to the road's level // and the truck yard in front
};
export const FLAT_SITES = [BASE, AIRPORT, ...Object.values(NEWSITES)];
export const parkUniform = { value: Array.from({ length: 6 }, () => new THREE.Vector2(-99, -99)) };

export function terrainShader(mat) {
  mat.onBeforeCompile = (sh) => {
    for (const k of ['uTime','uSunColor','uSunI','uSnowLine','uGrass','uFoliage','uAutumn','uCrop','uWet','uDust','uFxNoise','uFxNormal','uFxRough','uFxAO','uFxCaustics','uLampGlow','uNight'])
      sh.uniforms[k] = G[k];
    sh.uniforms.uLamps = lampUniform; sh.uniforms.uParks = parkUniform; sh.uniforms.uNoGrid = noGridUniform; sh.uniforms.uHoleA = holeUniformA; sh.uniforms.uHoleB = holeUniformB;
    // (each cluster's ground is drawn where it stands in the country, but coloured from its designed place:
    // uOff is the cluster's offset, so vW below is the designed position and every pattern stays as it was)
    sh.uniforms.uOff = mat.userData.off || (mat.userData.off = { value: new THREE.Vector2(0, 0) });
    sh.uniforms.uLampOn = mat.userData.lampOn || (mat.userData.lampOn = { value: 1 }); // the country's own ground has no lamps
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>
attribute vec4 aBiome; attribute vec4 aExtra; attribute float aBank; varying vec4 vBiome; varying vec4 vExtra; varying float vBank; varying vec3 vW; varying vec3 vNW; uniform vec2 uOff;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
vBiome=aBiome; vExtra=aExtra; vBank=aBank; vW=(modelMatrix*vec4(transformed,1.0)).xyz - vec3(uOff.x, 0.0, uOff.y); vNW=normalize(mat3(modelMatrix)*objectNormal);`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
for (int i = 0; i < 6; i++) { vec2 d = vW.xz - uHoleA[i].xy; float a = d.x * uHoleA[i].z - d.y * uHoleA[i].w, b = d.x * uHoleA[i].w + d.y * uHoleA[i].z; if (abs(a) < uHoleB[i].x && abs(b) < uHoleB[i].y) discard; }`)
      .replace('#include <common>', `#include <common>
uniform vec4 uHoleA[6]; uniform vec2 uHoleB[6];
${NOISE}
uniform float uTime, uSunI, uSnowLine, uAutumn, uWet, uDust, uFxNoise, uFxNormal, uFxRough, uFxAO, uFxCaustics, uLampGlow, uNight;
uniform vec3 uSunColor, uGrass, uFoliage; uniform vec4 uCrop;
uniform vec3 uLamps[48]; uniform vec2 uParks[6]; uniform vec4 uNoGrid;
varying vec4 vBiome; varying vec4 vExtra; varying float vBank; varying vec3 vW; varying vec3 vNW; uniform vec2 uOff; uniform float uLampOn;
// the roads of the city grid outside the mapped streets (the coastal road, the road inside the
// wall, the port roads) in the same style as the asphalt streets: yellow edge lines, white centre
// dashes 3 m on and 3 m off, and no lines across a junction
float roadMask(vec2 p, out float side, out float mark, out float edgeL){
  edgeL = 0.0;
  if (p.x > uNoGrid.x && p.x < uNoGrid.y && p.y > uNoGrid.z && p.y < uNoGrid.w) { side = 0.0; mark = 0.0; return 0.0; }
  vec2 q = (p - vec2(${CITY.x0.toFixed(1)}, ${CITY.z0.toFixed(1)})) / ${CITY.cell.toFixed(1)};
  vec2 f = abs(fract(q) - 0.0); f = min(f, 1.0 - f) * ${CITY.cell.toFixed(1)};
  float r = ${(CITY.road / 2).toFixed(1)};
  float m = 1.0 - smoothstep(r - 0.2, r + 0.2, min(f.x, f.y));
  side = (1.0 - smoothstep(r + 2.2, r + 2.6, min(f.x, f.y))) * (1.0 - m);
  float along = f.x < f.y ? p.y : p.x;
  float ctr = min(f.x, f.y), other = max(f.x, f.y);
  float lines = smoothstep(r + 0.5, r + 2.5, other) * m;   // fade out where two roads cross
  mark = (1.0 - smoothstep(0.06, 0.11, ctr)) * step(0.5, fract(along / 6.0)) * lines;
  edgeL = (1.0 - smoothstep(0.06, 0.11, abs(ctr - (r - 0.45)))) * lines;
  return m;
}
float farmField(vec2 p, out vec3 col, out float rough){
  float a = 0.21; vec2 r = vec2(cos(a)*p.x - sin(a)*p.y, sin(a)*p.x + cos(a)*p.y);
  vec2 sz = vec2(28.0, 19.0); vec2 cell = floor(r / sz); vec2 f = fract(r / sz);
  float h = hash12(cell);
  float edge = min(min(f.x, 1.0-f.x)*sz.x, min(f.y, 1.0-f.y)*sz.y);
  float rows = 0.5 + 0.5*sin((h > 0.5 ? r.x : r.y) * 2.4);
  vec3 wheatG = vec3(0.20,0.42,0.10), wheatY = vec3(0.78,0.62,0.22), stub = vec3(0.55,0.45,0.25);
  vec3 c;
  rough = 0.85;
  if (h < 0.4) { c = mix(wheatG, wheatY, uCrop.x); c = mix(c, stub, uCrop.w); }          // wheat
  else if (h < 0.55) { c = mix(vec3(0.30,0.45,0.12), vec3(0.95,0.80,0.10), uCrop.y); }    // mustard
  else if (h < 0.72) { c = mix(vec3(0.18,0.35,0.10), vec3(0.20,0.30,0.30), uCrop.z); rough = mix(0.85, 0.15, uCrop.z); } // rice / paddy
  else if (h < 0.86) { c = vec3(0.16,0.38,0.12); }                                            // sugarcane / fodder
  else { c = vec3(0.40,0.30,0.20); }                                                          // ploughed
  c *= 0.75 + 0.35*rows;
  c *= 0.85 + 0.3*hash12(cell+3.1);
  float border = 1.0 - smoothstep(0.9, 1.5, edge);
  c = mix(c, vec3(0.78,0.60,0.38), border); // tan field paths
  col = c; return rows;
}
`)
      .replace('#include <color_fragment>', `#include <color_fragment>
  vec3 wp = vW; float nz = uFxNoise;
  float n1 = fbm2l(wp.xz*0.035)*nz, n2 = snoise(wp.xz*0.4)*nz, n3 = snoise(wp.xz*0.006)*nz;
  float slope = 1.0 - clamp(vNW.y, 0.0, 1.0);
  float city = vBiome.x, farm = vBiome.y, barren = vBiome.z, forest = vBiome.w, village = vExtra.x;
  vec3 grass = uGrass * (0.85 + 0.25*n1 + 0.07*n2) * (0.9+0.2*n3);
  vec3 col = grass;
  float rgh = 0.9;
  // forest floor
  col = mix(col, mix(vec3(0.10,0.14,0.05), vec3(0.24,0.16,0.08), 0.5+0.5*n1) * (0.9 + 0.2*n2), forest);
  // farmland
  if (farm > 0.01) { vec3 fc; float fr; farmField(wp.xz, fc, fr); col = mix(col, fc * (0.95 + 0.1*n2), farm); rgh = mix(rgh, fr, farm); }
  // badlands: red strata bands and cracked earth
  if (barren > 0.01) {
    // Cholistan sand: pale ochre, lighter on dune crests, with wind ripples
    float rip = sin(dot(wp.xz, vec2(0.9, 0.35)) * 3.0 + n1 * 3.0);
    vec3 bc = mix(vec3(0.72,0.55,0.34), vec3(0.88,0.74,0.52), clamp(0.5 + 0.08*(wp.y-12.0) + 0.15*rip, 0.0, 1.0));
    col = mix(col, bc * (0.95+0.05*n2+0.05*n3), barren);
  }
  // village lanes
  float laneV = 0.0;
  if (village > 0.01) {
    float lane = smoothstep(0.35, 0.0, abs(snoise(wp.xz*0.025))) ; laneV = lane * village;
    col = mix(col, mix(col, vec3(0.80,0.62,0.40)*(0.95+0.1*n2), lane*0.85), village);
  }
  // storybook look for the village and farms: clean bright greens, warm tan paths, little noise
  {
    float toy = clamp(max(farm, village) * 1.4, 0.0, 1.0) * (1.0 - clamp(city * 2.0, 0.0, 1.0)) * (1.0 - barren);
    if (toy > 0.01) {
      float l = dot(col, vec3(0.299, 0.587, 0.114));
      vec3 sat = clamp(mix(vec3(l), col, 1.55) * 1.3, 0.0, 1.0);
      vec3 tg = vec3(0.34, 0.62, 0.20) * (0.94 + 0.06*n1);              // the lawn green between fields
      // inside the village: packed earth in the lanes and yards between the houses, dusty, with
      // darker trodden patches; the lawn green only fades in towards the fields at the edge
      vec3 earth = mix(vec3(0.56, 0.46, 0.34), vec3(0.47, 0.39, 0.30), smoothstep(-0.3, 0.6, snoise(wp.xz * 0.09))) * (0.93 + 0.07 * n2);
      tg = mix(tg, earth, smoothstep(0.35, 0.8, village));
      sat = mix(sat, tg, clamp(1.0 - farm * 1.6, 0.0, 1.0) * (1.0 - laneV * 0.9 * (1.0 - smoothstep(0.35, 0.8, village))) * 0.85);
      col = mix(col, sat, toy);
    }
  }
  // river floodplain: pale tan dust in broad soft patches (no fine grain), worn footpaths
  // and faint tyre tracks winding across it, as on the winter river flats
  if (vBank > 0.01) {
    float fb = vBank * (1.0 - 0.75 * farm * smoothstep(0.6, 0.2, vBank));
    float mott = fbm2l(wp.xz * 0.012) * 0.5 + 0.5;
    vec3 dust = mix(vec3(0.27, 0.22, 0.155), vec3(0.40, 0.335, 0.245), mott) * (0.96 + 0.05 * n3); // linear colour, sRGB about #9c8f7a to #aea18c
    dust = mix(dust, vec3(0.30, 0.26, 0.16), smoothstep(0.55, 0.8, fbm2l(wp.xz * 0.05 + 7.0) * 0.5 + 0.5) * 0.5); // dry grass patches
    float path = smoothstep(0.035, 0.0, abs(snoise(wp.xz * vec2(0.010, 0.016) + 3.0))) + smoothstep(0.02, 0.0, abs(snoise(wp.zx * vec2(0.008, 0.02) - 5.0)));
    dust = mix(dust, vec3(0.46, 0.41, 0.33), clamp(path, 0.0, 1.0) * 0.7);
    col = mix(col, dust, fb); rgh = mix(rgh, 0.97, fb);
  }
  // city: asphalt, sidewalks, concrete
  float roadSide = 0.0, roadMark = 0.0, road = 0.0, roadEdge = 0.0;
  if (city > 0.01) {
    road = roadMask(wp.xz, roadSide, roadMark, roadEdge);
    vec2 blk = floor((wp.xz-vec2(${CITY.x0.toFixed(1)},${CITY.z0.toFixed(1)}))/${CITY.cell.toFixed(1)});
    float park = 0.0; for (int i = 0; i < 6; i++) park = max(park, 1.0 - step(0.5, distance(blk, uParks[i])));
    vec3 block = mix(vec3(0.42,0.41,0.39), uGrass*(0.9+0.2*n1), park);
    vec3 c = block * (0.9 + 0.15*n2);
    c = mix(c, vec3(0.55,0.54,0.50)*(0.95+0.1*n2), roadSide);
    col = mix(col, c, city); rgh = mix(rgh, mix(0.8, 0.55, road), city);
    // the grid roads are laid at full strength wherever the city is (also at its fading edge by the
    // wall), so a road never shows grass through its asphalt; past the city's edge they stop
    float rw = smoothstep(0.01, 0.08, city);
    col = mix(col, vec3(0.032,0.032,0.034)*(0.85+0.3*n2), road * rw);
    col = mix(col, vec3(0.75,0.52,0.06), roadEdge * rw);
    col = mix(col, vec3(0.78,0.78,0.76), roadMark * rw); rgh = mix(rgh, 0.55, road * rw);
  }
  // rock on steep slopes, snow above the snow line
  // rock: noise taken across the cliff face as well (not only from above), so steep sides show
  // strata and boulders instead of long vertical streaks; lighter stone so cliffs are not black
  vec2 face = abs(vNW.x) > abs(vNW.z) ? wp.zy : wp.xy;
  float rn1 = mix(n1, fbm2l(face*0.05)*nz, slope), rn2 = mix(n2, snoise(face*vec2(0.25, 0.9))*nz, slope);
  vec3 rock = mix(vec3(0.50,0.47,0.42), vec3(0.64,0.60,0.54), 0.5+0.5*rn1) * (0.9+0.2*rn2);
  float rockF = smoothstep(0.32, 0.55, slope + n1*0.05) * (1.0 - city);
  col = mix(col, rock, rockF);
  float snow = smoothstep(uSnowLine - 6.0, uSnowLine + 6.0, wp.y + n1*14.0) * (1.0 - smoothstep(0.55, 0.8, slope));
  col = mix(col, vec3(0.92,0.94,0.98) * (0.94 + 0.06*n1), snow);
  // glacier ice (the Siachen glacier, marked by a bank value below 0): white with blue-grey crevasse streaks
  float ice = clamp(-vBank, 0.0, 1.0) * (1.0 - 0.6*smoothstep(0.6, 0.9, slope));
  col = mix(col, mix(vec3(0.90,0.94,0.98), vec3(0.70,0.80,0.88), smoothstep(0.3, 0.8, abs(sin(wp.x*0.21 + wp.z*0.13 + n1*3.0)))*0.5) * (0.95 + 0.05*n1), ice); snow = max(snow, ice);
  // beaches
  float beach = smoothstep(2.9, 2.2, wp.y + n1*0.4) * (1.0 - city) * (1.0 - smoothstep(0.1, 0.5, vExtra.z)) * (1.0 - smoothstep(0.35, 0.6, slope));
  col = mix(col, vec3(0.80,0.71,0.52)*(0.97+0.04*n3+0.02*n2) * (1.0 + 0.03*sin(wp.x*0.9 + n1*6.0)), beach); // sand with soft wind ripples, no grain
  rgh = mix(rgh, 0.95, beach);
  // wet river banks and wet ground in rain
  float wet = max(vExtra.z, beach * smoothstep(1.4, 0.5, wp.y));
  col *= 1.0 - 0.35*wet; rgh = mix(rgh, 0.25, wet);
  col *= 1.0 - 0.25*uWet*(1.0-snow); rgh = mix(rgh, 0.18, uWet*(0.6+0.4*road));
  // under water: colour absorbed with depth
  float wY = max(vExtra.w, 0.0);
  float depth = wY - wp.y;
  if (depth > 0.0) col *= mix(vec3(1.0), vec3(0.35,0.55,0.55), clamp(depth/6.0, 0.0, 1.0));
  col = mix(col, col*vec3(1.05,0.92,0.75), uDust*0.4);
  diffuseColor.rgb = col;
  float tRough = mix(0.85, rgh, uFxRough);
  float tAO = mix(1.0, vExtra.y, uFxAO * (1.0 - 0.6*rockF)); // cliffs keep some daylight in their shade
  `)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
  roughnessFactor = tRough;`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
  if (uFxNormal > 0.5) {
    // 02 normal mapping: bend the surface normal from a procedural height field
    float e = 0.15;
    bool steep = vNW.y < 0.6; // cliffs: bumps from the face itself, so they don't smear into vertical streaks
    vec2 p = steep ? (abs(vNW.x) > abs(vNW.z) ? vW.zy : vW.xy) : vW.xz;
    // gentle on sand (no grainy blotches), fading out with distance so far ground stays calm
    float amp = (0.06 + 0.1*barren + 0.3*rockF + 0.05*road) * (steep ? 0.6 : 1.0) * (1.0 - 0.7*beach) * (1.0 - 0.7*snow) * smoothstep(170.0, 25.0, length(vW + vec3(uOff.x, 0.0, uOff.y) - cameraPosition));
    float hC = snoise(p*2.2);
    float hX = snoise((p+vec2(e,0.0))*2.2);
    float hZ = snoise((p+vec2(0.0,e))*2.2);
    vec3 bend = steep ? (abs(vNW.x) > abs(vNW.z) ? vec3(0.0, (hZ-hC)/e, (hX-hC)/e) : vec3((hX-hC)/e, (hZ-hC)/e, 0.0)) : vec3((hX-hC)/e, 0.0, (hZ-hC)/e);
    vec3 nW = normalize(vNW - amp*bend*0.35);
    normal = normalize((viewMatrix * vec4(nW, 0.0)).xyz);
  }`)
      .replace('#include <aomap_fragment>', `#include <aomap_fragment>
  reflectedLight.indirectDiffuse *= tAO; reflectedLight.indirectSpecular *= tAO; reflectedLight.directDiffuse *= mix(1.0, tAO, 0.4);`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
  {
    float wY2 = max(vExtra.w, 0.0); float d2 = wY2 - vW.y;
    if (uFxCaustics > 0.5 && d2 > 0.0) {
      float c = caustic(mod(vW.xz*0.12, 6.2831), uTime*0.6);
      totalEmissiveRadiance += diffuseColor.rgb * c * uSunColor * uSunI * 0.35 * exp(-d2*0.22) * smoothstep(0.0, 0.4, d2);
    }
    // warm pools of light from street lamps and lanterns at night
    if (uLampGlow * uLampOn > 0.01 && vW.z > -100.0 && vW.x > -270.0 && vW.y < 12.0) {
      vec3 g = vec3(0.0);
      for (int i = 0; i < 48; i++) { vec3 L = uLamps[i]; if (L.y < -50.0) break; float d = distance(vW.xz, L.xz); g += vec3(1.0,0.62,0.30) * exp(-d*d/(2.0*L.y*L.y)); }
      totalEmissiveRadiance += diffuseColor.rgb * g * uLampGlow * 2.2;
    }
  }`);
  };
}

// ---- the country's ground (js/worldmap.js): each cluster's designed ground where it stands in the
// country, and the country's own ground round them in tiles ----
export function buildWorldTerrain(W, WW, step) {
  const group = new THREE.Group(); group.name = 'terrain';
  const base = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9, metalness: 0 });
  const matFor = (T, lamps = true) => { const m = base.clone(); m.userData.off = { value: new THREE.Vector2(T[0], T[1]) }; m.userData.lampOn = { value: lamps ? 1 : 0 }; terrainShader(m); return m; };
  const countryMat = matFor([0, 0], false);
  const nrmAt = (x, z, e) => { const v = new THREE.Vector3(WW.h(x - e, z) - WW.h(x + e, z), 2 * e, WW.h(x, z - e) - WW.h(x, z + e)); return v.normalize(); };
  const aoAt = (x, z, y) => { let occ = 0; for (let a = 0; a < 8; a++) { const ang = a / 8 * Math.PI * 2; for (const r of [6, 16, 36]) occ += clamp((WW.h(x + Math.cos(ang) * r, z + Math.sin(ang) * r) - y) / r, 0, 1); } return clamp(1 - occ / 24 * 1.6, 0.25, 1); };
  // a piece of ground on a grid (cells of s metres from x0, z0), keeping only the cells keep() wants; y and
  // the colour attributes come from attr(x, z) -> [y, biome4, extra4, bank]
  const piece = (x0, z0, nx, nz, s, keep, attr, sink) => {
    const idx = new Map(), P = [], B = [], E = [], K = [], Nn = [], I = [];
    const vert = (i, j) => { const key = j * (nx + 1) + i; let v = idx.get(key); if (v != null) return v; const x = x0 + i * s, z = z0 + j * s, a = attr(x, z);
      v = P.length / 3; idx.set(key, v); P.push(x, a[0] - (sink ? sink(x, z) : 0), z); B.push(...a[1]); E.push(...a[2]); K.push(a[3]); const n = nrmAt(x, z, s); Nn.push(n.x, n.y, n.z); return v; };
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { if (!keep(x0 + (i + 0.5) * s, z0 + (j + 0.5) * s)) continue;
      const a = vert(i, j), b = vert(i + 1, j), c = vert(i, j + 1), d = vert(i + 1, j + 1); I.push(a, c, b, b, c, d); }
    if (!I.length) return null;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(Nn, 3));
    g.setAttribute('aBiome', new THREE.Float32BufferAttribute(B, 4)); g.setAttribute('aExtra', new THREE.Float32BufferAttribute(E, 4)); g.setAttribute('aBank', new THREE.Float32BufferAttribute(K, 1));
    g.setIndex(I); g.computeBoundingSphere(); g.computeBoundingBox(); return g;
  };
  // the country's colours at a world point
  const countryAttr = (x, z) => { const y = WW.h(x, z), b = WW.biomeCountry(x, z); return [y, [0, b.farm, b.barren, b.forest], [0, aoAt(x, z, y), 0, 0], -b.ice]; };
  // ---- each cluster: its designed ground at full detail (the university area at half), in world metres
  const clusterMeshes = [];
  for (const c of CLUSTERS) {
    const T = c.T, mat = matFor(T);
    const designAttr = (x, z) => { // x, z: world; colours from the design point, blended into the country's at the edge
      const qx = x - T[0], qz = z - T[1], y = WW.h(x, z), m = W.masks(qx, qz), d = regionSD(c, qx, qz), w = smoothstep(-2, 25, d);
      const ri = W.riverInfo(qx, qz), wet = smoothstep(ri.width * 0.5 + 6, ri.width * 0.5, ri.d), waterY = ri.d < ri.width * 0.5 + 3 ? ri.level : 0.0;
      const bank = smoothstep(ri.width * 0.5 + 55, ri.width * 0.5 + 8, ri.d) * (1 - m.city) * (1 - m.village) * (1 - Math.min(1, m.mtn * 1.6));
      if (c.id === 'bal') { const b = WW.biomeCountry(x, z); return [y, [0, 0, b.barren, 0], [0, aoAt(x, z, y), 0, 0], 0]; } // the base stands on the desert's own ground
      { const n = nrmAt(x, z, 3), sl = Math.sqrt(Math.max(0, 1 - n.y * n.y)) / Math.max(0.2, n.y); m.farm *= 1 - smoothstep(0.2, 0.4, sl); } // fields only on gentle ground
      if (w >= 1) return [y, [m.city, m.farm, m.barren, m.forest], [m.village, aoAt(x, z, y), wet, waterY], bank];
      const b = WW.biomeCountry(x, z);
      return [y, [m.city * w, lerp(b.farm, m.farm, w), lerp(b.barren, m.barren, w), lerp(b.forest, m.forest, w)], [m.village * w, aoAt(x, z, y), wet * w, waterY], bank * w];
    };
    // the edge strip that lies outside the region (kept so no crack shows) sits a little under the country's ground
    const sinkOut = (x, z) => regionSD(c, x - T[0], z - T[1]) < 0 ? 0.25 : 0;
    const parts = [];
    for (const r of c.rects) { // each rectangle at full detail (cells whose centre lies in this rectangle and in the region)
      const x0 = Math.floor((r[0] - 4) / step) * step, z0 = Math.floor((r[2] - 4) / step) * step, nx = Math.ceil((r[1] + 4 - x0) / step), nz = Math.ceil((r[3] + 4 - z0) / step);
      const mine = (qx, qz) => { const inR = qx >= r[0] - 3 && qx <= r[1] + 3 && qz >= r[2] - 3 && qz <= r[3] + 3; if (!inR) return false;
        const others = c.rects.filter((o) => o !== r && qx >= o[0] && qx <= o[1] && qz >= o[2] && qz <= o[3]); if (others.length && c.rects.indexOf(others[0]) < c.rects.indexOf(r)) return false; // shared cells go to the first rectangle
        return regionSD(c, qx, qz) > -3; };
      const g = piece(x0 + T[0], z0 + T[1], nx, nz, step, (x, z) => mine(x - T[0], z - T[1]), designAttr, sinkOut); if (g) parts.push(g);
    }
    if (c.edu) { // the university area (outside the rectangles) at half the detail
      const s2 = step * 2, x0 = Math.floor((EDU.x0 - 20) / s2) * s2, z0 = Math.floor((EDU.z0 - 20) / s2) * s2, nx = Math.ceil((EDU.x1 + 20 - x0) / s2), nz = Math.ceil((EDU.z1 + 20 - z0) / s2);
      const g = piece(x0 + T[0], z0 + T[1], nx, nz, s2, (x, z) => { const qx = x - T[0], qz = z - T[1]; if (c.rects.some((o) => qx >= o[0] - 3 && qx <= o[1] + 3 && qz >= o[2] - 3 && qz <= o[3] + 3)) return false; return regionSD(c, qx, qz) > -3; }, designAttr, sinkOut);
      if (g) parts.push(g);
    }
    if (!parts.length) continue;
    const mesh = new THREE.Mesh(mergeGeometries(parts), mat); mesh.receiveShadow = true; mesh.castShadow = c.id !== 'kpk' || true; mesh.name = 'terrain-' + c.id; group.add(mesh); clusterMeshes.push(mesh);
  }
  // ---- the country's own ground in tiles of 960 m, each with a near (12 m) and a far (48 m) version ----
  const G4 = WW.grid, TS = 960, tiles = [];
  const countryCell = (x, z) => { const m = designAt(x, z); if (m && m.d > 3) return false; return true; };
  const sinkIn = (x, z) => { const m = designAt(x, z); return m && m.d > 0 ? 1.2 : 0; };
  const seaCell = (x, z, s) => Math.max(WW.hGrid(x - s / 2, z - s / 2), WW.hGrid(x + s / 2, z - s / 2), WW.hGrid(x - s / 2, z + s / 2), WW.hGrid(x + s / 2, z + s / 2)) < -4;
  for (let tz = PAK6.z0; tz < PAK6.z1; tz += TS) for (let tx = PAK6.x0; tx < PAK6.x1; tx += TS) {
    // skip tiles that are all open sea
    let any = false; for (let z = tz; z <= tz + TS && !any; z += 48) for (let x = tx; x <= tx + TS && !any; x += 48) if (WW.hGrid(x, z) > -6) any = true;
    if (!any) continue;
    const lod = new THREE.Group(); lod.levels = []; lod.addLevel = (o, d) => { lod.levels.push({ object: o, distance: d }); lod.add(o); }; let ok = false; // (near and far versions, switched below by the camera's distance to the tile's centre)
    for (const [s, dist] of [[G4.step, 0], [64, 900]]) {
      const attr = s === G4.step ? countryAttr : (x, z) => { const a = countryAttr(x, z), R = WW.riverD(x, z); if (R.d < R.w + s * 0.6 && WW.coastSD(x, z) > 0) a[0] = Math.min(a[0], -1.2); else if (a[0] > 1.5) a[0] -= 1.5; return a; }; // (and the far ground sits a little low, so its long cells never cover the road and the rails) // (far off, the rivers are cut a cell wide so they stay one line)
      const n = Math.round(TS / s), g = piece(tx, tz, n, n, s, (x, z) => countryCell(x, z) && !seaCell(x, z, s), attr, s === G4.step ? sinkIn : null);
      if (!g) continue; ok = true; const m = new THREE.Mesh(g, countryMat); m.receiveShadow = true; m.castShadow = false; m.name = 'terrain-country'; lod.addLevel(m, dist);
    }
    if (ok) { lod.userData.centre = new THREE.Vector3(tx + TS / 2, 0, tz + TS / 2); group.add(lod); tiles.push(lod); }
  }
  // the sea floor under all the open sea
  { const S = 14000, g = new THREE.PlaneGeometry(S, S, 4, 4); g.rotateX(-Math.PI / 2); g.translate((PAK6.x0 + PAK6.x1) / 2, -14.4, (PAK6.z0 + PAK6.z1) / 2);
    const n = g.attributes.position.count; g.setAttribute('aBiome', new THREE.Float32BufferAttribute(new Float32Array(n * 4), 4)); g.setAttribute('aExtra', new THREE.Float32BufferAttribute(new Float32Array(n * 4).fill(1), 4)); g.setAttribute('aBank', new THREE.Float32BufferAttribute(new Float32Array(n), 1));
    const m = new THREE.Mesh(g, countryMat); m.receiveShadow = true; m.name = 'sea-floor'; group.add(m); }
  // the water's depth map over the whole country (10 m a texel)
  const tw = 1024, th = Math.round(tw * (PAK6.z1 - PAK6.z0) / (PAK6.x1 - PAK6.x0)), data = new Uint16Array(tw * th * 4);
  for (let j = 0; j < th; j++) for (let i = 0; i < tw; i++) {
    const x = PAK6.x0 + (i + 0.5) / tw * (PAK6.x1 - PAK6.x0), z = PAK6.z0 + (j + 0.5) / th * (PAK6.z1 - PAK6.z0), o = (j * tw + i) * 4;
    data[o] = THREE.DataUtils.toHalfFloat(WW.h(x, z)); data[o + 3] = THREE.DataUtils.toHalfFloat(1);
  }
  const htex = new THREE.DataTexture(data, tw, th, THREE.RGBAFormat, THREE.HalfFloatType); htex.magFilter = htex.minFilter = THREE.LinearFilter; htex.needsUpdate = true;
  WW.heightTex = htex; WW.heightTexBox = [PAK6.x0, PAK6.z0, PAK6.x1 - PAK6.x0, PAK6.z1 - PAK6.z0];
  // far tiles and clusters are hidden past the haze
  group.userData.update = (cam) => { const p = cam.position; for (const t of tiles) { const d = Math.hypot(t.userData.centre.x - p.x, t.userData.centre.z - p.z); t.visible = d < 3000 + p.y * 2; const near = Math.hypot(d, p.y * 1.5) < 820; t.levels[0].object.visible = near || t.levels.length < 2; if (t.levels[1]) t.levels[1].object.visible = !near; }
    for (const m of clusterMeshes) { m.geometry.boundingSphere || m.geometry.computeBoundingSphere(); const s = m.geometry.boundingSphere; m.visible = s.center.distanceTo(p) < s.radius + 3200 + p.y * 2; } };
  group.userData.tiles = tiles; group.userData.clusters = clusterMeshes;
  return group;
}
