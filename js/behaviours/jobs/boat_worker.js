// Boat worker: at the port's fishing jetty from early morning, mending nets and loading the catch.
// Change the hours, the clothes and how far he moves about while working in SETTINGS; where he works is
// workplace() below, chosen once for each man. The day itself (asleep, the walk to work, work, lunch, home)
// is in common.js, the same for every job.
import { pick } from '../shared/util.js';
import { AIRPORT, BASE, NEWSITES } from '../../world.js';
import { nearestSchool } from '../human_common.js';

export const SETTINGS = { FROM: 6.75, TO: 13, WORK: 'work', SPREAD: 20, CLOTHES: { shirt: 0x3a5a6a, noHat: true } };

// where he works: [x, z]. `sys` is the creature system, `r` its random numbers.
export function workplace(sys, a, r) {
  const p = sys.ctx?.city?.places?.port; return p ? [p.cx + (r() - 0.5) * 40, p.cz - 4] : sys.sidewalk();
}
