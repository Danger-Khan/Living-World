// Bottlenose dolphins (Imaad's model): a pod swimming together just under the surface offshore
// from the beach, each leaping in an arc now and then. How many: dolphins in js/caps.js.
export const SETTINGS = {
  SPEED_MS: 5.5,
  SPACING_M: [4, 7],               // distance between one dolphin and the next
  SPREAD_M: 6,                     // how far apart side to side
  DEPTH_M: 0.75,                   // swimming depth
  LEAP_EVERY_S: [4, 13],           // time between leaps
  FIRST_LEAP_S: [3, 13],
  LEAP_S: 1.4,                     // how long a leap lasts
  LEAP_HEIGHT_M: 2.4,
  WATER: { x: -120, z: 300, rx: 70, rz: 26 }, // the stretch of water they swim round
};
const K = SETTINGS;

// one dolphin for one frame: returns its height and nose pitch
export function swim(d, k, dt, t) {
  d.next -= dt; if (d.next <= 0 && d.leap <= 0) { d.leap = K.LEAP_S; d.next = K.LEAP_EVERY_S[0] + Math.random() * (K.LEAP_EVERY_S[1] - K.LEAP_EVERY_S[0]); }
  let y = -K.DEPTH_M + Math.sin(t * 1.3 + k) * 0.18, pitch = -Math.cos(t * 1.3 + k) * 0.12;
  if (d.leap > 0) { d.leap -= dt; const u = 1 - d.leap / K.LEAP_S; y = -0.6 + Math.sin(u * Math.PI) * K.LEAP_HEIGHT_M; pitch = -Math.cos(u * Math.PI) * 0.75; }
  return [y, pitch];
}
