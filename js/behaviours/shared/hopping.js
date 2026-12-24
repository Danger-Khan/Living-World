// Hopping, shared by frogs and toads: the hop itself, hiding (shrinking out of sight) and the
// throat sac pulsing while calling. Each frog's own file (bullfrog.js, toad.js) decides what to do.
// This runs as a method of the Creatures class (js/creatures.js), so `this` is the creature system.
import { rnd } from './util.js';

// B is the creature's own file: B.SETTINGS and B.decide(a, E, r) -> [state, seconds]
export function hop(S, a, dt, bdt, E, B) {
  const r = this.r, K = B.SETTINGS;
  a.timer -= bdt;
  if (a.timer <= 0) { const [st, t] = B.decide.call(this, a, E, r); a.state = st; a.timer = t; }
  const st = a.state;
  a.hidden += ((K.HIDING_STATES.includes(st) ? 1 : 0) - a.hidden) * Math.min(1, dt * 0.8);
  a.micro -= dt;
  if (K.HOPPING_STATES.includes(st) && a.micro <= 0 && a.hop <= 0) {
    a.micro = rnd(r, K.SECONDS_BETWEEN_HOPS[0], K.SECONDS_BETWEEN_HOPS[1]);
    const base = B.home(a), range = K.WANDER_M;
    const ang = Math.atan2(base[0] + (r() - 0.5) * range * 2 - a.x, base[1] + (r() - 0.5) * range * 2 - a.z);
    a.yaw = ang; a.hop = 1; a.hopD = (S.data?.speeds?.hop_distance_m || 0.5) * rnd(r, 0.6, 1.2);
  }
  if (a.hop > 0) { a.hop -= dt * K.HOP_RATE; const s = a.hopD * dt * K.HOP_RATE; const hx = a.x + Math.sin(a.yaw) * s, hz = a.z + Math.cos(a.yaw) * s; if (!this.col || this.col.free(hx, hz, 0.08)) { a.x = hx; a.z = hz; } else { a.yaw += Math.PI; a.hop = 0; } if (a.hop < 0) a.hop = 0; }
  a.y = this.W.h(a.x, a.z) + Math.sin(Math.max(0, a.hop) * Math.PI) * (a.hopD || 0.5) * 0.4;
  a.sac = st === 'chorus' ? Math.max(0, Math.sin(this.app.G.uTime.value * 6 + a.seed * 20)) : 0;
}
