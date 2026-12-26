// The old man (Imaad's old_man model): retired. Up early, to the mosque for prayers, the morning sat
// with other old men talking, a rest at home after lunch, out again in the late afternoon, and home
// early. He walks slowly, a little bent, with his cane touching the ground (js/creatures.js).
// Change the numbers in SETTINGS to change the routine; the routine itself is in decide() below.
// Where he goes (the elders' circle near the mosque or the market, a short stroll) is in human_common.js.
// decide() runs as a method of the Creatures class (js/creatures.js), so `this` is the creature system.
import { rnd } from './shared/util.js';
import { isAsleep, prayerLead } from './human_common.js';

export const SETTINGS = {
  BED_FROM: 20, BED_TO: 21.5,          // early to bed (inside the 8 to 11 PM everyone keeps)
  WAKE_FROM: 6, WAKE_TO: 6.5,          // and early up
  ASLEEP_CHECK_S: [600, 1800],
  PRAYER_SHARE: 0.85,                  // most old men go to the mosque at sunset and Friday midday
  PRAYER_S: [600, 1200],
  MORNING_FROM: 7.5, MORNING_TO: 11.75, // sitting and talking with other old men
  REST_TO: 15.5,                       // lunch and a rest at home
  HOME_BY: 18.5,                       // home before dark most of the year
  SIT_SHARE: 0.7,                      // when out: share of turns sitting in the circle, else a short slow walk
  SIT_S: [900, 2400], WALK_S: [120, 420],
  HEAVY_RAIN: 0.3,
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
  const lead = prayerLead.call(this, a), ss = E.sinceSet ?? 9; // he sets off in time to walk to his mosque
  const fridayPrayer = E.friday && h > 12.75 - lead && h < 13.1, sunsetPrayer = ss > -0.1 - lead && ss < 0.05; // nobody sets off once the prayer has begun
  if ((fridayPrayer || sunsetPrayer) && a.state !== 'pray' && r() < K.PRAYER_SHARE) return turn(r, 'pray', K.PRAYER_S[0] + lead * 3600, K.PRAYER_S[1] + lead * 3600); // the walk there, then the prayer
  if ((E.rain ?? 0) > K.HEAVY_RAIN || (E.temp ?? 20) > 38) return turn(r, 'home', 900, 1800);
  const out = (h >= K.MORNING_FROM && h < K.MORNING_TO) || (h >= K.REST_TO && h < K.HOME_BY);
  if (!out) return turn(r, 'home', 900, 1800);
  return r() < K.SIT_SHARE ? turn(r, 'sit', ...K.SIT_S) : turn(r, 'walk', ...K.WALK_S);
}
