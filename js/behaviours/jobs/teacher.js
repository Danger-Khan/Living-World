// Teacher: at the school nearest his home, by the gate and the classrooms.
// Change the hours, the clothes and how far he moves about while working in SETTINGS; where he works is
// workplace() below, chosen once for each man. The day itself (asleep, the walk to work, work, lunch, home)
// is in common.js, the same for every job.
import { pick } from '../shared/util.js';
import { AIRPORT, BASE, NEWSITES } from '../../world.js';
import { nearestSchool } from '../human_common.js';

export const SETTINGS = { FROM: 7.5, TO: 14, WORK: 'stand', SPREAD: 10, CLOTHES: { shirt: [0xf2efe6, 0xd9d2c0], vest: 0x2a2a30 } };

// where he works: [x, z]. `sys` is the creature system, `r` its random numbers.
export function workplace(sys, a, r) {
  return nearestSchool.call(sys, a.home || [0, 0]).slice();
}
