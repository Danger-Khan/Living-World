// Vehicles: car following, queuing and giving way. Each vehicle looks ahead in its own lane and
// brakes to keep a safe gap (about 1.5 m standing, opening up with speed), so traffic queues
// behind slower vehicles and at junctions instead of driving through them. Pakistan drives on
// the left; the lanes themselves are set in js/traffic.js.
export function followTraffic(cars, busy, dt, state) {
  // car following: each vehicle looks ahead in its own lane and brakes to keep a safe gap,
  // so traffic queues behind slower vehicles and at junctions instead of driving through them
  const H = state.hash || (state.hash = new Map()); H.clear();
  cars.forEach((c, i) => { if (c.nightOff >= busy || !c.pos.lengthSq()) return; const k = Math.floor(c.pos.x / 8) * 8192 + Math.floor(c.pos.z / 8); let b = H.get(k); if (!b) H.set(k, b = []); b.push(c); });
  cars.forEach((c, i) => { c.id = i; });
  for (const c of cars) {
    if (c.brake === undefined) c.brake = 1;
    if (c.nightOff >= busy) continue;
    const fx = Math.sin(c.yaw), fz = Math.cos(c.yaw), cx = Math.floor(c.pos.x / 8), cz = Math.floor(c.pos.z / 8);
    let gap = 1e9;
    for (let a = -2; a <= 2; a++) for (let b = -2; b <= 2; b++) {
      const list = H.get((cx + a) * 8192 + cz + b); if (!list) continue;
      for (const o of list) {
        if (o === c) continue;
        const dx = o.pos.x - c.pos.x, dz = o.pos.z - c.pos.z, along = dx * fx + dz * fz;
        if (along > 22 || along < -2) continue;
        if (along <= 0 && c.id < o.id) continue; // side by side: the other one waits until they are apart
        const lat = Math.abs(dx * fz - dz * fx); if (lat > 1.5 + (c.T.Wd + o.T.Wd) * 0.25) continue;
        if (Math.abs(c.pos.y - o.pos.y) > 3) continue; // one on the flyover, one below
        const hd = fx * Math.sin(o.yaw) + fz * Math.cos(o.yaw);
        if (hd < -0.5) continue; // coming the other way, in the other lane
        // same way: follow it; crossing at a junction: a fixed order decides who gives way, so two cars never wait for each other
        if (hd < 0.5 && c.id < o.id) continue;
        gap = Math.min(gap, along <= 0 ? 0 : along - (c.T.L + o.T.L) / 2);
      }
    }
    const want = gap < 1.5 ? 0 : gap < 12 ? (gap - 1.5) / 10.5 : 1;
    c.brake += (want - c.brake) * Math.min(1, dt * (want < c.brake ? 6 : 1.5)); // brake hard, pull away gently
  }
}
