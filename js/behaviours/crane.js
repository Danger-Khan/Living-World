// The tower crane on the construction site: the jib swings, the trolley runs out and back along
// it, and the hook lowers and lifts its load. Nobody works it from 20:00 to 06:00: it eases to rest
// with the trolley in by the mast and the hook up, and is left free to turn slowly with the wind.
// At night red lights burn on the jib tip, on the trolley over the hook, over the cab and on the
// counter-jib; by day only the tip blinks.
export const SETTINGS = {
  SWING_RAD: 1.6,                  // how far the jib swings each way, radians
  SWING_RATE: 0.05,                // how fast it swings (bigger is quicker)
  TROLLEY_FROM_M: 14, TROLLEY_RUN_M: 22, TROLLEY_RATE: 0.11,
  HOOK_FROM_M: 20, HOOK_RUN_M: 25, HOOK_RATE: 0.07,
  LIGHT_BLINK_RATE: 3,
  REST_FROM_H: 20, REST_TO_H: 6,   // no work between these hours
  REST_TROLLEY_M: 6, REST_HOOK_M: 4, // where the trolley and hook are parked
  SETTLE_RATE: 0.25,               // how quickly it eases to rest or back to work
};
const K = SETTINGS;

export const resting = (hour) => hour >= K.REST_FROM_H || hour < K.REST_TO_H;

export function work(a, t, hour = 12, night = 0, dt = 0.016) {
  const target = resting(hour) ? 1 : 0;
  if (a.rest == null) a.rest = target; // a page opened at night starts with the crane already at rest
  a.rest += (target - a.rest) * Math.min(1, dt * K.SETTLE_RATE);
  const r = a.rest, w = 1 - r;
  const swing = Math.sin(t * K.SWING_RATE) * K.SWING_RAD, idle = (a.restAng ??= swing) + Math.sin(t * 0.012) * 0.2; // weathervaning
  a.jib.rotation.y = swing * w + idle * r;
  if (r < 0.01) a.restAng = swing; // remember where work stopped
  const tx = (K.TROLLEY_FROM_M + K.TROLLEY_RUN_M * (0.5 + 0.5 * Math.sin(t * K.TROLLEY_RATE))) * w + K.REST_TROLLEY_M * r;
  const drop = (K.HOOK_FROM_M + K.HOOK_RUN_M * (0.5 + 0.5 * Math.sin(t * K.HOOK_RATE))) * w + K.REST_HOOK_M * r;
  a.cable.position.set(tx, -drop / 2, 0); a.cable.scale.y = drop; a.load.position.set(tx, -drop, 0);
  a.load.visible = r < 0.5; // the load is set down for the night
  if (a.trolleyLamp) a.trolleyLamp.position.x = tx;
  if (a.glowPos) { a.glowPos.setX(2, tx); a.glowPos.needsUpdate = true; } // the trolley's glow
  const blink = Math.sin(t * K.LIGHT_BLINK_RATE) > 0;
  a.tip.material.emissiveIntensity = night > 0.3 ? (blink ? 4 : 1.2) : (blink ? 3 : 0.2);
  if (a.lampMat) a.lampMat.emissiveIntensity = night > 0.3 ? (Math.sin(t * 1.2) > -0.3 ? 3.5 : 1) : 0;
  if (a.glows) { const on = night > 0.3; for (const g of a.glows) g.visible = on; a.glowMat.opacity = Math.sin(t * 1.2) > -0.3 ? 1 : 0.45; } // the glow round each lamp, at night only
}
