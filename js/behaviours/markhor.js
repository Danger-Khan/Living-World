// Markhor: wild goats of the mountain cliffs. They feed most in the early morning and late
// afternoon and rest at midday; in the winter rut the males lock horns. Females and young keep
// in a herd of about nine, adult males live alone.
import { herdTarget, boutMinutes } from './shared/herd.js';
import { rnd } from './shared/util.js';

export const SETTINGS = {
  NIGHT_REST_MIN: [40, 90],
  RUT_SHARE: 0.25,                 // in winter, share of a male's bouts spent fighting
  RUT_S: [20, 60],
  MORNING_FEED_H: 3.5,             // feeding peak: from sunrise for this many hours
  EVENING_FEED_H: 4,               // and for this many hours before sunset
  PEAK_GRAZE_SHARE: 0.7,           // in the peaks: grazing, else climbing
  PEAK_GRAZE_MIN: [15, 40], CLIMB_MIN: [1, 4],
  OFFPEAK_REST_SHARE: 0.65,        // outside the peaks: resting, else a little grazing
  REST_MIN: [30, 80], OFFPEAK_GRAZE_MIN: [10, 25],
  HERD_SPREAD_M: 9,
  KEEP_NEAR_LEADER_M: 14,
  RANGE_M: 25,
  COUNTRY: 'cliff',
  FLEE_M: 25,
};
const K = SETTINGS;

export function decide(S, a, E) {
  const r = this.r, minutes = boutMinutes(r, a), hourShift = E.h + a.offset;
  if (!E.day) return ['rest', minutes(...K.NIGHT_REST_MIN)];
  if (a.male && E.winter && r() < K.RUT_SHARE) return ['rut', rnd(r, ...K.RUT_S)];
  const peak = (hourShift > E.rise && hourShift < E.rise + K.MORNING_FEED_H) || (hourShift > E.set - K.EVENING_FEED_H && hourShift < E.set);
  return peak ? (r() < K.PEAK_GRAZE_SHARE ? ['graze', minutes(...K.PEAK_GRAZE_MIN)] : ['climb', minutes(...K.CLIMB_MIN)]) : (r() < K.OFFPEAK_REST_SHARE ? ['rest', minutes(...K.REST_MIN)] : ['graze', minutes(...K.OFFPEAK_GRAZE_MIN)]);
}
export function target(S, a, st) { return herdTarget.call(this, S, a, st, K); }
