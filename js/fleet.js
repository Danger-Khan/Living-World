import { CAPS } from './caps.js';
import * as FISHING from './behaviours/fishing_boat.js';
import * as CARGO from './behaviours/cargo_ship.js';
import { SETTINGS as ISLANDS } from './islands.js';
import * as DOLPHIN from './behaviours/dolphin.js';
import * as HELI from './behaviours/helicopter.js';
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// Boats, ships and helicopters made from the OpenSCAD models.
// Every boat sails its own lane: a closed, wandering loop on open water (checked against the
// coast so no hull ever runs aground), at a speed that suits it, rising and rolling on the swell.
// The cargo ship lies alongside the port. Old boats are pulled up on the beach. One helicopter
// stands on a helipad on the hospital roof; another flies a slow loop over the city with its main
// and tail rotors turning.

function mulberry(a) { return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

// a wandering loop round (cx, cz): radius varies from point to point, smoothed by a closed curve
function lane(cx, cz, rx, rz, r, ok, pts = 9) {
  const way = [];
  for (let i = 0; i < pts; i++) {
    const a = i / pts * Math.PI * 2 + (r() - 0.5) * 0.35, k = 0.7 + r() * 0.6;
    let x = cx + Math.cos(a) * rx * k, z = cz + Math.sin(a) * rz * k;
    for (let t = 0; t < 40 && !ok(x, z); t++) z += 6;               // push out to open water
    way.push(new THREE.Vector3(x, 0, z));
  }
  const c = new THREE.CatmullRomCurve3(way, true, 'centripetal');
  const L = c.getLength(), P = c.getSpacedPoints(Math.max(32, Math.ceil(L / 2)));
  return { L, P };
}
const along = (ln, s) => { const n = ln.P.length - 1, f = (((s % ln.L) + ln.L) % ln.L) / ln.L * n, i = Math.floor(f), u = f - i, a = ln.P[i], b = ln.P[Math.min(i + 1, n)];
  return { x: a.x + (b.x - a.x) * u, z: a.z + (b.z - a.z) * u, dx: b.x - a.x, dz: b.z - a.z }; };

// split a model's triangles in two by a test on all three corners (for the rotors)
function split(geo, pred) {
  const g = geo.index ? geo.toNonIndexed() : geo, names = Object.keys(g.attributes), A = [], B = [];
  const p = g.attributes.position;
  for (let t = 0; t < p.count; t += 3) (pred(p, t) && pred(p, t + 1) && pred(p, t + 2) ? A : B).push(t);
  const make = (list) => { const out = new THREE.BufferGeometry(); for (const nm of names) { const src = g.attributes[nm], sz = src.itemSize, arr = new src.array.constructor(list.length * 3 * sz); list.forEach((t, k) => arr.set(src.array.subarray(t * sz, (t + 3) * sz), k * 3 * sz)); out.setAttribute(nm, new THREE.BufferAttribute(arr, sz, src.normalized)); } out.computeBoundingSphere(); return out; };
  return [make(A), make(B)];
}

export function buildFleet(W, geos, mat, { city, beach, props, seed = 7, rail, hospitalPad = null }) {
  const group = new THREE.Group(); group.name = 'fleet';
  const r = mulberry(seed * 31 + 5), movers = [];
  const deep = (m) => (x, z) => W.land(x, z) < -m && W.land(x + 12, z) < -m && W.land(x - 12, z) < -m && W.land(x, z - 12) < -m;
  const add = (name, opts) => { if (!geos[name]) return null; const m = new THREE.Mesh(geos[name], mat); m.castShadow = true; m.receiveShadow = true; group.add(m); return m; };
  const sail = (name, cx, cz, rx, rz, speed, margin, bob, sink = 0) => {
    const m = add(name); if (!m) return;
    const ln = lane(cx, cz, rx, rz, r, deep(margin));
    movers.push({ m, ln, s: r() * ln.L, speed: speed * (0.85 + r() * 0.3), bob, ph: r() * 6, sink });
  };
  // fishing boats and Gwadar dhows working the inshore water, sailboats, a tug by the port
  // small boats, as many as caps.js allows, in this order of choice
  const P = city.places?.port;
  // Imaad's fishing boats, each on its own patch of water (caps.js: 5)
  const grounds = [[-240, 320], [-90, 350], [40, 320], [170, 345], [-300, 370], [100, 380]];
  const FB = FISHING.SETTINGS, PM = FB.PATCH_M;
  for (let k = 0; k < Math.min(CAPS.smallShips, grounds.length); k++) sail('fishing_boat', grounds[k][0] + r() * 40, grounds[k][1] + r() * 20, PM[0][0] + r() * (PM[0][1] - PM[0][0]), PM[1][0] + r() * (PM[1][1] - PM[1][0]), FB.SPEED_MS, FB.KEEP_OFF_SHORE_M, FB.BOB_M, FB.SINK_M);

  // the one large ship (Imaad's coaster) sails a loop between the port and the city island, by the
  // world clock, and the cranes at each end lift its 30 containers off and 30 new ones on
  // (timetable and crane work: js/behaviours/cargo_ship.js). Its red hull is under water.
  let cargo = null;
  if (CAPS.largeShips > 0 && geos.cargo_ship && P) cargo = cargoLoop(W, geos.cargo_ship, mat, P, city, group, deep);
  if (cargo) movers.push(cargo.mover);
  // old boats pulled up on the sand, tilted on their keels
  if (beach?.boats?.length && geos.beached_boat) {
    const im = new THREE.InstancedMesh(geos.beached_boat, mat, beach.boats.length), m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
    beach.boats.forEach((b, i) => { e.set(0, b.ry, 0.12); q.setFromEuler(e); im.setMatrixAt(i, m4.compose(new THREE.Vector3(b.x, b.y - 0.05, b.z), q, new THREE.Vector3(1, 1, 1))); });
    im.castShadow = im.receiveShadow = true; group.add(im);
  }
  // a pod of bottlenose dolphins (Imaad's model) offshore from the beach: they swim just under
  // the surface together and leap in arcs now and then
  const pod = [];
  if (geos.dolphin) {
    const ND = Math.min(CAPS.dolphins, CAPS.fish), im = new THREE.InstancedMesh(geos.dolphin, mat, ND), DK = DOLPHIN.SETTINGS, ln = lane(DK.WATER.x, DK.WATER.z, DK.WATER.rx, DK.WATER.rz, r, deep(8));
    for (let k = 0; k < ND; k++) pod.push({ off: k * DK.SPACING_M[0] + r() * (DK.SPACING_M[1] - DK.SPACING_M[0]), side: (r() - 0.5) * DK.SPREAD_M, leap: 0, next: DK.FIRST_LEAP_S[0] + r() * (DK.FIRST_LEAP_S[1] - DK.FIRST_LEAP_S[0]) });
    im.castShadow = true; im.frustumCulled = false; group.add(im);
    pod.im = im; pod.ln = ln; pod.s = 0;
  }
  // Imaad's star containers, stacked on top of some of the port's container stacks
  if (geos.star_container && city.containers?.length) {
    const top = new Map(); for (const c of city.containers) { const k = c.x.toFixed(1) + ',' + c.z.toFixed(1); if (!top.has(k) || top.get(k).y < c.y) top.set(k, c); }
    const spots = [...top.values()].filter((_, i) => i % 3 === 1);
    const im = new THREE.InstancedMesh(geos.star_container, mat, spots.length), m4 = new THREE.Matrix4();
    spots.forEach((c, i) => { m4.makeRotationY(i % 2 ? Math.PI : 0); m4.setPosition(c.x, c.y + 2.6, c.z); im.setMatrixAt(i, m4); });
    im.castShadow = im.receiveShadow = true; group.add(im);
  }
  // ---- helicopters ----
  const heli = [];
  let padLights = null;
  if (geos.helicopter) {
    const [main, rest] = split(geos.helicopter, (p, i) => p.getY(i) > 3.49);
    const [tail, body] = split(rest, (p, i) => p.getX(i) > 0.4 && p.getZ(i) < -3.9);
    const make = () => {
      const g = new THREE.Group(), b = new THREE.Mesh(body, mat), mr = new THREE.Mesh(main, mat), tr = new THREE.Mesh(tail, mat), tp = new THREE.Group();
      b.castShadow = mr.castShadow = true; g.add(b, mr); tp.position.set(0.45, 2.6, -4.4); tr.position.set(-0.45, -2.6, 4.4); tp.add(tr); g.add(tp); group.add(g);
      return { g, mr, tp };
    };
    // on the hospital roof, or on a pad in the open if the map has no hospital
    const hosp = (props || []).find((p) => p.name === 'hospital');
    let px = -50, pz = -122, py = W.h(-50, -122) + 0.05;
    if (hosp) { px = hosp.x; pz = hosp.z; py = city.G0 + hosp.h + 0.05; }
    const hp = hospitalPad; if (hp) { px = hp.x; pz = hp.z; py = hp.y; } // Imaad's hospital: its own helipad on the lower roof
    // the pad in two meshes: the painted deck (disc, ring and H in one, by vertex colour) and its twelve lamps
    const paint = (g, hex) => { g = g.index ? g.toNonIndexed() : g; if (g.attributes.uv) g.deleteAttribute('uv'); const c = new THREE.Color(hex), n = g.attributes.position.count, a = new Float32Array(n * 3);
      for (let k = 0; k < n; k++) { a[k * 3] = c.r; a[k * 3 + 1] = c.g; a[k * 3 + 2] = c.b; } g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g; };
    const deckParts = [paint(new THREE.CylinderGeometry(6.2, 6.2, 0.12, 32), 0x55585e), paint(new THREE.TorusGeometry(5.4, 0.18, 4, 40).rotateX(Math.PI / 2).translate(0, 0.08, 0), 0xf2f2ee)];
    for (const [w, d, x] of [[0.6, 4, -1.2], [0.6, 4, 1.2], [2.4, 0.6, 0]]) deckParts.push(paint(new THREE.BoxGeometry(w, 0.05, d).translate(x, 0.09, 0), 0xf2f2ee));
    const pad = new THREE.Mesh(mergeGeometries(deckParts), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 })); pad.receiveShadow = true;
    // pad lights: green round the edge, lit at night
    const padLamp = new THREE.MeshStandardMaterial({ color: 0x0a200a, emissive: 0x30ff60, emissiveIntensity: 0 }), lampGeos = [];
    for (let k = 0; k < 12; k++) { const a = k / 12 * Math.PI * 2; lampGeos.push(new THREE.SphereGeometry(0.16, 6, 4).translate(Math.cos(a) * 6.0, 0.15, Math.sin(a) * 6.0)); }
    pad.add(new THREE.Mesh(mergeGeometries(lampGeos), padLamp));
    padLights = padLamp;
    pad.position.set(px, py, pz); group.add(pad);
    if (hp) { pad.scale.set(hp.r / 6.2 * 1.05, 1, hp.r / 6.2 * 1.05); pad.children[0].visible = true; pad.material.visible = false; } // his painted pad shows; only the lamps ring it
    // the helicopter (caps.js allows one) flies a loop over the city and the coast
    if (CAPS.helicopters > 0) { const L = HELI.SETTINGS.LOOP, flyer = make(), ln = lane(L.x, L.z, L.rx, L.rz, r, () => true, 8); heli.push({ ...flyer, ln, s: 0, speed: HELI.SETTINGS.SPEED_MS, pad: CAPS.helicopters > 1 ? null : { x: px, y: py, z: pz } }); } // it lands on the pad for the night
    if (CAPS.helicopters > 1) { const parked = make(); parked.g.position.set(px, py + 0.12, pz); parked.g.rotation.y = 0.6; heli.push({ ...parked, parked: true }); }
  }
  const app = { t: 0 };
  function update(dt, t, hour = 12, night = 0, simUtc = Date.now()) {
    if (padLights) padLights.emissiveIntensity = night > 0.3 ? 3 : 0;
    if (cargo) cargo.update(dt, t, simUtc);
    for (const v of movers) {
      if (v.loop) continue; // the cargo ship: placed by cargo.update
      const sw = Math.sin(t * 0.9 + v.ph);
      if (v.fixed) { v.m.position.y = sw * v.bob; continue; }
      v.s += v.speed * dt; const a = along(v.ln, v.s), b = along(v.ln, v.s + 6);
      v.m.position.set(a.x, v.sink + sw * v.bob, a.z); // sink: how far the hull's base sits below the surface
      const yaw = Math.atan2(a.dx, a.dz), yaw2 = Math.atan2(b.dx, b.dz); let turn = yaw2 - yaw; if (turn > Math.PI) turn -= Math.PI * 2; if (turn < -Math.PI) turn += Math.PI * 2;
      v.m.rotation.set(Math.sin(t * 0.7 + v.ph) * v.bob * 0.12, yaw, Math.sin(t * 0.8 + v.ph * 2) * v.bob * 0.15 - turn * 0.4, 'YXZ');
    }
    if (pod.im) {
      pod.s += DOLPHIN.SETTINGS.SPEED_MS * dt; const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), v = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1);
      pod.forEach((d, k) => {
        const a = along(pod.ln, pod.s - d.off), yaw = Math.atan2(a.dx, a.dz), l = Math.hypot(a.dx, a.dz) || 1;
        const [y, pitch] = DOLPHIN.swim(d, k, dt, t); // js/behaviours/dolphin.js
        e.set(pitch, yaw, 0, 'YXZ'); q.setFromEuler(e);
        pod.im.setMatrixAt(k, m4.compose(v.set(a.x + a.dz / l * d.side, y, a.z - a.dx / l * d.side), q, one));
      });
      pod.im.instanceMatrix.needsUpdate = true;
    }
    for (const h of heli) HELI.fly(h, dt, t, along, hour); // js/behaviours/helicopter.js
  }
  // flyHeli: one step of the helicopter's flight, for the checks
  return { group, update, movers, heli, cargo, flyHeli: (h, dt, t, hour) => HELI.fly(h, dt, t, along, hour) };
}

// ---- the cargo ship's loop -------------------------------------------------------------------------
// a path through points, sampled by distance: at(s) gives the place and heading s metres along
function polyPath(pts) {
  const cum = [0]; for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  const L = cum[cum.length - 1];
  const at = (s) => { s = Math.max(0, Math.min(L, s)); let lo = 0, hi = cum.length - 1; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (cum[m] <= s) lo = m; else hi = m; }
    const a = pts[lo], b = pts[hi], u = (s - cum[lo]) / Math.max(1e-6, cum[hi] - cum[lo]); return { x: a[0] + (b[0] - a[0]) * u, z: a[1] + (b[1] - a[1]) * u, dx: b[0] - a[0], dz: b[1] - a[1] }; };
  return { L, at };
}
const smooth = (way, step = 2) => { const c = new THREE.CatmullRomCurve3(way.map(([x, z]) => new THREE.Vector3(x, 0, z)), false, 'centripetal'); return c.getSpacedPoints(Math.ceil(c.getLength() / step)).map((p) => [p.x, p.z]); };

// a pointed bow from the end of the hull (z = 25) to its tip (z = 31): its sides curve in smoothly,
// red below the waterline band (0 to 2.5 m) and dark above it (2.5 to 5 m), like the rest of the hull
function smoothBow(hull, src) {
  const p = src.attributes.position, c = src.attributes.color, col = (test) => { for (let i = 0; i < p.count; i++) if (test(p.getX(i), p.getY(i), p.getZ(i))) return [c.getX(i), c.getY(i), c.getZ(i)]; return [0.5, 0.5, 0.5]; };
  const red = col((x, y, z) => Math.abs(x) > 4.95 && y < 2.4 && Math.abs(z) < 20), dark = col((x, y, z) => Math.abs(x) > 4.95 && y > 2.6 && y < 4.9 && Math.abs(z) < 20);
  const n = 10, L = 6, z0 = 25, pos = [], nrm = [], cl = [];
  const half = (s) => 5 * (1 - s * s) ** 0.85, tri = (a, b, d, na, nb, nd, k) => { pos.push(...a, ...d, ...b); nrm.push(...na, ...nd, ...nb); /* listed inside-out below, so turned here */ for (let q = 0; q < 3; q++) cl.push(...k); };
  const side = (s, sx) => { const e = 1e-3, w = half(s), dw = (half(Math.min(1, s + e)) - half(Math.max(0, s - e))) / (2 * e) / L, l = Math.hypot(1, dw); return [sx * 1 / l, 0, -dw / l * -1 * 1]; };
  for (let i = 0; i < n; i++) {
    const s0 = i / n, s1 = (i + 1) / n, za = z0 + s0 * L, zb = z0 + s1 * L, wa = half(s0), wb = half(s1);
    for (const sx of [-1, 1]) {
      const na = side(s0, sx), nb = side(s1, sx); na[2] = Math.abs(na[2]); nb[2] = Math.abs(nb[2]);
      for (const [y0, y1, k] of [[0, 2.5, red], [2.5, 5, dark]]) {
        const A = [sx * wa, y0, za], Bq = [sx * wb, y0, zb], Cq = [sx * wb, y1, zb], Dq = [sx * wa, y1, za];
        if (sx > 0) { tri(A, Bq, Cq, na, nb, nb, k); tri(A, Cq, Dq, na, nb, na, k); } else { tri(A, Cq, Bq, na, nb, nb, k); tri(A, Dq, Cq, na, na, nb, k); }
      }
      // deck (top, dark) and keel (bottom, red)
      if (sx > 0) { tri([-wa, 5, za], [wa, 5, za], [wb, 5, zb], [0, 1, 0], [0, 1, 0], [0, 1, 0], dark); if (wb > 1e-3) tri([-wa, 5, za], [wb, 5, zb], [-wb, 5, zb], [0, 1, 0], [0, 1, 0], [0, 1, 0], dark);
        tri([-wa, 0, za], [wb, 0, zb], [wa, 0, za], [0, -1, 0], [0, -1, 0], [0, -1, 0], red); if (wb > 1e-3) tri([-wa, 0, za], [-wb, 0, zb], [wb, 0, zb], [0, -1, 0], [0, -1, 0], [0, -1, 0], red); }
    }
  }
  const add = (nm, extra) => { const a = hull.attributes[nm], arr = new Float32Array(a.count * a.itemSize + extra.length); for (let i = 0; i < a.count * a.itemSize; i++) arr[i] = a.normalized ? a.getComponent(Math.floor(i / a.itemSize), i % a.itemSize) : a.array[i]; arr.set(extra, a.count * a.itemSize); hull.setAttribute(nm, new THREE.BufferAttribute(arr, a.itemSize)); };
  add('position', pos); add('normal', nrm);
  if (hull.attributes.color) { const k = hull.attributes.color.itemSize, cc = []; for (let i = 0; i < cl.length; i += 3) { cc.push(cl[i], cl[i + 1], cl[i + 2]); if (k === 4) cc.push(1); } add('color', cc); } // the hull's colours may carry an alpha
  for (const nm of Object.keys(hull.attributes)) if (!['position', 'normal', 'color'].includes(nm)) hull.deleteAttribute(nm);
  hull.computeBoundingSphere();
}
function cargoLoop(W, shipGeo, mat, P, city, group, deep) {
  const K = CARGO.SETTINGS, N = K.CONTAINERS, G0 = city.G0;
  // the hull without the containers modelled on its deck (5 bays, 3 rows, 2 tiers): those are drawn
  // as boxes of their own, so they can be lifted off and new ones put on
  const g0 = shipGeo.index ? shipGeo.toNonIndexed() : shipGeo, p0 = g0.attributes.position, keep = [];
  const inHold = (i) => Math.abs(p0.getX(i)) < 3.65 && p0.getY(i) > 5.05 && p0.getY(i) < 9.95 && p0.getZ(i) > -8.1 && p0.getZ(i) < 22.1;
  // the stepped bow (five boxes, each narrower) is left out too: a smooth pointed bow takes its place
  const inBow = (t) => (p0.getZ(t) + p0.getZ(t + 1) + p0.getZ(t + 2)) / 3 > 25.02;
  for (let t = 0; t < p0.count; t += 3) if (!(inHold(t) && inHold(t + 1) && inHold(t + 2)) && !inBow(t)) keep.push(t);
  const hull = new THREE.BufferGeometry();
  for (const nm of Object.keys(g0.attributes)) { const a = g0.attributes[nm], sz = a.itemSize, arr = new a.array.constructor(keep.length * 3 * sz); keep.forEach((t, k) => arr.set(a.array.subarray(t * sz, (t + 3) * sz), k * 3 * sz)); hull.setAttribute(nm, new THREE.BufferAttribute(arr, sz, a.normalized)); } // keep the colours' 0-255 scale
  smoothBow(hull, g0);
  const ship = new THREE.Mesh(hull, mat); ship.castShadow = ship.receiveShadow = true; ship.name = 'cargoShip'; group.add(ship);
  const box = new THREE.BoxGeometry(2.38, 2.38, 6.0); box.deleteAttribute('uv');
  const boxMat = new THREE.MeshStandardMaterial({ roughness: 0.75, metalness: 0.15 });
  const slot = (n) => { const k = Math.floor(n / 15), r = n % 15, i = Math.floor(r / 3), j = r % 3; return [(j - 1) * 2.4, 5.1 + 1.2 + k * 2.4, 19 - i * 6]; }; // on deck, in the ship's own frame
  const deck = new THREE.InstancedMesh(box, boxMat, N); deck.name = 'shipContainers'; deck.castShadow = true; ship.add(deck);
  { const m4 = new THREE.Matrix4(); for (let n = 0; n < N; n++) { const [x, y, z] = slot(n); deck.setMatrixAt(n, m4.makeTranslation(x, y, z)); deck.setColorAt(n, new THREE.Color(0xffffff)); } }

  // the two ends: the berth at the port, under the gantry cranes, heading east, and the island pier
  const A = [P.cx + 2, P.cz + 35]; // its containers under the two gantry cranes
  const [icx, icz, is, iry] = ISLANDS.CITY, U = [Math.cos(iry), -Math.sin(iry)], V = [Math.sin(iry), Math.cos(iry)];
  const isl = (lx, lz) => [icx + (lx * U[0] + lz * V[0]) * is, icz + (lx * U[1] + lz * V[1]) * is]; // the island model's own frame, in its units
  const B = isl(2.9, -0.22), Q = isl(5.9, -0.22), Q2 = isl(7.4, -0.22);
  const sea = (p, m = 14) => { for (let t = 0; t < 40 && !deep(m)(p[0], p[1]); t++) p[1] += 8; return p; };
  const add = (p, dx, dz) => [p[0] + dx, p[1] + dz];
  // out: east from the berth, round to sea and in to the island pier along a straight last run
  const out = smooth([A, add(A, 55, 8), sea(add(A, 120, 60)), Q2, Q]);
  for (let k = 1; k <= 20; k++) out.push([Q[0] + (B[0] - Q[0]) * k / 20, Q[1] + (B[1] - Q[1]) * k / 20]);
  const R1 = polyPath(out), Lrev = Math.hypot(B[0] - Q[0], B[1] - Q[1]);
  // home: from where it backed out to, a wide turn away from the island, then north to the port,
  // coming in from the west along the quay
  const q = (a, b) => [Q[0] + U[0] * a + V[0] * b, Q[1] + U[1] * a + V[1] * b];
  const R2 = polyPath(smooth([Q, q(-40, -8), q(-65, -50), q(-45, -110), sea(add(A, -140, 60)), sea(add(A, -90, 14), 8), add(A, -45, 2), A]));
  const TT = CARGO.timetable(R1.L, R2.L, Lrev);

  // containers in the yards and on the cranes: one instanced mesh (4 yards of 30, 3 hanging boxes, 3 cables)
  const yard = new THREE.InstancedMesh(box, boxMat, 4 * N + 6); yard.name = 'portContainers'; yard.castShadow = yard.receiveShadow = true; group.add(yard);
  const zero = new THREE.Matrix4().makeScale(0, 0, 0), m4 = new THREE.Matrix4(), qt = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), v3 = new THREE.Vector3(), sc = new THREE.Vector3(1, 1, 1), col = new THREE.Color();
  // at the port: import rows inside the gantry legs, export rows either side of them (x along the quay)
  const yardA = (rows) => (m) => { const k = Math.floor(m / 10), r = Math.floor((m % 10) / 5), i = m % 5; return { x: P.cx - 13.5 + i * 6.15, y: G0 + 1.19 + k * 2.42, z: P.cz + rows[r], yaw: Math.PI / 2 }; };
  const impA = yardA([20.7, 23.3]), expA = yardA([17.4, 26.6]);
  // at the island: what comes off goes on the pier, what goes on waits on the beach beside it
  const pierY = (0.38 - ISLANDS.CITY_SEA) * is, beachY = (0.37 - ISLANDS.CITY_SEA) * is, yawB = iry + Math.PI / 2;
  const impB = (m) => { const k = Math.floor(m / 10), r = Math.floor((m % 10) / 5), i = m % 5, [x, z] = isl(1.87 + (3.2 + i * 6.15) / is, (r ? 1.3 : -1.3) / is); return { x, y: pierY + 1.19 + k * 2.42, z, yaw: yawB }; };
  const expB = (m) => { const k = Math.floor(m / 10), r = Math.floor((m % 10) / 2), i = m % 2, [x, z] = isl(1.86 + i * 0.146, 0.12 + r * 2.6 / is); return { x, y: beachY + 1.19 + k * 2.42, z, yaw: yawB }; };
  // the island's crane: a harbour crane on the pier, its jib turning to the ship and back
  const craneB = new THREE.Group(); craneB.name = 'islandCrane';
  { const cm = new THREE.MeshStandardMaterial({ color: 0xd9a21b, roughness: 0.6, metalness: 0.3 }), dark = new THREE.MeshStandardMaterial({ color: 0x2a2a2e, roughness: 0.7 });
    const [cx, cz] = isl(2.28, 0); craneB.position.set(cx, pierY, cz);
    const base = new THREE.Mesh(new THREE.BoxGeometry(4.5, 1.2, 4.5).translate(0, 0.6, 0), dark), tower = new THREE.Mesh(new THREE.BoxGeometry(1.8, 20, 1.8).translate(0, 11, 0), cm);
    const jib = new THREE.Group(); jib.position.y = 21;
    const arm = new THREE.Mesh(new THREE.BoxGeometry(38, 1.1, 1.3).translate(19, 0, 0), cm), counter = new THREE.Mesh(new THREE.BoxGeometry(8, 1.6, 2.4).translate(-5, 0, 0), dark), cab = new THREE.Mesh(new THREE.BoxGeometry(2.4, 2.2, 2.2).translate(1.2, -1.6, 1.6), cm);
    const trolley = new THREE.Mesh(new THREE.BoxGeometry(2, 0.8, 1.6), dark); trolley.position.set(10, -0.9, 0);
    jib.add(arm, counter, cab, trolley); craneB.add(base, tower, jib); for (const o of [base, tower, arm, counter, cab]) o.castShadow = true;
    craneB.userData = { jib, trolley, top: pierY + 21, x: cx, z: cz }; group.add(craneB); }

  const mover = { m: ship, loop: true, dock: true }; // `dock`: the checks count it as the large ship
  let lastDeck = -1, lastLoad = null, draft = 0;
  const shipAt = (leg, T) => {
    const tau = (T - leg.t0) * 3600;
    if (leg.kind === 'A') { const a = R1.at(0); return { ...a, s: 0, path: R1 }; }
    if (leg.kind === 'R1') return { ...R1.at(leg.run.at(Math.min(tau, leg.run.T))), path: R1 };
    if (leg.kind === 'B') return { ...R1.at(R1.L), path: R1 };
    if (leg.kind === 'REV') return { ...R1.at(R1.L - leg.run.at(Math.min(tau, leg.run.T))), path: R1 };
    return { ...R2.at(leg.run.at(Math.min(tau, leg.run.T))), path: R2 };
  };
  function setBox(i, p, load, n, scaleY = 1) { if (!p) { yard.setMatrixAt(i, zero); return; } qt.setFromAxisAngle(up, p.yaw ?? 0); yard.setMatrixAt(i, m4.compose(v3.set(p.x, p.y, p.z), qt, sc.set(1, scaleY, 1))); yard.setColorAt(i, col.setHex(CARGO.boxColour(load, n))); }
  function cable(i, top, bot) { if (!top) { yard.setMatrixAt(i, zero); return; } const L = Math.max(0.1, top.y - bot.y); qt.identity(); yard.setMatrixAt(i, m4.compose(v3.set(top.x, bot.y + 1.2 + L / 2, top.z), qt, sc.set(0.025, (L - 1.2) / 2.38, 0.0067))); yard.setColorAt(i, col.setHex(0x222222)); }
  const lerp = (a, b, u) => a + (b - a) * u;

  function update(dt, t, simUtc) {
    const T = CARGO.hoursSinceStart(simUtc), { leg } = TT.at(T), c = leg.cyc, L = TT.legs, legOf = (cy, k) => L[cy * 5 + k];
    // where the ship is and which way it faces (backing out it faces the pier)
    const sp = shipAt(leg, T), sw = Math.sin(t * 0.9);
    draft += ((Math.max(0, lastDeck) / N) * K.LOADED_EXTRA_M - draft) * Math.min(1, dt * 2); // settles deeper as boxes go on
    ship.position.set(sp.x, K.SINK_M - draft + sw * K.BOB_M, sp.z);
    const yaw = Math.atan2(sp.dx, sp.dz);
    ship.rotation.set(Math.sin(t * 0.7) * K.BOB_M * 0.12, yaw, Math.sin(t * 0.8) * K.BOB_M * 0.15, 'YXZ'); ship.updateMatrixWorld(true);
    // the work in port, the boxes on deck and in the four yards
    const inA = leg.kind === 'A', inB = leg.kind === 'B';
    const pw = inA || inB ? CARGO.portWork(CARGO.workBetween(leg.t0, Math.min(T, leg.t1)), leg.W, inA ? 2 : 1) : null;
    let deckN = N, deckLoad;
    if (inA) { deckN = pw.ship; deckLoad = pw.f > N ? 2 * c : 2 * c - 1; }
    else if (leg.kind === 'R1') deckLoad = 2 * c; else if (inB) { deckN = pw.ship; deckLoad = pw.f > N ? 2 * c + 1 : 2 * c; } else deckLoad = 2 * c + 1;
    if (deckN !== lastDeck || deckLoad !== lastLoad) { for (let n = 0; n < N; n++) deck.setColorAt(n, col.setHex(CARGO.boxColour(deckLoad, n))); deck.count = deckN; deck.instanceColor.needsUpdate = true; lastDeck = deckN; lastLoad = deckLoad; }
    const clear = (t1) => Math.round(N * Math.min(1, Math.max(0, 1 - (T - t1) / K.YARD_CLEAR_H))), fill = (t2) => Math.round(N * Math.min(1, Math.max(0, 1 - (t2 - T) / K.YARD_FILL_H)));
    // port yards: while the ship is there, what the cranes have done; while it is away, lorries clear and fill them
    let aImp, aExp, aImpLoad, aExpLoad;
    if (inA) { aImp = pw.importYard; aExp = pw.exportYard; aImpLoad = 2 * c - 1; aExpLoad = 2 * c; }
    else { aImp = clear(legOf(c, 0).t1); aImpLoad = 2 * c - 1; aExp = fill(legOf(c, 4).t1); aExpLoad = 2 * c + 2; }
    let bImp, bExp, bImpLoad, bExpLoad;
    if (inB) { bImp = pw.importYard; bExp = pw.exportYard; bImpLoad = 2 * c; bExpLoad = 2 * c + 1; }
    else if (leg.kind === 'REV' || leg.kind === 'R2') { bImp = clear(legOf(c, 2).t1); bImpLoad = 2 * c; bExp = fill(L[(c + 1) * 5 + 1]?.t1 ?? T + 99); bExpLoad = 2 * c + 3; }
    else { bImp = c > 0 ? clear(legOf(c - 1, 2).t1) : 0; bImpLoad = 2 * c - 2; bExp = fill(legOf(c, 1).t1); bExpLoad = 2 * c + 1; }
    for (let m = 0; m < N; m++) {
      setBox(m, m < aImp ? impA(m) : null, aImpLoad, m); setBox(N + m, m < aExp ? expA(m) : null, aExpLoad, m);
      setBox(2 * N + m, m < bImp ? impB(m) : null, bImpLoad, m); setBox(3 * N + m, m < bExp ? expB(m) : null, bExpLoad, m);
    }
    // the boxes on the cranes: carried from where they were to where they go
    const deckWorld = (n) => { const [x, y, z] = slot(n); v3.set(x, y, z).applyMatrix4(ship.matrixWorld); return { x: v3.x, y: v3.y, z: v3.z, yaw }; };
    const trolleys = city.trolleys || [];
    for (const tr of trolleys) tr.hold = null;
    for (let h = 0; h < 3; h++) { setBox(4 * N + h, null); cable(4 * N + 3 + h, null); }
    const cb = craneB.userData;
    let jibYaw = cb.restYaw ??= Math.atan2(-U[1], U[0]), trolleyR = 8, hookY = cb.top - 4; // at rest: along the pier, the trolley in, the hook up
    if (pw) for (const mv of pw.moves) {
      if (mv.m < 0) continue;
      const unl = mv.m < N, from = unl ? deckWorld(N - 1 - mv.m) : (inA ? expA : expB)(N - 1 - (mv.m - N)), to = unl ? (inA ? impA : impB)(mv.m) : deckWorld(mv.m - N);
      const sh = CARGO.moveShape(mv.u), load = unl ? deckLoad : (inA ? aExpLoad : bExpLoad), id = unl ? N - 1 - mv.m : N - 1 - (mv.m - N);
      const liftY = (inA ? G0 + 17 : cb.top - 6), endY = sh.carry < 0.5 ? from.y : to.y, y = lerp(liftY, endY, sh.hook);
      const x = lerp(from.x, to.x, sh.carry), z = lerp(from.z, to.z, sh.carry), bx = { x, y, z, yaw: lerp(from.yaw, to.yaw, sh.carry) };
      if (inA) {
        const tr = trolleys[mv.crane]; if (!tr) continue;
        tr.hold = z; setBox(4 * N + mv.crane, sh.hold ? bx : null, load, id);
        cable(4 * N + 3 + mv.crane, { x: tr.gx, y: tr.y, z }, { x: tr.gx, y: y + (sh.hold ? 0 : -1.19) });
      } else {
        // the jib turns to the box and the trolley runs out to it
        jibYaw = Math.atan2(-(z - cb.z), x - cb.x); trolleyR = Math.hypot(x - cb.x, z - cb.z); hookY = y;
        setBox(4 * N + 2, sh.hold ? bx : null, load, id);
        const tx = cb.x + Math.cos(jibYaw) * trolleyR, tz = cb.z - Math.sin(jibYaw) * trolleyR;
        cable(4 * N + 5, { x: tx, y: cb.top - 1.3, z: tz }, { x: tx, y: y + (sh.hold ? 0 : -1.19) });
      }
    }
    // the island crane eases to where it is wanted
    cb.yaw = cb.yaw == null ? jibYaw : cb.yaw + Math.atan2(Math.sin(jibYaw - cb.yaw), Math.cos(jibYaw - cb.yaw)) * Math.min(1, dt * 3);
    cb.jib.rotation.y = cb.yaw; cb.trolley.position.x += (Math.min(37, Math.max(4, trolleyR)) - cb.trolley.position.x) * Math.min(1, dt * 3);
    yard.instanceMatrix.needsUpdate = true; if (yard.instanceColor) yard.instanceColor.needsUpdate = true;
  }
  // for the checks and the README: where it is now, and the timetable around it
  const status = (simUtc) => { const T = CARGO.hoursSinceStart(simUtc), r = TT.at(T); return { kind: r.leg.kind, cycle: r.leg.cyc, from: r.leg.t0, to: r.leg.t1, T, deck: lastDeck }; };
  return { mover, update, status, R1, R2, A, B, Q, timetable: TT, ship, yard, crane: craneB };
}
