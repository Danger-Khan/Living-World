// People: daily routine (sleep, prayer, work, school, market, beach), homes and sidewalks.
// These functions run as methods of the Creatures class (js/creatures.js), so `this` is the creature system.
import * as THREE from 'three';
import { clamp, smoothstep } from '../noise.js';
import { CITY, VILLAGE } from '../world.js';
import { sunTimes } from '../astro.js';
import { TAU, rnd, pick } from './util.js';

export function decideHuman(a, E) {
  const r = this.r, h = E.h;
  const asleep = h > a.sleepAt - 24 * (a.sleepAt > 24) || (h < a.wakeAt);
  if (asleep && !(a.role === 'driver' && r() < 0.3)) return ['home', rnd(r, 600, 1800)];
  // Friday midday and sunset prayers bring people to the mosques
  if ((E.friday && h > 13 && h < 14) || Math.abs(E.sinceSet - 0.1) < 0.15) if (r() < 0.5) return ['pray', rnd(r, 300, 900)];
  if (E.rain > 0.6 && r() < 0.5) return ['home', rnd(r, 300, 900)];
  switch (a.role) {
    case 'farmer': return E.day && h > 6 && h < 17.5 ? (r() < 0.7 ? ['work', rnd(r, 120, 600)] : ['walk', rnd(r, 30, 120)]) : ['sit', rnd(r, 300, 900)];
    case 'villager': return h > 17 && h < 22 && r() < 0.5 ? ['sit', rnd(r, 300, 1200)] : ['walk', rnd(r, 30, 200)];
    case 'student': return h > 8 && h < 14 && !E.friday ? ['school', rnd(r, 600, 1800)] : ['commute', rnd(r, 60, 300)];
    case 'shopper': return h > 9 && h < 23 ? (r() < 0.6 ? ['shop', rnd(r, 30, 180)] : ['walk', rnd(r, 20, 90)]) : ['commute', rnd(r, 60, 300)];
    case 'portworker': return h > 7 && h < 19 ? (r() < 0.6 ? ['work', rnd(r, 60, 400)] : ['walk', rnd(r, 20, 90)]) : ['commute', rnd(r, 60, 200)];
    case 'driver': return r() < 0.6 ? ['sit', rnd(r, 120, 600)] : ['stand', rnd(r, 60, 200)];
    case 'beachgoer': {
      // a day at the beach: sit under an umbrella, stroll along the waterline, wade in; fewer people on cold days
      if (!E.day || (E.temp < 14 && r() < 0.6)) return ['home', rnd(r, 900, 2400)];
      const q = r(); return q < 0.45 ? ['sit', rnd(r, 300, 1500)] : q < 0.8 ? ['walk', rnd(r, 60, 300)] : ['wade', rnd(r, 60, 240)];
    }
    default: return ['commute', rnd(r, 60, 400)];
  }
}
// choose where to go for a state
export function nearHuman(a, d) {
  for (const h of this.species.human.agents) if (!h.hidden && Math.abs(h.x - a.x) < d && Math.abs(h.z - a.z) < d) return true;
  return false;
}
export function homeFor(a) {
  const C = this.ctx.city, V = this.ctx.village, r = this.r;
  if (a.role === 'farmer' || a.role === 'villager') { const h = pick(r, V.houses); return [h.door[0], h.door[1]]; }
  if (a.role === 'shopper' && C.places.markets.length) { const m = pick(r, C.places.markets); return [m.x + (r() - 0.5) * 20, m.z + (r() - 0.5) * 20]; }
  if (a.role === 'student' && C.places.schools.length) { const s = pick(r, C.places.schools); return [s[0] + (r() - 0.5) * 18, s[1] + 4 + r() * 6]; }
  if (a.role === 'portworker' && C.places.port) return [C.places.port.cx + (r() - 0.5) * 30, C.places.port.cz + r() * 12];
  if (a.role === 'beachgoer' && this.ctx.beach.spots.length) { const s = pick(r, this.ctx.beach.spots); return [s[0] + (r() - 0.5) * 2, s[1] + (r() - 0.5) * 2]; }
  if (a.role === 'driver' && C.places.taxi.length) { const t = C.places.taxi[0]; return [t.x + (r() - 0.5) * 10, t.z + 2 + r() * 2]; }
  return this.sidewalk();
}
export function sidewalk() {
  const r = this.r, walk = this.ctx.city.osm?.walk;
  if (walk && walk.length && r() < 0.8) { const p = pick(r, walk); return [p[0], p[1]]; }
  const nodes = [...this.ctx.traffic.nodes.values()];
  const a = pick(r, nodes); const off = CITY.road / 2 + 1.3;
  return [a.x + (r() < 0.5 ? -off : off), a.z + (r() < 0.5 ? -off : off)];
}
// ---------- spawn ----------
