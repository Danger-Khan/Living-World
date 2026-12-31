import { asphaltMaterial, roadAlong } from './asphalt.js';
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { mulberry32 } from './noise.js';
import { CITY, parkUniform, SEAFRONT, VILLAGE, EDU } from './world.js';
import { patchStandard } from './globals.js';
import { kitUniforms } from './kit.js';
import { buildOSMCity } from './osmcity.js';
import { work as craneWork, resting as craneResting } from './behaviours/crane.js';
import { noGridUniform } from './world.js';
import { buildUnderground } from './underground.js';

// ---------- facade textures drawn on canvases (colour, emissive, normal, roughness) ----------
function facadeSet(style, seed) {
  const r = mulberry32(seed);
  const S = 512, cols = 8, floors = 8, cw = S / cols, fh = S / floors;
  const mk = () => { const c = document.createElement('canvas'); c.width = c.height = S; return c; };
  const color = mk(), emis = mk(), hgt = mk(), rough = mk();
  const cx = color.getContext('2d'), ex = emis.getContext('2d'), hx = hgt.getContext('2d'), rx = rough.getContext('2d');
  const wall = style === 'office' ? '#9aa4ab' : '#d8d0c4';
  cx.fillStyle = wall; cx.fillRect(0, 0, S, S);
  ex.fillStyle = '#000'; ex.fillRect(0, 0, S, S);
  hx.fillStyle = '#808080'; hx.fillRect(0, 0, S, S);
  rx.fillStyle = '#e0e0e0'; rx.fillRect(0, 0, S, S); // green channel = roughness
  for (let f = 0; f < floors; f++) for (let c = 0; c < cols; c++) {
    const x = c * cw, y = f * fh;
    let wx, wy, ww, wh;
    if (style === 'office') { wx = x + 2; wy = y + 3; ww = cw - 4; wh = fh - 8; }
    else if (style === 'house') { wx = x + cw * 0.25; wy = y + fh * 0.25; ww = cw * 0.5; wh = fh * 0.5; }
    else { wx = x + cw * 0.18; wy = y + fh * 0.2; ww = cw * 0.64; wh = fh * 0.55; }
    // slab line
    cx.fillStyle = 'rgba(0,0,0,0.12)'; cx.fillRect(x, y + fh - 4, cw, 4);
    hx.fillStyle = '#a0a0a0'; hx.fillRect(x, y + fh - 4, cw, 4);
    if (style === 'apartment' && c % 2 === 0) { cx.fillStyle = 'rgba(60,50,40,0.35)'; cx.fillRect(x, y + fh * 0.72, cw * 2, fh * 0.12); hx.fillStyle = '#c8c8c8'; hx.fillRect(x, y + fh * 0.72, cw * 2, fh * 0.12); }
    const glass = style === 'office' ? `rgb(${40 + r() * 20},${70 + r() * 25},${90 + r() * 30})` : `rgb(${30 + r() * 30},${38 + r() * 30},${45 + r() * 30})`;
    cx.fillStyle = glass; cx.fillRect(wx, wy, ww, wh);
    cx.strokeStyle = style === 'office' ? '#555c62' : '#f2eee8'; cx.lineWidth = 2; cx.strokeRect(wx, wy, ww, wh);
    if (r() < 0.25 && style !== 'office') { cx.fillStyle = ['#8a3b2f', '#3b5e8a', '#6b8a3b', '#c49a3a'][Math.floor(r() * 4)]; cx.fillRect(wx, wy, ww * 0.45, wh); }
    hx.fillStyle = '#404040'; hx.fillRect(wx, wy, ww, wh);
    rx.fillStyle = '#181818'; rx.fillRect(wx, wy, ww, wh);
    if (r() < (style === 'office' ? 0.55 : 0.45)) {
      const warm = r() < (style === 'office' ? 0.35 : 0.8);
      const k = 0.5 + r() * 0.5;
      ex.fillStyle = warm ? `rgba(255,${170 + r() * 40},${90 + r() * 40},${k})` : `rgba(${190 + r() * 40},${215 + r() * 30},255,${k})`;
      ex.fillRect(wx + 1, wy + 1, ww - 2, wh - 2);
      if (r() < 0.4) { ex.fillStyle = 'rgba(0,0,0,0.6)'; ex.fillRect(wx + 1, wy + 1, ww * (0.2 + r() * 0.4), wh - 2); } // curtains
    }
  }
  // normal map from the height canvas
  const hd = hx.getImageData(0, 0, S, S).data, nc = mk(), nx = nc.getContext('2d'), out = nx.createImageData(S, S);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const i = (y * S + x) * 4, l = hd[(y * S + Math.max(0, x - 1)) * 4], rr = hd[(y * S + Math.min(S - 1, x + 1)) * 4];
    const u = hd[(Math.max(0, y - 1) * S + x) * 4], d = hd[(Math.min(S - 1, y + 1) * S + x) * 4];
    let vx = (l - rr) / 255 * 3, vy = (d - u) / 255 * 3, vz = 1; const len = Math.hypot(vx, vy, vz);
    out.data[i] = (vx / len * 0.5 + 0.5) * 255; out.data[i + 1] = (vy / len * 0.5 + 0.5) * 255; out.data[i + 2] = (vz / len * 0.5 + 0.5) * 255; out.data[i + 3] = 255;
  }
  nx.putImageData(out, 0, 0);
  const tex = (c, srgb) => { const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t; };
  return { map: tex(color, true), emissiveMap: tex(emis, true), normalMap: tex(nc), roughnessMap: tex(rough) };
}

// box with walls UV-mapped in metres so windows keep their size on any building
function buildingGeo(w, d, h, u0, v0, tile = [32, 28]) {
  const pos = [], uv = [], nrm = [], idx = [];
  const faces = [[[-w / 2, -d / 2], [w / 2, -d / 2], [0, 0, -1]], [[w / 2, -d / 2], [w / 2, d / 2], [1, 0, 0]], [[w / 2, d / 2], [-w / 2, d / 2], [0, 0, 1]], [[-w / 2, d / 2], [-w / 2, -d / 2], [-1, 0, 0]]];
  let run = u0;
  for (const [a, b, n] of faces) {
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]), base = pos.length / 3;
    pos.push(b[0], 0, b[1], a[0], 0, a[1], a[0], h, a[1], b[0], h, b[1]);
    const ua = run / tile[0], ub = (run + len) / tile[0];
    uv.push(ua, v0, ub, v0, ub, v0 + h / tile[1], ua, v0 + h / tile[1]);
    for (let k = 0; k < 4; k++) nrm.push(...n);
    idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
    run += len;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3)); g.setIndex(idx);
  return g.toNonIndexed();
}
function colored(geo, c) {
  const g = geo.index ? geo.toNonIndexed() : geo; const n = g.attributes.position.count, a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; }
  g.setAttribute('color', new THREE.BufferAttribute(a, 3));
  if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n * 2), 2));
  return g;
}

// a light beam's cone, bright at the lamp end and fading out along its length (lamp at x = 0)
function fadeAlong(g, len) { const p = g.attributes.position, c = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) { const f = Math.max(0, 1 - Math.abs(p.getX(i)) / len) ** 1.5; c[i * 3] = c[i * 3 + 1] = c[i * 3 + 2] = f; }
  g.setAttribute('color', new THREE.BufferAttribute(c, 3)); }

export function buildCity(W, Q, seed, app, opt = {}) {
  const osm = opt.osm || null; // a real street map: if given, the inner blocks come from it
  const r = mulberry32(seed * 13 + 5);
  const group = new THREE.Group(); group.name = 'city';
  const G0 = 4.0; // city ground height
  const footprints = [], parks = [], lamps = [], labels = [], streetTrees = [], anim = [];
  const sets = { apartment: facadeSet('apartment', seed + 1), office: facadeSet('office', seed + 2), house: facadeSet('house', seed + 3) };
  const facadeMats = {}, facadeGeos = { apartment: [], office: [], house: [] };
  for (const k in sets) {
    facadeMats[k] = patchStandard(new THREE.MeshStandardMaterial({ ...sets[k], vertexColors: true, roughness: 1, metalness: k === 'office' ? 0.25 : 0,
      emissive: new THREE.Color(1, 1, 1), emissiveIntensity: 0 }), { wet: 1 });
  }
  const solid = [];   // plain coloured parts (vertex colours)
  const bldgSolid = []; // roof clutter of the simple buildings, hidden once the Blender models load
  let curList = solid;
  const glow = [];    // emissive parts (lights, signs)
  const mat = patchStandard(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75 }), { wet: 1 });
  const glowMat = new THREE.MeshStandardMaterial({ vertexColors: true, emissive: 0xffffff, emissiveIntensity: 0, color: 0x222222 });
  const C = (hex) => new THREE.Color(hex);
  const box = (w, h, d, x, y, z, c, ry = 0, list = curList) => { const g = new THREE.BoxGeometry(w, h, d); if (ry) g.rotateY(ry); g.translate(x, y + h / 2, z); list.push(colored(g, typeof c === 'number' ? C(c) : c)); };
  const cyl = (rt, rb, h, x, y, z, c, seg = 8, list = curList) => { const g = new THREE.CylinderGeometry(rt, rb, h, seg); g.translate(x, y + h / 2, z); list.push(colored(g, C(c))); };
  const label = (name, x, y, z, kind) => labels.push({ name, x, y, z, kind });

  const paint = ['#e8dcc8', '#d9c3a0', '#e3b9a0', '#cfd8c8', '#f0e6d2', '#d6a77a', '#c9cfd6', '#e7d0b0', '#b8a48c'];
  const lots = [];
  function addBuilding(style, x, z, w, d, h, ry = null) {
    curList = bldgSolid;
    const tint = style === 'office' ? new THREE.Color().setHSL(0.55 + r() * 0.08, 0.15 + r() * 0.2, 0.55 + r() * 0.25) : new THREE.Color(paint[Math.floor(r() * paint.length)]);
    const g = buildingGeo(w, d, h, r() * 32, Math.floor(r() * 8) / 8);
    if (ry !== null) g.rotateY(ry);
    g.translate(x, G0 - 0.2, z);
    if (ry !== null) { // a building turned to face a real street: roof slab only, no rooftop clutter
      facadeGeos[style].push(colored(g, tint));
      box(w + 0.4, 0.5, d + 0.4, x, G0 + h - 0.2, z, 0x8d877e, ry);
      const c = Math.cos(ry), s2 = Math.sin(ry), hw = w / 2, hd = d / 2;
      footprints.push([x, z, Math.abs(hw * c) + Math.abs(hd * s2), Math.abs(hw * s2) + Math.abs(hd * c), -1]);
      lots.push({ style, x, z, w, d, h, ry, tint: tint.getHex() });
      curList = solid; return;
    }
    facadeGeos[style].push(colored(g, tint));
    // roof slab, parapet and rooftop clutter: water tanks, AC units, antennas
    box(w + 0.4, 0.5, d + 0.4, x, G0 + h - 0.2, z, style === 'office' ? 0x4d5257 : 0x8d877e);
    if (style !== 'office') { box(w + 0.4, 1.0, 0.25, x, G0 + h, z - d / 2, 0x9a948a); box(w + 0.4, 1.0, 0.25, x, G0 + h, z + d / 2, 0x9a948a); }
    const tanks = Math.floor(r() * 3);
    for (let i = 0; i < tanks; i++) cyl(0.7, 0.7, 1.4, x + (r() - 0.5) * (w - 3), G0 + h + 0.3, z + (r() - 0.5) * (d - 3), r() < 0.7 ? 0x1a1a1a : 0x2b6cb0, 10);
    if (r() < 0.6) box(1.2, 0.8, 0.8, x + (r() - 0.5) * (w - 3), G0 + h + 0.3, z + (r() - 0.5) * (d - 3), 0xb0b0b0);
    if (h > 55) { cyl(0.12, 0.12, 8, x, G0 + h, z, 0x777777, 5); const bl = new THREE.SphereGeometry(0.45, 8, 6); bl.translate(x, G0 + h + 8.2, z); glow.push(colored(bl, C(0xff2020))); anim.push({ t: 'blink', y: G0 + h + 8.2 }); }
    footprints.push([x, z, w / 2, d / 2]);
    lots.push({ style, x, z, w, d, h, tint: tint.getHex() });
    curList = solid;
  }
  const bx = (i) => CITY.x0 + CITY.cell * (i + 0.5), bz = (j) => CITY.z0 + CITY.cell * (j + 0.5);
  const inner = CITY.cell - CITY.road - 5.2; // usable block size
  function fillBlock(i, j, kind) {
    const cx = bx(i), cz = bz(j);
    const lots = kind === 'house' ? 3 : (r() < 0.5 ? 2 : 1);
    const sz = inner / lots;
    for (let a = 0; a < lots; a++) for (let b = 0; b < lots; b++) {
      const x = cx - inner / 2 + sz * (a + 0.5), z = cz - inner / 2 + sz * (b + 0.5);
      const w = sz - 0.6 - r() * 0.8, d = sz - 0.6 - r() * 0.8; // packed close: narrow gaps between neighbours
      let h;
      if (kind === 'office') h = 28 + r() * 70 * (lots === 1 ? 1.2 : 0.7);
      else if (kind === 'apartment') h = 12 + r() * 22;
      else h = 6 + Math.floor(r() * 3) * 3.2;
      addBuilding(kind === 'house' ? 'house' : kind, x, z, w, d, h);
    }
  }
  // ---- special places ----
  function fireStation(cx, cz) {
    curList = bldgSolid; civicSites.push({ name: 'fire_station', cx, cz }); // simple shapes until the Blender model arrives
    box(22, 9, 14, cx, G0, cz - 3, 0xa8382c);
    for (let k = 0; k < 3; k++) { box(5, 5.5, 0.3, cx - 7 + k * 7, G0, cz + 4.05, 0xeeeeee); box(5, 0.5, 0.35, cx - 7 + k * 7, G0 + 5.5, cz + 4.1, 0xcc2020); }
    box(3, 16, 3, cx + 9, G0, cz - 7, 0x8a2a22); // hose drying tower
    box(20, 0.6, 1.2, cx, G0 + 9, cz + 4.3, 0xeeeeee);
    for (let k = 0; k < 2; k++) { // fire engines on the apron
      box(2.4, 2.6, 7.5, cx - 7 + k * 7, G0 + 0.6, cz + 9, 0xd01818); box(2.3, 0.4, 6, cx - 7 + k * 7, G0 + 3.2, cz + 9, 0xc0c0c0);
      const l = new THREE.BoxGeometry(1.6, 0.3, 0.3); l.translate(cx - 7 + k * 7, G0 + 3.5, cz + 5.6); glow.push(colored(l, C(0x4060ff)));
    }
    label('Fire station', cx, G0 + 18, cz, 'service');
  }
  function policeStation(cx, cz) {
    curList = bldgSolid; civicSites.push({ name: 'police_station', cx, cz }); // simple shapes until the Blender model arrives
    box(20, 10, 14, cx, G0, cz - 2, 0xeeeeea); box(20.2, 1.2, 14.2, cx, G0 + 6.5, cz - 2, 0x1f3f8f);
    box(6, 3.5, 4, cx, G0, cz + 6.5, 0xdddddd); cyl(0.08, 0.08, 12, cx + 9, G0, cz + 7, 0xcccccc, 5);
    const flag = new THREE.PlaneGeometry(3, 2, 8, 1); flag.translate(cx + 10.5, G0 + 11, cz + 7);
    const fm = new THREE.Mesh(flag, new THREE.MeshStandardMaterial({ color: 0x0b5d1e, side: THREE.DoubleSide, roughness: 0.8 }));
    fm.userData.base = flag.attributes.position.array.slice(); anim.push({ t: 'flag', mesh: fm, x0: cx + 9 }); group.add(fm);
    for (let k = 0; k < 2; k++) {
      box(2.0, 1.2, 4.6, cx - 6 + k * 5, G0 + 0.3, cz + 9, 0xf4f4f4); box(1.8, 0.7, 2.4, cx - 6 + k * 5, G0 + 1.5, cz + 9, 0x101820);
      const lb = new THREE.BoxGeometry(1.4, 0.25, 0.4); lb.translate(cx - 6 + k * 5, G0 + 2.35, cz + 9); glow.push(colored(lb, C(k ? 0xff2020 : 0x2040ff)));
    }
    anim.push({ t: 'police' });
    label('Police station', cx, G0 + 16, cz, 'service');
  }
  function gasStation(cx, cz) {
    curList = bldgSolid; civicSites.push({ name: 'fuel_station', cx, cz }); // simple shapes until the Blender model arrives
    box(18, 0.8, 12, cx, G0 + 5.5, cz, 0xf2f2f2); box(18.2, 0.9, 0.2, cx, G0 + 5.4, cz - 6, 0x0b8a3a); box(18.2, 0.9, 0.2, cx, G0 + 5.4, cz + 6, 0x0b8a3a);
    for (const [dx, dz] of [[-7, -4], [7, -4], [-7, 4], [7, 4]]) box(0.5, 5.5, 0.5, cx + dx, G0, cz + dz, 0xdddddd);
    for (let k = 0; k < 4; k++) { box(0.9, 1.8, 0.6, cx - 4.5 + k * 3, G0, cz, 0xe8e8e8); box(0.92, 0.4, 0.62, cx - 4.5 + k * 3, G0 + 1.4, cz, 0x0b8a3a); }
    const under = new THREE.BoxGeometry(17, 0.1, 11); under.translate(cx, G0 + 5.45, cz); glow.push(colored(under, C(0xffffff)));
    box(8, 4, 6, cx + 2, G0, cz + 11, 0xe0e0e0); box(1, 7, 1.5, cx - 9, G0, cz + 9, 0x0b8a3a);
    const sign = new THREE.BoxGeometry(1.6, 2.4, 0.3); sign.translate(cx - 9, G0 + 6, cz + 9); glow.push(colored(sign, C(0x30ff80)));
    lamps.push([cx, cz, 9]);
    label('Gas station', cx, G0 + 10, cz, 'service');
  }
  function school(cx, cz) {
    curList = bldgSolid; civicSites.push({ name: 'school', cx, cz }); // simple shapes until the Blender model arrives
    box(24, 8, 6, cx, G0, cz - 9, 0xe6c86e); box(6, 8, 14, cx - 9, G0, cz + 1, 0xe6c86e); box(6, 8, 14, cx + 9, G0, cz + 1, 0xe6c86e);
    for (let k = 0; k < 6; k++) box(2, 1.6, 0.2, cx - 10 + k * 4, G0 + 4.5, cz - 5.9, 0x30404a);
    box(10, 0.05, 8, cx, G0 + 0.05, cz + 3, 0x2f7d3a); box(0.15, 2.4, 3, cx - 5, G0, cz + 3, 0xffffff); box(0.15, 2.4, 3, cx + 5, G0, cz + 3, 0xffffff);
    label('School', cx, G0 + 12, cz, 'education');
  }
  function university(cx, cz) {
    curList = bldgSolid; civicSites.push({ name: 'university', cx, cz }); // simple shapes until the Blender model arrives
    // red brick hall with white domes and small towers, in the old Peshawar college style
    box(26, 12, 12, cx, G0, cz - 4, 0x9c4a2e); box(8, 16, 8, cx, G0, cz - 4, 0xa65233);
    const dome = (x, y, z, rad) => { const g = new THREE.SphereGeometry(rad, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2); g.translate(x, y, z); solid.push(colored(g, C(0xf2f0ea))); };
    dome(cx, G0 + 16, cz - 4, 4); for (const dx of [-12, 12]) { cyl(1.2, 1.4, 17, cx + dx, G0, cz - 9, 0xa65233, 8); dome(cx + dx, G0 + 17, cz - 9, 1.6); }
    for (let k = 0; k < 7; k++) box(1.6, 3, 0.2, cx - 10.5 + k * 3.5, G0 + 2, cz + 2.05, 0x2a2420);
    box(22, 0.05, 6, cx, G0 + 0.06, cz + 7, 0x3c8a3c);
    label('University', cx, G0 + 24, cz, 'education');
  }
  function market(cx, cz, isFood) {
    // bazaar: rows of stalls with cloth awnings and goods, string lights at night
    const cloth = [0xc0392b, 0xe67e22, 0xf1c40f, 0x16a085, 0x8e44ad, 0x2980b9, 0xd35400, 0x27ae60];
    curList = bldgSolid; // simple stalls until the Blender stalls load
    for (let row = 0; row < 3; row++) for (let k = 0; k < 6; k++) {
      const x = cx - 11 + k * 4.4, z = cz - 8 + row * 8;
      stalls.push({ x, z, food: isFood, tint: cloth[Math.floor(r() * cloth.length)] });
      box(3.6, 1.0, 2.0, x, G0, z, 0x6b4a2b);                                      // counter
      for (let g = 0; g < 3; g++) box(0.9, 0.35, 0.9, x - 1.1 + g * 1.1, G0 + 1.0, z, [0xd94c2b, 0xf2a93b, 0x8bbf3f, 0xe8d35a, 0x7a3fa0][Math.floor(r() * 5)]);
      const aw = new THREE.BoxGeometry(4.0, 0.12, 3.0); aw.rotateX(-0.25); aw.translate(x, G0 + 2.8, z - 0.3); solid.push(colored(aw, C(cloth[Math.floor(r() * cloth.length)])));
      cyl(0.05, 0.05, 2.8, x - 1.8, G0, z + 1.0, 0x444444, 4); cyl(0.05, 0.05, 2.8, x + 1.8, G0, z + 1.0, 0x444444, 4);
      const bulb = new THREE.SphereGeometry(isFood ? 0.32 : 0.16, 6, 4); bulb.translate(x, G0 + 2.5, z + 1.2); glow.push(colored(bulb, C(isFood ? 0xff8a30 : 0xffd27a)));
      if (isFood && k % 2 === 0) { cyl(0.35, 0.45, 0.4, x + 0.8, G0 + 1.0, z, 0x777777, 8); anim.push({ t: 'steam', x: x + 0.8, y: G0 + 1.5, z }); }
    }
    lamps.push([cx, cz, 11]); curList = solid;
    return { x: cx, z: cz };
  }
  function taxiStand(cx, cz) {
    box(10, 0.25, 3, cx, G0, cz, 0xb8b8b8); cyl(0.08, 0.08, 4, cx - 5.5, G0, cz, 0x333333, 5);
    const s = new THREE.BoxGeometry(2.4, 0.9, 0.2); s.translate(cx - 5.5, G0 + 4.2, cz); glow.push(colored(s, C(0xffd21a)));
    label('Taxi stand', cx, G0 + 8, cz, 'transport');
    return { x: cx, z: cz };
  }
  let consSite = null; const civicSites = [], stalls = [], containers = [], sheds = [];
  function construction(cx, cz) {
    curList = bldgSolid; consSite = [cx, cz];
    // a huge tower under construction with a tower crane
    const floors = 34, fh = 3.6, done = 22;
    box(8, floors * fh * 0.9, 8, cx, G0, cz, 0x9a968e); // concrete core
    for (let f = 0; f <= floors; f++) {
      const y = G0 + f * fh;
      if (f <= done || f % 2 === 0) box(24, 0.45, 24, cx, y, cz, 0xa9a59c);
      if (f < floors) for (const dx of [-11, -3.7, 3.7, 11]) for (const dz of [-11, 11]) box(0.7, fh, 0.7, cx + dx, y, cz + dz, 0xb3afa6);
      if (f < done - 6) { // glass skin on finished floors
        for (const [w, d, x, z] of [[24, 0.2, cx, cz - 12], [24, 0.2, cx, cz + 12], [0.2, 24, cx - 12, cz], [0.2, 24, cx + 12, cz]]) box(w, fh - 0.4, d, x, y + 0.45, z, 0x5d7f8f);
      } else if (f < done) {
        for (const [w, d, x, z] of [[24, 0.15, cx, cz - 12.2], [0.15, 24, cx + 12.2, cz]]) box(w, fh - 0.4, d, x, y + 0.45, z, 0x2f8a46); // green safety net
      }
      if (f % 4 === 0 && f > done - 4) { const wl = new THREE.BoxGeometry(0.6, 0.3, 0.6); wl.translate(cx + 11, y + 1, cz + 11); glow.push(colored(wl, C(0xfff0c0))); }
    }
    // fence and site cabins
    box(40, 2.2, 0.2, cx, G0, cz - 17, 0x2a6ab0); box(40, 2.2, 0.2, cx, G0, cz + 17, 0x2a6ab0);
    box(6, 2.6, 2.6, cx - 14, G0, cz + 14, 0xe0a020); box(6, 2.6, 2.6, cx + 14, G0, cz + 14, 0xe0a020);
    // tower crane: mast plus rotating jib
    const mastH = floors * fh + 18;
    box(2, mastH, 2, cx + 16, G0, cz - 10, 0xf2b705);
    const jib = new THREE.Group(); jib.position.set(cx + 16, G0 + mastH, cz - 10);
    const jm = new THREE.MeshStandardMaterial({ color: 0xf2b705, roughness: 0.6 });
    const arm = new THREE.Mesh(new THREE.BoxGeometry(60, 1.6, 1.6), jm); arm.position.x = 18; jib.add(arm);
    const cab = new THREE.Mesh(new THREE.BoxGeometry(3, 2.5, 2.5), jm); cab.position.set(0, -1.8, 0); jib.add(cab);
    const cw = new THREE.Mesh(new THREE.BoxGeometry(4, 3, 2.5), new THREE.MeshStandardMaterial({ color: 0x777777 })); cw.position.set(-10, -1.5, 0); jib.add(cw);
    const cable = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 1, 4), new THREE.MeshStandardMaterial({ color: 0x222222 })); jib.add(cable);
    const load = new THREE.Mesh(new THREE.BoxGeometry(3, 1.2, 1.2), new THREE.MeshStandardMaterial({ color: 0x8a5a2a })); jib.add(load);
    const tip = new THREE.Mesh(new THREE.SphereGeometry(0.5, 6, 4), new THREE.MeshStandardMaterial({ color: 0x220000, emissive: 0xff2020, emissiveIntensity: 2 })); tip.position.set(48, 1, 0); jib.add(tip);
    // red lights at night: over the cab (the control room), on the trolley over the hook, on the counter-jib
    const lampMat = new THREE.MeshStandardMaterial({ color: 0x330000, emissive: 0xff2a1a, emissiveIntensity: 0 });
    const lampGeo = new THREE.SphereGeometry(0.35, 6, 4);
    const cabLamp = new THREE.Mesh(lampGeo, lampMat); cabLamp.position.set(0, 1.4, 0); jib.add(cabLamp);
    const backLamp = new THREE.Mesh(lampGeo, lampMat); backLamp.position.set(-12, 1.2, 0); jib.add(backLamp);
    const trolleyLamp = new THREE.Mesh(lampGeo, lampMat); trolleyLamp.position.set(14, 1.2, 0); jib.add(trolleyLamp);
    jib.traverse((o) => { if (o.isMesh && o.material !== lampMat) { o.castShadow = true; } });
    // a soft red glow round each lamp, a fixed size on screen, so the lamps read from the port and across the city at night
    const glowTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'), r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
      r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.25, 'rgba(255,200,190,0.9)'); r.addColorStop(1, 'rgba(255,40,20,0)'); g.fillStyle = r; g.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c); })();
    const glowMat = new THREE.PointsMaterial({ color: 0xff3020, map: glowTex, size: 16, sizeAttenuation: false, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false });
    // all four glows are one Points object on the jib (one draw call); the trolley's point follows the trolley
    const glowPos = new THREE.Float32BufferAttribute([cabLamp, backLamp, trolleyLamp, tip].flatMap((l) => [l.position.x, l.position.y, l.position.z]), 3);
    const glowPts = new THREE.Points(new THREE.BufferGeometry().setAttribute('position', glowPos), glowMat); glowPts.visible = false; glowPts.frustumCulled = false; jib.add(glowPts);
    const glows = [glowPts];
    group.add(jib);
    anim.push({ t: 'crane', jib, cable, load, tip, h: mastH, lampMat, trolleyLamp, glows, glowMat, glowPos });
    label('Tower under construction', cx, G0 + floors * fh + 30, cz, 'construction');
    curList = solid;
    footprints.push([cx, cz, 14, 14]);
  }
  function mosque(cx, cz) {
    box(18, 8, 16, cx, G0, cz, 0xf0ece2);
    const g = new THREE.SphereGeometry(6, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2); g.scale(1, 1.25, 1); g.translate(cx, G0 + 8, cz); solid.push(colored(g, C(0xf7f5ef)));
    for (const dx of [-10, 10]) { cyl(0.9, 1.1, 24, cx + dx, G0, cz - 7, 0xefe9dc, 10); const c = new THREE.ConeGeometry(1.1, 3, 10); c.translate(cx + dx, G0 + 25.5, cz - 7); solid.push(colored(c, C(0x2c7a4b))); }
    const gl = new THREE.TorusGeometry(6.2, 0.12, 4, 32); gl.rotateX(Math.PI / 2); gl.translate(cx, G0 + 8.2, cz); glow.push(colored(gl, C(0x7dffb0)));
    label('Mosque', cx, G0 + 28, cz, 'landmark');
    footprints.push([cx, cz, 10, 9]);
  }
  function port(i, j) {
    const cx = bx(i), cz = bz(j);
    // concrete quay built out into the sea, then the container yard on top
    box(CITY.cell + 6, G0 + 8, CITY.cell + 10, cx, -8, cz + 4, 0x8d8a84);
    for (let k = 0; k < 9; k++) box(0.5, 0.5, 0.5, cx - 18 + k * 4.5, G0, cz + 24, 0x222222); // bollards
    const contC = [0xc0392b, 0x2471a3, 0x1e8449, 0xd68910, 0x7d3c98, 0xa04000, 0x5d6d7e, 0xf4f6f7];
    curList = bldgSolid; // simple boxes until the Blender containers and shed load
    for (let a = 0; a < 6; a++) for (let b = 0; b < 3; b++) {
      const stack = 1 + Math.floor(r() * 4);
      for (let s = 0; s < stack; s++) { const col = contC[Math.floor(r() * contC.length)]; box(2.4, 2.6, 6.1, cx - 12 + a * 3, G0 + s * 2.6, cz - 8 + b * 6.6, col); containers.push({ x: cx - 12 + a * 3, y: G0 + s * 2.6, z: cz - 8 + b * 6.6, tint: col }); }
    }
    box(18, 9, 12, cx + 2, G0, cz - 30, 0x8c99a6); sheds.push([cx + 2, cz - 30]); // warehouse
    curList = solid;
    label('Port', cx, G0 + 22, cz, 'transport');
    return { cx, cz };
  }

  // ---- lay out the blocks ----
  const plan = {
    '0,0': 'apartment', '1,0': 'house', '2,0': 'house', '3,0': 'apartment', '4,0': 'house',
    '0,1': 'house', '1,1': 'apartment', '2,1': 'mosque', '3,1': 'house', '4,1': 'apartment',
    '0,2': 'fire', '1,2': 'school', '2,2': 'university', '3,2': 'apartment', '4,2': 'police',
    '0,3': 'gas', '1,3': 'office', '2,3': 'construction', '3,3': 'office', '4,3': 'office',
    '0,4': 'park', '1,4': 'office', '2,4': 'market', '3,4': 'food', '4,4': 'apartment',
    '0,5': 'taxi', '1,5': 'apartment', '2,5': 'office', '3,5': 'park', '4,5': 'office',
  };
  const places = { markets: [], taxi: [], port: null, residential: [], offices: [], schools: [], carts: [] };
  let parkN = 0;
  // with a real map, these blocks stay as they are; the rest of the inner city comes from the map
  const KEEP = new Set(['fire', 'police', 'gas', 'school', 'university', 'construction', 'taxi']), keep = [];
  for (let j = 0; j < CITY.nz; j++) for (let i = 0; i < CITY.nx; i++) {
    const cx = bx(i), cz = bz(j);
    const landHere = W.land(cx, cz);
    let kind = plan[i + ',' + j] || (j >= 6 ? 'port' : 'apartment');
    if (j >= 6) kind = 'port';
    if (kind !== 'port' && landHere < 18) kind = 'port';
    if (osm && j < 6) { if (!KEEP.has(kind)) continue; keep.push([cx, cz, CITY.cell / 2 - CITY.road / 2]); }
    curList = solid;
    switch (kind) {
      case 'fire': fireStation(cx, cz); break;
      case 'police': policeStation(cx, cz); break;
      case 'gas': gasStation(cx, cz); break;
      case 'school': school(cx, cz); places.schools.push([cx, cz]); break;
      case 'university': university(cx, cz); places.schools.push([cx, cz]); break;
      case 'construction': construction(cx, cz); places.construction = [cx, cz]; break;
      case 'mosque': mosque(cx, cz); break;
      case 'market': places.markets.push(market(cx, cz, false)); label('Bazaar', cx, G0 + 10, cz, 'market'); break;
      case 'food': places.markets.push(market(cx, cz, true)); label('Food stalls', cx, G0 + 10, cz, 'market'); break;
      case 'taxi': places.taxi.push(taxiStand(cx - 6, cz - 8)); market(cx + 2, cz + 6, true); break;
      case 'park': parks.push([cx, cz]); if (parkN < 6) parkUniform.value[parkN++].set(i, j); break;
      case 'port': if (!places.port && landHere > -20) places.port = port(i, j); break;
      default: fillBlock(i, j, kind); if (kind === 'office') places.offices.push([cx, cz]); else places.residential.push([cx, cz]);
    }
  }
  curList = solid;
  if (!osm) { label('Offices', bx(3), G0 + 120, bz(3), 'district'); label('Residential area', bx(1), G0 + 40, bz(0), 'district'); }
  // ---- real streets and buildings from OpenStreetMap ----
  let osmCity = null, underground = null;
  if (osm) {
    const R = { x0: CITY.x0 + CITY.road / 2, x1: CITY.x0 + CITY.cell * CITY.nx - CITY.road / 2, z0: CITY.z0 + CITY.road / 2, z1: CITY.z0 + CITY.cell * 6 - CITY.road / 2 };
    noGridUniform.value.set(R.x0, R.x1, R.z0, R.z1);
    const kitStyle = (x, z, big) => big ? (r() < 0.4 ? 'office' : 'apartment') : (r() < 0.55 ? 'house' : 'apartment');
    osmCity = buildOSMCity(osm, { G0, R, keep, r, facadeMats, kitStyle });
    group.add(osmCity.group);
    for (const f of osmCity.fill) addBuilding(f.style, f.x, f.z, f.w, f.d, f.h, f.ry);
    // basement car parks: ramps off the wider streets down to lit decks under the blocks
    if (osmCity.parking?.length) { underground = buildUnderground(osmCity.parking, G0, { r }); group.add(underground.group); }
    footprints.push(...osmCity.footprints); labels.push(...osmCity.labels);
    places.markets.push(...osmCity.places.markets); places.residential.push(...osmCity.places.residential);
    places.offices.push(...osmCity.places.offices); places.schools.push(...osmCity.places.schools);
  }
  // bazaar stalls along the real streets round each mapped marketplace and shop, never on a building
  if (osmCity && !osmCity.places.markets.length && osmCity.drive.length) {
    // no marketplace mapped in this patch: the bazaar sets up along the widest street, as Peshawar's bazaars do
    const main = [...osmCity.drive].sort((a, b) => b.w - a.w || b.pts.length - a.pts.length)[0];
    for (const f of [0.3, 0.7]) { const p = main.pts[Math.floor(main.pts.length * f)]; osmCity.places.markets.push({ x: p[0], z: p[2] }); }
    places.markets.push(...osmCity.places.markets);
  }
  if (osmCity) {
    const cloth = [0xc0392b, 0xe67e22, 0xf1c40f, 0x16a085, 0x8e44ad, 0x2980b9, 0xd35400, 0x27ae60];
    const hits = (x, z, rad) => footprints.some((f) => Math.abs(x - f[0]) < f[2] + rad && Math.abs(z - f[1]) < f[3] + rad);
    const placed = [];
    // stalls stand on the pavement beside a street, clear of every lane: the stall's corner (2.1 m
    // from its centre) keeps 0.3 m from the kerb of any street, so the painted lanes stay open
    const dsegs = []; for (const d of osmCity.drive) for (let i = 1; i < d.pts.length; i++) dsegs.push([d.pts[i - 1][0], d.pts[i - 1][2], d.pts[i][0], d.pts[i][2], d.w / 2]);
    const onStreet = (x, z) => dsegs.some((q) => { const dx = q[2] - q[0], dz = q[3] - q[1], L = dx * dx + dz * dz || 1, t = Math.max(0, Math.min(1, ((x - q[0]) * dx + (z - q[1]) * dz) / L)); return Math.hypot(q[0] + dx * t - x, q[1] + dz * t - z) < q[4] + 2.4; });
    const side = []; for (const d of osmCity.drive) for (let i = 1; i < d.pts.length; i++) { const a = d.pts[i - 1], b = d.pts[i], dx = b[0] - a[0], dz = b[2] - a[2], L = Math.hypot(dx, dz) || 1, off = d.w / 2 + 2.5; side.push([b[0] + dz / L * off, b[2] - dx / L * off], [b[0] - dz / L * off, b[2] + dx / L * off]); }
    for (const m of osmCity.places.markets.slice(0, 6)) {
      const near = side.filter((p) => Math.hypot(p[0] - m.x, p[1] - m.z) < 35 && !onStreet(p[0], p[1]) && p[0] < SEAFRONT.walk - 12.5).sort((a, b) => Math.hypot(a[0] - m.x, a[1] - m.z) - Math.hypot(b[0] - m.x, b[1] - m.z));
      let n = 0;
      for (const [x, z] of near) {
        if (n >= 8) break;
        if (hits(x, z, 2.2) || placed.some((p) => Math.hypot(p[0] - x, p[1] - z) < 4.6)) continue;
        const food = n % 3 === 2; placed.push([x, z]); n++;
        stalls.push({ x, z, food, tint: cloth[Math.floor(r() * cloth.length)] });
        curList = bldgSolid; box(3.6, 1.0, 2.0, x, G0, z, 0x6b4a2b); curList = solid;
        footprints.push([x, z, 2.0, 1.2]);
      }
    }
    // food carts on street corners (Imaad's food cart model, drawn by foodcarts.js): at a crossing of three or
    // more streets, in the angle between two of them, clear of both kerbs, of buildings and of the stalls;
    // the counter faces the crossing, the seller stands behind it. Corners at least 70 m apart.
    {
      const deg = new Map(), key = (p) => Math.round(p[0]) + ',' + Math.round(p[2]);
      for (const d of osmCity.drive) d.pts.forEach((p, i) => { const k = key(p); const e = deg.get(k) || { x: p[0], z: p[2], n: 0, dirs: [], w: 0 }; e.n += (i === 0 || i === d.pts.length - 1) ? 1 : 2; e.w = Math.max(e.w, d.w);
        for (const j of [i - 1, i + 1]) if (d.pts[j]) { const dx = d.pts[j][0] - p[0], dz = d.pts[j][2] - p[2], L = Math.hypot(dx, dz) || 1; e.dirs.push(Math.atan2(dx / L, dz / L)); } deg.set(k, e); });
      const kerb = (x, z, m) => dsegs.every((q) => { const dx = q[2] - q[0], dz = q[3] - q[1], L = dx * dx + dz * dz || 1, t = Math.max(0, Math.min(1, ((x - q[0]) * dx + (z - q[1]) * dz) / L)); return Math.hypot(q[0] + dx * t - x, q[1] + dz * t - z) > q[4] + m; });
      const nodes = [...deg.values()].filter((e) => e.n >= 3 && e.x < SEAFRONT.walk - 14).sort((a, b) => (Math.sin(a.x * 12.9898 + a.z * 78.233) * 43758.5) % 1 - (Math.sin(b.x * 12.9898 + b.z * 78.233) * 43758.5) % 1);
      for (const e of nodes) {
        if (places.carts.length >= 6) break;
        if (places.carts.some((c) => Math.hypot(c.x - e.x, c.z - e.z) < 70)) continue;
        const A = [...e.dirs].sort((a, b) => a - b); let got = null;
        for (let i = 0; i < A.length && !got; i++) {
          let gap = (A[(i + 1) % A.length] - A[i] + Math.PI * 2) % (Math.PI * 2); if (A.length === 1) gap = Math.PI * 2; if (gap < 0.9) continue;
          const mid = A[i] + gap / 2;
          for (const R of [e.w / 2 + 2.6, e.w / 2 + 3.6, e.w / 2 + 4.8]) { const x = e.x + Math.sin(mid) * R, z = e.z + Math.cos(mid) * R;
            if (W.h(x, z) > 0.3 && kerb(x, z, 1.3) && kerb(x - Math.sin(mid) * 1.45, z - Math.cos(mid) * 1.45, 0.6) && !hits(x, z, 1.6) && !placed.some((p) => Math.hypot(p[0] - x, p[1] - z) < 6)) { got = [x, z, mid + Math.PI]; break; } }
        }
        if (!got) continue;
        const [x, z, ry] = got, fx = Math.sin(ry), fz = Math.cos(ry);
        places.carts.push({ x, z, ry, stand: [x - fx * 1.45, z - fz * 1.45], buy: [x + fx * 1.7, z + fz * 1.7] });
        footprints.push([x, z, 0.8, 0.8, -1]); placed.push([x, z]); // -1: kept clear of other things; physics.js adds the cart as a turned box
      }
    }
  }
  // the waterfront row follows Gwadar Port: its mapped sheds, yards and port roads
  if (osm && opt.gwadar) {
    const P0 = places.port, R = { x0: CITY.x0 + CITY.cell + CITY.road / 2, x1: CITY.x0 + CITY.cell * CITY.nx - CITY.road / 2, z0: CITY.z0 + CITY.cell * 6 + CITY.road / 2, z1: CITY.z0 + CITY.cell * 7 + 30 };
    const gw = buildOSMCity(opt.gwadar, { G0, R, keep: P0 ? [[P0.cx, P0.cz, 22]] : [], r, facadeMats, kitStyle: () => 'office', fill: false, scale: 0.35, onLand: (x, z) => W.land(x, z) > 4, label: 'Port' });
    group.add(gw.group);
    footprints.push(...gw.footprints); labels.push(...gw.labels);
    if (osmCity) { osmCity.polys.push(...gw.polys); osmCity.drive.push(...gw.drive); osmCity.walk.push(...gw.walk); osmCity.gwadar = gw.mapped; osmCity.facilities.push(...gw.facilities.map((f) => ({ ...f, s: (f.s || 1) * 0.6 }))); }
  }

  // ---- the university area north of Imaad's UET: the real campus from OpenStreetMap at a quarter of its
  // size (its roads, lawns, pitches and buildings on their mapped outlines; world.js raises its ground).
  // His UET model and the new land stay as they are. Map data (c) OpenStreetMap contributors, ODbL.
  const campusMeshes = []; let campusShadow = false;
  if (opt.edu) {
    const s = EDU.scale, win = { ox: -960, oz: -1520 };
    const R = { x0: EDU.anchor[0] + (win.ox - EDU.uet[0]) * s, z0: EDU.anchor[1] + (win.oz - EDU.uet[1]) * s }; R.x1 = R.x0 + 1800 * s; R.z1 = R.z0 + 2950 * s;
    const uetKeep = [EDU.anchor[0], EDU.anchor[1], 64];
    const onLand = (x, z) => W.inEdu(x, z) && W.masks(x, z).edu > 0.95 && Math.abs(W.h(x, z) - EDU.G) < 0.35;
    const landCol = { grass: 0x6f8f4a, park: 0x5f8a45, garden: 0x6a9450, pitch: 0x4f8f3e, wood: 0x3f6334 };
    const ed = buildOSMCity(opt.edu, { G0: EDU.G, R, keep: [uetKeep], r: mulberry32(seed * 31 + 9), facadeMats, // its own random numbers, so the rest of the world is laid out as before
      kitStyle: () => 'office', fill: false, scale: s, win, coast: Infinity, ring: false, parking: false, roadScale: 0.45, heightScale: 0.8, minArea: 3, models: false, landCol, onLand, label: 'University' });
    ed.group.name = 'universityArea'; group.add(ed.group);
    ed.group.traverse((o) => { if (o.isMesh) { campusMeshes.push(o); o.castShadow = false; } });
    footprints.push(...ed.footprints); labels.push(ed.labels[ed.labels.length - 1]); // its name board only, under a general name
    // its buildings stand on their own outlines (no shared models, which are drawn wherever they are), and keep their
    // outlines apart from the city's, so the city's rooftop tanks stay on city roofs (physics.js adds them for walkers)
    places.campus = { walk: ed.walk, buildings: ed.mapped, offices: ed.places.offices.concat(ed.places.schools), polys: ed.polys };
  }

  // ---- street lamps at every crossing, street trees along sidewalks ----
  const lampPole = [], lampHead = [];
  for (let i = 0; i <= CITY.nx; i++) for (let j = 0; j <= CITY.nz; j++) {
    const x = CITY.x0 + i * CITY.cell, z = CITY.z0 + j * CITY.cell;
    if (W.land(x, z) < 6) continue;
    if (osm && i > 0 && i < CITY.nx && j > 0 && j < 6) continue;
    const ox = x + CITY.road / 2 + 1.2, oz = z + CITY.road / 2 + 1.2;
    lampPole.push([ox, oz]); if ((i + j) % 2 === 0) lamps.push([ox, oz, 7]);
    if (r() < 0.6 && x + CITY.cell / 2 < 306) streetTrees.push([x + CITY.cell / 2, z + CITY.road / 2 + 1.5]);
  }
  for (const [x, z] of lampPole) { cyl(0.1, 0.14, 7, x, G0, z, 0x3a3a3a, 5); const h = new THREE.SphereGeometry(0.35, 8, 6); h.translate(x, G0 + 7, z); glow.push(colored(h, C(0xffc27a))); }

  // ---- flyover with ramps along road z = 110; the road below runs through an underpass ----
  const fz = CITY.z0 + CITY.cell * 4, fx0 = CITY.x0 + 10, fx1 = CITY.x0 + CITY.cell * 5 - 10, deckY = 10;
  const flyover = { z: fz, x0: fx0, x1: fx1, y: (x) => G0 + Math.min(deckY, Math.max(0, Math.min(x - fx0, fx1 - x)) / 3.2) };
  if (!osm) for (let x = fx0; x < fx1; x += 4) {
    const y0 = flyover.y(x), y1 = flyover.y(x + 4);
    const g = new THREE.BoxGeometry(4.1, 0.8, 10); g.rotateZ(Math.atan2(y1 - y0, 4)); g.translate(x + 2, (y0 + y1) / 2 + 0.6, fz); solid.push(colored(g, C(0x8f8b85)));
    box(4.1, 1.0, 0.3, x + 2, (y0 + y1) / 2 + 1.0, fz - 5, 0xb5b0a8); box(4.1, 1.0, 0.3, x + 2, (y0 + y1) / 2 + 1.0, fz + 5, 0xb5b0a8);
    if ((x - fx0) % 16 === 0 && y0 > G0 + 4) box(1.4, y0 - G0 + 0.4, 6, x + 2, G0, fz, 0x9b968e);
  }
  if (!osm) label('Flyover and underpass', (fx0 + fx1) / 2, G0 + 20, fz, 'transport');
  app.flyover = osm ? null : flyover;

  // ---- roads from the city west to the village, crossing the river on two bridges ----
  const roads = [], roadMeshes = [];
  const roadMat = asphaltMaterial();
  function road(z, x0, x1, name) {
    const pts = [];
    for (let x = x1; x >= x0; x -= 3) {
      const ri = W.riverInfo(x, z);
      const g = W.h(x, z);
      const overRiver = ri.d < ri.width * 0.5 + 14;
      const deck = ri.level + 6;
      const y = overRiver ? Math.max(g + 0.25, deck - Math.max(0, ri.d - ri.width * 0.5 - 2) * 0.35) : g + 0.25;
      pts.push([x, y, z, overRiver]);
    }
    const pos = [], idx = [];
    const { along, mark } = roadAlong(pts.map((p) => [p[0], p[2]]), 8); const ar = [];
    pts.forEach((p, k) => { if (Math.hypot(p[0] - VILLAGE.x, p[2] - VILLAGE.z) < VILLAGE.r - 8) mark[k] = -1; }); // the village stretch: old dusty asphalt, no lines
    pts.forEach((p, k) => { pos.push(p[0], p[1], p[2] - 4, p[0], p[1], p[2] + 4); ar.push(-4, along[k], 4, mark[k], 4, along[k], 4, mark[k]); if (k) { const a = (k - 1) * 2; idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); } }); // wound to face up (it faced down, so the road was invisible from above)
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aRoad', new THREE.Float32BufferAttribute(ar, 4)); g.setIndex(idx); g.computeVertexNormals();
    const m = new THREE.Mesh(g, roadMat); m.receiveShadow = true; group.add(m); roadMeshes.push(m);
    // bridge: deck sides, railings, piers and arches
    const over = pts.filter((p) => p[3]);
    if (over.length) {
      const bxs = over.map((p) => p[0]), xa = Math.min(...bxs), xb = Math.max(...bxs);
      for (const p of over) { box(3.1, 0.7, 0.3, p[0], p[1] - 0.2, z - 4.2, 0xb9b2a5); box(3.1, 0.7, 0.3, p[0], p[1] - 0.2, z + 4.2, 0xb9b2a5); box(3.1, 1.2, 8.6, p[0], p[1] - 1.4, z, 0x8e877b); }
      for (let x = xa + 6; x < xb - 3; x += 12) { const yb = W.h(x, z); const top = pts.find((p) => Math.abs(p[0] - x) < 2)?.[1] ?? yb; if (top - yb > 1.5) box(2, top - yb - 1.2, 8, x, yb - 1, z, 0x7d766a); }
      const arch = new THREE.TorusGeometry(6, 0.5, 6, 16, Math.PI); arch.translate((xa + xb) / 2, (over[0][1] + over[over.length - 1][1]) / 2 - 7, z - 4.2); solid.push(colored(arch, C(0x9b927f)));
      label(name, (xa + xb) / 2, over[0][1] + 8, z, 'bridge');
    }
    roads.push(pts.map((p) => [p[0], p[1], p[2]]));
  }
  // the two roads from the city end at the village's edge and run on as its mapped lanes (as on the
  // real map, no city road crosses the village)
  const edgeX = (z) => VILLAGE.x + Math.sqrt(Math.max(0, VILLAGE.r * VILLAGE.r - (z - VILLAGE.z) ** 2)) + 3;
  road(CITY.z0 + CITY.cell * 2, edgeX(CITY.z0 + CITY.cell * 2), CITY.x0, 'Old bridge');
  road(CITY.z0 + CITY.cell * 5, edgeX(CITY.z0 + CITY.cell * 5), CITY.x0, 'New bridge');
  app.outerRoads = roads; app.outerRoadMeshes = roadMeshes;

  // ---- city wall: the boundary between the countryside and the city, with gates where the roads leave ----
  // (Peshawar's old walled city had gates on its roads; this wall is an original take on that idea)
  const wallX = CITY.x0 - 7, wallZ = CITY.z0 - 7, gates = [CITY.z0 + CITY.cell * 2, CITY.z0 + CITY.cell * 5];
  const brick = 0xa8603e, brickDark = 0x8e4f32;
  const wallSeg = (x, z, along) => { // one 3 m piece of wall with battlements
    const y = Math.min(W.h(x - 1.5, z - 1.5), W.h(x + 1.5, z + 1.5), W.h(x, z)) - 0.5;
    const w = along === 'z' ? 1.4 : 3.05, d = along === 'z' ? 3.05 : 1.4;
    box(w, 6.0, d, x, y, z, brick);
    box(along === 'z' ? 1.5 : 1.2, 0.9, along === 'z' ? 1.2 : 1.5, x, y + 6.0, z, brickDark);
    footprints.push([x, z, w / 2 + 1, d / 2 + 1]);
  };
  const tower = (x, z, rad = 2.4, h = 9.5) => {
    const y = W.h(x, z) - 0.5;
    cyl(rad, rad * 1.1, h, x, y, z, brickDark, 12);
    for (let k = 0; k < 8; k++) { const a = k / 8 * Math.PI * 2; box(0.8, 0.9, 0.8, x + Math.cos(a) * rad * 0.9, y + h, z + Math.sin(a) * rad * 0.9, brick); }
    footprints.push([x, z, rad + 1, rad + 1]);
  };
  // west wall, from the north corner down to the beach, with gates on the two roads
  let zEnd = wallZ; while (zEnd < 400 && W.land(wallX, zEnd) > 10) zEnd += 3;
  for (let z = wallZ; z < zEnd; z += 3) {
    if (gates.some((g) => Math.abs(z - g) < 8)) continue;
    wallSeg(wallX, z, 'z');
    if (Math.round(z - wallZ) % 36 === 0) tower(wallX, z);
  }
  tower(wallX, zEnd, 3, 11);
  // north wall, from the corner east to the coast
  let xEnd = wallX; while (xEnd < 400 && W.land(xEnd, wallZ) > 6) xEnd += 3;
  const northGate = 310; // the road out to the new land, the school campus and the industrial area
  for (let x = wallX + 3; x < xEnd; x += 3) { if (Math.abs(x - northGate) < 8) continue; wallSeg(x, wallZ, 'x'); if (Math.round(x - wallX) % 36 === 0) tower(x, wallZ); }
  { const y = W.h(northGate, wallZ) + 0.2;
    tower(northGate - 7, wallZ, 2.8, 11); tower(northGate + 7, wallZ, 2.8, 11);
    box(11.5, 3.2, 2.2, northGate, y + 7, wallZ, brick);
    const arch = new THREE.TorusGeometry(4.6, 0.7, 6, 18, Math.PI); arch.translate(northGate, y + 2.6, wallZ); solid.push(colored(arch, C(brickDark)));
    const lg = new THREE.SphereGeometry(0.35, 8, 6); lg.translate(northGate, y + 6.2, wallZ + 1.3); glow.push(colored(lg, C(0xffb060)));
    lamps.push([northGate, wallZ + 3, 6]);
    label('City gate (north-east road)', northGate, y + 16, wallZ, 'landmark'); }
  tower(wallX, wallZ, 3.2, 12); tower(xEnd, wallZ, 3, 11);
  // gates: two towers and an arch over the road
  for (const gz of gates) {
    const y = W.h(wallX, gz) + 0.2;
    tower(wallX, gz - 7, 2.8, 11); tower(wallX, gz + 7, 2.8, 11);
    box(2.2, 3.2, 11.5, wallX, y + 7, gz, brick);
    const arch = new THREE.TorusGeometry(4.6, 0.7, 6, 18, Math.PI); arch.rotateY(Math.PI / 2); arch.translate(wallX, y + 2.6, gz); solid.push(colored(arch, C(brickDark)));
    const lg = new THREE.SphereGeometry(0.35, 8, 6); lg.translate(wallX + 1.3, y + 6.2, gz); glow.push(colored(lg, C(0xffb060)));
    lamps.push([wallX + 3, gz, 6]);
    label(gz < 100 ? 'City gate (north road)' : 'City gate (south road)', wallX, y + 16, gz, 'landmark');
  }
  label('City wall', wallX, 14, (wallZ + zEnd) / 2 - 20, 'landmark');

  // ---- ships, boats, ferry, lighthouse ----
  const sea = new THREE.Group(); group.add(sea); const oldShips = []; // stand-ins until the OpenSCAD ships load
  const hullMat = patchStandard(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6 }), {});
  function ship(x, z, len, color, deckCont) {
    const parts = [];
    const h = new THREE.BoxGeometry(len * 0.18, 3, len); h.translate(0, 0.5, 0); parts.push(colored(h, C(color)));
    const bow = new THREE.ConeGeometry(len * 0.09, len * 0.14, 4); bow.rotateX(Math.PI / 2); bow.rotateZ(Math.PI / 4); bow.scale(1, 0.45, 1); bow.translate(0, 0.9, len * 0.57); parts.push(colored(bow, C(color)));
    const br = new THREE.BoxGeometry(len * 0.16, 5, len * 0.08); br.translate(0, 4.5, -len * 0.38); parts.push(colored(br, C(0xf2f2f2)));
    if (deckCont) for (let k = 0; k < 6; k++) { const c = new THREE.BoxGeometry(len * 0.15, 2.6 * (1 + (k % 3)), len * 0.09); c.translate(0, 2 + 1.3 * (k % 3), -len * 0.22 + k * len * 0.1); parts.push(colored(c, C([0xc0392b, 0x2471a3, 0x1e8449, 0xd68910][k % 4]))); }
    const m = new THREE.Mesh(mergeGeometries(parts), hullMat); m.position.set(x, 0, z); m.castShadow = true; sea.add(m); oldShips.push(m);
    return m;
  }
  const P = places.port;
  if (P) {
    const s1 = ship(P.cx + 8, P.cz + 34, 70, 0x2b3a4a, true); s1.rotation.y = Math.PI / 2; anim.push({ t: 'bob', m: s1, amp: 0.15, ph: 0 });
    // ship-to-shore gantry cranes with moving trolleys
    for (let k = 0; k < 2; k++) {
      const gx = P.cx - 10 + k * 22, gz = P.cz + 22;
      for (const dx of [-4, 4]) for (const dz of [-3, 3]) box(0.8, 26, 0.8, gx + dx, G0, gz + dz, 0x2a6ab0);
      box(10, 1.6, 30, gx, G0 + 26, gz + 8, 0x2a6ab0);
      const tr = new THREE.Mesh(new THREE.BoxGeometry(3, 2, 3), new THREE.MeshStandardMaterial({ color: 0xf2b705 })); tr.position.set(gx, G0 + 24.5, gz); group.add(tr);
      anim.push({ t: 'trolley', m: tr, z0: gz - 4, z1: gz + 20, ph: k * 2.1, gx, gz, y: G0 + 24.5 }); // js/fleet.js drives it while the cargo ship is being worked (hold)
    }
    lamps.push([P.cx, P.cz + 10, 12]);
  }
  for (let k = 0; k < 7; k++) { // small fishing boats bobbing
    const x = 120 + r() * 220, z = 270 + r() * 120;
    const b = ship(x, z, 10 + r() * 6, [0xe74c3c, 0x2e86c1, 0xf1c40f, 0x27ae60][k % 4], false); b.rotation.y = r() * 6.3;
    anim.push({ t: 'bob', m: b, amp: 0.3, ph: r() * 6 });
  }
  const ferry = ship(0, 0, 32, 0xf4f4f4, false); anim.push({ t: 'ferry', m: ferry, r: 150, cx: 220, cz: 360 });
  app.ferry = ferry;
  // lighthouse on the breakwater
  const lhx = 345, lhz = 255;
  { // rubble-mound breakwater: sloping rock sides, a concrete crown and a low wave wall, not a flat slab
    const bw = new THREE.BoxGeometry(15, 5.5, 72); { const pa = bw.attributes.position; for (let i = 0; i < pa.count; i++) if (pa.getY(i) > 0) pa.setX(i, pa.getX(i) * 0.32); } bw.computeVertexNormals(); bw.translate(lhx - 5, -2.2, lhz - 20); solid.push(colored(bw, C(0x6f6a62)));
    box(4.2, 0.6, 70, lhx - 5, 0.5, lhz - 20, 0xa49e92);
    box(0.9, 1.3, 70, lhx - 6.8, 1.1, lhz - 20, 0x8f897d);
  }
  for (let k = 0; k < 6; k++) cyl(1.6 - k * 0.12, 1.7 - k * 0.12, 3.2, lhx, k * 3.2, lhz + 14, k % 2 ? 0xc0392b : 0xf4f4f4, 12);
  const lamp = new THREE.SphereGeometry(1.1, 10, 8); lamp.translate(lhx, 20.5, lhz + 14); glow.push(colored(lamp, C(0xfff2c0)));
  const beam = new THREE.Mesh(new THREE.ConeGeometry(6, 70, 16, 1, true), new THREE.MeshBasicMaterial({ color: 0xfff0c0, transparent: true, opacity: 0.0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
  beam.geometry.translate(0, -35, 0); beam.geometry.rotateZ(Math.PI / 2);
  fadeAlong(beam.geometry, 70); beam.material.vertexColors = true; // bright at the lamp, fading out to nothing at its end
  const beamPivot = new THREE.Group(); beamPivot.position.set(lhx, 20.5, lhz + 14); beamPivot.add(beam); group.add(beamPivot);
  anim.push({ t: 'beam', p: beamPivot, b: beam });
  label('Lighthouse', lhx, 30, lhz + 14, 'landmark');

  // ---- merge into a few draw calls ----
  for (const k in facadeGeos) if (facadeGeos[k].length) { const m = new THREE.Mesh(mergeGeometries(facadeGeos[k]), facadeMats[k]); m.castShadow = m.receiveShadow = true; group.add(m); }
  if (solid.length) { const m = new THREE.Mesh(mergeGeometries(solid), mat); m.castShadow = m.receiveShadow = true; group.add(m); }
  // simple buildings: shown until the Blender models load, and as the far-away level of detail after
  const simple = new THREE.Group(); simple.name = 'simpleBuildings'; group.add(simple);
  if (bldgSolid.length) { const m = new THREE.Mesh(mergeGeometries(bldgSolid), mat); m.castShadow = m.receiveShadow = true; simple.add(m); }
  for (const m of [...group.children]) if (m.isMesh && Object.values(facadeMats).includes(m.material)) simple.add(m);
  let detailed = null;
  // ---- Blender city kit: replace the simple buildings with modelled ones ----
  function useKit(kit) {
    const byCls = {};
    for (const [name, v] of Object.entries(kit.variants)) {
      if (!v.cls) continue; const key = (v.kind === 'shophouse' ? 'apartment' : v.kind) + '_' + v.cls;
      (byCls[key] = byCls[key] || []).push(name);
    }
    for (const k in byCls) byCls[k].sort(() => r() - 0.5);
    const used = {}, placements = [], m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), roofTanks = [];
    for (const L of lots) {
      const cls = L.w > 17 ? 'L' : L.w > 8.5 ? 'M' : 'S';
      const key = (L.style === 'house' ? 'house' : L.style) + '_' + (L.style === 'house' ? 'S' : cls);
      const list = byCls[key] || byCls[L.style + '_M']; if (!list) continue;
      used[key] = (used[key] || 0) + 1; const name = list[used[key] % list.length]; const v = kit.variants[name];
      const rot = L.ry != null ? L.ry : Math.floor(r() * 4) * Math.PI / 2, swap = L.ry == null && rot % Math.PI !== 0;
      const top = L.style === 'house' ? 1.8 : 1.5; // low houses may stretch further to fill their plot, so neighbours stand close
      const sx = THREE.MathUtils.clamp(L.w / (swap ? v.D : v.W), 0.85, top), sz = THREE.MathUtils.clamp(L.d / (swap ? v.W : v.D), 0.85, top);
      q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), rot);
      m4.compose(new THREE.Vector3(L.x, G0 - 0.15, L.z), q, new THREE.Vector3(swap ? sz : sx, 1, swap ? sx : sz));
      placements.push({ name, matrix: m4.clone(), tint: L.tint });
      // water tanks on the roof: one to three round plastic tanks on homes and shops (offices have none)
      if (L.style !== 'office' && v.H) { const k = 1 + Math.floor(r() * 3), c = Math.cos(L.ry ?? rot), sn = Math.sin(L.ry ?? rot);
        for (let i = 0; i < k; i++) { const a = (r() - 0.5) * Math.max(0.5, L.w - 2.4), b = (r() - 0.5) * Math.max(0.5, L.d - 2.4); roofTanks.push([L.x + a * c + b * sn, G0 - 0.15 + v.H, L.z - a * sn + b * c, r()]); } }
    }
    // and on the mapped buildings of the old city
    for (const b of osmCity?.polys || []) { if (b.h < 6 || r() < 0.25) continue; const P = b.p, cx = P.reduce((q, p) => q + p[0], 0) / P.length, cz = P.reduce((q, p) => q + p[1], 0) / P.length; roofTanks.push([cx + (r() - 0.5) * 2, G0 + b.h - 1 + 0.05, cz + (r() - 0.5) * 2, r()]); }
    if (roofTanks.length) {
      const body = new THREE.CylinderGeometry(0.62, 0.62, 1.15, 12); body.translate(0, 0.58, 0); const lid = new THREE.CylinderGeometry(0.2, 0.62, 0.22, 12); lid.translate(0, 1.26, 0);
      const tg = mergeGeometries([body, lid].map((q) => { q.deleteAttribute('uv'); return q; }));
      const tm = new THREE.InstancedMesh(tg, patchStandard(new THREE.MeshStandardMaterial({ roughness: 0.55 }), { wet: 1 }), roofTanks.length);
      const cols = [0x1d1d1d, 0x1d1d1d, 0x1d1d1d, 0x2b6cb0, 0xe6e4de].map((c2) => new THREE.Color(c2)), mm = new THREE.Matrix4();
      roofTanks.forEach(([x, y, z, q], i) => { tm.setMatrixAt(i, mm.makeTranslation(x, y, z)); tm.setColorAt(i, cols[Math.floor(q * cols.length)]); });
      tm.castShadow = false; tm.receiveShadow = true; tm.name = 'cityRoofTanks'; group.add(tm); app.cityRoofTanks = roofTanks.length; // (a roof tank's shadow falls on its own roof: not worth a shadow draw)
    }
    if (consSite && kit.variants.construction_tower) {
      placements.push({ name: 'construction_tower', matrix: new THREE.Matrix4().makeTranslation(consSite[0], G0, consSite[1]), tint: 0xffffff });
      if (kit.variants.crane_mast) placements.push({ name: 'crane_mast', matrix: new THREE.Matrix4().makeTranslation(consSite[0] + 16, G0, consSite[1] - 10), tint: 0xffffff });
    }
    const foods = Object.keys(kit.variants).filter((n) => n.startsWith('stall_food')), goods = Object.keys(kit.variants).filter((n) => n.startsWith('stall_goods'));
    if (foods.length && goods.length) stalls.forEach((st, k) => { const list = st.food ? foods : goods; placements.push({ name: list[k % list.length], matrix: new THREE.Matrix4().makeTranslation(st.x, G0, st.z), tint: st.tint }); });
    if (kit.variants.container_20ft) for (const c of containers) placements.push({ name: 'container_20ft', matrix: new THREE.Matrix4().makeTranslation(c.x, c.y, c.z), tint: c.tint });
    if (kit.variants.warehouse) for (const [x, z] of sheds) placements.push({ name: 'warehouse', matrix: new THREE.Matrix4().makeTranslation(x, G0, z), tint: 0x9aa6b2 });
    for (const c of civicSites) if (kit.variants[c.name]) placements.push({ name: c.name, matrix: new THREE.Matrix4().makeTranslation(c.cx, G0 - 0.05, c.cz), tint: 0xffffff });
    detailed = kit.bake(placements);
    group.add(detailed);
    simple.visible = false;
    // the crane jib turns, so it stays its own mesh
    const cr = anim.find((a) => a.t === 'crane');
    if (cr && kit.variants.crane_jib) {
      for (const c of [...cr.jib.children]) if (c !== cr.cable && c !== cr.load && c !== cr.tip && c.material !== cr.lampMat) c.visible = false;
      for (const part of kit.variants.crane_jib.parts) { const mesh = new THREE.Mesh(part.geo, kit.materials[part.mat]); mesh.castShadow = true; cr.jib.add(mesh); }
    }
    return detailed.userData.tris;
  }
  // far away, the simple buildings stand in for the modelled ones
  const cityCentre = new THREE.Vector3((CITY.x0 + CITY.x1) / 2, 30, (CITY.z0 + CITY.z1) / 2);
  function lod(camera) {
    // the university area casts shadows only while the camera is near it (from afar it would only fill the shadow map)
    if (campusMeshes.length) { const p = camera.position, near = Math.hypot(p.x - EDU.anchor[0], p.z - (EDU.anchor[1] - 240)) < 450; if (near !== campusShadow) { campusShadow = near; for (const m of campusMeshes) m.castShadow = near; } }
    if (!detailed) return; const far = camera.position.distanceTo(cityCentre) > 650; detailed.visible = !far; simple.visible = far;
  }
  const glowMesh = new THREE.Mesh(mergeGeometries(glow), glowMat); group.add(glowMesh);

  function setNight(n, hour) {
    // people switch lights on in the evening and off late at night
    const res = n * (hour > 22.5 || hour < 5 ? 0.35 : 1.0);
    const off = n * (hour > 21 || hour < 6 ? 0.25 : 1.0);
    facadeMats.apartment.emissiveIntensity = res * 1.9; facadeMats.house.emissiveIntensity = res * 1.9; facadeMats.office.emissiveIntensity = off * 1.5;
    glowMat.emissiveIntensity = 0.15 + n * 5.5;
    kitUniforms.uLit.value = n;
    // share of flats with a light on: most in the evening, fewer after eleven, a few all night, some at dawn
    const hh = ((hour % 24) + 24) % 24;
    kitUniforms.uLitFrac.value = hh >= 17 && hh < 22 ? 0.62 : hh >= 22 && hh < 23 ? 0.4 : hh >= 23 || hh < 1 ? 0.22 : hh < 5 ? 0.07 : hh < 6.5 ? 0.25 : 0.3;
    if (osmCity?.shopMat) { const hh2 = ((hour ?? 12) % 24 + 24) % 24; osmCity.shopMat.emissiveIntensity = hh2 >= 7 && hh2 < 23 ? 0.15 + n * 0.75 : 0; } // shops on the rows open 07-23
    app.cityLitFrac = kitUniforms.uLitFrac.value; // the share of flats with a light on, for the checks
  }
  function setMaps(fx) {
    for (const k in facadeMats) { const m = facadeMats[k]; m.normalMap = fx.normal ? sets[k].normalMap : null; m.roughnessMap = fx.rough ? sets[k].roughnessMap : null; m.roughness = fx.rough ? 1 : 0.6; m.needsUpdate = true; }
  }
  let polT = 0;
  function update(dt, app) {
    const t = app.G.uTime.value;
    for (const a of anim) {
      if (a.t === 'crane') craneWork(a, t, app.hour ?? 12, app.G.uNight.value, dt); // js/behaviours/crane.js
      else if (a.t === 'bob') { a.m.position.y = Math.sin(t * 0.9 + a.ph) * a.amp; a.m.rotation.z = Math.sin(t * 0.7 + a.ph) * 0.03; }
      else if (a.t === 'trolley') { // port gantry cranes: parked at the quay end from 20:00 to 06:00
        const target = craneResting(app.hour ?? 12) ? 1 : 0; if (a.rest == null) a.rest = target; a.rest += (target - a.rest) * Math.min(1, dt * 0.25);
        if (a.hold != null) a.m.position.z = a.hold; // over the ship or the quay, moving a container
        else a.m.position.z = (a.z0 + (a.z1 - a.z0) * (0.5 + 0.5 * Math.sin(t * 0.15 + a.ph))) * (1 - a.rest) + (a.z0 + 1) * a.rest;
      }
      else if (a.t === 'ferry') { const ang = t * 0.012; a.m.position.set(a.cx + Math.cos(ang) * a.r, Math.sin(t) * 0.15, a.cz + Math.sin(ang) * a.r * 0.5); a.m.rotation.y = -ang + Math.PI; }
      else if (a.t === 'beam') { a.p.rotation.y = t * 0.8; a.b.material.opacity = app.G.uNight.value * 0.12; }
      else if (a.t === 'flag') { const p = a.mesh.geometry.attributes.position, b = a.mesh.userData.base; for (let i = 0; i < p.count; i++) { const dx = b[i * 3] - a.x0; p.setZ(i, b[i * 3 + 2] + Math.sin(t * 4 + dx * 1.5) * 0.12 * dx * app.G.uWind.value.z); } p.needsUpdate = true; }
    }
    polT += dt;
  }
  places.civic = civicSites; // fire, police and fuel stations, schools: where their staff work
  return { group, footprints, parks, lamps, labels, streetTrees, places, setNight, setMaps, update, G0, flyover, roads, sets, useKit, lod, lots, osm: osmCity, oldShips, containers, underground, crane: anim.find((a) => a.t === 'crane'), trolleys: anim.filter((a) => a.t === 'trolley'), anims: anim };
}
