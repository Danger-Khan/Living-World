// Indian bullfrog: hides by day near the river bank, hops about at night, and calls in a chorus
// in the monsoon and after rain. The hop itself is in shared/hopping.js.
import { rnd } from './shared/util.js';

export const SETTINGS = {
  HIDE_SHARE_BY_DAY: 0.8,          // share of daytime bouts spent hidden; the rest it sits out in the open
  DAY_BOUT_S: [600, 2400],         // how long a daytime bout lasts, seconds
  CHORUS_SHARE: 0.5,               // share of night bouts spent calling, in the monsoon or after rain
  RAIN_FOR_CHORUS: 0.3,            // rain (0 to 1) that starts the calling outside the monsoon
  CHORUS_S: [120, 600],            // how long it calls, seconds
  NIGHT_BOUT_S: [60, 300],         // how long a night bout of hopping lasts, seconds
  SECONDS_BETWEEN_HOPS: [3, 12],
  WANDER_M: 10,                    // how far from its bit of bank it hops, metres
  HOP_RATE: 2.2,                   // hops a second while in the air (bigger is a quicker hop)
  HIDING_STATES: ['hide', 'shelter'],
  HOPPING_STATES: ['hop', 'bugs'],
};
const K = SETTINGS;

// what to do next: [state, seconds]
export function decide(a, E, r) {
  if (E.day) return [r() < K.HIDE_SHARE_BY_DAY ? 'hide' : 'rest', rnd(r, ...K.DAY_BOUT_S)];
  if ((E.monsoon || E.rain > K.RAIN_FOR_CHORUS) && r() < K.CHORUS_SHARE) return ['chorus', rnd(r, ...K.CHORUS_S)];
  return ['hop', rnd(r, ...K.NIGHT_BOUT_S)];
}
// the place it keeps coming back to
export const home = (a) => a.bank;
