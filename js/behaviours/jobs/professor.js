// Professor: at the university on the new land or in the university area north of it, in a waistcoat.
// Change the hours, the clothes and how far he moves about while working in SETTINGS; where he works is
// workplace() below, chosen once for each man. The day itself (asleep, the walk to work, work, lunch, home)
// is in common.js, the same for every job.
import { pick } from '../shared/util.js';
import { AIRPORT, BASE, NEWSITES } from '../../world.js';
import { nearestSchool } from '../human_common.js';

export const SETTINGS = { FROM: 9, TO: 15.5, WORK: 'stand', SPREAD: 12, CLOTHES: { shirt: [0xf2efe6, 0xc8b89a], vest: 0x3a3226 } };

// where he works: [x, z]. `sys` is the creature system, `r` its random numbers.
export function workplace(sys, a, r) {
  // half of them teach in the university area's departments (its mapped buildings), the rest at the UET
  const dept = sys.ctx?.city?.places?.campus?.offices;
  if (dept?.length && a.seed % 1 < 0.5) { const d = dept[Math.floor((a.seed * 7.7 % 1) * dept.length)]; return [d[0] + 6, d[1] + 6]; }
  const s = NEWSITES.university; return [s.x + (r() - 0.5) * 20, s.z + s.hd + 4];
}
