// Doctor or nurse: at the hospital on the new land, in a white coat.
// Change the hours, the clothes and how far he moves about while working in SETTINGS; where he works is
// workplace() below, chosen once for each man. The day itself (asleep, the walk to work, work, lunch, home)
// is in common.js, the same for every job.
import { pick } from '../shared/util.js';
import { AIRPORT, BASE, NEWSITES } from '../../world.js';
import { nearestSchool } from '../human_common.js';

export const SETTINGS = { FROM: 8, TO: 20, LUNCH: [13.5, 14.25], FRIDAY_OFF: false, WORK: 'stand', SPREAD: 8, CLOTHES: { shirt: 0xf4f4f4, trousers: [0xf4f4f4, 0x3a5a8a], noHat: true } };

// where he works: [x, z]. `sys` is the creature system, `r` its random numbers.
export function workplace(sys, a, r) {
  const s = NEWSITES.hospital; return [s.x + (r() - 0.5) * s.hw, s.z - s.hd - 4];
}
