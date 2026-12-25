// The military base in the desert, mostly underground, from Imaad's own model (desert_base:
// surface and underground parts), with his turret and tank.
//
// On the surface: his hangar, guard tower, tents, radar dish, entrance and fence, two of his tanks
// parked by the hangar (not firing) and two of his turrets on the corners, turning slowly to watch.
// The world's own sand replaces the model's sand plate, so the base meets the dunes without a step.
//
// Below: three floors. The shell (floors, ceilings, walls, the stairwell and the ramp down from the
// surface) is built here to his layout and sizes, with a doorway from the ramp and an open stairwell
// between the floors, so the drone can fly down the ramp, through the floors and back out (it uses
// the same underground system as the city's car park, js/underground.js). The rooms' contents are his:
// barracks bunks, the command room, the vehicles below, the missile silo and the missile, which
// stands still. The floors are lit by their own lamps and drawn only when the camera is near.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { BASE, setGroundHoles } from './world.js';
import { spaces } from './underground.js';

export const SETTINGS = {
  SCALE: 15,                 // metres per unit of Imaad's base model (a 77 x 63 m site)
  TANK_SCALE: 1.45,
  DETAIL_M: 130,             // tanks and turrets are drawn only from closer than this (a 7 m tank is about 35 pixels long there) TURRET_SCALE: 2.2,
  TURRET_SCAN_RAD: 1.1,      // how far each turret turns either way while it watches
  TURRET_SCAN_RATE: 0.07,
  DOOR_W: 4,                 // doorway cut in the middle of each inner wall that runs right across a floor
  NEAR_M: 100,               // the underground is drawn within this distance (its ramp opens 44 m from the centre)
};
const K = SETTINGS, S = K.SCALE;
const Y0 = 1.4737;           // the model's ground level
// the model's levels (top floor first): floor tops, slab bottoms, ceilings
const FLOOR = [1.28, 0.859, 0.396], SLAB = [1.246, 0.825, 0.362], CEIL = [1.419, 1.019, 0.577];
const BX = [-1.69, 1.68], BZ = [-1.05, 1.06];          // the bunker's outline
const SHAFT = { x: [-1.5, -1.29], z: [-0.86, -0.65] }; // the stairwell
const RAMP = { x: [-2.25, -1.69], z: [0.6, 0.95] };     // the ramp down to the top floor, on the west side
const SILO = { x: [1.42, 1.78], z: [1.26, 1.62] };      // the open top of the missile silo

function quad(a, b, c, d) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([...a, ...b, ...c, ...a, ...c, ...d], 3)); g.computeVertexNormals(); return g; }
function tint(g0, hex, k = 1) {
  const g = g0.index ? g0.toNonIndexed() : g0; if (g.attributes.uv) g.deleteAttribute('uv'); if (!g.attributes.normal) g.computeVertexNormals();
  const n = g.attributes.position.count, a = new Float32Array(n * 3), C = new THREE.Color(hex).multiplyScalar(k);
  for (let i = 0; i < n; i++) { a[i * 3] = C.r; a[i * 3 + 1] = C.g; a[i * 3 + 2] = C.b; }
  g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g;
}
function box(x0, x1, y0, y1, z0, z1) { const g = new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0); g.translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2); return g; }
// a flat rectangle with a rectangular hole, as up to four pieces
function holed(x0, x1, z0, z1, h, y, up) {
  const parts = [], q = (a0, a1, b0, b1) => { if (a1 - a0 < 0.01 || b1 - b0 < 0.01) return; parts.push(up ? quad([a0, y, b0], [a0, y, b1], [a1, y, b1], [a1, y, b0]) : quad([a0, y, b0], [a1, y, b0], [a1, y, b1], [a0, y, b1])); };
  if (!h) { q(x0, x1, z0, z1); return parts; }
  q(x0, x1, z0, h.z0); q(x0, x1, h.z1, z1); q(x0, h.x0, h.z0, h.z1); q(h.x1, x1, h.z0, h.z1);
  return parts;
}

export function buildBase(W, opts = {}) {
  const group = new THREE.Group(); group.name = 'desertBase';
  const Ys = BASE.h ?? W.h(BASE.x, BASE.z);
  // model units to world metres
  const wx = (mx) => BASE.x + mx * S, wz = (mz) => BASE.z + mz * S, wy = (my) => Ys + (my - Y0) * S;
  const colliders = [], movers = [];

  // ---- the openings in the ground: the ramp and the silo's mouth ----
  setGroundHoles([
    { x: wx((RAMP.x[0] + RAMP.x[1]) / 2), z: wz((RAMP.z[0] + RAMP.z[1]) / 2), ry: 0, hw: (RAMP.x[1] - RAMP.x[0]) * S / 2, hl: (RAMP.z[1] - RAMP.z[0]) * S / 2 },
    { x: wx((SILO.x[0] + SILO.x[1]) / 2), z: wz((SILO.z[0] + SILO.z[1]) / 2), ry: 0, hw: (SILO.x[1] - SILO.x[0]) * S / 2, hl: (SILO.z[1] - SILO.z[0]) * S / 2 },
  ]);

  // ---- the shell below ground, in world metres ----
  const X0 = wx(BX[0]), X1 = wx(BX[1]), Z0 = wz(BZ[0]), Z1 = wz(BZ[1]);
  const hole = { x0: wx(SHAFT.x[0]), x1: wx(SHAFT.x[1]), z0: wz(SHAFT.z[0]), z1: wz(SHAFT.z[1]) };
  const shell = [], lamps = [], open = [], ramp = []; const details = [];
  const RZ0 = wz(RAMP.z[0]), RZ1 = wz(RAMP.z[1]), RX0 = wx(RAMP.x[0]), RX1 = wx(RAMP.x[1]);
  FLOOR.forEach((f, k) => {
    const yF = wy(f), yC = wy(CEIL[k]);
    for (const g of holed(X0, X1, Z0, Z1, hole, yF, true)) shell.push(tint(g, 0x56544e));          // floor
    for (const g of holed(X0, X1, Z0, Z1, hole, yC, false)) shell.push(tint(g, 0x7a776f));         // ceiling
    // outer walls; the top floor's west wall has the doorway from the ramp
    shell.push(tint(quad([X0, yF, Z0], [X1, yF, Z0], [X1, yC, Z0], [X0, yC, Z0]), 0x6f6b63), tint(quad([X0, yF, Z1], [X0, yC, Z1], [X1, yC, Z1], [X1, yF, Z1]), 0x6f6b63));
    shell.push(tint(quad([X1, yF, Z0], [X1, yF, Z1], [X1, yC, Z1], [X1, yC, Z0]), 0x67635c));
    if (k === 0) shell.push(tint(quad([X0, yF, Z0], [X0, yC, Z0], [X0, yC, RZ0], [X0, yF, RZ0]), 0x67635c), tint(quad([X0, yF, RZ1], [X0, yC, RZ1], [X0, yC, Z1], [X0, yF, Z1]), 0x67635c));
    else shell.push(tint(quad([X0, yF, Z0], [X0, yC, Z0], [X0, yC, Z1], [X0, yF, Z1]), 0x67635c));
    // lamps along the ceiling, always on
    for (let x = X0 + 6; x < X1 - 3; x += 9) for (const z of [Z0 + 8, (Z0 + Z1) / 2, Z1 - 8]) lamps.push(box(x - 1.2, x + 1.2, yC - 0.08, yC - 0.02, z - 0.15, z + 0.15));
    // the stairwell's walls in the earth between this floor's ceiling and the floor above
    if (k > 0) { const yA = wy(FLOOR[k - 1]); for (const [a, b] of [[[hole.x0, hole.z0], [hole.x1, hole.z0]], [[hole.x1, hole.z0], [hole.x1, hole.z1]], [[hole.x1, hole.z1], [hole.x0, hole.z1]], [[hole.x0, hole.z1], [hole.x0, hole.z0]]]) shell.push(tint(quad([a[0], yC, a[1]], [b[0], yC, b[1]], [b[0], yA, b[1]], [a[0], yA, a[1]]), 0x5f5b54)); }
    // a flight of stairs up the stairwell's east side to the floor above
    if (k > 0) { const yA = wy(FLOOR[k - 1]), n = 14, xs = hole.x1 - 1.4; for (let i = 0; i < n; i++) { const z = hole.z1 - (i + 1) * (hole.z1 - hole.z0) / n, y = yF + (i + 1) * (yA - yF) / n; shell.push(tint(box(xs, hole.x1, y - 0.25, y, z, z + (hole.z1 - hole.z0) / n), 0x8a857c)); } }
    // a railing round the stairwell
    for (const [x0, x1, z0, z1] of [[hole.x0, hole.x1, hole.z0 - 0.05, hole.z0], [hole.x0, hole.x1, hole.z1, hole.z1 + 0.05], [hole.x0 - 0.05, hole.x0, hole.z0, hole.z1]]) shell.push(tint(box(x0, x1, yF + 1.0, yF + 1.06, z0, z1), 0xc9a227));
  });
  // the stairwell's top is closed under the ground
  shell.push(tint(quad([hole.x0, wy(CEIL[0]), hole.z0], [hole.x1, wy(CEIL[0]), hole.z0], [hole.x1, wy(CEIL[0]), hole.z1], [hole.x0, wy(CEIL[0]), hole.z1]), 0x7a776f));
  // the ramp from the surface down to the top floor's doorway, with side walls and a head wall over the doorway
  const yTop = Ys - 0.04, yDoor = wy(FLOOR[0]), yHead = wy(CEIL[0]);
  const rampY = (x) => (x < RX0 + 1 ? yTop : yTop + (yDoor - yTop) * Math.min(1, (x - RX0 - 1) / (RX1 - RX0 - 1)));
  for (let i = 0; i < 8; i++) {
    const xa = RX0 + (RX1 - RX0) * i / 8, xb = RX0 + (RX1 - RX0) * (i + 1) / 8, ya = rampY(xa), yb = rampY(xb);
    ramp.push(quad([xa, ya, RZ0], [xa, ya, RZ1], [xb, yb, RZ1], [xb, yb, RZ0]));
    ramp.push(quad([xa, ya, RZ0], [xb, yb, RZ0], [xb, Ys + 0.9, RZ0], [xa, Ys + 0.9, RZ0]), quad([xa, ya, RZ1], [xa, Ys + 0.9, RZ1], [xb, Ys + 0.9, RZ1], [xb, yb, RZ1]));
  }
  ramp.push(quad([RX1, yHead, RZ0], [RX1, yHead, RZ1], [RX1, Ys + 0.9, RZ1], [RX1, Ys + 0.9, RZ0]));
  const stripes = []; for (let k = 0; k < 6; k++) { const z = RZ0 + 0.4 + k * (RZ1 - RZ0 - 0.8) / 5.5; stripes.push(box(RX1 - 0.06, RX1, yHead + 0.15, yHead + 0.5, z, z + 0.5)); }

  const inside = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, fog: false });
  const concrete = new THREE.MeshStandardMaterial({ color: 0xa39a86, roughness: 0.95, side: THREE.DoubleSide });
  const glow = new THREE.MeshBasicMaterial({ color: 0xfff3d6, fog: false });
  const below = new THREE.Group(); below.name = 'baseBelow';
  below.add(new THREE.Mesh(mergeGeometries(shell), inside), new THREE.Mesh(mergeGeometries(lamps), glow));
  group.add(below);
  const rampMesh = new THREE.Mesh(mergeGeometries(ramp), concrete); rampMesh.receiveShadow = true; group.add(rampMesh);
  group.add(new THREE.Mesh(mergeGeometries(stripes), new THREE.MeshStandardMaterial({ color: 0xe8b923 })));

  // ---- the ways the drone can fly: the ramp, the stairwell and the three floors ----
  // frame turned a quarter so that b runs east (+x) and a runs north (-z)
  const A = (mz) => -(mz * S), B = (mx) => mx * S;
  const fw = FLOOR.map(wy), cw = CEIL.map(wy);
  const sideWays = (along0, along1) => ['a0', 'a1', 'b0', 'b1'].flatMap((side) => FLOOR.map((_, k) => ({ side, a0: side[0] === 'a' ? along0[0] : along1[0], a1: side[0] === 'a' ? along0[1] : along1[1], y0: fw[k], y1: cw[k] })));
  // the three floors; Imaad's inner walls are added to them as blocks once his model has loaded
  const floorVols = FLOOR.map((_, k) => ({ a0: A(BZ[1]), a1: A(BZ[0]), b0: B(BX[0]), b1: B(BX[1]), open: false, ceil: cw[k], floor: () => fw[k], blocks: [],
    ways: k === 0 ? [{ side: 'b0', a0: A(RAMP.z[1]), a1: A(RAMP.z[0]), y0: fw[0], y1: cw[0] }] : [] }));
  spaces.push({ x: BASE.x, z: BASE.z, c: Math.cos(Math.PI / 2), s: Math.sin(Math.PI / 2), vols: [
    { a0: A(RAMP.z[1]), a1: A(RAMP.z[0]), b0: B(RAMP.x[0]), b1: B(RAMP.x[1]), open: true, wallTop: Ys + 0.9, floor: (b) => rampY(BASE.x + b),
      ways: [{ side: 'b0', a0: -1e9, a1: 1e9, y0: -1e9, y1: 1e9 }, { side: 'b1', a0: A(RAMP.z[1]), a1: A(RAMP.z[0]), y0: fw[0], y1: cw[0] }] },
    // the stairwell: open on every side at each floor, closed at its top and bottom
    { a0: A(SHAFT.z[1]), a1: A(SHAFT.z[0]), b0: B(SHAFT.x[0]), b1: B(SHAFT.x[1]), open: false, ceil: cw[0], floor: () => fw[2], ways: sideWays([B(SHAFT.x[0]), B(SHAFT.x[1])], [A(SHAFT.z[1]), A(SHAFT.z[0])]) },
    ...floorVols,
  ] });

  // nobody walks into the ramp's opening
  colliders.push([wx((RAMP.x[0] + RAMP.x[1]) / 2), wz((RAMP.z[0] + RAMP.z[1]) / 2), (RAMP.x[1] - RAMP.x[0]) * S / 2 + 0.3, (RAMP.z[1] - RAMP.z[0]) * S / 2 + 0.3, 1.0]);

  // ---- Imaad's models ----
  const loader = new GLTFLoader(), url = (f) => (opts.root || './') + 'models/glb/' + f;
  // every part in one layout (no index; position, normal and a plain rgb colour) so the parts merge
  const plain = (g0) => { let g = g0.index ? g0.toNonIndexed() : g0.clone(); const n = g.attributes.position.count, col = new Float32Array(n * 3), c = g.attributes.color;
    for (let i = 0; i < n; i++) { col[i * 3] = c ? c.getX(i) : 0.7; col[i * 3 + 1] = c ? c.getY(i) : 0.7; col[i * 3 + 2] = c ? c.getZ(i) : 0.7; }
    for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k);
    if (!g.attributes.normal) g.computeVertexNormals(); g.setAttribute('color', new THREE.BufferAttribute(col, 3)); return g; };
  // no sun reaches the floors, so the rooms' shading is baked from which way each face looks (lit from the ceiling lamps)
  const shadeByFacing = (g) => { const n = g.attributes.normal, c = g.attributes.color;
    for (let i = 0; i < c.count; i++) { const k = 0.55 + 0.4 * Math.max(0, n.getY(i)) + 0.12 * n.getX(i) + 0.06 * n.getZ(i); c.setXYZ(i, c.getX(i) * k, c.getY(i) * k, c.getZ(i) * k); } c.needsUpdate = true; };
  // wall slabs of a merged wall mesh: triangles whose boxes touch are joined, each group's box is one slab (world units)
  const slabs = (g) => { const p = g.attributes.position, n = p.count / 3, bx = [], par = [];
    for (let t = 0; t < n; t++) { const b = { x0: 1e9, x1: -1e9, y0: 1e9, y1: -1e9, z0: 1e9, z1: -1e9 };
      for (let j = 0; j < 3; j++) { const i = t * 3 + j, x = p.getX(i), y = p.getY(i), z = p.getZ(i); b.x0 = Math.min(b.x0, x); b.x1 = Math.max(b.x1, x); b.y0 = Math.min(b.y0, y); b.y1 = Math.max(b.y1, y); b.z0 = Math.min(b.z0, z); b.z1 = Math.max(b.z1, z); }
      bx.push(b); par.push(t); }
    // triangles that share a corner belong to the same box (walls that only touch at a junction stay apart)
    const find = (i) => { while (par[i] !== i) i = par[i] = par[par[i]]; return i; }, seen = new Map();
    for (let i = 0; i < p.count; i++) { const key = Math.round(p.getX(i) * 50) + ',' + Math.round(p.getY(i) * 50) + ',' + Math.round(p.getZ(i) * 50), t = Math.floor(i / 3);
      if (seen.has(key)) par[find(t)] = find(seen.get(key)); else seen.set(key, t); }
    const out = new Map();
    for (let i = 0; i < n; i++) { const r = find(i), b = bx[i], o = out.get(r);
      if (!o) out.set(r, { ...b, tris: [i] }); else { o.tris.push(i); o.x0 = Math.min(o.x0, b.x0); o.x1 = Math.max(o.x1, b.x1); o.y0 = Math.min(o.y0, b.y0); o.y1 = Math.max(o.y1, b.y1); o.z0 = Math.min(o.z0, b.z0); o.z1 = Math.max(o.z1, b.z1); } }
    return [...out.values()]; };
  // what makes each floor say what it is: rows of bunks with lockers (middle), a command table with wall screens (top),
  // painted bays for the vehicles (lowest). Simple boxes, merged into the rooms mesh; the screens are one lit mesh.
  const interior = () => {
    const solid = [], scr = [], col = (g, hex) => { g = g.toNonIndexed(); g.deleteAttribute('uv'); const c = new THREE.Color(hex), n = g.attributes.position.count, a = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) { a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; } g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g; };
    const box = (w, h, d, x, y, z, hex, list = solid) => list.push(col(new THREE.BoxGeometry(w, h, d).translate(x, y + h / 2, z), hex));
    // middle floor: three rows of two-tier bunks in the middle room (between its two walls, clear of the doorways), each with a locker
    for (let r = 0; r < 3; r++) for (let i = 0; i < 6; i++) { const x = BASE.x - 7.5 + i * 2.6, z = BASE.z - 10 + r * 3.0, y = fw[1];
      box(2.0, 0.12, 0.95, x, y + 0.45, z, 0x4a5a3a); box(2.0, 0.12, 0.95, x, y + 1.45, z, 0x4a5a3a);
      for (const dx of [-0.95, 0.95]) box(0.08, 1.9, 0.08, x + dx, y, z - 0.42, 0x3a3f44), box(0.08, 1.9, 0.08, x + dx, y, z + 0.42, 0x3a3f44);
      box(0.5, 1.8, 0.5, x + 1.3, y, z, 0x5b6670); }
    // top floor: a long command table and a wall of screens facing it
    { const x = wx(0.75), z = wz(-0.15), y = fw[0];
      box(6.0, 0.9, 2.2, x, y, z, 0x2f3540);
      for (let i = 0; i < 5; i++) box(1.6, 0.9, 0.06, x - 3.4 + i * 1.7, y + 1.3, wz(0.17) - 0.15, 0, scr);
      for (let i = 0; i < 5; i++) box(1.6, 0.9, 0.06, x - 3.4 + i * 1.7, y + 2.3, wz(0.17) - 0.15, 0, scr);
      for (let i = 0; i < 6; i++) box(0.5, 0.5, 0.5, x - 2.5 + i, y, z + 1.6, 0x24282e); }
    // lowest floor: yellow bay lines and a walkway stripe for the vehicles
    { const y = fw[2] + 0.01;
      for (let i = 0; i <= 8; i++) box(0.15, 0.01, 6.5, wx(-1.3) + i * 4.6, y, wz(0.22), 0xe8b923);
      box(38, 0.01, 0.2, wx(0.05), y, wz(0.22) - 3.4, 0xe8b923); }
    return { solid, screens: scr.length ? mergeGeometries(scr) : null }; };
  const meshes = (gltf) => { const out = {}; gltf.scene.updateMatrixWorld(true); gltf.scene.traverse((o) => { if (o.isMesh) { const g = plain(o.geometry); g.applyMatrix4(o.matrixWorld); out[o.name.replace(/_/g, ' ')] = g; } }); return out; }; // the loader writes spaces in names as _
  const place = (g, s, x, y, z, ry = 0) => { g.scale(s, s, s); g.rotateY(ry); g.translate(x, y, z); return g; };
  const lit = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 });
  const ready = Promise.all([
    loader.loadAsync(url('base_surface.glb')).then((gl) => {
      const m = meshes(gl), keep = ['Surface hangar', 'Guard tower', 'Tents', 'Radar dish', 'Entrance and fence'];
      const parts = keep.filter((k) => m[k]).map((k) => place(m[k], S, BASE.x, Ys - Y0 * S, BASE.z));
      const mesh = new THREE.Mesh(mergeGeometries(parts.map((g) => { if (g.attributes.uv) g.deleteAttribute('uv'); return g; })), lit); mesh.castShadow = mesh.receiveShadow = true; mesh.name = 'baseSurface'; group.add(mesh);
      // hangar, tower, tents and radar keep people out
      for (const k of ['Surface hangar', 'Guard tower', 'Tents', 'Radar dish']) if (m[k]) { m[k].computeBoundingBox(); const bb = m[k].boundingBox; colliders.push([(bb.min.x + bb.max.x) / 2, (bb.min.z + bb.max.z) / 2, (bb.max.x - bb.min.x) / 2, (bb.max.z - bb.min.z) / 2, bb.max.y - bb.min.y]); }
    }),
    loader.loadAsync(url('base_underground.glb')).then((gl) => {
      const m = meshes(gl), get = (keep) => keep.filter((k) => m[k]).map((k) => { const g = place(m[k], S, BASE.x, Ys - Y0 * S, BASE.z); if (g.attributes.uv) g.deleteAttribute('uv'); return g; });
      // Imaad's inner walls: drawn, and each wall slab stops the drone (slabs found by joining touching triangles)
      const walls = get(['Bunker walls'])[0], fittings = interior();
      // the outer walls are my shell's (with the doorway from the ramp), so only the inner ones become blocks
      const onShell = (bx) => { const cx = (bx.x0 + bx.x1) / 2, cz = (bx.z0 + bx.z1) / 2; return Math.min(Math.abs(cx - wx(BX[0])), Math.abs(cx - wx(BX[1]))) < 1.2 && bx.z1 - bx.z0 > bx.x1 - bx.x0 || Math.min(Math.abs(cz - wz(BZ[0])), Math.abs(cz - wz(BZ[1]))) < 1.2 && bx.x1 - bx.x0 > bx.z1 - bx.z0; };
      // a wall that runs right across a floor gets a doorway in its middle (his walls have none), so every room
      // can be reached from the stairwell; the slab is redrawn as two pieces either side of the door
      let wallG = walls;
      if (walls) { const drop = new Set(), pieces = [], wcol = walls.attributes.color ? [walls.attributes.color.getX(0), walls.attributes.color.getY(0), walls.attributes.color.getZ(0)] : [0.6, 0.6, 0.6];
        for (const bx of slabs(walls)) {
          if (Math.min(bx.x1 - bx.x0, bx.z1 - bx.z0) > 1.5 || onShell(bx)) continue;
          const alongX = bx.x1 - bx.x0 > bx.z1 - bx.z0, len = alongX ? bx.x1 - bx.x0 : bx.z1 - bx.z0, segs = [];
          if (len > 20) { const mid = alongX ? (bx.x0 + bx.x1) / 2 : (bx.z0 + bx.z1) / 2, h = K.DOOR_W / 2;
            for (const t of bx.tris) drop.add(t);
            segs.push(alongX ? { ...bx, x1: mid - h } : { ...bx, z1: mid - h }, alongX ? { ...bx, x0: mid + h } : { ...bx, z0: mid + h });
            for (const q of segs) { const g = new THREE.BoxGeometry(q.x1 - q.x0, q.y1 - q.y0, q.z1 - q.z0).toNonIndexed().translate((q.x0 + q.x1) / 2, (q.y0 + q.y1) / 2, (q.z0 + q.z1) / 2); g.deleteAttribute('uv');
              const c = new Float32Array(g.attributes.position.count * 3); for (let i = 0; i < c.length; i += 3) c.set(wcol, i); g.setAttribute('color', new THREE.BufferAttribute(c, 3)); pieces.push(g); }
          } else segs.push(bx);
          for (const q of segs) for (let k = 0; k < FLOOR.length; k++) if (q.y1 > fw[k] + 0.3 && q.y0 < cw[k] - 0.3)
            floorVols[k].blocks.push({ a0: -q.z1 + BASE.z, a1: -q.z0 + BASE.z, b0: q.x0 - BASE.x, b1: q.x1 - BASE.x, y0: q.y0, y1: q.y1 });
        }
        if (drop.size) { const keep = new THREE.BufferGeometry(), src = walls.attributes;
          for (const name of ['position', 'normal', 'color']) { const at = src[name], arr = []; for (let t = 0; t < at.count / 3; t++) if (!drop.has(t)) for (let j = 0; j < 3; j++) { const i = t * 3 + j; arr.push(at.getX(i), at.getY(i), at.getZ(i)); }
            keep.setAttribute(name, new THREE.Float32BufferAttribute(arr, 3)); }
          wallG = mergeGeometries([keep, ...pieces]); } }
      const rg = mergeGeometries([...get(['Barracks bunks', 'Command room', 'Underground vehicles']), ...(wallG ? [wallG] : []), ...fittings.solid]); shadeByFacing(rg);
      if (fittings.screens) { const sc = new THREE.Mesh(fittings.screens, new THREE.MeshBasicMaterial({ color: 0x7fd4ff, fog: false })); sc.name = 'baseScreens'; below.add(sc); }
      const rooms = new THREE.Mesh(rg, new THREE.MeshBasicMaterial({ vertexColors: true, fog: false })); rooms.name = 'baseRooms'; below.add(rooms);
      // the silo and its missile are seen from above through the silo's open mouth, so they are always drawn
      const silo = new THREE.Mesh(mergeGeometries(get(['Missile silo', 'Missile'])), new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide })); silo.name = 'baseSilo'; group.add(silo);
    }),
    loader.loadAsync(url('tank.glb')).then((gl) => { // two tanks parked by the hangar, guns along the base
      const m = meshes(gl), parts = Object.values(m).map((g) => { if (g.attributes.uv) g.deleteAttribute('uv'); return g; }), one = mergeGeometries(parts);
      const spots = [[-0.55, -0.72], [0.3, -0.72]]; const tanks = spots.map(([mx, mz]) => place(one.clone(), K.TANK_SCALE, wx(mx), Ys, wz(mz), -Math.PI / 2)); // guns towards the yard
      const mesh = new THREE.Mesh(mergeGeometries(tanks), lit); mesh.castShadow = mesh.receiveShadow = true; mesh.name = 'baseTanks'; group.add(mesh); details.push(mesh);
      for (const [mx, mz] of spots) colliders.push([wx(mx), wz(mz), 2.2, 3.0, 3]);
    }),
    Promise.all([loader.loadAsync(url('turret.glb')), loader.loadAsync(url('turret_far.glb'))]).then(([near, far]) => { // two turrets on the corners
      for (const [mx, mz, ph] of [[-2.05, -1.85, 0], [2.05, 1.85, 2.4]]) {
        const t = new THREE.Group(); t.position.set(wx(mx), Ys, wz(mz)); t.scale.setScalar(K.TURRET_SCALE); t.rotation.y = Math.atan2(mx, mz); // faces out of the base
        const lods = new THREE.LOD();
        for (const [gl, dist] of [[near, 0], [far, 120]]) {
          const m = meshes(gl), level = new THREE.Group();
          // Base, Turret and Barrels; the turret and barrels turn about the base's centre
          const keys = Object.keys(m); const baseG = m[keys[0]], top = new THREE.Group();
          baseG.computeBoundingBox(); const bb = baseG.boundingBox, pz = (bb.min.z + bb.max.z) / 2;
          level.add(new THREE.Mesh(baseG, lit));
          for (const k of keys.slice(1)) { const g = m[k]; g.translate(0, 0, -pz); top.add(new THREE.Mesh(g, lit)); }
          top.position.z = pz; level.add(top); level.userData.top = top; lods.addLevel(level, dist);
        }
        lods.traverse((o) => { if (o.isMesh) o.castShadow = true; });
        t.add(lods); group.add(t); details.push(t); movers.push({ lods, ph });
        colliders.push([wx(mx), wz(mz), 2.4, 2.4, 4.5]);
      }
    }),
  ]).catch((e) => console.warn('desert base models', e));

  function update(t, cam) {
    for (const mv of movers) for (const l of mv.lods.levels) l.object.userData.top.rotation.y = Math.sin(t * K.TURRET_SCAN_RATE + mv.ph) * K.TURRET_SCAN_RAD;
    if (cam) { const d = Math.hypot(cam.x - BASE.x, cam.z - BASE.z); below.visible = d < K.NEAR_M;
      const near = Math.hypot(d, cam.y - Ys) < K.DETAIL_M; for (const o of details) o.visible = near; } // tanks and turrets are a few pixels from further away
  }
  return { group, colliders, update, ready, levels: { surface: Ys, floors: fw, ceilings: cw }, ramp: { x: (RX0 + RX1) / 2, z: (RZ0 + RZ1) / 2, x0: RX0, x1: RX1 }, shaft: hole, centre: { x: BASE.x, z: BASE.z } }; // inner doorways are on z = centre.z
}
