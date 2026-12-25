// Office worker: a desk job in the small offices on the new land, or an office in the city.
// Change the hours, the clothes and how far he moves about while working in SETTINGS; where he works is
// workplace() below, chosen once for each man. The day itself (asleep, the walk to work, work, lunch, home)
// is in common.js, the same for every job.
import { pick } from '../shared/util.js';
import { AIRPORT, BASE, NEWSITES } from '../../world.js';
import { nearestSchool } from '../human_common.js';

export const SETTINGS = { FROM: 9, TO: 17, LUNCH: [13, 14], WORK: 'stand', SPREAD: 5, CLOTHES: { shirt: [0xe8ecf0, 0xc8d8e8, 0xf2efe6], trousers: [0x2a2f3a, 0x3a3a3a] } };

// where he works: [x, z]. `sys` is the creature system, `r` its random numbers.
export function workplace(sys, a, r) {
  const D = sys.app?.offices?.doors || [], O = sys.ctx?.city?.places?.offices || [], all = [...D, ...O.map((o) => [o.x ?? o[0], o.z ?? o[1]])].filter((p) => Number.isFinite(p[0]) && Number.isFinite(p[1]));
  const h = a.home || [0, 0], near = (L) => L.reduce((b, p) => (Math.hypot(p[0] - h[0], p[1] - h[1]) < Math.hypot(b[0] - h[0], b[1] - h[1]) ? p : b), L[0]); // the nearest to his home
  return all.length ? near(all).slice() : sys.sidewalk();
}
