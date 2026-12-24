// Asian common toad: shelters by day, comes out at night to catch insects under the village lamps,
// and calls in May and June. The hop itself is in shared/hopping.js.
import { rnd } from './shared/util.js';

export const SETTINGS = {
  SHELTER_SHARE_BY_DAY: 0.95,      // share of daytime bouts spent sheltering; the rest it sits out
  DAY_BOUT_S: [600, 2400],         // how long a daytime bout lasts, seconds
  CALLING_MONTHS: [5, 6],          // months it calls in (1 = January)
  CHORUS_SHARE: 0.3,               // share of night bouts spent calling in those months
  CHORUS_S: [60, 300],
  NIGHT_BOUT_S: [60, 300],         // how long a night bout of catching insects lasts, seconds
  RAIN_ACTIVE_ABOVE: 0.25,         // damp/rainy nights draw toads out slightly more
  COLD_SHELTER_C: 12,              // chilly nights suppress calling and cut bouts short
  SECONDS_BETWEEN_HOPS: [2, 8],
  WANDER_M: 4,                     // how far from its lamp it hops, metres
  HOP_RATE: 3,
  HIDING_STATES: ['hide', 'shelter'],
  HOPPING_STATES: ['hop', 'bugs'],
};
const K = SETTINGS;

export function decide(a, E, r) {
  const prev = a.state;
  const rain = E.rain ?? 0;
  const temp = E.temp ?? 24;

  // Daytime: mostly shelter (rain keeps it tucked in even more reliably)
  if (E.day) {
    const shelterChance = rain > 0.5 ? 0.99 : K.SHELTER_SHARE_BY_DAY;
    const next = r() < shelterChance ? (prev === 'shelter' && r() < 0.2 ? 'hide' : 'shelter') : 'rest';
    return [next, rnd(r, ...K.DAY_BOUT_S)];
  }

  // Cold nights: stay sheltered/quiet rather than calling
  if (temp < K.COLD_SHELTER_C && r() < 0.7) {
    return ['shelter', rnd(r, ...K.NIGHT_BOUT_S)];
  }

  // Breeding months: call in a chorus, avoiding back-to-back chorus loops
  const inCallingSeason = E.month === K.CALLING_MONTHS[0] || E.month === K.CALLING_MONTHS[1];
  const chorusBoost = rain > K.RAIN_ACTIVE_ABOVE ? 0.1 : 0;
  if (inCallingSeason && prev !== 'chorus' && r() < Math.min(0.65, K.CHORUS_SHARE + chorusBoost)) {
    return ['chorus', rnd(r, ...K.CHORUS_S)];
  }

  // Night foraging under the lamps; occasional short hop bout after feeding
  const next = prev === 'bugs' && r() < 0.2 ? 'hop' : 'bugs';
  const dur = rain > K.RAIN_ACTIVE_ABOVE ? [K.NIGHT_BOUT_S[0], Math.round(K.NIGHT_BOUT_S[1] * 1.25)] : K.NIGHT_BOUT_S;
  return [next, rnd(r, ...dur)];
}

export const home = (a) => a.lamp;
