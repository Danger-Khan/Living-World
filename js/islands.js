// Small islands far out at sea, from Imaad's own models: three palm islets and his round city
// island with its beach, ring road, houses, glass towers, park, striped lighthouse, pier and boat.
// Each has a near version (every part) and a far version (only the big shapes). At night the city
// island's windows light by the same rule as the city's flats (a share that follows the hour, see
// kitUniforms in js/kit.js) and the lighthouse lamp turns. The models' own spin and sun light from
// the export are not used.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { kitUniforms } from './kit.js';

export const SETTINGS = {
  PALM: [ // x, z, metres per model unit, turn
    [-60, 640, 10, 0.4], [520, 560, 9, 2.1], [700, -40, 11, 4.0],
  ],
  CITY: [180, 760, 42, 0.6],   // the city island, further out
  TOWER_FLOOR_M: 3.4,          // storey height of the island's glass towers, for their lit floors at night
  PALM_SEA: 0.26, CITY_SEA: 0.20, // the models' sea level, in their own units
  FAR_M: 260,                  // beyond this the far versions are drawn
  // Imaad, 25 Dec: "this one far far afar on the left": his wild mountain island far out to the west,
  // beyond the palm islets and the city island, a hazy shape on the horizon from the main island
  MOUNTAIN: [-1020, -60, 115, 0.9], // x, z, metres per model unit (about 430 m across, peaks about 230 m), turn
  MOUNTAIN_Y: 1.4,             // raised so his beach meets the waterline all round, above the waves
  BIRDS_TURN: -0.05,           // his birds circle the island slowly, the other way round (radians a second)
  // his icebergs drift and bob in the far north seas, beyond the mountains: x, z, metres per unit, turn, shape
  ICEBERGS: [[-260, -600, 44, 0.4, 0], [-40, -720, 30, 2.2, 1], [-120, -900, 58, 4.1, 0], [1060, -820, 36, 1.3, 1], [-500, -740, 26, 5.0, 1]], // two moved out to sea again when the land took Pakistan's shape (31 Dec): one north-west, one north-east
  ICE_SEA: [1.06, 1.08],       // each shape's waterline, in its own units (where his white part meets the blue)
  MOUNTAIN_FAR_M: 650,     // beyond this the mountain island is drawn from its coarse copy
  DRIFT_M: 18,                 // how far an iceberg wanders round its place, metres
};
const K = SETTINGS;
const PALM_FAR = ['Island', 'Palm trunk', 'Palm leaves'];
const CITY_FAR = ['Island', 'Beach', 'City ground', 'Houses', 'Roofs', 'Buildings', 'Towers', 'Lighthouse'];

export function buildIslands(opts = {}) {
  const group = new THREE.Group(); group.name = 'islands';
  const loader = new GLTFLoader(), url = (f) => (opts.root || './') + 'models/glb/' + f;
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8 });
  // every part in one layout (no index; position, normal and a plain rgb colour) so the parts merge
  const plain = (g0) => { const g = g0.index ? g0.toNonIndexed() : g0.clone(); const n = g.attributes.position.count, col = new Float32Array(n * 3), c = g.attributes.color;
    for (let i = 0; i < n; i++) { col[i * 3] = c ? c.getX(i) : 0.7; col[i * 3 + 1] = c ? c.getY(i) : 0.7; col[i * 3 + 2] = c ? c.getZ(i) : 0.7; }
    for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k);
    if (!g.attributes.normal) g.computeVertexNormals(); g.setAttribute('color', new THREE.BufferAttribute(col, 3)); return g; };
  const parts = (gl) => { const out = {}; gl.scene.updateMatrixWorld(true); gl.scene.traverse((o) => { if (o.isMesh) { const g = plain(o.geometry); g.applyMatrix4(o.matrixWorld); out[o.name.replace(/_/g, ' ')] = g; } }); return out; }; // the loader writes spaces in names as _
  const merged = (m, keep) => mergeGeometries(Object.keys(m).filter((k) => !keep || keep.includes(k)).map((k) => m[k]));
  let beam = null; const placed = [];

  // windows lit per window, by the hour (a random number per window compared with the city's lit share)
  const winMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.3, emissive: 0xffc878, emissiveIntensity: 1.6 });
  winMat.onBeforeCompile = (sh) => {
    sh.uniforms.uLit = kitUniforms.uLit; sh.uniforms.uLitFrac = kitUniforms.uLitFrac;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float lit; varying float vLit;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvLit = lit;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uLit, uLitFrac; varying float vLit;')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance *= step(1.0 - uLitFrac, vLit) * uLit;');
  };
  winMat.customProgramCacheKey = () => 'islandWindows';
  // the glass towers have no window pieces, so their floors light up in the shader: one light per floor and side,
  // and the same share of floors lit as in the city at that hour (uLit, uLitFrac)
  const towerMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.35, emissive: 0xffc878, emissiveIntensity: 1.5 });
  towerMat.onBeforeCompile = (sh) => {
    sh.uniforms.uLit = kitUniforms.uLit; sh.uniforms.uLitFrac = kitUniforms.uLitFrac; sh.uniforms.uFloor = { value: K.TOWER_FLOOR_M / K.CITY[2] };
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vOP; varying vec3 vON;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvOP = position; vON = normal;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uLit, uLitFrac, uFloor; varying vec3 vOP; varying vec3 vON;')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      float fy = vOP.y / uFloor, fl = floor(fy), sideKey = floor(atan(vON.z, vON.x) * 0.637 + 0.5) + floor((vOP.x + vOP.z) * 3.0) * 7.0;
      float hsh = fract(sin(fl * 12.9898 + sideKey * 78.233) * 43758.5453);
      float band = step(0.22, fract(fy)) * step(fract(fy), 0.78) * step(abs(vON.y), 0.4);
      totalEmissiveRadiance *= band * step(1.0 - uLitFrac, hsh) * uLit;`);
  };
  towerMat.customProgramCacheKey = () => 'islandTowers';

  const ready = Promise.all([
    loader.loadAsync(url('palm_island.glb')).then((gl) => {
      const m = parts(gl), near = merged(m), far = merged(m, PALM_FAR);
      for (const [x, z, s, ry] of K.PALM) {
        const lod = new THREE.LOD();
        for (const [g, d] of [[near, 0], [far, K.FAR_M]]) { const mesh = new THREE.Mesh(g, mat); mesh.castShadow = d === 0; lod.addLevel(mesh, d); }
        lod.position.set(x, -K.PALM_SEA * s, z); lod.scale.setScalar(s); lod.rotation.y = ry; group.add(lod); placed.push({ kind: 'palm', x, z, s });
      }
    }),
    loader.loadAsync(url('city_island.glb')).then((gl) => {
      const m = parts(gl), [x, z, s, ry] = K.CITY;
      const win = m.Windows; delete m.Windows;
      // one random number per window (per triangle pair), kept the same for all its corners
      if (win) {
        const g2 = win, n = g2.attributes.position.count, lit = new Float32Array(n);
        for (let t = 0; t < n / 3; t++) { const v = ((Math.sin((Math.floor(t / 2) + 1) * 12.9898) * 43758.5453) % 1 + 1) % 1; lit.fill(v, t * 3, t * 3 + 3); }
        g2.setAttribute('lit', new THREE.BufferAttribute(lit, 1)); m.__win = g2;
      }
      const lod = new THREE.LOD();
      const towers = m.Towers;
      const nearG = new THREE.Group(); nearG.add(new THREE.Mesh(merged(m, Object.keys(m).filter((k) => k !== '__win' && k !== 'Towers')), mat)); if (m.__win) nearG.add(new THREE.Mesh(m.__win, winMat));
      const farG = new THREE.Group(); farG.add(new THREE.Mesh(merged(m, CITY_FAR.filter((k) => k !== 'Towers')), mat)); if (m.__win) farG.add(new THREE.Mesh(m.__win, winMat));
      if (towers) { nearG.add(new THREE.Mesh(towers, towerMat)); farG.add(new THREE.Mesh(towers, towerMat)); }
      lod.addLevel(nearG, 0); lod.addLevel(farG, K.FAR_M * 2);
      lod.position.set(x, -K.CITY_SEA * s, z); lod.scale.setScalar(s); lod.rotation.y = ry; group.add(lod); placed.push({ kind: 'city', x, z, s });
      // the lighthouse lamp: a warm light and a soft beam that turns, at night
      const lh = m.Lighthouse; lh.computeBoundingBox(); const bb = lh.boundingBox;
      const top = new THREE.Vector3((bb.min.x + bb.max.x) / 2, bb.max.y, (bb.min.z + bb.max.z) / 2);
      beam = new THREE.Group(); beam.position.copy(top).multiplyScalar(1); lod.add(beam);
      const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.03, 8, 6), new THREE.MeshBasicMaterial({ color: 0xfff1c0 })); beam.add(lamp);
      const cone = new THREE.Mesh(new THREE.ConeGeometry(0.16, 2.0, 16, 1, true), new THREE.MeshBasicMaterial({ color: 0xfff1c0, transparent: true, opacity: 0.0, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }));
      { const p = cone.geometry.attributes.position, c = new Float32Array(p.count * 3); // bright at the lamp, fading along the beam
        for (let i = 0; i < p.count; i++) { const f = Math.max(0, 0.5 + p.getY(i) / 2.0) ** 1.5; c[i * 3] = c[i * 3 + 1] = c[i * 3 + 2] = f; }
        cone.geometry.setAttribute('color', new THREE.BufferAttribute(c, 3)); cone.material.vertexColors = true; }
      cone.rotation.z = Math.PI / 2; cone.position.x = 1.0; beam.add(cone); beam.userData = { lamp, cone };
    }),
  ]).catch((e) => console.warn('islands', e));

  // ---- far sea: the mountain island and the icebergs. Each keeps a coarse height map of itself, so
  // the drone flies over their peaks and never through them ----
  const solids = [];                  // { x, z, s, ry, y, grid } placed shapes with height maps
  const heightGrid = (g, n = 72) => { // the highest point of the shape over each cell of an n x n grid, in its own units
    g.computeBoundingBox(); const b = g.boundingBox, x0 = b.min.x, z0 = b.min.z, cw = Math.max(b.max.x - x0, b.max.z - z0) / n, H = new Float32Array(n * n).fill(-1e9), p = g.attributes.position;
    for (let i = 0; i < p.count; i += 3) { let xa = 1e9, xb = -1e9, za = 1e9, zb = -1e9, ya = -1e9; for (let k = 0; k < 3; k++) { xa = Math.min(xa, p.getX(i + k)); xb = Math.max(xb, p.getX(i + k)); za = Math.min(za, p.getZ(i + k)); zb = Math.max(zb, p.getZ(i + k)); ya = Math.max(ya, p.getY(i + k)); }
      for (let gz = Math.max(0, Math.floor((za - z0) / cw)); gz <= Math.min(n - 1, Math.floor((zb - z0) / cw)); gz++) for (let gx = Math.max(0, Math.floor((xa - x0) / cw)); gx <= Math.min(n - 1, Math.floor((xb - x0) / cw)); gx++) { const k = gz * n + gx; if (H[k] < ya) H[k] = ya; } }
    return { H, n, x0, z0, cw };
  };
  const topOf = (o, x, z) => { // the height of a placed shape's top at a world point, or -inf off it
    const dx = (x - o.x) / o.s, dz = (z - o.z) / o.s, c = Math.cos(o.ry), sn = Math.sin(o.ry), lx = dx * c - dz * sn, lz = dx * sn + dz * c, G = o.grid;
    const gx = Math.floor((lx - G.x0) / G.cw), gz = Math.floor((lz - G.z0) / G.cw); if (gx < 0 || gz < 0 || gx >= G.n || gz >= G.n) return -Infinity;
    const h = G.H[gz * G.n + gx]; return h < -1e8 ? -Infinity : o.y + h * o.s; };
  const heightAt = (x, z) => { let h = -Infinity; for (const o of solids) { const r = o.r; if (Math.abs(x - o.x) < r && Math.abs(z - o.z) < r) h = Math.max(h, topOf(o, x, z)); } return h; };
  let birds = null; const bergs = [];
  const farSea = Promise.all([
    Promise.all([loader.loadAsync(url('mountain_island.glb')), loader.loadAsync(url('mountain_island_far.glb')).catch(() => null)]).then(([gl, glFar]) => {
      const m = parts(gl), [x, z, s, ry] = K.MOUNTAIN;
      const bg = m.Birds; delete m.Birds;
      const g = merged(m), mesh = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, side: THREE.DoubleSide })); mesh.castShadow = true; // his grass and beach face down in the file: drawn from both sides
      const o = new THREE.Group(); o.position.set(x, K.MOUNTAIN_Y, z); o.scale.setScalar(s); o.rotation.y = ry; group.add(o); o.name = 'mountainIsland';
      // from far off (most of the time: it lies a kilometre out) a coarse copy of the same island is drawn
      if (glFar) { const mf = parts(glFar); delete mf.Birds; delete mf.Deer; const far = new THREE.Mesh(merged(mf), mesh.material); const lod = new THREE.LOD(); lod.addLevel(mesh, 0); lod.addLevel(far, K.MOUNTAIN_FAR_M); o.add(lod); } else o.add(mesh);
      if (bg) { birds = new THREE.Mesh(bg, mat); mesh.add(birds); }
      solids.push({ x, z, s, ry, y: K.MOUNTAIN_Y, grid: heightGrid(g, 96), r: 2.2 * s });
      placed.push({ kind: 'mountain', x, z, s });
    }),
    Promise.all(['iceberg.glb', 'iceberg_round.glb'].map((f) => loader.loadAsync(url(f)).then(parts))).then((shapes) => {
      const geos = shapes.map((m, k) => {
        const top = m['Iceberg Above Water'], wl = K.ICE_SEA[k];
        if (top && k === 1) { const p = top.attributes.position; for (let i = 0; i < p.count; i++) p.setY(i, 1.08 + (p.getY(i) - 1.10) * (2.0 - 1.08) / (2.0 - 1.10)); } // close the small gap between his two parts
        const g = merged(m); g.translate(0, -wl, 0); return g; });
      const iceMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.35 });
      for (const [x, z, s, ry, k] of K.ICEBERGS) {
        const mesh = new THREE.Mesh(geos[k], iceMat); mesh.castShadow = true; mesh.scale.setScalar(s); mesh.rotation.y = ry; mesh.position.set(x, 0, z); group.add(mesh);
        const o = { x, z, s, ry, y: 0, grid: heightGrid(geos[k], 32), r: 1.2 * s, home: [x, z], ph: x * 0.013 + z * 0.007, mesh };
        solids.push(o); bergs.push(o); placed.push({ kind: 'iceberg', x, z, s });
      }
      group.getObjectByName && (group.userData.icebergs = bergs.length);
    }),
  ]).catch((e) => console.warn('far sea', e));

  function update(t, night) {
    if (birds) birds.rotation.y = t * K.BIRDS_TURN;
    for (const o of bergs) { // a slow wander round its place, a gentle bob and a slow turn
      const a = t * 0.004 + o.ph; o.x = o.home[0] + Math.cos(a) * K.DRIFT_M; o.z = o.home[1] + Math.sin(a * 1.3) * K.DRIFT_M * 0.6;
      o.y = 0.35 * Math.sin(t * 0.25 + o.ph * 7); o.ry += 0.00002; o.mesh.position.set(o.x, o.y, o.z); o.mesh.rotation.y = o.ry;
    }
    if (!beam) return;
    beam.rotation.y = t * 0.6;
    beam.userData.cone.material.opacity = night * 0.14; // faint: a beam seen through night air, not a solid wedge beam.userData.lamp.visible = night > 0.2;
  }
  return { group, ready: Promise.all([ready, farSea]), update, placed, heightAt, peak: () => Math.max(0, ...solids.map((o) => { let m = -1e9; for (const h of o.grid.H) m = Math.max(m, h); return o.y + m * o.s; })) };
}
