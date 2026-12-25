// Soldier: lives in the barracks of the desert base, with drill and duty there in olive green.
// Change the hours, the clothes and how far he moves about while working in SETTINGS; where he works is
// workplace() below, chosen once for each man. The day itself (asleep, the walk to work, work, lunch, home)
// is in common.js, the same for every job.
import { pick } from '../shared/util.js';
import { AIRPORT, BASE, NEWSITES } from '../../world.js';
import { nearestSchool } from '../human_common.js';

export const SETTINGS = { FROM: 6.5, TO: 14, FRIDAY_OFF: false, WORK: 'work', SPREAD: 18, CLOTHES: { shirt: 0x4a5a32, trousers: 0x4a5a32, hat: 'peak', hatCol: 0x3e4a2a, vest: 0x4a5a32 } };

// where he works: [x, z]. `sys` is the creature system, `r` its random numbers.
export function workplace(sys, a, r) {
  return [BASE.x + (r() - 0.5) * BASE.r * 0.6, BASE.z + (r() - 0.5) * BASE.r * 0.6];
}

// where the soldiers sleep: the barracks inside the base
export function barracks(sys, a) { const ang = a.seed * 6.283; return [BASE.x + Math.sin(ang) * BASE.r * 0.45, BASE.z + Math.cos(ang) * BASE.r * 0.45]; }
