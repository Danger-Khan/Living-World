// Water buffalo: graze in the morning and evening, wallow in the river through the heat of the
// day, and rest together at night. One herd by the river.
import { herdTarget, boutMinutes } from './shared/herd.js';

export const SETTINGS = {
  NIGHT_LIE_MIN: [40, 90],
  WALLOW_FROM_HOUR: 10.5, WALLOW_TO_HOUR: 16.5, // the hours they spend in the water
  WALLOW_ABOVE_C: 22,              // only when it is warmer than this
  WALLOW_HOT_C: 30,                // earlier/longer wallowing on very hot days
  WALLOW_MIN: [30, 90],
  GRAZE_SHARE: 0.75,               // the rest of the time grazing; otherwise walking
  GRAZE_MIN: [20, 60], WALK_MIN: [2, 5],
  RAIN_LIE_ABOVE: 0.65,            // settle down in heavy rain instead of wandering
  HERD_SPREAD_M: 9,
  KEEP_NEAR_LEADER_M: 14,
  RANGE_M: 20,
  COUNTRY: null,                   // anywhere near where they are
  FLEE_M: 25,
};
const K = SETTINGS;

export function decide(S, a, E) {
  const r = this.r, minutes = boutMinutes(r, a), hourShift = E.h + a.offset;
  const prev = a.state;

  // Rest together at night
  if (!E.day) return ['lie', minutes(...K.NIGHT_LIE_MIN)];

  // Heavy rain: buffalo often settle down rather than walking around unnecessarily
  if (E.rain > K.RAIN_LIE_ABOVE && prev !== 'wallow' && r() < 0.45) {
    return ['lie', minutes(...K.GRAZE_MIN)];
  }

  // Expand the wallowing window slightly on very hot days (> 30 °C)
  const hot = E.temp >= K.WALLOW_HOT_C;
  const wallowFrom = hot ? K.WALLOW_FROM_HOUR - 1 : K.WALLOW_FROM_HOUR;
  const wallowTo = hot ? K.WALLOW_TO_HOUR + 1 : K.WALLOW_TO_HOUR;
  if (hourShift > wallowFrom && hourShift < wallowTo && E.temp > K.WALLOW_ABOVE_C) {
    // Brief stretch/walk out of the water occasionally instead of looping indefinitely
    if (prev === 'wallow' && r() < 0.15) return ['walk', minutes(...K.WALK_MIN)];
    return ['wallow', minutes(...K.WALLOW_MIN)];
  }

  // State continuity: after a short walk, favor returning to grazing
  const grazeChance = prev === 'walk' ? Math.min(0.92, K.GRAZE_SHARE + 0.15) : K.GRAZE_SHARE;
  return r() < grazeChance ? ['graze', minutes(...K.GRAZE_MIN)] : ['walk', minutes(...K.WALK_MIN)];
}

export function target(S, a, st) { return herdTarget.call(this, S, a, st, K); }
