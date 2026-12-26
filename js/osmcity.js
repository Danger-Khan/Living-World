import { asphaltMaterial, roadAlong } from './asphalt.js';
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { patchStandard } from './globals.js';
import { SEAFRONT } from './world.js';

// the colour a wall is plastered or painted: the beiges and creams of Peshawar's streets, with
// the pale yellow, pink, grey, green and blue washes and the odd bare brick between them, each a
// little lighter or darker, so that no two neighbours share one flat colour
const WALL_PAINT = ['#e8dcc8', '#dccbab', '#efe3c4', '#e9d39a', '#e8c4b0', '#d9d9d2', '#c8cfc0', '#c9d3da', '#e2cfc0', '#cdb79a', '#b8735a', '#f1ece0'];
const WALL_W = [6, 6, 4, 3, 3, 3, 2, 2, 3, 3, 1, 3];
function wallTint(r) {
  let k = r() * WALL_W.reduce((a, b) => a + b, 0), i = 0; while (k > WALL_W[i]) k -= WALL_W[i++];
  const c = new THREE.Color(WALL_PAINT[i]); c.multiplyScalar(0.9 + r() * 0.16); r(); // three draws, as before, so the rest of the city is laid out as it was
  return c;
}

// A real piece of Peshawar from OpenStreetMap: streets, lanes and paths at their real widths and
// places, land use, and every mapped building on its real footprint (extruded to a height that
// fits its type). Plots that OpenStreetMap has no buildings on are filled with Blender buildings
// that face the nearest street. Map data (c) OpenStreetMap contributors, ODbL.
const ROAD_W = { primary: 11, primary_link: 7, secondary: 9, tertiary: 7.5, busway: 7, unclassified: 6, residential: 6, living_street: 4.5, service: 3.6, pedestrian: 4, footway: 2, path: 1.8, track: 3 };
const DRIVE = new Set(['primary', 'primary_link', 'secondary', 'tertiary', 'busway', 'unclassified', 'residential', 'living_street', 'service']);
const LAND_COL = { residential: 0xb9ab95, commercial: 0xa9a49c, retail: 0xb0a596, grass: 0x6f8f4a, park: 0x5f8a45, garden: 0x6a9450, wood: 0x3f6334, cemetery: 0x7d8a5e, rail: 0x8a847a, construction: 0xa8946f };
const GREEN = new Set(['grass', 'park', 'garden', 'wood', 'cemetery']);

function clipPoly(pts, R) { // Sutherland-Hodgman against the rectangle
  const edges = [[(p) => p[0] >= R.x0, (a, b) => [R.x0, a[1] + (b[1] - a[1]) * (R.x0 - a[0]) / (b[0] - a[0])]],
    [(p) => p[0] <= R.x1, (a, b) => [R.x1, a[1] + (b[1] - a[1]) * (R.x1 - a[0]) / (b[0] - a[0])]],
    [(p) => p[1] >= R.z0, (a, b) => [a[0] + (b[0] - a[0]) * (R.z0 - a[1]) / (b[1] - a[1]), R.z0]],
    [(p) => p[1] <= R.z1, (a, b) => [a[0] + (b[0] - a[0]) * (R.z1 - a[1]) / (b[1] - a[1]), R.z1]]];
  let out = pts;
  for (const [inside, cut] of edges) {
    const src = out; out = [];
    for (let i = 0; i < src.length; i++) { const a = src[i], b = src[(i + 1) % src.length]; if (inside(b)) { if (!inside(a)) out.push(cut(a, b)); out.push(b); } else if (inside(a)) out.push(cut(a, b)); }
    if (!out.length) break;
  }
  return out;
}
const inRect = (p, R) => p[0] >= R.x0 && p[0] <= R.x1 && p[1] >= R.z0 && p[1] <= R.z1;
function pointInPoly(x, z, P) { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { if ((P[i][1] > z) !== (P[j][1] > z) && x < (P[j][0] - P[i][0]) * (z - P[i][1]) / (P[j][1] - P[i][1]) + P[i][0]) c = !c; } return c; }
const area = (P) => { let a = 0; for (let i = 0, j = P.length - 1; i < P.length; j = i++) a += (P[j][0] + P[i][0]) * (P[j][1] - P[i][1]); return a / 2; };

// pick the part of the downloaded chunk with the most mapped streets and buildings
function bestWindow(osm, w, h) {
  let best = null;
  const segs = []; for (const r of osm.roads) for (let i = 1; i < r.p.length; i++) segs.push([(r.p[i][0] + r.p[i - 1][0]) / 2, (r.p[i][1] + r.p[i - 1][1]) / 2, Math.hypot(r.p[i][0] - r.p[i - 1][0], r.p[i][1] - r.p[i - 1][1])]);
  const blds = osm.buildings.map((b) => [b.p.reduce((s, p) => s + p[0], 0) / b.p.length, b.p.reduce((s, p) => s + p[1], 0) / b.p.length, 40]); // every mapped building counts the same
  const H = osm.half_m;
  for (let ox = -H; ox <= H - w; ox += 10) for (let oz = -H; oz <= H - h; oz += 10) {
    let s = 0;
    for (const g of segs) if (g[0] > ox && g[0] < ox + w && g[1] > oz && g[1] < oz + h) s += g[2];
    for (const b of blds) if (b[0] > ox && b[0] < ox + w && b[1] > oz && b[1] < oz + h) s += b[2];
    if (!best || s > best.s) best = { s, ox, oz };
  }
  return best;
}

const GENERIC_B = { school: 'School', hospital: 'Hospital', mosque: 'Mosque', office: 'Offices', commercial: 'Shops', retail: 'Shops', industrial: 'Workshops', warehouse: 'Warehouse', university: 'College', church: 'Church', temple: 'Temple' };
export function buildOSMCity(osm, o) {
  const { G0, R, keep, r, facadeMats, kitStyle } = o;
  const onLand = o.onLand || (() => true), denseFill = o.fill !== false;
  const w = R.x1 - R.x0, h = R.z1 - R.z0;
  const sc = o.scale || 1; // 1 = real size; a port's long sheds need a smaller scale to fit the waterfront
  const win = o.win || bestWindow(osm, w / sc, h / sc); // o.win: a window chosen by the caller (the university area)
  const SW = o.coast ?? SEAFRONT.walk, rw = o.roadScale || 1, hs = o.heightScale || 1, LC = o.landCol || LAND_COL; // o.coast: Infinity away from the city's sea front
  const T = (p) => [R.x0 + (p[0] - win.ox) * sc, R.z0 + (p[1] - win.oz) * sc];
  const inKeep = (x, z, pad = 0) => keep.some((k) => Math.abs(x - k[0]) < k[2] + pad && Math.abs(z - k[1]) < k[2] + pad);
  const group = new THREE.Group(); group.name = 'osmCity';
  const C = new THREE.Color();
  const colorize = (g, hex) => { const n = g.attributes.position.count, a = new Float32Array(n * 3); C.set(hex); for (let i = 0; i < n; i++) { a[i * 3] = C.r; a[i * 3 + 1] = C.g; a[i * 3 + 2] = C.b; } g.setAttribute('color', new THREE.BufferAttribute(a, 3)); if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n * 2), 2)); if (g.index) return g.toNonIndexed(); return g; };

  // occupancy at 1 m, used to fill empty plots without covering streets or buildings
  const OW = Math.ceil(w), OH = Math.ceil(h), occ = new Uint8Array(OW * OH);
  // 1 = taken for good (streets, buildings, kept places); 2 = a mapped footpath only, which the
  // filler buildings of the packed old city may cover (the alleys between them take its place)
  const mark = (x, z, v = 1) => { const i = Math.floor(x - R.x0), j = Math.floor(z - R.z0); if (i >= 0 && j >= 0 && i < OW && j < OH) { const k = j * OW + i; occ[k] = occ[k] === 1 ? 1 : v; } };
  const isHard = (x, z) => { const i = Math.floor(x - R.x0), j = Math.floor(z - R.z0); return i < 0 || j < 0 || i >= OW || j >= OH || occ[j * OW + i] === 1; };
  const isOcc = (x, z) => { const i = Math.floor(x - R.x0), j = Math.floor(z - R.z0); return i < 0 || j < 0 || i >= OW || j >= OH || occ[j * OW + i] > 0; };
  for (const k of keep) for (let x = k[0] - k[2] - 2; x <= k[0] + k[2] + 2; x++) for (let z = k[1] - k[2] - 2; z <= k[1] + k[2] + 2; z++) mark(x, z);
  const markPoly = (P, pad) => { const xs = P.map((p) => p[0]), zs = P.map((p) => p[1]); for (let x = Math.min(...xs) - pad; x <= Math.max(...xs) + pad; x++) for (let z = Math.min(...zs) - pad; z <= Math.max(...zs) + pad; z++) if (pointInPoly(x, z, P) || P.some((p) => Math.hypot(p[0] - x, p[1] - z) < pad)) mark(x, z); };

  // ---- land use ----
  const land = [];
  for (const a of osm.areas) {
    if (!LC[a.type] || a.p.length < 3) continue;
    let P = clipPoly(a.p.map(T), R); if (P.length < 3) continue;
    if (!P.every((p) => onLand(p[0], p[1]))) continue; // whole area on land, so no slab hangs over the water
    if (area(P) < 0) P = P.reverse();
    const shape = new THREE.Shape(P.map((p) => new THREE.Vector2(p[0], -p[1])));
    const g = new THREE.ShapeGeometry(shape); g.rotateX(-Math.PI / 2); g.translate(0, G0 + 0.015 + (GREEN.has(a.type) ? 0.01 : 0), 0);
    land.push(colorize(g, LC[a.type]));
    if (GREEN.has(a.type)) markPoly(P, 0);
  }

  // ---- streets, lanes and paths ----
  const roads = [], marks = [], drive = [], walk = [], segs = [], driveRib = [];
  const ribbon = (pts, wd, y, hex, list) => {
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1], b = pts[i], dx = b[0] - a[0], dz = b[1] - a[1], L = Math.hypot(dx, dz); if (L < 0.05) continue;
      const g = new THREE.PlaneGeometry(wd, L + wd * 0.5); g.rotateX(-Math.PI / 2); g.rotateY(Math.atan2(dx, dz)); g.translate((a[0] + b[0]) / 2, y, (a[1] + b[1]) / 2);
      list.push(colorize(g, hex));
    }
  };
  const order = ['path', 'footway', 'track', 'pedestrian', 'service', 'living_street', 'unclassified', 'residential', 'busway', 'tertiary', 'primary_link', 'secondary', 'primary'];
  const sorted = osm.roads.filter((x) => ROAD_W[x.type]).sort((a, b) => order.indexOf(a.type) - order.indexOf(b.type));
  for (const rd of sorted) {
    // clip the line to the window, split where it leaves or crosses a kept block
    const pts = rd.p.map(T), parts = []; let cur = [];
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i], ok = inRect(p, R) && !inKeep(p[0], p[1], 2) && onLand(p[0], p[1]);
      if (ok) cur.push(p); else { if (cur.length > 1) parts.push(cur); cur = []; }
    }
    if (cur.length > 1) parts.push(cur);
    const wd = ROAD_W[rd.type] * rw, isDrive = DRIVE.has(rd.type) && rd.type !== 'service' || (rd.type === 'service' && wd >= 3.6);
    const pri = order.indexOf(rd.type);
    for (const P of parts) {
      // resample every 3 m so vehicles and walkers follow the curve
      const fine = [P[0]];
      for (let i = 1; i < P.length; i++) { const a = P[i - 1], b = P[i], L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.ceil(L / 3)); for (let k = 1; k <= n; k++) fine.push([a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n]); }
      const y = G0 + 0.03 + pri * 0.004;
      const foot = !DRIVE.has(rd.type);
      // the coastal strip (coastal road, walkway, green belt, sea wall) is drawn by the seafront and the
      // terrain; mapped streets stop short of it so they never show through the pavement or the grass
      if (fine.some((p) => p[0] > SW - 9 - 1.5 - wd / 2)) { const cut = fine.findIndex((p) => p[0] > SW - 9 - 1.5 - wd / 2); fine.length = Math.max(0, cut); if (fine.length < 2) continue; }
      if (foot) ribbon(fine, wd, y, 0xb8ac98, roads); else driveRib.push({ fine, wd, y }); // streets get the asphalt surface below
      for (const p of fine) for (let x = -wd / 2 - (foot ? 0.6 : 1.6); x <= wd / 2 + (foot ? 0.6 : 1.6); x += 1) { const i0 = fine.indexOf(p), q = fine[Math.min(fine.length - 1, i0 + 1)], pp = fine[Math.max(0, i0 - 1)]; const dx = q[0] - pp[0], dz = q[1] - pp[1], L = Math.hypot(dx, dz) || 1; mark(p[0] + dz / L * x, p[1] - dx / L * x, foot ? 2 : 1); }
      const L3 = fine.map((p) => [p[0], G0 + 0.05, p[1]]);
      if (!foot && fine.length > 12) drive.push({ pts: L3, w: wd, type: rd.type, name: rd.name });
      // footpaths and the edges of streets are where people walk
      for (let i = 1; i < fine.length; i += 3) {
        const a = fine[i - 1], b = fine[i], dx = b[0] - a[0], dz = b[1] - a[1], L = Math.hypot(dx, dz) || 1, off = foot ? 0 : wd / 2 + 1.0;
        walk.push([b[0] + dz / L * off, b[1] - dx / L * off]); if (off) walk.push([b[0] - dz / L * off, b[1] + dx / L * off]);
      }
      if (!foot) for (let i = 1; i < fine.length; i++) segs.push({ a: fine[i - 1], b: fine[i], w: wd, type: rd.type });
    }
  }

  // ---- join dead ends: a street that stops short of another one or the ring road (within 40 m, roughly straight
  // ahead) gets a short link to it when no mapped building stands in the way, so the lanes form
  // loops instead of stopping in the middle of a block ----
  const linkSeg = (p, a, b) => { const dx = b[0] - a[0], dz = b[1] - a[1], L2 = dx * dx + dz * dz || 1, t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dz) / L2)); return [a[0] + dx * t, a[1] + dz * t]; };
  const bPolys = osm.buildings.filter((b) => b.p.length >= 4).map((b) => b.p.map(T));
  const blockedLink = (a, b) => {
    for (let t = 0.08; t <= 0.92; t += 0.06) {
      const x = a[0] + (b[0] - a[0]) * t, z = a[1] + (b[1] - a[1]) * t;
      if (!inRect([x, z], R) || inKeep(x, z, 2) || !onLand(x, z) || x > SW - 12) return true;
      for (const P of bPolys) if (pointInPoly(x, z, P)) return true;
    }
    return false;
  };
  let joinedStreets = 0; const deadEnds = [], gates = [], gateWalls = [];
  for (const D of driveRib.slice()) for (const end of [0, 1]) {
    const f = D.fine; if (f.length < 2) continue;
    const p = end ? f[f.length - 1] : f[0], q = end ? f[f.length - 2] : f[1];
    if (p[0] < R.x0 + 4 || p[0] > R.x1 - 4 || p[1] < R.z0 + 4 || p[1] > R.z1 - 4) continue; // cut off by the map's edge, not a dead end
    let open = true, best = null;
    const ux0 = p[0] - q[0], uz0 = p[1] - q[1], ul = Math.hypot(ux0, uz0) || 1, ux = ux0 / ul, uz = uz0 / ul;
    for (const D2 of driveRib) {
      if (D2 === D) continue;
      for (let i = 1; i < D2.fine.length; i++) {
        const c = linkSeg(p, D2.fine[i - 1], D2.fine[i]), d = Math.hypot(c[0] - p[0], c[1] - p[1]);
        if (d < D2.wd / 2 + D.wd / 2 + 1) { open = false; break; }
        const cos = ((c[0] - p[0]) * ux + (c[1] - p[1]) * uz) / (d || 1);
        if (d < 40 && cos > 0.5 && (!best || d < best.d)) best = { c, d, w: Math.min(D.wd, D2.wd) };
      }
      if (!open) break;
    }
    if (open) for (const [ex, ez] of [[R.x0 - 1, null], [R.x1 + 1, null], [null, R.z0 - 1], [null, R.z1 + 1]]) { // the ring road round the old city
      const c = [ex ?? p[0], ez ?? p[1]], d = Math.hypot(c[0] - p[0], c[1] - p[1]), cos = ((c[0] - p[0]) * ux + (c[1] - p[1]) * uz) / (d || 1);
      if (c[0] > SW - 12 || o.ring === false) continue;
      if (d < 40 && cos > 0.5 && (!best || d < best.d)) best = { c, d, w: D.wd, edge: true };
    }
    if (!open) continue;
    if (!best || blockedLink(p, best.edge ? [p[0] + (best.c[0] - p[0]) * 0.97, p[1] + (best.c[1] - p[1]) * 0.97] : best.c)) { deadEnds.push({ p, ux, uz, D }); continue; }
    const n = Math.max(2, Math.ceil(best.d / 2)), fine = [];
    for (let i = 0; i <= n; i++) fine.push([p[0] + (best.c[0] - p[0]) * i / n, p[1] + (best.c[1] - p[1]) * i / n]);
    driveRib.push({ fine, wd: best.w, y: D.y });
    const ldx = best.c[0] - p[0], ldz = best.c[1] - p[1], LL = Math.hypot(ldx, ldz) || 1;
    for (const c of fine) for (let x = -best.w / 2 - 1.6; x <= best.w / 2 + 1.6; x += 1) mark(c[0] + ldz / LL * x, c[1] - ldx / LL * x);
    for (let i = 1; i < fine.length; i++) segs.push({ a: fine[i - 1], b: fine[i], w: best.w, type: 'residential' });
    for (const c of fine) { walk.push([c[0] + ldz / LL * (best.w / 2 + 1), c[1] - ldx / LL * (best.w / 2 + 1)]); }
    joinedStreets++;
  }
  // a street that still stops short ends at a yard with a steel gate (a compound or a parking yard),
  // or, where a building stands right behind, at a gate across its own end
  const gateCol = [0x2f5f3f, 0x34508a, 0x6a6f74, 0x7a3a2a];
  for (const E of deadEnds) {
    const { p, ux, uz, D } = E, nx = -uz, nz = ux, yw = D.wd + 3, yl = 9;
    let end = p, yard = false;
    const q = [p[0] + ux * yl, p[1] + uz * yl];
    if (!blockedLink(p, q) && [-1, 1].every((k) => !blockedLink([p[0] + nx * yw / 2 * k, p[1] + nz * yw / 2 * k], [q[0] + nx * yw / 2 * k, q[1] + nz * yw / 2 * k]))) {
      driveRib.push({ fine: [p, [p[0] + ux * yl / 2, p[1] + uz * yl / 2], q], wd: yw, y: D.y + 0.002 }); // the yard, paved like the street
      for (let a = -yw / 2 - 1; a <= yw / 2 + 1; a += 1) for (let b = 0; b <= yl + 1; b += 1) mark(p[0] + ux * b + nx * a, p[1] + uz * b + nz * a);
      end = q; yard = true;
    }
    const gw = yard ? yw : D.wd + 1, col = gateCol[Math.floor(r() * gateCol.length)];
    for (const k of [-1, 1]) { const post = new THREE.BoxGeometry(0.45, 2.6, 0.45); post.translate(end[0] + nx * gw / 2 * k, G0 + 1.3, end[1] + nz * gw / 2 * k); gates.push(colorize(post.toNonIndexed(), 0xb9b2a6)); }
    const panel = new THREE.BoxGeometry(gw - 0.5, 2.0, 0.08); panel.rotateY(Math.atan2(nx, nz) + Math.PI / 2); panel.translate(end[0], G0 + 1.1, end[1]);
    gates.push(colorize(panel.toNonIndexed(), col));
    const hx = nx * gw / 2, hz = nz * gw / 2, tx = ux * 0.2, tz = uz * 0.2;
    gateWalls.push([[end[0] - hx - tx, end[1] - hz - tz], [end[0] + hx - tx, end[1] + hz - tz], [end[0] + hx + tx, end[1] + hz + tz], [end[0] - hx + tx, end[1] - hz + tz]]);
  }

  // ---- mapped buildings on their real footprints ----
  const facade = { apartment: [], house: [], office: [] }, roofs = [], polys = [], footprints = [], labels = [];
  const places = { markets: [], residential: [], offices: [], schools: [] };
  for (const P of gateWalls) polys.push({ p: P, h: 2.6 }); // nobody walks through a shut gate
  const H_BY = { house: [2, 3], residential: [2, 3], apartments: [5, 8], commercial: [3, 5], retail: [2, 4], hospital: [4, 6], school: [2, 3], yes: [2, 4] };
  let mapped = 0;
  // Buildings chosen from the map's own tags: a mapped point of interest (mosque, shop, bank,
  // restaurant, cinema, clinic...) picks an OpenSCAD model; inside a mapped building that model
  // takes the building's place, sized to its footprint; on open ground it is built at the point.
  const MODEL_FOR = { place_of_worship: 'mosque', shop: 'shop', marketplace: 'market_stall', restaurant: 'restaurant', bank: 'bank', atm: 'bank', bureau_de_change: 'bank',
    cinema: 'cinema', theatre: 'cinema', doctors: 'hospital', laboratory: 'hospital', clinic: 'hospital', hospital: 'hospital', school: 'school', police: 'police_station', fire_station: 'fire_station', fuel: 'fuel_station' };
  const TYPE_MODEL = { hospital: 'hospital', school: 'school' };
  const poi = (osm.places || []).map((p) => { const [x, z] = T([p.x, p.z]); return { x, z, model: MODEL_FOR[p.amenity], amenity: p.amenity, name: p.name, used: false }; }).filter((p) => p.model && inRect([p.x, p.z], R));
  const facilities = [];
  const obb = (P) => { // footprint's long side direction and its length and depth
    let best = 0, ang = 0; for (let i = 0; i < P.length; i++) { const a = P[i], c = P[(i + 1) % P.length], L = Math.hypot(c[0] - a[0], c[1] - a[1]); if (L > best) { best = L; ang = Math.atan2(c[0] - a[0], c[1] - a[1]); } }
    const ux = Math.sin(ang), uz = Math.cos(ang); let a0 = 1e9, a1 = -1e9, b0 = 1e9, b1 = -1e9;
    for (const p of P) { const a = p[0] * ux + p[1] * uz, b = -p[0] * uz + p[1] * ux; a0 = Math.min(a0, a); a1 = Math.max(a1, a); b0 = Math.min(b0, b); b1 = Math.max(b1, b); }
    const am = (a0 + a1) / 2, bm = (b0 + b1) / 2;
    return { x: am * ux - bm * uz, z: am * uz + bm * ux, len: a1 - a0, dep: b1 - b0, ry: ang + Math.PI / 2 };
  };
  // the coastal road (9 m, just inland of the promenade walkway) is drawn by the terrain, not by the
  // map data, so block it here or mapped and filler buildings would stand on it
  const COAST_X0 = SW - 9 - 1.5;
  if (COAST_X0 < R.x1) for (let z = R.z0; z < R.z1; z += 1) for (let x = COAST_X0; x < R.x1 + 2; x += 1) mark(x, z);
  for (const b of osm.buildings) {
    if (b.type === 'no' || b.p.length < 4) continue;
    let P = b.p.map(T); if (Math.hypot(P[0][0] - P[P.length - 1][0], P[0][1] - P[P.length - 1][1]) < 0.01) P = P.slice(0, -1);
    if (!P.every((p) => inRect(p, R) && onLand(p[0], p[1])) || P.some((p) => inKeep(p[0], p[1], 1))) continue;
    if (P.some((p) => p[0] > COAST_X0)) continue; // keep the 9 m coastal road behind the promenade clear
    { // a street running through the outline (a mapped alley or driveway under an arch): leave the plot open
      const xs0 = Math.min(...P.map((p) => p[0])), xs1 = Math.max(...P.map((p) => p[0])), zs0 = Math.min(...P.map((p) => p[1])), zs1 = Math.max(...P.map((p) => p[1]));
      const edgeD = (x, z) => { let d = 1e9; for (let i = 0; i < P.length; i++) { const A = P[i], B = P[(i + 1) % P.length], dx = B[0] - A[0], dz = B[1] - A[1], L = dx * dx + dz * dz || 1, t = Math.max(0, Math.min(1, ((x - A[0]) * dx + (z - A[1]) * dz) / L)); d = Math.min(d, Math.hypot(A[0] + dx * t - x, A[1] + dz * t - z)); } return d; };
      if (segs.some((S) => { const m = [(S.a[0] + S.b[0]) / 2, (S.a[1] + S.b[1]) / 2], hw = S.w / 2; return [S.a, m].some((q) => q[0] > xs0 - hw && q[0] < xs1 + hw && q[1] > zs0 - hw && q[1] < zs1 + hw && (pointInPoly(q[0], q[1], P) || edgeD(q[0], q[1]) < hw - 0.3)); })) continue;
    }
    if (area(P) < 0) P = P.reverse(); if (Math.abs(area(P)) < (o.minArea ?? 12)) continue;
    { // a tagged point inside, or the building's own type, picks a model for it
      const hit = o.models === false ? null : poi.find((q) => !q.used && pointInPoly(q.x, q.z, P));
      const model = o.models === false ? null : hit ? hit.model : TYPE_MODEL[b.type]; // o.models false: every building on its own outline, no shared models
      if (model) {
        if (hit) hit.used = true;
        const o = obb(P);
        facilities.push({ name: model, x: o.x, z: o.z, ry: o.ry, fitW: o.len, fitD: o.dep, label: (hit && hit.name) || b.name || '' });
        markPoly(P, 1.5); polys.push({ p: P, h: 9 }); mapped++;
        continue;
      }
    }
    const range = H_BY[b.type] || H_BY.yes, floors = b.levels || (range[0] + Math.floor(r() * (range[1] - range[0] + 1)));
    const fh = b.type === 'house' ? 3.1 : 3.4, ht = (b.height ? parseFloat(b.height) || floors * fh : floors * fh) * hs;
    const style = b.type === 'house' ? 'house' : b.type === 'hospital' || b.type === 'apartments' ? 'apartment' : 'apartment';
    const tint = wallTint(r);
    // walls: one quad per edge, textured with the same facades as the rest of the city (32 x 28 m per repeat)
    const pos = [], uv = []; let u = r() * 32; const v0 = Math.floor(r() * 8) / 8;
    for (let i = 0; i < P.length; i++) {
      const a = P[i], c = P[(i + 1) % P.length], L = Math.hypot(c[0] - a[0], c[1] - a[1]);
      pos.push(a[0], G0 - 0.2, a[1], c[0], G0 - 0.2, c[1], c[0], G0 + ht, c[1], a[0], G0 - 0.2, a[1], c[0], G0 + ht, c[1], a[0], G0 + ht, a[1]);
      const ua = u / 32, ub = (u + L) / 32, vb = v0 + ht / 28;
      uv.push(ua, v0, ub, v0, ub, vb, ua, v0, ub, vb, ua, vb); u += L;
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.computeVertexNormals();
    facade[style].push(colorize(g, tint.getHex()));
    const shape = new THREE.Shape(P.map((p) => new THREE.Vector2(p[0], -p[1])));
    const roof = new THREE.ShapeGeometry(shape); roof.rotateX(-Math.PI / 2); roof.translate(0, G0 + ht, 0); roofs.push(colorize(roof, new THREE.Color().setHSL(0.07 + r() * 0.05, 0.12 + r() * 0.14, 0.42 + r() * 0.16).getHex())); // each roof its own weathered concrete, darker than the street so the packed blocks read from above
    // parapet round the roof
    for (let i = 0; i < P.length; i++) { const a = P[i], c = P[(i + 1) % P.length], L = Math.hypot(c[0] - a[0], c[1] - a[1]); const pg = new THREE.BoxGeometry(0.25, 0.9, L); pg.rotateY(Math.atan2(c[0] - a[0], c[1] - a[1])); pg.translate((a[0] + c[0]) / 2, G0 + ht + 0.45, (a[1] + c[1]) / 2); roofs.push(colorize(pg, 0x9a948a)); }
    markPoly(P, 1.5);
    const xs = P.map((p) => p[0]), zs = P.map((p) => p[1]);
    footprints.push([(Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...zs) + Math.max(...zs)) / 2, (Math.max(...xs) - Math.min(...xs)) / 2, (Math.max(...zs) - Math.min(...zs)) / 2, -1]);
    polys.push({ p: P, h: ht + 1 });
    const cx = xs.reduce((s, x) => s + x, 0) / xs.length, cz = zs.reduce((s, z) => s + z, 0) / zs.length;
    if (b.type === 'house') places.residential.push([cx, cz]); else if (b.type === 'school') places.schools.push([cx, cz]); else places.offices.push([cx, cz]);
    // skip placeholder names some mappers left (house_12, single letters)
    if (b.name && b.type !== 'house' && /^[\x20-\x7E]{4,}$/.test(b.name) && !/^house_\d+$/i.test(b.name) && labels.length < 10) labels.push({ name: GENERIC_B[b.type] || 'Landmark', x: cx, y: 0, z: cz, kind: b.type === 'hospital' ? 'service' : 'landmark' }); // the view shows a general name, never the real one
    mapped++;
  }

  // ---- named places (shown under general names) ----
  const KIND = { marketplace: 'market', place_of_worship: 'landmark', cinema: 'landmark', theatre: 'landmark', bank: 'service', restaurant: 'market', shop: 'market', school: 'education', hospital: 'service', police: 'service', fire_station: 'service', fuel: 'service' };
  const seen = new Set();
  const GENERIC_P = { marketplace: 'Market', place_of_worship: 'Mosque', cinema: 'Cinema', theatre: 'Theatre', bank: 'Bank', restaurant: 'Restaurant', shop: 'Shop', school: 'School', hospital: 'Hospital', police: 'Police station', fire_station: 'Fire station', fuel: 'Gas station' };
  for (const p of osm.places) {
    const [x, z] = T([p.x, p.z]); if (!inRect([x, z], R)) continue;
    if (p.amenity === 'marketplace' || p.amenity === 'shop' || p.amenity === 'restaurant') places.markets.push({ x, z });
    if (p.name && KIND[p.amenity] && !seen.has(p.name) && /^[\x20-\x7E]{4,}$/.test(p.name) && labels.length < 14) { seen.add(p.name); labels.push({ name: GENERIC_P[p.amenity] || 'Shop', x, y: 0, z, kind: KIND[p.amenity] }); }
  }

  // ---- fill unmapped plots along the streets with Blender buildings facing the street ----
  const fill = [];
  const fits = (cx, cz, ry, fw, fd) => {
    const c = Math.cos(ry), s = Math.sin(ry);
    for (let a = -fw / 2; a <= fw / 2; a += 1) for (let b = -fd / 2; b <= fd / 2; b += 1) if (isOcc(cx + a * c + b * s, cz - a * s + b * c)) return false;
    return true;
  };
  // the same, but a mapped footpath may be covered; another filler (3) may not
  const fitsSoft = (cx, cz, ry, fw, fd) => {
    const c = Math.cos(ry), s = Math.sin(ry);
    for (let a = -fw / 2; a <= fw / 2; a += 1) for (let b = -fd / 2; b <= fd / 2; b += 1) { const x = cx + a * c + b * s, z = cz - a * s + b * c; if (isHard(x, z) || occ[Math.floor(z - R.z0) * OW + Math.floor(x - R.x0)] === 3) return false; }
    return true;
  };
  // tagged points on open ground: build the model there, facing the nearest street, if it fits
  const SIZE = { mosque: [19, 21], shop: [7, 10], market_stall: [4, 3], restaurant: [10, 12], bank: [13, 13], cinema: [15, 21], hospital: [23, 16], school: [21, 13], police_station: [15, 13], fire_station: [17, 14], fuel_station: [15, 17] };
  for (const q of poi) {
    if (q.used || o.models === false) continue;
    let ry = 0, bd = 1e9; for (const S of segs) { if (!S.a) continue; const mx = (S.a[0] + S.b[0]) / 2, mz = (S.a[1] + S.b[1]) / 2, d = Math.hypot(mx - q.x, mz - q.z); if (d < bd) { bd = d; ry = Math.atan2(mx - q.x, mz - q.z); } }
    const [fw, fd] = SIZE[q.model] || [8, 8];
    const sc = q.model === 'hospital' && (q.amenity === 'doctors' || q.amenity === 'laboratory') ? 0.55 : 1;
    if (!fits(q.x, q.z, ry, fw * sc, fd * sc)) continue;
    q.used = true;
    facilities.push({ name: q.model, x: q.x, z: q.z, ry, s: sc, label: q.name || '' });
    const c = Math.cos(ry), sn = Math.sin(ry), hw = fw * sc / 2, hd = fd * sc / 2;
    const rect = [[-hw, -hd], [hw, -hd], [hw, hd], [-hw, hd]].map(([a, b]) => [q.x + a * c + b * sn, q.z - a * sn + b * c]);
    markPoly(rect, 0.5); polys.push({ p: rect, h: 9 });
  }
  segs.sort((a, b) => b.w - a.w);
  // underground car parks: a ramp running down off a street into a lit basement deck (the deck itself
  // lies under the buildings; only the ramp opening is cut out of the ground). Up to two, far apart.
  const parking = [];
  for (const S of segs) {
    if (parking.length >= 2 || S.w < 4 || o.parking === false) continue;
    const dx = S.b[0] - S.a[0], dz = S.b[1] - S.a[1], L = Math.hypot(dx, dz); if (L < 0.5) continue;
    const ux = dx / L, uz = dz / L, mx = (S.a[0] + S.b[0]) / 2, mz = (S.a[1] + S.b[1]) / 2;
    if (parking.length < 2) for (const side of [1, -1]) {
      const nx = -uz * side, nz = ux * side, off = S.w / 2 + 1.6 + 8; // pavement, then the 16 m ramp
      const cx = mx + nx * off, cz = mz + nz * off, ry = Math.atan2(nx, nz); // ry: the way down, away from the street
      if (parking.some((q) => Math.hypot(q.x - cx, q.z - cz) < 70)) continue;
      // the ramp (6 x 17 m) and room for the deck beyond it must be open ground or plain filler space
      if (!fits(cx, cz, ry, 7, 17)) continue;
      parking.push({ x: cx, z: cz, ry, mouthX: mx + nx * (S.w / 2 + 1.6), mouthZ: mz + nz * (S.w / 2 + 1.6) });
      const c = Math.cos(ry), sn = Math.sin(ry);
      for (let a2 = -3.5; a2 <= 3.5; a2 += 0.5) for (let b2 = -8.5; b2 <= 8.5; b2 += 0.5) mark(cx + a2 * c + b2 * sn, cz - a2 * sn + b2 * c);
      break;
    }
  }
  // ---- joined rows along the streets: two to five storeys standing wall to wall, a shop on the
  // ground floor, an alley every few buildings. Each building is only its outer walls and roof,
  // merged with the mapped buildings, so a whole street front costs a handful of triangles ----
  const shopOpen = [], shopSolid = []; let rowBuildings = 0;
  const quadW = (a, c, y0, y1, u0, list, tint, v0) => { // a wall from a to c, facing out to the right of a->c
    const L = Math.hypot(c[0] - a[0], c[1] - a[1]), g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([a[0], y0, a[1], c[0], y0, c[1], c[0], y1, c[1], a[0], y0, a[1], c[0], y1, c[1], a[0], y1, a[1]], 3));
    const ua = u0 / 32, ub = (u0 + L) / 32, va = v0 + (y0 - G0) / 28, vb = v0 + (y1 - G0) / 28;
    g.setAttribute('uv', new THREE.Float32BufferAttribute([ua, va, ub, va, ub, vb, ua, va, ub, vb, ua, vb], 2)); g.computeVertexNormals();
    list.push(colorize(g, tint)); return L;
  };
  const freeRow = (cx, cz, ry, fw, fd) => { // the sides may touch the neighbour; nothing else may be there
    const c = Math.cos(ry), sn = Math.sin(ry);
    for (let a = -fw / 2 + 0.6; a <= fw / 2 - 0.6; a += 0.8) for (let b = -fd / 2 + 0.4; b <= fd / 2; b += 0.8) {
      const x = cx + a * c + b * sn, z = cz - a * sn + b * c;
      if (isHard(x, z)) { { const W2 = (globalThis.__rowWhy ||= {}), k2 = x < R.x0 || x >= R.x1 || z < R.z0 || z >= R.z1 ? "edge" : "hard"; W2[k2] = (W2[k2] || 0) + 1; } return false; } if (occ[Math.floor(z - R.z0) * OW + Math.floor(x - R.x0)] === 3) { (globalThis.__rowWhy ||= {}).fill = (globalThis.__rowWhy.fill || 0) + 1; return false; } if (inKeep(x, z, 3)) { (globalThis.__rowWhy ||= {}).keep = (globalThis.__rowWhy.keep || 0) + 1; return false; } if (x > SEAFRONT.walk - 12) return false;
    }
    return true;
  };
  const SHOP_COL = [0xb8452f, 0x2f6fb0, 0x3f8f4a, 0xd59a2a, 0x7a3f8f, 0x2a8f8a];
  // one building of a row or a back lot: outer walls and a flat roof, merged with the mapped ones;
  // with a shop, an open lit front or a shutter on the ground floor and an awning over it
  const boxHouse = (cx, cz, ry, fw, fd, shop, floorsMin = 2, floorsMax = 5) => {
    const c = Math.cos(ry), sn = Math.sin(ry), hw = fw / 2, hd = fd / 2, nx = sn, nz = c; // +z local, the front
    for (let a = -hw; a <= hw; a += 0.5) for (let b = -hd; b <= hd; b += 0.5) { const ii = Math.floor(cx + a * c + b * sn - R.x0), jj = Math.floor(cz - a * sn + b * c - R.z0); if (ii >= 0 && jj >= 0 && ii < OW && jj < OH && occ[jj * OW + ii] !== 1) occ[jj * OW + ii] = 3; }
    const P = [[-hw, hd], [hw, hd], [hw, -hd], [-hw, -hd]].map(([a, b]) => [cx + a * c + b * sn, cz - a * sn + b * c]); // front-left, front-right, back-right, back-left
    const floors = floorsMin + Math.floor(r() * (floorsMax - floorsMin + 1)), ht = floors * 3.2, style = floors >= 4 ? 'apartment' : 'house';
    const tint = wallTint(r).getHex(), v0 = Math.floor(r() * 8) / 8;
    // outer walls only, wound so each faces out; the walls shared with a neighbour are left out
    let u = r() * 32;
    u += quadW(P[0], P[1], G0 - 0.2, G0 + ht, u, facade[style], tint, v0); // front, facing the street
    u += quadW(P[2], P[3], G0 - 0.2, G0 + ht, u, facade[style], tint, v0); // back
    // the sides show above a lower neighbour and at the ends of a row, so keep them (cheap: 2 triangles each)
    quadW(P[3], P[0], G0 - 0.2, G0 + ht, u, facade[style], tint, v0); quadW(P[1], P[2], G0 - 0.2, G0 + ht, u + fd, facade[style], tint, v0);
    const shape = new THREE.Shape(P.map((p) => new THREE.Vector2(p[0], -p[1])));
    const roof = new THREE.ShapeGeometry(shape); roof.rotateX(-Math.PI / 2); roof.translate(0, G0 + ht, 0);
    roofs.push(colorize(roof, new THREE.Color().setHSL(0.07 + r() * 0.05, 0.1 + r() * 0.12, 0.42 + r() * 0.16).getHex()));
    // the shop on the ground floor: an open lit front or a rolled-down shutter, and a coloured awning
    const fo = 0.04, fx0 = [P[0][0] + nx * fo, P[0][1] + nz * fo], fx1 = [P[1][0] + nx * fo, P[1][1] + nz * fo];
    const inset = 0.5 / fw, A = [fx0[0] + (fx1[0] - fx0[0]) * inset, fx0[1] + (fx1[1] - fx0[1]) * inset], B = [fx1[0] - (fx1[0] - fx0[0]) * inset, fx1[1] - (fx1[1] - fx0[1]) * inset];
    if (shop) {
    const open = r() < 0.7;
    quadW(A, B, G0, G0 + 2.7, 0, open ? shopOpen : shopSolid, open ? 0xffd9a0 : 0x8f969c, 0);
    const aw = new THREE.BoxGeometry(fw - 0.6, 0.12, 1.3); aw.rotateX(-0.25); aw.rotateY(ry); aw.translate((A[0] + B[0]) / 2 + nx * 0.6, G0 + 3.0, (A[1] + B[1]) / 2 + nz * 0.6);
    shopSolid.push(colorize(aw.toNonIndexed(), SHOP_COL[Math.floor(r() * SHOP_COL.length)]));
    }
    polys.push({ p: P, h: ht + 1 }); footprints.push([cx, cz, Math.max(hw, hd), Math.max(hw, hd), -1]);
    if (style === 'house') places.residential.push([cx, cz]); else places.markets.push([cx, cz]);
  };
  if (denseFill) for (const D of driveRib) {
    const f = D.fine; if (f.length < 3) continue;
    for (const side of [1, -1]) {
      let s = 1 + r() * 2, run = 0; // distance along the street; buildings since the last alley
      const total = f.reduce((acc, p, i) => i ? acc + Math.hypot(p[0] - f[i - 1][0], p[1] - f[i - 1][1]) : 0, 0);
      const at = (d) => { let acc = 0; for (let i = 1; i < f.length; i++) { const L = Math.hypot(f[i][0] - f[i - 1][0], f[i][1] - f[i - 1][1]); if (acc + L >= d || i === f.length - 1) { const t = L ? Math.min(1, (d - acc) / L) : 0; return [f[i - 1][0] + (f[i][0] - f[i - 1][0]) * t, f[i - 1][1] + (f[i][1] - f[i - 1][1]) * t, (f[i][0] - f[i - 1][0]) / (L || 1), (f[i][1] - f[i - 1][1]) / (L || 1)]; } acc += L; } return [f[0][0], f[0][1], 1, 0]; };
      while (s < total - 4) {
        const fw = 6 + r() * 4; let fd = 0, cx = 0, cz = 0, ry = 0;
        const [px, pz, ux, uz] = at(s + fw / 2), nx = uz * side, nz = -ux * side;
        for (const d0 of [9 + r() * 5, 7, 5]) { // as deep as the plot allows: a shallow shop-house where a building stands behind
          const off = D.wd / 2 + 2.4 + d0 / 2; // past the pavement
          const x0 = px + nx * off, z0 = pz + nz * off, r0 = Math.atan2(-nx, -nz); // front (+z local) faces the street
          if (freeRow(x0, z0, r0, fw, d0)) { fd = d0; cx = x0; cz = z0; ry = r0; break; }
        }
        if (!fd) { s += 2; run = 0; continue; }
        boxHouse(cx, cz, ry, fw, fd, true);
        rowBuildings++; run++; s += fw;
        if (run >= 4 + Math.floor(r() * 3)) { s += 2.2; run = 0; } // an alley between the houses
      }
    }
  }
  if (denseFill) for (const S of segs) {
    const dx = S.b[0] - S.a[0], dz = S.b[1] - S.a[1], L = Math.hypot(dx, dz); if (L < 0.5) continue;
    const ux = dx / L, uz = dz / L;
    for (const side of [1, -1]) {
      const nx = uz * side, nz = -ux * side; // outward from the street
      const fw = 9 + r() * 7, fd = 10 + r() * 7, off = S.w / 2 + 1.8 + fd / 2;
      const t = r(); const cx = S.a[0] + dx * t + nx * off, cz = S.a[1] + dz * t + nz * off;
      const ry = Math.atan2(-nx, -nz); // the building's front (+z) faces the street
      if (!fits(cx, cz, ry, fw + 1, fd + 1)) continue;
      const c = Math.cos(ry), s = Math.sin(ry);
      for (let a = -fw / 2 - 0.5; a <= fw / 2 + 0.5; a += 1) for (let b = -fd / 2 - 0.5; b <= fd / 2 + 0.5; b += 1) mark(cx + a * c + b * s, cz - a * s + b * c);
      const big = S.w >= 7.5, style = kitStyle(cx, cz, big);
      fill.push({ style, x: cx, z: cz, w: fw, d: fd, ry, h: style === 'house' ? 6.4 + Math.floor(r() * 2) * 3.2 : big ? 16 + r() * 20 : 10 + r() * 12 });
    }
  }

  // the old city is packed tight: fill what is left between the streets too, each building lined up
  // with the nearest street, leaving narrow lanes between them
  const nearestDir = (x, z) => { let best = 1e9, ang = 0; for (const S of segs) { const dx = S.b[0] - S.a[0], dz = S.b[1] - S.a[1], L2 = dx * dx + dz * dz || 1; const t = Math.max(0, Math.min(1, ((x - S.a[0]) * dx + (z - S.a[1]) * dz) / L2)); const d = Math.hypot(S.a[0] + dx * t - x, S.a[1] + dz * t - z); if (d < best) { best = d; ang = Math.atan2(dx, dz); } } return [ang, best]; };
  // (a 3 m search grid and 0.8 m between buildings, so the old city reads as packed close with
  // narrow lanes; a second pass of small fillers was tried and cost 13% more triangles over the
  // city, so it was left out)
  if (denseFill) for (const [step, lo, hi, pad] of [[3, 6, 11, 0.15], [2, 4, 6.5, 0.1]]) for (let z = R.z0 + 3; z < R.z1 - 3; z += step) for (let x = R.x0 + 3; x < R.x1 - 3; x += step) {
    if (isHard(x, z) || occ[Math.floor(z - R.z0) * OW + Math.floor(x - R.x0)] === 3) continue;
    const [ang] = nearestDir(x, z), fw = lo + r() * (hi - lo), fd = lo + r() * (hi - lo);
    if (!fitsSoft(x, z, ang, fw + pad * 2, fd + pad * 2)) continue;
    const c = Math.cos(ang), s2 = Math.sin(ang);
    for (let a = -fw / 2 - pad; a <= fw / 2 + pad; a += 0.5) for (let b = -fd / 2 - pad; b <= fd / 2 + pad; b += 0.5) { const ii = Math.floor(x + a * c + b * s2 - R.x0), jj = Math.floor(z - a * s2 + b * c - R.z0); if (ii >= 0 && jj >= 0 && ii < OW && jj < OH && occ[jj * OW + ii] !== 1) occ[jj * OW + ii] = 3; }
    boxHouse(x, z, ang + (r() < 0.5 ? 0 : Math.PI), fw, fd, false, 2, 3); // a house behind the street front, wall to wall with its neighbours
  }

  // ---- asphalt streets: each piece carries its place along and across the street, and the
  // markings fade out where streets meet, so lines never cross at a junction ----
  const asphaltGeos = [];
  {
    const grid = new Map(), key = (x, z) => Math.floor(x / 8) + ',' + Math.floor(z / 8);
    driveRib.forEach((d, k) => d.fine.forEach((p) => { const kk = key(p[0], p[1]); if (!grid.has(kk)) grid.set(kk, []); grid.get(kk).push([p[0], p[1], k, d.wd]); }));
    driveRib.forEach((d, k) => {
      const junction = (x, z) => { const gx = Math.floor(x / 8), gz = Math.floor(z / 8);
        for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) for (const q of grid.get((gx + i) + ',' + (gz + j)) || []) if (q[2] !== k && Math.hypot(q[0] - x, q[1] - z) < (q[3] + d.wd) / 2 + 1.5) return true;
        return false; };
      const { along, mark } = roadAlong(d.fine, d.wd, junction);
      for (let i = 1; i < d.fine.length; i++) {
        const a = d.fine[i - 1], b = d.fine[i], dx = b[0] - a[0], dz = b[1] - a[1], L = Math.hypot(dx, dz); if (L < 0.05) continue;
        const g = new THREE.PlaneGeometry(d.wd, L + d.wd * 0.5), p = g.attributes.position, ar = new Float32Array(p.count * 4), mid = (along[i - 1] + along[i]) / 2;
        for (let v = 0; v < p.count; v++) { const lx = p.getX(v), ly = p.getY(v); ar.set([lx, mid - ly, d.wd / 2, ly > 0 ? mark[i - 1] : mark[i]], v * 4); }
        g.setAttribute('aRoad', new THREE.BufferAttribute(ar, 4)); g.deleteAttribute('uv');
        g.rotateX(-Math.PI / 2); g.rotateY(Math.atan2(dx, dz)); g.translate((a[0] + b[0]) / 2, d.y, (a[1] + b[1]) / 2);
        asphaltGeos.push(g);
      }
      // round joints at bends and round ends, so streets have no hard square corners or cut-off
      // stubs; drawn a little below the strips so they only fill the gaps, with no lines on them
      const F = d.fine, last = F.length - 1;
      for (let i = 0; i <= last; i++) {
        let need = i === 0 || i === last;
        if (!need) { const a = F[i - 1], b = F[i], c = F[i + 1]; const a1 = Math.atan2(b[0] - a[0], b[1] - a[1]), a2 = Math.atan2(c[0] - b[0], c[1] - b[1]); let da = Math.abs(a2 - a1); if (da > Math.PI) da = 2 * Math.PI - da; need = da > 0.25; }
        if (!need) continue;
        const g = new THREE.CircleGeometry(d.wd / 2, 14); g.deleteAttribute('uv'); const p = g.attributes.position, ar = new Float32Array(p.count * 4);
        for (let v = 0; v < p.count; v++) ar.set([p.getX(v), along[i], d.wd / 2, 0], v * 4);
        g.setAttribute('aRoad', new THREE.BufferAttribute(ar, 4)); g.rotateX(-Math.PI / 2); g.translate(F[i][0], d.y - 0.004, F[i][1]);
        asphaltGeos.push(g);
      }
    });
  }
  // ---- meshes ----
  const flat = patchStandard(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 }), { wet: 1 });
  if (land.length) { const m = new THREE.Mesh(mergeGeometries(land), flat); m.receiveShadow = true; group.add(m); }
  const roadMat = patchStandard(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75 }), { wet: 1 });
  if (roads.length) { const m = new THREE.Mesh(mergeGeometries(roads), roadMat); m.receiveShadow = true; group.add(m); }
  if (asphaltGeos.length) { const m = new THREE.Mesh(mergeGeometries(asphaltGeos), asphaltMaterial()); m.receiveShadow = true; m.name = 'asphalt'; group.add(m); }
  if (marks.length) { const m = new THREE.Mesh(mergeGeometries(marks), flat); group.add(m); }
  for (const k in facade) if (facade[k].length) { const m = new THREE.Mesh(mergeGeometries(facade[k]), facadeMats[k]); m.castShadow = m.receiveShadow = true; group.add(m); }
  if (roofs.length) { const m = new THREE.Mesh(mergeGeometries(roofs), flat); m.castShadow = m.receiveShadow = true; group.add(m); }
  if (gates.length) { const m = new THREE.Mesh(mergeGeometries(gates.map((g) => { g.deleteAttribute('uv'); return g; })), flat); m.castShadow = m.receiveShadow = true; m.name = 'streetGates'; group.add(m); }
  // shop fronts on the joined rows: the open ones glow warm in the evening (see city.js setNight)
  const shopMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, emissive: 0xffb060, emissiveIntensity: 0 });
  const clean = (g) => { const n = g.index ? g.toNonIndexed() : g; if (n.attributes.uv) n.deleteAttribute('uv'); return n; };
  if (shopOpen.length) { const m = new THREE.Mesh(mergeGeometries(shopOpen.map(clean)), shopMat); m.receiveShadow = true; m.name = 'rowShopsOpen'; group.add(m); }
  if (shopSolid.length) { const m = new THREE.Mesh(mergeGeometries(shopSolid.map(clean)), flat); m.castShadow = m.receiveShadow = true; m.name = 'rowShopsShut'; group.add(m); }
  labels.push({ name: o.label || 'Old city', x: R.x0 + 40, y: 0, z: R.z0 + 30, kind: 'district' });
  return { group, drive, walk, fill, polys, footprints, labels, places, mapped, window: win, facilities, occ: { occ, OW, OH, R }, parking, joinedStreets, rowBuildings, shopMat, deadEnds: deadEnds.length };
}
