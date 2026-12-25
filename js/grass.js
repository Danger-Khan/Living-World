import * as THREE from 'three';
import { mulberry32 } from './noise.js';
import { G, patchStandard } from './globals.js';

// Instanced grass and farm crops. One blade clump is 3 crossed quads (6 triangles); thousands of
// copies are drawn in two draw calls (grass and crops) with the GPU placing each one. Only the
// ground near the camera is planted: the map is cut into 24 m tiles, each tile is planted once (and
// kept), and tiles come and go as the camera moves. Clumps sway in the wind like the trees.
function clump(h, w, blades = 5) {
  // a tuft of thin blades leaning out from one root; each blade is one triangle drawn from both
  // sides (two windings) with an upward normal, so it is lit like the ground and never goes dark
  const pos = [], leaf = [], col = [], idx = [];
  for (let k = 0; k < blades; k++) {
    const a = k / blades * Math.PI * 2 + k * 0.7, lean = 0.12 + 0.18 * ((k * 37) % 7) / 7, hh = h * (0.7 + 0.3 * ((k * 53) % 5) / 5);
    const dx = Math.cos(a), dz = Math.sin(a), px = -dz * w / 2, pz = dx * w / 2, b = pos.length / 3;
    pos.push(px, 0, pz, -px, 0, -pz, dx * lean * hh, hh, dz * lean * hh);
    leaf.push(0, 0, 0.85); col.push(0.55, 0.55, 0.55, 0.55, 0.55, 0.55, 1.15, 1.15, 1.15);
    idx.push(b, b + 1, b + 2, b, b + 2, b + 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aLeaf', new THREE.Float32BufferAttribute(leaf, 1));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(new Array(pos.length).fill(0).map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
  g.setIndex(idx);
  return g;
}
// Wildflowers: three stems per plant, each with a small head of two crossed petal quads at its tip.
// Stems and heads are separate meshes that share one instance list, so the stems stay green while
// each head takes its species colour.
const STEMS = [[0.0, 0.0, 0.42], [0.09, 0.05, 0.33], [-0.07, 0.08, 0.37]];
function flowerStems() {
  const pos = [], leaf = [], idx = [];
  STEMS.forEach(([tx, tz, h], k) => { const b = pos.length / 3; pos.push(-0.012, 0, 0, 0.012, 0, 0, tx, h, tz); leaf.push(0, 0, 0.6); idx.push(b, b + 1, b + 2, b, b + 2, b + 1); });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aLeaf', new THREE.Float32BufferAttribute(leaf, 1));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(new Array(pos.length).fill(0).map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
  g.setIndex(idx); return g;
}
function flowerHeads() {
  const pos = [], leaf = [], idx = [], r = 0.045;
  for (const [tx, tz, h] of STEMS) for (const a of [0, Math.PI / 2]) {
    const c = Math.cos(a) * r, d = Math.sin(a) * r, b = pos.length / 3;
    pos.push(tx - c, h - 0.01, tz - d, tx + c, h - 0.01, tz + d, tx + c, h + 0.03, tz + d, tx - c, h + 0.03, tz - d);
    leaf.push(0.6, 0.6, 0.6, 0.6); idx.push(b, b + 1, b + 2, b, b + 2, b + 3, b, b + 2, b + 1, b, b + 3, b + 2);
    const f = pos.length / 3; pos.push(tx - r, h + 0.01, tz - r, tx + r, h + 0.01, tz - r, tx + r, h + 0.01, tz + r, tx - r, h + 0.01, tz + r); // flat petal disc seen from above
    leaf.push(0.6, 0.6, 0.6, 0.6); idx.push(f, f + 2, f + 1, f, f + 3, f + 2);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aLeaf', new THREE.Float32BufferAttribute(leaf, 1));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(new Array(pos.length).fill(0).map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
  g.setIndex(idx); return g;
}
// Wild flowers of the Peshawar plain, one colour per drift: wild mustard (yellow), corn poppy
// (red), field bindweed (white-pink), common vetch (purple) and wild marigold (orange).
const SPECIES = [[0.95, 0.80, 0.12], [0.86, 0.16, 0.10], [0.96, 0.90, 0.92], [0.55, 0.30, 0.78], [0.98, 0.55, 0.10]];

export function buildGrass(W, Q, app, collision) {
  const mobile = Q.dpr < 0.7, TILE = 24, R = mobile ? 70 : 120;
  const perGrass = mobile ? 70 : 150, perCrop = mobile ? 120 : 260, perFlower = mobile ? 50 : 120;
  const maxTiles = Math.ceil((2 * R / TILE + 2) ** 2);
  const group = new THREE.Group(); group.name = 'grass';
  const mk = (geo, color, count) => {
    const mat = patchStandard(new THREE.MeshStandardMaterial({ color, roughness: 0.9, vertexColors: true }), { wind: true, leafAttr: true, sss: 0.6 });
    const m = new THREE.InstancedMesh(geo, mat, count); m.count = 0; m.frustumCulled = false; m.receiveShadow = true;
    m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(count * 3), 3);
    group.add(m); return m;
  };
  const grass = mk(clump(0.45, 0.07, 6), 0xffffff, maxTiles * perGrass), crop = mk(clump(0.9, 0.05, 5), 0xffffff, maxTiles * perCrop);
  const stems = mk(flowerStems(), 0x3f7a2a, maxTiles * perFlower);
  const heads = (() => {
    const mat = patchStandard(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.7, side: THREE.DoubleSide }), { wind: true, sss: 0.8 });
    const m = new THREE.InstancedMesh(flowerHeads(), mat, maxTiles * perFlower); m.count = 0; m.frustumCulled = false;
    m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(maxTiles * perFlower * 3), 3); group.add(m); return m;
  })();
  stems.instanceColor = null; stems.material.vertexColors = false;
  // drift fields: slow noise decides where plants gather in swathes and which species fills each one
  const N = W.N, sm = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  const drift = (x, z) => 0.5 + 0.5 * N.noise(x * 0.03 + 11.3, z * 0.03 - 4.1);       // 0..1, swathes of about 30 m
  const lush = (x, z) => 0.5 + 0.5 * N.noise(x * 0.045 - 7.7, z * 0.045 + 3.9);
  const tiles = new Map(), m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), v = new THREE.Vector3(), sc = new THREE.Vector3();
  function plant(ix, iz) {
    const r = mulberry32((ix * 73856093) ^ (iz * 19349663)), out = { g: [], c: [], f: [] };
    // flowers: placed in drifts on open grass, field edges and river banks, soft at the edges
    for (let k = 0; k < perFlower * 3; k++) {
      if (out.f.length >= perFlower * 3) break;
      const x = (ix + r()) * TILE, z = (iz + r()) * TILE;
      const d = drift(x, z), edgeOK = r() < sm(0.42, 0.72, d); if (!edgeOK) continue;
      const y = W.h(x, z); if (y < 0.9 || y > 70) continue;
      const m = W.masks(x, z); if (m.city > 0.3 || m.barren > 0.45 || m.village > 0.6 || m.mtn > 0.6) continue;
      const ri = W.riverInfo(x, z); if (ri.d < ri.width * 0.5 + 1) continue;
      const bank = ri.d < ri.width * 0.5 + 10, edge = m.farm > 0.25 && m.farm < 0.6;
      if (m.farm >= 0.6 && !bank) continue;                       // not inside the crop itself
      if (!bank && !edge && r() < 0.35) continue;                 // a little thinner on open land
      if (collision && collision.at(x, z)) continue;
      if (app.noGrass?.(x, z)) continue; // paved yards and pads
      // species: one per drift, mixing a little where two drifts meet
      const sp = Math.max(0, Math.min(SPECIES.length - 1, Math.floor((0.5 + 0.5 * N.noise(x * 0.012 + 40, z * 0.012 - 25) + (r() - 0.5) * 0.12) * SPECIES.length * 0.999)));
      e.set(0, r() * Math.PI * 2, 0); q.setFromEuler(e);
      const s = (0.8 + r() * 0.5) * (0.85 + 0.4 * d);
      m4.compose(v.set(x, y - 0.02, z), q, sc.set(s, s, s));
      out.f.push(m4.elements.slice(), sp, r());
    }
    const n = perGrass + perCrop;
    for (let k = 0; k < n; k++) {
      const x = (ix + r()) * TILE, z = (iz + r()) * TILE;
      const y = W.h(x, z); if (y < 0.9 || y > 85) continue;
      const m = W.masks(x, z); if (m.city > 0.3 || m.barren > 0.5 || m.village > 0.6) continue;
      if (collision && collision.at(x, z)) continue;
      if (app.noGrass?.(x, z)) continue;
      const farm = m.farm > 0.55, list = farm ? out.c : out.g;
      if (!farm && (k >= perGrass || (m.forest > 0.6 && r() < 0.6))) continue;
      const lu = farm ? 1 : lush(x, z); if (!farm && r() > 0.2 + 0.8 * sm(0.3, 0.65, lu)) continue; // grass gathers in lush drifts with thin patches between
      if (farm && k < perGrass * 0.3) continue;
      const ri = W.riverInfo(x, z); if (ri.d < ri.width * 0.5 + 1) continue;
      e.set(0, r() * Math.PI * 2, 0); q.setFromEuler(e);
      const s = (0.7 + r() * 0.7) * (farm ? 1 : 0.8 + 0.5 * lu);
      m4.compose(v.set(x, y - 0.03, z), q, sc.set(s, s * (0.7 + r() * 0.6), s));
      list.push(m4.elements.slice(), (0.8 + r() * 0.35) * (farm ? 1 : 0.85 + 0.3 * lu));
    }
    return out;
  }
  let lastKey = '', bloomNow = 1;
  function rebuild(keys) {
    let gi = 0, ci = 0;
    const col = new THREE.Color();
    for (const k of keys) {
      const T = tiles.get(k); if (!T) continue;
      for (let i = 0; i < T.g.length; i += 2) { grass.instanceMatrix.array.set(T.g[i], gi * 16); col.setScalar(T.g[i + 1]); col.toArray(grass.instanceColor.array, gi * 3); gi++; }
      for (let i = 0; i < T.c.length; i += 2) { crop.instanceMatrix.array.set(T.c[i], ci * 16); col.setScalar(T.c[i + 1]); col.toArray(crop.instanceColor.array, ci * 3); ci++; }
    }
    let fi = 0;
    for (const k of keys) {
      const T = tiles.get(k); if (!T) continue;
      for (let i = 0; i < T.f.length; i += 3) {
        if (T.f[i + 2] > bloomNow) continue; // fewer heads open outside the flowering season
        stems.instanceMatrix.array.set(T.f[i], fi * 16); heads.instanceMatrix.array.set(T.f[i], fi * 16);
        const c = SPECIES[T.f[i + 1]]; heads.instanceColor.array.set(c, fi * 3); fi++;
      }
    }
    grass.count = gi; crop.count = ci; stems.count = heads.count = fi;
    for (const m of [grass, crop, heads]) { m.instanceMatrix.needsUpdate = true; m.instanceColor.needsUpdate = true; }
    stems.instanceMatrix.needsUpdate = true;
    app.grassCount = gi + ci; app.flowerCount = fi;
  }
  const wheatG = new THREE.Color(0.20, 0.42, 0.10), wheatY = new THREE.Color(0.78, 0.62, 0.22), stub = new THREE.Color(0.55, 0.45, 0.25);
  return {
    group,
    update(camera) {
      // colours follow the season: grass from the season's grass colour, crops from green to ripe to stubble
      grass.material.color.copy(G.uGrass.value).multiplyScalar(1.15);
      const cr = G.uCrop.value; crop.material.color.copy(wheatG).lerp(wheatY, cr.x).lerp(stub, cr.w);
      // flowering: most heads open in spring (and the mustard in winter), a few all year
      const bloom = Math.round(Math.min(1, 0.35 + 0.65 * Math.max(G.uBlossom.value, cr.y)) * 10) / 10;
      if (bloom !== bloomNow) { bloomNow = bloom; lastKey = ''; }
      const p = camera.position, h = Math.max(0, p.y - W.h(p.x, p.z));
      group.visible = h < 160; if (!group.visible) return;
      const cx = Math.floor(p.x / TILE), cz = Math.floor(p.z / TILE), rt = Math.ceil(R / TILE);
      const keys = []; let made = 0;
      for (let a = -rt; a <= rt; a++) for (let b = -rt; b <= rt; b++) {
        if (Math.hypot(a, b) * TILE > R + TILE) continue;
        const k = (cx + a) + ',' + (cz + b);
        if (!tiles.has(k)) { if (made >= 3) continue; tiles.set(k, plant(cx + a, cz + b)); made++; }
        keys.push(k);
      }
      const key = keys.join('|');
      if (key !== lastKey) { lastKey = key; rebuild(keys); }
      if (tiles.size > maxTiles * 4) for (const k of tiles.keys()) { if (!keys.includes(k)) tiles.delete(k); if (tiles.size <= maxTiles * 2) break; }
    },
  };
}
