// Where a herd animal goes for a state, shared by every herd animal: water to drink, deep water to
// wallow in, its mother to suckle, away from danger, near the herd's leader, or somewhere in its
// own kind of country. Each animal's file gives the numbers in its SETTINGS.
// These functions run as methods of the Creatures class (js/creatures.js), so `this` is the creature system.
import { TAU, rnd } from './util.js';

export function herdTarget(S, a, st, K) {
  const r = this.r;
  if (st === 'drink') return this.riverPoint(0.15, 0.45, false).slice(0, 2);
  if (st === 'wallow') { const p = this.riverPoint(0.5, 0.75, true); a.waterY = p[2]; return [p[0], p[1]]; }
  if (st === 'suckle' && a.mother) return [a.mother.x + Math.cos(a.mother.yaw) * 0.6, a.mother.z - Math.sin(a.mother.yaw) * 0.6];
  if (st === 'flee') { const ang = r() * TAU; return [a.x + Math.cos(ang) * K.FLEE_M, a.z + Math.sin(ang) * K.FLEE_M]; }
  if (a.leader && st !== 'rut') { const L = a.leader, sp = K.HERD_SPREAD_M; return [L.x + (r() - 0.5) * sp * 2, L.z + (r() - 0.5) * sp * 2]; }
  return this.sample(K.COUNTRY, [a.x, a.z, K.RANGE_M]);
}
// "minutes(lo, hi)": a bout length in seconds, stretched or shortened by the animal's own bout factor
export const boutMinutes = (r, a) => (lo, hi) => rnd(r, lo, hi) * 60 * a.bout;
