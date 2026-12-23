// Frogs and toads: hiding by day, hopping and calling by night and in the monsoon.
// These functions run as methods of the Creatures class (js/creatures.js), so `this` is the creature system.
import * as THREE from 'three';
import { clamp, smoothstep } from '../noise.js';
import { CITY, VILLAGE } from '../world.js';
import { sunTimes } from '../astro.js';
import { TAU, rnd, pick } from './util.js';

export function updateFrog(S, a, dt, bdt, E) {
  const r = this.r, toad = S.def.toad;
  a.timer -= bdt;
  const night = !E.day;
  if (a.timer <= 0) {
    if (!night) { a.state = r() < (toad ? 0.95 : 0.8) ? (toad ? 'shelter' : 'hide') : 'rest'; a.timer = rnd(r, 600, 2400); }
    else if (!toad && (E.monsoon || E.rain > 0.3) && r() < 0.5) { a.state = 'chorus'; a.timer = rnd(r, 120, 600); }
    else if (toad && (E.month === 5 || E.month === 6) && r() < 0.3) { a.state = 'chorus'; a.timer = rnd(r, 60, 300); }
    else { a.state = toad ? 'bugs' : 'hop'; a.timer = rnd(r, 60, 300); }
  }
  const st = a.state;
  a.hidden += ((st === 'hide' || st === 'shelter' ? 1 : 0) - a.hidden) * Math.min(1, dt * 0.8);
  a.micro -= dt;
  if ((st === 'hop' || st === 'bugs') && a.micro <= 0 && a.hop <= 0) {
    a.micro = rnd(r, toad ? 2 : 3, toad ? 8 : 12);
    const base = toad ? a.lamp : a.bank, range = toad ? 4 : 10;
    const ang = Math.atan2(base[0] + (r() - 0.5) * range * 2 - a.x, base[1] + (r() - 0.5) * range * 2 - a.z);
    a.yaw = ang; a.hop = 1; a.hopD = (S.data?.speeds?.hop_distance_m || 0.5) * rnd(r, 0.6, 1.2);
  }
  if (a.hop > 0) { a.hop -= dt * (toad ? 3 : 2.2); const s = a.hopD * dt * (toad ? 3 : 2.2); const hx = a.x + Math.sin(a.yaw) * s, hz = a.z + Math.cos(a.yaw) * s; if (!this.col || this.col.free(hx, hz, 0.08)) { a.x = hx; a.z = hz; } else { a.yaw += Math.PI; a.hop = 0; } if (a.hop < 0) a.hop = 0; }
  a.y = this.W.h(a.x, a.z) + Math.sin(Math.max(0, a.hop) * Math.PI) * (a.hopD || 0.5) * 0.4;
  a.sac = st === 'chorus' ? Math.max(0, Math.sin(this.app.G.uTime.value * 6 + a.seed * 20)) : 0;
}
// ---------- birds and bats ----------
