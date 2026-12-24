// Goats: browse by day, rear up on their hind legs for high leaves, climb rocks; shelter at night,
// in rain and in the midday heat. Herds of nine in the badlands.
import { herdTarget, boutMinutes } from './shared/herd.js';
import { rnd } from './shared/util.js';

export const SETTINGS = {
  RAIN_TO_SHELTER: 0.4,            // rain (0 to 1) that sends them to rest
  HOT_C: 34, HOT_HOUR: 14, HOT_HALF_H: 2.5, // above 34 °C they rest from about 11:30 to 16:30
  REST_MIN: [20, 60],
  BROWSE_UPTO: 0.45, REAR_UPTO: 0.6, CLIMB_UPTO: 0.8, // shares of daytime bouts; the rest is walking
  BROWSE_MIN: [5, 25], REAR_S: [20, 60], CLIMB_MIN: [2, 6], WALK_MIN: [1, 4],
  HERD_SPREAD_M: 9,
  KEEP_NEAR_LEADER_M: 14,
  RANGE_M: 30,
  COUNTRY: 'barren',
  FLEE_M: 25,
};
const K = SETTINGS;

export function decide(S, a, E) {
  const r = this.r, minutes = boutMinutes(r, a), hourShift = E.h + a.offset;
  if (!E.day || E.rain > K.RAIN_TO_SHELTER || (E.temp > K.HOT_C && Math.abs(hourShift - K.HOT_HOUR) < K.HOT_HALF_H)) return ['rest', minutes(...K.REST_MIN)];
  const q = r(); return q < K.BROWSE_UPTO ? ['browse', minutes(...K.BROWSE_MIN)] : q < K.REAR_UPTO ? ['rear', rnd(r, ...K.REAR_S)] : q < K.CLIMB_UPTO ? ['climb', minutes(...K.CLIMB_MIN)] : ['walk', minutes(...K.WALK_MIN)];
}
export function target(S, a, st) { return herdTarget.call(this, S, a, st, K); }
