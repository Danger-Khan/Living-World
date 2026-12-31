// Aeroplanes at the airport (Imaad's plane model). Each plane goes round the same day:
// parked at its stand, nose to the terminal -> pushed back -> taxis east along the taxiway -> lines up
// at the east end -> takes off westward along the mountains -> climbs away out of sight -> some
// minutes later comes back in from the east over the sea on a steady glide -> lands, slows, turns off
// at the west end -> taxis back to its stand. Only one plane moves at a time, so only one is ever on
// the runway and they never meet on the taxiway.
// The plane is scaled on its own (SCALE), not with the runway.

export const SETTINGS = {
  SCALE: 7,              // metres per unit of Imaad's plane (2.46 units long -> about 17 m)
  PARK_S: [70, 150],     // how long a plane stands at the terminal, seconds (random in this range)
  AWAY_S: [60, 120],     // how long it is away after take-off before it comes back
  TAXI_MS: 7,            // taxi speed, metres a second
  PUSH_MS: 1.6,          // pushback speed
  TURN_RAD_S: 0.7,       // how fast it turns while taxiing
  TAKEOFF_ACC: 7,        // metres a second squared down the runway
  ROTATE_MS: 40,         // lifts off at this speed
  CLIMB_DEG: 9,          // climb angle after lift-off
  APPROACH_MS: 46,       // speed on the glide in
  GLIDE_DEG: 4,          // glide path angle
  APPROACH_FROM_M: 900,  // starts this far east of the touchdown point, over the sea
  BRAKE_ACC: 6,          // slowing after touchdown
  GONE_X: -520,          // out of sight to the west: the plane is hidden until it comes back
  // Imaad's propeller plane (31 Dec, made in his Model Studio): a small high-wing plane, slower on the
  // ground and in the air; these replace the values above for it
  PROP: { SCALE: 1.05, TAXI_MS: 5, TAKEOFF_ACC: 3.6, ROTATE_MS: 27, CLIMB_DEG: 7, APPROACH_MS: 31, BRAKE_ACC: 4,
    SPIN_TAXI: 28, SPIN_FLY: 75 }, // how fast the propeller turns (radians a second) taxiing and on the runway or in the air; still when parked or towed
};
const K = SETTINGS, D = Math.PI / 180;
const rand = (r) => r[0] + Math.random() * (r[1] - r[0]);

export function make(g, i, L, G, opts = {}) {
  const st = L.stands[i];
  const p = { g, i, stand: st, G, x: st.x, y: G, z: st.z, hx: 0, hz: -1, pitch: 0, speed: 0, state: 'parked', t: i === 0 ? 25 : i === 1 ? 80 : 140, path: null, yaw: 0,
    k: { ...K, ...(opts.k || {}) }, spin: opts.spin || null };
  place(p); return p;
}

// the model's nose is -X: turn it to the heading (hx, hz), pitch it about its wings
function place(p) {
  p.g.position.set(p.x, p.y, p.z);
  p.g.rotation.set(0, Math.atan2(p.hz, -p.hx), -p.pitch);
  p.yaw = Math.atan2(p.hx, p.hz);
}

// move along a list of points at a speed, turning towards the next; true when the last is reached
function follow(p, dt, speed, back = false) {
  while (p.path && p.path.length) {
    const [tx, tz] = p.path[0], dx = tx - p.x, dz = tz - p.z, d = Math.hypot(dx, dz);
    if (d < 0.4) { p.path.shift(); continue; }
    const step = Math.min(d, speed * dt);
    if (!back) { // turn the nose towards the point, then roll
      const want = Math.atan2(dz, dx), have = Math.atan2(p.hz, p.hx); let dw = want - have; dw = Math.atan2(Math.sin(dw), Math.cos(dw));
      const turn = Math.max(-K.TURN_RAD_S * dt, Math.min(K.TURN_RAD_S * dt, dw)), a = have + turn; p.hx = Math.cos(a); p.hz = Math.sin(a);
      if (Math.abs(dw) > 0.6) return false; // turning on the spot first
    }
    p.x += (dx / d) * step; p.z += (dz / d) * step; p.speed = speed;
    return false;
  }
  return true;
}

export function control(planes, L) {
  const R = L.runway, T = L.taxi;
  const touchX = R.x1 - 12, holdX = T.x1 - 3, exitX = T.x0 + 3, tanG = Math.tan(K.GLIDE_DEG * D);
  let mover = null; // the one plane moving, if any
  const self = {
    get mover() { return mover; },
    // start one plane's arrival now (used by tests and pictures)
    arrive(i) { const p = planes[i]; if (!p) return; mover = p; p.state = 'approach'; p.x = touchX + K.APPROACH_FROM_M; p.z = R.z; p.y = p.G + (p.x - touchX) * tanG; p.hx = -1; p.hz = 0; p.speed = p.k.APPROACH_MS; p.g.visible = true; },
    depart(i) { const p = planes[i]; if (!p || p.state !== 'parked') return; mover = p; p.state = 'pushback'; p.path = [[p.stand.x, T.z]]; },
    frozen: false, // pictures and tests can hold the planes still
    update(dt, t) {
      if (self.frozen) return;
      dt = Math.min(dt, 0.25);
      for (const p of planes) {
        switch (p.state) {
          case 'parked': p.t -= dt; p.speed = 0; break;
          case 'away': p.t -= dt; break;
          case 'pushback': if (follow(p, dt, p.k.PUSH_MS, true)) { p.state = 'taxiOut'; p.path = [[holdX, T.z], [holdX, R.z], [R.x1 - 2, R.z], [R.x1 - 8, R.z]]; } break;
          case 'taxiOut': if (follow(p, dt, p.k.TAXI_MS)) { p.state = 'takeoff'; p.speed = 0; p.hx = -1; p.hz = 0; } break;
          case 'takeoff': {
            p.speed += p.k.TAKEOFF_ACC * dt; p.x -= p.speed * dt;
            if (p.speed > p.k.ROTATE_MS) { p.pitch = Math.min(p.k.CLIMB_DEG * D, p.pitch + dt * 0.25); p.y += p.speed * Math.sin(p.pitch) * dt; }
            if (p.x < K.GONE_X) { p.state = 'away'; p.t = rand(K.AWAY_S); p.g.visible = false; p.pitch = 0; mover = null; }
            break; }
          case 'approach': {
            p.speed = Math.max(p.k.APPROACH_MS * 0.85, p.speed - dt * 0.6); p.x -= p.speed * dt;
            p.y = p.G + Math.max(0, (p.x - touchX) * tanG); p.pitch = p.x > touchX + 30 ? 2 * D : 5 * D * (1 - Math.max(0, p.x - touchX) / 30); // flare at the end
            if (p.x <= touchX) { p.state = 'rollout'; p.y = p.G; }
            break; }
          case 'rollout': {
            p.pitch = Math.max(0, p.pitch - dt * 0.1); p.speed = Math.max(p.k.TAXI_MS, p.speed - p.k.BRAKE_ACC * dt); p.x -= p.speed * dt;
            if (p.x <= exitX + 4) { p.state = 'taxiIn'; p.pitch = 0; p.path = [[exitX, R.z], [exitX, T.z], [p.stand.x, T.z], [p.stand.x, p.stand.z]]; }
            break; }
          case 'taxiIn': if (follow(p, dt, p.k.TAXI_MS)) { p.state = 'parked'; p.t = rand(K.PARK_S); p.speed = 0; p.hx = 0; p.hz = -1; mover = null; } break;
        }
        if (p.state !== 'away') place(p);
        if (p.spin) { const S = p.k.SPIN_FLY, r = ['taxiOut', 'taxiIn'].includes(p.state) ? p.k.SPIN_TAXI : ['takeoff', 'approach', 'rollout'].includes(p.state) ? S : 0; p.spin.rotation.x += r * dt; }
      }
      // nothing moving: send the next one out, or bring the one away back in
      if (!mover) {
        const back = planes.find((p) => p.state === 'away' && p.t <= 0);
        if (back) self.arrive(planes.indexOf(back));
        else { const go = planes.find((p) => p.state === 'parked' && p.t <= 0); if (go) self.depart(planes.indexOf(go)); }
      }
    },
    onRunway: () => planes.filter((p) => ['takeoff', 'rollout'].includes(p.state) || (p.state === 'approach' && p.x < touchX + 60) || (p.state === 'taxiOut' && p.path && p.path.length <= 2)).length,
  };
  return self;
}
