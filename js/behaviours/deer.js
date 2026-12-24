// Chital (spotted deer) in the forest. In the cool months they feed before sunrise and from late
// afternoon until midnight, rest at midday and sleep before sunrise, and drink about twice a day;
// in the hot months they rest in the shade and are most active near dusk. Herds of eleven.
import { herdTarget, boutMinutes } from './shared/herd.js';
import { rnd } from './shared/util.js';

export const SETTINGS = {
  HOT_MONTHS: [4, 8],              // April to August (first and last month)
  SLEEP_FROM_HOUR: 1,              // they sleep from 01:00 until half an hour before sunrise
  SLEEP_MIN: [30, 90],
  DRINK_HOURS: [8, 17.5],          // when they go down to drink
  DRINK_WINDOW_H: 0.4,
  DRINK_MIN: [6, 12],
  MIDDAY_FROM: 11, MIDDAY_TO: 15.5, // the midday rest
  MIDDAY_REST_SHARE: 0.8,          // resting, else on the alert
  REST_MIN: [20, 60], HOT_REST_MIN: [20, 50],
  HOT_ACTIVE_BEFORE_SET_H: 2,      // in the hot months they rest until this long before sunset
  GRAZE_SHARE: 0.75, WALK_SHARE_OF_REST: 0.5,
  GRAZE_MIN: [10, 40], WALK_MIN: [1, 3], ALERT_S: [20, 90],
  HERD_SPREAD_M: 9,
  KEEP_NEAR_LEADER_M: 14,
  RANGE_M: 35,
  COUNTRY: 'forest',
  FLEE_M: 25,
};
const K = SETTINGS;

export function decide(S, a, E) {
  const r = this.r, minutes = boutMinutes(r, a), hourShift = E.h + a.offset;
  const hot = E.month >= K.HOT_MONTHS[0] && E.month <= K.HOT_MONTHS[1];
  if (hourShift > K.SLEEP_FROM_HOUR && hourShift < E.rise - 0.5) return ['sleep', minutes(...K.SLEEP_MIN)];
  if (K.DRINK_HOURS.some((t) => Math.abs(hourShift - t) < K.DRINK_WINDOW_H) && !a.drank) { a.drank = true; return ['drink', minutes(...K.DRINK_MIN)]; }
  if (Math.abs(hourShift - 12) > 1) a.drank = false;
  if (hourShift > K.MIDDAY_FROM && hourShift < K.MIDDAY_TO) return [r() < K.MIDDAY_REST_SHARE ? 'rest' : 'alert', minutes(...K.REST_MIN)];
  if (hot && E.day && E.toSet > K.HOT_ACTIVE_BEFORE_SET_H) return ['rest', minutes(...K.HOT_REST_MIN)];
  return r() < K.GRAZE_SHARE ? ['graze', minutes(...K.GRAZE_MIN)] : r() < K.WALK_SHARE_OF_REST ? ['walk', minutes(...K.WALK_MIN)] : ['alert', rnd(r, ...K.ALERT_S)];
}
export function target(S, a, st) { return herdTarget.call(this, S, a, st, K); }
