// What both human files use: where a person's home is, the pavements they walk, whether other
// people are near, where they go for each state, and the sleep check. The daily routine itself
// (what to do next) is in human_male.js and human_female.js, so each can be changed on its own.
// These functions run as methods of the Creatures class (js/creatures.js), so `this` is the creature system.
import { CITY } from '../world.js';
import { pick } from './shared/util.js';

function jitter(r, spread) {
  return (r() - 0.5) * spread;
}

function clampCoord(val, min, max) {
  if (typeof min === 'number' && val < min) return min;
  if (typeof max === 'number' && val > max) return max;
  return val;
}

function readEnv(ctx, agents) {
  const env = ctx?.env || ctx?.weather || agents?.[0]?.env || null;
  return {
    rain: env?.rain ?? 0,
    temp: env?.temp ?? 22,
    hour: env?.h ?? 12,
    day: env?.day ?? true,
  };
}

function countNearbyHumans(agents, a, d) {
  if (!agents || !agents.length) return 0;
  const dSq = d * d;
  let count = 0;
  for (let i = 0; i < agents.length; i++) {
    const h = agents[i];
    if (!h || h.hidden || h === a) continue;
    const dx = h.x - a.x;
    const dz = h.z - a.z;
    if (Math.abs(dx) < d && Math.abs(dz) < d && (dx * dx + dz * dz) <= dSq) {
      count++;
    }
  }
  return count;
}

// asleep between sleepAt and wakeAt (hours, 0 to 24); works when bedtime is after midnight too
export function isAsleep(a, h) {
  const sleepAt = a?.sleepAt ?? 22;
  const wakeAt = a?.wakeAt ?? 7;
  const hour = ((h % 24) + 24) % 24;
  const s = ((sleepAt % 24) + 24) % 24;
  const w = ((wakeAt % 24) + 24) % 24;
  if (s === w) return false;
  return s > w ? (hour >= s || hour < w) : (hour >= s && hour < w);
}

// where a person goes for a state, enriched with weather, crowd, and mood context
export function humanTarget(S, a, st) {
  const r = this.r;
  const home = Array.isArray(a.home) ? a.home : [0, 0];
  const agents = this.species?.human?.agents;
  const env = readEnv(this.ctx, agents);
  const crowd = countNearbyHumans(agents, a, 14);
  const irritable = a.mood === 'irritable';
  const tired = a.mood === 'tired' || (a.energy !== undefined && a.energy < 0.3);
  const rainy = env.rain > 0.55;

  if (st === 'home') return home;

  if (st === 'pray') {
    const villageMosque = this.ctx?.village?.mosque;
    const fallbackMosque = [CITY.x0 + CITY.cell * 2.5, CITY.z0 + CITY.cell * 1.5 + 12];
    const m = (r() < 0.5 && villageMosque) ? villageMosque : fallbackMosque;
    const spread = irritable ? 14 : 10;
    return [m[0] + jitter(r, spread), m[1] + 9 + r() * 4];
  }

  // Drivers stay near their stand or home depending on fatigue/weather
  if (a.role === 'driver') {
    if (rainy && tired) return [home[0] + jitter(r, 4), home[1] + jitter(r, 4)];
    const spread = st === 'stand' ? 8 : 16;
    return [home[0] + jitter(r, spread), home[1] + jitter(r, spread * 0.65)];
  }

  // Farmers work fields in dry/cool-ish conditions; pull closer to home/shade in heat or rain
  if (a.role === 'farmer') {
    if (st === 'sit' || rainy || env.temp > 35) {
      return [home[0] + jitter(r, 6), home[1] + jitter(r, 6)];
    }
    const radius = tired ? 25 : 40;
    return this.sample('farm', [home[0], home[1] + 30, radius]);
  }

  // Villagers seek company when sociable & calm, or stay near home when irritable/tired
  if (a.role === 'villager') {
    if ((irritable || tired || rainy) && st === 'sit') {
      return [home[0] + jitter(r, 5), home[1] + jitter(r, 5)];
    }
    if (crowd > 4 && irritable) {
      return this.sidewalk();
    }
    return this.sample('village');
  }

  // Beachgoers adapt to heat, rain, and crowds
  if (a.role === 'beachgoer') {
    if (st === 'sit' || rainy || !env.day) return home;
    const sand = this.ctx?.beach?.sand;
    const sp = (sand && sand.length) ? pick(r, sand) : home;
    if (st === 'wade') {
      let x = sp[0], z = sp[1];
      const water = this.W;
      if (water && typeof water.h === 'function') {
        for (let k = 0; k < 40 && water.h(x, z) > 0.05; k++) z += 1;
      }
      return [x + jitter(r, 3), z - 0.5];
    }
    const drift = crowd > 5 && irritable ? 8 : 2;
    return [sp[0] + jitter(r, drift), sp[1] + jitter(r, drift)];
  }

  // Shoppers widen orbit when avoiding crowds or browsing longer
  if (a.role === 'shopper' && st === 'shop') {
    const spread = irritable ? 32 : (crowd > 5 ? 28 : 22);
    return [home[0] + jitter(r, spread), home[1] + jitter(r, spread)];
  }

  if (a.role === 'portworker' || a.role === 'student') {
    const xSpread = st === 'commute' ? 24 : (tired ? 10 : 16);
    const zSpread = st === 'commute' ? 16 : (tired ? 6 : 10);
    return [home[0] + jitter(r, xSpread), home[1] + jitter(r, zSpread)];
  }

  return this.sidewalk();
}

export function nearHuman(a, d) {
  const agents = this.species?.human?.agents;
  return countNearbyHumans(agents, a, d) > 0;
}

export function homeFor(a) {
  const C = this.ctx?.city, V = this.ctx?.village, r = this.r;
  const places = C?.places;
  const homebody = a.homebody ?? 0.5;

  if ((a.role === 'farmer' || a.role === 'villager') && V?.houses?.length) {
    const h = pick(r, V.houses);
    if (h?.door) return [h.door[0], h.door[1]];
  }
  if (a.role === 'shopper' && places?.markets?.length) {
    const m = pick(r, places.markets);
    const spread = homebody > 0.65 ? 12 : 22;
    return [m.x + jitter(r, spread), m.z + jitter(r, spread)];
  }
  if (a.role === 'student' && places?.schools?.length) {
    const s = pick(r, places.schools);
    return [s[0] + jitter(r, 18), s[1] + 4 + r() * 6];
  }
  if (a.role === 'portworker' && places?.port) {
    return [places.port.cx + jitter(r, 30), places.port.cz + r() * 12];
  }
  if (a.role === 'beachgoer' && this.ctx?.beach?.spots?.length) {
    const s = pick(r, this.ctx.beach.spots);
    return [s[0] + jitter(r, 2), s[1] + jitter(r, 2)];
  }
  if (a.role === 'driver' && places?.taxi?.length) {
    const t = places.taxi[Math.floor(r() * places.taxi.length)];
    return [t.x + jitter(r, 10), t.z + 2 + r() * 2];
  }
  return this.sidewalk();
}

export function sidewalk() {
  const r = this.r;
  const walk = this.ctx?.city?.osm?.walk;
  if (walk && walk.length && r() < 0.8) {
    const p = pick(r, walk);
    return [p[0], p[1]];
  }
  const nodesMap = this.ctx?.traffic?.nodes;
  if (!nodesMap || !nodesMap.size) return [0, 0];
  const targetIdx = Math.floor(r() * nodesMap.size);
  let i = 0, chosen = null;
  for (const node of nodesMap.values()) {
    if (i === targetIdx) { chosen = node; break; }
    i++;
  }
  if (!chosen) return [0, 0];
  const off = CITY.road / 2 + 1.3;
  const sx = r() < 0.5 ? -off : off;
  const sz = r() < 0.5 ? -off : off;
  return [clampCoord(chosen.x + sx), clampCoord(chosen.z + sz)];
}
