import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { AIRPORT } from './world.js';
import { CAPS } from './caps.js';
import * as PLANE from './behaviours/aeroplane.js';

// The airport, built from Imaad's airfield and plane models (models/glb/airfield.glb, plane.glb).
// It lies inside the rail loop north of the city, between the city wall and the mountains, outside
// the walls: one runway east-west along the mountains, a parallel taxiway, an apron by the terminal,
// his terminal, jet bridge, control tower, hangar, service vehicles and windsock, and runway lights
// that come on at night. Steel mesh fences run round the field, with a solid wall on the terminal
// side and a guarded gate. Planes come in from the east over the sea, land westward, taxi to the
// apron, stand a while and leave again westward; only one plane uses the runway at a time.
// The runway and the buildings are scaled separately (the runway long, the buildings to people).

export const SETTINGS = {
  RUNWAY_SX: 11.4,          // metres per model unit along the runway (13.1 units -> 150 m)
  RUNWAY_SZ: 11.4,          // across it (0.78 units -> 9 m wide)
  BUILD_SCALE: 6,           // metres per model unit for the terminal, tower, hangar and vehicles
  BUILD_SPREAD: 10,         // how far apart the buildings stand, metres per model unit of his layout
  FENCE_H: 2.6,             // steel mesh fence height, metres
  WALL_H: 3.2,              // solid wall on the terminal side
};
const K = SETTINGS;

// layout in world metres (the runway along x)
export const LAYOUT = (() => {
  const { x, z, hw } = AIRPORT;
  return {
    x0: x - hw, x1: x + hw, z0: AIRPORT.z - AIRPORT.hd, z1: AIRPORT.z + AIRPORT.hd,
    runway: { x0: x - 70, x1: x + 70, z: AIRPORT.z + 15, w: 9 },        // south side of the field
    taxi: { x0: x - 67, x1: x + 67, z: AIRPORT.z + 2, w: 6 },           // parallel taxiway
    apron: { x0: x - 34, x1: x + 46, z0: AIRPORT.z - 13, z1: AIRPORT.z - 1 },     // (its east end added for the propeller plane)
    terminalZ: AIRPORT.z - 16,                                          // front of the terminal
    stands: [{ x: x - 16, z: AIRPORT.z - 4 }, { x: x + 8, z: AIRPORT.z - 4 }, { x: x + 36, z: AIRPORT.z - 6 }], // planes park nose to the terminal; the third is the propeller plane's
    gate: { x: x - hw, z: AIRPORT.z - 6 },                              // west side, by the river road
  };
})();

export function buildAirport(W, opts = {}) {
  const group = new THREE.Group(); group.name = 'airport';
  const L = LAYOUT, G = W.height(AIRPORT.x, AIRPORT.z) + 0.02;
  const colliders = [], planes = [];
  const col = (g, hex) => { g = g.index ? g.toNonIndexed() : g; if (g.attributes.uv) g.deleteAttribute('uv'); const c = new THREE.Color(hex), n = g.attributes.position.count, a = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; } g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g; };
  const slab = (x0, x1, z0, z1, y, hex) => col(new THREE.BoxGeometry(x1 - x0, 0.06, z1 - z0).translate((x0 + x1) / 2, y, (z0 + z1) / 2), hex);

  // ---- paving: runway, taxiway, its links, the apron and the gate road (one mesh) ----
  const R = L.runway, T = L.taxi, A = L.apron, pave = [];
  pave.push(slab(R.x0 - 4, R.x1 + 4, R.z - R.w / 2 - 1.5, R.z + R.w / 2 + 1.5, G + 0.02, 0x8a8a84)); // shoulders
  pave.push(slab(R.x0, R.x1, R.z - R.w / 2, R.z + R.w / 2, G + 0.05, 0x2f3134));
  pave.push(slab(T.x0, T.x1, T.z - T.w / 2, T.z + T.w / 2, G + 0.05, 0x3a3c3f));
  for (const lx of [T.x0 + 3, T.x1 - 3]) pave.push(slab(lx - T.w / 2, lx + T.w / 2, T.z, R.z, G + 0.05, 0x3a3c3f));
  pave.push(slab(A.x0, A.x1, A.z0, A.z1, G + 0.05, 0x56585b));
  pave.push(slab(L.x0 - 22, A.x0, L.gate.z - 3, L.gate.z + 3, G + 0.05, 0x3a3c3f));
  const paving = new THREE.Mesh(mergeGeometries(pave), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 })); paving.receiveShadow = true; group.add(paving);

  // ---- fences: steel mesh on three sides, a solid wall behind the terminal, a gate with a guard booth ----
  const posts = [], wires = [], solid = [];
  const fenceLine = (x0, z0, x1, z1, gap) => { const len = Math.hypot(x1 - x0, z1 - z0), n = Math.ceil(len / 4);
    for (let i = 0; i <= n; i++) { const f = i / n, x = x0 + (x1 - x0) * f, z = z0 + (z1 - z0) * f; if (gap && Math.abs(z - gap.z) < gap.w && Math.abs(x - gap.x) < 1) continue;
      posts.push(col(new THREE.CylinderGeometry(0.06, 0.06, K.FENCE_H, 5).translate(x, G + K.FENCE_H / 2, z), 0x8d949b)); }
    for (let h = 0.3; h <= K.FENCE_H; h += 0.45) wires.push(x0, G + h, z0, x1, G + h, z1); // mesh wires, see-through
  };
  const gw = 4; // half the gate's width
  fenceLine(L.x0, L.z1, L.x1, L.z1);                      // south, along the runway
  fenceLine(L.x1, L.z0, L.x1, L.z1);                      // east
  fenceLine(L.x0, L.gate.z + gw, L.x0, L.z1);             // west, south of the gate
  fenceLine(L.x0, L.z0, L.x0, L.gate.z - gw);             // west, north of the gate
  solid.push(col(new THREE.BoxGeometry(L.x1 - L.x0, K.WALL_H, 0.4).translate((L.x0 + L.x1) / 2, G + K.WALL_H / 2, L.z0), 0xb9b2a3)); // the wall behind the terminal
  solid.push(col(new THREE.BoxGeometry(2.2, 2.6, 2.2).translate(L.x0 - 3.5, G + 1.3, L.gate.z - gw - 2), 0xd8d2c4));                 // guard booth
  solid.push(col(new THREE.BoxGeometry(2.6, 0.2, 2.6).translate(L.x0 - 3.5, G + 2.7, L.gate.z - gw - 2), 0x6b6f74));
  solid.push(col(new THREE.BoxGeometry(0.12, 0.12, gw * 2).translate(L.x0, G + 1.0, L.gate.z), 0xd0201a));                     // barrier arm
  for (const s of [-1, 1]) solid.push(col(new THREE.BoxGeometry(0.6, 2.8, 0.6).translate(L.x0, G + 1.4, L.gate.z + s * (gw + 0.3)), 0x8d949b));
  group.add(new THREE.Mesh(mergeGeometries([...posts, ...solid]), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7, metalness: 0.3 })));
  const wireGeo = new THREE.BufferGeometry(); wireGeo.setAttribute('position', new THREE.Float32BufferAttribute(wires, 3));
  group.add(new THREE.LineSegments(wireGeo, new THREE.LineBasicMaterial({ color: 0x9aa2aa, transparent: true, opacity: 0.55 })));
  // people and vehicles keep out of the field (the gate is the way in)
  colliders.push([(L.x0 + L.x1) / 2, (L.z0 + L.z1) / 2, (L.x1 - L.x0) / 2, (L.z1 - L.z0) / 2, K.FENCE_H]);

  // ---- Imaad's models ----
  const loader = new GLTFLoader(), url = (f) => (opts.root || './') + 'models/glb/' + f;
  const parts = (gl) => { const out = {}; gl.scene.updateMatrixWorld(true); gl.scene.traverse((o) => { if (!o.isMesh) return;
    let g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone(); g.applyMatrix4(o.matrixWorld);
    const n = g.attributes.position.count, c = g.attributes.color, a = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { a[i * 3] = c ? c.getX(i) : 0.7; a[i * 3 + 1] = c ? c.getY(i) : 0.7; a[i * 3 + 2] = c ? c.getZ(i) : 0.7; }
    for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k);
    if (!g.attributes.normal) g.computeVertexNormals(); g.setAttribute('color', new THREE.BufferAttribute(a, 3)); out[o.name.replace(/_/g, ' ')] = g; });
    return out; };
  // his airfield has the terminal on +z of the runway; here it is north (-z), so his layout is turned half round
  const RUN_MZ = -3.81;                                       // centre line of his runway
  const ground = (g) => { g.translate(0, 0, -RUN_MZ); g.scale(K.RUNWAY_SX, 1, K.RUNWAY_SZ); g.rotateY(Math.PI); g.translate(AIRPORT.x, G - 0.07 + 0.04, R.z); return g; };
  const building = (g, mx, mz, wz) => { g.translate(-mx, -0.07, -mz); g.scale(K.BUILD_SCALE, K.BUILD_SCALE, K.BUILD_SCALE); g.rotateY(Math.PI); g.translate(AIRPORT.x - mx * K.BUILD_SPREAD, G, wz); return g; };
  const centre = (g) => { g.computeBoundingBox(); const b = g.boundingBox; return [(b.min.x + b.max.x) / 2, (b.min.z + b.max.z) / 2, b]; };
  let lightMat = null, glassMat = null;
  const ready = Promise.all([
    loader.loadAsync(url('airfield.glb')).then((gl) => {
      const m = parts(gl);
      // runway markings and edge lights, stretched along the runway; his grass, asphalt and taxi line are replaced by the paving above
      const marks = new THREE.Mesh(ground(m['Runway markings']), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8 })); group.add(marks);
      lightMat = new THREE.MeshStandardMaterial({ vertexColors: true, emissive: 0xfff0c0, emissiveIntensity: 0 });
      group.add(new THREE.Mesh(ground(m['Runway lights']), lightMat));
      // buildings, at people's size, spread along the north side
      const solidParts = [], glass = [];
      const tc = centre(m['Terminal']);
      for (const k of ['Terminal', 'Terminal roof', 'Jet bridge', 'Hangar', 'Hangar door', 'Tower shaft', 'Service vehicles', 'Windsock', 'Terminal glass', 'Tower glass']) {
        const g = m[k]; if (!g) continue;
        // each piece keeps its place relative to the terminal, apart from the spread along the runway
        const [cx, cz] = centre(g), off = cz - tc[1];
        let wz = L.terminalZ - off * K.BUILD_SCALE;
        if (k === 'Service vehicles') wz = (A.z0 + A.z1) / 2 + 3;            // on the apron
        if (k === 'Windsock') wz = T.z - 6;                                    // by the taxiway
        if (k === 'Jet bridge') wz = L.terminalZ + 4;
        const placed = building(g, cx, cz, wz);
        (k.includes('glass') ? glass : solidParts).push(placed);
      }
      const bm = new THREE.Mesh(mergeGeometries(solidParts), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8 })); bm.castShadow = bm.receiveShadow = true; bm.name = 'airportBuildings'; group.add(bm);
      glassMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.2, metalness: 0.3, emissive: 0xffd9a0, emissiveIntensity: 0 });
      group.add(new THREE.Mesh(mergeGeometries(glass), glassMat));
      // the buildings keep people out
      for (const g of solidParts) { const [, , b] = centre(g); if (b.max.y - G > 1.5) colliders.push([(b.min.x + b.max.x) / 2, (b.min.z + b.max.z) / 2, (b.max.x - b.min.x) / 2, (b.max.z - b.min.z) / 2, b.max.y - G]); }
    }),
    loader.loadAsync(url('plane.glb')).then((gl) => {
      const m = parts(gl), all = mergeGeometries(Object.values(m));
      // re-centre: his plane stands off the origin, nose to -X, wheels at y 0.07
      const [cx, cz] = centre(m['Fuselage']); all.translate(-cx, -0.07, -cz); all.scale(PLANE.SETTINGS.SCALE, PLANE.SETTINGS.SCALE, PLANE.SETTINGS.SCALE);
      const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0.2 });
      for (let i = 0; i < Math.min(CAPS.planes ?? 2, 2); i++) { // the jets take the first two stands
        const g = new THREE.Group(); g.rotation.order = 'YZX'; const body = new THREE.Mesh(all, mat); body.castShadow = true; g.add(body); group.add(g);
        planes.push(PLANE.make(g, i, L, G));
      }
    }),
    // Imaad's propeller plane (models/glb/prop_plane.glb, a light copy of his 232,000-triangle model at about
    // 7,100 triangles, and prop_plane_far.glb at about 1,800 for far off): its propeller and spinner are kept
    // apart and turn about the nose; his model's own rocking is left out
    CAPS.propPlanes > 0 && Promise.all([loader.loadAsync(url('prop_plane.glb')), loader.loadAsync(url('prop_plane_far.glb'))]).then(([near, far]) => {
      const S = PLANE.SETTINGS.PROP.SCALE, mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.45, metalness: 0.15 });
      const split = (gl) => { gl.scene.updateMatrixWorld(true); const sp = gl.scene.getObjectByName('Spinner'), pv = new THREE.Vector3(); sp.getWorldPosition(pv); const body = [], spin = [];
        gl.scene.traverse((o) => { if (!o.isMesh) return; let g = o.geometry.clone(); g.applyMatrix4(o.matrixWorld); for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'color'].includes(k)) g.deleteAttribute(k);
          if (!g.attributes.color) { const n = g.attributes.position.count; g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * 3).fill(0.8), 3)); }
          if (g.attributes.color.itemSize === 4) { const c = g.attributes.color, a = new Float32Array(c.count * 3); for (let i = 0; i < c.count; i++) { a[i * 3] = c.getX(i); a[i * 3 + 1] = c.getY(i); a[i * 3 + 2] = c.getZ(i); } g.setAttribute('color', new THREE.BufferAttribute(a, 3)); }
          g = g.index ? g.toNonIndexed() : g; (o.name === 'Spinner' || o.name === 'Propeller' || o.parent?.name === 'Spinner' ? spin : body).push(g); });
        const b = mergeGeometries(body), s = mergeGeometries(spin); s.translate(-pv.x, -pv.y, -pv.z); return { b, s, pv }; };
      const N = split(near), F = split(far);
      const g = new THREE.Group(); g.rotation.order = 'YZX'; const turn = new THREE.Group(); turn.rotation.y = Math.PI; turn.scale.setScalar(S); g.add(turn); // his plane's nose is +X; the planes here fly nose to -X
      const lod = new THREE.LOD(), nearG = new THREE.Group(), farG = new THREE.Group();
      const spinN = new THREE.Group(), spinF = new THREE.Group(); spinN.position.copy(N.pv); spinF.position.copy(F.pv);
      const bn = new THREE.Mesh(N.b, mat); bn.castShadow = true; nearG.add(bn); spinN.add(new THREE.Mesh(N.s, mat)); nearG.add(spinN);
      farG.add(new THREE.Mesh(F.b, mat)); spinF.add(new THREE.Mesh(F.s, mat)); farG.add(spinF);
      lod.addLevel(nearG, 0); lod.addLevel(farG, 120); turn.add(lod); group.add(g);
      const spinBoth = { rotation: { get x() { return spinN.rotation.x; }, set x(v) { spinN.rotation.x = v; spinF.rotation.x = v; } } };
      planes.push(PLANE.make(g, 2, L, G, { k: PLANE.SETTINGS.PROP, spin: spinBoth })); // stand 2, whichever model loads first
    }),
  ]).catch((e) => console.warn('airport', e));

  const control = PLANE.control(planes, LAYOUT);
  function update(dt, t, night) {
    if (lightMat) lightMat.emissiveIntensity = night > 0.25 ? 2.2 : 0;
    if (glassMat) glassMat.emissiveIntensity = night * 0.8;
    control.update(dt, t);
  }
  return { group, colliders, ready, update, planes, ground: G, layout: LAYOUT, control };
}
