// Goats: browse by day, rear up on their hind legs for high leaves, climb rocks; shelter at night,
// in rain and in the midday heat. Herds of nine in the badlands.
import { herdTarget, boutMinutes } from './shared/herd.js';
import { rnd } from './shared/util.js';

export const SETTINGS = {
  RAIN_TO_SHELTER: 0.4,            // rain (0 to 1) that sends them to rest
  RAIN_HEAVY: 0.72,                // heavy rain: longer shelter bouts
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
  const rain = E.rain ?? 0;
  const temp = E.temp ?? 25;
  const prev = a.state;

  // Shelter at night, in rain, or during hot midday windows
  const hotRest = temp > K.HOT_C && Math.abs(hourShift - K.HOT_HOUR) < K.HOT_HALF_H;
  if (!E.day || rain > K.RAIN_TO_SHELTER || hotRest) {
    const dur = rain > K.RAIN_HEAVY ? [K.REST_MIN[1], K.REST_MIN[1] + 20] : K.REST_MIN;
    return ['rest', minutes(...dur)];
  }

  // Morning/late-afternoon browsing nudge; slightly cooler temps encourage climbing
  const nearEdge = (E.sinceRise !== undefined && E.sinceRise >= 0 && E.sinceRise < 1.5) || (E.toSet !== undefined && E.toSet < 1.5);
  const browseCut = nearEdge ? Math.min(0.62, K.BROWSE_UPTO + 0.12) : K.BROWSE_UPTO;
  const rearCut = Math.max(browseCut, K.REAR_UPTO);
  const climbBoost = temp < 22 ? 0.06 : 0;
  const climbCut = Math.min(0.9, Math.max(rearCut, K.CLIMB_UPTO + climbBoost));

  const q = r();
  if (q < browseCut) return ['browse', minutes(...K.BROWSE_MIN)];
  if (q < rearCut && prev !== 'rear') return ['rear', rnd(r, ...K.REAR_S)];
  if (q < climbCut) return ['climb', minutes(...K.CLIMB_MIN)];
  return ['walk', minutes(...K.WALK_MIN)];
}

export function target(S, a, st) { return herdTarget.call(this, S, a, st, K); }
