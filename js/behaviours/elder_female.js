// The old woman (Imaad's old_woman model): retired. A quiet day at home, with the children about;
// she sits out at her door with the neighbours in the cool of the morning and the late afternoon,
// now and then walks slowly to a neighbour's house, and is home early.
// Change the numbers in SETTINGS to change the routine; the routine itself is in decide() below.
// Where she goes (her doorstep, a neighbour's door) is in human_common.js.
// decide() runs as a method of the Creatures class (js/creatures.js), so `this` is the creature system.
import { rnd } from './shared/util.js';
import { isAsleep } from './human_common.js';

export const SETTINGS = {
  BED_FROM: 20, BED_TO: 21,
  WAKE_FROM: 6, WAKE_TO: 6.75,
  ASLEEP_CHECK_S: [600, 1800],
  DOOR_TIMES: [[8.5, 11], [15.5, 17.75]], // sitting out at the door with the neighbours
  DOOR_SHARE: 0.55,                     // in those hours: share of turns sat out (else indoors)
  VISIT_SHARE: 0.12,                    // and share spent walking to a neighbour's
  SIT_S: [900, 2400], VISIT_S: [600, 1500], HOME_S: [900, 2400],
  HEAVY_RAIN: 0.2,
};
const K = SETTINGS;
const turn = (r, state, a, b) => [state, Math.max(15, Math.round(rnd(r, a, b)))];

export function sleepTimes(a, r) {
  a.sleepAt = K.BED_FROM + r() * (K.BED_TO - K.BED_FROM);
  a.wakeAt = K.WAKE_FROM + r() * (K.WAKE_TO - K.WAKE_FROM);
}

export function decide(a, E) {
  const r = this.r, h = E.h;
  if (isAsleep(a, h)) return turn(r, 'home', ...K.ASLEEP_CHECK_S);
  if ((E.rain ?? 0) > K.HEAVY_RAIN || (E.temp ?? 20) > 36 || (E.temp ?? 20) < 8) return turn(r, 'home', ...K.HOME_S);
  if (!K.DOOR_TIMES.some(([f, t]) => h >= f && h < t)) return turn(r, 'home', ...K.HOME_S);
  const x = r();
  if (x < K.DOOR_SHARE) return turn(r, 'sit', ...K.SIT_S);
  if (x < K.DOOR_SHARE + K.VISIT_SHARE) return turn(r, 'visit', ...K.VISIT_S);
  return turn(r, 'home', ...K.HOME_S);
}
