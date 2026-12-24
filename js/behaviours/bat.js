// Indian flying fox (fruit bat): hangs in the roost tree by day, fanning its wings in the sun;
// leaves one by one 20 to 30 minutes after sunset, feeds in the orchards at night, and is back
// before dawn.

export const SETTINGS = {
  ORCHARDS: [[-120, 120], [-60, 170], [20, 90], [-150, 80]], // where they feed (x, z)
  BACK_BEFORE_SUNRISE_H: 1,        // home this long before sunrise
  ROOST_HEIGHT_M: [10, 13],
  FAN_IF_CLOUD_BELOW: 0.6,         // fan their wings when the sky is clearer than this
  FEED_HEIGHT_M: 7,
  SPEED: 8,
};
const K = SETTINGS;

export function fly(S, a, dt, bdt, E) {
  const W = this.W, t = this.app.G.uTime.value;
  let tx = a.x, ty = a.y, tz = a.z, perched = false, mode;
  const night = !E.day && (E.sinceSet > a.departDelay || E.h < E.rise - K.BACK_BEFORE_SUNRISE_H);
  if (!night) { mode = 'hang'; tx = a.roost[0]; tz = a.roost[1]; ty = W.h(tx, tz) + K.ROOST_HEIGHT_M[0] + a.seed * (K.ROOST_HEIGHT_M[1] - K.ROOST_HEIGHT_M[0]); perched = Math.hypot(a.x - tx, a.z - tz) < 0.8 && Math.abs(a.y - ty) < 1; if (perched && E.day && this.app.wx?.cloud < K.FAN_IF_CLOUD_BELOW && Math.sin(t * 0.5 + a.seed * 30) > 0.6) mode = 'fan'; }
  else { const orch = K.ORCHARDS[Math.floor(a.seed * 4)]; mode = Math.hypot(a.x - orch[0], a.z - orch[1]) < 15 ? 'feed' : 'fly'; tx = orch[0] + Math.sin(t * 0.4 + a.seed * 30) * 10; tz = orch[1] + Math.cos(t * 0.35 + a.seed * 20) * 10; ty = W.h(tx, tz) + K.FEED_HEIGHT_M + Math.sin(t + a.seed * 9) * 2; }
  this.integrateBird(S, a, dt, [tx, ty, tz], K.SPEED, mode, perched);
}
