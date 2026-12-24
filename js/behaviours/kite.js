// Black kite: soars on thermals over the city by day (higher round midday), swoops on scraps at
// the market now and then, and roosts in a park tree at night.

export const SETTINGS = {
  THERMAL_LOW_M: 40, THERMAL_RISE_M: 60, // height at dawn and dusk, and how much higher at midday
  CIRCLE_M: 30,                    // the size of its circles
  SWOOP_CHANCE: 0.015,             // roughly the share of time spent swooping on the market
  SWOOP_HEIGHT_M: 7,
  ROOST_HEIGHT_M: 9,
  RAIN_ROOST_ABOVE: 0.6,           // heavy rain sends kites back to the park trees
  SPEED: 9, SWOOP_SPEED: 15,
};
const K = SETTINGS;

export function fly(S, a, dt, bdt, E) {
  const W = this.W, t = this.app.G.uTime.value;
  const wx = this.app.wx;
  const rain = E.rain ?? wx?.rain ?? 0;
  const cloud = wx?.cloud ?? 0;
  const stormy = rain > K.RAIN_ROOST_ABOVE;

  let tx = a.x, ty = a.y, tz = a.z, perched = false, mode;
  let speed = K.SPEED;

  // Roost in the park tree at night or during heavy rain
  if (!E.day || stormy) {
    mode = 'roost';
    const parks = this.ctx.city?.parks;
    const pk = (parks && parks.length) ? parks[0] : [130, 130];
    tx = pk[0] + (a.seed - 0.5) * 10;
    tz = pk[1] + ((a.seed * 3) % 1 - 0.5) * 10;
    ty = W.h(tx, tz) + K.ROOST_HEIGHT_M;
    perched = Math.hypot(a.x - tx, a.z - tz) < 1;
    if (stormy && !perched) speed *= 1.15;
  } else {
    // Stronger thermals under clear, warm midday skies; lower soaring when overcast
    const sunLift = Math.max(0, Math.sin(((E.h - 7) / 12) * Math.PI));
    const cloudFactor = 1 - Math.min(0.55, cloud * 0.55);
    const thermal = K.THERMAL_LOW_M + K.THERMAL_RISE_M * sunLift * cloudFactor;

    const dir = a.seed > 0.5 ? 1 : -1;
    const ang = t * 0.09 * dir + a.seed * 30;
    const radius = K.CIRCLE_M * (0.85 + 0.25 * Math.sin(t * 0.04 + a.seed * 12));

    tx = a.cx + Math.cos(ang) * radius;
    tz = a.cz + Math.sin(ang) * radius;
    ty = thermal + a.seed * 20;
    mode = 'soar';

    // Swoop on market scraps during active daytime hours (skip in very low light)
    const markets = this.ctx.city?.places?.markets;
    const goodLight = (E.sinceRise === undefined || E.sinceRise > 0.35) && (E.toSet === undefined || E.toSet > 0.35);
    if (goodLight && markets && markets.length && Math.sin(t * 0.017 + a.seed * 50) > 1 - K.SWOOP_CHANCE) {
      mode = 'swoop';
      const m = markets[Math.floor(a.seed * markets.length) % markets.length];
      tx = m.x;
      tz = m.z;
      ty = K.SWOOP_HEIGHT_M;
      speed = K.SWOOP_SPEED;
    }
  }

  this.integrateBird(S, a, dt, [tx, ty, tz], speed, mode, perched);
}
