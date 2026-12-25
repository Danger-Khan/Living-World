import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { NEWSITES, setGroundHoles } from './world.js';
import { spaces } from './underground.js';
import { asphaltMaterial, roadAlong } from './asphalt.js';

// The new land north-east of the city (Imaad, 25 Dec: "expand the island"). A road leaves the city
// by a new gate in the north wall, passes the school campus gate and runs out to the industrial
// area: his factory and factory estate side by side, with his truck yard in front of them. One of
// the yard's trucks drives out to the factories' loading doors and back in working hours; the rest
// stand parked. Everything here is outside the city wall and away from homes. Planes come in to
// land along z = -103, so nothing tall stands near that line.

export const SETTINGS = {
  ROAD_W: 8,                 // width of the new roads, metres
  WORK: [8, 18],             // the yard truck's working hours
  TRUCK_SPEED: 6,            // m/s on the yard roads (about 22 km/h)
  TRUCK_WAIT: [40, 120],     // seconds it stands at a loading door or back in its bay
  DRAW_M: 700,               // beyond this the buildings here are not drawn
};
const K = SETTINGS;

// centre lines [x, z]; the first leaves the city by the new north gate
export const ROADS = [
  [[310, -48], [310, -116]],                 // north road, from the city's north gate
  [[306, -116], [390, -116]],                // east, past the campus gate
  [[386, -112], [386, -212]],                // north to the industrial area
  [[382, -208], [566, -208]],                // along the front of the factory and the estate
  [[386, -163], [437, -163]],                // into the truck yard
  [[318, -116], [318, -128]],                // up to the campus gate
  [[386, -208], [386, -330], [420, -330], [420, -376], [496, -376]], // on past the factories to the university
  [[489, -376], [489, -386]],                // up to the university gate
];
export const NORTH_GATE_X = 310;
const DOCKS = [[425, -210], [530, -210]];    // in front of the factory's warehouse and the estate's loading doors

export function buildNewLand(W, app, opts = {}) {
  const group = new THREE.Group(); group.name = 'newland';
  const colliders = [], footprints = [], meshes = [], movers = [];

  // ---- roads: one mesh, and each one a road the traffic can use ----
  const ribbons = [], polylines = [];
  ROADS.forEach((line, ri) => {
    const pts = [];
    for (let s = 0; s + 1 < line.length; s++) {
      const [ax, az] = line[s], [bx, bz] = line[s + 1], L = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.ceil(L / 2));
      for (let k = s ? 1 : 0; k <= n; k++) pts.push([ax + (bx - ax) * k / n, az + (bz - az) * k / n]);
      if (s + 2 < line.length) { /* corner: the ribbon turns at the next point */ }
    }
    const { along, mark } = roadAlong(pts, K.ROAD_W), hw = K.ROAD_W / 2, pos = [], ar = [], idx = [], poly = [];
    pts.forEach((p, k) => {
      const q = pts[Math.min(k + 1, pts.length - 1)], o = pts[Math.max(k - 1, 0)], dx = q[0] - o[0], dz = q[1] - o[1], l = Math.hypot(dx, dz) || 1;
      const nx = -dz / l, nz = dx / l, y = W.h(p[0], p[1]) + 0.25 + ri * 0.012;
      pos.push(p[0] - nx * hw, y, p[1] - nz * hw, p[0] + nx * hw, y, p[1] + nz * hw);
      ar.push(-hw, along[k], hw, mark[k], hw, along[k], hw, mark[k]);
      if (k) { const a = (k - 1) * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } // wound to face up
      poly.push([p[0], y, p[1]]);
      if (k % 2 === 0) footprints.push([p[0], p[1], hw + 1.5, hw + 1.5]);
    });
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aRoad', new THREE.Float32BufferAttribute(ar, 4)); g.setIndex(idx); g.computeVertexNormals();
    ribbons.push(g); polylines.push(poly);
  });
  const roadMesh = new THREE.Mesh(mergeGeometries(ribbons), asphaltMaterial()); roadMesh.receiveShadow = true; roadMesh.name = 'newlandRoads'; group.add(roadMesh);
  // the long roads carry traffic; the short spurs into the yard and the campus do not
  const roads = polylines.filter((p, i) => i < 4 || i === 6);

  // paved ground where no grass or flowers grow: the yards and pads, and the roads with their verges
  const PAVED = [['factory', 2.8, 2.1], ['estate', 2.94, 2.2], ['truckYard', 6.67, 4.76], ['campus', 3, 2], ['university', 6.25, 5.8]].map(([k, hx, hz]) => { const s = NEWSITES[k]; return [s.x, s.z, hx * s.scale + 1, hz * s.scale + 1]; });
  const roadSegs = []; for (const line of ROADS) for (let i = 1; i < line.length; i++) roadSegs.push([...line[i - 1], ...line[i]]);
  app.noGrass = (x, z) => {
    if (x < 250 || z > -40) return false;
    for (const [cx, cz, hx, hz] of PAVED) if (Math.abs(x - cx) < hx && Math.abs(z - cz) < hz) return true;
    for (const [ax, az, bx, bz] of roadSegs) { const dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz || 1, u = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l2)); if (Math.hypot(x - ax - dx * u, z - az - dz * u) < K.ROAD_W / 2 + 0.6) return true; }
    return false;
  };
  // the sites keep trees and props off
  for (const s of Object.values(NEWSITES)) footprints.push([s.x, s.z, s.hw + 2, s.hd + 2]);

  // ---- Imaad's models ----
  const loader = new GLTFLoader(), url = (f) => (opts.root || './') + 'models/glb/' + f;
  const parts = (gl) => { const out = {}; gl.scene.updateMatrixWorld(true); gl.scene.traverse((o) => { if (!o.isMesh) return;
    let g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone(); g.applyMatrix4(o.matrixWorld);
    const n = g.attributes.position.count, c = g.attributes.color, a = new Float32Array(n * 3);
    let col = null; if (!c && o.material?.color) col = o.material.color;
    for (let i = 0; i < n; i++) { a[i * 3] = c ? c.getX(i) : col ? col.r : 0.7; a[i * 3 + 1] = c ? c.getY(i) : col ? col.g : 0.7; a[i * 3 + 2] = c ? c.getZ(i) : col ? col.b : 0.7; }
    for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k);
    if (!g.attributes.normal) g.computeVertexNormals(); g.setAttribute('color', new THREE.BufferAttribute(a, 3)); out[o.name.replace(/_/g, ' ')] = g; });
    return out; };
  const groundOf = (s) => (s.h != null ? s.h : W.height(s.x, s.z));
  // his model to the world: scaled, turned (ry), its own ground level (y0, in his units) on the site's level ground
  const place = (g, s) => { g.scale(s.scale, s.scale, s.scale); if (s.ry) g.rotateY(s.ry); g.translate(s.x, groundOf(s) - 0.02 - (s.y0 || 0) * s.scale + (s.yOff || 0), s.z); return g; };
  const solidMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8 });
  const glowMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.3, emissive: 0xffd9a0, emissiveIntensity: 0 });
  // parts walkers and the drone cannot pass through, with how far to keep them out
  const block = (g, h) => { g.computeBoundingBox(); const b = g.boundingBox; colliders.push([(b.min.x + b.max.x) / 2, (b.min.z + b.max.z) / 2, (b.max.x - b.min.x) / 2, (b.max.z - b.min.z) / 2, h ?? Math.max(2, b.max.y - b.min.y)]); };
  const addSite = (name, geos) => {
    const m = new THREE.Mesh(mergeGeometries(geos), solidMat); m.castShadow = m.receiveShadow = true; m.name = name; group.add(m); meshes.push(m); return m;
  };

  let truck = null, glow = null, glow2 = null, underground = null, basement = null;
  const glowMat2 = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.3, emissive: 0xfff2d8, emissiveIntensity: 0 });
  const SOLID = {
    factory: ['Factory hall', 'Sawtooth roof', 'Chimneys', 'Storage tanks', 'Silo', 'Warehouse', 'Crane'],
    estate: ['Factories', 'Sawtooth roofs', 'Chimneys', 'Warehouse', 'Warehouse roof'],
    truckYard: ['Warehouses', 'Warehouse roofs'],
    hospital: ['Hospital Building', 'Roof Units'],
    university: [],                                   // its buildings block walkers triangle by triangle (below)
    campus: ['Kindergarten', 'Primary Block', 'High School Block', 'College Block', 'Library', 'Hostel', 'Clock Tower', 'Gate Pillars'],
  };
  // pitch markings as clean white strips: the touch lines, the halfway line and the centre circle (his units)
  function pitchLines(s, [x0, x1, z0, z1], y) {
    const w = 0.012, out = [], strip = (a0, a1, b0, b1) => { const g = new THREE.BoxGeometry(a1 - a0, 0.004, b1 - b0).translate((a0 + a1) / 2, y, (b0 + b1) / 2).toNonIndexed(); g.deleteAttribute('uv'); return g; };
    out.push(strip(x0, x1, z0, z0 + w), strip(x0, x1, z1 - w, z1), strip(x0, x0 + w, z0, z1), strip(x1 - w, x1, z0, z1), strip((x0 + x1) / 2 - w / 2, (x0 + x1) / 2 + w / 2, z0, z1));
    const r = Math.min(x1 - x0, z1 - z0) * 0.16, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
    for (let k = 0; k < 24; k++) { const a = k / 24 * Math.PI * 2, b = (k + 1) / 24 * Math.PI * 2, mx = cx + r * Math.cos((a + b) / 2), mz = cz + r * Math.sin((a + b) / 2);
      const g = new THREE.BoxGeometry(r * (b - a) * 1.05, 0.004, w).toNonIndexed(); g.deleteAttribute('uv'); g.rotateY(-(a + b) / 2 + Math.PI / 2); g.translate(mx, y, mz); out.push(g); }
    const g = mergeGeometries(out), c = new Float32Array(g.attributes.position.count * 3).fill(0.95); g.setAttribute('color', new THREE.BufferAttribute(c, 3)); return place(g, s);
  }
  let geosExtra = [];
  const load = (file, key, fn) => loader.loadAsync(url(file)).then((gl) => {
    const m = parts(gl), s = NEWSITES[key], geos = []; geosExtra = [];
    for (const [n, g] of Object.entries(m)) { if (fn && fn(n, g, s)) continue; place(g, s); geos.push(g); if (SOLID[key].includes(n)) block(g); }
    addSite(key, geos.concat(geosExtra));
  }).catch((e) => console.warn('new land model', file, e.message));

  const ready = Promise.all([
    load('factory.glb', 'factory'),
    load('industrial_estate.glb', 'estate'),
    load('school_campus.glb', 'campus', (n, g, s) => {
      if (n === 'Hostel Windows') { place(g, s); glow = new THREE.Mesh(g, glowMat); group.add(glow); return true; } // the hostel's windows light up at night
      if (n === 'Field Lines') { geosExtra.push(pitchLines(s, [-1.21, 0.41, 0.64, 1.65], 0.07)); return true; } // his thin pitch markings, redrawn as clean strips
      return false;
    }),
    load('hospital.glb', 'hospital', (n, g, s) => {
      if (n === 'Road' || n === 'Site Ground' || n === 'Path' || n === 'Basement Ceiling') return true; // the new road runs where his did; the ground and the ceiling are cut round the ramp below
      if (n === 'Windows') { place(g, s); glow2 = new THREE.Mesh(g, glowMat2); group.add(glow2); meshes.push(glow2); return true; }
      if (/^Ambulance /.test(n)) { (A.raw || (A.raw = [])).push(g); return true; }
      if (/^(Basement|Parking|Parked|Car Ramp)/.test(n)) { place(g, s); (basement || (basement = [])).push(g); return true; } // below ground: lit by its own lamps
      return false;
    }).then(() => { makeAmbulance(); hospitalCeiling(); if (basement) hospitalBasement(); }),
    load('university_campus.glb', 'university', (n, g, s) => {
      if (n === 'Grass Tufts' || n === 'Door Handles') return true;                   // too small to see at this size
      if (n === 'Lamp Bulbs' || n === 'Block Lamps') { place(g, s); U.lamps.push(g); return true; }
      if (/^(Door|Gate) (Left|Right)$/.test(n)) { place(g, s); U.movers.push({ n, g }); return true; }
      if (n === 'Fountain Water') { place(g, s); U.water = g; return true; }
      if (n === 'Facility Door Glass') { place(g, s); U.glass = g; return true; }
      if (/Fence/.test(n) && !/Concrete/.test(n)) { const c = g.attributes.color; for (let i = 0; i < c.count; i++) c.setXYZ(i, 0.12, 0.12, 0.13); } // his iron fence, dark
      if (UNI_SOLID.includes(n)) { place(g, s); blockTris(g, s); geosU.push(g); return true; }
      return false;
    }).then(() => buildUniversity()),
    load('truck_yard.glb', 'truckYard', (n, g, s) => {
      if (!/^Truck /.test(n)) return false;
      g.userData.cab = n === 'Truck cabs'; (truck || (truck = { raw: [] })).raw.push(g); return true;
    }),
  ]).then(() => { if (truck) makeTrucks(); });

  // ---- the hospital (Imaad's model), facing the industrial road. Its basement car park lies under
  // the ground; the drone can fly down the ramp under the entrance canopy, as in the city's car parks ----
  const H = NEWSITES.hospital, HG = groundOf(H), HS = H.scale;
  const hw = (mx, mz) => [H.x - mx * HS, H.z - mz * HS];                 // his units to the world (turned half round)
  const HOSPITAL_PAD = { x: hw(-1.035, 0)[0], z: H.z, y: HG + (1.285 - 0.56) * HS + 0.02, r: 0.235 * HS };
  { // the opening over the ramp (his ramp: x -0.15..0.15, z -0.08..0.61; floor from y 0.02 up to 0.56)
    const fl = HG - (0.56 - 0.04) * HS, ceil = HG - (0.56 - 0.50) * HS, rb0 = -0.61 * HS, rb1 = 0.08 * HS, ra = 0.15 * HS;
    setGroundHoles([{ x: H.x, z: H.z + (rb0 + rb1) / 2, ry: 0, hw: ra, hl: (rb1 - rb0) / 2 }]);
    const rampY = (b) => HG + (fl - HG) * Math.min(1, Math.max(0, (b - rb0) / (rb1 - rb0)));
    const A0 = -1.53 * HS, A1 = 1.53 * HS, B0 = -0.84 * HS, B1 = 0.87 * HS, win = { y0: fl, y1: ceil };
    spaces.push({ x: H.x, z: H.z, c: 1, s: 0, vols: [
      { a0: -ra, a1: ra, b0: rb0, b1: rb1, open: true, wallTop: HG + 0.9, floor: rampY,
        ways: [{ side: 'b0', a0: -1e9, a1: 1e9, y0: -1e9, y1: 1e9 }, { side: 'b1', a0: -ra, a1: ra, ...win }] },
      { a0: A0, a1: A1, b0: rb1, b1: B1, open: false, ceil, floor: () => fl,            // the main deck, below the ramp's foot
        ways: [{ side: 'b0', a0: -ra, a1: ra, ...win }, { side: 'b0', a0: A0, a1: -ra, ...win }, { side: 'b0', a0: ra, a1: A1, ...win }] },
      { a0: A0, a1: -ra, b0: B0, b1: rb1, open: false, ceil, floor: () => fl, ways: [{ side: 'b1', a0: A0, a1: -ra, ...win }] }, // beside the ramp
      { a0: ra, a1: A1, b0: B0, b1: rb1, open: false, ceil, floor: () => fl, ways: [{ side: 'b1', a0: ra, a1: A1, ...win }] },
    ] });
    colliders.push([H.x, H.z + (rb0 + rb1) / 2, ra + 0.3, (rb1 - rb0) / 2 + 0.3, 1.0]); // nobody walks into the opening
    HOSPITAL_PAD.basement = { floor: fl, ceil };
  }
  function hospitalBasement() { // no sun reaches it: its shading is baked from which way each face looks, as under the ceiling lamps
    const g = mergeGeometries(basement), n = g.attributes.normal, c = g.attributes.color;
    for (let i = 0; i < c.count; i++) { const k = 0.5 + 0.35 * Math.max(0, n.getY(i)) + 0.12 * Math.abs(n.getX(i)) + 0.06 * Math.abs(n.getZ(i)); c.setXYZ(i, c.getX(i) * k, c.getY(i) * k, c.getZ(i) * k); }
    const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true })); m.name = 'hospitalBasement'; group.add(m); meshes.push(m);
  }
  function hospitalCeiling() { // his ceiling, with the ramp's opening left out
    const y = HG - 0.06 * HS - 0.2, parts = [[-1.53, -0.15, -0.84, 0.84], [0.15, 1.53, -0.84, 0.84], [-0.15, 0.15, -0.84, -0.08]];
    const geos = parts.map(([x0, x1, z0, z1]) => { const [ax, az] = hw(x0, z0), [bx, bz] = hw(x1, z1);
      const g = new THREE.BoxGeometry(Math.abs(bx - ax), 0.4, Math.abs(bz - az)).translate((ax + bx) / 2, y, (az + bz) / 2).toNonIndexed(); g.deleteAttribute('uv');
      const c = new Float32Array(g.attributes.position.count * 3).fill(0.55); g.setAttribute('color', new THREE.BufferAttribute(c, 3)); return g; });
    const m = new THREE.Mesh(mergeGeometries(geos), new THREE.MeshBasicMaterial({ vertexColors: true })); group.add(m); meshes.push(m);
  }
  // the ambulance: out to the city's north gate on a call, and back to its place in front
  const A = mover({ speed: 9, waitAt: [90, 360], firstWait: 120, route: () => [[A.home.x, A.home.z], [390, -206], [390, -118], [312, -118], [312, -62]],
    y: (x, z) => W.h(x, z) + 0.25 });
  function makeAmbulance() {
    if (!A.raw) return;
    const g = mergeGeometries(A.raw); g.computeBoundingBox(); const b = g.boundingBox, cx = (b.min.x + b.max.x) / 2, cz = (b.min.z + b.max.z) / 2;
    const home = hw(cx, cz); A.home = { x: home[0], z: home[1] };
    g.translate(-cx, -b.min.y, -cz); g.scale(HS, HS, HS); // his ambulance lies along x; it stands turned with the building
    A.mesh = new THREE.Mesh(g, solidMat); A.mesh.castShadow = true; A.mesh.name = 'ambulance'; group.add(A.mesh);
    A.yaw = Math.PI; A.mesh.rotation.y = A.yaw; A.mesh.position.set(A.home.x, W.h(A.home.x, A.home.z) + 0.25, A.home.z);
    const lg = new THREE.Mesh(new THREE.SphereGeometry(0.25, 8, 6), new THREE.MeshBasicMaterial({ color: 0x3aa0ff })); lg.position.set(0, (b.max.y - b.min.y) * HS + 0.15, 0); A.mesh.add(lg); A.light = lg; lg.visible = false;
  }

  // ---- the university (Imaad's model): gates and doors that slide open when people come near by
  // day, lamps that glow at night, a fountain that plays, glass doors you can see through, and the
  // name on the gate sign. Its mosque is one of the places where people gather to pray. ----
  const UNI_SOLID = ['Campus Fence', 'Main Hall', 'Portico', 'Gym', 'Classrooms', 'Hostels', 'Departments', 'Convocation Hall', 'Conference Rooms', 'Parking Building', 'Mosque', 'Water Tank', 'Plaza Statue', 'Tower Roof'];
  const U = { lamps: [], movers: [], water: null, glass: null, doors: [], open: 0, near: false }, geosU = [];
  // a building's walls block walkers and the drone triangle by triangle, so the lanes between buildings stay open
  function blockTris(g, s) { const p = g.attributes.position, G = groundOf(s);
    for (let i = 0; i < p.count; i += 3) { let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9, y1 = -1e9; for (let k = 0; k < 3; k++) { x0 = Math.min(x0, p.getX(i + k)); x1 = Math.max(x1, p.getX(i + k)); z0 = Math.min(z0, p.getZ(i + k)); z1 = Math.max(z1, p.getZ(i + k)); y1 = Math.max(y1, p.getY(i + k)); }
      if (y1 - G < 0.6) continue; colliders.push([(x0 + x1) / 2, (z0 + z1) / 2, Math.max(0.25, (x1 - x0) / 2), Math.max(0.25, (z1 - z0) / 2), Math.max(2, y1 - G)]); } }
  const UNI_NAME = 'University of Engineering and Technology';
  function buildUniversity() {
    const s = NEWSITES.university, G = groundOf(s);
    if (geosU.length) { const m = new THREE.Mesh(mergeGeometries(geosU), solidMat); m.castShadow = m.receiveShadow = true; m.name = 'universityBuildings'; group.add(m); meshes.push(m); }
    if (U.lamps.length) { U.lampMesh = new THREE.Mesh(mergeGeometries(U.lamps), new THREE.MeshStandardMaterial({ vertexColors: true, emissive: 0xfff0c8, emissiveIntensity: 0 })); group.add(U.lampMesh); meshes.push(U.lampMesh); }
    if (U.glass) { const m = new THREE.Mesh(U.glass, new THREE.MeshStandardMaterial({ vertexColors: true, transparent: true, opacity: 0.35, roughness: 0.1, depthWrite: false })); group.add(m); meshes.push(m); }
    if (U.water) { U.water.computeBoundingBox(); const b = U.water.boundingBox, c = new THREE.Vector3((b.min.x + b.max.x) / 2, b.min.y, (b.min.z + b.max.z) / 2); U.water.translate(-c.x, -c.y, -c.z);
      U.waterMesh = new THREE.Mesh(U.water, new THREE.MeshStandardMaterial({ vertexColors: true, transparent: true, opacity: 0.8, roughness: 0.05 })); U.waterMesh.position.copy(c); group.add(U.waterMesh); meshes.push(U.waterMesh); }
    // gates and doors: each leaf slides sideways by its own width, the left one left and the right one right
    for (const { n, g } of U.movers) { g.computeBoundingBox(); const b = g.boundingBox, w = b.max.x - b.min.x, m = new THREE.Mesh(g, solidMat); m.castShadow = true; group.add(m); meshes.push(m);
      U.doors.push({ m, dx: (/Left/.test(n) ? -1 : 1) * w * 0.95, gate: /Gate/.test(n), at: [(b.min.x + b.max.x) / 2, (b.min.z + b.max.z) / 2] }); }
    // the name on the gate sign: light letters on his dark red board, facing the road
    const cv = document.createElement('canvas'); cv.width = 1024; cv.height = 240; const cx = cv.getContext('2d');
    cx.fillStyle = '#6e1717'; cx.fillRect(0, 0, 1024, 240); cx.strokeStyle = '#d9c38c'; cx.lineWidth = 6; cx.strokeRect(8, 8, 1008, 224); cx.fillStyle = '#f4ecd8'; cx.textAlign = 'center'; cx.textBaseline = 'middle';
    cx.font = 'bold 88px Georgia, "Times New Roman", serif'; cx.fillText('University of Engineering', 512, 76); cx.fillText('and Technology', 512, 170);
    const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
    const w = (0.514 + 0.705) * s.scale, h = (0.857 - 0.56) * s.scale; // the board fills the space between the gate posts, in front of the top beam
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: tex })); sign.position.set(s.x + (-0.705 + 0.514) / 2 * s.scale, G + (0.56 + 0.857) / 2 * s.scale, s.z + 4.856 * s.scale); sign.name = 'universitySign'; group.add(sign); meshes.push(sign);
    U.ready = true;
  }
  function updateUniversity(dt, hour, night, t) {
    if (!U.ready) return;
    if (U.lampMesh) U.lampMesh.material.emissiveIntensity = night > 0.3 ? 2.0 : 0;
    if (U.waterMesh) { const k = 1 + 0.12 * Math.sin(t * 2.4); U.waterMesh.scale.set(1, k, 1); } // the fountain plays
    // anyone within 10 m of a gate or door, by day (6:00 to 21:00): it slides open; otherwise it closes
    U.check = (U.check || 0) - dt;
    if (U.check <= 0) { U.check = 0.5; const day = hour >= 6 && hour < 21, H = app.creatures?.species?.human?.agents || [];
      for (const d of U.doors) d.want = day && H.some((a) => a.hidden < 0.5 && Math.abs(a.x - d.at[0]) < 10 && Math.abs(a.z - d.at[1]) < 10) ? 1 : 0; }
    for (const d of U.doors) { d.o = (d.o || 0) + Math.max(-dt * 0.6, Math.min(dt * 0.6, (d.want || 0) - (d.o || 0))); d.m.position.x = d.dx * d.o; }
  }

  // ---- the truck yard's trucks: his parts hold all the trucks together, so they are split by place ----
  function makeTrucks() {
    const s = NEWSITES.truckYard, tris = [];
    // each triangle's extent on the ground; triangles that touch belong to the same truck
    for (const g of truck.raw) { const p = g.attributes.position, cab = g.userData.cab;
      for (let i = 0; i < p.count; i += 3) { const xs = [p.getX(i), p.getX(i + 1), p.getX(i + 2)], zs = [p.getZ(i), p.getZ(i + 1), p.getZ(i + 2)];
        tris.push({ g, i, cab, x0: Math.min(...xs), x1: Math.max(...xs), z0: Math.min(...zs), z1: Math.max(...zs) }); } }
    const par = tris.map((_, i) => i), find = (a) => { while (par[a] !== a) { par[a] = par[par[a]]; a = par[a]; } return a; };
    const e = 0.03, cell = 0.1, grid = new Map(), touch = (A, B) => A.x0 - e <= B.x1 && B.x0 - e <= A.x1 && A.z0 - e <= B.z1 && B.z0 - e <= A.z1;
    tris.forEach((t, i) => { for (let gx = Math.floor((t.x0 - e) / cell); gx <= Math.floor((t.x1 + e) / cell); gx++) for (let gz = Math.floor((t.z0 - e) / cell); gz <= Math.floor((t.z1 + e) / cell); gz++) {
      const k = gx * 10007 + gz, l = grid.get(k); if (!l) { grid.set(k, [i]); continue; }
      for (const o of l) if (find(o) !== find(i) && touch(tris[o], t)) par[find(i)] = find(o);
      l.push(i); } });
    const byRoot = new Map(); tris.forEach((t, i) => { const r = find(i); (byRoot.get(r) || byRoot.set(r, []).get(r)).push(t); });
    const trucks = [...byRoot.values()];
    const geoOf = (list) => { const pos = [], nor = [], col = [];
      for (const t of list) for (let v = 0; v < 3; v++) { const p = t.g.attributes.position, n = t.g.attributes.normal, c = t.g.attributes.color;
        pos.push(p.getX(t.i + v), p.getY(t.i + v), p.getZ(t.i + v)); nor.push(n.getX(t.i + v), n.getY(t.i + v), n.getZ(t.i + v)); col.push(c.getX(t.i + v), c.getY(t.i + v), c.getZ(t.i + v)); }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
      const cabs = list.filter((t) => t.cab); g.userData.cabX = cabs.length ? cabs.reduce((a, t) => a + t.x0 + t.x1, 0) / (2 * cabs.length) : 1e9; return g; };
    const whole = trucks.filter((l) => l.length > 40).map(geoOf); // crumbs of a few triangles are not trucks
    if (!whole.length) return;
    // the one that works: the truck nearest the yard's way out; the rest stay parked
    whole.forEach((g) => g.computeBoundingBox());
    whole.sort((a, b) => a.boundingBox.min.x - b.boundingBox.min.x);
    const mover = whole.find((g) => g.boundingBox.max.z > -0.7) || whole[0];
    const parked = whole.filter((g) => g !== mover);
    if (parked.length) { const pg = mergeGeometries(parked.map((g) => place(g, s))); const pm = new THREE.Mesh(pg, solidMat); pm.castShadow = true; pm.name = 'parkedTrucks'; group.add(pm); meshes.push(pm); }
    // the moving truck, centred on its own wheels and turned to face +x (its cab end)
    const b = mover.boundingBox, cx = (b.min.x + b.max.x) / 2, cz = (b.min.z + b.max.z) / 2, base = b.min.y;
    T.flip = mover.userData.cabX < cx; // its cab is at the -x end: turn it round so it drives cab first
    const yard = mover.clone(); place(yard, s); yard.computeBoundingBox();
    const bay = { x: (yard.boundingBox.min.x + yard.boundingBox.max.x) / 2, z: (yard.boundingBox.min.z + yard.boundingBox.max.z) / 2 };
    mover.translate(-cx, -base, -cz); if (T.flip) mover.rotateY(Math.PI); mover.scale(s.scale, s.scale, s.scale);
    const mesh = new THREE.Mesh(mover, solidMat); mesh.castShadow = true; mesh.name = 'yardTruck'; group.add(mesh);
    T.mesh = mesh; T.bay = bay; T.y0 = groundOf(s) + base * s.scale + (s.yOff || 0) - 0.02;
    T.mesh.position.set(bay.x, T.y0, bay.z);
    T.yaw = T.flip ? Math.PI : 0; T.mesh.rotation.y = T.yaw;
  }

  // ---- vehicles that go out and come back: the yard truck to the loading doors, the ambulance to the city gate ----
  // each drives its route at an even speed, waits at the far end, drives it back and waits at home
  function mover(o) { const m = { path: null, s: 0, out: true, trip: 0, yaw: o.yaw || 0, wait: o.firstWait ?? 30, ...o }; movers.push(m); return m; }
  function step(M, dt, hour) {
    if (!M.mesh) return;
    if (!M.path) {
      M.wait -= dt;
      if (M.wait > 0) return;
      if (M.out) { // goes out only in its hours; always comes home
        if (M.hours && !(hour >= M.hours[0] && hour < M.hours[1])) { M.wait = 30; return; }
        M.leg = M.route(M.trip++); M.path = M.leg;
      } else M.path = M.leg.slice().reverse();
      M.s = 0; M.onStart?.(M.out);
    }
    M.s += M.speed * dt;
    let s = M.s, i = 0;
    for (; i < M.path.length - 1; i++) { const l = Math.hypot(M.path[i + 1][0] - M.path[i][0], M.path[i + 1][1] - M.path[i][1]); if (s <= l) break; s -= l; }
    if (i >= M.path.length - 1) { M.path = null; M.out = !M.out; M.wait = M.waitAt[0] + Math.random() * (M.waitAt[1] - M.waitAt[0]); M.onEnd?.(M.out); return; }
    const a = M.path[i], b = M.path[i + 1], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, u = s / l;
    const x = a[0] + (b[0] - a[0]) * u, z = a[1] + (b[1] - a[1]) * u, want = Math.atan2(-(b[1] - a[1]), b[0] - a[0]);
    let d = want - M.yaw; d = Math.atan2(Math.sin(d), Math.cos(d)); M.yaw += d * Math.min(1, dt * 3);
    M.mesh.position.set(x, M.y(x, z), z); M.mesh.rotation.y = M.yaw;
  }
  const T = mover({ speed: K.TRUCK_SPEED, waitAt: K.TRUCK_WAIT, hours: K.WORK, route: (k) => { const dock = DOCKS[k % DOCKS.length];
    return [[T.bay.x, T.bay.z], [T.bay.x, -163], [437, -163], [388, -163], [388, -206], [dock[0], -206]]; },
    y: (x, z) => { const Y = NEWSITES.truckYard; return Math.abs(x - Y.x) < Y.hw - 2 && Math.abs(z - Y.z) < Y.hd - 2 ? T.y0 : W.h(x, z) + 0.25; } });

  const centre = new THREE.Vector3(460, 0, -280);
  function update(dt, hour, night, cam) {
    if (glow) glow.material.emissiveIntensity = night > 0.3 ? 1.4 : 0;
    if (glow2) glow2.material.emissiveIntensity = 0.15 + night * 1.2; // a hospital is lit all night
    if (cam) { const far = cam.distanceTo(centre) > K.DRAW_M + 150; for (const m of meshes) m.visible = !far; for (const M of movers) if (M.mesh) M.mesh.visible = !far; }
    for (const M of movers) step(M, dt, hour);
    updateUniversity(dt, hour, night, performance.now() / 1000);
    if (A.mesh && A.light) A.light.visible = !!A.path && (performance.now() % 600 < 300); // the beacon flashes on a call
    underground?.update?.(cam);
  }

  return { group, colliders, footprints, roads, ready, update, meshes, truck: T, ambulance: A, hospitalPad: HOSPITAL_PAD, university: U, universityName: UNI_NAME, uniMosque: [NEWSITES.university.x + 4.48 * 8, NEWSITES.university.z + 2.6 * 8] };
}
