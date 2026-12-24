// Indian flying fox (fruit bat): hangs in the roost tree by day, fanning its wings in the sun;
// leaves one by one 20 to 30 minutes after sunset, feeds in the orchards at night, and is back
// before dawn.

export const SETTINGS = {
  ORCHARDS: [[-120, 120], [-60, 170], [20, 90], [-150, 80]], // where they feed (x, z)
  BACK_BEFORE_SUNRISE_H: 1,        // home this long before sunrise
  ROOST_HEIGHT_M: [10, 13],
  FAN_IF_CLOUD_BELOW: 0.6,         // fan their wings when the sky is clearer than this
  FAN_ABOVE_C: 24,                 // only fan when it's warm enough to cool down
  RAIN_ROOST_ABOVE: 0.55,          // stay/return to roost in heavy rain
  FEED_HEIGHT_M: 7,
  SPEED: 8,
};
const K = SETTINGS;

export function fly(S, a, dt, bdt, E) {
  const W = this.W, t = this.app.G.uTime.value;
  const wx = this.app.wx;
  const wet = (E.rain ?? wx?.rain ?? 0) > K.RAIN_ROOST_ABOVE;
  const cloud = wx?.cloud ?? 0;
  const hot = (E.temp ?? 26) > K.FAN_ABOVE_C;

  let tx = a.x, ty = a.y, tz = a.z, perched = false, mode;
  let speed = K.SPEED;

  // Stay/return home in heavy rain; otherwise leave after departDelay and return before sunrise
  const night = !wet && !E.day && (E.sinceSet > a.departDelay || E.h < E.rise - K.BACK_BEFORE_SUNRISE_H);

  if (!night) {
    mode = 'hang';
    tx = a.roost[0];
    tz = a.roost[1];
    ty = W.h(tx, tz) + K.ROOST_HEIGHT_M[0] + a.seed * (K.ROOST_HEIGHT_M[1] - K.ROOST_HEIGHT_M[0]);
    perched = Math.hypot(a.x - tx, a.z - tz) < 0.8 && Math.abs(a.y - ty) < 1;

    // Fan wings only when perched, warm, dry, and the sky is clear enough for sun
    if (perched && E.day && !wet && hot && cloud < K.FAN_IF_CLOUD_BELOW && Math.sin(t * 0.5 + a.seed * 30) > 0.6) {
      mode = 'fan';
    }
    // Slight hurry when returning before dawn or escaping rain
    if (!perched && (wet || E.h >= E.rise - K.BACK_BEFORE_SUNRISE_H)) speed *= 1.15;
  } else {
    // Slowly rotate between two orchards over the night so bats don't orbit one spot forever
    const n = K.ORCHARDS.length;
    const shift = Math.floor((t * 0.008) + a.seed * 2) % n;
    const orch = K.ORCHARDS[(Math.floor(a.seed * n) + shift) % n];

    const dist = Math.hypot(a.x - orch[0], a.z - orch[1]);
    mode = dist < 15 ? 'feed' : 'fly';

    // Tighter, calmer weaving while feeding; broader arc while commuting
    const orbit = mode === 'feed' ? 10 : 14;
    tx = orch[0] + Math.sin(t * 0.4 + a.seed * 30) * orbit;
    tz = orch[1] + Math.cos(t * 0.35 + a.seed * 20) * orbit;
    ty = W.h(tx, tz) + K.FEED_HEIGHT_M + Math.sin(t + a.seed * 9) * (mode === 'feed' ? 1.5 : 2.2);
  }

  this.integrateBird(S, a, dt, [tx, ty, tz], speed, mode, perched);
}
