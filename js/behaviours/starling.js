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
  FLY_SPEED: 8, ROOST_FLY_SPEED: 14,
};
const K = SETTINGS;
const murmurSeason = (E) => E.winter || E.month <= 3 || E.month >= 9;

export function fly(S, a, dt, bdt, E) {
  const W = this.W, t = this.app.G.uTime.value;
  let tx = a.x, ty = a.y, tz = a.z, perched = false, mode;
  const murm = E.toSet > K.MURMUR_TO_H && E.toSet < K.MURMUR_FROM_H && murmurSeason(E);
  if (!E.day && !(E.toSet > -0.3 && E.toSet < 0)) { mode = 'roost'; const p = this.ctx.village.hujra; tx = p[0] - 12 + (a.seed - 0.5) * 8; tz = p[1] - 18 + (a.seed * 7 % 1 - 0.5) * 8; ty = W.h(tx, tz) + K.ROOST_HEIGHT_M[0] + a.seed * (K.ROOST_HEIGHT_M[1] - K.ROOST_HEIGHT_M[0]); }
  else if (murm) { mode = 'murmur'; this.flock(S, a, dt, K.MURMUR_CENTRE); return this.integrateBird(S, a, dt, null, K.MURMUR_SPEED, 'murmur'); }
  else {
    const herd = this.species.cattle.agents[Math.floor(a.seed * 2) * 8];
    mode = (Math.sin(t * 0.05 + a.seed) > 0.85) ? 'roller' : 'forage';
    tx = herd.x + Math.sin(a.seed * 50) * K.FORAGE_SPREAD_M; tz = herd.z + Math.cos(a.seed * 31) * K.FORAGE_SPREAD_M; ty = W.h(tx, tz) + (mode === 'roller' ? K.ROLLER_HEIGHT_M + Math.sin(t * 2 + a.seed * 9) * 1.5 : 0.05);
    if (mode === 'forage' && Math.hypot(a.x - tx, a.z - tz) < 3) { perched = true; a.x += (Math.sin(t * 0.7 + a.seed * 40) * 0.5) * dt; a.z += (Math.cos(t * 0.6 + a.seed * 20) * 0.5) * dt; }
  }
  const speed = mode === 'roost' ? K.ROOST_FLY_SPEED : K.FLY_SPEED;
  this.integrateBird(S, a, dt, [tx, ty, tz], speed, mode, perched);
}
