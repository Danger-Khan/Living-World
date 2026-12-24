import { PESHAWAR } from './astro.js';
import { CLIMATE, climateTemp } from './season.js';
import { hash2 } from './noise.js';

// Live Peshawar weather from Open-Meteo (free, no key). Falls back to the
// typical climate of the month if the request fails (offline, blocked).
const URL = `https://api.open-meteo.com/v1/forecast?latitude=${PESHAWAR.lat}&longitude=${PESHAWAR.lon}` +
  '&current=temperature_2m,relative_humidity_2m,precipitation,rain,cloud_cover,weather_code,wind_speed_10m,wind_direction_10m,visibility,is_day&timezone=Asia%2FKarachi';

export const weather = { source: 'loading', live: null, mode: 'live', saved: null };

// The reading saved by the hourly GitHub workflow (.github/workflows/weather.yml) on the repository's
// weather-data branch. It is read when Open-Meteo can't be reached from the visitor's network, and its
// airport observation (if any) is used to cross-check rain. Older than SAVED_MAX_H, it isn't used.
export const SAVED_URL = 'https://raw.githubusercontent.com/Danger-Khan/Living-World/weather-data/weather.json';
const SAVED_MAX_H = 6;
const ageH = (iso) => (Date.now() - Date.parse(iso)) / 3600000;
async function fetchSaved() {
  try {
    const ctl = new AbortController(); const timer = setTimeout(() => ctl.abort(), 15000);
    const r = await fetch(SAVED_URL + '?t=' + Math.floor(Date.now() / 600000), { signal: ctl.signal }); clearTimeout(timer);
    if (!r.ok) return null;
    const j = await r.json(); if (!j || !j.fetched) return null;
    weather.saved = j; return j;
  } catch (e) { return null; }
}
const hhmm = (iso) => { const d = new Date(Date.parse(iso) + 5 * 3600000); return String(d.getUTCHours()).padStart(2, '0') + ':' + String(d.getUTCMinutes()).padStart(2, '0'); };

// The request is retried (the page is busy compiling shaders when it first loads, which can make a
// short time limit run out), and the reason it failed is shown: timed out, blocked or offline, or
// an error reply from the service. The typical climate is used until a reply arrives.
let tries = 0;
export async function fetchLive() {
  try {
    const ctl = new AbortController(); const timer = setTimeout(() => ctl.abort(), 20000);
    const r = await fetch(URL, { signal: ctl.signal, cache: 'no-store' }); clearTimeout(timer);
    if (!r.ok) throw Object.assign(new Error('http'), { why: `service replied ${r.status}` });
    const j = await r.json(); const c = j.current;
    weather.live = { temp: c.temperature_2m, hum: c.relative_humidity_2m, rain: c.rain ?? c.precipitation, cloud: c.cloud_cover,
      code: c.weather_code, wind: c.wind_speed_10m, windDir: c.wind_direction_10m, vis: c.visibility, time: c.time };
    weather.source = `Open-Meteo live, read ${c.time ? c.time.slice(11, 16) : 'now'}`; weather.why = ''; tries = 0;
    fetchSaved(); // for the airport observation that cross-checks rain
  } catch (e) {
    weather.live = null;
    weather.why = e.why || (e.name === 'AbortError' ? 'timed out' : navigator.onLine === false ? 'offline' : 'blocked or unreachable');
    // second choice: the reading the site saved within the last few hours
    const j = await fetchSaved();
    if (j && j.current && ageH(j.fetched) < SAVED_MAX_H) {
      weather.live = { ...j.current }; weather.source = `Open-Meteo, saved on the site at ${hhmm(j.fetched)}`;
    } else weather.source = `Typical local climate (live weather ${weather.why})`;
    if (++tries <= 4) setTimeout(fetchLive, 30000 * tries); // try again after 30 s, 1, 1.5 and 2 min
  }
  return weather;
}

const KIND = (code) => code >= 95 ? 'Thunderstorm' : code >= 80 ? 'Rain showers' : code >= 71 ? 'Snow' : code >= 61 ? 'Rain' : code >= 51 ? 'Drizzle'
  : code >= 45 ? 'Fog' : code >= 3 ? 'Overcast' : code >= 1 ? 'Partly cloudy' : 'Clear';

// Weather state used by the renderer: { kind, temp, cloud 0..1, rain 0..1, fog 0..1, dust 0..1, wind m/s, windDir deg, thunder }
export function currentWeather(local, override) {
  const { month, hour, year, doy } = local;
  let w;
  if (override === 'live' && weather.live) {
    const L = weather.live;
    // rain only where rain is measured: a rain or drizzle code with 0 mm shows as cloud. Light
    // drizzle (a few tenths of a mm an hour) looks light; 4 mm an hour or more is full rain. When
    // the airport's own observation is fresh and reports no rain, none is shown.
    const mm = Math.max(0, L.rain || 0), rainCode = (L.code >= 51 && L.code < 70) || (L.code >= 80 && L.code < 100);
    const obs = weather.saved?.obs, obsFresh = obs && obs.time && ageH(obs.time) < 2;
    const obsDry = obsFresh && obs.precip === false;
    let rain = mm >= 0.1 && !obsDry ? Math.min(1, 0.12 + mm / 4) : 0;
    if (rain && L.code >= 51 && L.code < 60) rain = Math.min(rain, 0.3); // drizzle stays light
    const kindCode = rain ? L.code : (rainCode ? 3 : L.code);
    const fogVis = L.vis != null ? Math.max(0, Math.min(1, (3000 - L.vis) / 2800)) : 0;
    const dust = (L.hum < 30 && L.wind > 25 && L.vis != null && L.vis < 6000) ? 0.6 : 0;
    w = { kind: KIND(kindCode), temp: L.temp, cloud: L.cloud / 100, rain, fog: Math.max(fogVis, L.code === 45 || L.code === 48 ? 0.8 : 0), dust,
      wind: L.wind / 3.6, windDir: L.windDir, thunder: L.code >= 95, hum: L.hum };
  } else if (override === 'live') {
    // typical climate: rain on about rainDays/30 of days, winter morning haze, summer dust on some days
    const h = hash2(year, doy, 7);
    const rainy = false; // the typical climate never invents rain; only a measured reading brings it
    const winter = month === 11 || month <= 1;
    const summer = month >= 4 && month <= 6;
    const morningHaze = winter ? Math.max(0, 1 - Math.abs(hour - 7.5) / 4) * 0.7 : 0;
    const dusty = summer && hash2(year, doy, 11) < 0.15;
    w = { kind: rainy ? 'Rain' : dusty ? 'Dust haze' : morningHaze > 0.3 ? 'Haze' : 'Clear', temp: climateTemp(month, hour) - (rainy ? 4 : 0),
      cloud: rainy ? 0.85 : 0.15 + 0.2 * hash2(year, doy, 3), rain: rainy ? 0.6 : 0, fog: morningHaze, dust: dusty ? 0.6 : 0,
      wind: 2 + 4 * hash2(year, doy, 5) + (dusty ? 8 : 0), windDir: 300, thunder: rainy && month >= 6 && month <= 7, hum: rainy ? 85 : 50 };
  } else {
    const t = climateTemp(month, hour);
    const P = {
      clear: { kind: 'Clear', cloud: 0.05, rain: 0, fog: 0, dust: 0, wind: 3 },
      cloudy: { kind: 'Overcast', cloud: 0.9, rain: 0, fog: 0.1, dust: 0, wind: 5 },
      rain: { kind: 'Rain', cloud: 0.95, rain: 0.8, fog: 0.25, dust: 0, wind: 7 },
      storm: { kind: 'Thunderstorm', cloud: 1, rain: 1, fog: 0.3, dust: 0, wind: 14, thunder: true },
      fog: { kind: 'Fog', cloud: 0.5, rain: 0, fog: 1, dust: 0, wind: 1 },
      dust: { kind: 'Dust storm', cloud: 0.3, rain: 0, fog: 0.4, dust: 1, wind: 16 },
    }[override] || {};
    w = Object.assign({ temp: t - (override === 'rain' || override === 'storm' ? 5 : 0), windDir: 290, thunder: false, hum: 50 }, P);
  }
  return w;
}
