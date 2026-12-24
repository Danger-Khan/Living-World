// Gulls: a quarter of them follow the ferry, a quarter walk the beach at times, the rest soar over
// the sea and now and then plunge for fish. They roost on the beach at night.

export const SETTINGS = {
  FOLLOW_FERRY_RING_M: 10,         // how far round the ferry the followers circle
  FOLLOW_HEIGHT_M: 8,
  BEACH_X: [-100, 80], BEACH_Z: 232, // the stretch of beach they walk and roost on
  SOAR_HEIGHT_M: [12, 32],
  PLUNGE_CHANCE: 0.03,             // roughly the share of time a soaring gull spends plunging
  SPEED: 10,
};
const K = SETTINGS;

export function fly(S, a, dt, bdt, E) {
  const W = this.W, t = this.app.G.uTime.value;
  let tx = a.x, ty = a.y, tz = a.z, perched = false, mode;
  if (!E.day) { mode = 'roost'; tx = -40 + a.seed * 120; tz = K.BEACH_Z + 4 + Math.sin(a.seed * 30) * 6; ty = Math.max(0.15, W.h(tx, tz)) + 0.05; perched = Math.hypot(a.x - tx, a.z - tz) < 1; }
  else {
    const k = (a.seed * 4) | 0;
    if (k === 0) { mode = 'follow'; const f = this.app.ferry; tx = f.position.x + Math.sin(t * 0.3 + a.seed * 20) * K.FOLLOW_FERRY_RING_M; tz = f.position.z + Math.cos(t * 0.3 + a.seed * 20) * K.FOLLOW_FERRY_RING_M; ty = K.FOLLOW_HEIGHT_M + Math.sin(t + a.seed * 5) * 3; }
    else if (k === 1 && Math.sin(t * 0.03 + a.seed * 10) > 0.3) { mode = 'beachwalk'; tx = K.BEACH_X[0] + a.seed * (K.BEACH_X[1] - K.BEACH_X[0]); tz = K.BEACH_Z + Math.sin(a.seed * 40) * 4; ty = Math.max(W.h(tx, tz), 0.1) + 0.05; if (Math.hypot(a.x - tx, a.z - tz) < 2) { perched = true; a.x += Math.sin(t * 0.2 + a.seed * 9) * 0.5 * dt; } }
    else { mode = 'soar'; const ang = t * 0.08 * (a.seed > 0.5 ? 1 : -1) + a.seed * 20; tx = 60 + a.seed * 260 + Math.cos(ang) * 40; tz = 290 + Math.sin(ang) * 30; ty = K.SOAR_HEIGHT_M[0] + a.seed * (K.SOAR_HEIGHT_M[1] - K.SOAR_HEIGHT_M[0]); if (Math.sin(t * 0.21 + a.seed * 30) > 1 - K.PLUNGE_CHANCE) { mode = 'plunge'; ty = 0.4; } }
  }
  this.integrateBird(S, a, dt, [tx, ty, tz], K.SPEED, mode, perched);
}
