import * as THREE from 'three';
import { mulberry32, clamp, smoothstep } from './noise.js';
import { CITY, VILLAGE } from './world.js';
import { patchStandard } from './globals.js';
import { sunTimes } from './astro.js';
// each kind of creature's behaviour lives in its own file in js/behaviours/
import { decideHuman, nearHuman, homeFor, sidewalk } from './behaviours/people.js';
import { decide, targetFor } from './behaviours/animals.js';
import { updateGround } from './behaviours/walking.js';
import { updateFrog } from './behaviours/frogs.js';
import { updateBird, integrateBird, flock } from './behaviours/birds.js';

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
  cattle: { rig: 'quad', L: 2.2, Wd: 0.75, H: 0.85, leg: 0.75, head: [0.32, 0.36, 0.55], neck: 0.35, horns: 'short', hump: true, colors: [0xf0ece4, 0x8a5a3a, 0x2a2420, 0xc9a27a, 0x6b4a33, 0xd8cfc0], size: [0.85, 1.1] },
  sheep: { rig: 'quad', L: 1.15, Wd: 0.62, H: 0.62, leg: 0.42, head: [0.2, 0.24, 0.32], neck: 0.18, wool: true, colors: [0xe8e2d0, 0xdcd4bf, 0xf2eee2, 0x8a7a66], size: [0.85, 1.1] },
  goat: { rig: 'quad', L: 1.05, Wd: 0.36, H: 0.48, leg: 0.52, head: [0.17, 0.22, 0.3], neck: 0.28, horns: 'back', beard: true, colors: [0x1e1a18, 0x6b4a33, 0xe8e2d0, 0x8a6a4a, 0x3a2e28], size: [0.85, 1.1] },
  water_buffalo: { rig: 'quad', L: 2.5, Wd: 0.95, H: 0.95, leg: 0.68, head: [0.38, 0.4, 0.62], neck: 0.3, horns: 'curl', colors: [0x1b1b1d, 0x26242a, 0x2e2a2a], size: [0.9, 1.1] },
  markhor: { rig: 'quad', L: 1.35, Wd: 0.42, H: 0.62, leg: 0.72, head: [0.18, 0.24, 0.34], neck: 0.38, horns: 'helix', ruff: true, colors: [0x9a8a76, 0xa89a84, 0x8a7a68], size: [0.9, 1.1] },
  chital: { rig: 'quad', L: 1.3, Wd: 0.4, H: 0.52, leg: 0.8, head: [0.17, 0.2, 0.34], neck: 0.42, horns: 'antler', spots: true, colors: [0xb3632e, 0xa8592a, 0xbe6e35], size: [0.85, 1.1] },
  human: { rig: 'biped', colors: [0xf2efe6, 0xd9d2c0, 0x9aa3a8, 0x6d7f8f, 0x8a6e52, 0x2f3b45, 0x5b6b4a, 0xc7b79a, 0x7b2d3a, 0x2d5a7b, 0xb84a6a], size: [0.88, 1.06] },
  starling: { rig: 'bird', body: [0.07, 0.07, 0.2], span: 0.19, colors: [0x2d3a34, 0x3a3444, 0x33403a], flap: 12, size: [1.15, 1.35] },
  gull: { rig: 'bird', body: [0.13, 0.13, 0.38], span: 0.5, colors: [0xf4f4f4, 0xeaeaea], wingCol: 0xb9c0c8, flap: 3.2, size: [1, 1.15] },
  black_kite: { rig: 'bird', body: [0.15, 0.15, 0.5], span: 0.75, colors: [0x4a3626, 0x5a4230], flap: 2.2, size: [1, 1.15] },
  flying_fox: { rig: 'bird', body: [0.12, 0.12, 0.28], span: 0.65, colors: [0x2a1e18, 0x3a2a1e], wingCol: 0x1a1410, flap: 4, bat: true, size: [0.9, 1.1] },
  indian_bullfrog: { rig: 'frog', len: 0.16, colors: [0x6b7a2a, 0x7a8a30, 0x5a6a26], size: [0.8, 1.2] },
  asian_common_toad: { rig: 'frog', len: 0.08, colors: [0x6a5038, 0x7a5a3e, 0x5a4432], toad: true, size: [0.8, 1.15] },
};
const STATE_TEXT = {
  graze: 'grazing', walk: 'walking', run: 'running', lie: 'lying down, chewing the cud', stand: 'standing and watching', suckle: 'calf suckling its mother',
  wallow: 'wallowing in the river with only eyes and nostrils above water', browse: 'browsing leaves', rear: 'standing on hind legs to reach leaves', climb: 'climbing up rocks',
  rut: 'rut: males locking horns', rest: 'resting', drink: 'drinking at the river', sleep: 'sleeping', alert: 'alert, head up, ears turned', flee: 'running away',
  commute: 'walking along the pavement', shop: 'shopping at the stalls', work: 'working in the field', sit: 'sitting and talking', pray: 'gathering for prayer', home: 'gone home for the night', school: 'at school',
  forage: 'foraging on the ground', roller: 'roller feeding: back birds fly over the front', murmur: 'murmuration before sunset', roost: 'roosting for the night', soar: 'soaring in circles',
  plunge: 'hovering and plunge-diving for food', follow: 'following the ferry for scraps', beachwalk: 'walking on the beach, bobbing the head', swoop: 'swooping down to snatch food',
  hang: 'hanging upside down in the roost tree, wings wrapped', fan: 'fanning its wings and calling at the roost', depart: 'leaving the roost after sunset', fly: 'flying to fruit trees', feed: 'feeding on fruit and nectar',
  hide: 'hiding in cover for the day', wade: 'wading in at the edge of the sea', hop: 'hopping along the bank', chorus: 'calling in the monsoon chorus', shelter: 'sheltering for the day', bugs: 'catching insects under a street lamp',
};

// ---------- body plans: which parts and how they move ----------
function buildRig(sp, def, n, group) {
  const mat = (c, o = {}) => patchStandard(new THREE.MeshStandardMaterial({ color: c, roughness: o.rough ?? 0.85, side: o.side ?? THREE.FrontSide }), { rim: 1, sss: o.sss ?? 0.15 });
  const parts = {};
  const multOf = (name) => name === 'leg' ? (def.rig === 'quad' ? 4 : 2) : (name === 'arm' || name === 'horn') ? 2 : 1;
  const add = (name, geo, m, color) => { const k = multOf(name); const im = new THREE.InstancedMesh(geo, m, n * k); im.userData.multi = k; im.frustumCulled = false; im.castShadow = def.rig === 'quad' || def.rig === 'biped'; im.layers.set(1); if (color) im.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(n * k * 3).fill(1), 3); group.add(im); parts[name] = im; };
  if (def.rig === 'quad') {
    add('body', def.wool ? ellipsoid(def.Wd, def.H, def.L, 2) : ellipsoid(def.Wd, def.H, def.L, 1), mat(0xffffff), true);
    add('head', ellipsoid(...def.head, 1), mat(0xffffff), true);
    add('neck', ellipsoid(def.head[0] * 0.9, def.head[1] * 0.9, def.neck + 0.2, 0), mat(0xffffff), true);
    add('leg', legGeo(def.leg, def.L * 0.045), mat(0xffffff), true);
    add('tail', legGeo(def.L * 0.3, 0.025), mat(0xffffff), true);
    if (def.horns) {
      let hg;
      if (def.horns === 'helix') hg = helixHorn(0.75, 2.2, 0.07, 0.035);
      else if (def.horns === 'curl') hg = curvedHorn(0.6, 2.4, 0.05);
      else if (def.horns === 'back') hg = curvedHorn(0.28, 1.6, 0.025);
      else if (def.horns === 'antler') { const a = legGeo(0.55, 0.02); a.rotateX(Math.PI); const b = legGeo(0.25, 0.015); b.rotateZ(0.6); b.rotateX(Math.PI); b.translate(0, 0.3, 0); const c = legGeo(0.2, 0.015); c.rotateX(Math.PI - 0.7); c.translate(0, 0.12, 0); hg = mergeSimple([a, b, c]); }
      else hg = curvedHorn(0.18, 1.2, 0.03);
      add('horn', hg, mat(def.horns === 'antler' ? 0x8a7050 : 0xd8cbb0), false);
    }
    if (def.hump) add('hump', ellipsoid(def.Wd * 0.5, def.H * 0.45, def.L * 0.18, 1), mat(0xffffff), true);
    if (def.ruff) add('ruff', ellipsoid(def.Wd * 0.8, def.H * 0.9, def.neck + 0.25, 1), mat(0xe8e0d0), false);
    if (def.beard) add('beard', ellipsoid(0.06, 0.16, 0.06, 0), mat(0x2a2420), false);
  } else if (def.rig === 'biped') {
    const legG = new THREE.CylinderGeometry(0.075, 0.1, 0.8, 6); legG.translate(0, -0.4, 0);
    add('leg', legG, mat(0xffffff, { sss: 0 }), true);
    const kam = new THREE.CylinderGeometry(0.19, 0.25, 0.95, 8); kam.translate(0, -0.25, 0); // long kameez to the knees
    add('torso', kam, mat(0xffffff, { sss: 0 }), true);
    const armG = new THREE.CylinderGeometry(0.05, 0.055, 0.62, 5); armG.translate(0, -0.31, 0);
    add('arm', armG, mat(0xffffff, { sss: 0 }), true);
    add('head', ellipsoid(0.2, 0.24, 0.22, 1), mat(0xffffff, { sss: 0.6 }), true);
    const pakol = new THREE.CylinderGeometry(0.13, 0.13, 0.1, 10); pakol.translate(0, 0.13, 0);
    add('hat', pakol, mat(0xffffff), true);
    const shawl = ellipsoid(0.34, 0.5, 0.3, 1); shawl.translate(0, -0.05, -0.02);
    add('shawl', shawl, mat(0xffffff, { sss: 0.3 }), true);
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
    const counts = { cattle: 16, sheep: 28, goat: 18, water_buffalo: 10, markhor: 14, chital: 22, human: Math.floor(160 * c), starling: Math.floor(260 * c), gull: 30, black_kite: 8, flying_fox: 40, indian_bullfrog: 22, asian_common_toad: 18 };
    for (const id in counts) {
      const def = SPECIES[id], n = counts[id];
      const S = { id, def, n, agents: [], parts: buildRig(id, def, n, this.group), data: this.beh[id] };
      for (let i = 0; i < n; i++) S.agents.push(this.spawn(id, def, i, S));
      S.agents.forEach((a, i) => this.colorAgent(S, a, i));
      this.species[id] = S;
    }
    this.m = new THREE.Matrix4(); this.m2 = new THREE.Matrix4(); this.q = new THREE.Quaternion(); this.q2 = new THREE.Quaternion(); this.e = new THREE.Euler();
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
        a.role = roles[i % roles.length];
        a.walk = rnd(r, 1.1, 1.65) * (a.role === 'commuter' ? 1.05 : 1); // preferred walking speed range 1.1-1.65 m/s
        if (r() < 0.12) { a.size *= 0.7; a.child = true; }
        a.female = r() < 0.4;
        a.skin = new THREE.Color().setHSL(0.07, 0.35 + r() * 0.2, 0.42 + r() * 0.2);
        a.hat = !a.female && r() < 0.45; a.hatCol = pick(r, [0xd9c9a8, 0x8a7a64, 0x5a4a3a, 0xf0e8d8, 0x2a2a2a]);
        a.shawlCol = pick(r, [0xb83a5a, 0x3a5ab8, 0xe0a030, 0x2a7a5a, 0x6a2a7a, 0xf0e0d0, 0x1a1a1a]);
        a.sleepAt = 22.5 + r() * 2 + a.offset; a.wakeAt = 5.5 + r() * 2 + a.offset;
        p = this.homeFor(a); a.home = p.slice();
        break;
      }
      case 'starling': { p = this.sample('farm'); a.alt = 0; break; }
      case 'gull': { p = [rnd(r, -150, 340), rnd(r, 240, 380)]; a.alt = rnd(r, 8, 30); break; }
      case 'black_kite': { p = [rnd(r, 140, 300), rnd(r, -20, 180)]; a.alt = rnd(r, 40, 90); a.cx = p[0]; a.cz = p[1]; break; }
      case 'flying_fox': { const t = this.roostTree(); p = [t[0] + (r() - 0.5) * 6, t[1] + (r() - 0.5) * 6]; a.roost = p.slice(); a.departDelay = rnd(r, 20, 30) / 60 + r() * 0.5; break; }
      case 'indian_bullfrog': { const rp = this.riverPoint(0.45, 0.85, false); p = [rp[0], rp[1]]; a.bank = p.slice(); break; }
      case 'asian_common_toad': { const L = pick(r, this.ctx.village.lamps); p = [L[0] + (r() - 0.5) * 6, L[1] + (r() - 0.5) * 6]; a.lamp = L; break; }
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
      const cloth = new THREE.Color(a.color);
      set('torso', cloth); set('leg', cloth.clone().multiplyScalar(0.92)); set('arm', cloth); set('head', a.skin);
      set('hat', new THREE.Color(a.hatCol)); set('shawl', new THREE.Color(a.female ? a.shawlCol : 0x8a7a64));
    } else if (S.def.rig === 'quad') {
      for (const k of ['body', 'neck', 'tail', 'hump']) set(k, c);
      set('head', a.calf ? c : c.clone().multiplyScalar(0.9 + (S.id === 'sheep' && a.seed > 0.6 ? -0.6 : 0)));
      set('leg', c.clone().multiplyScalar(S.id === 'sheep' ? 0.6 : 0.8));
    } else for (const k in P) set(k, c);
  }
  // ---------- environment for decisions ----------
  env(app) {
    const L = app.local, sm = app.sm, wx = app.wx || { temp: 20, rain: 0 };
    if (this.sunCache.doy !== L.doy) { this.sunCache = { doy: L.doy, ...sunTimes(L.year, L.doy) }; }
    const h = L.hour, rise = this.sunCache.rise ?? 6, set = this.sunCache.set ?? 18;
    return { h, rise, set, sunEl: sm.sun.el, day: sm.sun.el > 0, temp: wx.temp, rain: wx.rain, month: L.month, monsoon: L.month >= 5 && L.month <= 8,
      winter: L.month >= 10 || L.month <= 2, toSet: set - h, sinceSet: h - set, toRise: (rise - h + 24) % 24, friday: new Date(app.state.simUtc + 5 * 3600000).getUTCDay() === 5 };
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
  }
  freeTarget(a, t) { return this.col ? this.col.nearestFree(t[0], t[1], a.rad || 0.3, 10) : t; }
  // ---------- update ----------
  update(dt, app) {
    const E = this.env(app);
    const bdt = dt * (app.state.timeMode === 'play' ? app.state.speed : 1);
    this.E = E;
    for (const id in this.species) {
      const S = this.species[id];
      const rig = S.def.rig;
      for (const a of S.agents) {
        if (rig === 'bird') this.updateBird(S, a, dt, bdt, E);
        else if (rig === 'frog') this.updateFrog(S, a, dt, bdt, E);
        else this.updateGround(S, a, dt, bdt, E);
      }
      this.render(S);
    }
    // keep walkers from standing inside one another (every other frame is enough)
    if (this.crowd && (this.frameN = (this.frameN || 0) + 1) % 2 === 0) this.crowd.separate(this.walkers, this.col);
  }
  render(S) {
    const { m, m2, q, q2, e, v, s } = this; const P = S.parts, def = S.def;
    const t = this.app.G.uTime.value;
    S.agents.forEach((a, i) => {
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
      if (def.rig === 'quad') {
        const legH = def.leg * (1 - a.lie * 0.75), bodyY = legH + def.H * 0.4 - a.lie * def.H * 0.12;
        const pitch = -a.rear * 0.9;
        const swing = Math.sin(a.phase) * 0.5 * Math.min(1, a.speed);
        L('body', 0, bodyY, 0, pitch, 0, a.lie * 0.08, 0, 0, 0);
        if (P.hump) L('hump', 0, bodyY + def.H * 0.45, def.L * 0.25, pitch, 0, 0, 0, 0, 0);
        const neckBase = [0, bodyY + def.H * 0.25, def.L * 0.42];
        const nd = a.head * 1.1 - 0.35 + (a.state === 'alert' ? -0.4 : 0) + a.rut * 0.1;
        L('neck', neckBase[0], neckBase[1] - a.rear * def.L * 0.35, neckBase[2] - a.rear * def.L * 0.1, nd + pitch, 0, 0, 0, 0, def.neck * 0.5);
        const hx = 0, hy = neckBase[1] - a.rear * def.L * 0.35 - Math.sin(nd + pitch) * def.neck, hz = neckBase[2] + Math.cos(nd + pitch) * def.neck;
        const headYaw = Math.sin(t * 0.3 + a.seed * 20) * 0.25 * (1 - a.head);
        L('head', hx, hy, hz, nd * 0.6 + pitch, headYaw, 0, 0, 0, def.head[2] * 0.35);
        if (P.horn) {
          const hs = S.id === 'markhor' ? (a.male ? 1.6 : 0.4) : S.id === 'chital' ? (a.male ? 1 : 0) : a.calf ? 0 : 1;
          for (const side of [-1, 1]) L('horn', hx + side * def.head[0] * 0.3, hy + def.head[1] * 0.35, hz, nd * 0.6 + pitch - 0.3, headYaw + side * 0.35, side * 0.3, 0, 0, 0, side * hs, hs, hs, side > 0 ? 1 : 0);
        }
        if (P.ruff) L('ruff', neckBase[0], neckBase[1] - 0.1, neckBase[2], nd + pitch, 0, 0, 0, 0, def.neck * 0.4, a.male ? 1 : 0.0, a.male ? 1 : 0, a.male ? 1 : 0);
        if (P.beard) L('beard', hx, hy - def.head[1] * 0.5, hz + def.head[2] * 0.3, 0, 0, 0, 0, 0, 0);
        L('tail', 0, bodyY + def.H * 0.2, -def.L * 0.48, 0.4 + Math.sin(t * 2 + a.seed * 30) * 0.2, Math.sin(t * 3.1 + a.seed * 10) * 0.4, 0, 0, 0, 0);
        const lx = def.Wd * 0.28, lz = def.L * 0.28;
        const fold = a.lie * 1.4;
        const top = legH + def.H * 0.22, ls = top / def.leg * (1 - a.lie * 0.45);
        L('leg', lx, top, lz - a.rear * def.L * 0.2, swing - fold - a.rear * 0.6, 0, 0, 0, 0, 0, 1, ls, 1, 0);
        L('leg', -lx, top, lz - a.rear * def.L * 0.2, -swing - fold - a.rear * 0.6, 0, 0, 0, 0, 0, 1, ls, 1, 1);
        L('leg', lx, top, -lz, -swing + fold * 0.8, 0, 0, 0, 0, 0, 1, ls, 1, 2);
        L('leg', -lx, top, -lz, swing + fold * 0.8, 0, 0, 0, 0, 0, 1, ls, 1, 3);
      } else if (def.rig === 'biped') {
        const swing = Math.sin(a.phase) * 0.55 * Math.min(1, a.speed / 1.2);
        const sit = a.lie, work = a.state === 'work' ? Math.min(1, a.head) : 0, pray = a.state === 'pray' && a.speed < 0.2 ? 1 : 0;
        const hip = 0.85 - sit * 0.4;
        const bend = work * 0.9 + pray * (0.5 + 0.5 * Math.sin(t * 0.4 + a.seed * 3)) * 0.8;
        L('leg', 0.1, hip, 0, swing - sit * 1.4, 0, 0, 0, 0, 0, 1, 1, 1, 0);
        L('leg', -0.1, hip, 0, -swing - sit * 1.4, 0, 0, 0, 0, 0, 1, 1, 1, 1);
        L('torso', 0, hip + 0.62, 0, bend, 0, 0, 0, 0, 0);
        const sh = [0, hip + 0.62 + 0.0, 0];
        const chestY = hip + 0.62 + Math.cos(bend) * 0.0;
        L('arm', 0.24, chestY, Math.sin(bend) * 0.0, -swing * 0.8 + bend * 0.8 + (work ? Math.sin(t * 2 + a.seed * 9) * 0.4 : 0), 0, -0.08, 0, 0, 0, 1, 1, 1, 0);
        L('arm', -0.24, chestY, 0, swing * 0.8 + bend * 0.8, 0, 0.08, 0, 0, 0, 1, 1, 1, 1);
        const hy = chestY + Math.cos(bend) * 0.2, hz = Math.sin(bend) * 0.2;
        L('head', 0, hy, hz, bend * 0.5, Math.sin(t * 0.5 + a.seed * 9) * 0.3 * (a.speed < 0.2 ? 1 : 0.2), 0, 0, 0.12, 0);
        L('hat', 0, hy + 0.06, hz, bend * 0.5, 0, 0, 0, 0.12, 0, a.hat ? 1 : 0, a.hat ? 1 : 0, a.hat ? 1 : 0);
        L('shawl', 0, chestY + 0.05, 0, bend, 0, 0, 0, 0, 0, a.female ? 1 : 0.0, a.female ? 1 : 0, a.female ? 1 : 0);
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
    for (const k in P) { P[k].instanceMatrix.needsUpdate = true; if (P[k].instanceColor) P[k].instanceColor.needsUpdate = true; }
  }
  setPart(P, name, mat, i, idx) {
    const im = P[name]; if (!im) return; // legs, arms and horns are stored several per animal
    im.setMatrixAt(i * im.userData.multi + (idx || 0), mat || this.zero);
  }
  // pick a creature for the camera to follow, by species
  agentsOf(id) { return this.species[id]?.agents || []; }
  describe(a) {
    const S = this.species[a.id], d = S.data;
    return { name: d?.common_name || a.id, sci: d?.scientific_name || '', state: STATE_TEXT[a.state] || a.state, source: d?.sources?.[0] || '' };
  }
}
export { SPECIES };
// plug the behaviour modules in as methods
Object.assign(Creatures.prototype, { decideHuman, nearHuman, homeFor, sidewalk, decide, targetFor, updateGround, updateFrog, updateBird, integrateBird, flock });
