// Real sun and moon positions for Peshawar, plus Peshawar local time (PKT, UTC+5, no daylight saving).
export const PESHAWAR = { lat: 34.0151, lon: 71.5249, tzHours: 5, name: 'Peshawar, Khyber Pakhtunkhwa' };
const D2R = Math.PI / 180;

function eqToHorizon(ra, dec, jdn, lat, lon) {
  const gmst = (280.46061837 + 360.98564736629 * jdn) % 360;
  const ha = (gmst + lon - ra / D2R) * D2R;
  const la = lat * D2R;
  const el = Math.asin(Math.sin(la) * Math.sin(dec) + Math.cos(la) * Math.cos(dec) * Math.cos(ha));
  const az = Math.atan2(-Math.sin(ha), Math.tan(dec) * Math.cos(la) - Math.sin(la) * Math.cos(ha));
  return { el, az };
}
function eclToEq(lam, beta, n) {
  const eps = (23.439 - 0.0000004 * n) * D2R;
  const ra = Math.atan2(Math.sin(lam) * Math.cos(eps) - Math.tan(beta) * Math.sin(eps), Math.cos(lam));
  const dec = Math.asin(Math.sin(beta) * Math.cos(eps) + Math.cos(beta) * Math.sin(eps) * Math.sin(lam));
  return { ra, dec };
}
// direction vector in world space: north = -z, east = +x
export function dirFromElAz(el, az) {
  return [Math.cos(el) * Math.sin(az), Math.sin(el), -Math.cos(el) * Math.cos(az)];
}
export function sunMoon(utcMs, lat = PESHAWAR.lat, lon = PESHAWAR.lon) {
  const n = utcMs / 86400000 + 2440587.5 - 2451545.0;
  const L = (280.460 + 0.9856474 * n) * D2R, g = (357.528 + 0.9856003 * n) * D2R;
  const lamS = L + (1.915 * Math.sin(g) + 0.020 * Math.sin(2 * g)) * D2R;
  const s = eclToEq(lamS, 0, n);
  const sun = eqToHorizon(s.ra, s.dec, n, lat, lon);
  // low-precision moon
  const Lm = (218.316 + 13.176396 * n) * D2R, Mm = (134.963 + 13.064993 * n) * D2R, Fm = (93.272 + 13.229350 * n) * D2R;
  const lamM = Lm + 6.289 * D2R * Math.sin(Mm), betM = 5.128 * D2R * Math.sin(Fm);
  const m = eclToEq(lamM, betM, n);
  const moon = eqToHorizon(m.ra, m.dec, n, lat, lon);
  let phase = ((lamM - lamS) / (2 * Math.PI)) % 1; if (phase < 0) phase += 1; // 0 new, 0.5 full
  return { sun: { ...sun, dir: dirFromElAz(sun.el, sun.az) }, moon: { ...moon, dir: dirFromElAz(moon.el, moon.az), phase } };
}
// Local wall-clock parts in Peshawar for a UTC instant
export function localParts(utcMs) {
  const d = new Date(utcMs + PESHAWAR.tzHours * 3600000);
  const start = Date.UTC(d.getUTCFullYear(), 0, 1);
  const doy = Math.floor((d.getTime() - start) / 86400000) + 1;
  return { year: d.getUTCFullYear(), month: d.getUTCMonth(), day: d.getUTCDate(), hour: d.getUTCHours() + d.getUTCMinutes() / 60 + d.getUTCSeconds() / 3600, doy };
}
// UTC instant for a Peshawar local day-of-year and hour
export function utcFromLocal(year, doy, hour) {
  return Date.UTC(year, 0, 1) + (doy - 1) * 86400000 + hour * 3600000 - PESHAWAR.tzHours * 3600000;
}
// sunrise and sunset for a local day (search)
export function sunTimes(year, doy) {
  let rise = null, set = null, prev = null;
  for (let m = 0; m <= 24 * 60; m += 4) {
    const el = sunMoon(utcFromLocal(year, doy, m / 60)).sun.el;
    if (prev !== null) {
      if (prev < -0.0145 && el >= -0.0145) rise = m / 60;
      if (prev >= -0.0145 && el < -0.0145) set = m / 60;
    }
    prev = el;
  }
  return { rise, set };
}
