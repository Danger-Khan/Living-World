// Birds and bats: flocking starlings, soaring kites, gulls, fruit bats leaving their roost at dusk.
// These functions run as methods of the Creatures class (js/creatures.js), so `this` is the creature system.
import * as THREE from 'three';
import { clamp, smoothstep } from '../noise.js';
import { CITY, VILLAGE } from '../world.js';
import { sunTimes } from '../astro.js';
import { TAU, rnd, pick } from './util.js';

export function updateBird(S, a, dt, bdt, E) {
  const r = this.r, W = this.W, id = S.id, t = this.app.G.uTime.value;
  let tx = a.x, ty = a.y, tz = a.z, speed = 10, perched = false, mode = 'fly';
  if (id === 'starling') {
    // feed on the ground by day near grazing animals; murmuration just before sunset (mainly winter); roost at night
    const murm = E.toSet > -0.05 && E.toSet < 0.6 && (E.winter || E.month <= 3 || E.month >= 9);
    if (!E.day && !(E.toSet > -0.3 && E.toSet < 0)) { mode = 'roost'; const p = this.ctx.village.hujra; tx = p[0] - 12 + (a.seed - 0.5) * 8; tz = p[1] - 18 + (a.seed * 7 % 1 - 0.5) * 8; ty = W.h(tx, tz) + 7 + a.seed * 4; }
    else if (murm) { mode = 'murmur'; this.flock(S, a, dt, [-60, 70, 120]); return this.integrateBird(S, a, dt, null, 12, 'murmur'); }
    else {
      const herd = this.species.cattle.agents[Math.floor(a.seed * 2) * 8];
      mode = (Math.sin(t * 0.05 + a.seed) > 0.85) ? 'roller' : 'forage';
      tx = herd.x + Math.sin(a.seed * 50) * 12; tz = herd.z + Math.cos(a.seed * 31) * 12; ty = W.h(tx, tz) + (mode === 'roller' ? 2 + Math.sin(t * 2 + a.seed * 9) * 1.5 : 0.05);
      if (mode === 'forage' && Math.hypot(a.x - tx, a.z - tz) < 3) { perched = true; a.x += (Math.sin(t * 0.7 + a.seed * 40) * 0.5) * dt; a.z += (Math.cos(t * 0.6 + a.seed * 20) * 0.5) * dt; }
    }
    speed = mode === 'roost' ? 14 : 8;
  } else if (id === 'gull') {
    if (!E.day) { mode = 'roost'; tx = -40 + a.seed * 120; tz = 236 + Math.sin(a.seed * 30) * 6; ty = Math.max(0.15, W.h(tx, tz)) + 0.05; perched = Math.hypot(a.x - tx, a.z - tz) < 1; }
    else {
      const k = (a.seed * 4) | 0;
      if (k === 0) { mode = 'follow'; const f = this.app.ferry; tx = f.position.x + Math.sin(t * 0.3 + a.seed * 20) * 10; tz = f.position.z + Math.cos(t * 0.3 + a.seed * 20) * 10; ty = 8 + Math.sin(t + a.seed * 5) * 3; }
      else if (k === 1 && Math.sin(t * 0.03 + a.seed * 10) > 0.3) { mode = 'beachwalk'; tx = -100 + a.seed * 180; tz = 232 + Math.sin(a.seed * 40) * 4; ty = Math.max(W.h(tx, tz), 0.1) + 0.05; if (Math.hypot(a.x - tx, a.z - tz) < 2) { perched = true; a.x += Math.sin(t * 0.2 + a.seed * 9) * 0.5 * dt; } }
      else { mode = 'soar'; const ang = t * 0.08 * (a.seed > 0.5 ? 1 : -1) + a.seed * 20; tx = 60 + a.seed * 260 + Math.cos(ang) * 40; tz = 290 + Math.sin(ang) * 30; ty = 12 + a.seed * 20; if (Math.sin(t * 0.21 + a.seed * 30) > 0.97) { mode = 'plunge'; ty = 0.4; } }
    }
    speed = 10;
  } else if (id === 'black_kite') {
    // soars on thermals over the city by day (higher at midday), swoops on market scraps, roosts at night
    if (!E.day) { mode = 'roost'; const pk = this.ctx.city.parks[0] || [130, 130]; tx = pk[0] + (a.seed - 0.5) * 10; tz = pk[1] + (a.seed * 3 % 1 - 0.5) * 10; ty = W.h(tx, tz) + 9; perched = Math.hypot(a.x - tx, a.z - tz) < 1; }
    else {
      const thermal = 40 + 60 * Math.max(0, Math.sin((E.h - 7) / 12 * Math.PI));
      const ang = t * 0.09 * (a.seed > 0.5 ? 1 : -1) + a.seed * 30;
      tx = a.cx + Math.cos(ang) * 30; tz = a.cz + Math.sin(ang) * 30; ty = thermal + a.seed * 20; mode = 'soar';
      if (Math.sin(t * 0.017 + a.seed * 50) > 0.985 && this.ctx.city.places.markets[0]) { mode = 'swoop'; const m = this.ctx.city.places.markets[0]; tx = m.x; tz = m.z; ty = 7; }
    }
    speed = mode === 'swoop' ? 15 : 9;
  } else if (id === 'flying_fox') {
    // hang in the roost by day (fan wings in sunshine), leave one by one 20-30 min after sunset, forage at night, back before dawn
    const departAt = a.departDelay; const out = E.sinceSet > departAt || E.toRise > 0 && E.toRise < 23 && E.h < E.rise - 1 && E.h > 0 && E.sinceSet < -12 + 24;
    const night = !E.day && (E.sinceSet > departAt || E.h < E.rise - 1);
    if (!night) { mode = 'hang'; tx = a.roost[0]; tz = a.roost[1]; ty = W.h(tx, tz) + 10 + a.seed * 3; perched = Math.hypot(a.x - tx, a.z - tz) < 0.8 && Math.abs(a.y - ty) < 1; if (perched && E.day && this.app.wx?.cloud < 0.6 && Math.sin(t * 0.5 + a.seed * 30) > 0.6) mode = 'fan'; }
    else { const orch = [[-120, 120], [-60, 170], [20, 90], [-150, 80]][Math.floor(a.seed * 4)]; mode = Math.hypot(a.x - orch[0], a.z - orch[1]) < 15 ? 'feed' : 'fly'; tx = orch[0] + Math.sin(t * 0.4 + a.seed * 30) * 10; tz = orch[1] + Math.cos(t * 0.35 + a.seed * 20) * 10; ty = W.h(tx, tz) + 7 + Math.sin(t + a.seed * 9) * 2; }
    speed = 8;
  }
  this.integrateBird(S, a, dt, [tx, ty, tz], speed, mode, perched);
}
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
// ---------- write instance matrices ----------
