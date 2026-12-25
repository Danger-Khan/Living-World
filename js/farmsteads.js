import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { mulberry32 } from './noise.js';
import { VILLAGE } from './world.js';
import { patchStandard } from './globals.js';

// Farmsteads up the river, towards the mountains: a flat-roofed farmhouse, an open cattle shed and
// fenced pens for the farm animals. Cattle, water buffalo, sheep and goats live in the pens and
// don't roam the country (wild markhor and deer still do). A water channel is dug from the river
// to a trough in each pen, and the buffalo pen has a pond to wallow in.
// Pens are square to the map, so their fences are also exact walls in the collision grid.

const colored = (g, c) => {
  const q = g.index ? g.toNonIndexed() : g; if (q.attributes.uv) q.deleteAttribute('uv');
  const n = q.attributes.position.count, a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; }
  q.setAttribute('color', new THREE.BufferAttribute(a, 3)); return q;
};

// which pens each farmstead has (animal kind, group number as in the creature spawner, size in m)
const LAYOUT = [
  [{ id: 'cattle', g: 0, w: 20, d: 18 }, { id: 'water_buffalo', g: 0, w: 22, d: 20, pond: true }],
  [{ id: 'cattle', g: 1, w: 20, d: 18 }, { id: 'sheep', g: 0, w: 20, d: 18 }],
  [{ id: 'sheep', g: 1, w: 16, d: 14 }, { id: 'goat', g: 0, w: 17, d: 15 }],
  [{ id: 'goat', g: 1, w: 14, d: 12 }],
];

export function buildFarmsteads(W, seed, avoid = []) {
  const r = mulberry32(seed * 17 + 41);
  const C = (h) => new THREE.Color(h);
  const group = new THREE.Group(); group.name = 'farmsteads';
  const solid = [], water = [], footprints = [], colliders = [], pens = [], farms = [], labels = [];
  const R = W.river;
  const B = (bw, bh, bd, x, y, z, c, list = solid, ry = 0) => { const g = new THREE.BoxGeometry(bw, bh, bd); g.translate(0, bh / 2, 0); if (ry) g.rotateY(ry); g.translate(x, y, z); list.push(colored(g, typeof c === 'number' ? C(c) : c)); };
  const blocked = (x, z, m) => avoid.some((f) => Math.abs(x - f[0]) < f[2] + m && Math.abs(z - f[1]) < f[3] + m);
  // a site is good when every point of it is dry, fairly flat farm or grass country, away from the
  // city, the village, the railway and the roads, and not on the mountain
  const siteOK = (x0, z0, x1, z1) => {
    let lo = 1e9, hi = -1e9;
    for (let x = x0; x <= x1; x += 4) for (let z = z0; z <= z1; z += 4) {
      const m = W.masks(x, z), y = W.h(x, z), ri = W.riverInfo(x, z);
      if (y < 1.5 || m.city > 0.02 || m.mtn > 0.5 || m.barren > 0.5 || W.slopeAt(x, z) > 0.42) return false;
      if (ri.d < ri.width * 0.5 + 4) return false;
      if (Math.hypot(x - VILLAGE.x, z - VILLAGE.z) < VILLAGE.r + 2) return false;
      if (blocked(x, z, 2)) return false;
      lo = Math.min(lo, y); hi = Math.max(hi, y);
    }
    return hi - lo < 7;
  };
  const taken = [], farmLights = [], shade = [];
  // walk up the river (from its middle towards the mountains) looking for sites on either bank; a
  // farmstead is a row of buildings and pens laid along the river, with the river on one side
  // first pass: whole farmsteads; second pass: the pens still without a site go as a row of pens alone
  // where the upper river is taken (the airport stands there), the search goes on down the river too
  const order = []; for (let i = Math.floor(R.pts.length * 0.62); i > 2; i--) order.push(i); for (let i = Math.floor(R.pts.length * 0.62) + 1; i < R.pts.length * 0.95; i++) order.push(i);
  for (const penOnly of [false, true]) for (const i of order) { if (farms.length >= LAYOUT.length) break;
    const t = R.cum[i] / R.total, p = R.pts[i], q = R.pts[i - 2], dx = p[0] - q[0], dz = p[1] - q[1];
    const alongZ = Math.abs(dz) > Math.abs(dx);                      // the row runs the way the river does
    for (const side of [-1, 1]) {
      if (farms.length >= LAYOUT.length) break;
      const L = LAYOUT[farms.length];
      const len = (penOnly ? 1 : 8 + 3 + 12 + 8) + L.reduce((s2, P) => s2 + P.w + 1, 0), dep = Math.max(...L.map((P) => P.d), penOnly ? 8 : 14) + 2;
      // try a few distances from the bank: the river bends, so a long row may need more room
      for (const extra of [8, 16, 26, 36, 50, 66]) { // (the river now runs the mapped course west of the village, where the banks are busier)
        const off = R.widthAt(t) * 0.5 + extra + dep / 2;
        const cx = alongZ ? p[0] + side * off : p[0], cz = alongZ ? p[1] : p[1] + side * off;
        const [hx, hz] = alongZ ? [dep / 2, len / 2] : [len / 2, dep / 2];
        const x0 = cx - hx, x1 = cx + hx, z0 = cz - hz, z1 = cz + hz;
        if (taken.some((b2) => x0 < b2[2] + 18 && x1 > b2[0] - 18 && z0 < b2[3] + 18 && z1 > b2[1] - 18)) continue;
        if (!siteOK(x0, z0, x1, z1)) continue;
        taken.push([x0, z0, x1, z1]);
        farms.push(buildFarm(L, cx, cz, len, dep, alongZ, side, penOnly)); break;
      }
    }
  }

  // u runs along the row, v across it, away from the river (v = 0 on the river side of the row)
  function buildFarm(L, cx, cz, len, dep, alongZ, side, penOnly = false) {
    const gy = (x, z) => W.h(x, z);
    const toW = (u, v) => (alongZ ? [cx - side * dep / 2 + side * v, cz - len / 2 + u] : [cx - len / 2 + u, cz - side * dep / 2 + side * v]);
    const size = (du, dv) => (alongZ ? [dv, du] : [du, dv]);       // world x and z sizes of a box du long, dv deep
    const BL = (du, h, dv, u, y, v, c, list = solid) => { const [x, z] = toW(u, v), [bw, bd] = size(du, dv); B(bw, h, bd, x, y, z, c, list); };
    const away = alongZ ? [side, 0] : [0, side];                    // world direction away from the river
    let u = 0;
    // farmhouse: flat roof with a parapet, brick, a door facing away from the river
    if (!penOnly) { const w = 8, d = 7, [x, z] = toW(u + w / 2, dep / 2), [bw, bd] = size(w, d);
      const ys = [[-bw / 2, -bd / 2], [bw / 2, bd / 2], [0, 0], [bw / 2, -bd / 2], [-bw / 2, bd / 2]].map(([a, b]) => gy(x + a, z + b)), base = Math.min(...ys) - 0.6, top = Math.max(...ys) + 0.3;
      const wall = C(['#8e4a32', '#9a5639', '#d8c6a8'][Math.floor(r() * 3)]);
      B(bw + 0.3, top - base, bd + 0.3, x, base, z, 0x8c8880); B(bw, 3.0, bd, x, top, z, wall); B(bw - 0.3, 0.12, bd - 0.3, x, top + 3.0, z, 0x9b958b);
      for (const [a, b, ww, dd] of [[0, -bd / 2 + 0.07, bw, 0.14], [0, bd / 2 - 0.07, bw, 0.14], [-bw / 2 + 0.07, 0, 0.14, bd], [bw / 2 - 0.07, 0, 0.14, bd]]) B(ww, 0.5, dd, x + a, top + 3.0, z + b, wall);
      const fx = x + away[0] * (d / 2 + 0.03), fz = z + away[1] * (d / 2 + 0.03), [dw, dd2] = alongZ ? [0.06, 1.1] : [1.1, 0.06];
      B(dw, 2.1, dd2, fx, top, fz, 0x3d6b8f);
      for (const s2 of [-2.4, 2.4]) B(alongZ ? 0.06 : 0.9, 1.0, alongZ ? 0.9 : 0.06, fx + (alongZ ? 0 : s2), top + 1.0, fz + (alongZ ? s2 : 0), 0x26303a);
      footprints.push([x, z, bw / 2 + 1, bd / 2 + 1]); colliders.push([x, z, bw / 2 + 0.1, bd / 2 + 0.1, 4]);
      farmLights.push([fx + (alongZ ? 0.05 * side : 0.9), top + 2.4, fz + (alongZ ? 0.9 : 0.05 * side)]);
      u += w + 3;
    }
    // cattle shed: open away from the river, a sloping roof on posts, a manger, fodder beside it
    if (!penOnly) { const w = 12, d = 6, [x, z] = toW(u + w / 2, dep / 2), [bw, bd] = size(w, d), g = Math.max(gy(x - bw / 2, z - bd / 2), gy(x + bw / 2, z + bd / 2), gy(x, z));
      B(bw, 0.15, bd, x, g - 0.1, z, 0x9a8a70);
      BL(w, 2.8, 0.25, u + w / 2, g - 0.3, dep / 2 - d / 2 + 0.12, 0x8e4a32);                       // back wall, river side
      for (const e of [0, w]) BL(0.25, 2.8, d, u + e + (e ? -0.12 : 0.12), g - 0.3, dep / 2, 0x8e4a32);
      for (let k = 0; k < 4; k++) BL(0.15, 2.4, 0.15, u + 0.5 + k * (w - 1) / 3, g, dep / 2 + d / 2 - 0.1, 0x5a5a5a);
      const roof = new THREE.BoxGeometry(bw + 0.6, 0.06, bd + 0.8); roof.rotateX(alongZ ? 0 : -side * 0.12); roof.rotateZ(alongZ ? side * 0.12 : 0); roof.translate(x, g + 2.65, z); solid.push(colored(roof, C(0x8a8d90)));
      BL(w - 1, 0.6, 0.7, u + w / 2, g, dep / 2 - d / 2 + 0.75, 0x8a7a64);
      BL(3, 2.2, 3, u + w + 3, g - 0.2, dep / 2 - 1, 0xc8a24a);
      footprints.push([x, z, bw / 2 + 1, bd / 2 + 1]);
      { const [ax, az] = toW(u + w / 2, dep / 2 - d / 2 + 0.12), [sw, sd] = size(w, 0.4); colliders.push([ax, az, sw / 2, sd / 2, 3]); }
      for (const e of [0, w]) { const [ax, az] = toW(u + e, dep / 2), [sw, sd] = size(0.4, d); colliders.push([ax, az, sw / 2, sd / 2, 3]); }
      u += w + 8;
    }
    // pens with fences and a closed gate, a trough fed by a channel from the river
    for (const P of L) {
      const [ax, az] = toW(u, 0.5), [bx, bz] = toW(u + P.w, 0.5 + P.d);
      const px0 = Math.min(ax, bx), px1 = Math.max(ax, bx), pz0 = Math.min(az, bz), pz1 = Math.max(az, bz);
      fence(px0, pz0, px1, pz1, away);
      const [tx, tz] = toW(u + P.w / 2, 1.3), ty = gy(tx, tz), [tw, td] = size(3.0, 0.8), [ww, wd] = size(2.8, 0.6);
      B(tw, 0.55, td, tx, ty - 0.05, tz, 0x8c8880); B(ww, 0.05, wd, tx, ty + 0.42, tz, 0x4a7f96, water);
      const bank = W.river.pts.reduce((b2, q2) => { const d2 = Math.hypot(q2[0] - tx, q2[1] - tz); return d2 < b2.d ? { d: d2, q: q2 } : b2; }, { d: 1e9, q: null }).q;
      if (bank) channel(bank, [tx - away[0] * 0.5, tz - away[1] * 0.5]);
      const [ix, iz] = toW(u + P.w / 2, 2.4);
      const pen = { id: P.id, g: P.g, x0: px0, z0: pz0, x1: px1, z1: pz1, trough: [ix, iz] };
      if (P.pond) { const [ox, oz] = toW(u + P.w * 0.7, 0.5 + P.d * 0.6), oy = gy(ox, oz); const pg = new THREE.CircleGeometry(3.6, 16); pg.rotateX(-Math.PI / 2); pg.translate(ox, oy - 0.25, oz); water.push(colored(pg, C(0x5a6f5a)));
        const rim = new THREE.RingGeometry(3.6, 4.4, 16); rim.rotateX(-Math.PI / 2); rim.translate(ox, oy - 0.05, oz); solid.push(colored(rim, C(0x6b5a44))); pen.pond = [ox, oz, 3.2, oy - 0.25]; }
      pens.push(pen);
      u += P.w + 1;
    }
    if (!penOnly) for (const uu of [-5, len + 5]) shade.push(toW(uu, dep * 0.6)); // shade trees at the ends of the row
    const [mx, mz] = toW(len / 2, dep / 2);
    if (!penOnly) labels.push({ name: 'Farmstead', x: mx, y: gy(mx, mz) + 9, z: mz, kind: 'district' });
    const [ax, az] = toW(0, 0), [bx, bz] = toW(len, dep);
    return { x0: Math.min(ax, bx), z0: Math.min(az, bz), x1: Math.max(ax, bx), z1: Math.max(az, bz) };
  }
  function fence(px0, pz0, px1, pz1, away) {
    const gate = { at: (px0 + px1) / 2, atZ: (pz0 + pz1) / 2 };
    const side = (ax, az, bx, bz, isGate) => {
      const L = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.round(L / 2.5));
      for (let k = 0; k <= n; k++) { const x = ax + (bx - ax) * k / n, z = az + (bz - az) * k / n; B(0.12, 1.4, 0.12, x, W.h(x, z) - 0.2, z, 0x6b4a2b); }
      for (let k = 0; k < n; k++) {
        const xa = ax + (bx - ax) * k / n, za = az + (bz - az) * k / n, xb = ax + (bx - ax) * (k + 1) / n, zb = az + (bz - az) * (k + 1) / n, xm = (xa + xb) / 2, zm = (za + zb) / 2, y = (W.h(xa, za) + W.h(xb, zb)) / 2;
        const gt = isGate && (Math.abs(bz - az) < 0.01 ? Math.abs(xm - gate.at) < 1.6 : Math.abs(zm - gate.atZ) < 1.6), c = gt ? 0x5a6670 : 0x8a6a48, ln = Math.hypot(xb - xa, zb - za) + 0.05;
        for (const h of gt ? [0.35, 0.65, 0.95] : [0.5, 1.0]) B(ln, 0.08, 0.06, xm, y + h, zm, c, solid, Math.atan2(-(zb - za), xb - xa));
      }
      // a wall in the collision grid along the whole side (the pens are square to the map)
      colliders.push([(ax + bx) / 2, (az + bz) / 2, Math.abs(bx - ax) / 2 + 0.15, Math.abs(bz - az) / 2 + 0.15, 1.4]);
    };
    side(px0, pz0, px1, pz0, away[1] < 0); side(px0, pz1, px1, pz1, away[1] > 0); side(px0, pz0, px0, pz1, away[0] < 0); side(px1, pz0, px1, pz1, away[0] > 0);
    footprints.push([(px0 + px1) / 2, (pz0 + pz1) / 2, (px1 - px0) / 2 + 1, (pz1 - pz0) / 2 + 1]);
  }
  function channel(a, b) {
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.ceil(L / 2), ux = (b[0] - a[0]) / L, uz = (b[1] - a[1]) / L, ry = Math.atan2(ux, uz);
    for (let k = 0; k < n; k++) {
      const u = (k + 0.5) / n, x = a[0] + (b[0] - a[0]) * u, z = a[1] + (b[1] - a[1]) * u, ri = W.riverInfo(x, z);
      if (ri.d < ri.width * 0.5 - 0.5) continue; // inside the river itself
      const y = W.h(x, z), seg = L / n + 0.1;
      const wg = new THREE.PlaneGeometry(0.7, seg); wg.rotateX(-Math.PI / 2); wg.rotateY(ry); wg.translate(x, y + 0.04, z); water.push(colored(wg, C(0x4a7f96)));
      for (const s of [-1, 1]) { const bx = x + Math.cos(ry) * 0.55 * s, bz = z - Math.sin(ry) * 0.55 * s; B(0.35, 0.18, seg, bx, W.h(bx, bz) - 0.05, bz, 0x7a6448, solid, ry); }
    }
  }
  if (solid.length) { const m = new THREE.Mesh(mergeGeometries(solid), patchStandard(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 }), { wet: 1 })); m.castShadow = m.receiveShadow = true; group.add(m); }
  if (water.length) { const m = new THREE.Mesh(mergeGeometries(water), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.15, metalness: 0.1 })); m.name = 'farmWater'; group.add(m); }
  // the farmyard: trodden earth under and round each farmstead, fading out softly into the grass
  // and the fields with a ragged edge (a thin layer laid on the ground, see-through at its rim)
  const yard = [];
  for (const f of farms) {
    const M = 7, step = 2, nx = Math.ceil((f.x1 - f.x0 + 2 * M) / step), nz = Math.ceil((f.z1 - f.z0 + 2 * M) / step);
    const g = new THREE.PlaneGeometry(nx * step, nz * step, nx, nz); g.rotateX(-Math.PI / 2); g.translate((f.x0 + f.x1) / 2, 0, (f.z0 + f.z1) / 2);
    const P = g.attributes.position, col = new Float32Array(P.count * 4);
    for (let i = 0; i < P.count; i++) {
      const x = P.getX(i), z = P.getZ(i); P.setY(i, W.h(x, z) + 0.07);
      const out = Math.max(f.x0 - x, x - f.x1, f.z0 - z, z - f.z1, 0) + (W.N ? W.N.noise(x * 0.15, z * 0.15) * 2.5 : (r() - 0.5) * 3);
      const a = Math.max(0, Math.min(1, 1 - out / M)) * 0.82, k = 0.9 + 0.2 * r();
      col.set([0.50 * k, 0.41 * k, 0.30 * k, a * a * (3 - 2 * a)], i * 4);
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 4)); g.computeVertexNormals(); g.deleteAttribute('uv'); yard.push(g);
  }
  if (yard.length) { const ym = new THREE.Mesh(mergeGeometries(yard), new THREE.MeshStandardMaterial({ vertexColors: true, transparent: true, depthWrite: false, roughness: 1, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })); ym.receiveShadow = true; ym.renderOrder = 1; ym.name = 'farmyard'; group.add(ym); }
  // a bare bulb by each farmhouse door
  const bulbMat = new THREE.MeshStandardMaterial({ color: 0x333333, emissive: 0xfff4e0, emissiveIntensity: 0 });
  if (farmLights.length) { const bg = farmLights.map(([x, y, z]) => { const q = new THREE.SphereGeometry(0.09, 6, 4); q.translate(x, y, z); q.deleteAttribute('uv'); return q; }); group.add(new THREE.Mesh(mergeGeometries(bg), bulbMat)); }
  const setNight = (n) => { bulbMat.emissiveIntensity = n * 6; };
  return { group, footprints, colliders, pens, farms, labels, lights: farmLights, setNight, shade, penFor: (id, g) => pens.find((p) => p.id === id && p.g === g) || null };
}
