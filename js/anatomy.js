import * as THREE from 'three';
import { patchStandard } from './globals.js';

// Anatomical bodies for people and four-legged animals.
// Each body is a set of parts (skull, neck, chest and rump, upper and lower legs with hooves,
// tail, ears, horns; for people the kameez, shalwar, upper and lower arms, hands, head, hair,
// beard, cap, veil). Every part is one instanced mesh per species, so a herd of 20 costs one
// draw call per part. Parts carry a vertex shade (hooves, muzzle and eyes are darker than the
// coat) that multiplies the animal's own colour, so one coat colour per animal is enough.
// Legs are jointed: the upper leg swings from the shoulder or hip, the lower leg from the knee,
// in the order a real walk uses (left hind, left fore, right hind, right fore).

const TAU = Math.PI * 2;
// ---- geometry helpers: every piece gets a 'color' (shade) attribute so parts can merge ----
function shade(g, k) { const n = g.attributes.position.count, c = new Float32Array(n * 3).fill(k); g.setAttribute('color', new THREE.BufferAttribute(c, 3)); return g; }
function prep(g) { if (g.index) g = g.toNonIndexed(); if (g.attributes.uv) g.deleteAttribute('uv'); return g; }
function merge(list) {
  const gs = list.map(prep), pos = [], nrm = [], col = [];
  for (const g of gs) { pos.push(...g.attributes.position.array); nrm.push(...g.attributes.normal.array); col.push(...g.attributes.color.array); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  return g;
}
// ellipsoid, kept light (about 100 to 200 triangles) since 300 bodies are drawn every frame
const ell = (w, h, l, x = 0, y = 0, z = 0, k = 1, d = 2) => { const g = new THREE.SphereGeometry(0.5, 8 + d * 2, 5 + d * 2); g.scale(w, h, l); g.translate(x, y, z); return shade(g, k); };
// a tapered limb hanging down from its joint (origin), length len
const limb = (r0, r1, len, k = 1, seg = 8) => { const g = new THREE.CylinderGeometry(r1, r0, len, seg); g.translate(0, -len / 2, 0); return shade(g, k); };
const lathe = (pts, k = 1, seg = 10, sz = 1) => { const g = new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), seg); g.scale(1, 1, sz); return shade(g, k); };

// ---------- four-legged animals ----------
// def: L body length, Wd width, H barrel depth, leg (ground to belly), head [w, h, l], neck
export function quadParts(def, id) {
  const { L, Wd, H, leg } = def, [hw, hh, hl] = def.head, P = {};
  // body: chest and shoulders forward, rump behind, belly between; a hump for zebu cattle
  const body = [ell(Wd, H, L * 0.62, 0, 0.03 * H, L * 0.2), ell(Wd * 0.95, H * 0.94, L * 0.58, 0, 0.04 * H, -L * 0.21), ell(Wd * 0.88, H * 0.86, L * 0.75, 0, -0.06 * H, 0)];
  if (def.hump) body.push(ell(Wd * 0.45, H * 0.5, L * 0.22, 0, H * 0.45, L * 0.28));
  if (def.wool) { // lumpy fleece
    for (let i = 0; i < 10; i++) { const a = i / 10 * TAU; body.push(ell(Wd * 0.48, H * 0.48, L * 0.36, Math.cos(a) * Wd * 0.32, Math.sin(a) * H * 0.3 + 0.05 * H, ((i % 3) - 1) * L * 0.3, 1, 0)); }
  }
  if (def.spots) for (let i = 0; i < 14; i++) { const a = (i * 2.4) % TAU, zz = ((i * 37) % 26) / 26 - 0.5; body.push(ell(0.05, 0.05, 0.05, Math.cos(a) * Wd * 0.47, Math.abs(Math.sin(a)) * H * 0.45, zz * L * 0.8, 3.0, 0)); } // white spots of the chital (shade 3 = lighter)
  P.body = merge(body);
  // neck: from the base at the chest, up and forward (+y in its own frame)
  const nl = def.neck + H * 0.3, nr0 = H * 0.3, nr1 = Math.max(hh, hw) * 0.42;
  const ng = new THREE.CylinderGeometry(nr1, nr0, nl, 10); ng.translate(0, nl / 2, 0);
  const neck = [shade(ng, 1)];
  if (def.ruff) neck.push(ell(Wd * 0.75, nl * 0.9, H * 0.55, 0, nl * 0.4, H * 0.1, 1.25)); // markhor's long neck hair
  if (id === 'cattle') neck.push(ell(Wd * 0.25, nl * 0.9, H * 0.35, 0, nl * 0.25, H * 0.18, 1)); // dewlap
  P.neck = merge(neck);
  // head, built forward (+z) from the poll; muzzle darker, eyes and nostrils dark, ears out to the sides
  const head = [ell(hw, hh, hl * 0.62, 0, -hh * 0.08, hl * 0.22), ell(hw * 0.72, hh * 0.66, hl * 0.55, 0, -hh * 0.32, hl * 0.66, 0.62), ell(hw * 0.5, hh * 0.32, hl * 0.12, 0, -hh * 0.4, hl * 0.94, 0.3, 1)];
  for (const s of [-1, 1]) {
    head.push(ell(hw * 0.16, hw * 0.16, hw * 0.12, s * hw * 0.43, hh * 0.04, hl * 0.4, 0.06, 1)); // eye
    const ear = ell(hw * (def.wool ? 0.42 : 0.3), hw * 0.1, hw * (def.wool ? 0.5 : 0.62), 0, 0, 0, 0.9, 1); ear.rotateZ(s * (def.wool ? 0.4 : -0.25)); ear.rotateY(s * 0.9); ear.translate(s * hw * 0.58, hh * 0.22, hl * 0.06); head.push(ear);
  }
  if (def.beard) head.push(ell(hw * 0.32, hh * 0.65, hw * 0.3, 0, -hh * 0.75, hl * 0.62, 0.35, 1));
  P.head = merge(head);
  // legs: upper leg with its muscle at the top, lower leg (cannon) with a dark hoof
  const total = leg + H * 0.35, l1 = total * 0.52, l2 = total * 0.48, r0 = Wd * 0.2, r1 = Wd * 0.1;
  // thigh: a long muscle that starts inside the body and tapers to the knee, then a knobbly knee
  P.legU = merge([limb(r0, r1 * 1.15, l1, 1, 10), ell(r0 * 2.3, l1 * 1.1, r0 * 2.5, 0, -l1 * 0.28, 0, 1, 1), ell(r1 * 2.6, r1 * 2.4, r1 * 2.6, 0, -l1, 0, 1, 0)]);
  P.legL = merge([limb(r1 * 1.05, r1 * 0.78, l2 - 0.06, 1, 10), ell(r1 * 2.0, r1 * 1.6, r1 * 2.1, 0, -l2 + 0.13, 0, 1, 0), (() => { const g = new THREE.CylinderGeometry(r1 * 0.95, r1 * 1.1, 0.08, 8); g.translate(0, -l2 + 0.04, r1 * 0.2); return shade(g, 0.22); })()]);
  P.l1 = l1; P.l2 = l2;
  // tail with a tuft (cattle and buffalo), short for goats and sheep
  const tl = id === 'cattle' || id === 'water_buffalo' ? L * 0.42 : L * 0.16;
  P.tail = merge([limb(0.035 * Wd + 0.01, 0.012, tl, 1, 6), ell(0.07, tl * 0.25, 0.07, 0, -tl, 0, id === 'cattle' || id === 'water_buffalo' ? 0.4 : 1, 1)]);
  return P;
}

// ---------- people (Peshawar dress: kameez and shalwar, waistcoat, pakol or topi, dupatta) ----------
export function humanParts() {
  const P = {};
  // kameez from shoulders to below the knee, flared over the shalwar; flattened front to back
  P.torso = lathe([[0.001, 0.58], [0.11, 0.57], [0.2, 0.5], [0.195, 0.4], [0.17, 0.2], [0.175, 0.0], [0.2, -0.2], [0.235, -0.48], [0.001, -0.48]], 1, 12, 0.72);
  P.vest = lathe([[0.0, 0.56], [0.12, 0.55], [0.212, 0.49], [0.205, 0.38], [0.185, 0.18], [0.188, 0.06], [0.0, 0.06]], 1, 12, 0.76);
  P.legU = limb(0.1, 0.085, 0.44, 1, 10);                                                  // baggy shalwar
  P.legL = merge([limb(0.08, 0.06, 0.4, 1, 10), (() => { const g = new THREE.BoxGeometry(0.1, 0.06, 0.25); g.translate(0, -0.42, 0.06); return shade(g, 0.25); })()]); // gathered at the ankle, sandal
  P.armU = limb(0.06, 0.055, 0.29, 1, 8);
  P.armL = limb(0.05, 0.042, 0.26, 1, 8);
  P.hand = (() => { const g = ell(0.07, 0.1, 0.045, 0, -0.04, 0, 1, 1); return g; })();
  // head on its neck: skull, nose, ears, dark eyes and brows
  P.head = merge([limb(0.052, 0.055, 0.1, 1, 8).translate(0, 0.1, 0), ell(0.17, 0.22, 0.2, 0, 0.19, 0.01, 1, 1), ell(0.035, 0.05, 0.05, 0, 0.17, 0.105, 0.92, -1),
    ...[-1, 1].flatMap((s) => [ell(0.03, 0.03, 0.02, s * 0.04, 0.2, 0.095, 0.08, -1), ell(0.05, 0.012, 0.02, s * 0.042, 0.228, 0.1, 0.25, -1), ell(0.03, 0.05, 0.03, s * 0.088, 0.18, 0.0, 0.92, -1)])]); // nose, eyes, brows and ears: a few pixels each, so the plainest spheres
  P.hair = merge([ell(0.178, 0.13, 0.205, 0, 0.255, -0.012, 1, 1)]);
  P.beard = merge([ell(0.15, 0.13, 0.12, 0, 0.115, 0.055, 1, 1), ell(0.08, 0.02, 0.04, 0, 0.155, 0.1, 1, 0)]);
  // pakol: a flat wool cap with a rolled brim (its colour picks pakol brown or a white topi)
  P.cap = merge([(() => { const g = new THREE.CylinderGeometry(0.108, 0.104, 0.07, 12); g.translate(0, 0.315, -0.005); return shade(g, 1); })(),
    (() => { const g = new THREE.TorusGeometry(0.1, 0.025, 4, 12); g.rotateX(Math.PI / 2); g.translate(0, 0.29, -0.005); return shade(g, 0.88); })()]);
  // dupatta: over the head and down over the shoulders and back
  P.veil = merge([(() => { const g = new THREE.SphereGeometry(0.125, 10, 7, 0, TAU, 0, Math.PI * 0.62); g.scale(1, 1.05, 1.1); g.translate(0, 0.21, -0.01); return shade(g, 1); })(),
    lathe([[0.001, 0.2], [0.1, 0.17], [0.16, 0.08], [0.23, -0.05], [0.25, -0.18], [0.24, -0.28]], 1, 12, 0.78).translate(0, 0.0, -0.01)]);
  return P;
}

// ---------- materials ----------
export function anatomyMaterial(opts = {}) {
  return patchStandard(new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, roughness: opts.rough ?? 0.82 }), { sss: opts.sss ?? 0.2 });
}
