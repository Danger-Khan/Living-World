// Flying, shared by every bird and bat: steering toward a target, perching, gliding and flapping,
// and the starlings' flocking rule. Each bird's own file (starling.js, gull.js...) decides where to go.
// These functions run as methods of the Creatures class (js/creatures.js), so `this` is the creature system.
import { TAU } from './util.js';

export function integrateBird(S, a, dt, target, speed, mode, perched) {
  a.state = mode;
  if (target && !perched) {
    const dx = target[0] - a.x, dy = target[1] - a.y, dz = target[2] - a.z, d = Math.hypot(dx, dy, dz) || 1;
    const sp = Math.min(speed, d * 1.5);
    a.vx += (dx / d * sp - a.vx) * Math.min(1, dt * 1.5); a.vy += (dy / d * sp - a.vy) * Math.min(1, dt * 1.5); a.vz += (dz / d * sp - a.vz) * Math.min(1, dt * 1.5);
  } else if (perched) { a.vx *= 0.8; a.vy *= 0.8; a.vz *= 0.8; }
  a.x += a.vx * dt; a.y += a.vy * dt; a.z += a.vz * dt;
  const g = this.W.h(a.x, a.z); if (a.y < Math.max(g, -0.1) + 0.05) { a.y = Math.max(g, -0.1) + 0.05; a.vy = Math.max(0, a.vy); }
  if (this.col) { const top = this.col.at(a.x, a.z); if (top && a.y < g + top + 0.4) { a.y = g + top + 0.4; a.vy = Math.max(a.vy, 1.5); } }
  const hs = Math.hypot(a.vx, a.vz);
  if (hs > 0.3) a.yaw = Math.atan2(a.vx, a.vz);
  a.pitch = Math.atan2(-a.vy, Math.max(hs, 0.1)) * 0.6;
  const glide = (mode === 'soar' || mode === 'murmur' && Math.sin(this.app.G.uTime.value * 3 + a.seed * 40) > 0.4) ? 0.15 : 1;
  a.flapAmp = perched ? 0 : glide;
  a.perched = perched;
  a.flap += dt * S.def.flap * TAU * (perched ? 0 : 1);
}
// Flocking (Reynolds' three rules: keep apart from the nearest, fly the way they fly, stay close),
// for the starlings' murmuration and the gulls' flocks over the sea. Each bird follows at most 7
// nearest neighbours of its own kind (the topological rule seen in real flocks). Each kind has its
// own neighbour grid, rebuilt once a frame, so two kinds can flock at the same time.
// o (optional): sep2 (squared keep-apart distance), min/max speed, sway (how far the flock's centre
// wanders), wave (the passing wave), avoid (steer round tall things: the flock parts and closes again)
export function flock(S, a, dt, centre, o = {}) {
  const now = this.app.G.uTime.value, G = this._flockGrids || (this._flockGrids = {});
  let FG = G[S.id]; if (!FG) FG = G[S.id] = { frame: -1, grid: new Map() };
  if (FG.frame !== now) {
    FG.frame = now; FG.grid.clear();
    const cs = o.cell || 6; FG.cell = cs; // grid cell: neighbours are looked for within about two cells
    for (const b of S.agents) { const k = Math.floor(b.x / cs) + ',' + Math.floor(b.y / cs) + ',' + Math.floor(b.z / cs); if (!FG.grid.has(k)) FG.grid.set(k, []); FG.grid.get(k).push(b); }
  }
  this.grid = FG.grid;
  const cs = FG.cell, gx = Math.floor(a.x / cs), gy = Math.floor(a.y / cs), gz = Math.floor(a.z / cs), near = [];
  for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (let k = -1; k <= 1; k++) { const c = this.grid.get((gx + i) + ',' + (gy + j) + ',' + (gz + k)); if (c) for (const b of c) if (b !== a) near.push([b, (b.x - a.x) ** 2 + (b.y - a.y) ** 2 + (b.z - a.z) ** 2]); }
  // a small loose flock (a handful of gulls): each bird keeps track of all its flock-mates, wherever they are
  if (o.mates) { near.length = 0; for (const b of S.agents) if (b !== a && o.mates(b)) near.push([b, (b.x - a.x) ** 2 + (b.y - a.y) ** 2 + (b.z - a.z) ** 2]); }
  near.sort((p, q) => p[1] - q[1]);
  let ax = 0, ay = 0, az = 0, cx = 0, cy = 0, cz = 0, sx = 0, sy = 0, sz = 0; const n = Math.min(7, near.length);
  const sep2 = o.sep2 ?? 2.5;
  for (let i = 0; i < n; i++) { const [b, d2] = near[i]; ax += b.vx; ay += b.vy; az += b.vz; cx += b.x; cy += b.y; cz += b.z; if (d2 < sep2) { sx += a.x - b.x; sy += a.y - b.y; sz += a.z - b.z; } }
  // a whole flock (o.mates): each bird also heads for the middle of all its flock-mates, not only its
  // nearest seven, so a big flock stays one flock instead of breaking into little groups
  if (o.mates && near.length > n) { let mx = 0, my = 0, mz = 0; for (const [b] of near) { mx += b.x; my += b.y; mz += b.z; } const k = n / near.length; cx = mx * k; cy = my * k; cz = mz * k;
    // a bird far from its flock (back from a dive, or just up from the beach) flies harder to catch up
    const d = Math.hypot(cx / n - a.x, cz / n - a.z); if (d > 20) { const f = Math.min(3, d / 20); cx = (a.x + (cx / n - a.x) * f) * n; cz = (a.z + (cz / n - a.z) * f) * n; } }
  const t = this.app.G.uTime.value;
  const sw = o.sway || [40, 15, 30];
  const C = [centre[0] + Math.sin(t * 0.13 + (o.phase || 0)) * sw[0], centre[1] + Math.sin(t * 0.21 + (o.phase || 0)) * sw[1], centre[2] + Math.cos(t * 0.11 + (o.phase || 0)) * sw[2]];
  let fx = (C[0] - a.x) * 0.02, fy = (C[1] - a.y) * 0.04, fz = (C[2] - a.z) * 0.02;
  if (n) { fx += (ax / n - a.vx) * 0.9 + (cx / n - a.x) * 0.25 + sx * 1.6; fy += (ay / n - a.vy) * 0.9 + (cy / n - a.y) * 0.25 + sy * 1.6; fz += (az / n - a.vz) * 0.9 + (cz / n - a.z) * 0.25 + sz * 1.6; }
  // a passing wave, as when a falcon cuts through
  const wv = o.wave ?? 1; fx += Math.sin(t * 0.7 + a.y * 0.1) * 2 * wv; fy += Math.cos(t * 0.9 + a.x * 0.05) * 1.5 * wv;
  // tall things ahead (a crane, a tower, a mast): steer up and round them; birds on either side of one
  // turn opposite ways, so the flock opens round it and closes again behind
  if (o.avoid && this.col) {
    const look = 1.6, px = a.x + a.vx * look, pz = a.z + a.vz * look, g = this.W.h(px, pz), top = this.col.at(px, pz);
    const obs = o.avoid(px, pz); // [x, z, r, top] of a tall thing in the way, or null
    const hit = (top && a.y < g + top + 6) ? [px, pz, 6, g + top] : obs && Math.hypot(px - obs[0], pz - obs[1]) < obs[2] + 6 && a.y < obs[3] + 6 ? obs : null;
    if (hit) { let dx = a.x - hit[0], dz = a.z - hit[1]; const d = Math.hypot(dx, dz) || 1; dx /= d; dz /= d;
      const side = (a.vx * dz - a.vz * dx) > 0 ? 1 : -1; fx += (dx + -dz * side) * 9; fz += (dz + dx * side) * 9; fy += 2; }
  }
  a.vx += fx * dt * 3; a.vy += fy * dt * 3; a.vz += fz * dt * 3;
  if (o.minY != null && a.y < o.minY) a.vy += (o.minY - a.y) * dt * 2; // keep the flock up off the water
  const s = Math.hypot(a.vx, a.vy, a.vz), max = o.max ?? 13, min = o.min ?? 8;
  if (s > max) { a.vx *= max / s; a.vy *= max / s; a.vz *= max / s; } else if (s < min && s > 0) { a.vx *= min / s; a.vy *= min / s; a.vz *= min / s; }
}
