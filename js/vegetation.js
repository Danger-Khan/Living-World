import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { mulberry32, smoothstep } from './noise.js';
import { patchStandard } from './globals.js';
import { HALF } from './world.js';

// Procedural trees, shrubs and rocks. Each base shape is built from random numbers,
// and every instance is reshaped in the vertex shader from its own seed, scaled,
// tilted and tinted differently, so no two trees repeat.
function part(geo, color, leaf) {
  const g = geo.index ? geo.toNonIndexed() : geo;
  const n = g.attributes.position.count;
  const c = new Float32Array(n * 3), l = new Float32Array(n);
  for (let i = 0; i < n; i++) { c[i * 3] = color[0]; c[i * 3 + 1] = color[1]; c[i * 3 + 2] = color[2]; l[i] = leaf; }
  g.setAttribute('color', new THREE.BufferAttribute(c, 3));
  g.setAttribute('aLeaf', new THREE.BufferAttribute(l, 1));
  if (g.attributes.uv) g.deleteAttribute('uv');
  return g;
}
const BARK = [0.22, 0.15, 0.10], LEAF = [0.3, 0.3, 0.3];

function pine(r) {
  const h = 9 + r() * 7, parts = [part(new THREE.CylinderGeometry(0.18, 0.35, h * 0.4, 6).translate(0, h * 0.2, 0), BARK, 0)];
  const layers = 3 + Math.floor(r() * 3);
  for (let i = 0; i < layers; i++) {
    const t = i / layers, rad = (1 - t) * (2.4 + r() * 1.2) + 0.5, hh = h * 0.42;
    parts.push(part(new THREE.ConeGeometry(rad, hh, 7 + Math.floor(r() * 3), 2).translate((r() - 0.5) * 0.3, h * 0.28 + t * h * 0.6 + hh * 0.3, (r() - 0.5) * 0.3), LEAF, 0.75));
  }
  return mergeGeometries(parts);
}
function broadleaf(r, big = false) {
  const h = (big ? 7 : 4) + r() * 3, parts = [];
  parts.push(part(new THREE.CylinderGeometry(0.22 * (big ? 1.8 : 1), 0.4 * (big ? 1.8 : 1), h, 6).translate(0, h / 2, 0), BARK, 0));
  const blobs = (big ? 6 : 3) + Math.floor(r() * 3);
  for (let i = 0; i < blobs; i++) {
    const s = (big ? 2.6 : 1.6) + r() * 1.6;
    const g = new THREE.IcosahedronGeometry(s, 1);
    g.scale(1, 0.75 + r() * 0.3, 1);
    g.translate((r() - 0.5) * s * 2.2, h + (r() - 0.3) * s * 1.2, (r() - 0.5) * s * 2.2);
    parts.push(part(g, LEAF, 1));
    if (i < 2) { // branch
      const b = new THREE.CylinderGeometry(0.08, 0.16, s * 1.6, 5); b.rotateZ((r() - 0.5) * 1.4); b.translate((r() - 0.5) * s, h - 0.5, (r() - 0.5) * s);
      parts.push(part(b, BARK, 0));
    }
  }
  return mergeGeometries(parts);
}
function poplar(r) { // tall narrow trees lining fields and canals
  const h = 10 + r() * 6;
  const crown = new THREE.IcosahedronGeometry(1.5, 1); crown.scale(1, h * 0.3, 1); crown.translate(0, h * 0.62, 0);
  return mergeGeometries([part(new THREE.CylinderGeometry(0.15, 0.3, h * 0.5, 5).translate(0, h * 0.25, 0), BARK, 0), part(crown, LEAF, 1)]);
}
function deadTree(r) {
  const h = 3 + r() * 3, parts = [part(new THREE.CylinderGeometry(0.1, 0.25, h, 5).translate(0, h / 2, 0), [0.35, 0.28, 0.22], 0)];
  for (let i = 0; i < 4; i++) {
    const b = new THREE.CylinderGeometry(0.04, 0.1, 1.5 + r() * 1.5, 4); b.translate(0, 0.8, 0); b.rotateZ((r() - 0.5) * 2.2); b.rotateY(r() * 6.3); b.translate(0, h * (0.5 + r() * 0.5), 0);
    parts.push(part(b, [0.35, 0.28, 0.22], 0));
  }
  return mergeGeometries(parts);
}
function palm(r) { // date and coconut-style palms for the beach
  const h = 6 + r() * 4, bend = 0.6 + r() * 1.4, parts = [];
  for (let i = 0; i < 6; i++) { const t0 = i / 6, t1 = (i + 1) / 6; const g = new THREE.CylinderGeometry(0.17 - t1 * 0.05, 0.2 - t0 * 0.05, h / 6 + 0.05, 6); g.translate(bend * t0 * t0 + (bend * (t1 * t1 - t0 * t0)) / 2, h * (t0 + t1) / 2, 0); parts.push(part(g, [0.45, 0.36, 0.25], 0)); }
  for (let k = 0; k < 8; k++) {
    const f = new THREE.IcosahedronGeometry(1, 0); f.scale(0.35, 0.06, 1.9); f.translate(0, 0, 1.8); f.rotateX(-0.35 - r() * 0.3); f.rotateY(k / 8 * Math.PI * 2 + r() * 0.3); f.translate(bend, h, 0);
    parts.push(part(f, LEAF, 0.75));
  }
  return mergeGeometries(parts);
}
function shrub(r) {
  const parts = [];
  for (let i = 0; i < 3; i++) { const g = new THREE.IcosahedronGeometry(0.6 + r() * 0.6, 1); g.translate((r() - 0.5) * 1.2, 0.4 + r() * 0.3, (r() - 0.5) * 1.2); parts.push(part(g, [0.32, 0.3, 0.22], 0.75)); }
  return mergeGeometries(parts);
}
function rock(r) {
  const g = new THREE.IcosahedronGeometry(1, 1);
  const p = g.attributes.position;
  const seed = r() * 100; // same random push for every copy of a shared corner, so the rock stays closed
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i); const k = 0.75 + 0.5 * (Math.sin(x * 12.9 + y * 78.2 + z * 37.7 + seed) * 0.5 + 0.5); p.setXYZ(i, x * k, y * k * 0.7, z * k); }
  g.computeVertexNormals();
  return part(g, [0.42, 0.40, 0.37], 0);
}

export function buildVegetation(W, Q, seed, ctx = {}) {
  const r = mulberry32(seed * 7 + 3);
  const group = new THREE.Group(); group.name = 'vegetation';
  const kinds = {
    pine: { make: pine, n: 6, mat: null, morph: 0.9 }, broad: { make: (rr) => broadleaf(rr), n: 6, morph: 0.6 },
    chinar: { make: (rr) => broadleaf(rr, true), n: 3, morph: 0.5 }, poplar: { make: poplar, n: 4, morph: 0.8 },
    dead: { make: deadTree, n: 4, morph: 0 }, palm: { make: palm, n: 4, morph: 0.3 }, shrub: { make: shrub, n: 4, morph: 1.2 }, rock: { make: rock, n: 5, morph: 1.4, rock: true },
  };
  for (const k in kinds) {
    const K = kinds[k];
    K.geos = Array.from({ length: K.n }, () => K.make(r));
    K.mat = patchStandard(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: K.rock ? 0.85 : 0.75, flatShading: !!K.rock }),
      { wind: !K.rock, leafAttr: true, sss: K.rock ? 0 : 0.9, rim: 1, morph: K.morph, wet: 1 });
    K.items = [];
  }
  const avoid = [...(ctx.footprints || [])];
  const blocked = (x, z, rad) => avoid.some((f) => Math.abs(x - f[0]) < f[2] + rad && Math.abs(z - f[1]) < f[3] + rad);
  const place = (kind, x, z, s, tint, force = false) => {
    const y = W.h(x, z);
    const ri = W.riverInfo(x, z);
    if (ri.d < ri.width * 0.5 + 1.5) return;
    if (y < (kind === 'palm' ? 0.5 : 1.6)) return;
    if (!force && blocked(x, z, 2)) return;
    kinds[kind].items.push({ x, y, z, s, tint, v: Math.floor(r() * kinds[kind].n), rot: r() * Math.PI * 2, tilt: (r() - 0.5) * 0.12, sx: 0.85 + r() * 0.3, sz: 0.85 + r() * 0.3 });
  };
  const dens = Q.trees;
  const tries = Math.floor(26000 * dens);
  for (let i = 0; i < tries; i++) {
    const x = -HALF + r() * HALF * 2, z = -HALF + r() * HALF * 2;
    const m = W.masks(x, z); const y = W.h(x, z);
    if (m.city > 0.3) continue;
    const slope = W.slopeAt(x, z);
    const clump = 0.5 + 0.5 * W.N.noise(x * 0.02, z * 0.02);
    const snow = y > 95 + W.N.noise(x * 0.05, z * 0.05) * 15;
    if (m.forest > 0.5 && r() < 0.55 * clump) { place(r() < 0.45 + (y > 30 ? 0.3 : 0) ? 'pine' : (r() < 0.12 ? 'chinar' : 'broad'), x, z, 0.8 + r() * 0.6, 1); continue; }
    if (m.mtn > 0.4 && !snow && y < 58 + W.N.noise(x * 0.03, z * 0.03) * 10 && slope < 0.8 && r() < 0.09 * clump) { place(r() < 0.7 ? 'pine' : 'shrub', x, z, 0.7 + r() * 0.5, 1); continue; }
    if (m.mtn > 0.4 && slope > 0.35 && r() < 0.05) { place('rock', x, z, 1.5 + r() * 4, 1); continue; }
    if (m.barren > 0.5) { const q = r(); if (q < 0.015) place('dead', x, z, 0.8 + r() * 0.6, 1); else if (q < 0.045) place('shrub', x, z, 0.6 + r() * 0.6, 1); else if (q < 0.06) place('rock', x, z, 1 + r() * 3.5, 1); continue; }
    if ((m.farm > 0.3 || m.village > 0.3) && r() < 0.012) { place(r() < 0.45 ? 'poplar' : (r() < 0.35 ? 'chinar' : 'broad'), x, z, 0.8 + r() * 0.5, 1); continue; }
  }
  // trees line the river banks and canals
  for (let i = 0; i < W.river.pts.length; i += 1) {
    const p = W.river.pts[i]; const t = W.river.cum[i] / W.river.total; const wd = W.river.widthAt(t) * 0.5;
    for (const side of [-1, 1]) if (r() < 0.6 * dens) place(r() < 0.5 ? 'poplar' : 'broad', p[0] + side * (wd + 4 + r() * 6), p[1] + (r() - 0.5) * 8, 0.8 + r() * 0.5, 1);
  }
  // palms along the back of the beach
  for (const sp of ctx.sand || []) if (sp[2] > 20 && r() < 0.25) place('palm', sp[0], sp[1], 0.8 + r() * 0.4, 1);
  // park trees inside the city
  for (const pk of ctx.parks || []) for (let i = 0; i < 6; i++) place(r() < 0.5 ? 'chinar' : 'broad', pk[0] + (r() - 0.5) * 16, pk[1] + (r() - 0.5) * 16, 0.6 + r() * 0.3, 1);
  for (const st of ctx.streetTrees || []) if (r() < 0.6) place('broad', st[0], st[1], 0.35 + r() * 0.12, 1);
  // seafront green belt: palms, shade trees and chinars, each a different size
  for (const [x, z, k] of ctx.belt || []) place(k, x, z, k === 'palm' ? 0.75 + r() * 0.35 : 0.45 + r() * 0.2, 1, true);

  // build instanced meshes in spatial chunks so off-screen trees are culled
  const CH = 200, m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), col = new THREE.Color();
  let total = 0;
  for (const k in kinds) {
    const K = kinds[k]; const buckets = new Map();
    for (const it of K.items) { const key = it.v + ':' + Math.floor((it.x + HALF) / CH) + ':' + Math.floor((it.z + HALF) / CH); if (!buckets.has(key)) buckets.set(key, []); buckets.get(key).push(it); }
    for (const [key, list] of buckets) {
      const v = +key.split(':')[0];
      const im = new THREE.InstancedMesh(K.geos[v], K.mat, list.length);
      list.forEach((it, i) => {
        e.set(it.tilt, it.rot, it.tilt * 0.7); q.setFromEuler(e);
        m4.compose(new THREE.Vector3(it.x, it.y - (K.rock ? it.s * 0.3 : 0.1), it.z), q, new THREE.Vector3(it.s * it.sx, it.s * (0.85 + r() * 0.3), it.s * it.sz));
        im.setMatrixAt(i, m4);
        const t = 0.85 + r() * 0.3; col.setRGB(t * (0.95 + r() * 0.1), t, t * (0.9 + r() * 0.1)); im.setColorAt(i, col);
      });
      im.castShadow = true; im.receiveShadow = true;
      im.computeBoundingSphere();
      group.add(im); total += list.length;
    }
  }
  return { group, count: total, kinds };
}
