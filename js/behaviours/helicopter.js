// The helicopter flies a loop over the city and the coast, nose down in forward flight and banked
// into the turns. Nobody flies it from 20:00 to 06:00: at dusk it leaves the loop, flies to the
// helipad on the hospital roof, settles onto the pad and its rotor runs down; at 06:00 the rotor runs
// up, it lifts straight up off the pad and flies back to the loop. A second one (if js/caps.js allows
// two) stands on the pad with its rotor idling.
export const SETTINGS = {
  SPEED_MS: 13,
  HEIGHT_M: 78,                    // cruising height
  HEIGHT_SWAY_M: 6,                // rises and sinks by this much
  NOSE_DOWN: 0.12,                 // forward tilt, radians
  BANK: 1.4,                       // how far it leans into a turn
  MAIN_ROTOR: 26, TAIL_ROTOR: 70,  // rotor turning speeds, radians a second
  PARKED_ROTOR: 0.3,
  LOOP: { x: 220, z: 85, rx: 90, rz: 115 }, // the loop it flies: centre and half sizes, metres
  REST_FROM_H: 20, REST_TO_H: 6,   // no flying between these hours
  APPROACH_M: 30,                  // height over the pad at which it stops and comes straight down
  DESCENT_MS: 3, CLIMB_MS: 4,      // straight down onto the pad, straight up off it
  SPOOL_S: 8,                      // seconds for the rotor to run down or up
};
const K = SETTINGS;
export const resting = (hour) => hour >= K.REST_FROM_H || hour < K.REST_TO_H;

function face(h, dx, dz, dt) { // turn smoothly towards a heading
  const want = Math.atan2(dx, dz); let d = want - h.yaw; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2;
  h.yaw += d * Math.min(1, dt * 1.5); return d;
}

// one frame of flight; along(lane, s) gives the point and heading s metres round the loop
export function fly(h, dt, t, along, hour = 12) {
  if (h.parked) { h.mr.rotation.y += dt * K.PARKED_ROTOR; return; }
  const rest = resting(hour), P = h.g.position, pad = h.pad;
  if (!h.phase) { // first frame: at night it is already on its pad
    h.phase = rest && pad ? 'down' : 'loop'; h.rotor = rest ? 0 : 1; h.yaw = 0;
    if (h.phase === 'down') { P.set(pad.x, pad.y + 0.12, pad.z); h.g.rotation.set(0, 0.6, 0); h.yaw = 0.6; }
  }
  if (h.phase === 'loop' && rest && pad) h.phase = 'toPad';
  if (h.phase === 'down' && !rest) h.phase = 'spinUp';
  if (h.phase === 'loop') {
    h.s += h.speed * dt; const a = along(h.ln, h.s), b = along(h.ln, h.s + 15);
    const yaw = Math.atan2(a.dx, a.dz), yaw2 = Math.atan2(b.dx, b.dz); let turn = yaw2 - yaw; if (turn > Math.PI) turn -= Math.PI * 2; if (turn < -Math.PI) turn += Math.PI * 2;
    P.set(a.x, K.HEIGHT_M + Math.sin(t * 0.21) * K.HEIGHT_SWAY_M, a.z); h.yaw = yaw;
    h.g.rotation.set(K.NOSE_DOWN, yaw, -turn * K.BANK, 'YXZ');
  } else if (h.phase === 'toPad' || h.phase === 'back') {
    // fly level to a point over the pad (or, going back, to the loop), easing down or up on the way
    let tx, tz, ty;
    if (h.phase === 'toPad') { tx = pad.x; tz = pad.z; ty = pad.y + K.APPROACH_M; }
    else { const a = along(h.ln, h.s); tx = a.x; tz = a.z; ty = K.HEIGHT_M; }
    const dx = tx - P.x, dz = tz - P.z, d = Math.hypot(dx, dz), turn = face(h, dx, dz, dt);
    const v = Math.min(h.speed, d * 0.4 + 1) * dt; if (d > 0.01) { P.x += dx / d * Math.min(v, d); P.z += dz / d * Math.min(v, d); }
    P.y += (ty - P.y) * Math.min(1, dt * 0.35);
    h.g.rotation.set(K.NOSE_DOWN * Math.min(1, d / 30), h.yaw, -turn * 0.4, 'YXZ');
    if (d < 1.5 && Math.abs(P.y - ty) < 1.5) h.phase = h.phase === 'toPad' ? 'descend' : 'loop';
  } else if (h.phase === 'descend') {
    P.x += (pad.x - P.x) * Math.min(1, dt); P.z += (pad.z - P.z) * Math.min(1, dt);
    P.y = Math.max(pad.y + 0.12, P.y - K.DESCENT_MS * dt * Math.min(1, (P.y - pad.y) / 6 + 0.15)); // slows just above the pad
    h.g.rotation.set(0, h.yaw, 0, 'YXZ');
    if (P.y <= pad.y + 0.13) h.phase = 'spinDown';
  } else if (h.phase === 'spinDown') {
    h.rotor = Math.max(0, h.rotor - dt / K.SPOOL_S); if (h.rotor === 0) h.phase = 'down';
  } else if (h.phase === 'spinUp') {
    h.rotor = Math.min(1, h.rotor + dt / K.SPOOL_S); if (h.rotor === 1) h.phase = 'climb';
  } else if (h.phase === 'climb') {
    P.y += K.CLIMB_MS * dt; if (P.y > pad.y + K.APPROACH_M) h.phase = 'back';
  }
  // the rotors: full speed in flight, running down or up on the pad
  const spin = h.phase === 'loop' || h.phase === 'toPad' || h.phase === 'back' || h.phase === 'descend' || h.phase === 'climb' ? 1 : h.rotor;
  h.mr.rotation.y += dt * K.MAIN_ROTOR * spin; h.tp.rotation.x += dt * K.TAIL_ROTOR * spin;
}
