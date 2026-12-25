// Police officer: on duty at the police station, standing guard at the gate or walking a short beat.
// Change the hours, the clothes and how far he moves about while working in SETTINGS; where he works is
// workplace() below, chosen once for each man. The day itself (asleep, the walk to work, work, lunch, home)
// is in common.js, the same for every job.
import { pick } from '../shared/util.js';
import { AIRPORT, BASE, NEWSITES } from '../../world.js';
import { nearestSchool } from '../human_common.js';

export const SETTINGS = { FROM: 8, TO: 16, FRIDAY_OFF: false, WORK: 'stand', SPREAD: 10, CLOTHES: { shirt: 0x1c1c1e, trousers: 0xa8956a, hat: 'peak', hatCol: 0x1c1c1e } };

// where he works: [x, z]. `sys` is the creature system, `r` its random numbers.
export function workplace(sys, a, r) {
  const s = (sys.ctx?.city?.places?.civic || []).find((c) => c.name === 'police_station');
  return s ? [s.cx, s.cz + 14] : sys.sidewalk();
}
