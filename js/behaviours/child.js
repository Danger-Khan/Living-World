// Children (Imaad's boy and girl): school on weekdays, home for lunch, out to play in the afternoon
// and most of Friday, home for dinner and early to bed. Rain keeps them in.
// Change the numbers in SETTINGS to change the routine; the routine itself is in decide() below.
// Where they go for each state (the nearest school, a spot to play near home) is in human_common.js.
// decide() runs as a method of the Creatures class (js/creatures.js), so `this` is the creature system.
import { rnd } from './shared/util.js';
import { isAsleep } from './human_common.js';

export const SETTINGS = {
  BED_FROM: 20, BED_TO: 21,            // to bed between 8 and 9 PM (inside the 8 to 11 PM everyone keeps)
  WAKE_FROM: 6, WAKE_TO: 7,            // up between 6 and 7 AM
  ASLEEP_CHECK_S: [600, 1800],
  SCHOOL_FROM: 7.75, SCHOOL_TO: 13.5,  // school hours, no school on Friday
  LUNCH_TO: 15,                        // home for lunch and homework until about 3 PM
  PLAY_TO: 18.25,                      // called in for dinner about a quarter past six
  FRIDAY_PLAY: [[9, 12.5], [15, 18.25]],
  PLAY_S: [20, 90],                    // a run about before they pick a new spot
  PLAY_SHARE: 0.75,                    // in play time: share of turns spent playing (else a sit or a walk)
  HEAVY_RAIN: 0.4,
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
  if ((E.rain ?? 0) > K.HEAVY_RAIN) return turn(r, 'home', 600, 1200);
  const playTime = E.friday ? K.FRIDAY_PLAY.some(([f, t]) => h >= f && h < t) : h >= K.LUNCH_TO && h < K.PLAY_TO;
  if (!E.friday && h >= K.SCHOOL_FROM && h < K.SCHOOL_TO) return turn(r, 'school', 600, 1800);
  if (playTime) {
    const x = r();
    if (x < K.PLAY_SHARE) return turn(r, 'play', ...K.PLAY_S);
    return x < K.PLAY_SHARE + 0.12 ? turn(r, 'sit', 60, 240) : turn(r, 'walk', 60, 180);
  }
  return turn(r, 'home', 600, 1500); // breakfast, lunch, homework, dinner
}
