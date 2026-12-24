// What both human files use: where a person's home is, the pavements they walk, whether other
// people are near, where they go for each state, and the sleep check. The daily routine itself
// (what to do next) is in human_male.js and human_female.js, so each can be changed on its own.
// These functions run as methods of the Creatures class (js/creatures.js), so `this` is the creature system.
import { CITY } from '../world.js';
import { pick } from './shared/util.js';

// asleep between sleepAt and wakeAt (hours, 0 to 24); works when bedtime is after midnight too
export function isAsleep(a, h) {
  const s = ((a.sleepAt % 24) + 24) % 24, w = ((a.wakeAt % 24) + 24) % 24;
  return s > w ? (h >= s || h < w) : (h >= s && h < w);
}
// where a person goes for a state
export function humanTarget(S, a, st) {
  const r = this.r;
  if (st === 'home') return a.home;
  if (st === 'pray') { const m = r() < 0.5 ? this.ctx.village.mosque : [CITY.x0 + CITY.cell * 2.5, CITY.z0 + CITY.cell * 1.5 + 12]; return [m[0] + (r() - 0.5) * 10, m[1] + 9 + r() * 4]; }
  if (a.role === 'farmer') return this.sample('farm', [a.home[0], a.home[1] + 30, 40]);
  if (a.role === 'villager') return this.sample('village');
  if (a.role === 'beachgoer') {
    if (st === 'sit') return a.home;
    const sand = this.ctx.beach.sand; const sp = sand.length ? pick(r, sand) : a.home;
    if (st === 'wade') { // walk down to the edge of the water
      let x = sp[0], z = sp[1]; for (let k = 0; k < 40 && this.W.h(x, z) > 0.05; k++) z += 1; return [x, z - 0.5];
    }
    return [sp[0], sp[1]];
  }
  if (a.role === 'shopper' && st === 'shop') return [a.home[0] + (r() - 0.5) * 22, a.home[1] + (r() - 0.5) * 22];
  if (a.role === 'portworker' || a.role === 'student' || a.role === 'driver') return [a.home[0] + (r() - 0.5) * 16, a.home[1] + (r() - 0.5) * 10];
  return this.sidewalk();
}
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
