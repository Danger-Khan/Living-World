import * as THREE from 'three';
// Seasons of the Peshawar valley through the year, interpolated by day of year.
// Climate normals: Wikipedia "Climate of Peshawar" (mean max/min °C, rain mm, rain days).
export const CLIMATE = {
  maxC: [18.1, 20.1, 24.7, 30.6, 36.5, 39.6, 37.4, 35.9, 34.8, 31.0, 25.2, 20.6],
  minC: [4.6, 7.6, 12.2, 17.2, 22.3, 25.8, 26.8, 26.0, 23.2, 17.1, 10.4, 5.6],
  rainMm: [39.8, 69.9, 78.2, 68.1, 26.7, 25.4, 69.0, 68.5, 34.8, 26.7, 16.9, 17.3],
  rainDays: [3.9, 5.7, 7.6, 5.8, 4.6, 2.1, 4.4, 5.0, 3.0, 2.5, 2.1, 2.1],
  sunHours: [195.5, 189.5, 194.5, 231.3, 297.1, 299.5, 273.8, 263.2, 257.3, 266.1, 234.8, 184.4],
  source: 'https://en.wikipedia.org/wiki/Climate_of_Peshawar',
};
// Keyframes by day of year. Crop calendar of the Peshawar valley: wheat sown Nov, green in winter,
// golden in April, harvested May; mustard flowers Jan-Feb; rice and maize in the monsoon.
const K = [
  { d: 1,   name: 'Winter', grass: [0.30, 0.36, 0.16], fol: [0.20, 0.30, 0.12], autumn: 0.35, bare: 0.45, blossom: 0, crop: [0.0, 0.5, 0.0, 0.0], snow: 62, flow: 0.45 },
  { d: 40,  name: 'Late winter', grass: [0.30, 0.40, 0.15], fol: [0.20, 0.32, 0.12], autumn: 0.2, bare: 0.35, blossom: 0.1, crop: [0.0, 1.0, 0.0, 0.0], snow: 66, flow: 0.5 },
  { d: 75,  name: 'Spring', grass: [0.24, 0.46, 0.12], fol: [0.20, 0.42, 0.10], autumn: 0, bare: 0.0, blossom: 1.0, crop: [0.1, 0.3, 0.0, 0.0], snow: 80, flow: 0.7 },
  { d: 110, name: 'Spring', grass: [0.26, 0.45, 0.12], fol: [0.16, 0.38, 0.09], autumn: 0, bare: 0, blossom: 0.2, crop: [0.85, 0.0, 0.0, 0.0], snow: 100, flow: 0.9 },
  { d: 140, name: 'Summer', grass: [0.42, 0.44, 0.20], fol: [0.15, 0.32, 0.08], autumn: 0, bare: 0, blossom: 0, crop: [1.0, 0.0, 0.0, 0.9], snow: 130, flow: 1.2 },
  { d: 180, name: 'Summer', grass: [0.46, 0.42, 0.22], fol: [0.15, 0.30, 0.08], autumn: 0, bare: 0, blossom: 0, crop: [1.0, 0.0, 0.3, 1.0], snow: 150, flow: 1.4 },
  { d: 215, name: 'Monsoon', grass: [0.20, 0.44, 0.10], fol: [0.12, 0.36, 0.07], autumn: 0, bare: 0, blossom: 0, crop: [0.0, 0.0, 1.0, 0.0], snow: 150, flow: 1.3 },
  { d: 255, name: 'Late monsoon', grass: [0.24, 0.44, 0.12], fol: [0.15, 0.36, 0.08], autumn: 0.05, bare: 0, blossom: 0, crop: [0.0, 0.0, 0.6, 0.0], snow: 140, flow: 1.0 },
  { d: 295, name: 'Autumn', grass: [0.36, 0.40, 0.16], fol: [0.20, 0.32, 0.10], autumn: 0.75, bare: 0.05, blossom: 0, crop: [0.0, 0.0, 0.0, 0.6], snow: 105, flow: 0.65 },
  { d: 330, name: 'Late autumn', grass: [0.34, 0.37, 0.16], fol: [0.22, 0.30, 0.12], autumn: 1.0, bare: 0.25, blossom: 0, crop: [0.0, 0.0, 0.0, 0.2], snow: 75, flow: 0.5 },
  { d: 366, name: 'Winter', grass: [0.30, 0.36, 0.16], fol: [0.20, 0.30, 0.12], autumn: 0.35, bare: 0.45, blossom: 0, crop: [0.0, 0.5, 0.0, 0.0], snow: 62, flow: 0.45 },
];
const mix = (a, b, t) => a + (b - a) * t;
export function seasonAt(doy) {
  let i = 0; while (i < K.length - 2 && doy > K[i + 1].d) i++;
  const a = K[i], b = K[i + 1], t = Math.min(1, Math.max(0, (doy - a.d) / (b.d - a.d)));
  const v = (k) => (Array.isArray(a[k]) ? a[k].map((x, j) => mix(x, b[k][j], t)) : mix(a[k], b[k], t));
  const month = Math.min(11, Math.floor((doy - 1) / 30.44));
  let name = t < 0.5 ? a.name : b.name;
  if (month === 11 || month <= 1) name = 'Winter'; else if (month <= 3) name = 'Spring'; else if (month <= 5) name = 'Summer';
  else if (month <= 8) name = month >= 6 ? 'Monsoon summer' : 'Summer'; else name = 'Autumn';
  return { name, month, grass: new THREE.Color(...v('grass')), fol: new THREE.Color(...v('fol')), autumn: v('autumn'), bare: v('bare'),
    blossom: v('blossom'), crop: v('crop'), snow: v('snow'), flow: v('flow') };
}
// typical temperature at an hour of a given month (coolest near dawn, warmest mid-afternoon)
export function climateTemp(month, hour) {
  const mx = CLIMATE.maxC[month], mn = CLIMATE.minC[month];
  const ph = Math.cos(((hour - 15) / 24) * Math.PI * 2);
  return mn + (mx - mn) * (0.5 + 0.5 * ph);
}
