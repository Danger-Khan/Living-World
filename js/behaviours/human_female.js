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
  DRIVER_AWAKE_AT_NIGHT: 0.3,      // taxi drivers: share of night checks they stay out working
  ASLEEP_CHECK_S: [600, 1800],     // while asleep, seconds until the next check
  PRAYER_SHARE: 0.5,               // share who go to the mosque at Friday midday and at sunset
  PRAYER_S: [300, 900],
  HEAVY_RAIN: 0.6,                 // rain (0 to 1) that sends people indoors
  RAIN_HOME_SHARE: 0.6, DRIVER_RAIN_HOME_SHARE: 0.25, RAIN_HOME_S: [300, 900],
  COLD_C: 14, HOT_C: 34,           // what counts as a cold or a hot day, in °C
  FARM_FROM: 6, FARM_TO: 17.5,     // farmers work the fields between these hours
  VILLAGE_EVENING_FROM: 17, VILLAGE_EVENING_TO: 22, // villagers sit out together in the evening
  SCHOOL_FROM: 8, SCHOOL_TO: 14,   // school hours (no school on Friday)
  SHOPS_OPEN: 9, SHOPS_CLOSE: 23, SHOPS_CLOSE_COLD: 21,
  PORT_FROM: 7, PORT_TO: 19,       // port shifts
};
const K = SETTINGS;
// the old sleep check, kept only to compare with earlier versions: it kept anyone whose bedtime
// fell after midnight indoors almost all day
const OLD_SLEEP_CHECK = false;

// bedtime and waking time for one person, drawn once when they are made
export function sleepTimes(a, r) {
  a.sleepAt = K.BED_FROM + r() * (K.BED_TO - K.BED_FROM);
  a.wakeAt = K.WAKE_FROM + r() * (K.WAKE_TO - K.WAKE_FROM);
}

export function decide(a, E) {
  const r = this.r, h = E.h;
  const cold = E.temp < K.COLD_C;
  const hot = E.temp > K.HOT_C;
  const wet = E.rain > K.HEAVY_RAIN;
  const prev = a.state;

  const asleep = OLD_SLEEP_CHECK ? h > a.sleepAt - 24 * (a.sleepAt > 24) || (h < a.wakeAt) : isAsleep(a, h);
  if (asleep && !(a.role === 'driver' && r() < K.DRIVER_AWAKE_AT_NIGHT)) {
    return ['home', rnd(r, ...K.ASLEEP_CHECK_S)];
  }

  // Friday midday and sunset prayers bring people to the mosques
  if ((E.friday && h > 13 && h < 14) || Math.abs(E.sinceSet - 0.1) < 0.15) {
    if (prev !== 'pray' && r() < K.PRAYER_SHARE) return ['pray', rnd(r, ...K.PRAYER_S)];
  }

  // Shelter from heavy rain (drivers stay slightly more active)
  if (wet && r() < (a.role === 'driver' ? K.DRIVER_RAIN_HOME_SHARE : K.RAIN_HOME_SHARE)) {
    return ['home', rnd(r, ...K.RAIN_HOME_S)];
  }

  switch (a.role) {
    case 'farmer': {
      // Midday heat break instead of working blindly
      if (E.day && h > 12.5 && h < 14.5 && hot && r() < 0.65) {
        return ['sit', rnd(r, 180, 480)];
      }
      if (E.day && h > K.FARM_FROM && h < K.FARM_TO) {
        return prev === 'work' && r() < 0.35
          ? ['walk', rnd(r, 30, 120)]
          : ['work', rnd(r, 120, 600)];
      }
      return ['sit', rnd(r, 300, 900)];
    }

    case 'villager': {
      if (h > K.VILLAGE_EVENING_FROM && h < K.VILLAGE_EVENING_TO) {
        // Slight preference to sit/socialize if others are nearby
        const social = this.nearHuman(a, 14) ? 0.6 : 0.4;
        return r() < social ? ['sit', rnd(r, 300, 1200)] : ['walk', rnd(r, 30, 200)];
      }
      return prev === 'walk' && r() < 0.3 ? ['sit', rnd(r, 120, 400)] : ['walk', rnd(r, 30, 200)];
    }

    case 'student': {
      if (h > K.SCHOOL_FROM && h < K.SCHOOL_TO && !E.friday) return ['school', rnd(r, 600, 1800)];
      if (h >= 14 && h < 16) return ['commute', rnd(r, 60, 240)];
      return !cold && r() < 0.5 ? ['walk', rnd(r, 40, 150)] : ['home', rnd(r, 300, 900)];
    }

    case 'shopper': {
      const closing = cold ? K.SHOPS_CLOSE_COLD : K.SHOPS_CLOSE;
      if (h > K.SHOPS_OPEN && h < closing) {
        return prev === 'shop' && r() < 0.45
          ? ['walk', rnd(r, 20, 90)]
          : ['shop', rnd(r, 30, 180)];
      }
      return ['commute', rnd(r, 60, 300)];
    }

    case 'portworker': {
      if (h > K.PORT_FROM && h < K.PORT_TO) {
        if (hot && h > 13 && h < 14.5 && r() < 0.5) return ['sit', rnd(r, 120, 300)];
        return r() < 0.65 ? ['work', rnd(r, 60, 400)] : ['walk', rnd(r, 20, 90)];
      }
      return ['commute', rnd(r, 60, 200)];
    }

    case 'driver': {
      if (prev === 'sit' && r() < 0.45) return ['stand', rnd(r, 60, 180)];
      return r() < 0.6 ? ['sit', rnd(r, 120, 600)] : ['stand', rnd(r, 60, 200)];
    }

    case 'beachgoer': {
      if (!E.day || (cold && r() < 0.65) || E.rain > 0.3) {
        return ['home', rnd(r, 900, 2400)];
      }
      const q = r();
      if (q < 0.45) return ['sit', rnd(r, 300, 1500)];
      if (q < 0.8 || E.temp < 19) return ['walk', rnd(r, 60, 300)];
      return ['wade', rnd(r, 60, 240)];
    }

    default:
      return ['commute', rnd(r, 60, 400)];
  }
}
