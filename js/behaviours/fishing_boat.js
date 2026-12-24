// Small ships: Imaad's fishing boats, each working its own patch of water off the coast, rocking
// on the swell. How many there are is smallShips in js/caps.js.
export const SETTINGS = {
  SPEED_MS: 3.2,                   // each boat is given 85% to 115% of this
  KEEP_OFF_SHORE_M: 6,             // water at least this deep under and round them
  BOB_M: 0.25,                     // how much they rise and fall on the swell
  SINK_M: -0.5,                    // how far the hull sits below the surface
  PATCH_M: [[35, 60], [18, 28]],   // size of each boat's patch: half length and half width ranges
};
