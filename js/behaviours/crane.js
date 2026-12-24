// The tower crane on the construction site: the jib swings, the trolley runs out and back along
// it, and the hook lowers and lifts its load. The red light on the tip blinks.
export const SETTINGS = {
  SWING_RAD: 1.6,                  // how far the jib swings each way, radians
  SWING_RATE: 0.05,                // how fast it swings (bigger is quicker)
  TROLLEY_FROM_M: 14, TROLLEY_RUN_M: 22, TROLLEY_RATE: 0.11,
  HOOK_FROM_M: 20, HOOK_RUN_M: 25, HOOK_RATE: 0.07,
  LIGHT_BLINK_RATE: 3,
};
const K = SETTINGS;

export function work(a, t) {
  a.jib.rotation.y = Math.sin(t * K.SWING_RATE) * K.SWING_RAD;
  const tx = K.TROLLEY_FROM_M + K.TROLLEY_RUN_M * (0.5 + 0.5 * Math.sin(t * K.TROLLEY_RATE));
  const drop = K.HOOK_FROM_M + K.HOOK_RUN_M * (0.5 + 0.5 * Math.sin(t * K.HOOK_RATE));
  a.cable.position.set(tx, -drop / 2, 0); a.cable.scale.y = drop; a.load.position.set(tx, -drop, 0);
  a.tip.material.emissiveIntensity = (Math.sin(t * K.LIGHT_BLINK_RATE) > 0 ? 3 : 0.2);
}
