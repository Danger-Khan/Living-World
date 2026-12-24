// Where a herd animal goes for a state, shared by every herd animal: water to drink, deep water to
// wallow in, its mother to suckle, away from danger, near the herd's leader, or somewhere in its
// own kind of country. Each animal's file gives the numbers in its SETTINGS.
// These functions run as methods of the Creatures class (js/creatures.js), so `this` is the creature system.
import { TAU, rnd } from './util.js';

export function herdTarget(S, a, st, K) {
  const r = this.r;
  if (a.pen) return penTarget.call(this, a, st, r);
  if (st === 'drink') return this.riverPoint(0.15, 0.45, false).slice(0, 2);
  if (st === 'wallow') { const p = this.riverPoint(0.5, 0.75, true); a.waterY = p[2]; return [p[0], p[1]]; }
  if (st === 'suckle' && a.mother) return [a.mother.x + Math.cos(a.mother.yaw) * 0.6, a.mother.z - Math.sin(a.mother.yaw) * 0.6];
  if (st === 'flee') { const ang = r() * TAU; return [a.x + Math.cos(ang) * K.FLEE_M, a.z + Math.sin(ang) * K.FLEE_M]; }
  // a spot near the leader, or somewhere in its own country, but never in the water (buffalo
  // graze by the river: a spot that lands in it is tried again, then they stay where they are)
  const dry = (t) => this.W.h(t[0], t[1]) > 0.8 && this.W.riverInfo(t[0], t[1]).d > this.W.riverInfo(t[0], t[1]).width * 0.5 + 1;
  for (let k = 0; k < 6; k++) {
    let t;
    if (a.leader && st !== 'rut') { const L = a.leader, sp = K.HERD_SPREAD_M; t = [L.x + (r() - 0.5) * sp * 2, L.z + (r() - 0.5) * sp * 2]; }
    else t = this.sample(K.COUNTRY, [a.x, a.z, K.RANGE_M]);
    if (dry(t)) return t;
  }
  return [a.x, a.z];
}
// "minutes(lo, hi)": a bout length in seconds, stretched or shortened by the animal's own bout factor
export const boutMinutes = (r, a) => (lo, hi) => rnd(r, lo, hi) * 60 * a.bout;

// A farm animal in its pen: it drinks at the trough the channel fills, wallows in the pen's pond
// (buffalo), and otherwise moves about inside the fence, keeping near its leader.
function penTarget(a, st, r) {
  const P = a.pen, m = 1.2, inside = (x, z) => [Math.min(P.x1 - m, Math.max(P.x0 + m, x)), Math.min(P.z1 - m, Math.max(P.z0 + m, z))];
  if (st === 'drink') return inside(P.trough[0] + (r() - 0.5) * 2.4, P.trough[1]);
  if (st === 'wallow') { if (P.pond) { const ang = r() * TAU, d = r() * P.pond[2] * 0.7; a.waterY = P.pond[3]; return [P.pond[0] + Math.cos(ang) * d, P.pond[1] + Math.sin(ang) * d]; } return inside(P.trough[0], P.trough[1]); }
  if (st === 'suckle' && a.mother) return inside(a.mother.x + Math.cos(a.mother.yaw) * 0.6, a.mother.z - Math.sin(a.mother.yaw) * 0.6);
  if (a.leader && st !== 'flee') return inside(a.leader.x + (r() - 0.5) * 6, a.leader.z + (r() - 0.5) * 6);
  return inside(P.x0 + r() * (P.x1 - P.x0), P.z0 + r() * (P.z1 - P.z0));
}
