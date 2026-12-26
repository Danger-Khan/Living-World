// Collisions without a full physics engine. Everything that can block a walker is rasterised once
// into a 0.5 m grid over the map: each cell holds the height (m) of the tallest thing standing on it.
// Walkers test the cell ahead and steer round what they meet; a spatial hash keeps them apart;
// birds and the camera are kept above roofs and out of walls. Cost: one array read per test.
const CELL = 0.5, HALF = 640, X0 = -HALF, Z0 = -1100, NX = Math.round((700 - X0) / CELL), NZ = Math.round((HALF - Z0) / CELL); // reaches over the new land past the map's east edge, and north over the university area
export class Collision {
  constructor() { this.top = new Uint8Array(NX * NZ); this.count = 0; }
  idx(x, z) { const i = Math.floor((x - X0) / CELL), j = Math.floor((z - Z0) / CELL); return i < 0 || j < 0 || i >= NX || j >= NZ ? -1 : j * NX + i; }
  // an axis-aligned box: centre, half width and half depth, and height above the ground
  addBox(x, z, hw, hd, h = 7) {
    if (hw <= 0 || hd <= 0) return;
    const i0 = Math.max(0, Math.floor((x - hw - X0) / CELL)), i1 = Math.min(NX - 1, Math.floor((x + hw - X0) / CELL));
    const j0 = Math.max(0, Math.floor((z - hd - Z0) / CELL)), j1 = Math.min(NZ - 1, Math.floor((z + hd - Z0) / CELL));
    const v = Math.max(1, Math.min(255, Math.round(h)));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const k = j * NX + i; if (this.top[k] < v) this.top[k] = v; }
    this.count++;
  }
  // a box turned by ry radians (a building that faces a street at an angle)
  addOriented(x, z, hw, hd, ry, h = 7) {
    const c = Math.cos(ry), s = Math.sin(ry), ex = Math.abs(hw * c) + Math.abs(hd * s), ez = Math.abs(hw * s) + Math.abs(hd * c), v = Math.max(1, Math.min(255, Math.round(h)));
    for (let zz = z - ez; zz <= z + ez; zz += CELL) for (let xx = x - ex; xx <= x + ex; xx += CELL) {
      const dx = xx - x, dz = zz - z, a = dx * c - dz * s, b = dx * s + dz * c;
      if (Math.abs(a) <= hw && Math.abs(b) <= hd) { const k = this.idx(xx, zz); if (k >= 0 && this.top[k] < v) this.top[k] = v; }
    }
    this.count++;
  }
  // a building on its real (any-shaped) footprint
  addPolygon(P, h = 7) {
    const xs = P.map((p) => p[0]), zs = P.map((p) => p[1]), v = Math.max(1, Math.min(255, Math.round(h)));
    for (let zz = Math.min(...zs); zz <= Math.max(...zs); zz += CELL) for (let xx = Math.min(...xs); xx <= Math.max(...xs); xx += CELL) {
      let inside = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) if ((P[i][1] > zz) !== (P[j][1] > zz) && xx < (P[j][0] - P[i][0]) * (zz - P[i][1]) / (P[j][1] - P[i][1]) + P[i][0]) inside = !inside;
      if (inside) { const k = this.idx(xx, zz); if (k >= 0 && this.top[k] < v) this.top[k] = v; }
    }
    this.count++;
  }
  addCircle(x, z, rad, h = 7) { this.addBox(x, z, rad * 0.8, rad * 0.8, h); }
  // height of what stands here (0 = open ground)
  at(x, z) { const k = this.idx(x, z); return k < 0 ? 0 : this.top[k]; }
  // is a body of this radius free here? (checks the centre and four points on its edge)
  free(x, z, rad = 0.3) { return !this.at(x, z) && !this.at(x + rad, z) && !this.at(x - rad, z) && !this.at(x, z + rad) && !this.at(x, z - rad); }
  // nearest open spot, searching outwards in rings
  nearestFree(x, z, rad = 0.3, maxR = 30) {
    if (this.free(x, z, rad)) return [x, z];
    for (let rr = CELL; rr <= maxR; rr += CELL) for (let k = 0; k < 16; k++) {
      const a = k / 16 * Math.PI * 2, px = x + Math.cos(a) * rr, pz = z + Math.sin(a) * rr;
      if (this.free(px, pz, rad)) return [px, pz];
    }
    return [x, z];
  }
}

// Build the grid from everything placed in the world.
export function buildCollision(ctx) {
  const C = new Collision();
  const { city, village, beach, seafront, signs, vegetation, props = [], rail = null } = ctx;
  // the railway: the track bed and the station platforms are fenced off, so people and animals keep
  // off the line (a low barrier: the camera can still fly over it)
  if (rail) {
    for (let i = 0; i < rail.n; i += 2) { const p = rail.pts[i]; C.addCircle(p.x, p.z, 4.6, 0.6); }
    for (const st of rail.stations) for (let k = -22; k <= 22; k += 2) { const p = rail.pts[(st.i + k + rail.n) % rail.n], q = rail.pts[(st.i + k + 1 + rail.n) % rail.n], dx = q.x - p.x, dz = q.z - p.z, l = Math.hypot(dx, dz) || 1; for (const o of [6.0, 8.0, 10.0]) C.addCircle(p.x + dz / l * o * st.side, p.z - dx / l * o * st.side, 1.6, 0.6); }
  }
  // city buildings: the Blender models may be up to 10% bigger than the lot, so pad them
  const lotKey = new Set();
  for (const L of city.lots) {
    if (L.ry != null) C.addOriented(L.x, L.z, L.w * 0.55 + 0.3, L.d * 0.55 + 0.3, L.ry, L.h + 2);
    else C.addBox(L.x, L.z, L.w * 0.55 + 0.3, L.d * 0.55 + 0.3, L.h + 2);
    lotKey.add(L.x.toFixed(1) + ',' + L.z.toFixed(1));
  }
  for (const f of city.footprints) if (f[4] !== -1 && !lotKey.has(f[0].toFixed(1) + ',' + f[1].toFixed(1))) C.addBox(f[0], f[1], f[2], f[3], f[4] ?? 8);
  if (city.osm) for (const b of city.osm.polys) C.addPolygon(b.p, b.h);
  for (const b of city.places?.campus?.polys || []) C.addPolygon(b.p, b.h); // the university area's buildings
  // village houses, courtyards, shops, carts and poles are exact turned boxes; the rest (mosque,
  // hujra, haystacks) keep their padded footprints
  for (const f of village.footprints) if (f[4] !== -2) C.addBox(f[0], f[1], Math.max(0.6, f[2] - 2.6), Math.max(0.6, f[3] - 2.6), 6);
  for (const c of village.colliders || []) C.addOriented(c[0], c[1], c[2], c[3], c[4], c[5]);
  for (const c of city.places?.carts || []) C.addOriented(c.x, c.z, 0.8, 0.52, c.ry, 2.0); // food carts on street corners
  for (const c of city.underground?.colliders || []) C.addOriented(c[0], c[1], c[2], c[3], c[4], c[5]); // car park ramps
  for (const c of ctx.base?.colliders || []) C.addBox(c[0], c[1], c[2], c[3], c[4]); // the desert base (the models' boxes are added as they load)
  for (const c of ctx.farms?.colliders || []) C.addBox(c[0], c[1], c[2], c[3], c[4]);
  for (const f of beach.footprints) C.addBox(f[0], f[1], Math.max(0.3, f[2] - 1.2), Math.max(0.3, f[3] - 1.2), 3);
  for (const f of seafront.colliders) C.addBox(f[0], f[1], f[2], f[3], f[4]);
  // OpenSCAD props: barns, silos, wells, coops... (the map's facilities are in the city polygons)
  for (const p of props) if (!p.osm && p.solid) C.addOriented(p.x, p.z, p.hw + 0.2, p.hd + 0.2, p.ry, p.h);
  for (const p of props) if (!p.osm && !p.solid && p.hw > 0.5) C.addOriented(p.x, p.z, p.hw, p.hd, p.ry, Math.min(1.2, p.h));
  for (const f of signs.colliders) C.addBox(f[0], f[1], f[2], f[3], f[4]);
  // tree trunks and boulders
  for (const k in vegetation.kinds) {
    const K = vegetation.kinds[k]; if (k === 'shrub') continue;
    for (const it of K.items) C.addCircle(it.x, it.z, k === 'rock' ? 0.9 * it.s : 0.35, k === 'rock' ? 2 * it.s : 12 * it.s);
  }
  return C;
}

// Keeps walkers apart: bucket them in 2 m cells and push overlapping pairs apart.
export class Crowd {
  constructor() { this.map = new Map(); }
  separate(agents, C) {
    const m = this.map; m.clear();
    for (const a of agents) { if (a.hidden > 0.5) continue; const k = Math.floor(a.x / 2) * 4096 + Math.floor(a.z / 2); let b = m.get(k); if (!b) m.set(k, b = []); b.push(a); }
    for (const a of agents) {
      if (a.hidden > 0.5) continue;
      const cx = Math.floor(a.x / 2), cz = Math.floor(a.z / 2);
      for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) {
        const b = m.get((cx + dx) * 4096 + cz + dz); if (!b) continue;
        for (const o of b) {
          if (o === a) continue;
          const ex = a.x - o.x, ez = a.z - o.z, d2 = ex * ex + ez * ez, rr = a.rad + o.rad;
          if (d2 > 1e-6 && d2 < rr * rr) {
            const d = Math.sqrt(d2), push = (rr - d) * 0.5 / d, nx = a.x + ex * push, nz = a.z + ez * push;
            if (C.free(nx, nz, a.rad * 0.7)) { a.x = nx; a.z = nz; }
          }
        }
      }
    }
  }
}
