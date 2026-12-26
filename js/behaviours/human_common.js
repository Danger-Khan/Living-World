// What both human files use: where a person's home is, the pavements they walk, whether other
// people are near, where they go for each state, and the sleep check. The daily routine itself
// (what to do next) is in human_male.js and human_female.js, so each can be changed on its own.
// These functions run as methods of the Creatures class (js/creatures.js), so `this` is the creature system.
import { CITY, NEWSITES } from '../world.js';
import { pick } from './shared/util.js';
import { jobTarget } from './jobs/common.js';

function jitter(r, spread) {
  return (r() - 0.5) * spread;
}

function clampCoord(val, min, max) {
  if (typeof min === 'number' && val < min) return min;
  if (typeof max === 'number' && val > max) return max;
  return val;
}

// the weather and time the creature system is using this frame (this.E), else the older places
function readEnv(sys, agents) {
  const ctx = sys?.ctx;
  const env = sys?.E || ctx?.env || ctx?.weather || agents?.[0]?.env || null;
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
export function humanTarget(S, a, st) { return onLand(this, a, st, humanTargetRaw.call(this, S, a, st)); }
function humanTargetRaw(S, a, st) {
  const r = this.r;
  const home = Array.isArray(a.home) ? a.home : [0, 0];
  const agents = this.species?.human?.agents;
  const env = readEnv(this, agents);
  const crowd = countNearbyHumans(agents, a, 14);
  const irritable = a.mood === 'irritable';
  const tired = a.mood === 'tired' || (a.energy !== undefined && a.energy < 0.3);
  const rainy = env.rain > 0.55;

  if (st === 'home') return doorFor.call(this, a); // in at a door, not out in the open
  if (a.onDuty && a.job) return jobTarget(this, a, st); // at work: his workplace (jobs/)

  if (st === 'pray') { // the nearest mosque: the village's, the city's, or the university's
    const m = mosqueFor.call(this, a), spread = irritable ? 14 : 10;
    if (m.uni) return [m[0] + jitter(r, irritable ? 8 : 5), m[1] + jitter(r, 3)];
    return [m[0] + jitter(r, spread), m[1] + 9 + r() * 4];
  }

  // children (child.js): the nearest school, a play spot shared by the children of the same few streets
  if (a.child) {
    if (st === 'school') { const s = nearestSchool.call(this, home); return [s[0] + jitter(r, 14), s[1] + jitter(r, 8)]; }
    if (st === 'play' || st === 'sit') { const c = a.playSpot || (a.playSpot = [Math.round(home[0] / 40) * 40 + 7, Math.round(home[1] / 40) * 40 + 7]); return [c[0] + jitter(r, 14), c[1] + jitter(r, 14)]; }
    return [home[0] + jitter(r, 20), home[1] + jitter(r, 20)];
  }
  // old men (elder_male.js) sit in a circle near the mosque or the market, facing in to talk;
  // old women (elder_female.js) sit at their own door or walk to a neighbour's
  if (a.elder) {
    if (st === 'sit' && a.seat) return [a.seat[0], a.seat[1]]; // his stool in the circle, or her stool by her door (js/creatures.js, placeSeats)
    if (st === 'sit') return [home[0] + jitter(r, 3), home[1] + jitter(r, 3)];
    if (st === 'visit' && agents) { const near = agents.filter((o) => o !== a && o.home && Math.hypot(o.home[0] - home[0], o.home[1] - home[1]) < 90); if (near.length) { const o = pick(r, near); return [o.home[0] + jitter(r, 2), o.home[1] + jitter(r, 2)]; } }
    return [home[0] + jitter(r, 16), home[1] + jitter(r, 16)];
  }
  // a cart seller stands behind his cart; on a break he sits close by
  if (a.role === 'vendor' && a.cart) {
    if (st === 'vend') return a.cart.stand.slice();
    return [a.cart.stand[0] + jitter(r, 4), a.cart.stand[1] + jitter(r, 4)];
  }
  // while the carts are out, some people out shopping or walking stop at a food cart near them to buy
  if (((a.role === 'shopper' && st === 'shop') || (a.role === 'commuter' && st === 'walk')) && env.hour > 9 && env.hour < 23 && r() < 0.25) {
    const cs = this.ctx?.city?.places?.carts || []; let best = null, bd = 120 * 120;
    for (const c of cs) { const d = (c.x - a.x) ** 2 + (c.z - a.z) ** 2; if (d < bd) { bd = d; best = c; } }
    if (best) { const s = (r() - 0.5) * 1.2; return [best.buy[0] + Math.cos(best.ry) * s, best.buy[1] - Math.sin(best.ry) * s]; }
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
    // while the shops are open, many go to the village bazaar: on the pavement or out in the road
    const bz = this.ctx?.village?.bazaar;
    if (bz && bz.open && bz.spots?.length && !rainy && r() < 0.6) { const p = pick(r, bz.spots); return [p[0] + jitter(r, 1.2), p[1] + jitter(r, 1.2)]; }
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

  // on the new land they keep to the front of their site by day, and some stroll the roads between sites
  if (a.role === 'newlander') {
    if (st === 'commute' && r() < 0.35) { const o = NEWSITES[pick(r, ['campus', 'factory', 'estate', 'hospital', 'truckYard'])]; return [o.x + jitter(r, o.hw * 0.6), o.z + o.hd + 3 + r() * 4]; }
    return [home[0] + jitter(r, tired ? 6 : 12), home[1] + jitter(r, 3)];
  }

  if (a.role === 'portworker' || a.role === 'student') {
    const xSpread = st === 'commute' ? 24 : (tired ? 10 : 16);
    const zSpread = st === 'commute' ? 16 : (tired ? 6 : 10);
    return [home[0] + jitter(r, xSpread), home[1] + jitter(r, zSpread)];
  }

  return this.sidewalk();
}

// can someone walk straight from p to q without wading through the sea or a river? (sampled every 4 m)
// the mosque nearest to where he is now (each man walks to the closest one, so he is there in time)
export function mosqueFor(a) {
  const v = this.ctx?.village?.mosque, c = [CITY.x0 + CITY.cell * 2.5, CITY.z0 + CITY.cell * 1.5 + 12];
  const u = (this.ctx?.newland ?? this.app?.newland)?.uniMosque;
  const d = (m) => (m ? Math.hypot(a.x - m[0], a.z - m[1]) : 1e9);
  if (u && d(u) < Math.min(d(c), d(v))) return Object.assign(u.slice(), { uni: true });
  return (v && d(v) < d(c) ? v : c).slice();
}
// how long before the prayer he must set off (hours): the walk to his mosque at his own pace, and a few minutes to spare
export function prayerLead(a) {
  const m = mosqueFor.call(this, a), dist = Math.hypot(a.x - m[0], a.z - m[1]) * 1.6; // lanes wind and walls are in the way
  return dist / ((a.walk || 1.3) * (a.pace || 1)) / 3600 + 0.12;
}
export function reachable(p, q) {
  const W = this.W; if (!W) return true;
  const L = Math.hypot(q[0] - p[0], q[1] - p[1]), n = Math.max(1, Math.ceil(L / 4));
  for (let k = 0; k <= n; k++) { const x = p[0] + (q[0] - p[0]) * k / n, z = p[1] + (q[1] - p[1]) * k / n; if (W.h(x, z) < 0.35) return false; const ri = W.riverInfo?.(x, z); if (ri && ri.d < ri.width * 0.5 + 1) return false; }
  return true;
}
// the school nearest a home that a child can walk to; a village child who has none studies at the village mosque
export function nearestSchool(home) {
  const vm = this.ctx?.village?.mosque;
  const list = [...(this.ctx?.city?.places?.schools || []), [NEWSITES.campus.x, NEWSITES.campus.z + NEWSITES.campus.hd + 4]];
  let best = null, bd = Infinity; for (const s of list) { const d = Math.hypot(s[0] - home[0], s[1] - home[1]); if (d < bd && reachable.call(this, home, s)) { bd = d; best = s; } }
  if (best) return best;
  const m = vm ? [vm[0] + 8, vm[1] + 10] : null;
  return m && reachable.call(this, home, m) ? m : [home[0] + 6, home[1] + 6]; // or lessons close to home
}
// where the old men of a neighbourhood sit together: beside the nearest mosque or market
export function eldersCircle(home) {
  const list = [], vm = this.ctx?.village?.mosque; if (vm) list.push([vm[0] - 10, vm[1] + 12]);
  list.push([CITY.x0 + CITY.cell * 2.5 - 10, CITY.z0 + CITY.cell * 1.5 + 22]);
  for (const m of this.ctx?.city?.places?.markets || []) { const x = m.x ?? m[0], z = m.z ?? m[1]; if (Number.isFinite(x) && Number.isFinite(z)) list.push([x + 6, z + 6]); }
  let best = list[0], bd = Infinity; for (const c of list) { const d = Math.hypot(c[0] - home[0], c[1] - home[1]); if (d < bd) { bd = d; best = c; } }
  return best;
}

// is anyone within d metres? stops at the first one found (a yes or no needs no full count)
export function nearHuman(a, d) {
  const agents = this.species?.human?.agents;
  if (!agents) return false;
  const dSq = d * d;
  for (let i = 0; i < agents.length; i++) {
    const h = agents[i];
    if (!h || h.hidden || h === a) continue;
    const dx = h.x - a.x, dz = h.z - a.z;
    if (Math.abs(dx) < d && Math.abs(dz) < d && dx * dx + dz * dz <= dSq) return true;
  }
  return false;
}

// A door to go in at: the nearest building to where the person spends the day (a village house's
// own door, or the wall of a city building nearest to them). Found once and kept. People who go
// 'home' walk there and fade out at it, so nobody vanishes in the open.
export function doorFor(a) {
  if (a.door) return a.door;
  const home = Array.isArray(a.home) ? a.home : [a.x, a.z];
  if (a.role === 'farmer' || a.role === 'villager') return (a.door = home.slice()); // already a house door
  if (a.role === 'newlander' && a.site) return (a.door = [a.site.x + jitter(this.r, 4), a.site.z + a.site.hd + 1.2]); // in at the site's gate
  let best = null, bd = Infinity;
  const consider = (x, z) => { const d = (x - home[0]) ** 2 + (z - home[1]) ** 2; if (d < bd) { bd = d; best = [x, z]; } };
  for (const h of this.ctx?.village?.houses || []) if (h.door) consider(h.door[0], h.door[1]);
  // city lots: the point on the lot's outline nearest to the person, a step outside it
  for (const L of this.ctx?.city?.lots || []) {
    const c = Math.cos(L.ry || 0), s = Math.sin(L.ry || 0), dx = home[0] - L.x, dz = home[1] - L.z;
    const lx = dx * c - dz * s, lz = dx * s + dz * c, hw = L.w / 2 + 0.6, hd = L.d / 2 + 0.6;
    let px = Math.max(-hw, Math.min(hw, lx)), pz = Math.max(-hd, Math.min(hd, lz));
    if (Math.abs(px) < hw && Math.abs(pz) < hd) { if (hw - Math.abs(px) < hd - Math.abs(pz)) px = Math.sign(px || 1) * hw; else pz = Math.sign(pz || 1) * hd; }
    consider(L.x + px * c + pz * s, L.z - px * s + pz * c);
  }
  // mapped buildings (polygons): the nearest corner, a step out from the middle
  for (const b of this.ctx?.city?.osm?.polys || []) {
    const P = b.p; if (!P || !P.length) continue;
    let mx = 0, mz = 0; for (const q of P) { mx += q[0]; mz += q[1]; } mx /= P.length; mz /= P.length;
    for (const q of P) { const ox = q[0] - mx, oz = q[1] - mz, l = Math.hypot(ox, oz) || 1; consider(q[0] + ox / l * 0.8, q[1] + oz / l * 0.8); }
  }
  return (a.door = best || home.slice());
}

// keep a target on dry land: a point in the sea or below the beach line is moved to the door
function onLand(sys, a, st, t) {
  if (!t || st === 'wade' || !sys.W) return t;
  return sys.W.h(t[0], t[1]) < 0.3 ? doorFor.call(sys, a) : t;
}

export function homeFor(a) {
  const C = this.ctx?.city, V = this.ctx?.village, r = this.r;
  const places = C?.places;
  const homebody = a.homebody ?? 0.5;

  if ((a.role === 'farmer' || a.role === 'villager') && V?.houses?.length) {
    const h = pick(r, V.houses);
    if (h?.door) return [h.door[0], h.door[1]];
  }
  if (a.role === 'vendor' && a.cart) return a.cart.stand.slice(); // behind his cart
  if (a.role === 'newlander') {
    // a place of work or study on the new land: the forecourt in front of its gate (the south side)
    const keys = ['campus', 'factory', 'estate', 'hospital', 'university', 'truckYard', 'university', 'campus'], s = NEWSITES[pick(r, keys)];
    a.site = s;
    return [s.x + jitter(r, s.hw * 0.7), s.z + s.hd + 2 + r() * 5];
  }
  if (a.role === 'shopper' && places?.markets?.length) {
    const m = pick(r, places.markets), mx = m.x ?? m[0], mz = m.z ?? m[1]; // a market is {x, z} or [x, z]
    const spread = homebody > 0.65 ? 12 : 22;
    if (Number.isFinite(mx) && Number.isFinite(mz)) return [mx + jitter(r, spread), mz + jitter(r, spread)];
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
