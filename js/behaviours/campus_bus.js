// The school campus bus: a yellow bus that brings pupils from the city to the school campus on the new
// land in the morning and takes them home in the afternoon, in two rounds each, and stands parked at the
// campus gate the rest of the day and all night. No rounds on Friday (no school).
// Change the numbers in SETTINGS; the timetable is worked out in at() below. The bus itself is
// js/campusbus.js. It is one of the three buses that caps.js allows.
export const SETTINGS = {
  ROUNDS: [[7.0, 'in'], [7.5, 'in'], [13.6, 'out'], [14.1, 'out']], // start hour of each round, local time
  SPEED_MS: 7,          // about 25 km/h
  STOP_MIN: 5,          // minutes standing at each end while the children get on or off
  LANE_M: 2.0,          // keeps to the left of the road, as traffic does in Pakistan
  NO_SCHOOL_ON_FRIDAY: true,
};
const K = SETTINGS;

// where along the route the bus is at hour h: s = 0 at the campus gate, s = L at the city stop
// 'in' round: out empty to the city, wait, back full to the campus; 'out' round: full to the city, wait, back empty
export function at(h, L, friday) {
  const T = L / K.SPEED_MS / 3600, W = K.STOP_MIN / 60;
  if (!(friday && K.NO_SCHOOL_ON_FRIDAY)) for (const [t0] of K.ROUNDS) {
    const u = h - t0;
    if (u < 0 || u > 2 * T + 2 * W) continue;
    if (u < T) return { s: L * (u / T), dir: 1, moving: true };              // to the city
    if (u < T + W) return { s: L, dir: 1, moving: false };                    // at the city stop
    if (u < 2 * T + W) return { s: L * (1 - (u - T - W) / T), dir: -1, moving: true }; // back to the campus
    return { s: 0, dir: -1, moving: false };                                   // at the campus gate
  }
  return { s: 0, dir: -1, moving: false, parked: true };
}
