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
// Gilgit-Baltistan conifers. Shapes follow each species' habit: blue pine open and drooping,
// spruce tall and narrow, fir narrow and dense and darkest, deodar a broad pyramid with flat tiers,
// chilgoza pine small and open. Survey shares and elevation bands are in SOURCES.md.
function conifer(r, o) {
  const h = o.h[0] + r() * o.h[1], parts = [part(new THREE.CylinderGeometry(0.15 * o.trunk, 0.32 * o.trunk, h * 0.5, 6).translate(0, h * 0.25, 0), o.bark || BARK, 0)];
  const layers = o.layers[0] + Math.floor(r() * o.layers[1]);
  for (let i = 0; i < layers; i++) {
    const t = i / layers, rad = ((1 - t) * o.spread + 0.4) * (0.8 + r() * 0.4), hh = h * o.tier;
    const g = new THREE.ConeGeometry(rad, hh, 7 + Math.floor(r() * 3), 1);
    if (o.flat) g.scale(1, 0.55, 1);
    g.translate((r() - 0.5) * o.jitter, h * o.base + t * h * (1 - o.base) * 0.95 + hh * 0.3, (r() - 0.5) * o.jitter);
    parts.push(part(g, o.leaf, 0.75));
  }
  return mergeGeometries(parts);
}
const SPECIES = {
  bluepine: { h: [13, 7], trunk: 1, layers: [4, 3], spread: 3.0, tier: 0.26, base: 0.3, jitter: 1.2, leaf: [0.36, 0.40, 0.38] },
  spruce: { h: [17, 8], trunk: 1.1, layers: [7, 3], spread: 2.4, tier: 0.22, base: 0.12, jitter: 0.25, leaf: [0.24, 0.29, 0.24] },
  fir: { h: [15, 7], trunk: 1.1, layers: [8, 3], spread: 2.0, tier: 0.2, base: 0.1, jitter: 0.15, leaf: [0.17, 0.23, 0.19] },
  deodar: { h: [12, 8], trunk: 1.3, layers: [5, 3], spread: 4.2, tier: 0.18, base: 0.18, jitter: 0.6, flat: true, leaf: [0.30, 0.36, 0.33] },
  chilgoza: { h: [7, 4], trunk: 0.9, layers: [3, 2], spread: 2.6, tier: 0.3, base: 0.35, jitter: 1.0, leaf: [0.34, 0.38, 0.30], bark: [0.45, 0.42, 0.38] },
};
// Himalayan birch: slender, white bark, a light open crown; juniper: low, gnarled and bushy
function birch(r) {
  const h = 6 + r() * 4, parts = [part(new THREE.CylinderGeometry(0.1, 0.18, h, 6).translate(0, h / 2, 0), [0.82, 0.8, 0.74], 0)];
  for (let i = 0; i < 4 + Math.floor(r() * 3); i++) { const sz = 0.9 + r() * 0.9, g = new THREE.IcosahedronGeometry(sz, 1); g.scale(0.8, 1.2, 0.8); g.translate((r() - 0.5) * 2, h * (0.6 + r() * 0.45), (r() - 0.5) * 2); parts.push(part(g, [0.38, 0.38, 0.3], 1)); }
  return mergeGeometries(parts);
}
function juniper(r) {
  const h = 2.5 + r() * 3, parts = [part(new THREE.CylinderGeometry(0.12, 0.3, h * 0.6, 5).rotateZ((r() - 0.5) * 0.6).translate(0, h * 0.3, 0), [0.35, 0.25, 0.18], 0)];
  for (let i = 0; i < 5 + Math.floor(r() * 4); i++) { const sz = 0.6 + r() * 0.9, g = new THREE.DodecahedronGeometry(sz, 0); g.translate((r() - 0.5) * 2.2, h * (0.3 + r() * 0.7), (r() - 0.5) * 2.2); parts.push(part(g, [0.2, 0.26, 0.2], 1)); }
  return mergeGeometries(parts);
}
// willows lean over streams with long drooping crowns
function willow(r) {
  const h = 5 + r() * 3, parts = [part(new THREE.CylinderGeometry(0.2, 0.4, h, 6).rotateZ((r() - 0.5) * 0.4).translate(0, h / 2, 0), BARK, 0)];
  for (let i = 0; i < 6; i++) { const sz = 1.4 + r(), g = new THREE.SphereGeometry(sz, 7, 6); g.scale(1, 1.6, 1); g.translate((r() - 0.5) * 3.5, h - 0.8 + (r() - 0.5), (r() - 0.5) * 3.5); parts.push(part(g, [0.40, 0.42, 0.3], 1)); }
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
// Storybook trees for the village and farms: a short trunk under a cluster of round, smooth
// puffs in one clear colour (green, blossom pink or autumn orange), or a stack of rounded cones.
function toyTree(r, crown) {
  const h = 1.6 + r() * 0.8, parts = [part(new THREE.CylinderGeometry(0.22, 0.32, h, 8).translate(0, h / 2, 0), [0.45, 0.3, 0.2], 0)];
  const n = 4 + Math.floor(r() * 3);
  for (let i = 0; i < n; i++) {
    const s = 1.1 + r() * 0.7, a = i / n * Math.PI * 2 + r();
    const g = new THREE.IcosahedronGeometry(s, 3); const rad = i === 0 ? 0 : 1.0 + r() * 0.4;
    g.translate(Math.cos(a) * rad, h + 1.2 + (i === 0 ? 0.9 : r() * 0.6), Math.sin(a) * rad);
    const k = 0.9 + r() * 0.2; parts.push(part(g, [crown[0] * k, crown[1] * k, crown[2] * k], 0.6));
  }
  return mergeGeometries(parts);
}
function toyPine(r) {
  const parts = [part(new THREE.CylinderGeometry(0.18, 0.26, 1.2, 8).translate(0, 0.6, 0), [0.45, 0.3, 0.2], 0)];
  for (let i = 0; i < 3; i++) { const g = new THREE.ConeGeometry(1.8 - i * 0.45, 1.7, 10); g.translate(0, 1.6 + i * 1.05, 0); parts.push(part(g, [0.16, 0.45, 0.28], 0.6)); }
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
// kans / sarkanda reed clump of the winter river flats: a fan of straw-coloured stems,
// a few with pale feathery plumes; darker at the base where last year's stems lie
function reed(r) {
  const parts = [], n = 22 + Math.floor(r() * 8);
  for (let i = 0; i < n; i++) {
    const h = 0.9 + r() * 1.3, a = r() * Math.PI * 2, lean = 0.05 + r() * 0.3, rr = Math.sqrt(r()) * 0.32;
    const g = new THREE.CylinderGeometry(0.006, 0.032, h, 3); g.translate(0, h / 2, 0); g.rotateZ(lean); g.rotateY(a); g.translate(Math.cos(a) * rr, 0, Math.sin(a) * rr);
    const t = 0.7 + r() * 0.35; parts.push(part(g, [0.56 * t, 0.42 * t, 0.24 * t], 0)); // straw, linear colour
    if (i % 3 === 0) { const p = new THREE.SphereGeometry(0.07, 4, 3); p.scale(0.7, 3.4, 0.7); p.translate(0, h + 0.14, 0); p.rotateZ(lean); p.rotateY(a); p.translate(Math.cos(a) * rr, 0, Math.sin(a) * rr); parts.push(part(p, [0.58, 0.5, 0.38], 0)); }
  }
  const base = new THREE.ConeGeometry(0.42, 0.5, 6); base.translate(0, 0.22, 0); parts.push(part(base, [0.24, 0.17, 0.09], 0));
  return mergeGeometries(parts);
}
// a few small pink and white river stones lying together
function pebbles(r) {
  const parts = [];
  for (let i = 0; i < 4; i++) { const g = new THREE.IcosahedronGeometry(0.06 + r() * 0.09, 0); g.scale(1, 0.55, 0.8 + r() * 0.4); g.translate((r() - 0.5) * 0.9, 0.02, (r() - 0.5) * 0.9); const pk = r() < 0.5; parts.push(part(g, pk ? [0.55, 0.28, 0.22] : [0.62, 0.6, 0.55], 0)); }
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
    pine: { make: pine, n: 3, mat: null, morph: 0.9 }, broad: { make: (rr) => broadleaf(rr), n: 4, morph: 0.6 },
    chinar: { make: (rr) => broadleaf(rr, true), n: 2, morph: 0.5 }, poplar: { make: poplar, n: 3, morph: 0.8 },
    bluepine: { make: (rr) => conifer(rr, SPECIES.bluepine), n: 3, morph: 0.8 }, spruce: { make: (rr) => conifer(rr, SPECIES.spruce), n: 3, morph: 0.7 },
    fir: { make: (rr) => conifer(rr, SPECIES.fir), n: 3, morph: 0.6 }, deodar: { make: (rr) => conifer(rr, SPECIES.deodar), n: 3, morph: 0.7 },
    chilgoza: { make: (rr) => conifer(rr, SPECIES.chilgoza), n: 2, morph: 0.8 }, birch: { make: birch, n: 2, morph: 0.7 }, juniper: { make: juniper, n: 2, morph: 1.0 },
    willow: { make: willow, n: 2, morph: 0.6 },
    toyGreen: { make: (rr) => toyTree(rr, [0.36, 0.68, 0.22]), n: 3, morph: 0.3, toy: true }, toyPink: { make: (rr) => toyTree(rr, [0.98, 0.70, 0.80]), n: 2, morph: 0.3, toy: true },
    toyOrange: { make: (rr) => toyTree(rr, [0.98, 0.58, 0.18]), n: 2, morph: 0.3, toy: true }, toyPine: { make: toyPine, n: 2, morph: 0.2, toy: true },
    // Imaad's OpenSCAD trees (models/scad/trees.scad): drawn with a simple stand-in until the models load
    scadPalm: { make: palm, n: 1, morph: 0.2, toy: true, scad: 'tree_palm' }, scadPine: { make: toyPine, n: 1, morph: 0.2, toy: true, scad: 'tree_pine' },
    scadRound: { make: (rr) => toyTree(rr, [0.36, 0.68, 0.22]), n: 1, morph: 0.2, toy: true, scad: 'tree_round', decid: true }, scadLow: { make: (rr) => toyTree(rr, [0.36, 0.68, 0.22]), n: 1, morph: 0.2, toy: true, scad: 'tree_lowpoly', decid: true },
    // our own low-poly trees (models/scad/trees_wild.scad), each with a far version used past 90 m
    scadOak: { make: (rr) => broadleaf(rr), n: 1, morph: 0.15, toy: true, scad: 'tree_oak', far: 'tree_oak_far', decid: true },
    scadTall: { make: poplar, n: 1, morph: 0.15, toy: true, scad: 'tree_tall', far: 'tree_tall_far', decid: true },
    scadSpread: { make: (rr) => broadleaf(rr, true), n: 1, morph: 0.15, toy: true, scad: 'tree_spread', far: 'tree_spread_far', decid: true },
    scadLayered: { make: toyPine, n: 1, morph: 0.1, toy: true, scad: 'tree_layered', far: 'tree_layered_far' },
    scadBirch: { make: birch, n: 1, morph: 0.15, toy: true, scad: 'tree_birch', far: 'tree_birch_far', decid: true },
    scadWeeping: { make: willow, n: 1, morph: 0.15, toy: true, scad: 'tree_weeping', far: 'tree_weeping_far', decid: true },
    scadBare: { make: deadTree, n: 1, morph: 0, toy: true, scad: 'tree_bare', far: 'tree_bare_far' },
    stump: { make: (rr) => deadTree(rr).scale(0.3, 0.1, 0.3), n: 1, morph: 0, toy: true, scad: 'tree_stump', still: true },
    log: { make: (rr) => deadTree(rr).scale(0.3, 0.1, 0.3), n: 1, morph: 0, toy: true, scad: 'tree_log', still: true },
    reed: { make: reed, n: 4, morph: 0, toy: true, matte: true }, pebbles: { make: pebbles, n: 3, morph: 0, toy: true, matte: true },
    dead: { make: deadTree, n: 2, morph: 0 }, palm: { make: palm, n: 2, morph: 0.3 }, shrub: { make: shrub, n: 3, morph: 1.2 }, rock: { make: rock, n: 3, morph: 1.4, rock: true },
  };
  for (const k in kinds) {
    const K = kinds[k];
    K.geos = Array.from({ length: K.n }, () => K.make(r));
    K.mat = K.matte
      ? patchStandard(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 }), { wind: true, sss: 0.15, morph: K.morph })
      : K.scad
      ? patchStandard(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75 }), { wind: !K.still, sss: 0.5, morph: K.morph, scadTree: true, decid: !!K.decid, wet: 1 })
      : K.toy
      ? patchStandard(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6 }), { wind: true, sss: 0.5, morph: K.morph })
      : patchStandard(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: K.rock ? 0.85 : 0.75, flatShading: !!K.rock }),
        { wind: !K.rock, leafAttr: true, sss: K.rock ? 0 : 0.9, morph: K.morph, wet: 1 });
    K.items = []; K.ims = []; K.fars = [];
  }
  const avoid = [...(ctx.footprints || [])];
  const blocked = (x, z, rad) => avoid.some((f) => Math.abs(x - f[0]) < f[2] + rad && Math.abs(z - f[1]) < f[3] + rad);
  const place = (kind, x, z, s, tint, force = false) => {
    const y = W.h(x, z);
    const ri = W.riverInfo(x, z);
    if (ri.d < ri.width * 0.5 + 1.5) return;
    if (y < (kind === 'palm' || kind === 'scadPalm' ? 0.5 : 1.6)) return;
    if (!force && blocked(x, z, 2)) return;
    kinds[kind].items.push({ x, y, z, s, tint, v: Math.floor(r() * kinds[kind].n), rot: r() * Math.PI * 2, tilt: (r() - 0.5) * 0.12, sx: 0.85 + r() * 0.3, sz: 0.85 + r() * 0.3 });
  };
  const gbSpecies = (y, rr) => {
    const q = rr();
    if (q < 0.03) return 'juniper';
    if (y < 16) return q < 0.55 ? 'broad' : q < 0.8 ? 'deodar' : 'bluepine';
    if (y < 32) return q < 0.4 ? 'deodar' : q < 0.5 ? 'chilgoza' : q < 0.85 ? 'bluepine' : 'spruce';
    if (y < 62) return q < 0.42 ? 'bluepine' : q < 0.72 ? 'spruce' : q < 0.92 ? 'fir' : 'birch';
    return q < 0.6 ? 'birch' : q < 0.75 ? 'juniper' : 'fir';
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
    // Gilgit-Baltistan forest by height band (world height stands in for 2,200-4,000 m):
    // holm oak low down, deodar and chilgoza pine above, then blue pine, spruce and fir,
    // birch at the tree line, and juniper scattered through all of it
    if ((m.forest > 0.5 || (m.mtn > 0.4 && !snow && slope < 0.8)) && r() < (m.forest > 0.5 ? 0.55 : 0.1) * clump && y < 78 + W.N.noise(x * 0.03, z * 0.03) * 10) { const qf = r(); let kf = qf < 0.22 ? 'scadPine' : qf < 0.36 ? 'scadLayered' : gbSpecies(y, r); if (kf === 'birch' && r() < 0.6) kf = 'scadBirch';
      place(kf, x, z, 0.75 + r() * 0.5, 0.85 + r() * 0.3);
      if (r() < 0.05) { const a = r() * 6.28; place(r() < 0.5 ? 'stump' : 'log', x + Math.cos(a) * 3.5, z + Math.sin(a) * 3.5, 0.8 + r() * 0.5, 1); } // the forest floor: an old stump or a fallen log
      continue; }
    if (m.mtn > 0.4 && slope > 0.35 && !snow && y < 70 && r() < 0.05) { place('rock', x, z, 1.5 + r() * 4, 1); continue; }
    if (m.barren > 0.5) { const q = r(); /* Cholistan: phog and lana shrubs on the sand, a few karir and jand trees, almost no rock */ if (q < 0.008) place(r() < 0.6 ? 'scadBare' : 'dead', x, z, 0.6 + r() * 0.5, 1); else if (q < 0.06) place('shrub', x, z, 0.45 + r() * 0.6, 0.8 + r() * 0.3); else if (q < 0.063) place('rock', x, z, 0.8 + r() * 1.5, 1); continue; }
    if ((m.farm > 0.3 || m.village > 0.3) && r() < 0.04 * clump * 1.6) { // storybook trees, gathered in groves
      if (m.farm > 0.6 && m.village < 0.3 && r() < 0.7) continue;    // mostly on field edges, not in the crop
      const q2 = 0.5 + 0.5 * W.N.noise(x * 0.015 + 9, z * 0.015 - 3), kind = q2 < 0.5 ? 'toyGreen' : q2 < 0.62 ? 'toyPine' : q2 < 0.8 ? 'toyPink' : 'toyOrange';
      const q3 = r(); if (q3 < 0.26) { place(q3 < 0.11 ? 'scadOak' : q3 < 0.22 ? 'scadSpread' : 'scadTall', x, z, 0.7 + r() * 0.4, 1); continue; } // oaks, shade trees and tall trees among the groves
      const k2 = kind === 'toyGreen' ? 'scadRound' : kind === 'toyPine' ? 'scadLow' : kind; place(r() < 0.25 ? (r() < 0.5 ? 'scadRound' : 'scadLow') : k2, x, z, (k2.startsWith('scad') ? 0.75 : 0.9) + r() * 0.45, 1); continue;
    }
  }
  // the river flats, as on the Kabul river near the city in winter: a dense belt of dry kans
  // reed along the water, thinning into loose clumps across a pale dusty floodplain, a few dark
  // shrubs among them, scattered pink and white stones, and only the odd tree
  for (let i = 0; i < W.river.pts.length; i += 1) {
    const p = W.river.pts[i]; const t = W.river.cum[i] / W.river.total; const wd = W.river.widthAt(t) * 0.5;
    const q = W.river.pts[Math.min(i + 1, W.river.pts.length - 1)], p0 = W.river.pts[Math.max(i - 1, 0)];
    let dx = q[0] - p0[0], dz = q[1] - p0[1]; const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
    for (const side of [-1, 1]) {
      if (r() < 0.12 * dens) { const q4 = r(); place(q4 < 0.25 ? 'willow' : q4 < 0.5 ? 'scadWeeping' : q4 < 0.75 ? 'poplar' : 'scadTall', p[0] + side * dz * (wd + 8 + r() * 20), p[1] - side * dx * (wd + 8 + r() * 20), 0.8 + r() * 0.5, 1); }
      for (let k = 0; k < 10; k++) {
        const off = wd + 1.5 + Math.pow(r(), 1.6) * 46, along = (r() - 0.5) * 5;
        const x = p[0] + side * dz * off + dx * along, z = p[1] - side * dx * off + dz * along;
        const m = W.masks(x, z); if (m.city > 0.2 || m.village > 0.3 || m.mtn > 0.5 || (m.farm > 0.5 && off > wd + 14)) continue;
        const patch = 0.5 + 0.5 * W.N.noise(x * 0.06 + 3, z * 0.06 - 8);           // drifts of reed, not an even spread
        const keep = off < wd + 12 ? 0.95 : patch > 0.58 ? 0.55 : 0.07;
        if (r() < keep * dens) place(r() < 0.08 ? 'shrub' : 'reed', x, z, 0.7 + r() * 0.6, 1);
        if (r() < 0.25 * dens) place('pebbles', x + (r() - 0.5) * 6, z + (r() - 0.5) * 6, 0.8 + r() * 0.6, 1);
      }
    }
  }
  // palms along the back of the beach
  for (const sp of ctx.sand || []) if (sp[2] > 20 && r() < 0.25) place('scadPalm', sp[0], sp[1], 0.75 + r() * 0.35, 1);
  for (const [x, z] of ctx.shade || []) place('scadSpread', x, z, 0.8 + r() * 0.3, 1); // broad shade trees by the farmsteads
  // park trees inside the city
  for (const pk of ctx.parks || []) for (let i = 0; i < 6; i++) { const q5 = r(); place(q5 < 0.3 ? 'chinar' : q5 < 0.55 ? 'broad' : q5 < 0.8 ? 'scadOak' : 'scadTall', pk[0] + (r() - 0.5) * 16, pk[1] + (r() - 0.5) * 16, 0.6 + r() * 0.3, 1); }
  for (const st of ctx.streetTrees || []) if (r() < 0.6) place('broad', st[0], st[1], 0.35 + r() * 0.12, 1);
  // seafront green belt: palms, shade trees and chinars, each a different size
  for (const [x, z, k] of ctx.belt || []) place(k === 'palm' ? 'scadPalm' : k, x, z, k === 'palm' ? 0.7 + r() * 0.3 : 0.45 + r() * 0.2, 1, true);

  // build instanced meshes in spatial chunks so off-screen trees are culled
  const CH = 400, // fewer, larger chunks: fewer draw calls
   _ch = 0, m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), col = new THREE.Color();
  let total = 0; const lodSets = [], genSets = [];
  for (const k in kinds) {
    const K = kinds[k]; const buckets = new Map();
    for (const it of K.items) { const key = it.v + ':' + Math.floor((it.x + HALF) / CH) + ':' + Math.floor((it.z + HALF) / CH); if (!buckets.has(key)) buckets.set(key, []); buckets.get(key).push(it); }
    for (const [key, list] of buckets) {
      const v = +key.split(':')[0];
      const im = new THREE.InstancedMesh(K.geos[v], K.mat, list.length);
      list.forEach((it, i) => {
        e.set(it.tilt, it.rot, it.tilt * 0.7); q.setFromEuler(e);
        m4.compose(new THREE.Vector3(it.x, it.y - (K.rock ? it.s * 0.3 : K.still ? 0.02 : 0.1), it.z), q, new THREE.Vector3(it.s * it.sx, it.s * (0.85 + r() * 0.3), it.s * it.sz));
        im.setMatrixAt(i, m4);
        const t = 0.85 + r() * 0.3; col.setRGB(t * (0.95 + r() * 0.1), t, t * (0.9 + r() * 0.1)); im.setColorAt(i, col);
      });
      im.castShadow = !['reed', 'pebbles', 'stump', 'log'].includes(k); im.receiveShadow = true; // ground-hugging things cast no shadow worth a draw
      im.computeBoundingSphere();
      group.add(im); total += list.length; K.ims.push(im);
      if (K.far) { // a far copy of the chunk: each tree is drawn by one or the other, by its distance
        const imFar = new THREE.InstancedMesh(K.geos[v], K.mat, list.length); imFar.count = 0; imFar.receiveShadow = true; imFar.castShadow = false;
        const sph = im.boundingSphere.clone(); sph.radius += 14; im.boundingSphere = sph; imFar.boundingSphere = sph;
        lodSets.push({ K, im, imFar, xz: list.map((it) => [it.x, it.z]), mats: im.instanceMatrix.array.slice(), cols: im.instanceColor.array.slice() });
        group.add(imFar); K.fars.push(imFar);
      } else genSets.push({ k, K, im, xz: list.map((it) => [it.x, it.z]), mats: im.instanceMatrix.array.slice(), cols: im.instanceColor.array.slice() });
    }
  }
  // swap in the OpenSCAD trees once their models have loaded (same instances, new shape)
  function useScad(geos) {
    let n = 0;
    for (const k in kinds) { const K = kinds[k]; if (!K.scad || !geos[K.scad]) continue; for (const im of K.ims) { im.geometry = geos[K.scad]; if (!K.far) im.computeBoundingSphere(); n += im.instanceMatrix.count; } if (K.far && geos[K.far]) for (const f of K.fars) f.geometry = geos[K.far]; }
    lodT = -1; return n;
  }
  // near and far versions: every 0.4 s each tree goes to the near or the far copy of its chunk
  // trees beyond FAR_MAX (more from high up) are lost in the haze and not drawn at all
  const LOD2 = 90 * 90, FAR_MAX = 650; let lodT = -1; const stats = { near: 0, far: 0, hidden: 0 };
  // The other kinds have no far version of their own, so every kind, variant and chunk in view was a
  // draw of its own at any distance. Past GEN_NEAR m each tree is drawn instead as one of two plain
  // shapes (a cone for the conifers, a round crown for the rest) in the kind's own leaf colour, all
  // kinds together in one draw per shape; reeds, pebbles, shrubs, rocks, stumps and logs are drawn
  // only within SMALL_M m. Same trees in the same places: only their far drawing is simpler.
  const GEN_NEAR = 180, SMALL_M = 150, SMALL = ['reed', 'pebbles', 'shrub', 'rock', 'stump', 'log', 'dead'];
  const CONE = ['pine', 'bluepine', 'spruce', 'fir', 'deodar', 'chilgoza', 'juniper', 'toyPine', 'scadPine', 'scadLayered'];
  const genShape = (cone) => { const leaf = cone ? new THREE.ConeGeometry(1, 0.82, 7) : new THREE.IcosahedronGeometry(1, 0); if (cone) leaf.translate(0, 0.59, 0); else { leaf.scale(1, 0.62, 1); leaf.translate(0, 0.62, 0); }
    const trunk = new THREE.CylinderGeometry(0.07, 0.1, 0.24, 5); trunk.translate(0, 0.12, 0);
    if (cone) { const top = new THREE.ConeGeometry(0.62, 0.5, 7); top.translate(0, 0.75, 0); leaf.scale(1, 0.75, 1); leaf.translate(0, -0.05, 0); leaf.copy(mergeGeometries([leaf.index ? leaf.toNonIndexed() : leaf, top.index ? top.toNonIndexed() : top])); } // two tiers
    // the leaf mark (aLeaf) as the near trees have it: 1 for broadleaves, which turn in autumn, less for evergreens
    const paint = (g, c, lf) => { g = g.index ? g.toNonIndexed() : g; const n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) a.set(c, i * 3); g.setAttribute('color', new THREE.BufferAttribute(a, 3)); g.setAttribute('aLeaf', new THREE.BufferAttribute(new Float32Array(n).fill(lf), 1)); if (g.attributes.uv) g.deleteAttribute('uv'); return g; };
    return mergeGeometries([paint(leaf, [1, 1, 1], cone ? 0.6 : 1), paint(trunk, [0.45, 0.36, 0.28], 0)]); };
  // two materials, as for the near trees: the wild trees take the season's leaf colour from the shader, the toy and model trees keep their own
  const genMats = [patchStandard(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75 }), { leafAttr: true, sss: 0.9 }), patchStandard(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7 }), { sss: 0.5 })];
  const genIdx = (S) => (CONE.includes(S.k) ? 0 : 1) + (S.K.toy || S.K.scad || S.K.matte ? 2 : 0);
  const GEN = [0, 1, 2, 3].map((gi) => { let cap = 0; for (const S of genSets) if (!SMALL.includes(S.k) && genIdx(S) === gi) cap += S.xz.length;
    const im = new THREE.InstancedMesh(genShape(gi % 2 === 0), genMats[gi >> 1], Math.max(1, cap)); im.count = 0; im.frustumCulled = false; im.castShadow = false; im.receiveShadow = true; im.setColorAt(0, new THREE.Color()); im.name = 'farTrees' + gi; group.add(im); return im; });
  const gm = new THREE.Matrix4(), gs = new THREE.Matrix4(), gc = new THREE.Color();
  // a kind's size (height, crown radius) and leaf colour, read from the shape it is drawn with now
  const sizeOf = (S) => { const g = S.im.geometry; if (S.geo === g) return; S.geo = g; g.computeBoundingBox(); const b = g.boundingBox, h = b.max.y - Math.max(0, b.min.y), rad = Math.max(b.max.x - b.min.x, b.max.z - b.min.z) / 2;
    const c = g.attributes.color, p = g.attributes.position; let r0 = 0, g0 = 0, b0 = 0, n = 0; if (c) for (let i = 0; i < c.count; i += 3) if (p.getY(i) > b.min.y + h * 0.45) { r0 += c.getX(i); g0 += c.getY(i); b0 += c.getZ(i); n++; }
    S.size = [Math.max(0.3, rad), Math.max(0.5, h)]; S.leaf = n ? [r0 / n, g0 / n, b0 / n] : [0.35, 0.55, 0.25]; };
  function update(cam, t) {
    if (t - lodT < 0.4 && lodT >= 0) return; lodT = t; stats.near = 0; stats.far = 0; stats.hidden = 0;
    const cx = cam.position.x, cz = cam.position.z, fm = FAR_MAX + Math.max(0, cam.position.y) * 1.2, FAR2 = fm * fm;
    for (const L of lodSets) {
      const A = L.im.instanceMatrix.array, B = L.imFar.instanceMatrix.array, CA = L.im.instanceColor.array; let nN = 0, nF = 0;
      const CB = L.imFar.instanceColor ? L.imFar.instanceColor.array : (L.imFar.setColorAt(0, col), L.imFar.instanceColor.array);
      for (let i = 0; i < L.xz.length; i++) {
        const dx = L.xz[i][0] - cx, dz = L.xz[i][1] - cz, d2 = dx * dx + dz * dz, near = d2 < LOD2;
        if (d2 > FAR2) { stats.hidden++; continue; }
        const m = L.mats.subarray(i * 16, i * 16 + 16), c = L.cols.subarray(i * 3, i * 3 + 3);
        if (near) { A.set(m, nN * 16); CA.set(c, nN * 3); nN++; } else { B.set(m, nF * 16); CB.set(c, nF * 3); nF++; }
      }
      L.im.count = nN; L.imFar.count = nF; L.im.visible = nN > 0; L.imFar.visible = nF > 0;
      L.im.instanceMatrix.needsUpdate = true; L.imFar.instanceMatrix.needsUpdate = true; L.im.instanceColor.needsUpdate = true; L.imFar.instanceColor.needsUpdate = true;
      stats.near += nN; stats.far += nF;
    }
    const nG = [0, 0, 0, 0];
    for (const S of genSets) {
      const small = SMALL.includes(S.k), lim = small ? SMALL_M : GEN_NEAR, L2 = lim * lim, A = S.im.instanceMatrix.array, CA = S.im.instanceColor.array; let nN = 0;
      const gi = small ? 0 : genIdx(S), G = small ? null : GEN[gi]; if (G) sizeOf(S);
      for (let i = 0; i < S.xz.length; i++) {
        const dx = S.xz[i][0] - cx, dz = S.xz[i][1] - cz, d2 = dx * dx + dz * dz;
        if (d2 < L2) { A.set(S.mats.subarray(i * 16, i * 16 + 16), nN * 16); CA.set(S.cols.subarray(i * 3, i * 3 + 3), nN * 3); nN++; continue; }
        if (!G || d2 > FAR2) { stats.hidden++; continue; }
        gm.fromArray(S.mats, i * 16); gs.makeScale(S.size[0], S.size[1], S.size[0]); gm.multiply(gs); G.setMatrixAt(nG[gi], gm);
        gc.setRGB(S.cols[i * 3] * S.leaf[0], S.cols[i * 3 + 1] * S.leaf[1], S.cols[i * 3 + 2] * S.leaf[2]); G.setColorAt(nG[gi], gc); nG[gi]++; stats.far++;
      }
      S.im.count = nN; S.im.visible = nN > 0; S.im.instanceMatrix.needsUpdate = true; S.im.instanceColor.needsUpdate = true; stats.near += nN;
    }
    GEN.forEach((G, i) => { G.count = nG[i]; G.visible = nG[i] > 0; G.instanceMatrix.needsUpdate = true; if (G.instanceColor) G.instanceColor.needsUpdate = true; });
  }
  // the country layout (js/rehome.js): every tree's place moves with its cluster; trees in no cluster go far off
  function rehome(Tof) {
    for (const L of [...lodSets, ...genSets]) for (let i = 0; i < L.xz.length; i++) { const T = Tof(L.xz[i][0], L.xz[i][1]), o = i * 16;
      if (T) { L.xz[i][0] += T[0]; L.xz[i][1] += T[1]; L.mats[o + 12] += T[0]; L.mats[o + 14] += T[1]; } else { L.xz[i][0] = L.xz[i][1] = 1e6; L.mats[o + 12] = L.mats[o + 14] = 1e6; } }
    lodT = -1;
  }
  for (const L of lodSets) { L.im.userData.ownRehome = true; L.imFar.userData.ownRehome = true; }
  for (const S of genSets) S.im.userData.ownRehome = true; for (const G of GEN) G.userData.ownRehome = true;
  return { group, count: total, kinds, useScad, update, rehome, lodStats: stats };
}
