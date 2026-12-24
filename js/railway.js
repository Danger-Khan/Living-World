import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { patchStandard } from './globals.js';
import { CAPS } from './caps.js';

// A railway loop for Imaad's toy train. The line is a closed, wandering loop (not a circle or an
// ellipse): west from the station outside the city's north wall, over the river on a bridge, along
// the north side of the farms, round the west end, back east under the hills, over the river on a
// second bridge, and round to the station again.
// The track is his track_straight model, bent piece by piece along the curve so the rails run
// on without gaps; the train (locomotive, two coaches, a wagon) runs round it for ever.

// waypoints of the loop (x, z) over the open plain north of the city and the farms; the curve through them is smooth
const WAY = [
  [220, -80], [150, -75], [95, -82], [55, -96], [20, -90], [-15, -101], [-55, -92], [-95, -102], [-117, -128],
  [-92, -152], [-50, -166], [-10, -150], [30, -172], [70, -152], [110, -168], [160, -150], [205, -162], [242, -124],
]

export function planRailway(W) {
  const curve = new THREE.CatmullRomCurve3(WAY.map(([x, z]) => new THREE.Vector3(x, 0, z)), true, 'centripetal');
  const total = curve.getLength(), n = Math.ceil(total);
  const pts = curve.getSpacedPoints(n);                    // one point a metre
  const g = pts.map((p) => W.h(p.x, p.z));
  // the line needs a gentle grade: smooth the ground, and lift it over the river for a bridge
  const need = pts.map((p, i) => { const ri = W.riverInfo(p.x, p.z); const wet = ri.d < ri.width * 0.5 + 7; return wet ? Math.max(g[i], ri.level + 3.2) : g[i] + 0.15; });
  let y = need.slice();
  const smooth = (a, R) => a.map((_, i) => { let s = 0; for (let k = -R; k <= R; k++) s += a[(i + k + n) % n]; return s / (2 * R + 1); });
  for (let it = 0; it < 4; it++) { y = smooth(y, 18); y = y.map((v, i) => Math.max(v, need[i])); }
  y = smooth(y, 4);
  const bridge = pts.map((p) => { const ri = W.riverInfo(p.x, p.z); return ri.d < ri.width * 0.5 + 9; });
  const at = (s) => { // position and heading at distance s along the loop
    s = ((s % total) + total) % total; const f = s / total * n, i = Math.floor(f) % n, j = (i + 1) % n, u = f - Math.floor(f);
    const a = pts[i], b = pts[j];
    return { x: a.x + (b.x - a.x) * u, z: a.z + (b.z - a.z) * u, y: y[i] + (y[j] - y[i]) * u };
  };
  // footprints so trees, props and buildings keep off the line (a box every 6 m)
  const foot = []; for (let i = 0; i < n; i += 6) foot.push([pts[i].x, pts[i].z, 6, 6]);
  return { curve, total, n, pts, y, g, bridge, at, foot, station: { x: 150, z: -75 } };
}

// track, embankment, bridges, the station platform and the train itself
export function buildRailway(R, W, geos, mat) {
  const group = new THREE.Group(); group.name = 'railway';
  const { pts, y, n, total } = R;
  const dir = (i) => { const a = pts[(i - 1 + n) % n], b = pts[(i + 1) % n]; const dx = b.x - a.x, dz = b.z - a.z, l = Math.hypot(dx, dz) || 1; return [dx / l, dz / l]; };
  const at = (s) => { s = ((s % total) + total) % total; const f = s / total * n, i = Math.floor(f) % n, u = f - Math.floor(f), j = (i + 1) % n; const d0 = dir(i), d1 = dir(j);
    return { x: pts[i].x + (pts[j].x - pts[i].x) * u, z: pts[i].z + (pts[j].z - pts[i].z) * u, y: y[i] + (y[j] - y[i]) * u, dx: d0[0] + (d1[0] - d0[0]) * u, dz: d0[1] + (d1[1] - d0[1]) * u }; };
  // ---- his track_straight, bent along the loop: each copy covers one stretch of length Ls ----
  const tg = geos.track_straight;
  if (tg) {
    tg.computeBoundingBox(); const bb = tg.boundingBox, len = bb.max.z - bb.min.z;
    const copies = Math.round(total / len), Ls = total / copies, list = [];
    const src = tg.index ? tg.toNonIndexed() : tg;
    for (let c = 0; c < copies; c++) {
      const g = src.clone(), p = g.attributes.position, nr = g.attributes.normal;
      for (let i = 0; i < p.count; i++) {
        const lx = p.getX(i), ly = p.getY(i), lz = p.getZ(i);
        const s = c * Ls + (lz - bb.min.z) / len * Ls, A = at(s), l = Math.hypot(A.dx, A.dz) || 1, tx = A.dx / l, tz = A.dz / l;
        // the model runs along z; its x goes to the side of the line (right-hand normal)
        p.setXYZ(i, A.x + tz * lx, A.y + ly, A.z - tx * lx);
        const nx = nr.getX(i), nz = nr.getZ(i); nr.setXYZ(i, tz * nx + tx * nz, nr.getY(i), -tx * nx + tz * nz);
      }
      list.push(g);
    }
    const track = new THREE.Mesh(mergeGeometries(list), mat); track.receiveShadow = true; track.castShadow = true; group.add(track);
  }
  // ---- ballast embankment (or a bridge deck with piers over the river) ----
  const pos = [], col = [], idx = [];
  const ballast = new THREE.Color(0x8d8578), deck = new THREE.Color(0x9a9a96);
  for (let i = 0; i <= n; i++) {
    const k = i % n, p = pts[k], [dx, dz] = dir(k), nx = dz, nz = -dx, top = y[k] - 0.02, foot = Math.min(R.g[k] - 0.4, top - 0.3);
    const br = R.bridge[k], c = br ? deck : ballast;
    const prof = br ? [[-4.4, top - 1.2], [-4.4, top], [4.4, top], [4.4, top - 1.2]] : [[-6.5, foot], [-4.2, top], [4.2, top], [6.5, foot]];
    for (const [o, yy] of prof) { pos.push(p.x + nx * o, yy, p.z + nz * o); col.push(c.r, c.g, c.b); }
    if (i > 0) { const a = (i - 1) * 4, b = i * 4; for (let q = 0; q < 3; q++) idx.push(a + q, b + q, a + q + 1, a + q + 1, b + q, b + q + 1); }
  }
  const eg = new THREE.BufferGeometry(); eg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); eg.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); eg.setIndex(idx); eg.computeVertexNormals();
  const parts = [eg];
  // bridge piers every 12 m and railings on both sides
  for (let i = 0; i < n; i += 12) if (R.bridge[i]) {
    const p = pts[i], h = y[i] - R.g[i] + 3; const pg = new THREE.CylinderGeometry(0.9, 1.1, h, 8); pg.translate(p.x, y[i] - 1.2 - h / 2, p.z); parts.push(paint(pg, 0x8a8a86));
  }
  for (let i = 0; i < n; i += 2) if (R.bridge[i]) for (const s of [-1, 1]) {
    const p = pts[i], [dx, dz] = dir(i); const rg = new THREE.BoxGeometry(0.15, 1.0, 2.1); rg.rotateY(Math.atan2(dx, dz)); rg.translate(p.x + dz * 4.3 * s, y[i] + 0.5, p.z - dx * 4.3 * s); parts.push(paint(rg, 0x4a4a50));
  }
  // station platform and shelter beside the line, on the side away from the city road
  { const S = R.station; let best = 0, bd = 1e9; for (let i = 0; i < n; i++) { const d = Math.hypot(pts[i].x - S.x, pts[i].z - S.z); if (d < bd) { bd = d; best = i; } }
    const [dx, dz] = dir(best), yaw = Math.atan2(dx, dz), p = pts[best], side = -1, ox = dz * 7.2 * side, oz = -dx * 7.2 * side;
    const pl = new THREE.BoxGeometry(4.5, 1.1, 40); pl.rotateY(yaw); pl.translate(p.x + ox, y[best] + 0.55, p.z + oz); parts.push(paint(pl, 0xcfc8b8));
    const ed = new THREE.BoxGeometry(0.4, 0.06, 40); ed.rotateY(yaw); ed.translate(p.x + ox * 0.72, y[best] + 1.13, p.z + oz * 0.72); parts.push(paint(ed, 0xf2c230));
    const rf = new THREE.BoxGeometry(4.2, 0.25, 14); rf.rotateY(yaw); rf.translate(p.x + ox * 1.05, y[best] + 4.3, p.z + oz * 1.05); parts.push(paint(rf, 0xb8482e));
    for (const t of [-6, 6]) { const c = new THREE.CylinderGeometry(0.15, 0.15, 3.2, 6); c.translate(p.x + ox * 1.15 + dx * t, y[best] + 2.7, p.z + oz * 1.15 + dz * t); parts.push(paint(c, 0x3a3a40)); }
    R.platform = { x: p.x + ox, z: p.z + oz, yaw, y: y[best] + 1.1 };
  }
  const em = new THREE.Mesh(mergeGeometries(parts.map((g) => (g.index ? g.toNonIndexed() : g)).map((g) => { if (g.attributes.uv) g.deleteAttribute('uv'); return g; })),
    patchStandard(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 }), { rim: 0.3 }));
  em.receiveShadow = true; em.castShadow = true; group.add(em);
  // ---- the train: locomotive, two coaches and a wagon, his models, coupled 0.2 m apart ----
  const consist = ['train_loco', ...['train_passenger', 'train_passenger', 'train_cargo', 'train_cargo'].slice(0, CAPS.trainCars)].filter((k) => geos[k]);
  const cars = consist.map((k) => { const m = new THREE.Mesh(geos[k], mat); m.castShadow = true; m.matrixAutoUpdate = false; group.add(m); return m; });
  const CAR = 12.2, AX = 3.6, RAIL = 1.0;
  let s = 0, speed = 0;
  const v1 = new THREE.Vector3(), v2 = new THREE.Vector3(), q = new THREE.Quaternion(), e = new THREE.Euler(), one = new THREE.Vector3(1, 1, 1);
  const place = () => cars.forEach((m, k) => {
    const sc = s - k * CAR, f = at(sc + AX), b = at(sc - AX);
    v1.set((f.x + b.x) / 2, (f.y + b.y) / 2 + RAIL, (f.z + b.z) / 2);
    const yaw = Math.atan2(f.x - b.x, f.z - b.z) + Math.PI, pitch = Math.atan2(f.y - b.y, AX * 2);  // his locomotive faces -z
    e.set(pitch, yaw, 0, 'YXZ'); q.setFromEuler(e); m.matrix.compose(v1, q, one);
  });
  place();
  // the train slows into the station, waits, then sets off again
  const stS = (() => { let best = 0, bd = 1e9; for (let i = 0; i < n; i++) { const d = Math.hypot(pts[i].x - R.station.x, pts[i].z - R.station.z); if (d < bd) { bd = d; best = i; } } return best / n * total + CAR * 1.5; })();
  let wait = 0;
  function update(dt) {
    if (!cars.length) return;
    const toSt = ((stS - s) % total + total) % total;
    if (wait > 0) { wait -= dt; speed = 0; if (wait <= 0) s += 0.5; }
    else {
      const target = toSt < 60 ? Math.max(1.2, toSt * 0.18) : 11;
      speed += Math.sign(target - speed) * Math.min(Math.abs(target - speed), dt * 1.6);
      s += speed * dt;
      if (toSt < 0.6 || toSt > total - 0.2) { wait = 12; }
    }
    place();
  }
  return { group, update, cars, curve: R };
}

function paint(g, hex) {
  if (g.index) g = g.toNonIndexed();
  const c = new THREE.Color(hex), n = g.attributes.position.count, a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; }
  g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g;
}
