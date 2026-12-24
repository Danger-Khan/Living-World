// Gulls: a quarter of them follow the ferry, a quarter walk the beach at times, the rest soar over
// the sea and now and then plunge for fish. They roost on the beach at night.

export const SETTINGS = {
  FOLLOW_FERRY_RING_M: 10,          // how far round the ferry the followers circle
  FOLLOW_HEIGHT_M: 8,
  BEACH_X: [-100, 80], BEACH_Z: 232,  // the stretch of beach they walk and roost on
  SOAR_HEIGHT_M: [12, 32],
  PLUNGE_CHANCE: 0.03,              // roughly the share of time a soaring gull spends plunging
  RAIN_ROOST_ABOVE: 0.65,           // heavy rain sends gulls back to the beach/roost
  SPEED: 10,
};
const K = SETTINGS;

export function fly(S, a, dt, bdt, E) {
  const W = this.W, t = this.app.G.uTime.value;
  const rain = E.rain ?? this.app.wx?.rain ?? 0;
  const stormy = rain > K.RAIN_ROOST_ABOVE;

  let tx = a.x, ty = a.y, tz = a.z, perched = false, mode;
  let speed = K.SPEED;

  // Roost at night or settle along the beach in heavy rain
  if (!E.day || stormy) {
    mode = 'roost';
    tx = -40 + a.seed * 120;
    tz = K.BEACH_Z + 4 + Math.sin(a.seed * 30) * 6;
    ty = Math.max(0.15, W.h(tx, tz)) + 0.05;
    perched = Math.hypot(a.x - tx, a.z - tz) < 1;
    if (stormy && !perched) speed *= 1.15;
  } else {
    const k = (a.seed * 4) | 0;
    const ferry = this.app.ferry;

    if (k === 0 && ferry?.position) {
      // Follow the ferry in a gentle ring
      mode = 'follow';
      const phase = t * 0.3 + a.seed * 20;
      const ring = K.FOLLOW_FERRY_RING_M * (0.8 + 0.3 * Math.sin(t * 0.12 + a.seed * 11));
      tx = ferry.position.x + Math.sin(phase) * ring;
      tz = ferry.position.z + Math.cos(phase) * ring;
      ty = K.FOLLOW_HEIGHT_M + Math.sin(t + a.seed * 5) * 3;
    } else if (k === 1 && Math.sin(t * 0.03 + a.seed * 10) > 0.3) {
      // Walk along the shoreline and pace subtly once arrived
      mode = 'beachwalk';
      tx = K.BEACH_X[0] + a.seed * (K.BEACH_X[1] - K.BEACH_X[0]);
      tz = K.BEACH_Z + Math.sin(a.seed * 40) * 4;
      ty = Math.max(W.h(tx, tz), 0.1) + 0.05;
      if (Math.hypot(a.x - tx, a.z - tz) < 2) {
        perched = true;
        a.x += Math.sin(t * 0.2 + a.seed * 9) * 0.5 * dt;
      }
    } else {
      // Soar over the sea; pause plunging near dusk/dawn when visibility drops
      mode = 'soar';
      const dir = a.seed > 0.5 ? 1 : -1;
      const ang = t * 0.08 * dir + a.seed * 20;
      tx = 60 + a.seed * 260 + Math.cos(ang) * 40;
      tz = 290 + Math.sin(ang) * 30;
      ty = K.SOAR_HEIGHT_M[0] + a.seed * (K.SOAR_HEIGHT_M[1] - K.SOAR_HEIGHT_M[0]);

      const goodLight = (E.sinceRise === undefined || E.sinceRise > 0.4) && (E.toSet === undefined || E.toSet > 0.4);
      if (goodLight && Math.sin(t * 0.21 + a.seed * 30) > 1 - K.PLUNGE_CHANCE) {
        mode = 'plunge';
        ty = 0.4;
        speed *= 1.25;
      }
    }
  }

  this.integrateBird(S, a, dt, [tx, ty, tz], speed, mode, perched);
}
