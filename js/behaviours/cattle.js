// Cattle: graze 6 to 10 hours a day in daylight and lie down 8 to 12 hours, mostly at night.
// Calves suckle near 06:00, 11:30 and 19:00. Herds of eight follow their leader.
// Includes lightweight thermal, weather, rumination, and state-continuity logic.
import { herdTarget, boutMinutes } from './shared/herd.js';

export const SETTINGS = {
  // --- Calf feeding schedule ---
  SUCKLE_HOURS: [6, 11.5, 19],      // when calves suckle (hour of day)
  SUCKLE_WINDOW_H: 0.4,             // how close to those hours, in hours
  SUCKLE_MIN: [5, 12],              // minutes a feed lasts

  // --- Nighttime rest ---
  NIGHT_LIE_SHARE: 0.85,            // at night: share of bouts lying down (the rest standing)
  NIGHT_COLD_LIE_BOOST: 0.08,       // curl/lie down more on chilly nights
  NIGHT_BOUT_MIN: [30, 90],

  // --- Weather thresholds ---
  RAIN_TO_STAND: 0.5,               // in rain above this (0 to 1) they stand still
  RAIN_HEAVY: 0.75,                 // heavy rain: higher chance to huddle/stand quietly
  RAIN_STAND_MIN: [10, 30],
  HOT_C: 30,                        // above this, midday grazing drops and resting rises
  COOL_C: 14,                       // below this, cattle graze steadier and rest warmer

  // --- Daily rhythm ---
  DAWN_DUSK_GRAZE_BOOST: 0.12,      // peak grazing windows around morning & late afternoon
  MIDDAY_HOUR: 13,
  MIDDAY_HALF_H: 2,                 // the hot middle of the day, when they graze less
  GRAZE_SHARE: 0.62,
  GRAZE_SHARE_MIDDAY: 0.4,
  WALK_UPTO: 0.76,
  LIE_UPTO: 0.95,                   // walk up to 0.76, lie up to 0.95, then stand

  // --- Bout durations (minutes) ---
  GRAZE_MIN: [20, 70],
  GRAZE_HOT_MIN: [15, 45],          // shorter grazing bouts in strong heat
  WALK_MIN: [1, 4],
  LIE_MIN: [20, 60],
  LIE_HOT_MIN: [30, 75],            // longer rest/rumination bouts in heat
  STAND_MIN: [5, 15],

  // --- Herd spacing & navigation ---
  HERD_SPREAD_M: 9,                 // how far from the leader they graze
  KEEP_NEAR_LEADER_M: 14,           // farther than this from the leader and they walk back
  RANGE_M: 25,                      // how far a leader wanders in one go
  COUNTRY: 'farm',
  FLEE_M: 25,
};

const K = SETTINGS;

/**
 * Helper: determine whether the animal's shifted clock is in a prime grazing window
 * (early morning after dawn or late afternoon before dusk).
 */
function isPeakGrazeHour(hourShift) {
  const morning = hourShift >= 6 && hourShift <= 9.5;
  const evening = hourShift >= 15.5 && hourShift <= 18.5;
  return morning || evening;
}

/**
 * Helper: check if a calf is inside one of its scheduled suckling windows.
 */
function shouldSuckle(a, hourShift) {
  if (!a.calf) return false;
  if (a.state === 'suckle') return false; // avoid back-to-back feeds in the same window
  for (let i = 0; i < K.SUCKLE_HOURS.length; i++) {
    if (Math.abs(hourShift - K.SUCKLE_HOURS[i]) < K.SUCKLE_WINDOW_H) return true;
  }
  return false;
}

/**
 * Helper: compute the grazing probability for the current time, weather, and previous state.
 */
function computeGrazeShare(hourShift, temp, prev) {
  const midday = Math.abs(hourShift - K.MIDDAY_HOUR) < K.MIDDAY_HALF_H;
  let share = midday ? K.GRAZE_SHARE_MIDDAY : K.GRAZE_SHARE;

  // Dawn and late afternoon are natural peak feeding windows
  if (!midday && isPeakGrazeHour(hourShift)) {
    share += K.DAWN_DUSK_GRAZE_BOOST;
  }

  // Heat suppresses grazing; cool weather encourages steady feeding
  if (temp >= K.HOT_C) {
    share -= midday ? 0.14 : 0.08;
  } else if (temp <= K.COOL_C) {
    share += 0.06;
  }

  // State continuity: after a short walk, favor resuming grazing
  if (prev === 'walk') {
    share += 0.1;
  } else if (prev === 'graze' && midday && temp >= K.HOT_C) {
    share -= 0.1;
  }

  // Keep probability within a sensible range
  if (share < 0.2) return 0.2;
  if (share > 0.85) return 0.85;
  return share;
}

export function decide(S, a, E) {
  const r = this.r;
  const minutes = boutMinutes(r, a);
  const hourShift = E.h + a.offset; // each animal keeps its own timing
  const temp = E.temp ?? 22;
  const rain = E.rain ?? 0;
  const prev = a.state;

  // 1. Calves suckle on schedule (without looping twice in one window)
  if (shouldSuckle(a, hourShift)) {
    return ['suckle', minutes(...K.SUCKLE_MIN)];
  }

  // 2. Nighttime routine: mostly lying down and ruminating
  if (!E.day) {
    const lieChance = temp <= K.COOL_C
      ? Math.min(0.95, K.NIGHT_LIE_SHARE + K.NIGHT_COLD_LIE_BOOST)
      : K.NIGHT_LIE_SHARE;
    return [r() < lieChance ? 'lie' : 'stand', minutes(...K.NIGHT_BOUT_MIN)];
  }

  // 3. Rain response: stand still in moderate rain; huddle/lie occasionally in heavy rain
  if (rain > K.RAIN_TO_STAND) {
    if (rain > K.RAIN_HEAVY && prev === 'stand' && r() < 0.25) {
      return ['lie', minutes(...K.RAIN_STAND_MIN)];
    }
    return ['stand', minutes(...K.RAIN_STAND_MIN)];
  }

  // 4. Daytime grazing, walking, lying (ruminating), and standing
  const q = r();
  const grazeShare = computeGrazeShare(hourShift, temp, prev);
  const hot = temp >= K.HOT_C;

  if (q < grazeShare) {
    const dur = hot ? K.GRAZE_HOT_MIN : K.GRAZE_MIN;
    return ['graze', minutes(...dur)];
  }

  // After a long lie-down, cattle often take a short walk or stand to stretch
  if (prev === 'lie' && q < K.WALK_UPTO + 0.06) {
    return ['walk', minutes(...K.WALK_MIN)];
  }

  if (q < K.WALK_UPTO) {
    return ['walk', minutes(...K.WALK_MIN)];
  }

  if (q < K.LIE_UPTO) {
    const dur = hot ? K.LIE_HOT_MIN : K.LIE_MIN;
    return ['lie', minutes(...dur)];
  }

  return ['stand', minutes(...K.STAND_MIN)];
}

export function target(S, a, st) {
  return herdTarget.call(this, S, a, st, K);
}
