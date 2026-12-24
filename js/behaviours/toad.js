// Asian common toad: shelters by day, comes out at night to catch insects under the village lamps,
// and calls in May and June. The hop itself is in shared/hopping.js.
import { rnd } from './shared/util.js';

export const SETTINGS = {
  SHELTER_SHARE_BY_DAY: 0.95,      // share of daytime bouts spent sheltering; the rest it sits out
  DAY_BOUT_S: [600, 2400],         // how long a daytime bout lasts, seconds
  CALLING_MONTHS: [5, 6],          // months it calls in (1 = January)
  CHORUS_SHARE: 0.3,               // share of night bouts spent calling in those months
  CHORUS_S: [60, 300],
  NIGHT_BOUT_S: [60, 300],         // how long a night bout of catching insects lasts, seconds
  SECONDS_BETWEEN_HOPS: [2, 8],
  WANDER_M: 4,                     // how far from its lamp it hops, metres
  HOP_RATE: 3,
  HIDING_STATES: ['hide', 'shelter'],
  HOPPING_STATES: ['hop', 'bugs'],
};
const K = SETTINGS;

export function decide(a, E, r) {
  if (E.day) return [r() < K.SHELTER_SHARE_BY_DAY ? 'shelter' : 'rest', rnd(r, ...K.DAY_BOUT_S)];
  if (K.CALLING_MONTHS.includes(E.month) && r() < K.CHORUS_SHARE) return ['chorus', rnd(r, ...K.CHORUS_S)];
  return ['bugs', rnd(r, ...K.NIGHT_BOUT_S)];
}
export const home = (a) => a.lamp;
