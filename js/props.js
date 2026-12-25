import { CAPS } from './caps.js';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import { mulberry32 } from './noise.js';
import { VILLAGE } from './world.js';
import { patchStandard } from './globals.js';

// Props and facilities from the OpenSCAD model set (models/scad -> models/stl -> assets/scad_models.glb).
// Where they go is decided at once (so the collision grid knows about them); the meshes are drawn
// as instances once the model file has loaded.
//  - farm: barns with silos, greenhouses, a windmill, scarecrows, haystacks, fenced yards,
//    a tractor and a bullock cart, troughs, beehives
//  - village: raised crop beds and a hen coop with chickens beside the houses, wells, benches
//  - city and port: the facilities picked from the OpenStreetMap tags (mosques, shops, banks...)
export function planProps(W, seed, { village, city, sizes, avoid }) {
  const r = mulberry32(seed * 7 + 3), items = [];
  const size = (n) => sizes[n] ? sizes[n].size : [2, 2, 2];
  const taken = [];
  // inside a house or its courtyard (in the house's own frame), with a margin
  const inHouse = (x, z, rad) => (village.houses || []).some((h) => {
    const dx = x - h.x, dz = z - h.z, c = Math.cos(h.ry), sn = Math.sin(h.ry), a = dx * c - dz * sn, b = dx * sn + dz * c;
    return Math.abs(a) < h.w / 2 + rad + 0.4 && b > -h.d / 2 - rad - 0.4 && b < h.d / 2 + (h.cd ?? 6) + 0.4 + rad;
  });
  const free = (x, z, rad, inVillage = false) => {
    if (W.land(x, z) < 3 || W.h(x, z) < 1.2) return false;
    if (!inVillage && (W.land(x, z) < 30 || W.h(x, z) < 3)) return false; // farm buildings stay off the beach
    const ri = W.riverInfo(x, z); if (ri.d < ri.width * 0.5 + rad + 2) return false;
    if (inVillage ? inHouse(x, z, rad) || avoid.some((f) => f[2] < 3 && Math.abs(x - f[0]) < f[2] + rad && Math.abs(z - f[1]) < f[3] + rad)
      : avoid.some((f) => Math.abs(x - f[0]) < f[2] + rad && Math.abs(z - f[1]) < f[3] + rad)) return false;
    if (taken.some((t) => Math.hypot(t[0] - x, t[1] - z) < t[2] + rad)) return false;
    return true;
  };
  const add = (name, x, z, ry = 0, s = 1, solid = true) => {
    const [sx, , sz] = size(name), rad = Math.max(sx, sz) * s * 0.5;
    items.push({ name, x, z, ry, s, solid, hw: sx * s / 2, hd: sz * s / 2, h: size(name)[1] * s });
    taken.push([x, z, rad]);
  };
  const tryPlace = (name, mask, n, s = 1, extra = null, spacing = 0) => {
    let made = 0;
    for (let t = 0; t < 4000 && made < n; t++) {
      const x = -300 + r() * 560, z = -100 + r() * 330, m = W.masks(x, z);
      if (!mask(m, x, z)) continue;
      const [sx, , sz] = size(name), rad = Math.max(sx, sz) * s * 0.5 + 1.5;
      if (!free(x, z, rad)) continue;
      if (spacing && items.some((o) => o.name === name && Math.hypot(o.x - x, o.z - z) < spacing)) continue;
      const ry = Math.round(r() * 4) * Math.PI / 2 + 0.21; // line up with the field grid
      add(name, x, z, ry, s); made++;
      if (extra) extra(x, z, ry);
    }
  };
  const around = (x, z, ry, dx, dz) => [x + dx * Math.cos(ry) + dz * Math.sin(ry), z - dx * Math.sin(ry) + dz * Math.cos(ry)];
  let tractors = 0; const bikes = { motorbike: 0, bicycle: 0 };
  // farmsteads: a barn, its silo, a fenced yard with a trough, a tractor or a cart
  tryPlace('barn', (m) => m.farm > 0.55 && m.village < 0.2 && m.city < 0.1, 3, 1, (x, z, ry) => {
    const [sx, sz] = around(x, z, ry, 7.5, 2); if (free(sx, sz, 2.6)) add('silo', sx, sz, 0);
    const [tx, tz] = around(x, z, ry, -2, -10); if (free(tx, tz, 2.4)) add(tractors < CAPS.tractor ? (tractors++, 'tractor') : 'cart', tx, tz, ry + 0.4);
    const [wx, wz] = around(x, z, ry, -9, 0); if (free(wx, wz, 1.2)) add('trough', wx, wz, ry);
    for (let k = -1; k <= 1; k++) { const [fx, fz] = around(x, z, ry, -12, k * 4); if (free(fx, fz, 0.3)) add('fence', fx, fz, ry + Math.PI / 2, 1, false); }
  }, 60);
  tryPlace('greenhouse', (m) => m.farm > 0.5 && m.city < 0.1, 2, 1, (x, z, ry) => { for (let k = 0; k < 3; k++) { const [bx, bz] = around(x, z, ry, 3.5, -2 + k * 1.2); if (free(bx, bz, 0.4)) add('beehive', bx, bz, ry, 1, false); } });
  tryPlace('windmill', (m) => m.farm > 0.3 && m.farm < 0.8 && m.city < 0.1, 1);
  tryPlace('scarecrow', (m) => m.farm > 0.7, 7, 1);
  tryPlace('haystack', (m) => m.farm > 0.6, 5, 1);
  // (no big water tanks in the village: small round tanks sit on some roofs instead, built with the houses)
  tryPlace('tube_well', (m) => m.farm > 0.6 && m.village < 0.2, 2, 1, null, 80);
  // village: crop beds and hens behind the houses, wells and benches
  const beds = ['bed_cabbage', 'bed_carrot', 'bed_pumpkin', 'bed_corn'];
  // the village bazaar: rickshaws waiting in a row and motorbikes parked at the road edge
  // (they count against the same caps as the ones on the move)
  let parkedRick = 0;
  for (const P of village.bazaar?.parking || []) {
    if (P.kind === 'motorbike') { if (bikes.motorbike >= CAPS.motorbike) continue; bikes.motorbike++; }
    if (P.kind === 'rickshaw') { if (parkedRick >= Math.min(3, CAPS.vehicles.rickshaw - 1)) continue; parkedRick++; }
    add(P.kind, P.x, P.z, P.ry, 1, false);
  }
  items.parkedRickshaws = parkedRick;
  (village.houses || []).forEach((h, i) => {
    const fx = Math.sin(h.ry), fz = Math.cos(h.ry), sx = Math.cos(h.ry), sz = -Math.sin(h.ry);
    if (i % 3 === 0) for (let k = 0; k < 2; k++) { // two raised beds along the back wall of every third house (they are heavy models)
      const bx = h.x - fx * (h.d / 2 + 2.2) + sx * (k - 0.5) * 4.4, bz = h.z - fz * (h.d / 2 + 2.2) + sz * (k - 0.5) * 4.4;
      if (free(bx, bz, 1.6, true)) add(beds[(i + k) % beds.length], bx, bz, h.ry, 1, false);
    }
    if (i % 4 === 1) { // a hen coop with chickens beside the house
      const cx = h.x + sx * (h.w / 2 + 2.5), cz = h.z + sz * (h.w / 2 + 2.5);
      if (free(cx, cz, 1.4, true)) { add('coop', cx, cz, h.ry + Math.PI / 2); for (let k = 0; k < 4; k++) { const ax = cx + (r() - 0.5) * 5, az = cz + (r() - 0.5) * 5; if (free(ax, az, 0.2, true)) add('chicken', ax, az, r() * 6.28, 1, false); } }
    }
    if (i % 2 === 1) { const bx = h.x + sx * (h.w / 2 + 1.6) + fx * 2, bz = h.z + sz * (h.w / 2 + 1.6) + fz * 2; if (free(bx, bz, 0.8, true)) { const k = r() < 0.5 && bikes.motorbike < CAPS.motorbike ? 'motorbike' : 'bicycle'; if (bikes[k] < CAPS[k]) { bikes[k]++; add(k, bx, bz, h.ry + 1.4, 1, false); } } }
  });
  for (let k = 0; k < 3; k++) { const a = k * 2.1 + 0.5, x = VILLAGE.x + Math.cos(a) * 26, z = VILLAGE.z + Math.sin(a) * 26; if (free(x, z, 1.5, true)) add('well', x, z, a); }
  if (village.mosque) for (let k = 0; k < 4; k++) { const [mx, mz] = village.mosque, x = mx - 9 + k * 6, z = mz + 11; if (free(x, z, 1.0, true)) add('bench', x, z, 0, 1, false); }
  // city and port: facilities from the map tags
  const fac = (city.osm && city.osm.facilities) || [];
  for (const f of fac) {
    const [mw, , md] = size(f.name);
    let s = f.s || 1, sx = s, sz = s;
    if (f.fitW) { s = THREE.MathUtils.clamp(Math.min(f.fitW / mw, f.fitD / md), 0.45, 1.25); sx = sz = s; }
    items.push({ name: f.name, x: f.x, z: f.z, ry: f.ry, s, sx, sz, solid: false, osm: true, label: f.label, hw: mw * sx / 2, hd: md * sz / 2, h: size(f.name)[1] * s });
  }
  return items;
}

export function loadProps(items, W, ground, url = './assets/scad_models.glb') {
  const group = new THREE.Group(); group.name = 'scadProps';
  const done = new Promise((resolve) => new GLTFLoader().load(url, (g) => {
    const geos = {}; g.scene.traverse((o) => { if (o.isMesh) { const geo = toCreasedNormals(o.geometry, 0.6); const n = geo.attributes.normal.array; for (let i = 0; i < n.length; i += 3) if (!(Math.abs(n[i]) + Math.abs(n[i + 1]) + Math.abs(n[i + 2]) > 1e-6) || n[i] !== n[i]) { n[i] = 0; n[i + 1] = 1; n[i + 2] = 0; } /* thin STL slivers can give no normal */ geo.computeBoundingSphere(); geos[o.name] = geo; } });
    const mat = patchStandard(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75 }), { wet: 1 });
    const by = {}; for (const it of items) if (geos[it.name]) (by[it.name] = by[it.name] || []).push(it);
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), v = new THREE.Vector3(), sc = new THREE.Vector3();
    let tris = 0;
    for (const [name, list] of Object.entries(by)) {
      const im = new THREE.InstancedMesh(geos[name], mat, list.length);
      list.forEach((it, i) => {
        const y = it.osm ? ground : Math.min(W.h(it.x, it.z), W.h(it.x + it.hw, it.z + it.hd), W.h(it.x - it.hw, it.z - it.hd)) - 0.05;
        q.setFromAxisAngle(up, it.ry); im.setMatrixAt(i, m4.compose(v.set(it.x, y, it.z), q, sc.set(it.sx || it.s, it.s, it.sz || it.s)));
      });
      geos[name].computeBoundingBox(); const bb = geos[name].boundingBox, ht = (bb.max.y - bb.min.y) * (list[0].s || 1);
      im.castShadow = ht > 1.6; im.receiveShadow = true; im.computeBoundingSphere(); group.add(im); // things lower than a person (benches, pots, crates) cast no shadow worth a draw
      tris += (geos[name].index ? geos[name].index.count : geos[name].attributes.position.count) / 3 * list.length;
    }
    group.userData.tris = tris; group.userData.geos = geos; group.userData.mat = mat; resolve(group);
  }, undefined, () => resolve(group)));
  return { group, done };
}
