// Shop worker: keeps a shop in the village bazaar or the city market, standing at its front.
// Change the hours, the clothes and how far he moves about while working in SETTINGS; where he works is
// workplace() below, chosen once for each man. The day itself (asleep, the walk to work, work, lunch, home)
// is in common.js, the same for every job.
import { pick } from '../shared/util.js';
import { AIRPORT, BASE, NEWSITES } from '../../world.js';
import { nearestSchool } from '../human_common.js';

export const SETTINGS = { FROM: 10, TO: 21, LUNCH: [14, 14.75], WORK: 'stand', SPREAD: 2.5, CLOTHES: null };

// where he works: [x, z]. `sys` is the creature system, `r` its random numbers.
export function workplace(sys, a, r) {
  const bz = sys.ctx?.village?.bazaar?.spots || [], m = (sys.ctx?.city?.places?.markets || []).map((o) => [o.x ?? o[0], o.z ?? o[1]]).filter((p) => Number.isFinite(p[0]));
  const all = a.role === 'villager' && bz.length ? bz : [...m, ...bz];
  const h = a.home || [0, 0], near = (L) => L.reduce((b, p) => (Math.hypot(p[0] - h[0], p[1] - h[1]) < Math.hypot(b[0] - h[0], b[1] - h[1]) ? p : b), L[0]); // the nearest to his home
  const close = all.filter((p) => Math.hypot(p[0] - h[0], p[1] - h[1]) < Math.hypot(near(all)[0] - h[0], near(all)[1] - h[1]) + 60);
  return all.length ? pick(r, close).slice() : sys.sidewalk();
}
