// Truck driver: at the truck yard on the new land, by the lorries.
// Change the hours, the clothes and how far he moves about while working in SETTINGS; where he works is
// workplace() below, chosen once for each man. The day itself (asleep, the walk to work, work, lunch, home)
// is in common.js, the same for every job.
import { pick } from '../shared/util.js';
import { AIRPORT, BASE, NEWSITES } from '../../world.js';
import { nearestSchool } from '../human_common.js';

export const SETTINGS = { FROM: 7, TO: 18, LUNCH: [13, 13.75], WORK: 'stand', SPREAD: 12, CLOTHES: { shirt: 0x5a4a3a } };

// where he works: [x, z]. `sys` is the creature system, `r` its random numbers.
export function workplace(sys, a, r) {
  const s = NEWSITES.truckYard; return [s.x + (r() - 0.5) * s.hw, s.z + s.hd * 0.4];
}
