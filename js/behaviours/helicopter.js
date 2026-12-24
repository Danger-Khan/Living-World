// The helicopter flies a loop over the city and the coast, nose down in forward flight and banked
// into the turns. A second one (if js/caps.js allows two) stands on the pad with its rotor idling.
export const SETTINGS = {
  SPEED_MS: 13,
  HEIGHT_M: 78,                    // cruising height
  HEIGHT_SWAY_M: 6,                // rises and sinks by this much
  NOSE_DOWN: 0.12,                 // forward tilt, radians
  BANK: 1.4,                       // how far it leans into a turn
  MAIN_ROTOR: 26, TAIL_ROTOR: 70,  // rotor turning speeds, radians a second
  PARKED_ROTOR: 0.3,
  LOOP: { x: 220, z: 85, rx: 90, rz: 115 }, // the loop it flies: centre and half sizes, metres
};
const K = SETTINGS;

// one frame of flight; along(lane, s) gives the point and heading s metres round the loop
export function fly(h, dt, t, along) {
  if (h.parked) { h.mr.rotation.y += dt * K.PARKED_ROTOR; return; }
  h.s += h.speed * dt; const a = along(h.ln, h.s), b = along(h.ln, h.s + 15);
  const yaw = Math.atan2(a.dx, a.dz), yaw2 = Math.atan2(b.dx, b.dz); let turn = yaw2 - yaw; if (turn > Math.PI) turn -= Math.PI * 2; if (turn < -Math.PI) turn += Math.PI * 2;
  h.g.position.set(a.x, K.HEIGHT_M + Math.sin(t * 0.21) * K.HEIGHT_SWAY_M, a.z);
  h.g.rotation.set(K.NOSE_DOWN, yaw, -turn * K.BANK, 'YXZ');
  h.mr.rotation.y += dt * K.MAIN_ROTOR; h.tp.rotation.x += dt * K.TAIL_ROTOR;
}
