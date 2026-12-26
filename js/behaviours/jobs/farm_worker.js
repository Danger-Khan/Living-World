// Farm worker: out in the fields near home from dawn, with a rest at midday.
// Change the hours, the clothes and how far he moves about while working in SETTINGS; where he works is
// workplace() below, chosen once for each man. The day itself (asleep, the walk to work, work, lunch, home)
// is in common.js, the same for every job.
import { pick } from '../shared/util.js';
import { AIRPORT, BASE, NEWSITES } from '../../world.js';
import { nearestSchool } from '../human_common.js';

export const SETTINGS = { FROM: 6.75, TO: 17.5, LUNCH: [12.5, 13.5], WORK: 'work', SPREAD: 30, CLOTHES: null };

// where he works: [x, z]. `sys` is the creature system, `r` its random numbers.
export function workplace(sys, a, r) {
  const h = a.home || [0, 0]; return sys.sample('farm', [h[0], h[1] + 30, 40]);
}
