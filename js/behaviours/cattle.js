// Cattle: graze 6 to 10 hours a day in daylight and lie down 8 to 12 hours, mostly at night.
// Calves suckle near 06:00, 11:30 and 19:00. Herds of eight follow their leader.
import { herdTarget, boutMinutes } from './shared/herd.js';

export const SETTINGS = {
  SUCKLE_HOURS: [6, 11.5, 19],     // when calves suckle (hour of day)
  SUCKLE_WINDOW_H: 0.4,            // how close to those hours, in hours
  SUCKLE_MIN: [5, 12],             // minutes a feed lasts
  NIGHT_LIE_SHARE: 0.85,           // at night: share of bouts lying down (the rest standing)
  NIGHT_BOUT_MIN: [30, 90],
  RAIN_TO_STAND: 0.5,              // in rain above this (0 to 1) they stand still
  RAIN_STAND_MIN: [10, 30],
  MIDDAY_HOUR: 13, MIDDAY_HALF_H: 2, // the hot middle of the day, when they graze less
  GRAZE_SHARE: 0.62, GRAZE_SHARE_MIDDAY: 0.4,
  WALK_UPTO: 0.76, LIE_UPTO: 0.95, // the rest of the bouts: walk up to 0.76, lie up to 0.95, then stand
  GRAZE_MIN: [20, 70], WALK_MIN: [1, 4], LIE_MIN: [20, 60], STAND_MIN: [5, 15],
  HERD_SPREAD_M: 9,                // how far from the leader they graze
  KEEP_NEAR_LEADER_M: 14,          // farther than this from the leader and they walk back
  RANGE_M: 25,                     // how far a leader wanders in one go
  COUNTRY: 'farm',
  FLEE_M: 25,
};
const K = SETTINGS;

export function decide(S, a, E) {
  const r = this.r, minutes = boutMinutes(r, a), hourShift = E.h + a.offset; // each animal keeps its own timing
  if (a.calf && K.SUCKLE_HOURS.some((t) => Math.abs(hourShift - t) < K.SUCKLE_WINDOW_H)) return ['suckle', minutes(...K.SUCKLE_MIN)];
  if (!E.day) return [r() < K.NIGHT_LIE_SHARE ? 'lie' : 'stand', minutes(...K.NIGHT_BOUT_MIN)];
  if (E.rain > K.RAIN_TO_STAND) return ['stand', minutes(...K.RAIN_STAND_MIN)];
  const q = r(); const midday = Math.abs(hourShift - K.MIDDAY_HOUR) < K.MIDDAY_HALF_H;
  return q < (midday ? K.GRAZE_SHARE_MIDDAY : K.GRAZE_SHARE) ? ['graze', minutes(...K.GRAZE_MIN)] : q < K.WALK_UPTO ? ['walk', minutes(...K.WALK_MIN)] : q < K.LIE_UPTO ? ['lie', minutes(...K.LIE_MIN)] : ['stand', minutes(...K.STAND_MIN)];
}
export function target(S, a, st) { return herdTarget.call(this, S, a, st, K); }
