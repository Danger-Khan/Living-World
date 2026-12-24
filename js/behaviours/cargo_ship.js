// The large ship (Imaad's coaster): lies at the quay while the cranes work, casts off, sails out
// to sea, comes round and docks again. How many there are is largeShips in js/caps.js.
export const SETTINGS = {
  DOCK_WAIT_S: 45,                 // seconds at the quay
  CRUISE_MS: 4.5,                  // speed at sea
  SLOW_FROM_M: 120,                // starts slowing this far from the berth
  CREEP_MS: 0.4,                   // slowest speed coming in
  ACCELERATION: 0.25,              // change of speed, metres a second, every second
  BOB_M: 0.08,
  SINK_M: -2.5,                    // the waterline is 2.5 m up its side
};
const K = SETTINGS;

// slow into the berth, wait while the cranes work, then cast off
export function dock(v, dt) {
  const toB = (v.ln.L - (v.s % v.ln.L)) % v.ln.L;
  if (v.dock.t > 0) { v.dock.t -= dt; v.speed = 0; if (v.dock.t <= 0) v.s += 0.3; }
  else { const tgt = toB < K.SLOW_FROM_M ? Math.max(K.CREEP_MS, toB * 0.04) : K.CRUISE_MS; v.speed += Math.sign(tgt - v.speed) * Math.min(Math.abs(tgt - v.speed), dt * K.ACCELERATION); if (toB < 0.3 || toB > v.ln.L - 0.05) v.dock.t = v.dock.wait; }
}
