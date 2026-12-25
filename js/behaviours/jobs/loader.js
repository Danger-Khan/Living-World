// Loader: lifts and carries at the factory docks on the new land or on the port's quay, in a hi-vis vest.
// Change the hours, the clothes and how far he moves about while working in SETTINGS; where he works is
// workplace() below, chosen once for each man. The day itself (asleep, the walk to work, work, lunch, home)
// is in common.js, the same for every job.
import { pick } from '../shared/util.js';
import { AIRPORT, BASE, NEWSITES } from '../../world.js';
import { nearestSchool } from '../human_common.js';

export const SETTINGS = { FROM: 7, TO: 19, LUNCH: [13, 13.75], WORK: 'work', SPREAD: 10, CLOTHES: { vest: 0xd4ff1a, hat: 'hard', hatCol: 0xff7a1a } };

// where he works: [x, z]. `sys` is the creature system, `r` its random numbers.
export function workplace(sys, a, r) {
  const p = sys.ctx?.city?.places?.port; const h = a.home || [0, 0], docks = [[425, -214], [530, -214]];
  return !p || a.role === 'newlander' ? pick(r, docks).slice() : [p.cx + (r() - 0.5) * 30, p.cz - 6]; // newcomers at the factory docks, port men on the quay
}
