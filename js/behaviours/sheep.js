// Sheep: forage 8 to 12 hours from dawn to dusk in bouts of 20 to 90 minutes, rest in between,
// rest at night, and run from people who come close. Flocks of fourteen keep tight round the leader.
import { herdTarget, boutMinutes } from './shared/herd.js';
import { rnd } from './shared/util.js';

export const SETTINGS = {
  NIGHT_LIE_MIN: [45, 90],
  FLEE_FROM_PEOPLE_M: 7,           // a person nearer than this makes them run
  FLEE_S: [6, 12],                 // how long they run, seconds
  FLEE_M: 25,                      // how far they run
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
  if (!E.day) return ['lie', minutes(...K.NIGHT_LIE_MIN)];
  if (this.nearHuman(a, K.FLEE_FROM_PEOPLE_M)) return ['flee', rnd(r, ...K.FLEE_S)];
  return r() < K.GRAZE_SHARE ? ['graze', minutes(...K.GRAZE_MIN)] : r() < K.WALK_SHARE_OF_REST ? ['walk', minutes(...K.WALK_MIN)] : ['lie', minutes(...K.LIE_MIN)];
}
export function target(S, a, st) { return herdTarget.call(this, S, a, st, K); }
