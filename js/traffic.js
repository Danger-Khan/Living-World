import { CAPS } from './caps.js';
import * as THREE from 'three';
import { mulberry32 } from './noise.js';
import { CITY } from './world.js';
import { patchStandard } from './globals.js';
import { VEHICLES, loadVehicle } from './polyfork.js';
import { followTraffic } from './behaviours/vehicles.js';
import * as car from './behaviours/car.js';
import * as taxi from './behaviours/taxi.js';
import * as rickshaw from './behaviours/rickshaw.js';
import * as bus from './behaviours/bus.js';
import * as truck from './behaviours/truck.js';

// Cars, yellow taxis, auto-rickshaws and painted buses. Pakistan drives on the left,
// so every vehicle keeps to the left lane of its road.
// size and speed of each kind of vehicle, from its own file in js/behaviours/
const asType = (K) => ({ L: K.LENGTH_M, Wd: K.WIDTH_M, H: K.HEIGHT_M, cab: K.CABIN_M, speed: K.SPEED_MS });
const TYPES = { car: asType(car.SETTINGS), taxi: asType(taxi.SETTINGS), rickshaw: asType(rickshaw.SETTINGS), bus: asType(bus.SETTINGS), truck: asType(truck.SETTINGS) };
export class Traffic {
  constructor(W, Q, seed, city, app) {
    this.W = W; this.city = city; const r = mulberry32(seed * 3 + 77); this.r = r;
    this.group = new THREE.Group(); this.group.name = 'traffic';
    // intersections on land
    this.nodes = new Map();
    for (let i = 0; i <= CITY.nx; i++) for (let j = 0; j <= CITY.nz; j++) {
      const x = CITY.x0 + i * CITY.cell, z = CITY.z0 + j * CITY.cell;
      const inner = city.osm && i > 0 && i < CITY.nx && j > 0 && j < 6; // real streets take over the inner grid
      if (W.land(x, z) > 8 && x < 320 && !inner) this.nodes.set(i + ',' + j, { i, j, x, z });
    }
    this.nb = (n) => [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([a, b]) => this.nodes.get((n.i + a) + ',' + (n.j + b))).filter(Boolean);
    const N = Math.floor(70 * Q.crowd);
    const list = [...this.nodes.values()];
    const bodyColors = [0xf2f2f2, 0x1c1c1c, 0x9aa0a6, 0xb03030, 0x2a4f8a, 0xc8c8c8, 0x5a5a5a, 0x7a1f1f];
    this.cars = [];
    for (let k = 0; k < N; k++) {
      const q = r();
      const type = q < 0.45 ? 'car' : q < 0.65 ? 'taxi' : q < 0.9 ? 'rickshaw' : 'bus';
      const T = TYPES[type];
      const a = list[Math.floor(r() * list.length)], nbs = this.nb(a); if (!nbs.length) continue;
      const car = { type, T, a, b: nbs[Math.floor(r() * nbs.length)], s: r(), v: T.speed[0] + r() * (T.speed[1] - T.speed[0]), mode: 'grid',
        color: new THREE.Color(type === 'taxi' ? 0xf2c200 : type === 'rickshaw' ? (r() < 0.5 ? 0x1f7a3a : 0x202020) : type === 'bus' ? new THREE.Color().setHSL(r(), 0.8, 0.5) : bodyColors[Math.floor(r() * bodyColors.length)]),
        pos: new THREE.Vector3(), yaw: 0, nightOff: r() };
      this.cars.push(car);
    }
    // vehicles on the flyover and on the roads to the village
    const fo = app.flyover;
    if (fo) for (let k = 0; k < Math.floor(12 * Q.crowd); k++) this.cars.push({ type: 'car', T: TYPES.car, mode: 'fly', dir: k % 2 ? 1 : -1, s: r(), v: 14 + r() * 5, color: new THREE.Color(bodyColors[k % bodyColors.length]), pos: new THREE.Vector3(), yaw: 0, nightOff: r() });
    // vehicles on the real streets: more on the wide ones, rickshaws and bikes-sized cars on the narrow lanes
    if (city.osm) for (const rd of city.osm.drive) {
      const len = rd.pts.length * 3, n = Math.max(1, Math.round(len / (rd.w >= 7 ? 45 : 90) * Q.crowd));
      for (let k = 0; k < n; k++) {
        const type = rd.w < 6 ? 'rickshaw' : (k % 4 === 0 ? 'taxi' : k % 4 === 1 ? 'rickshaw' : k % 7 === 2 ? 'bus' : 'car');
        this.cars.push({ type, T: TYPES[type], mode: 'road', road: rd.pts, lane: Math.max(1.15, rd.w / 4), dir: k % 2 ? 1 : -1, s: r(), v: TYPES[type].speed[0] * (rd.w < 6 ? 0.6 : 0.9), color: new THREE.Color(type === 'taxi' ? 0xf2c200 : type === 'rickshaw' ? 0x1f7a3a : type === 'bus' ? new THREE.Color().setHSL(r(), 0.8, 0.5) : bodyColors[Math.floor(r() * bodyColors.length)]), pos: new THREE.Vector3(), yaw: 0, nightOff: r() });
      }
    }
    for (const road of app.outerRoads) for (let k = 0; k < Math.floor(5 * Q.crowd); k++) {
      const type = k % 4 === 3 ? 'truck' : k % 3 === 0 ? 'rickshaw' : k % 3 === 1 ? 'car' : 'bus';
      this.cars.push({ type, T: TYPES[type], mode: 'road', road, dir: k % 2 ? 1 : -1, s: r(), v: TYPES[type].speed[0] + 2, color: new THREE.Color(type === 'rickshaw' ? 0x1f7a3a : type === 'bus' ? new THREE.Color().setHSL(r(), 0.8, 0.5) : type === 'truck' ? new THREE.Color().setHSL(0.02 + r() * 0.1, 0.7, 0.45) : 0xe0e0e0), pos: new THREE.Vector3(), yaw: 0, nightOff: r() });
    }
    this.fo = fo;
    { // keep to the caps in caps.js, spreading the kept vehicles over the roads
      const left = { ...CAPS.vehicles }, kind = (c) => (c.type === 'taxi' ? 'car' : c.type);
      left.rickshaw -= app.props?.parkedRickshaws || 0; // the ones waiting in the village bazaar count too
      if (app.newland) left.truck -= 1; // the truck yard's working truck counts too
      if (app.newland) left.car -= 1; // and the hospital's ambulance, with the cars
      if (app.campusBus) left.bus -= 1; // the school campus bus counts as one of the buses
      const order = this.cars.map((c, i) => [((i * 2654435761) >>> 0) % 1000, c]).sort((a, b) => a[0] - b[0]).map((x) => x[1]);
      this.cars = order.filter((c) => (left[kind(c)] ?? 0) > 0 && left[kind(c)]-- > 0);
    }
    const n = this.cars.length;
    const mk = (geo, mat) => { const m = new THREE.InstancedMesh(geo, mat, n); m.layers.set(1); m.castShadow = true; this.group.add(m); m.frustumCulled = false; return m; };
    const paint = patchStandard(new THREE.MeshStandardMaterial({ roughness: 0.35, metalness: 0.3 }), {});
    this.body = mk(new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), paint);
    this.cab = mk(new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), new THREE.MeshStandardMaterial({ color: 0x14181c, roughness: 0.15, metalness: 0.6 }));
    this.head = mk(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ color: 0x333333, emissive: 0xfff4d6, emissiveIntensity: 0.3 }));
    this.tail = mk(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ color: 0x330000, emissive: 0xff1a1a, emissiveIntensity: 0.3 }));
    this.cars.forEach((c, i) => { this.body.setColorAt(i, c.color); if (c.type === 'rickshaw') this.cab.setColorAt(i, c.color.clone().multiplyScalar(0.3)); else this.cab.setColorAt(i, new THREE.Color(1, 1, 1)); });
    this.m = new THREE.Matrix4(); this.q = new THREE.Quaternion(); this.v3 = new THREE.Vector3(); this.s3 = new THREE.Vector3(); this.e = new THREE.Euler();
    // swap in the Polyfork car, taxi and bus models when they arrive; until then (or if they can't load) the boxes stay
    this.models = {}; this.modelTris = 0;
    if (!new URLSearchParams(location.search).has('nomodels')) for (const [type, slug] of Object.entries(VEHICLES)) {
      const ids = this.cars.map((c, i) => (c.type === type ? i : -1)).filter((i) => i >= 0); if (!ids.length) continue;
      loadVehicle(slug, TYPES[type].L).then(({ geo, tris }) => {
        const mat = patchStandard(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.45, metalness: 0.25 }), {});
        const im = new THREE.InstancedMesh(geo, mat, ids.length); im.castShadow = true; im.frustumCulled = false; im.layers.set(1);
        this.group.add(im); this.models[type] = { im, ids }; this.modelTris += tris * ids.length;
      }).catch((e) => console.info('Polyfork ' + type + ' not loaded, keeping the simple one:', e.message));
    }
  }
  place(c, i, show) {
    const { m, q, s3, e } = this; const T = c.T;
    const hide = !show;
    e.set(0, c.yaw, 0); q.setFromEuler(e);
    const set = (mesh, ox, oy, oz, sx, sy, sz) => {
      if (hide) { m.makeScale(0, 0, 0); mesh.setMatrixAt(i, m); return; }
      const off = this.v3.set(ox, oy, oz).applyQuaternion(q).add(c.pos);
      m.compose(off, q, s3.set(sx, sy, sz)); mesh.setMatrixAt(i, m);
    };
    const bus = c.type === 'bus';
    set(this.body, 0, 0.35, 0, T.Wd, T.H, T.L);
    set(this.cab, 0, 0.35 + T.H - (bus ? 0.4 : 0), c.type === 'rickshaw' ? -0.2 : -0.2, T.cab[2], T.cab[1], T.cab[0]);
    set(this.head, 0, 0.75, T.L / 2, T.Wd * 0.8, 0.18, 0.08);
    set(this.tail, 0, 0.75, -T.L / 2, T.Wd * 0.8, 0.15, 0.06);
  }
  update(dt, app) {
    const night = app.G.uNight.value, hour = app.local ? app.local.hour : 12;
    // fewer vehicles late at night, more in rush hours
    const busy = hour < 5 ? 0.2 : hour < 7 ? 0.5 : hour < 22 ? 1 : 0.45;
    const rainSlow = 1 - 0.25 * (app.wx ? app.wx.rain : 0);
    const G0 = this.city.G0;
    followTraffic(this.cars, busy, dt, this);
    this.cars.forEach((c, i) => {
      const show = c.nightOff < busy;
      if (c.mode === 'grid') {
        const dx = c.b.x - c.a.x, dz = c.b.z - c.a.z, len = Math.hypot(dx, dz);
        const near = Math.min(c.s * len, (1 - c.s) * len);
        const v = c.v * rainSlow * (near < 8 ? 0.55 + near / 18 : 1) * c.brake;
        c.s += v * dt / len;
        if (c.s >= 1) {
          const nbs = this.nb(c.b).filter((n) => n !== c.a);
          const next = nbs.length ? nbs[Math.floor(this.r() * nbs.length)] : c.a;
          c.a = c.b; c.b = next; c.s = 0;
        }
        const ux = dx / len, uz = dz / len;
        // left-hand traffic: lane on the left of the direction of travel
        const lx = uz, lz = -ux;
        c.pos.set(c.a.x + dx * c.s + lx * 2.3, G0 + 0.02, c.a.z + dz * c.s + lz * 2.3);
        c.yaw = Math.atan2(ux, uz);
      } else if (c.mode === 'fly') {
        const fo = this.fo, len = fo.x1 - fo.x0;
        c.s += c.v * rainSlow * c.brake * dt / len; if (c.s > 1) c.s -= 1;
        const x = c.dir > 0 ? fo.x0 + c.s * len : fo.x1 - c.s * len;
        c.pos.set(x, fo.y(x) + 1.05, fo.z + (c.dir > 0 ? -2.4 : 2.4));
        c.yaw = c.dir > 0 ? Math.PI / 2 : -Math.PI / 2;
      } else {
        const R = c.road, n = R.length - 1;
        // wait at a level crossing while its barriers are down
        const hold = app.crossings && c.pos.lengthSq() > 0 && app.crossings.stopsAt(c.pos.x, c.pos.z, Math.sin(c.yaw), Math.cos(c.yaw));
        if (!hold) c.s += c.v * rainSlow * c.brake * dt / (n * 3);
        if (c.s > 1) { c.s = 0; c.dir = -c.dir; } // turn round at the end of the street
        const f = (c.dir > 0 ? c.s : 1 - c.s) * n, k = Math.min(n - 1, Math.floor(f)), u = f - k;
        const a = R[k], b = R[k + 1];
        const x = a[0] + (b[0] - a[0]) * u, y = a[1] + (b[1] - a[1]) * u, z = a[2] + (b[2] - a[2]) * u;
        // keep left: the lane is on the left of the direction of travel
        let ux = (b[0] - a[0]) * c.dir, uz = (b[2] - a[2]) * c.dir; const L = Math.hypot(ux, uz) || 1; ux /= L; uz /= L;
        const lane = c.lane ?? 2.2;
        c.pos.set(x + uz * lane, y + 0.02, z - ux * lane);
        c.yaw = Math.atan2(ux, uz);
      }
      this.place(c, i, show);
    });
    for (const type in this.models) {
      const M = this.models[type];
      M.ids.forEach((ci, k) => {
        const c = this.cars[ci];
        const near = c.pos.distanceToSquared((app.camD || app.camera).position) < 220 * 220;
        if (c.nightOff >= busy || !near) this.m.makeScale(0, 0, 0); else { this.e.set(0, c.yaw, 0); this.q.setFromEuler(this.e); this.m.compose(c.pos, this.q, this.s3.set(1, 1, 1)); }
        M.im.setMatrixAt(k, this.m);
        if (near) { this.m.makeScale(0, 0, 0); this.body.setMatrixAt(ci, this.m); this.cab.setMatrixAt(ci, this.m); } // near: the model replaces the box
      });
      M.im.instanceMatrix.needsUpdate = true;
    }
    for (const m of [this.body, this.cab, this.head, this.tail]) m.instanceMatrix.needsUpdate = true;
    this.head.material.emissiveIntensity = 0.3 + night * 6; this.tail.material.emissiveIntensity = 0.3 + night * 4;
  }
}
