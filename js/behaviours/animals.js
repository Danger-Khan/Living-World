// Herd animals: what each species decides to do next (graze, rest, drink, wallow, flee...) and where it goes.
// These functions run as methods of the Creatures class (js/creatures.js), so `this` is the creature system.
import * as THREE from 'three';
import { clamp, smoothstep } from '../noise.js';
import { CITY, VILLAGE } from '../world.js';
import { sunTimes } from '../astro.js';
import { TAU, rnd, pick } from './util.js';

export function decide(S, a, E) {
  const r = this.r, id = S.id, b = a.bout;
  const minutes = (lo, hi) => rnd(r, lo, hi) * 60 * b;
  const hourShift = E.h + a.offset; // each animal keeps its own timing
  switch (id) {
    case 'cattle': {
      // graze 6-10 h a day in daylight, lie 8-12 h mostly at night; calves suckle near 06:00, 11:30, 19:00
      if (a.calf && [6, 11.5, 19].some((t) => Math.abs(hourShift - t) < 0.4)) return ['suckle', minutes(5, 12)];
      if (!E.day) return [r() < 0.85 ? 'lie' : 'stand', minutes(30, 90)];
      if (E.rain > 0.5) return ['stand', minutes(10, 30)];
      const q = r(); const midday = Math.abs(hourShift - 13) < 2;
      return q < (midday ? 0.4 : 0.62) ? ['graze', minutes(20, 70)] : q < 0.76 ? ['walk', minutes(1, 4)] : q < 0.95 ? ['lie', minutes(20, 60)] : ['stand', minutes(5, 15)];
    }
    case 'sheep': {
      // forage 8-12 h dawn to dusk in bouts of 20-90 min, rest bouts of 45-90 min, rest at night
      if (!E.day) return ['lie', minutes(45, 90)];
      if (this.nearHuman(a, 7)) return ['flee', rnd(r, 6, 12)];
      return r() < 0.6 ? ['graze', minutes(20, 90)] : r() < 0.15 ? ['walk', minutes(1, 3)] : ['lie', minutes(45, 90)];
    }
    case 'goat': {
      // browse by day, stand on hind legs for high leaves, climb rocks; shelter at night, in rain and heat
      if (!E.day || E.rain > 0.4 || (E.temp > 34 && Math.abs(hourShift - 14) < 2.5)) return ['rest', minutes(20, 60)];
      const q = r(); return q < 0.45 ? ['browse', minutes(5, 25)] : q < 0.6 ? ['rear', rnd(r, 20, 60)] : q < 0.8 ? ['climb', minutes(2, 6)] : ['walk', minutes(1, 4)];
    }
    case 'water_buffalo': {
      // graze morning and evening, wallow in the heat of the day, rest together at night
      if (!E.day) return ['lie', minutes(40, 90)];
      if (hourShift > 10.5 && hourShift < 16.5 && E.temp > 22) return ['wallow', minutes(30, 90)];
      return r() < 0.75 ? ['graze', minutes(20, 60)] : ['walk', minutes(2, 5)];
    }
    case 'markhor': {
      // forage most in early morning and late afternoon, rest at midday; winter rut: males lock horns
      if (!E.day) return ['rest', minutes(40, 90)];
      if (a.male && E.winter && r() < 0.25) return ['rut', rnd(r, 20, 60)];
      const peak = (hourShift > E.rise && hourShift < E.rise + 3.5) || (hourShift > E.set - 4 && hourShift < E.set);
      return peak ? (r() < 0.7 ? ['graze', minutes(15, 40)] : ['climb', minutes(1, 4)]) : (r() < 0.65 ? ['rest', minutes(30, 80)] : ['graze', minutes(10, 25)]);
    }
    case 'chital': {
      // cool months: feed before sunrise and late afternoon until midnight, rest at midday, sleep before sunrise,
      // drink about twice a day; hot months: rest in shade, most active near dusk
      const hot = E.month >= 4 && E.month <= 8;
      if (hourShift > 1 && hourShift < E.rise - 0.5) return ['sleep', minutes(30, 90)];
      if ((Math.abs(hourShift - 8) < 0.4 || Math.abs(hourShift - 17.5) < 0.4) && !a.drank) { a.drank = true; return ['drink', minutes(6, 12)]; }
      if (Math.abs(hourShift - 12) > 1) a.drank = false;
      if (hourShift > 11 && hourShift < 15.5) return [r() < 0.8 ? 'rest' : 'alert', minutes(20, 60)];
      if (hot && E.day && E.toSet > 2) return ['rest', minutes(20, 50)];
      return r() < 0.75 ? ['graze', minutes(10, 40)] : r() < 0.5 ? ['walk', minutes(1, 3)] : ['alert', rnd(r, 20, 90)];
    }
    case 'human': return this.decideHuman(a, E);
  }
  return ['stand', 30];
}
export function targetFor(S, a, st) {
  const r = this.r, id = S.id;
  if (id === 'human') {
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
  if (st === 'drink') return this.riverPoint(0.15, 0.45, false).slice(0, 2);
  if (st === 'wallow') { const p = this.riverPoint(0.5, 0.75, true); a.waterY = p[2]; return [p[0], p[1]]; }
  if (st === 'suckle' && a.mother) return [a.mother.x + Math.cos(a.mother.yaw) * 0.6, a.mother.z - Math.sin(a.mother.yaw) * 0.6];
  if (st === 'flee') { const ang = r() * TAU; return [a.x + Math.cos(ang) * 25, a.z + Math.sin(ang) * 25]; }
  if (a.leader && st !== 'rut') { const L = a.leader; const sp = id === 'sheep' ? 4 : 9; return [L.x + (r() - 0.5) * sp * 2, L.z + (r() - 0.5) * sp * 2]; }
  const range = { cattle: 25, sheep: 20, goat: 30, water_buffalo: 20, markhor: 25, chital: 35 }[id] || 20;
  const zone = { cattle: 'farm', sheep: 'farm', goat: 'barren', water_buffalo: null, markhor: 'cliff', chital: 'forest' }[id];
  return this.sample(zone, [a.x, a.z, range]);
}
// ---------- collisions: called once the world is built ----------
