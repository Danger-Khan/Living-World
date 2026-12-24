// The train. It runs to a timetable on the world clock (js/railway.js): it stands at each station
// for trainStopMinutes (js/caps.js), then speeds up, runs and slows into the next station.
export const SETTINGS = {
  TOP_SPEED_MS: 11,                // about 40 km/h
  ACCELERATION: 0.5,               // metres a second, every second, both speeding up and slowing
};
