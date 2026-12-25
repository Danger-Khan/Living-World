// The large ship (Imaad's coaster) sails a loop between the port and the city island far out at sea.
// Imaad, 25 Dec: "make it loop through the other city island but 3 to 4 hrs stay at each port and with
// full loading and unloading". Where the ship is comes from the world clock (Peshawar time): from a
// fixed start the whole timetable is worked out, so every visitor at the same hour sees the same thing.
//
// At each port the cranes first lift all 30 containers off, one at a time, then put 30 new ones on.
// The cranes keep their night rest (no work from 20:00 to 06:00), so a ship in port at night waits
// and finishes the next morning. Between the ports it sails at cruising speed, slowing into the berth.
// At the island it berths alongside the pier, bow to the shore; to leave it backs out, then turns.
// How many large ships there are is largeShips in js/caps.js. The routes are built in js/fleet.js.
export const SETTINGS = {
  WORK_H: [3, 4],                  // hours of crane work at each port (one stay is drawn from this range)
  WORK_FROM_H: 6, WORK_TO_H: 20,   // the cranes' working day
  CONTAINERS: 30,                  // the ship's load: 5 bays, 3 rows, 2 tiers
  CRUISE_MS: 4.5,                  // speed at sea
  ACCEL: 0.04,                     // metres a second, every second, speeding up or slowing down
  REVERSE_MS: 1.0,                 // backing out from the island pier
  START_UTC: Date.UTC(2026, 0, 1, 1, 0), // the timetable starts with the ship at the port at 06:00 Peshawar time, 1 January 2026
  TZ_H: 5,                         // Peshawar time is UTC + 5 all year
  YARD_CLEAR_H: 2,                 // after the ship leaves, lorries take away what it brought within this time
  YARD_FILL_H: 2.5,                // and bring the next load for it to the quay
  BOB_M: 0.08,
  SINK_M: -2.8,                    // empty, the waterline is 2.8 m up its side, so the red bottom (0 to 2.5 m) stays under water
  LOADED_EXTRA_M: 0.35,            // with all 30 boxes on deck it sits this much deeper
};
const K = SETTINGS;

// hours of crane work between two times (hours since the start, which is 06:00)
export function workBetween(a, b) {
  if (b <= a) return 0;
  let w = 0;
  for (let d = Math.floor(a / 24) - 1; d * 24 <= b; d++) { // each day's window [d*24 + 0, d*24 + 14) (06:00 to 20:00)
    const s = d * 24 + (K.WORK_FROM_H - 6), e = d * 24 + (K.WORK_TO_H - 6);
    w += Math.max(0, Math.min(b, e) - Math.max(a, s));
  }
  return w;
}
// when work started at t0 is done, after W hours of crane time
function workEnd(t0, W) {
  let t = t0, rem = W;
  for (let n = 0; n < 400; n++) {
    const h = ((t % 24) + 24) % 24 + 6, hd = h % 24; // the hour of day
    if (hd < K.WORK_FROM_H) { t += K.WORK_FROM_H - hd; continue; }
    if (hd >= K.WORK_TO_H) { t += 24 - hd + K.WORK_FROM_H; continue; }
    const avail = K.WORK_TO_H - hd; if (rem <= avail) return t + rem;
    rem -= avail; t += avail;
  }
  return t;
}
// a run of length L at up to vmax, speeding up and slowing down at ACCEL: its time, and the distance
// gone after time tau (seconds)
export function run(L, vmax, acc = K.ACCEL) {
  const tr = vmax / acc, dr = vmax * tr / 2;
  if (2 * dr >= L) { const tp = Math.sqrt(L / acc); return { T: 2 * tp, at: (tau) => tau < tp ? acc * tau * tau / 2 : L - acc * (2 * tp - tau) ** 2 / 2 }; }
  const tc = (L - 2 * dr) / vmax, T = 2 * tr + tc;
  return { T, at: (tau) => tau < tr ? acc * tau * tau / 2 : tau < tr + tc ? dr + vmax * (tau - tr) : L - acc * (T - tau) ** 2 / 2 };
}
const hash = (a, b) => { const v = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return v - Math.floor(v); };

// the timetable: legs in order, each { kind, t0, t1 } in hours since the start, with the cycle number
// kinds: 'A' at the port, 'R1' out to the island, 'B' at the island pier, 'REV' backing out, 'R2' home
export function timetable(L1, L2, Lrev) {
  const r1 = run(L1, K.CRUISE_MS), r2 = run(L2, K.CRUISE_MS), rv = run(Lrev, K.REVERSE_MS, 0.02);
  const legs = []; let t = 0, cyc = 0;
  const grow = (until) => {
    while (t <= until) {
      const wa = K.WORK_H[0] + hash(cyc, 1) * (K.WORK_H[1] - K.WORK_H[0]), wb = K.WORK_H[0] + hash(cyc, 2) * (K.WORK_H[1] - K.WORK_H[0]);
      const aEnd = workEnd(t, wa); legs.push({ kind: 'A', t0: t, t1: aEnd, W: wa, cyc }); t = aEnd;
      legs.push({ kind: 'R1', t0: t, t1: t + r1.T / 3600, run: r1, cyc }); t += r1.T / 3600;
      const bEnd = workEnd(t, wb); legs.push({ kind: 'B', t0: t, t1: bEnd, W: wb, cyc }); t = bEnd;
      legs.push({ kind: 'REV', t0: t, t1: t + rv.T / 3600, run: rv, cyc }); t += rv.T / 3600;
      legs.push({ kind: 'R2', t0: t, t1: t + r2.T / 3600, run: r2, cyc }); t += r2.T / 3600;
      cyc++;
    }
  };
  return {
    at(T) { // the leg at time T (hours since the start), and the legs either side
      if (T < 0) T = 0; grow(T + 24);
      let lo = 0, hi = legs.length - 1; while (lo < hi) { const m = (lo + hi + 1) >> 1; if (legs[m].t0 <= T) lo = m; else hi = m - 1; }
      return { leg: legs[lo], prev: legs[lo - 1], next: legs[lo + 1] };
    },
    legs,
  };
}
export const hoursSinceStart = (simUtc) => (simUtc - K.START_UTC) / 3.6e6;

// a stay in port: 60 crane moves, the first 30 lifting the cargo off, the next 30 putting new cargo on;
// from the hours of work done, how many are on the ship, how many in each yard, and each crane's move
// (two cranes take turns; with one crane it does them all)
export function portWork(done, W, cranes = 2) {
  const N = K.CONTAINERS, M = 2 * N, f = Math.min(1, Math.max(0, done / W)) * (M + cranes - 1); // so the last move ends as the work does
  const u = (m) => Math.min(1, Math.max(0, (f - m) / cranes)); // move m starts at move-slot m and takes `cranes` slots
  let off = 0, on = 0, landedIn = 0, liftedOut = 0;
  for (let m = 0; m < M; m++) {
    const um = u(m), lifted = um > 0.2, landed = um > 0.8;
    if (m < N) { if (lifted) off++; if (landed) landedIn++; } else { if (landed) on++; if (lifted) liftedOut++; }
  }
  const moves = [];
  for (let c = 0; c < cranes; c++) { let found = null; for (let m = c; m < M; m += cranes) { const um = u(m); if (um > 0 && um < 1) { found = { crane: c, m, u: um }; break; } } moves.push(found || { crane: c, m: -1, u: 0 }); }
  return { ship: N - off + on, importYard: landedIn, exportYard: N - liftedOut, moves, f };
}
// a crane move's phases, u from 0 to 1: lower to the box, lift it, carry it over, lower it, go back
export function moveShape(u) {
  if (u < 0.12) return { carry: 0, hook: u / 0.12, hold: false };                  // hook down to the box
  if (u < 0.3) return { carry: 0, hook: 1 - (u - 0.12) / 0.18, hold: true };        // lift
  if (u < 0.6) return { carry: (u - 0.3) / 0.3, hook: 0, hold: true };              // carry across
  if (u < 0.8) return { carry: 1, hook: (u - 0.6) / 0.2, hold: true };              // set down
  return { carry: 1 - (u - 0.8) / 0.2, hook: 1 - (u - 0.8) / 0.2, hold: false };    // empty hook back
}
// container colours: each load has its own, so what comes off is not what goes on
export const CONTAINER_COLOURS = [0xb03a2e, 0x2e5f9e, 0x2e7d4f, 0xd4a017, 0xd9732b, 0x2b8a8a, 0xe8e6df, 0x7a5a44, 0x5b6770, 0x8e3b6e];
export const boxColour = (load, slot) => CONTAINER_COLOURS[Math.floor(hash(load * 7.13 + 1, slot * 1.37 + 3) * CONTAINER_COLOURS.length)];
