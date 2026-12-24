// Private car. Size and speed; how cars keep their distance is in vehicles.js, and their routes
// (always the left lane) in js/traffic.js. How many there are is in js/caps.js.
export const SETTINGS = {
  LENGTH_M: 4.3, WIDTH_M: 1.8, HEIGHT_M: 1.0,
  CABIN_M: [2.2, 0.7, 1.6],        // cabin length, height above the body, width
  SPEED_MS: [9, 13],               // cruising speed in metres a second (9 m/s is about 32 km/h)
};
