// Women: the daily routine (sleep, prayer, work, school, the market, the beach) by role
// (farmer, villager, student, shopper, port worker, taxi driver, beachgoer, commuter).
// Change the numbers in SETTINGS to change the routine; the routine itself is in decide() below.
// Where people go for each state, and their homes, are in human_common.js.
// decide() runs as a method of the Creatures class (js/creatures.js), so `this` is the creature system.
import { rnd } from './shared/util.js';
import { isAsleep } from './human_common.js';

export const SETTINGS = {
  BED_FROM: 20, BED_TO: 23,            // each woman goes to bed at a random time between these hours
  WAKE_FROM: 6, WAKE_TO: 8,            // and gets up at a random time between these
  DRIVER_AWAKE_AT_NIGHT: 0.3,          // taxi drivers: share of night checks they stay out working
  ASLEEP_CHECK_S: [600, 1800],         // while asleep, seconds until the next check
  PRAYER_SHARE: 0.5,                   // share who go to the mosque at Friday midday and at sunset
  PRAYER_FRIDAY_BOOST: 0.12,           // slight turnout boost for Friday midday prayers
  PRAYER_S: [300, 900],
  HEAVY_RAIN: 0.6,                     // rain (0 to 1) that sends people indoors
  RAIN_HOME_SHARE: 0.78, DRIVER_RAIN_HOME_SHARE: 0.38, RAIN_HOME_S: [420, 1200],
  COLD_C: 14, HOT_C: 34,               // what counts as a cold or a hot day, in °C
  FARM_FROM: 6, FARM_TO: 17.5,         // farmers work the fields between these hours
  VILLAGE_EVENING_FROM: 17, VILLAGE_EVENING_TO: 22, // villagers sit out together in the evening
  SCHOOL_FROM: 8, SCHOOL_TO: 14,       // school hours (no school on Friday)
  SHOPS_OPEN: 9, SHOPS_CLOSE: 23, SHOPS_CLOSE_COLD: 21,
  PORT_FROM: 7, PORT_TO: 19,           // port shifts
  BEACH_DRIZZLE_MAX: 0.25,             // beachgoers head home above this rain level
  BEACH_WADE_MIN_C: 20,                // skip wading when cooler than this
  INDOOR_BIAS: 0.24,                   // baseline preference toward staying indoors ('home')
  STREAK_CAP: 3,
  ENERGY_HOURS: 1,                     // the energy changes in updateMood() are for this many hours of
                                       // the activity: a short bout changes energy less, a long one more                       // prevents getting stuck in one activity too long
};
const K = SETTINGS;
// the old sleep check, kept only to compare with earlier versions: it kept anyone whose bedtime
// fell after midnight indoors almost all day
const OLD_SLEEP_CHECK = false;

const MOODS = ['calm', 'lively', 'tired', 'irritable', 'focused'];

function ensurePersona(a, r) {
  if (a.energy === undefined) {
    a.energy = 0.55 + r() * 0.4;       // 0..1 stamina/alertness
    a.sociability = 0.25 + r() * 0.65; // 0..1 desire for company
    a.temper = 0.2 + r() * 0.7;      // 0..1 sensitivity to heat/rain/crowds
    a.homebody = 0.55 + r() * 0.38;    // higher baseline tendency to stay indoors
    a.mood = MOODS[(r() * MOODS.length) | 0];
    a.streak = 0;
  }
}

function updateMood(a, E, r, cold, hot, wet) {
  const prev = a.state;
  const f = Math.min(4, (a.lastDur ?? 900) / 3600 / K.ENERGY_HOURS); // share of the setting's hours this bout took
  const dtH = 0.25;

  if (prev === 'home' && E.day === false) a.energy = Math.min(1, a.energy + 0.24 * f);
  else if (prev === 'home') a.energy = Math.min(1, a.energy + 0.1 * f);
  else if (prev === 'sit' || prev === 'rest' || prev === 'pray') a.energy = Math.min(1, a.energy + 0.08 * f);
  else if (prev === 'work' || prev === 'commute' || prev === 'wade') a.energy = Math.max(0.05, a.energy - 0.1 * f);
  else a.energy = Math.max(0.1, a.energy - dtH * 0.15 * f);

  if (a.lastState === prev) a.streak = (a.streak || 0) + 1;
  else { a.lastState = prev; a.streak = 1; }

  if (a.energy < 0.3) a.mood = 'tired';
  else if ((hot || wet) && a.temper > 0.58 && r() < 0.48) a.mood = 'irritable';
  else if (prev === 'work' || prev === 'school') a.mood = r() < 0.55 ? 'focused' : 'calm';
  else if (!cold && !wet && a.energy > 0.7 && a.homebody < 0.68 && r() < 0.3) a.mood = 'lively';
  else if (r() < 0.28) a.mood = 'calm';
}

function pick(r, state, minS, maxS, scale = 1, a = null) {
  const dur = rnd(r, minS, maxS) * scale;
  const s = Math.max(15, Math.round(dur));
  if (a) a.lastDur = s; // remembered so the next mood update knows how long this bout lasted
  return [state, s];
}

// bedtime and waking time for one person, drawn once when they are made
export function sleepTimes(a, r) {
  a.sleepAt = K.BED_FROM + r() * (K.BED_TO - K.BED_FROM);
  a.wakeAt = K.WAKE_FROM + r() * (K.WAKE_TO - K.WAKE_FROM);
  ensurePersona(a, r);
}

export function decide(a, E) {
  const r = this.r, h = E.h;
  ensurePersona(a, r);

  const temp = E.temp ?? 22;
  const rain = E.rain ?? 0;
  const cold = temp < K.COLD_C;
  const hot = temp > K.HOT_C;
  const wet = rain > K.HEAVY_RAIN;
  const prev = a.state;

  updateMood(a, E, r, cold, hot, wet);

  const nearCrowd = typeof this.nearHuman === 'function' && this.nearHuman(a, 14);
  const moodScale = a.mood === 'lively' ? 0.85 : a.mood === 'tired' ? 1.3 : 1.08;
  const tired = a.energy < 0.32 || a.mood === 'tired';
  const irritable = a.mood === 'irritable';
  const indoorChance = Math.min(0.92, K.INDOOR_BIAS + (a.homebody - 0.5) * 0.4 + (tired ? 0.14 : 0));

  const asleep = OLD_SLEEP_CHECK
    ? h > a.sleepAt - 24 * (a.sleepAt > 24) || (h < a.wakeAt)
    : isAsleep(a, h);
  if (asleep && !(a.role === 'driver' && r() < K.DRIVER_AWAKE_AT_NIGHT)) {
    return pick(r, 'home', K.ASLEEP_CHECK_S[0], K.ASLEEP_CHECK_S[1], 1.1, a);
  }

  // Friday midday and sunset prayers
  const fridayPrayer = E.friday && h > 13 && h < 14;
  const sunsetPrayer = Math.abs(E.sinceSet - 0.1) < 0.15;
  if ((fridayPrayer || sunsetPrayer) && prev !== 'pray') {
    let chance = fridayPrayer ? Math.min(0.82, K.PRAYER_SHARE + K.PRAYER_FRIDAY_BOOST) : K.PRAYER_SHARE * 0.9;
    if (a.mood === 'calm') chance += 0.06;
    if (tired || irritable) chance -= 0.18;
    if (r() < chance) return pick(r, 'pray', K.PRAYER_S[0], K.PRAYER_S[1], moodScale, a);
  }

  // Stronger indoor sheltering in heavy rain
  if (wet) {
    const baseRain = a.role === 'driver' ? K.DRIVER_RAIN_HOME_SHARE : K.RAIN_HOME_SHARE;
    const rainChance = Math.min(0.98, baseRain + (irritable ? 0.14 : 0) + (a.temper - 0.5) * 0.2);
    if (r() < rainChance) return pick(r, 'home', K.RAIN_HOME_S[0], K.RAIN_HOME_S[1], 1.2, a);
  }

  // Streak breaker: keep routines varied without pulling everyone outside
  if (a.streak >= K.STREAK_CAP && prev !== 'home' && r() < 0.6) {
    return pick(r, r() < 0.65 ? 'home' : 'sit', 120, 480, 1, a);
  }

  switch (a.role) {
    case 'farmer': {
      if (E.day && h > 12.5 && h < 14.5 && (hot || tired) && r() < 0.78) {
        return pick(r, r() < 0.55 ? 'home' : 'sit', 240, 720, moodScale, a);
      }
      if (E.day && h > K.FARM_FROM && h < K.FARM_TO) {
        if (r() < indoorChance * 0.45) return pick(r, 'home', 240, 720, 1.1, a);
        const breakChance = (prev === 'work' ? 0.4 : 0.22) + (hot ? 0.12 : 0);
        if (r() < breakChance) return pick(r, nearCrowd && a.sociability > 0.6 ? 'sit' : 'walk', 30, 140, 1, a);
        return pick(r, 'work', 90, 480, a.mood === 'focused' ? 1.1 : 0.9, a);
      }
      return pick(r, r() < 0.65 ? 'home' : 'sit', 300, 960, moodScale, a);
    }

    case 'villager': {
      if (h > K.VILLAGE_EVENING_FROM && h < K.VILLAGE_EVENING_TO) {
        if (r() < indoorChance * 0.7) return pick(r, 'home', 360, 1200, moodScale, a);
        const social = (nearCrowd ? 0.58 : 0.4) + (a.sociability - 0.5) * 0.3 - (irritable ? 0.18 : 0);
        return r() < social
          ? pick(r, 'sit', 240, 900, moodScale, a)
          : pick(r, 'walk', 30, 160, 1, a);
      }
      if (r() < 0.72) return pick(r, 'home', 360, 1200, moodScale, a);
      return prev === 'walk' && r() < 0.45 ? pick(r, 'sit', 120, 420, 1, a) : pick(r, 'walk', 30, 150, 1, a);
    }

    case 'student': {
      if (h > K.SCHOOL_FROM && h < K.SCHOOL_TO && !E.friday) {
        if (tired && r() < 0.14) return pick(r, 'sit', 90, 240, 1, a);
        return pick(r, 'school', 600, 1800, 1, a);
      }
      if (h >= K.SCHOOL_TO && h < K.SCHOOL_TO + 2 && prev !== 'commute') {
        return pick(r, 'commute', 60, 240, 1, a);
      }
      if (!cold && !wet && a.mood === 'lively' && a.homebody < 0.62 && r() < 0.25) {
        return pick(r, 'walk', 30, 130, 1, a);
      }
      return pick(r, 'home', 480, 1400, moodScale, a);
    }

    case 'shopper': {
      const closing = cold ? K.SHOPS_CLOSE_COLD : K.SHOPS_CLOSE;
      if (h > K.SHOPS_OPEN && h < closing) {
        if (r() < indoorChance * 0.5) return pick(r, 'home', 300, 900, 1.1, a);
        if (irritable && nearCrowd && r() < 0.45) return pick(r, 'home', 240, 600, 1, a);
        const walkChance = (prev === 'shop' ? 0.48 : 0.28);
        return r() < walkChance
          ? pick(r, 'walk', 20, 100, 1, a)
          : pick(r, 'shop', 30, 180, moodScale, a);
      }
      return pick(r, r() < 0.65 ? 'home' : 'commute', 120, 600, 1, a);
    }

    case 'vendor': { // keeps a food cart: out from mid-morning until late, with short breaks
      if (h > K.SHOPS_OPEN + 1 && h < K.SHOPS_CLOSE) return r() < 0.12 ? pick(r, 'sit', 90, 300, 1, a) : pick(r, 'vend', 600, 1800, 1, a);
      return pick(r, 'home', 300, 900, moodScale, a);
    }
    case 'newlander': // works or studies on the new land, by the same hours as the port
    case 'portworker': {
      if (h > K.PORT_FROM && h < K.PORT_TO) {
        if (r() < indoorChance * 0.4) return pick(r, 'home', 240, 660, 1, a);
        if ((hot || tired) && h > 12.5 && h < 15 && r() < 0.6) {
          return pick(r, 'sit', 120, 360, 1.1, a);
        }
        const workChance = (prev === 'walk' ? 0.76 : 0.62) - (irritable ? 0.12 : 0);
        return r() < workChance
          ? pick(r, 'work', 60, 380, a.mood === 'focused' ? 1.1 : 0.9, a)
          : pick(r, 'walk', 25, 110, 1, a);
      }
      return pick(r, r() < 0.6 ? 'home' : 'commute', 120, 480, 1, a);
    }

    case 'driver': {
      if (r() < indoorChance * 0.35 && !E.day) return pick(r, 'home', 300, 900, 1, a);
      if (irritable && r() < 0.35) return pick(r, 'stand', 90, 220, 1, a);
      if (prev === 'sit' && r() < 0.48) return pick(r, 'stand', 60, 180, 1, a);
      return r() < 0.62
        ? pick(r, 'sit', 120, 540, moodScale, a)
        : pick(r, 'stand', 60, 200, 1, a);
    }

    case 'beachgoer': {
      if (!E.day || (cold && r() < 0.8) || rain > K.BEACH_DRIZZLE_MAX || (tired && r() < 0.5) || r() < indoorChance * 0.55) {
        return pick(r, 'home', 900, 2400, 1.15, a);
      }
      const q = r();
      if (q < 0.55 + (a.sociability - 0.5) * 0.15) return pick(r, 'sit', 300, 1200, moodScale, a);
      if (q < 0.88 || temp < K.BEACH_WADE_MIN_C || irritable) return pick(r, 'walk', 50, 240, 1, a);
      return pick(r, 'wade', 45, 180, 1, a);
    }

    default:
      return pick(r, r() < 0.65 ? 'home' : 'commute', 180, 720, moodScale, a);
  }
}
