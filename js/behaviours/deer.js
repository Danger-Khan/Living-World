// Chital (spotted deer) in the forest. In the cool months they feed before sunrise and from late
// afternoon until midnight, rest at midday and sleep before sunrise, and drink about twice a day;
// in the hot months they rest in the shade and are most active near dusk. Herds of eleven.
import { herdTarget, boutMinutes } from './shared/herd.js';
import { rnd } from './shared/util.js';

export const SETTINGS = {
  HOT_MONTHS: [4, 8],               // April to August (first and last month)
  SLEEP_FROM_HOUR: 1,               // they sleep from 01:00 until half an hour before sunrise
  SLEEP_MIN: [30, 90],
  DRINK_HOURS: [8, 17.5],           // when they go down to drink
  DRINK_WINDOW_H: 0.4,
  DRINK_MIN: [6, 12],
  MIDDAY_FROM: 11, MIDDAY_TO: 15.5, // the midday rest
  MIDDAY_REST_SHARE: 0.8,           // resting, else on the alert
  REST_MIN: [20, 60], HOT_REST_MIN: [20, 50],
  HOT_ACTIVE_BEFORE_SET_H: 2,       // in the hot months they rest until this long before sunset
  RAIN_REST_ABOVE: 0.6,             // shelter/rest more in heavy rain
  HOT_ALERT_BONUS: 0.08,            // slightly higher vigilance during hot-month midday
  GRAZE_SHARE: 0.75, WALK_SHARE_OF_REST: 0.5,
  GRAZE_MIN: [10, 40], WALK_MIN: [1, 3], ALERT_S: [20, 90],
  HERD_SPREAD_M: 9,
  KEEP_NEAR_LEADER_M: 14,
  RANGE_M: 35,
  COUNTRY: 'forest',
  FLEE_M: 25,
};
const K = SETTINGS;

function findDrinkWindow(hourShift) {
  for (let i = 0; i < K.DRINK_HOURS.length; i++) {
    const t = K.DRINK_HOURS[i];
    if (Math.abs(hourShift - t) < K.DRINK_WINDOW_H) return i;
  }
  return -1;
}

export function decide(S, a, E) {
  const r = this.r, minutes = boutMinutes(r, a), hourShift = E.h + a.offset;
  const hot = E.month >= K.HOT_MONTHS[0] && E.month <= K.HOT_MONTHS[1];
  const rain = E.rain ?? 0;
  const prev = a.state;

  // Sleep before dawn (skip if currently alerted/fleeing on the previous tick)
  if (hourShift > K.SLEEP_FROM_HOUR && hourShift < E.rise - 0.5) {
    if (prev === 'alert' && r() < 0.25) return ['alert', rnd(r, ...K.ALERT_S)];
    return ['sleep', minutes(...K.SLEEP_MIN)];
  }

  // Track each watering window independently so morning drink doesn't block evening drink
  const drinkSlot = findDrinkWindow(hourShift);
  if (drinkSlot !== -1 && a.lastDrinkSlot !== drinkSlot && prev !== 'drink') {
    a.lastDrinkSlot = drinkSlot;
    return ['drink', minutes(...K.DRINK_MIN)];
  }

  // Heavy rain: deer tend to rest under canopy rather than wander openly
  if (rain > K.RAIN_REST_ABOVE && prev !== 'drink' && r() < 0.65) {
    return ['rest', minutes(...(hot ? K.HOT_REST_MIN : K.REST_MIN))];
  }

  // Midday rest/vigilance window
  if (hourShift > K.MIDDAY_FROM && hourShift < K.MIDDAY_TO) {
    const restShare = hot ? Math.max(0.55, K.MIDDAY_REST_SHARE - K.HOT_ALERT_BONUS) : K.MIDDAY_REST_SHARE;
    return [r() < restShare ? 'rest' : 'alert', minutes(...K.REST_MIN)];
  }

  // Hot months: stay in shade until closer to sunset, with brief alert checks
  if (hot && E.day && E.toSet > K.HOT_ACTIVE_BEFORE_SET_H) {
    if (prev === 'rest' && r() < 0.15) return ['alert', rnd(r, ...K.ALERT_S)];
    return ['rest', minutes(...K.HOT_REST_MIN)];
  }

  // Peak dawn/dusk grazing boost; mild state continuity after walking
  const nearDawnOrDusk = (E.sinceRise !== undefined && E.sinceRise >= 0 && E.sinceRise < 1.5) || (E.toSet !== undefined && E.toSet < 2.2);
  let grazeShare = K.GRAZE_SHARE;
  if (nearDawnOrDusk) grazeShare = Math.min(0.9, grazeShare + 0.1);
  if (prev === 'walk') grazeShare = Math.min(0.92, grazeShare + 0.08);

  if (r() < grazeShare) return ['graze', minutes(...K.GRAZE_MIN)];
  return r() < K.WALK_SHARE_OF_REST
    ? ['walk', minutes(...K.WALK_MIN)]
    : ['alert', rnd(r, ...K.ALERT_S)];
}

export function target(S, a, st) { return herdTarget.call(this, S, a, st, K); }
