import * as THREE from 'three';
import { mulberry32, clamp, smoothstep } from './noise.js';
import { CITY, VILLAGE } from './world.js';
import { patchStandard } from './globals.js';
import { creatureCounts } from './caps.js';
import { quadParts, humanParts, anatomyMaterial } from './anatomy.js';
import { buildPeople, setBone, hideBone, setColour } from './people.js';
import { sunTimes } from './astro.js';
// each kind of creature's behaviour lives in its own file in js/behaviours/
import { methods as behaviourMethods, sleepTimes, BEHAVIOUR } from './behaviours/index.js';
import { eldersCircle, doorFor } from './behaviours/human_common.js';
import { assignJob, goAt } from './behaviours/jobs/common.js';

// Living creatures. Each species follows the daily pattern, group size, speed and
// actions found in data/behaviour.json (Wikipedia and Animal Diversity Web).
// Every animal has its own size, colour, pace, bout lengths and timing, so no two act alike.

const TAU = Math.PI * 2;
const rnd = (r, a, b) => a + (b - a) * r();
const pick = (r, a) => a[Math.floor(r() * a.length)];

// ---------- geometry for each body part ----------
function ellipsoid(w, h, l, detail = 1) { const g = new THREE.IcosahedronGeometry(0.5, detail); g.scale(w, h, l); return g; }
function legGeo(len, r0 = 0.06) { const g = new THREE.CylinderGeometry(r0 * 0.8, r0, len, 6); g.translate(0, -len / 2, 0); return g; }
function helixHorn(len, turns, rad, thick) {
  const pts = []; for (let i = 0; i <= 24; i++) { const t = i / 24; pts.push(new THREE.Vector3(Math.cos(t * turns * TAU) * rad * (1 - t * 0.4), t * len, Math.sin(t * turns * TAU) * rad * (1 - t * 0.4) - t * len * 0.15)); }
  return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 24, thick, 5, false);
}
function curvedHorn(len, curve, thick) {
  const pts = []; for (let i = 0; i <= 10; i++) { const t = i / 10; pts.push(new THREE.Vector3(t * len * 0.3, Math.sin(t * curve) * len * 0.7, -Math.cos(t * curve) * len * 0.4 + len * 0.4)); }
  return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 10, thick, 5, false);
}
function wingGeo(span, chord, sweep = 0.3) {
  const g = new THREE.BufferGeometry();
  const v = new Float32Array([0, 0, chord * 0.5, span, 0, -sweep * chord, 0, 0, -chord * 0.5, span * 0.6, 0, chord * 0.1 - sweep * chord * 0.5]);
  g.setAttribute('position', new THREE.BufferAttribute(v, 3)); g.setIndex([0, 1, 2, 0, 3, 1]); g.computeVertexNormals(); return g;
}

// ---------- species definitions: body plan + look ----------
const SPECIES = {
  cattle: { rig: 'quad', L: 1.85, Wd: 0.62, H: 0.72, leg: 0.68, head: [0.3, 0.32, 0.52], neck: 0.32, horns: 'short', hump: true, colors: [0xf0ece4, 0x8a5a3a, 0x2a2420, 0xc9a27a, 0x6b4a33, 0xd8cfc0], size: [0.85, 1.1] },
  sheep: { rig: 'quad', L: 1.0, Wd: 0.56, H: 0.55, leg: 0.36, head: [0.18, 0.2, 0.3], neck: 0.16, wool: true, colors: [0xe8e2d0, 0xdcd4bf, 0xf2eee2, 0x8a7a66], size: [0.85, 1.1] },
  goat: { rig: 'quad', L: 0.95, Wd: 0.34, H: 0.42, leg: 0.42, head: [0.15, 0.18, 0.3], neck: 0.26, horns: 'back', beard: true, colors: [0x1e1a18, 0x6b4a33, 0xe8e2d0, 0x8a6a4a, 0x3a2e28], size: [0.85, 1.1] },
  water_buffalo: { rig: 'quad', L: 2.2, Wd: 0.8, H: 0.85, leg: 0.6, head: [0.34, 0.34, 0.6], neck: 0.3, horns: 'curl', colors: [0x1b1b1d, 0x26242a, 0x2e2a2a], size: [0.9, 1.1] },
  markhor: { rig: 'quad', L: 1.25, Wd: 0.4, H: 0.52, leg: 0.52, head: [0.17, 0.2, 0.34], neck: 0.36, horns: 'helix', ruff: true, colors: [0x9a8a76, 0xa89a84, 0x8a7a68], size: [0.9, 1.1] },
  chital: { rig: 'quad', L: 1.15, Wd: 0.36, H: 0.44, leg: 0.5, head: [0.15, 0.17, 0.32], neck: 0.4, horns: 'antler', spots: true, colors: [0x9c5a2e, 0x8f522b, 0xa86534], size: [0.85, 1.1] },
  human: { rig: 'biped', colors: [0xf2efe6, 0xd9d2c0, 0x9aa3a8, 0x6d7f8f, 0x8a6e52, 0x2f3b45, 0x5b6b4a, 0xc7b79a, 0x7b2d3a, 0x2d5a7b, 0xb84a6a], size: [0.88, 1.06] },
  starling: { rig: 'bird', body: [0.07, 0.07, 0.2], span: 0.19, colors: [0x2d3a34, 0x3a3444, 0x33403a], flap: 12, size: [1.15, 1.35] },
  gull: { rig: 'bird', body: [0.13, 0.13, 0.38], span: 0.5, colors: [0xf4f4f4, 0xeaeaea], wingCol: 0xb9c0c8, flap: 3.2, size: [1, 1.15] },
  black_kite: { rig: 'bird', body: [0.15, 0.15, 0.5], span: 0.75, colors: [0x4a3626, 0x5a4230], flap: 2.2, size: [1, 1.15] },
  flying_fox: { rig: 'bird', body: [0.12, 0.12, 0.28], span: 0.65, colors: [0x2a1e18, 0x3a2a1e], wingCol: 0x1a1410, flap: 4, bat: true, size: [0.9, 1.1] },
  indian_bullfrog: { rig: 'frog', len: 0.16, colors: [0x6b7a2a, 0x7a8a30, 0x5a6a26], size: [0.8, 1.2] },
  asian_common_toad: { rig: 'frog', len: 0.08, colors: [0x6a5038, 0x7a5a3e, 0x5a4432], toad: true, size: [0.8, 1.15] },
};
// how far away each kind of creature is still drawn (m), inside the haze; beyond FAR_UPDATE they are
// updated four times less often
const PEOPLE_DETAIL_M = 40, SMALL_PARTS = ['hand', 'beard', 'cap', 'veil', 'vest'];
const DRAW_DIST = { biped: 260, quad: 520, bird: 700, frog: 70 }; // a 1.7 m person at 260 m is about four pixels tall
const FAR_UPDATE = 220;
const STATE_TEXT = {
  graze: 'grazing', walk: 'walking', run: 'running', lie: 'lying down, chewing the cud', stand: 'standing and watching', suckle: 'calf suckling its mother',
  wallow: 'wallowing in the river with only eyes and nostrils above water', browse: 'browsing leaves', rear: 'standing on hind legs to reach leaves', climb: 'climbing up rocks',
  rut: 'rut: males locking horns', rest: 'resting', drink: 'drinking at the river', sleep: 'sleeping', alert: 'alert, head up, ears turned', flee: 'running away',
  commute: 'walking along the pavement', shop: 'shopping at the stalls', vend: 'selling snacks from his food cart', work: 'working in the field', sit: 'sitting and talking', pray: 'gathering for prayer', home: 'gone home for the night', school: 'at school', play: 'playing with the other children', visit: 'walking over to a neighbour',
  forage: 'foraging on the ground', roller: 'roller feeding: back birds fly over the front', murmur: 'murmuration before sunset', roost: 'roosting for the night', soar: 'soaring in circles',
  plunge: 'hovering and plunge-diving for food', follow: 'following the ferry for scraps', beachwalk: 'walking on the beach, bobbing the head', swoop: 'swooping down to snatch food',
  hang: 'hanging upside down in the roost tree, wings wrapped', fan: 'fanning its wings and calling at the roost', depart: 'leaving the roost after sunset', fly: 'flying to fruit trees', feed: 'feeding on fruit and nectar',
  hide: 'hiding in cover for the day', wade: 'wading in at the edge of the sea', hop: 'hopping along the bank', chorus: 'calling in the monsoon chorus', shelter: 'sheltering for the day', bugs: 'catching insects under a street lamp',
};

// ---------- body plans: which parts and how they move ----------
function buildRig(sp, def, n, group) {
  const mat = (c, o = {}) => patchStandard(new THREE.MeshStandardMaterial({ color: c, roughness: o.rough ?? 0.85, side: o.side ?? THREE.FrontSide }), { sss: o.sss ?? 0.15 });
  const parts = {};
  const multOf = (name) => name === 'leg' ? (def.rig === 'quad' ? 4 : 2) : (name === 'arm' || name === 'horn') ? 2 : 1; // birds and frogs
  const add = (name, geo, m, color) => { const k = multOf(name); const im = new THREE.InstancedMesh(geo, m, n * k); im.userData.multi = k; im.frustumCulled = false; im.castShadow = def.rig === 'quad' || def.rig === 'biped'; im.layers.set(1); if (color) im.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(n * k * 3).fill(1), 3); group.add(im); parts[name] = im; };
  const multOf2 = (name) => (name === 'legU' || name === 'legL') ? (def.rig === 'quad' ? 4 : 2) : (name === 'armU' || name === 'armL' || name === 'hand' || name === 'horn') ? 2 : 1;
  // only the body casts a shadow (the kameez of a person, the trunk of an animal), and only for animals
  // a metre long or more: that is the shadow the eye reads on the ground, and every other part would cost
  // one more draw in the shadow pass for each kind of creature in view
  const SHADOW_PARTS = (def.rig === 'biped' || (def.L || 0) >= 1) ? ['body', 'torso'] : [];
  const add2 = (name, geo, m, color = true) => { const k = multOf2(name); const im = new THREE.InstancedMesh(geo, m, n * k); im.userData.multi = k; im.frustumCulled = false; im.castShadow = SHADOW_PARTS.includes(name); im.layers.set(1); if (color) im.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(n * k * 3).fill(1), 3); group.add(im); parts[name] = im; };
  if (def.rig === 'quad') {
    const G = quadParts(def, sp), am = anatomyMaterial({ sss: def.wool ? 0.4 : 0.15 });
    for (const k of ['body', 'neck', 'head', 'legU', 'legL', 'tail']) add2(k, G[k], am);
    Object.defineProperty(parts, 'dims', { value: { l1: G.l1, l2: G.l2 }, enumerable: false });
    if (def.horns) {
      let hg;
      if (def.horns === 'helix') hg = helixHorn(0.75, 2.2, 0.07, 0.035);
      else if (def.horns === 'curl') hg = curvedHorn(0.6, 2.4, 0.05);
      else if (def.horns === 'back') hg = curvedHorn(0.28, 1.6, 0.025);
      else if (def.horns === 'antler') { const a = legGeo(0.55, 0.02); a.rotateX(Math.PI); const b = legGeo(0.25, 0.015); b.rotateZ(0.6); b.rotateX(Math.PI); b.translate(0, 0.3, 0); const c = legGeo(0.2, 0.015); c.rotateX(Math.PI - 0.7); c.translate(0, 0.12, 0); const d2 = legGeo(0.18, 0.012); d2.rotateZ(-0.7); d2.rotateX(Math.PI); d2.translate(0, 0.45, 0); hg = mergeSimple([a, b, c, d2]); }
      else hg = curvedHorn(0.18, 1.2, 0.03);
      add2('horn', hg, mat(def.horns === 'antler' ? 0x8a7050 : 0xd8cbb0), false);
    }
  } else if (def.rig === 'biped') {
    const G = humanParts(), cm = anatomyMaterial({ sss: 0.1 }), sk = anatomyMaterial({ sss: 0.6, rough: 0.6 });
    for (const k of ['torso', 'vest', 'legU', 'legL', 'armU', 'armL', 'cap', 'veil', 'hair', 'beard']) add2(k, G[k], cm);
    add2('hand', G.hand, sk); add2('head', G.head, sk);
  } else if (def.rig === 'bird') {
    add('body', ellipsoid(...def.body, 1), mat(0xffffff, { sss: 0.1 }), true);
    add('head', ellipsoid(def.body[0] * 0.8, def.body[1] * 0.8, def.body[0] * 0.9, 0), mat(0xffffff), true);
    const wm = mat(def.wingCol || 0xffffff, { side: THREE.DoubleSide, sss: def.bat ? 0.9 : 0.2 });
    add('wingL', wingGeo(def.span, def.body[2] * (def.bat ? 1.2 : 0.8), def.bat ? 0.1 : 0.35), wm, !def.wingCol);
    const wr = wingGeo(def.span, def.body[2] * (def.bat ? 1.2 : 0.8), def.bat ? 0.1 : 0.35); wr.scale(-1, 1, 1); wr.computeVertexNormals();
    add('wingR', wr, wm, !def.wingCol);
    if (!def.bat) add('tail', wingGeo(def.body[0] * 0.8, def.body[2] * 0.4, 0), mat(0xffffff, { side: THREE.DoubleSide }), true);
  } else if (def.rig === 'frog') {
    add('body', ellipsoid(def.len * 0.75, def.len * 0.45, def.len, 1), mat(0xffffff, { rough: 0.4, sss: 0.3 }), true);
    add('head', ellipsoid(def.len * 0.6, def.len * 0.35, def.len * 0.45, 1), mat(0xffffff, { rough: 0.4 }), true);
    add('leg', legGeo(def.len * 0.7, def.len * 0.09), mat(0xffffff, { rough: 0.4 }), true);
    add('sac', ellipsoid(def.len * 0.4, def.len * 0.3, def.len * 0.3, 1), mat(def.toad ? 0xd8c8a0 : 0xe8e070, { rough: 0.3, sss: 0.8 }), false);
  }
  return parts;
}
function mergeSimple(gs) {
  const pos = [], nrm = [];
  for (const g0 of gs) { const g = g0.index ? g0.toNonIndexed() : g0; pos.push(...g.attributes.position.array); nrm.push(...g.attributes.normal.array); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3)); return g;
}

// ---------- the simulation ----------
export class Creatures {
  constructor(W, Q, seed, app, ctx) {
    this.W = W; this.app = app; this.ctx = ctx; this.Q = Q;
    const r = mulberry32(seed * 101 + 17); this.r = r;
    this.beh = Object.fromEntries((app.behaviour?.species || []).map((s) => [s.id, s]));
    this.group = new THREE.Group(); this.group.name = 'creatures';
    this.species = {};
    const c = Q.crowd;
    const counts = creatureCounts(); // see caps.js: 300 people, 100 animals, 60 birds
    for (const id in counts) {
      const def = SPECIES[id], n = counts[id];
      const usePeople = id === 'human' && app.peopleData; // Imaad's six people models (js/people.js), else the old drawn bodies
      const S = { id, def, n, agents: [], parts: usePeople ? {} : buildRig(id, def, n, this.group), data: this.beh[id] };
      if (usePeople) S.people = buildPeople(app.peopleData, n, this.group);
      for (let i = 0; i < n; i++) S.agents.push(this.spawn(id, def, i, S));
      S.agents.forEach((a, i) => this.colorAgent(S, a, i));
      this.species[id] = S;
    }
    this.m = new THREE.Matrix4(); this.m2 = new THREE.Matrix4(); this.m3 = new THREE.Matrix4(); this.q = new THREE.Quaternion(); this.q2 = new THREE.Quaternion(); this.e = new THREE.Euler();
    this.v = new THREE.Vector3(); this.v2 = new THREE.Vector3(); this.s = new THREE.Vector3(); this.zero = new THREE.Matrix4().makeScale(0, 0, 0);
    this.sunCache = { doy: -1 };
    this.grid = new Map();
  }
  // ---------- places ----------
  sample(zone, near) {
    const W = this.W, r = this.r;
    for (let k = 0; k < 60; k++) {
      let x, z;
      if (near) { x = near[0] + (r() - 0.5) * near[2] * 2; z = near[1] + (r() - 0.5) * near[2] * 2; }
      else if (zone === 'farm') { x = rnd(r, -200, 60); z = rnd(r, 60, 215); }
      else if (zone === 'forest') { x = rnd(r, -380, -140); z = rnd(r, -220, 40); }
      else if (zone === 'barren') { x = rnd(r, -380, -215); z = rnd(r, 95, 240); }
      else if (zone === 'cliff') { x = rnd(r, -380, 300); z = rnd(r, -390, -170); }
      else if (zone === 'village') { const h = pick(r, this.ctx.village.houses); x = h.door[0] + (r() - 0.5) * 8; z = h.door[1] + (r() - 0.5) * 8; }
      else if (zone === 'beach') { x = rnd(r, -180, 100); z = rnd(r, 190, 260); }
      else { x = rnd(r, -300, 300); z = rnd(r, -300, 300); }
      const m = W.masks(x, z), y = W.h(x, z);
      if (y < 0.8 && zone !== 'beach') continue;
      const ri = W.riverInfo(x, z);
      if (ri.d < ri.width * 0.5 + 1) continue;
      if (zone === 'farm' && m.farm < 0.6) continue;
      if (zone === 'forest' && (m.forest < 0.6 || W.slopeAt(x, z) > 0.7)) continue;
      if (zone === 'barren' && m.barren < 0.6) continue;
      if (zone === 'cliff') { const sl = W.slopeAt(x, z); if (m.mtn < 0.6 || sl < 0.22 || sl > 0.75 || y > this.app.G.uSnowLine.value - 4 || y < 22) continue; }
      if (zone === 'beach' && (W.land(x, z) < 1 || W.land(x, z) > 14 || m.city > 0.2 || y > 2.5 || y < 0.3)) continue;
      return [x, z];
    }
    return near ? [near[0], near[1]] : [0, 0];
  }
  riverPoint(t0, t1, inWater) {
    const R = this.W.river, r = this.r;
    const t = rnd(r, t0, t1); let i = 0; while (i < R.cum.length - 2 && R.cum[i + 1] / R.total < t) i++;
    const p = R.pts[i], q = R.pts[i + 1]; const dx = q[0] - p[0], dz = q[1] - p[1], l = Math.hypot(dx, dz) || 1;
    const wd = R.widthAt(t) * 0.5, side = r() < 0.5 ? -1 : 1;
    const off = inWater ? rnd(r, 0.5, wd - 1.5) : wd + rnd(r, 1.5, 6);
    return [p[0] - dz / l * off * side, p[1] + dx / l * off * side, R.levelAt(t)];
  }
  spawn(id, def, i, S) {
    const r = this.r;
    const a = { i, id, x: 0, z: 0, y: 0, yaw: r() * TAU, pitch: 0, roll: 0, state: 'stand', timer: r() * 6, micro: r() * 5, tx: null, tz: null,
      speed: 0, phase: r() * TAU, size: rnd(r, ...def.size), seed: r(), pace: rnd(r, 0.85, 1.15), bout: rnd(r, 0.6, 1.4), offset: rnd(r, -0.6, 0.6),
      head: 0, lie: 0, wallow: 0, rear: 0, hidden: 0, flap: 0, alt: 0, vx: 0, vy: 0, vz: 0, hop: 0, sac: 0, leader: null, role: null, home: null, color: pick(r, def.colors) };
    let p;
    switch (id) {
      case 'cattle': { const herd = Math.floor(i / 8); p = this.sample('farm', i % 8 === 0 ? null : [S.agents[herd * 8].x, S.agents[herd * 8].z, 10]); if (i % 8) a.leader = S.agents[herd * 8]; if (i % 8 >= 6) { a.calf = true; a.size *= 0.55; a.mother = S.agents[herd * 8 + (i % 8) - 5]; } break; }
      case 'sheep': { const f = Math.floor(i / 14); p = this.sample('farm', i % 14 === 0 ? null : [S.agents[f * 14].x, S.agents[f * 14].z, 6]); if (i % 14) a.leader = S.agents[f * 14]; break; }
      case 'goat': { const g = Math.floor(i / 9); p = this.sample('barren', i % 9 === 0 ? null : [S.agents[g * 9].x, S.agents[g * 9].z, 8]); if (i % 9) a.leader = S.agents[g * 9]; break; }
      case 'water_buffalo': { const rp = this.riverPoint(0.5, 0.75, false); p = i === 0 ? rp : this.sample(null, [S.agents[0].x, S.agents[0].z, 8]); if (i) a.leader = S.agents[0]; break; }
      case 'markhor': {
        // adult males live alone; females and young in herds of about 8-9 (Wikipedia)
        if (i < 9) { p = i === 0 ? this.sample('cliff') : this.sample('cliff', [S.agents[0].x, S.agents[0].z, 14]); if (i) a.leader = S.agents[0]; if (i > 5) a.size *= 0.7; a.male = false; }
        else { p = this.sample('cliff'); a.male = true; a.size *= 1.15; }
        break;
      }
      case 'chital': { const hd = Math.floor(i / 11); p = this.sample('forest', i % 11 === 0 ? null : [S.agents[hd * 11].x, S.agents[hd * 11].z, 10]); if (i % 11) a.leader = S.agents[hd * 11]; a.male = i % 11 < 2; break; }
      case 'human': {
        const roles = ['commuter', 'commuter', 'commuter', 'shopper', 'shopper', 'student', 'farmer', 'villager', 'villager', 'portworker', 'driver', 'beachgoer'];
        // people past the first 200: four in ten work or study on the new land (factories, truck
        // yard, school, hospital, university), three in ten live in the village, the rest in the city
        const roles2 = ['newlander', 'villager', 'newlander', 'commuter', 'villager', 'newlander', 'shopper', 'villager', 'newlander', 'commuter'];
        a.role = i < 200 ? roles[i % roles.length] : roles2[(i - 200) % roles2.length];
        // the last few people each keep a food cart (js/foodcarts.js): one seller to a cart
        { const carts = [...(this.ctx.city?.places?.carts || []), ...(this.ctx.village?.bazaar?.cartSpots || [])], vi = i - (creatureCounts().human - carts.length);
          if (carts.length && vi >= 0) { a.role = 'vendor'; a.cart = carts[vi]; } }
        a.walk = rnd(r, 1.1, 1.65) * (a.role === 'commuter' ? 1.05 : 1); // preferred walking speed range 1.1-1.65 m/s
        if (r() < 0.12) { a.size *= 0.7; a.child = true; }
        a.female = r() < 0.4;
        if (a.role === 'vendor') { a.female = false; if (a.child) { a.child = false; a.size /= 0.7; } } // the cart sellers are grown men
        a.skin = new THREE.Color().setHSL(0.07, 0.35 + r() * 0.2, 0.42 + r() * 0.2);
        a.hat = !a.female && r() < 0.45; a.hatCol = pick(r, [0xd9c9a8, 0x8a7a64, 0x5a4a3a, 0xf0e8d8, 0x2a2a2a]);
        a.shawlCol = pick(r, [0xb83a5a, 0x3a5ab8, 0xe0a030, 0x2a7a5a, 0x6a2a7a, 0xf0e0d0, 0x1a1a1a]);
        a.beard = !a.female && !a.child && r() < 0.55; a.vest = !a.female && !a.child && r() < 0.45;
        a.vestCol = pick(r, [0x2a2a30, 0x3a2e24, 0x2e3a44, 0x4a3a2a, 0x1e2a22]); a.hairCol = pick(r, [0x14100e, 0x1c1612, 0x2a2018, 0x3a3a3a, 0x8a8a8a]);
        if (a.hat && r() < 0.4) a.hatCol = 0xf2efe8; // white topi
        // which of Imaad's six people this is: children are a boy or a girl; some grown-ups who are
        // not out working are old (slower, a cane, white hair); a hash of the seed, so nothing else shifts
        { const h = (a.seed * 7.13 + i * 0.618) % 1; a.elder = !a.child && ['villager', 'shopper', 'beachgoer', 'farmer'].includes(a.role) && h < 0.22; }
        if (a.elder) { a.walk *= 0.72; a.hairCol = a.seed > 0.5 ? 0xe4e2dc : 0xb4b2ac; a.vest = false; }
        a.variant = a.child ? (a.female ? 'girl' : 'boy') : a.elder ? (a.female ? 'old_woman' : 'old_man') : (a.female ? 'woman' : 'man');
        a.veil = a.female && (a.child ? (a.seed * 13.7) % 1 < 0.35 : a.elder || (a.seed * 13.7) % 1 < 0.8);
        a.trouserCol = (a.seed * 5.3) % 1 < 0.5 ? a.color : pick(r, [0x2a2f3a, 0x3a3a3a, 0x4a4030, 0x1e2430, 0x5a5a60, 0xe8e2d0]);
        a.shoeCol = pick(r, [0x1a1410, 0x3a2414, 0x101010, 0x5a4030]);
        sleepTimes(a, r); // bedtime and waking time, from human_male.js or human_female.js
        p = this.homeFor(a); a.home = p.slice();
        if (assignJob.call(this, a)) p = a.home.slice(); // every grown man has one job and one workplace he can walk to (js/behaviours/jobs/); soldiers live at the base
        { const go = goAt(a); if (go != null && a.wakeAt != null) a.wakeAt = Math.max(6, Math.min(a.wakeAt, go - 0.25 - ((a.seed * 3.7) % 1) * 0.25)); } // a working man is up in time to walk to work (never before 6, Imaad's waking hours)
        { const bz = this.ctx.village?.bazaar; if (a.role === 'villager' && bz?.spots?.length && r() < 0.5) { const q = pick(r, bz.spots); p = [q[0] + (r() - 0.5) * 2, q[1] + (r() - 0.5) * 2]; } } // some start the day out in the bazaar
        break;
      }
      case 'starling': { p = this.sample('farm'); a.alt = 0; break; }
      case 'gull': { const GK = BEHAVIOUR.gull.SETTINGS, F = GK.FLOCKS[a.seed < GK.FLOCK_SPLIT ? 0 : 1]; p = [F[0] + rnd(r, -30, 30), F[2] + rnd(r, -20, 20)]; a.alt = rnd(r, 14, 30); break; } // start with its flock
      case 'black_kite': { p = [rnd(r, 140, 300), rnd(r, -20, 180)]; a.alt = rnd(r, 40, 90); a.cx = p[0]; a.cz = p[1]; break; }
      case 'flying_fox': { const t = this.roostTree(); p = [t[0] + (r() - 0.5) * 6, t[1] + (r() - 0.5) * 6]; a.roost = p.slice(); a.departDelay = rnd(r, 20, 30) / 60 + r() * 0.5; break; }
      case 'indian_bullfrog': { const rp = this.riverPoint(0.45, 0.85, false); p = [rp[0], rp[1]]; a.bank = p.slice(); break; }
      case 'asian_common_toad': { const L = pick(r, this.ctx.village.lamps); p = [L[0] + (r() - 0.5) * 6, L[1] + (r() - 0.5) * 6]; a.lamp = L; break; }
    }
    // farm animals live in the fenced pens of the farmsteads up the river
    const GROUP = { cattle: 8, sheep: 14, goat: 9, water_buffalo: 1e9 };
    if (GROUP[id] && this.ctx.farms) {
      const pen = this.ctx.farms.penFor(id, Math.floor(i / GROUP[id]));
      if (pen) { a.pen = pen; p = [rnd(r, pen.x0 + 1.5, pen.x1 - 1.5), rnd(r, pen.z0 + 1.5, pen.z1 - 1.5)]; }
    }
    a.x = p[0]; a.z = p[1]; a.y = this.W.h(a.x, a.z);
    if (def.rig === 'bird') a.y += a.alt;
    return a;
  }
  roostTree() { const V = this.ctx.village; return [V.hujra[0] - 6, V.hujra[1] - 14]; }
  colorAgent(S, a, i) {
    const P = S.parts, c = new THREE.Color(a.color).multiplyScalar(0.85 + a.seed * 0.3);
    const set = (name, col) => { const im = P[name]; if (im && im.instanceColor) for (let j = 0; j < im.userData.multi; j++) im.setColorAt(i * im.userData.multi + j, col); };
    if (S.def.rig === 'biped') {
      const cloth = new THREE.Color(a.color), hair = new THREE.Color(a.hairCol ?? 0x1c1612);
      set('torso', cloth); set('legU', cloth.clone().multiplyScalar(0.95)); set('legL', cloth.clone().multiplyScalar(0.95)); set('armU', cloth); set('armL', cloth);
      set('hand', a.skin); set('head', a.skin); set('hair', hair); set('beard', hair);
      set('vest', new THREE.Color(a.vestCol ?? 0x2a2a30)); set('cap', new THREE.Color(a.hatCol)); set('veil', new THREE.Color(a.shawlCol));
    } else if (S.def.rig === 'quad') {
      for (const k of ['body', 'neck', 'tail', 'legU']) set(k, c);
      set('head', a.calf ? c : c.clone().multiplyScalar(S.id === 'sheep' && a.seed > 0.6 ? 0.25 : 0.95));
      set('legL', c.clone().multiplyScalar(S.id === 'sheep' ? 0.35 : 0.9));
    } else for (const k in P) set(k, c);
  }
  // ---------- environment for decisions ----------
  env(app) {
    const L = app.local, sm = app.sm, wx = app.wx || { temp: 20, rain: 0 };
    if (this.sunCache.doy !== L.doy) { this.sunCache = { doy: L.doy, ...sunTimes(L.year, L.doy) }; }
    const h = L.hour, rise = this.sunCache.rise ?? 6, set = this.sunCache.set ?? 18;
    return { h, rise, set, sunEl: sm.sun.el, day: sm.sun.el > 0, temp: wx.temp, rain: wx.rain, month: L.month + 1, monsoon: L.month + 1 >= 6 && L.month + 1 <= 9, /* month: 1 = January ... 12 = December */
      winter: L.month + 1 >= 11 || L.month + 1 <= 3, toSet: set - h, sinceSet: h - set, toRise: (rise - h + 24) % 24, sinceRise: h - rise, /* hours until sunrise, and since it (negative before) */ friday: new Date(app.state.simUtc + 5 * 3600000).getUTCDay() === 5 };
  }
  // ---------- per-species decisions (what to do next and for how long, in seconds) ----------
  setCollision(C, crowd) {
    this.col = C; this.crowd = crowd; this.walkers = [];
    for (const id in this.species) {
      const S = this.species[id], rig = S.def.rig;
      for (const a of S.agents) {
        if (rig === 'bird') continue;
        a.rad = rig === 'frog' ? 0.05 : id === 'human' ? 0.28 * a.size : Math.min(1.1, Math.max(0.2, 0.35 * (S.def.L || 1) * a.size));
        a.side = this.r() < 0.5 ? -1 : 1;
        // anyone who started inside a wall or under a tree steps out to the nearest open spot
        const p = C.nearestFree(a.x, a.z, a.rad); a.x = p[0]; a.z = p[1]; a.y = this.W.h(a.x, a.z);
        if (a.home) { const h = C.nearestFree(a.home[0], a.home[1], a.rad, 12); a.home = h; }
        if (rig !== 'frog') this.walkers.push(a);
      }
    }
    this.placeSeats();
  }
  // stools: each old man has a moorha (a round reed stool) in his neighbourhood's circle, facing in;
  // each old woman has one by her door. Others who sit, sit on the ground.
  placeSeats() {
    const H = this.species.human; if (!H || !this.col) return;
    const C = this.col, list = [];
    for (const a of H.agents) {
      if (!a.elder) continue;
      let p, yaw;
      if (!a.female) { const c = eldersCircle.call(this, a.home), ang = a.seed * Math.PI * 2; p = C.nearestFree(c[0] + Math.sin(ang) * 2.4, c[1] + Math.cos(ang) * 2.4, 0.4, 4); yaw = Math.atan2(c[0] - p[0], c[1] - p[1]); }
      else { // by her door, her back to the house wall, looking out at the lane
        const d = doorFor.call(this, a); p = C.nearestFree(d[0] + Math.sin(a.seed * 9.7) * 1.2, d[1] + Math.cos(a.seed * 9.7) * 1.2, 0.4, 4); yaw = a.seed * 9.7; let best = -1;
        for (let k = 0; k < 12; k++) { const t = k / 12 * Math.PI * 2, sx = Math.sin(t), sz = Math.cos(t), sc = (C.free(p[0] + sx * 1.5, p[1] + sz * 1.5, 0.3) ? 2 : 0) + (C.free(p[0] - sx * 1.2, p[1] - sz * 1.2, 0.3) ? 0 : 1); if (sc > best) { best = sc; yaw = t; } }
      }
      a.seat = [p[0], p[1], yaw]; list.push(a.seat);
    }
    if (!list.length) return;
    const prof = [[0.001, 0], [0.2, 0], [0.16, 0.1], [0.12, 0.21], [0.16, 0.32], [0.21, 0.42], [0.2, 0.44], [0.001, 0.44]].map(([x, y]) => new THREE.Vector2(x, y));
    const g = new THREE.LatheGeometry(prof, 10); g.deleteAttribute('uv');
    const m = new THREE.InstancedMesh(g, patchStandard(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9 }), {}), list.length);
    const M = new THREE.Matrix4(), cl = new THREE.Color();
    list.forEach((q, i) => { M.makeTranslation(q[0], this.W.h(q[0], q[1]), q[1]); m.setMatrixAt(i, M); m.setColorAt(i, cl.setHex(i % 3 ? 0xb08a50 : 0x9a6a3a)); });
    m.castShadow = m.receiveShadow = true; m.name = 'stools'; m.layers.set(1); this.group.add(m); this.stools = m;
  }
  freeTarget(a, t) { return this.col ? this.col.nearestFree(t[0], t[1], a.id === 'human' ? 1.5 : (a.rad || 0.3), 10) : t; } // people aim for a spot with room round it, not against a wall
  // ---------- update ----------
  update(dt, app) {
    const E = this.env(app);
    const bdt = dt * (app.state.timeMode === 'play' ? app.state.speed : 1);
    this.E = E;
    // what the camera can see: creatures out of view or far away are not drawn, and those far from
    // the camera think and move four times less often (with four times the time step), so the
    // world carries on everywhere at a quarter of the cost where nobody is looking
    const cam = app.camD || app.camera, cp = this._cp = cam.position, fr = this.frustum || (this.frustum = new THREE.Frustum()), sph = this.sph || (this.sph = new THREE.Sphere());
    cam.updateMatrixWorld(); fr.setFromProjectionMatrix(this.m.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
    const fn = this.lodFrame = (this.lodFrame || 0) + 1;
    for (const id in this.species) {
      const S = this.species[id];
      const rig = S.def.rig, drawDist = rig === 'quad' && S.def.L ? Math.min(DRAW_DIST.quad, 140 * S.def.L) : (DRAW_DIST[rig] || 400); // a four-legged animal is drawn while it is more than a few pixels long (a 1.2 m sheep to about 170 m)
      for (const a of S.agents) {
        const dx = a.x - cp.x, dy = a.y - cp.y, dz = a.z - cp.z, d2 = dx * dx + dy * dy + dz * dz;
        a._acc = (a._acc || 0) + dt; a._bacc = (a._bacc || 0) + bdt;
        if (d2 > FAR_UPDATE * FAR_UPDATE && (fn + a.i) % 4 !== 0 && a !== this.hideAgent && a !== app.followAgent) { a._skip = true; }
        else {
          // (a frame with no time in it, the first, would give 0/0 and stop the creature's clock for good)
          const sdt = Math.min(0.5, a._acc), sbdt = a._acc > 0 ? a._bacc * (sdt / a._acc) : 0; a._acc = 0; a._bacc = 0; a._skip = false; // the time used up starts again from nothing
          if (rig === 'bird') this.updateBird(S, a, sdt, sbdt, E);
          else if (rig === 'frog') this.updateFrog(S, a, sdt, sbdt, E);
          else this.updateGround(S, a, sdt, sbdt, E);
        }
        sph.center.set(a.x, a.y, a.z); sph.radius = 4 * a.size + 2;
        a._show = a.hidden <= 0.97 && a !== this.hideAgent && d2 < drawDist * drawDist && fr.intersectsSphere(sph);
      }
      this.render(S);
    }
    // keep walkers from standing inside one another (every other frame is enough)
    if (this.crowd && (this.frameN = (this.frameN || 0) + 1) % 2 === 0) this.crowd.separate(this.walkers, this.col);
  }
  // Imaad's people: each person is posed piece by piece (the same walk, sit, pray and work as before,
  // with each body's own joint positions) into its kind's matrix texture (js/people.js)
  peopleColours(S, V, a, j) {
    const K = S.people.cls, c = this._pc || (this._pc = new THREE.Color()), set = (k, hex) => setColour(V, j, K[k], hex && hex.isColor ? hex : c.set(hex));
    set('Skin', a.skin); set('Shirt', a.color); set('Trousers', a.trouserCol ?? a.color); set('Hair', a.hairCol ?? 0x1c1612);
    set('Shoes', a.shoeCol ?? 0x1a1410); set('Eyes', 0x0c0a08); set('Cane', 0x5a3a1e); set('cap', a.hatCol ?? 0xd9c9a8);
    set('veil', a.shawlCol ?? 0xb83a5a); set('vest', a.vest ? (a.vestCol ?? 0x2a2a30) : a.color);
  }
  renderPeople(S) {
    const { m, m2, q, q2, e, v, s } = this, PP = S.people, SG = PP.seg, t = this.app.G.uTime.value;
    for (const k in PP.v) PP.v[k].list.length = 0;
    for (const a of S.agents) if (a._show) PP.v[a.variant || 'man'].list.push(a);
    let drawn = 0;
    for (const k in PP.v) {
      const V = PP.v[k], list = V.list, slots = V.slots; drawn += list.length;
      list.forEach((a, j) => { if (slots[j] !== a) { slots[j] = a; this.peopleColours(S, V, a, j); } });
      slots.length = list.length; V.mesh.count = list.length; V.mesh.visible = list.length > 0;
      const D = V.dims;
      list.forEach((a, i) => {
        if (a.hidden > 0.97) { for (let g = 0; g < PP.NSEG; g++) hideBone(V, i, g); return; }
        const sc = a.size * (1 - a.hidden * 0.97);
        e.set(a.pitch || 0, a.yaw, a.roll || 0, 'YXZ'); q.setFromEuler(e);
        m.compose(v.set(a.x, a.y, a.z), q, s.set(sc, sc, sc));
        const L = (seg, px, py, pz, rx, ry, rz, show = true) => {
          if (!show) { hideBone(V, i, seg); return; }
          e.set(rx, ry, rz, 'XYZ'); q2.setFromEuler(e);
          m2.compose(this.v2.set(px, py, pz), q2, s.set(1, 1, 1)); m2.premultiply(m); setBone(V, i, seg, m2);
        };
        const amp = Math.min(1.3, a.speed / 1.2), sit = a.lie, ph = a.phase, old = a.elder ? 1 : 0;
        const work = a.state === 'work' ? Math.min(1, a.head) : 0, pray = a.state === 'pray' && a.speed < 0.2 ? 1 : 0;
        const bend = work * 0.9 + pray * (0.5 + 0.5 * Math.sin(t * 0.4 + a.seed * 3)) * 0.8 + old * 0.12 * (1 - sit);
        const onSeat = a.seat && Math.hypot(a.seat[0] - a.x, a.seat[1] - a.z) < 0.35, seatY = onSeat ? 0.46 : 0.12; // a moorha's top, or the ground
        const hipY = D.hipY + (seatY - D.hipY) * sit + Math.abs(Math.cos(ph)) * 0.025 * Math.min(1, amp) - bend * 0.08;
        [[1, 0], [-1, Math.PI]].forEach(([side, off], k) => {
          const p2 = ph + off; let t1 = 0.48 * amp * Math.sin(p2), t2 = t1 - 1.0 * amp * Math.max(0, Math.cos(p2));
          t1 += (1.5 - t1) * sit; t2 += ((onSeat ? 0 : 1.45) - t2) * sit; t1 += bend * 0.3; t2 -= bend * 0.2; // on the ground the legs lie out in front
          L(SG['legU' + (k ? '-' : '+')], side * D.hipX, hipY, 0, -t1, 0, 0);
          L(SG['legL' + (k ? '-' : '+')], side * D.hipX, hipY - D.l1 * Math.cos(t1), D.l1 * Math.sin(t1), -t2, 0, 0);
        });
        const twist = Math.sin(ph) * 0.06 * amp;
        L(SG.torso, 0, hipY, 0, bend, twist, 0);
        if (SG.lap != null) L(SG.lap, 0, hipY, 0, bend, twist, 0, sit > 0.5); // her kameez over her lap and knees while she sits
        const shY = hipY + D.shDY * Math.cos(bend), shZ = D.shDY * Math.sin(bend);
        [[1, Math.PI], [-1, 0]].forEach(([side, off], k) => {
          let u = 0.36 * amp * Math.sin(ph + off) * (1 - old * 0.6) + bend * 0.9 + (work && side > 0 ? Math.sin(t * 2 + a.seed * 9) * 0.5 : 0) + sit * 0.5;
          let l = u + 0.2 + 0.25 * amp + sit * 0.6 + pray * 0.4;
          let hl = l; // the hand's own angle: the cane hangs from the hand
          if (old && side > 0) {
            if (sit < 0.5) { u = 0.12 + 0.1 * amp * Math.sin(ph); l = u - bend * 0.9; hl = l; } // walking: the stick stays upright and its tip on the ground
            else { // sitting: the forearm forward over his knee, the cane standing on the ground in front, leaning in to his hand
              u = 0.35; l = 1.25; const wy = shY - D.a1 * Math.cos(u) - D.a2 * Math.cos(l), cane = D.hipY + D.shDY - D.a1 - D.a2; // the cane is as long as his standing wrist height
              hl = Math.acos(Math.max(-1, Math.min(1, wy / cane)));
            }
          }
          const sx = side * D.shX, ey = shY - D.a1 * Math.cos(u), ez = shZ + D.a1 * Math.sin(u);
          const sd = k ? '-' : '+';
          L(SG['armU' + sd], sx, shY, shZ, -u, 0, side * 0.03);
          L(SG['armL' + sd], sx, ey, ez, -l, 0, side * 0.02);
          L(SG['hand' + sd], sx, ey - D.a2 * Math.cos(l), ez + D.a2 * Math.sin(l), -hl, 0, 0);
        });
        const look = Math.sin(t * 0.5 + a.seed * 9) * 0.35 * (a.speed < 0.2 ? 1 : 0.15);
        const nY = hipY + D.neckDY * Math.cos(bend), nZ = D.neckDY * Math.sin(bend), hb = bend * 0.6;
        L(SG.head, 0, nY, nZ, hb, look, 0);
        L(SG.cap, 0, nY, nZ, hb, look, 0, !!a.hat && !a.female && !a.hatKind);
        if (SG.hardhat != null) L(SG.hardhat, 0, nY, nZ, hb, look, 0, a.hatKind === 'hard');
        if (SG.peak != null) L(SG.peak, 0, nY, nZ, hb, look, 0, a.hatKind === 'peak');
        L(SG.beard, 0, nY, nZ, hb, look, 0, !!a.beard);
        L(SG.veil, 0, nY, nZ, hb, look * 0.5, 0, !!a.veil);
      });
      if (list.length) V.tex.needsUpdate = true;
    }
    this.drawn = (this.drawn || 0) + drawn;
  }
  render(S) {
    if (S.people) return this.renderPeople(S);
    const { m, m2, q, q2, e, v, s } = this; const P = S.parts, def = S.def;
    const t = this.app.G.uTime.value;
    // only the creatures in view are drawn: they take the first instance slots, each slot keeps
    // the colours of the creature in it, and the meshes draw just that many
    let shown = S.agents.filter((a) => a._show); const slots = S.slots || (S.slots = []);
    // people further than DETAIL_M away are drawn without their small parts (hands, beard, cap,
    // veil, waistcoat), a few pixels each from there: the near ones take the first slots, so those
    // parts simply draw fewer copies (the order is kept, so slots seldom change)
    let nearN = shown.length;
    if (def.rig === 'biped' && this._cp) { const c = this._cp, D2 = PEOPLE_DETAIL_M * PEOPLE_DETAIL_M, near = [], far = [];
      for (const a of shown) ((a.x - c.x) ** 2 + (a.y - c.y) ** 2 + (a.z - c.z) ** 2 < D2 ? near : far).push(a); nearN = near.length; shown = near.concat(far); }
    let recolor = false;
    shown.forEach((a, j) => { if (slots[j] !== a) { slots[j] = a; this.colorAgent(S, a, j); recolor = true; } });
    slots.length = shown.length;
    for (const k in P) { const im = P[k], n = SMALL_PARTS.includes(k) ? nearN : shown.length; im.count = n * im.userData.multi; im.visible = n > 0; }
    this.drawn = (this.drawn || 0) + shown.length;
    shown.forEach((a, i) => {
      const hide = a.hidden > 0.97;
      const sc = a.size * (1 - a.hidden * 0.97);
      if (hide) { for (const k in P) for (let j = 0; j < P[k].userData.multi; j++) P[k].setMatrixAt(i * P[k].userData.multi + j, this.zero); return; }
      e.set(a.pitch || 0, a.yaw, a.roll || 0, 'YXZ'); q.setFromEuler(e);
      m.compose(v.set(a.x, a.y, a.z), q, s.set(sc, sc, sc));
      const L = (name, px, py, pz, rx, ry, rz, ox, oy, oz, sx = 1, sy = 1, sz = 1, idx = 0) => {
        e.set(rx, ry, rz, 'XYZ'); q2.setFromEuler(e);
        const off = this.v2.set(ox, oy, oz).applyQuaternion(q2).add(v.set(px, py, pz));
        m2.compose(off, q2, s.set(sx, sy, sz)); m2.premultiply(m);
        this.setPart(P, name, m2, i, idx);
      };
      // a part placed under a parent matrix (head -> horns), local offset, rotation and scale
      const C = (name, parent, px, py, pz, rx, ry, rz, sx = 1, sy = 1, sz = 1, idx = 0) => {
        e.set(rx, ry, rz, 'XYZ'); q2.setFromEuler(e); m2.compose(this.v2.set(px, py, pz), q2, s.set(sx, sy, sz)); m2.premultiply(parent); this.setPart(P, name, m2, i, idx);
      };
      const M = (px, py, pz, rx, ry, rz) => { e.set(rx, ry, rz, 'XYZ'); q2.setFromEuler(e); return this.m3.compose(this.v2.set(px, py, pz), q2, s.set(1, 1, 1)).premultiply(m); };
      if (def.rig === 'quad') {
        // jointed legs in the walking order left hind, left fore, right hind, right fore
        const { l1, l2 } = P.dims, lie = a.lie, H = def.H, Ld = def.L;
        const amp = Math.min(1.25, a.speed / 0.9), stand = l1 + l2 - 0.04;
        const attach = stand + (H * 0.32 - stand) * lie;               // shoulder and hip joint height
        const bob = Math.abs(Math.sin(a.phase * 2)) * 0.025 * Math.min(1, amp);
        const bodyY = attach + H * 0.12 + bob;
        L('body', 0, bodyY, 0, 0, 0, lie * 0.05, 0, 0, 0);
        const legs = [[1, -1, 0], [1, 1, Math.PI / 2], [-1, -1, Math.PI], [-1, 1, Math.PI * 1.5]]; // [side, fore(1)/hind(-1), phase]
        legs.forEach(([side, fore, off], k) => {
          const ph = a.phase + off, sw = Math.sin(ph), lift = Math.max(0, Math.cos(ph));
          let t1 = 0.42 * amp * sw, t2 = t1 - (fore > 0 ? 0.95 : 0.75) * amp * lift;
          if (fore > 0) { t1 += (-1.25 - t1) * lie; t2 += (1.55 - t2) * lie; t1 -= a.rear * 0.6; } else { t1 += (1.15 - t1) * lie; t2 += (-1.6 - t2) * lie; }
          const hx = side * def.Wd * 0.3, hz = fore * Ld * 0.3, hy = attach + bob;
          L('legU', hx, hy, hz, -t1, 0, 0, 0, 0, 0, 1, 1, 1, k);
          L('legL', hx, hy - l1 * Math.cos(t1), hz + l1 * Math.sin(t1), -t2, 0, 0, 0, 0, 0, 1, 1, 1, k);
        });
        // neck and head: up and forward when standing, down to the grass when grazing, high when alert
        let alpha = 0.7 + a.head * 1.55 + (a.state === 'alert' ? -0.35 : 0) + (a.rut || 0) * 0.25 + a.wallow * 0.6;
        alpha += (0.4 - alpha) * lie; // lying down: the neck stands up, the head is held over the ground
        const nl = def.neck + H * 0.3, nby = bodyY + H * 0.25, nbz = Ld * 0.38;
        L('neck', 0, nby, nbz, alpha, 0, 0, 0, 0, 0);
        const headYaw = Math.sin(t * 0.3 + a.seed * 20) * 0.3 * (1 - a.head) + Math.sin(t * 1.7 + a.seed * 7) * 0.05 * a.head;
        const beta = 0.3 + a.head * 1.0 * (1 - lie) + (a.state === 'alert' ? -0.25 : 0), py = nby + nl * Math.cos(alpha), pz = nbz + nl * Math.sin(alpha);
        L('head', 0, py, pz, beta, headYaw, 0, 0, 0, 0);
        if (P.horn) {
          const hs = S.id === 'markhor' ? (a.male ? 1.6 : 0.45) : S.id === 'chital' ? (a.male ? 1 : 0) : a.calf ? 0 : 1;
          const mh = M(0, py, pz, beta, headYaw, 0).clone(), [hw, hh, hl] = def.head;
          for (const side of [-1, 1]) C('horn', mh, side * hw * 0.28, hh * 0.32, hl * 0.12, -0.35, side * 0.35, side * 0.3, side * hs, hs, hs, side > 0 ? 1 : 0);
        }
        // tail hangs from the rump and swishes at flies
        L('tail', 0, bodyY + H * 0.3, -Ld * 0.5, 0.1 + Math.sin(t * 2 + a.seed * 30) * 0.12, 0, Math.sin(t * 3.1 + a.seed * 10) * 0.35, 0, 0, 0);
      } else if (def.rig === 'biped') {
        // walking: hips, jointed legs, arms swinging against the legs, a little bob and turn
        const amp = Math.min(1.3, a.speed / 1.2), sit = a.lie, ph = a.phase;
        const work = a.state === 'work' ? Math.min(1, a.head) : 0, pray = a.state === 'pray' && a.speed < 0.2 ? 1 : 0;
        const bend = work * 0.9 + pray * (0.5 + 0.5 * Math.sin(t * 0.4 + a.seed * 3)) * 0.8;
        const hipY = 0.86 + (0.44 - 0.86) * sit + Math.abs(Math.cos(ph)) * 0.025 * Math.min(1, amp) - bend * 0.08;
        [[1, 0], [-1, Math.PI]].forEach(([side, off], k) => {
          const p2 = ph + off; let t1 = 0.48 * amp * Math.sin(p2), t2 = t1 - 1.0 * amp * Math.max(0, Math.cos(p2));
          t1 += (1.5 - t1) * sit; t2 += (0 - t2) * sit; t1 += bend * 0.3; t2 -= bend * 0.2;
          L('legU', side * 0.095, hipY, 0, -t1, 0, 0, 0, 0, 0, 1, 1, 1, k);
          L('legL', side * 0.095, hipY - 0.44 * Math.cos(t1), 0.44 * Math.sin(t1), -t2, 0, 0, 0, 0, 0, 1, 1, 1, k);
        });
        const twist = Math.sin(ph) * 0.06 * amp;
        L('torso', 0, hipY, 0, bend, twist, 0, 0, 0, 0);
        L('vest', 0, hipY, 0, bend, twist, 0, 0, 0, 0, a.vest ? 1 : 0, a.vest ? 1 : 0, a.vest ? 1 : 0);
        const shY = hipY + 0.49 * Math.cos(bend), shZ = 0.49 * Math.sin(bend);
        [[1, Math.PI], [-1, 0]].forEach(([side, off], k) => {
          let u = 0.36 * amp * Math.sin(ph + off) + bend * 0.9 + (work && side > 0 ? Math.sin(t * 2 + a.seed * 9) * 0.5 : 0) + sit * 0.5;
          const l = u + 0.2 + 0.25 * amp + sit * 0.6 + pray * 0.4;
          const sx = side * 0.215, ex = sx + side * 0.29 * Math.sin(0.07), ey = shY - 0.29 * Math.cos(u), ez = shZ + 0.29 * Math.sin(u);
          L('armU', sx, shY, shZ, -u, 0, side * 0.07, 0, 0, 0, 1, 1, 1, k);
          L('armL', ex, ey, ez, -l, 0, side * 0.05, 0, 0, 0, 1, 1, 1, k);
          L('hand', ex, ey - 0.26 * Math.cos(l), ez + 0.26 * Math.sin(l), -l, 0, 0, 0, 0, 0, 1, 1, 1, k);
        });
        const look = Math.sin(t * 0.5 + a.seed * 9) * 0.35 * (a.speed < 0.2 ? 1 : 0.15);
        const nY = hipY + 0.56 * Math.cos(bend), nZ = 0.56 * Math.sin(bend), hb = bend * 0.6;
        L('head', 0, nY, nZ, hb, look, 0, 0, 0, 0);
        const on = (b) => (b ? 1 : 0);
        L('hair', 0, nY, nZ, hb, look, 0, 0, 0, 0, on(!a.female), on(!a.female), on(!a.female));
        L('beard', 0, nY, nZ, hb, look, 0, 0, 0, 0, on(a.beard), on(a.beard), on(a.beard));
        L('cap', 0, nY, nZ, hb, look, 0, 0, 0, 0, on(a.hat), on(a.hat), on(a.hat));
        L('veil', 0, nY, nZ, hb, look * 0.5, 0, 0, 0, 0, on(a.female), on(a.female), on(a.female));
      } else if (def.rig === 'bird') {
        const bat = def.bat, hang = bat && (a.state === 'hang' || a.state === 'fan') && a.perched;
        const wingA = hang ? (a.state === 'fan' ? 0.6 + Math.sin(t * 6 + a.seed * 9) * 0.5 : 1.45) : Math.sin(a.flap) * 0.85 * (a.flapAmp ?? 1) + (a.perched ? 1.3 : 0.05);
        const flip = hang ? Math.PI : 0;
        L('body', 0, 0, 0, flip, 0, 0, 0, 0, 0);
        L('head', 0, hang ? -def.body[1] * 0.4 : def.body[1] * 0.25, hang ? -def.body[2] * 0.5 : def.body[2] * 0.5, flip, 0, 0, 0, 0, 0);
        const fold = a.perched && !hang ? 0.3 : 1; // wings folded along the body when sitting
        const wa = a.perched && !hang ? -0.15 : wingA;
        L('wingL', def.body[0] * 0.4, 0, 0, flip, fold < 1 ? -0.5 : 0, wa * (hang ? -1 : 1), 0, 0, 0, fold, 1, 1);
        L('wingR', -def.body[0] * 0.4, 0, 0, flip, fold < 1 ? 0.5 : 0, -wa * (hang ? -1 : 1), 0, 0, 0, fold, 1, 1);
        if (P.tail) L('tail', 0, 0, -def.body[2] * 0.45, 0.1, 0, 0, 0, 0, 0, 1, 1, 1);
      } else if (def.rig === 'frog') {
        const len = def.len, leap = Math.sin(Math.max(0, a.hop) * Math.PI);
        L('body', 0, len * 0.25, 0, -0.35 - leap * 0.3, 0, 0, 0, 0, 0);
        L('head', 0, len * 0.38, len * 0.45, -0.1 - leap * 0.3, 0, 0, 0, 0, 0);
        for (const side of [-1, 1]) L('leg', side * len * 0.35, len * 0.25, -len * 0.35, -1.9 + leap * 1.6, side * 0.6, side * 0.3, 0, 0, 0, 1, 1, 1, side > 0 ? 1 : 0);
        L('sac', 0, len * 0.18, len * 0.58, 0, 0, 0, 0, 0, 0, a.sac * 1.4 + 0.01, a.sac * 1.2 + 0.01, a.sac * 1.2 + 0.01);
      }
    });
    for (const k in P) { P[k].instanceMatrix.needsUpdate = true; if (recolor && P[k].instanceColor) P[k].instanceColor.needsUpdate = true; }
  }
  setPart(P, name, mat, i, idx) {
    const im = P[name]; if (!im) return; // legs, arms and horns are stored several per animal
    im.setMatrixAt(i * im.userData.multi + (idx || 0), mat || this.zero);
  }
  // pick a creature for the camera to follow, by species
  agentsOf(id) { return this.species[id]?.agents || []; }
  describe(a) {
    const S = this.species[a.id], d = S.data;
    return { name: d?.common_name || a.id, sci: d?.scientific_name || '', state: (a.job && a.onDuty ? a.job.replace('_', ' ') + ', ' : '') + (BEHAVIOUR[a.id]?.LABELS?.[a.state] || STATE_TEXT[a.state] || a.state), source: d?.sources?.[0] || '' };
  }
}
export { SPECIES };
// plug the behaviour modules in as methods
Object.assign(Creatures.prototype, behaviourMethods);
