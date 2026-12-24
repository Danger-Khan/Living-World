// Sheep: forage 8 to 12 hours from dawn to dusk in bouts of 20 to 90 minutes, rest in between,
// rest at night, and run from people who come close. Flocks of fourteen keep tight round the leader.
import { herdTarget, boutMinutes } from './shared/herd.js';
import { rnd } from './shared/util.js';

export const SETTINGS = {
  NIGHT_LIE_MIN: [45, 90],
  FLEE_FROM_PEOPLE_M: 7,           // a person nearer than this makes them run
  FLEE_S: [6, 12],                 // how long they run, seconds
  FLEE_M: 25,                      // how far they run
  RAIN_LIE_ABOVE: 0.55,            // heavy rain makes sheep lie down/huddle together
  HOT_C: 32, HOT_HOUR: 13.5, HOT_HALF_H: 2, // rest more during hot midday
  GRAZE_SHARE: 0.6,                // share of daytime bouts spent grazing
  WALK_SHARE_OF_REST: 0.15,        // of the other bouts, share spent walking (the rest lying down)
  GRAZE_MIN: [20, 90], WALK_MIN: [1, 3], LIE_MIN: [45, 90],
  HERD_SPREAD_M: 4,
  KEEP_NEAR_LEADER_M: 7,
  RANGE_M: 20,
  COUNTRY: 'farm',
};
const K = SETTINGS;

export function decide(S, a, E) {
  const r = this.r, minutes = boutMinutes(r, a);
  const prev = a.state;
  const rain = E.rain ?? 0;
  const temp = E.temp ?? 22;
  const hourShift = E.h + a.offset;

  // Flee immediately if a person comes too close (even at night)
  if (this.nearHuman(a, K.FLEE_FROM_PEOPLE_M)) {
    return ['flee', rnd(r, ...K.FLEE_S)];
  }

  // Nighttime rest
  if (!E.day) return ['lie', minutes(...K.NIGHT_LIE_MIN)];

  // Heavy rain: flock settles down rather than grazing openly
  if (rain > K.RAIN_LIE_ABOVE && r() < 0.7) {
    return ['lie', minutes(...K.LIE_MIN)];
  }

  // Midday heat reduces grazing slightly; dawn/dusk and post-walk favor grazing
  const hotMidday = temp > K.HOT_C && Math.abs(hourShift - K.HOT_HOUR) < K.HOT_HALF_H;
  const nearEdge = (E.sinceRise !== undefined && E.sinceRise >= 0 && E.sinceRise < 1.5) || (E.toSet !== undefined && E.toSet < 1.5);
  let grazeShare = K.GRAZE_SHARE;
  if (hotMidday) grazeShare -= 0.18;
  else if (nearEdge) grazeShare += 0.1;
  if (prev === 'walk' || prev === 'flee') grazeShare += 0.08;

  const q = r();
  if (q < grazeShare) return ['graze', minutes(...K.GRAZE_MIN)];
  return r() < K.WALK_SHARE_OF_REST
    ? ['walk', minutes(...K.WALK_MIN)]
    : ['lie', minutes(...K.LIE_MIN)];
}

export function target(S, a, st) { return herdTarget.call(this, S, a, st, K); }
