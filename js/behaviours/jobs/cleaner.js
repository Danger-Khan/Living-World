// Street cleaner: sweeps his own stretch of street in the early morning, in an orange overall.
// Change the hours, the clothes and how far he moves about while working in SETTINGS; where he works is
// workplace() below, chosen once for each man. The day itself (asleep, the walk to work, work, lunch, home)
// is in common.js, the same for every job.
import { pick } from '../shared/util.js';
import { AIRPORT, BASE, NEWSITES } from '../../world.js';
import { nearestSchool } from '../human_common.js';

export const SETTINGS = { FROM: 6.5, TO: 12.5, WORK: 'work', SPREAD: 24, CLOTHES: { shirt: 0xe0661a, trousers: 0xe0661a, noHat: true } };

// where he works: [x, z]. `sys` is the creature system, `r` its random numbers.
export function workplace(sys, a, r) {
  return sys.sidewalk();
}
