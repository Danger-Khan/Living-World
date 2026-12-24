// People: daily routine (sleep, prayer, work, school, market, beach), homes and sidewalks.
// These functions run as methods of the Creatures class (js/creatures.js), so `this` is the creature system.
import * as THREE from 'three';
import { clamp, smoothstep } from '../noise.js';
import { CITY, VILLAGE } from '../world.js';
import { sunTimes } from '../astro.js';
import { TAU, rnd, pick } from './util.js';

export function decideHuman(a, E) {
  const r = this.r, h = E.h;
  const cold = E.temp < 14;
  const hot = E.temp > 34;
  const wet = E.rain > 0.6;
  const prev = a.state;

  const asleep = h > a.sleepAt - 24 * (a.sleepAt > 24) || (h < a.wakeAt);
  if (asleep && !(a.role === 'driver' && r() < 0.3)) {
    return ['home', rnd(r, 600, 1800)];
  }

  // Friday midday and sunset prayers bring people to the mosques
  if ((E.friday && h > 13 && h < 14) || Math.abs(E.sinceSet - 0.1) < 0.15) {
    if (prev !== 'pray' && r() < 0.5) return ['pray', rnd(r, 300, 900)];
  }

  // Shelter from heavy rain (drivers stay slightly more active)
  if (wet && r() < (a.role === 'driver' ? 0.25 : 0.6)) {
    return ['home', rnd(r, 300, 900)];
  }

  switch (a.role) {
    case 'farmer': {
      // Midday heat break instead of working blindly
      if (E.day && h > 12.5 && h < 14.5 && hot && r() < 0.65) {
        return ['sit', rnd(r, 180, 480)];
      }
      if (E.day && h > 6 && h < 17.5) {
        return prev === 'work' && r() < 0.35
          ? ['walk', rnd(r, 30, 120)]
          : ['work', rnd(r, 120, 600)];
      }
      return ['sit', rnd(r, 300, 900)];
    }

    case 'villager': {
      if (h > 17 && h < 22) {
        // Slight preference to sit/socialize if others are nearby
        const social = this.nearHuman(a, 14) ? 0.6 : 0.4;
        return r() < social ? ['sit', rnd(r, 300, 1200)] : ['walk', rnd(r, 30, 200)];
      }
      return prev === 'walk' && r() < 0.3 ? ['sit', rnd(r, 120, 400)] : ['walk', rnd(r, 30, 200)];
    }

    case 'student': {
      if (h > 8 && h < 14 && !E.friday) return ['school', rnd(r, 600, 1800)];
      if (h >= 14 && h < 16) return ['commute', rnd(r, 60, 240)];
      return !cold && r() < 0.5 ? ['walk', rnd(r, 40, 150)] : ['home', rnd(r, 300, 900)];
    }

    case 'shopper': {
      const closing = cold ? 21 : 23;
      if (h > 9 && h < closing) {
        return prev === 'shop' && r() < 0.45
          ? ['walk', rnd(r, 20, 90)]
          : ['shop', rnd(r, 30, 180)];
      }
      return ['commute', rnd(r, 60, 300)];
    }

    case 'portworker': {
      if (h > 7 && h < 19) {
        if (hot && h > 13 && h < 14.5 && r() < 0.5) return ['sit', rnd(r, 120, 300)];
        return r() < 0.65 ? ['work', rnd(r, 60, 400)] : ['walk', rnd(r, 20, 90)];
      }
      return ['commute', rnd(r, 60, 200)];
    }

    case 'driver': {
      if (prev === 'sit' && r() < 0.45) return ['stand', rnd(r, 60, 180)];
      return r() < 0.6 ? ['sit', rnd(r, 120, 600)] : ['stand', rnd(r, 60, 200)];
    }

    case 'beachgoer': {
      if (!E.day || (cold && r() < 0.65) || E.rain > 0.3) {
        return ['home', rnd(r, 900, 2400)];
      }
      const q = r();
      if (q < 0.45) return ['sit', rnd(r, 300, 1500)];
      if (q < 0.8 || E.temp < 19) return ['walk', rnd(r, 60, 300)];
      return ['wade', rnd(r, 60, 240)];
    }

    default:
      return ['commute', rnd(r, 60, 400)];
  }
}

// choose where to go for a state
export function nearHuman(a, d) {
  for (const h of this.species.human.agents) {
    if (!h.hidden && h !== a && Math.abs(h.x - a.x) < d && Math.abs(h.z - a.z) < d) return true;
  }
  return false;
}

export function homeFor(a) {
  const C = this.ctx.city, V = this.ctx.village, r = this.r;
  if ((a.role === 'farmer' || a.role === 'villager') && V.houses.length) {
    const h = pick(r, V.houses);
    return [h.door[0], h.door[1]];
  }
  if (a.role === 'shopper' && C.places.markets.length) {
    const m = pick(r, C.places.markets);
    return [m.x + (r() - 0.5) * 20, m.z + (r() - 0.5) * 20];
  }
  if (a.role === 'student' && C.places.schools.length) {
    const s = pick(r, C.places.schools);
    return [s[0] + (r() - 0.5) * 18, s[1] + 4 + r() * 6];
  }
  if (a.role === 'portworker' && C.places.port) {
    return [C.places.port.cx + (r() - 0.5) * 30, C.places.port.cz + r() * 12];
  }
  if (a.role === 'beachgoer' && this.ctx.beach.spots.length) {
    const s = pick(r, this.ctx.beach.spots);
    return [s[0] + (r() - 0.5) * 2, s[1] + (r() - 0.5) * 2];
  }
  if (a.role === 'driver' && C.places.taxi.length) {
    const t = C.places.taxi[0];
    return [t.x + (r() - 0.5) * 10, t.z + 2 + r() * 2];
  }
  return this.sidewalk();
}

export function sidewalk() {
  const r = this.r, walk = this.ctx.city.osm?.walk;
  if (walk && walk.length && r() < 0.8) {
    const p = pick(r, walk);
    return [p[0], p[1]];
  }
  const nodes = [...this.ctx.traffic.nodes.values()];
  if (!nodes.length) return [0, 0];
  const a = pick(r, nodes);
  const off = CITY.road / 2 + 1.3;
  return [a.x + (r() < 0.5 ? -off : off), a.z + (r() < 0.5 ? -off : off)];
}

// ---------- spawn ----------
