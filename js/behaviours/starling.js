// Common starling: feeds on the ground by day near the grazing cattle, now and then rolling up
// into the air; gathers in a murmuration just before sunset (mostly in the cooler months); roosts
// in the trees by the hujra at night. Flying and flocking are in shared/flying.js.

export const SETTINGS = {
  MURMUR_FROM_H: 0.6,              // the murmuration starts this many hours before sunset
  MURMUR_TO_H: -0.05,              // and ends this many hours after it (negative = after)
  MURMUR_MONTHS: 'Sep to Mar',     // when it happens (see `murmurSeason` below)
  MURMUR_CENTRE: [-60, 70, 120],   // where the flock swirls: x, height, z
  MURMUR_SPEED: 12,
  ROOST_HEIGHT_M: [7, 11],         // how high in the roost trees
  FORAGE_SPREAD_M: 12,             // how far from the cattle they feed
  ROLLER_HEIGHT_M: 2,              // how high they rise when rolling
  RAIN_ROOST_ABOVE: 0.65,          // heavy rain pushes starlings back to the roost trees
  FLY_SPEED: 8, ROOST_FLY_SPEED: 14,
};
const K = SETTINGS;
const murmurSeason = (E) => E.winter || E.month <= 3 || E.month >= 9;

export function fly(S, a, dt, bdt, E) {
  const W = this.W, t = this.app.G.uTime.value;
  const rain = E.rain ?? this.app.wx?.rain ?? 0;
  const stormy = rain > K.RAIN_ROOST_ABOVE;

  let tx = a.x, ty = a.y, tz = a.z, perched = false, mode;
  const murm = !stormy && E.toSet > K.MURMUR_TO_H && E.toSet < K.MURMUR_FROM_H && murmurSeason(E);

  if (stormy || (!E.day && !(E.toSet > -0.3 && E.toSet < 0))) {
    mode = 'roost';
    const p = this.ctx.village?.hujra;
    const bx = p ? p[0] : 0;
    const bz = p ? p[1] : 0;
    tx = bx - 12 + (a.seed - 0.5) * 8;
    tz = bz - 18 + ((a.seed * 7) % 1 - 0.5) * 8;
    ty = W.h(tx, tz) + K.ROOST_HEIGHT_M[0] + a.seed * (K.ROOST_HEIGHT_M[1] - K.ROOST_HEIGHT_M[0]);
    perched = Math.hypot(a.x - tx, a.z - tz) < 1.5 && Math.abs(a.y - ty) < 1.5;
  } else if (murm) {
    mode = 'murmur';
    this.flock(S, a, dt, K.MURMUR_CENTRE);
    return this.integrateBird(S, a, dt, null, K.MURMUR_SPEED, 'murmur');
  } else {
    const cattle = this.species.cattle?.agents;
    const idx = cattle && cattle.length ? Math.min(cattle.length - 1, Math.floor(a.seed * 2) * 8) : -1;
    const herd = idx >= 0 ? cattle[idx] : null;
    const hx = herd ? herd.x : a.x;
    const hz = herd ? herd.z : a.z;

    // Slightly calmer rolling cadence and fewer rolls in heavy drizzle
    const rollThreshold = rain > 0.3 ? 0.94 : 0.85;
    mode = Math.sin(t * 0.05 + a.seed) > rollThreshold ? 'roller' : 'forage';

    // Gently drift the forage offset over time so birds don't freeze on one spot
    const sway = t * 0.04;
    tx = hx + Math.sin(a.seed * 50 + sway) * K.FORAGE_SPREAD_M;
    tz = hz + Math.cos(a.seed * 31 + sway) * K.FORAGE_SPREAD_M;
    ty = W.h(tx, tz) + (mode === 'roller' ? K.ROLLER_HEIGHT_M + Math.sin(t * 2 + a.seed * 9) * 1.5 : 0.05);

    if (mode === 'forage' && Math.hypot(a.x - tx, a.z - tz) < 3) {
      perched = true;
      a.x += Math.sin(t * 0.7 + a.seed * 40) * 0.5 * dt;
      a.z += Math.cos(t * 0.6 + a.seed * 20) * 0.5 * dt;
    }
  }

  let speed = mode === 'roost' ? K.ROOST_FLY_SPEED : K.FLY_SPEED;
  if (stormy && !perched) speed *= 1.15;
  this.integrateBird(S, a, dt, [tx, ty, tz], speed, mode, perched);
}
