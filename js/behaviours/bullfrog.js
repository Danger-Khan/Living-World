// Indian bullfrog: hides by day near the river bank, hops about at night, and calls in a chorus
// in the monsoon and after rain. The hop itself is in shared/hopping.js.
import { rnd } from './shared/util.js';

export const SETTINGS = {
  HIDE_SHARE_BY_DAY: 0.8,          // share of daytime bouts spent hidden; the rest it sits out in the open
  DAY_BOUT_S: [600, 2400],         // how long a daytime bout lasts, seconds
  CHORUS_SHARE: 0.5,               // share of night bouts spent calling, in the monsoon or after rain
  RAIN_FOR_CHORUS: 0.3,            // rain (0 to 1) that starts the calling outside the monsoon
  CHORUS_S: [120, 600],            // how long it calls, seconds
  NIGHT_BOUT_S: [60, 300],         // how long a night bout of hopping lasts, seconds
  COLD_SHELTER_C: 14,              // below this temperature at night, mostly hide/shelter
  HOT_HIDE_C: 32,                  // above this temperature by day, hide more often
  SECONDS_BETWEEN_HOPS: [3, 12],
  WANDER_M: 10,                    // how far from its bit of bank it hops, metres
  HOP_RATE: 2.2,                   // hops a second while in the air (bigger is a quicker hop)
  HIDING_STATES: ['hide', 'shelter'],
  HOPPING_STATES: ['hop', 'bugs'],
};
// what the info panel says it is doing, where it differs from the toad's wording
export const LABELS = { bugs: 'snapping up insects along the bank', hop: 'hopping along the bank' };
const K = SETTINGS;

// what to do next: [state, seconds]
export function decide(a, E, r) {
  const prev = a.state;
  const temp = E.temp ?? 25;
  const wet = E.monsoon || E.rain > K.RAIN_FOR_CHORUS;

  // Daytime: mostly hide (even more so in heat); heavy rain triggers 'shelter'
  if (E.day) {
    const hideChance = temp > K.HOT_HIDE_C ? Math.min(0.95, K.HIDE_SHARE_BY_DAY + 0.12) : K.HIDE_SHARE_BY_DAY;
    if (E.rain > 0.6) return ['shelter', rnd(r, ...K.DAY_BOUT_S)];
    return [r() < hideChance ? 'hide' : 'rest', rnd(r, ...K.DAY_BOUT_S)];
  }

  // Cold nights: stay tucked away instead of hopping or calling
  if (temp < K.COLD_SHELTER_C && r() < 0.75) {
    return ['shelter', rnd(r, ...K.NIGHT_BOUT_S)];
  }

  // Monsoon or rain: alternate calling in a chorus with short hops/foraging
  if (wet && prev !== 'chorus' && r() < K.CHORUS_SHARE) {
    return ['chorus', rnd(r, ...K.CHORUS_S)];
  }

  // Mix in occasional 'bugs' foraging alongside normal 'hop' bouts
  const next = prev === 'hop' && r() < 0.35 ? 'bugs' : 'hop';
  return [next, rnd(r, ...K.NIGHT_BOUT_S)];
}

// the place it keeps coming back to
export const home = (a) => a.bank;
