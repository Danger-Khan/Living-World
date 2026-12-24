// Water buffalo: graze in the morning and evening, wallow in the river through the heat of the
// day, and rest together at night. One herd by the river.
import { herdTarget, boutMinutes } from './shared/herd.js';

export const SETTINGS = {
  NIGHT_LIE_MIN: [40, 90],
  WALLOW_FROM_HOUR: 10.5, WALLOW_TO_HOUR: 16.5, // the hours they spend in the water
  WALLOW_ABOVE_C: 22,              // only when it is warmer than this
  WALLOW_MIN: [30, 90],
  GRAZE_SHARE: 0.75,               // the rest of the time grazing; otherwise walking
  GRAZE_MIN: [20, 60], WALK_MIN: [2, 5],
  HERD_SPREAD_M: 9,
  KEEP_NEAR_LEADER_M: 14,
  RANGE_M: 20,
  COUNTRY: null,                   // anywhere near where they are
  FLEE_M: 25,
};
const K = SETTINGS;

export function decide(S, a, E) {
  const r = this.r, minutes = boutMinutes(r, a), hourShift = E.h + a.offset;
  if (!E.day) return ['lie', minutes(...K.NIGHT_LIE_MIN)];
  if (hourShift > K.WALLOW_FROM_HOUR && hourShift < K.WALLOW_TO_HOUR && E.temp > K.WALLOW_ABOVE_C) return ['wallow', minutes(...K.WALLOW_MIN)];
  return r() < K.GRAZE_SHARE ? ['graze', minutes(...K.GRAZE_MIN)] : ['walk', minutes(...K.WALK_MIN)];
}
export function target(S, a, st) { return herdTarget.call(this, S, a, st, K); }
