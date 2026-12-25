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

  function update(t, night) {
    if (!beam) return;
    beam.rotation.y = t * 0.6;
    beam.userData.cone.material.opacity = night * 0.14; // faint: a beam seen through night air, not a solid wedge beam.userData.lamp.visible = night > 0.2;
  }
  return { group, ready, update, placed };
}
