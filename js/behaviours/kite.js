// Black kite: soars on thermals over the city by day (higher round midday), swoops on scraps at
// the market now and then, and roosts in a park tree at night.

export const SETTINGS = {
  THERMAL_LOW_M: 40, THERMAL_RISE_M: 60, // height at dawn and dusk, and how much higher at midday
  CIRCLE_M: 30,                    // the size of its circles
  SWOOP_CHANCE: 0.015,             // roughly the share of time spent swooping on the market
  SWOOP_HEIGHT_M: 7,
  ROOST_HEIGHT_M: 9,
  SPEED: 9, SWOOP_SPEED: 15,
};
const K = SETTINGS;

export function fly(S, a, dt, bdt, E) {
  const W = this.W, t = this.app.G.uTime.value;
  let tx = a.x, ty = a.y, tz = a.z, perched = false, mode;
  if (!E.day) { mode = 'roost'; const pk = this.ctx.city.parks[0] || [130, 130]; tx = pk[0] + (a.seed - 0.5) * 10; tz = pk[1] + (a.seed * 3 % 1 - 0.5) * 10; ty = W.h(tx, tz) + K.ROOST_HEIGHT_M; perched = Math.hypot(a.x - tx, a.z - tz) < 1; }
  else {
    const thermal = K.THERMAL_LOW_M + K.THERMAL_RISE_M * Math.max(0, Math.sin((E.h - 7) / 12 * Math.PI));
    const ang = t * 0.09 * (a.seed > 0.5 ? 1 : -1) + a.seed * 30;
    tx = a.cx + Math.cos(ang) * K.CIRCLE_M; tz = a.cz + Math.sin(ang) * K.CIRCLE_M; ty = thermal + a.seed * 20; mode = 'soar';
    if (Math.sin(t * 0.017 + a.seed * 50) > 1 - K.SWOOP_CHANCE && this.ctx.city.places.markets[0]) { mode = 'swoop'; const m = this.ctx.city.places.markets[0]; tx = m.x; tz = m.z; ty = K.SWOOP_HEIGHT_M; }
  }
  this.integrateBird(S, a, dt, [tx, ty, tz], mode === 'swoop' ? K.SWOOP_SPEED : K.SPEED, mode, perched);
}
