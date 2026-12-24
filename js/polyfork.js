import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { savedOk } from './saved.js';

// Vehicles from the free Polyfork catalogue (https://github.com/lucas-martinic/polyfork-catalog),
// linked from polyfork.dev, not copied into this repository (Polyfork's licence allows linking to the
// free models). Files are kept in the browser's Cache API after the first visit, so later visits load
// them from disk; if polyfork.dev can't be reached, the simple built-in vehicles stay.
const CDN = new URLSearchParams(location.search).get('modelcdn') || 'https://polyfork.dev/cdn/'; // ?modelcdn= is for testing with local files
export const VEHICLES = { car: 'boxy-sedan-70s-7d55f7', taxi: 'city-taxi-eefa91', bus: 'city-bus-49fd97' };
const CACHE = 'living-world-models-v1';

async function fetchCached(url) {
  try {
    if ('caches' in window && savedOk()) { // kept on the device only if the visitor accepted saved data
      const c = await caches.open(CACHE);
      const hit = await c.match(url); if (hit) return await hit.arrayBuffer();
      const res = await fetch(url, { mode: 'cors' }); if (!res.ok) throw new Error('HTTP ' + res.status);
      c.put(url, res.clone()).catch(() => {}); return await res.arrayBuffer();
    }
  } catch (e) { if (String(e).includes('HTTP 429')) throw e; }
  const res = await fetch(url, { mode: 'cors' }); if (!res.ok) throw new Error('HTTP ' + res.status); return res.arrayBuffer();
}

// One mesh per model: every part merged, with its material colour baked into vertex colours, the long
// side along +z, centred, resting on y = 0 and scaled to the given length in metres.
export async function loadVehicle(slug, lengthM) {
  const buf = await fetchCached(CDN + slug + '.glb');
  const gltf = await new GLTFLoader().parseAsync(buf, '');
  const parts = []; gltf.scene.updateMatrixWorld(true);
  gltf.scene.traverse((o) => {
    if (!o.isMesh) return;
    let g = o.geometry.clone(); g.applyMatrix4(o.matrixWorld); if (g.index) g = g.toNonIndexed();
    const m = Array.isArray(o.material) ? o.material[0] : o.material, c = m?.color || new THREE.Color(0.7, 0.7, 0.7);
    const n = g.attributes.position.count, col = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b; }
    for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k);
    if (!g.attributes.normal) g.computeVertexNormals();
    g.setAttribute('color', new THREE.BufferAttribute(col, 3)); parts.push(g);
  });
  if (!parts.length) throw new Error('no meshes');
  const geo = mergeGeometries(parts); geo.computeBoundingBox();
  const b = geo.boundingBox, sx = b.max.x - b.min.x, sz = b.max.z - b.min.z;
  if (sx > sz) geo.rotateY(Math.PI / 2);
  geo.computeBoundingBox(); const bb = geo.boundingBox;
  geo.translate(-(bb.min.x + bb.max.x) / 2, -bb.min.y, -(bb.min.z + bb.max.z) / 2);
  const len = Math.max(bb.max.z - bb.min.z, 0.01); geo.scale(lengthM / len, lengthM / len, lengthM / len);
  return { geo, tris: geo.attributes.position.count / 3 };
}
