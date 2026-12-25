// Factory hand: at the factory or the factory estate on the new land, in a blue overall.
// Change the hours, the clothes and how far he moves about while working in SETTINGS; where he works is
// workplace() below, chosen once for each man. The day itself (asleep, the walk to work, work, lunch, home)
// is in common.js, the same for every job.
import { pick } from '../shared/util.js';
import { AIRPORT, BASE, NEWSITES } from '../../world.js';
import { nearestSchool } from '../human_common.js';

export const SETTINGS = { FROM: 8, TO: 17, LUNCH: [13, 13.75], WORK: 'work', SPREAD: 12, CLOTHES: { shirt: 0x2a4a8a, trousers: 0x2a4a8a, hat: 'hard', hatCol: 0xf2f2f2 } };

// where he works: [x, z]. `sys` is the creature system, `r` its random numbers.
export function workplace(sys, a, r) {
  const s = NEWSITES[r() < 0.5 ? 'factory' : 'estate']; return [s.x + (r() - 0.5) * s.hw, s.z + s.hd + 4];
}
