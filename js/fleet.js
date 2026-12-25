import { CAPS } from './caps.js';
import * as FISHING from './behaviours/fishing_boat.js';
import * as CARGO from './behaviours/cargo_ship.js';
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

  // the one large ship (Imaad's coaster): lies at the quay, sails out to sea, comes round and
  // docks again. Its red hull is under water: the waterline is 2.5 m up its side.
  if (CAPS.largeShips > 0 && geos.cargo_ship) {
    const m = add('cargo_ship');
    const bx = P ? P.cx + 8 : 220, bz = P ? P.cz + 34 : 300;
    const way = [[bx, bz], [bx + 60, bz + 10], [bx + 115, bz + 70], [bx + 40, bz + 135], [bx - 120, bz + 120], [bx - 170, bz + 60], [bx - 90, bz + 14], [bx - 45, bz + 2]]
      .map(([x, z], k) => { if (k > 1 && k < 7) for (let t = 0; t < 40 && !deep(18)(x, z); t++) z += 8; return new THREE.Vector3(x, 0, z); });
    const c = new THREE.CatmullRomCurve3(way, true, 'centripetal'), Ln = c.getLength(), ln = { L: Ln, P: c.getSpacedPoints(Math.ceil(Ln / 2)) };
    const CS = CARGO.SETTINGS; movers.push({ m, ln, s: 0, speed: 0, bob: CS.BOB_M, ph: 0, sink: CS.SINK_M, dock: { wait: CS.DOCK_WAIT_S, t: CS.DOCK_WAIT_S } });
  }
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
  function update(dt, t, hour = 12, night = 0) {
    if (padLights) padLights.emissiveIntensity = night > 0.3 ? 3 : 0;
    for (const v of movers) {
      const sw = Math.sin(t * 0.9 + v.ph);
      if (v.fixed) { v.m.position.y = sw * v.bob; continue; }
      if (v.dock) CARGO.dock(v, dt); // js/behaviours/cargo_ship.js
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
  return { group, update, movers, heli, flyHeli: (h, dt, t, hour) => HELI.fly(h, dt, t, along, hour) };
}
