// Airport ground crew: on the apron by the terminal, in a hi-vis vest.
// Change the hours, the clothes and how far he moves about while working in SETTINGS; where he works is
// workplace() below, chosen once for each man. The day itself (asleep, the walk to work, work, lunch, home)
// is in common.js, the same for every job.
import { pick } from '../shared/util.js';
import { AIRPORT, BASE, NEWSITES } from '../../world.js';
import { nearestSchool } from '../human_common.js';

export const SETTINGS = { FROM: 7, TO: 19, LUNCH: [13, 13.75], FRIDAY_OFF: false, WORK: 'work', SPREAD: 30, CLOTHES: { shirt: 0x2a3a5a, trousers: 0x2a3a5a, vest: 0xd4ff1a } };

// where he works: [x, z]. `sys` is the creature system, `r` its random numbers.
export function workplace(sys, a, r) {
  return [AIRPORT.x + (r() - 0.5) * AIRPORT.hw, AIRPORT.z + AIRPORT.hd + 6];
}
