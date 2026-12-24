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
// starling murmuration: each bird follows at most 7 nearest neighbours (topological rule)
export function flock(S, a, dt, centre) {
  if (a.i === 0 || !this._gridFrame || this._gridFrame !== this.app.G.uTime.value) {
    this._gridFrame = this.app.G.uTime.value; this.grid.clear();
    for (const b of S.agents) { const k = ((b.x / 6) | 0) + ',' + ((b.y / 6) | 0) + ',' + ((b.z / 6) | 0); if (!this.grid.has(k)) this.grid.set(k, []); this.grid.get(k).push(b); }
  }
  const gx = (a.x / 6) | 0, gy = (a.y / 6) | 0, gz = (a.z / 6) | 0, near = [];
  for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (let k = -1; k <= 1; k++) { const c = this.grid.get((gx + i) + ',' + (gy + j) + ',' + (gz + k)); if (c) for (const b of c) if (b !== a) near.push([b, (b.x - a.x) ** 2 + (b.y - a.y) ** 2 + (b.z - a.z) ** 2]); }
  near.sort((p, q) => p[1] - q[1]);
  let ax = 0, ay = 0, az = 0, cx = 0, cy = 0, cz = 0, sx = 0, sy = 0, sz = 0; const n = Math.min(7, near.length);
  for (let i = 0; i < n; i++) { const [b, d2] = near[i]; ax += b.vx; ay += b.vy; az += b.vz; cx += b.x; cy += b.y; cz += b.z; if (d2 < 2.5) { sx += a.x - b.x; sy += a.y - b.y; sz += a.z - b.z; } }
  const t = this.app.G.uTime.value;
  const C = [centre[0] + Math.sin(t * 0.13) * 40, centre[1] + Math.sin(t * 0.21) * 15, centre[2] + Math.cos(t * 0.11) * 30];
  let fx = (C[0] - a.x) * 0.02, fy = (C[1] - a.y) * 0.04, fz = (C[2] - a.z) * 0.02;
  if (n) { fx += (ax / n - a.vx) * 0.9 + (cx / n - a.x) * 0.25 + sx * 1.6; fy += (ay / n - a.vy) * 0.9 + (cy / n - a.y) * 0.25 + sy * 1.6; fz += (az / n - a.vz) * 0.9 + (cz / n - a.z) * 0.25 + sz * 1.6; }
  // a passing wave, as when a falcon cuts through
  fx += Math.sin(t * 0.7 + a.y * 0.1) * 2; fy += Math.cos(t * 0.9 + a.x * 0.05) * 1.5;
  a.vx += fx * dt * 3; a.vy += fy * dt * 3; a.vz += fz * dt * 3;
  const s = Math.hypot(a.vx, a.vy, a.vz), max = 13, min = 8;
  if (s > max) { a.vx *= max / s; a.vy *= max / s; a.vz *= max / s; } else if (s < min && s > 0) { a.vx *= min / s; a.vy *= min / s; a.vz *= min / s; }
}
