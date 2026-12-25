// Builder: on the tower under construction in the city, in a hard hat and hi-vis vest.
// Change the hours, the clothes and how far he moves about while working in SETTINGS; where he works is
// workplace() below, chosen once for each man. The day itself (asleep, the walk to work, work, lunch, home)
// is in common.js, the same for every job.
import { pick } from '../shared/util.js';
import { AIRPORT, BASE, NEWSITES } from '../../world.js';
import { nearestSchool } from '../human_common.js';

export const SETTINGS = { FROM: 7, TO: 17, LUNCH: [12.5, 13.5], WORK: 'work', SPREAD: 14, CLOTHES: { shirt: 0x8a7a64, hat: 'hard', hatCol: 0xf2c200, vest: 0xff7a1a } };

// where he works: [x, z]. `sys` is the creature system, `r` its random numbers.
export function workplace(sys, a, r) {
  const c = sys.ctx?.city?.places?.construction; return c ? [c[0] + (r() - 0.5) * 20, c[1] + 18] : sys.sidewalk();
}
