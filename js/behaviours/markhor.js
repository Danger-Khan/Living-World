// Markhor: wild goats of the mountain cliffs. They feed most in the early morning and late
// afternoon and rest at midday; in the winter rut the males lock horns. Females and young keep
// in a herd of about nine, adult males live alone.
import { herdTarget, boutMinutes } from './shared/herd.js';
import { rnd } from './shared/util.js';

export const SETTINGS = {
  // --- Night & rest ---
  NIGHT_REST_MIN: [40, 90],
  NIGHT_ALERT_CHANCE: 0.08,        // brief watchfulness if startled or on windy nights

  // --- Winter rut ---
  RUT_SHARE: 0.25,                 // in winter, share of a male's bouts spent fighting
  RUT_SOLO_BONUS: 0.1,             // adult males are more assertive during peak rut
  RUT_S: [20, 60],

  // --- Feeding peaks ---
  MORNING_FEED_H: 3.5,             // feeding peak: from sunrise for this many hours
  EVENING_FEED_H: 4,               // and for this many hours before sunset
  PEAK_GRAZE_SHARE: 0.7,           // in the peaks: grazing, else climbing
  PEAK_GRAZE_MIN: [15, 40],
  CLIMB_MIN: [1, 4],

  // --- Off-peak & midday ---
  OFFPEAK_REST_SHARE: 0.65,        // outside the peaks: resting, else a little grazing
  REST_MIN: [30, 80],
  OFFPEAK_GRAZE_MIN: [10, 25],

  // --- Weather & thermal limits ---
  RAIN_REST_ABOVE: 0.55,           // heavy rain sends markhor to shelter on ledges
  RAIN_HEAVY: 0.75,                // very heavy rain lengthens ledge shelter
  HOT_C: 30,                       // hot midday increases off-peak resting
  COLD_C: 6,                       // cold clear mornings boost active feeding/warming up

  // --- Vigilance & humans ---
  ALERT_FROM_PEOPLE_M: 18,         // pause to watch if a person gets close on the cliffs
  FLEE_FROM_PEOPLE_M: 9,           // run if they close the gap
  ALERT_S: [15, 40],
  FLEE_S: [8, 16],

  // --- Herd spacing ---
  HERD_SPREAD_M: 9,
  KEEP_NEAR_LEADER_M: 14,
  RANGE_M: 25,
  COUNTRY: 'cliff',
  FLEE_M: 25,
};
const K = SETTINGS;

/**
 * Helper: determine whether the animal is inside its morning or evening feeding peak.
 */
function isPeakHour(hourShift, rise, set) {
  return (hourShift > rise && hourShift < rise + K.MORNING_FEED_H)
    || (hourShift > set - K.EVENING_FEED_H && hourShift < set);
}

/**
 * Helper: compute daytime grazing probability based on peak window, temperature, and previous state.
 */
function peakGrazeChance(temp, prev) {
  let share = K.PEAK_GRAZE_SHARE;
  if (temp <= K.COLD_C) share += 0.08;        // graze more actively to stay warm
  if (prev === 'climb') share += 0.12;        // after climbing to a ledge, settle and feed
  if (prev === 'rest') share += 0.06;         // hungry after a long rest
  return share > 0.9 ? 0.9 : share;
}

export function decide(S, a, E) {
  const r = this.r;
  const minutes = boutMinutes(r, a);
  const hourShift = E.h + a.offset;
  const prev = a.state;
  const rain = E.rain ?? 0;
  const temp = E.temp ?? 18;

  // 1. Threat awareness: react to nearby humans before routine decisions
  if (typeof this.nearHuman === 'function') {
    if (this.nearHuman(a, K.FLEE_FROM_PEOPLE_M)) {
      return ['flee', rnd(r, ...K.FLEE_S)];
    }
    if (prev !== 'alert' && this.nearHuman(a, K.ALERT_FROM_PEOPLE_M)) {
      return ['alert', rnd(r, ...K.ALERT_S)];
    }
  }

  // 2. Nighttime routine: rest on high ledges, with rare brief watchfulness
  if (!E.day) {
    if (prev !== 'alert' && r() < K.NIGHT_ALERT_CHANCE) {
      return ['alert', rnd(r, ...K.ALERT_S)];
    }
    return ['rest', minutes(...K.NIGHT_REST_MIN)];
  }

  // 3. Rain sheltering: avoid climbing slick cliffs during heavy rain
  if (rain > K.RAIN_REST_ABOVE) {
    const dur = rain > K.RAIN_HEAVY
      ? [K.REST_MIN[0] + 15, K.REST_MIN[1] + 20]
      : K.REST_MIN;
    return ['rest', minutes(...dur)];
  }

  // 4. Winter rut: males lock horns, avoiding endless back-to-back bouts
  if (a.male && E.winter && prev !== 'rut') {
    const rutChance = a.solo ? K.RUT_SHARE + K.RUT_SOLO_BONUS : K.RUT_SHARE;
    if (r() < rutChance) {
      return ['rut', rnd(r, ...K.RUT_S)];
    }
  }

  // 5. Peak feeding windows (early morning & late afternoon)
  if (isPeakHour(hourShift, E.rise, E.set)) {
    const grazeShare = peakGrazeChance(temp, prev);
    if (r() < grazeShare) {
      return ['graze', minutes(...K.PEAK_GRAZE_MIN)];
    }
    // Mix in occasional alert pauses when moving across ledges
    if (prev === 'climb' && r() < 0.25) {
      return ['alert', rnd(r, ...K.ALERT_S)];
    }
    return ['climb', minutes(...K.CLIMB_MIN)];
  }

  // 6. Off-peak midday: rest more reliably on hot days, with occasional ledge vigilance
  const restShare = temp > K.HOT_C
    ? Math.min(0.86, K.OFFPEAK_REST_SHARE + 0.16)
    : K.OFFPEAK_REST_SHARE;

  if (r() < restShare) {
    if (prev === 'rest' && r() < 0.12) {
      return ['alert', rnd(r, ...K.ALERT_S)];
    }
    return ['rest', minutes(...K.REST_MIN)];
  }

  return ['graze', minutes(...K.OFFPEAK_GRAZE_MIN)];
}

export function target(S, a, st) {
  return herdTarget.call(this, S, a, st, K);
}
