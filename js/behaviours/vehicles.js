// Vehicles: car following, queuing and giving way. Each vehicle looks ahead in its own lane and
// brakes to keep a safe gap (about 1.5 m standing, opening up with speed), so traffic queues
// behind slower vehicles and at junctions instead of driving through them. Pakistan drives on
// the left; the lanes themselves are set in js/traffic.js.
export function followTraffic(cars, busy, dt, state) {
  const H = state.hash || (state.hash = new Map());
  H.clear();

  // Single pass: assign IDs, cache forward vectors, and populate the spatial hash
  for (let i = 0; i < cars.length; i++) {
    const c = cars[i];
    c.id = i;
    if (c.brake === undefined) c.brake = 1;
    if (c.nightOff >= busy || !c.pos.lengthSq()) continue;

    c._fx = Math.sin(c.yaw);
    c._fz = Math.cos(c.yaw);
    const k = Math.floor(c.pos.x / 8) * 8192 + Math.floor(c.pos.z / 8);
    let b = H.get(k);
    if (!b) H.set(k, (b = []));
    b.push(c);
  }

  for (let i = 0; i < cars.length; i++) {
    const c = cars[i];
    if (c.nightOff >= busy || !c.pos.lengthSq()) continue;

    const fx = c._fx, fz = c._fz;
    const cx = Math.floor(c.pos.x / 8), cz = Math.floor(c.pos.z / 8);
    const spd = c.speed || 0; // gracefully falls back if speed isn't set on the car
    const lookAhead = spd > 0 ? Math.min(28, 16 + spd * 1.1) : 22;
    let gap = 1e9;
    let leaderBrake = 1;

    for (let a = -2; a <= 2; a++) {
      for (let b = -2; b <= 2; b++) {
        const list = H.get((cx + a) * 8192 + cz + b);
        if (!list) continue;

        for (let j = 0; j < list.length; j++) {
          const o = list[j];
          if (o === c) continue;

          const dx = o.pos.x - c.pos.x;
          const dz = o.pos.z - c.pos.z;
          const along = dx * fx + dz * fz;
          if (along > lookAhead || along < -2) continue;
          if (along <= 0 && c.id < o.id) continue; // side by side: fixed tie-breaker

          const lat = Math.abs(dx * fz - dz * fx);
          if (lat > 1.5 + (c.T.Wd + o.T.Wd) * 0.25) continue;
          if (Math.abs(c.pos.y - o.pos.y) > 3) continue; // flyover vs ground

          const hd = fx * o._fx + fz * o._fz;
          if (hd < -0.5) continue; // oncoming traffic in opposite lane
          if (hd < 0.5 && c.id < o.id) continue; // junction crossing: fixed give-way order

          const d = along <= 0 ? 0 : along - (c.T.L + o.T.L) / 2;
          if (d < gap) {
            gap = d;
            leaderBrake = o.brake;
          }
        }
      }
    }

    // Scale desired gap slightly with speed and anticipate a braking leader
    const standGap = 1.5;
    const cruiseGap = 12 + spd * 0.35;
    let want = gap < standGap ? 0 : gap < cruiseGap ? (gap - standGap) / (cruiseGap - standGap) : 1;

    if (gap < cruiseGap && leaderBrake < 0.4) {
      want = Math.min(want, leaderBrake + 0.15);
    }

    // Brake hard when closing fast, pull away smoothly once the gap clears
    const rate = want < c.brake ? (gap < 4 ? 8 : 6) : 1.5;
    c.brake += (want - c.brake) * Math.min(1, dt * rate);
  }
}
