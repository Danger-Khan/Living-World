import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { patchStandard } from './globals.js';

// Place names on signboards standing in the world (instead of floating labels).
// All boards share one canvas atlas and one draw call; posts and frames share another.
const KIND_COL = { service: '#e2554a', education: '#e8b931', transport: '#3d8ee6', market: '#ef8a2a', nature: '#3fae5a', district: '#8a6ff0', construction: '#f2b705', landmark: '#d96b9c', bridge: '#3d8ee6' };
export function buildSigns(W, labels, footprints, camHint = [300, 420]) {
  const cols = 4, rows = 16, SW = 512, SH = 128;
  const cv = document.createElement('canvas'); cv.width = cols * SW; cv.height = rows * SH;
  const cx = cv.getContext('2d');
  const panels = [], posts = [], colliders = [];
  const blocked = (x, z, m) => footprints.some((f) => Math.abs(x - f[0]) < f[2] + m && Math.abs(z - f[1]) < f[3] + m);
  const findSpot = (x, z, m = 1.2) => { // m: the board's half width, so its ends stay clear of walls and the track
    for (let r = 0; r <= 48; r += 3) for (let a = 0; a < 16; a++) {
      const ang = a / 16 * Math.PI * 2 + Math.atan2(camHint[0] - x, camHint[1] - z); // try the side facing the viewer first
      const px = x + Math.sin(ang) * r, pz = z + Math.cos(ang) * r;
      const ri = W.riverInfo(px, pz);
      if (W.land(px, pz) > 3 && ri.d > ri.width * 0.5 + 2 && !blocked(px, pz, m) && W.h(px, pz) > 0.6) return [px, pz];
      if (r === 0) break;
    }
    return [x, z];
  };
  const colored = (g, c) => { const n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) { a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; } g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g; };
  labels.slice(0, cols * rows).forEach((L, i) => {
    // draw the board face into its slot of the atlas
    const sx = (i % cols) * SW, sy = Math.floor(i / cols) * SH, col = KIND_COL[L.kind] || '#5aa2ff';
    cx.fillStyle = '#0e1726'; cx.fillRect(sx, sy, SW, SH);
    cx.fillStyle = col; cx.fillRect(sx, sy, 22, SH); cx.fillRect(sx, sy + SH - 10, SW, 10);
    cx.strokeStyle = 'rgba(255,255,255,0.25)'; cx.lineWidth = 4; cx.strokeRect(sx + 3, sy + 3, SW - 6, SH - 6);
    cx.fillStyle = '#ffffff'; let fs = 58; cx.font = `700 ${fs}px system-ui, Segoe UI, sans-serif`;
    while (cx.measureText(L.name).width > SW - 70 && fs > 24) { fs -= 3; cx.font = `700 ${fs}px system-ui, Segoe UI, sans-serif`; }
    cx.textBaseline = 'middle'; cx.fillText(L.name, sx + 42, sy + SH / 2 - 4);
    // place the board on the ground next to the place, facing the default view
    const big = L.kind === 'district' || L.kind === 'nature';
    const bw0 = big ? 12 : 6.4;
    const [x, z] = L.fixed ? [L.x, L.z] : findSpot(L.x, L.z, bw0 / 2 + 0.8);
    const y = L.fixed && L.y ? L.y : W.h(x, z), bw = bw0, bh = bw / 4, lift = big ? 3.6 : 2.4;
    const yaw = L.yaw ?? Math.atan2(camHint[0] - x, camHint[1] - z); // a station sign faces its platform
    const u0 = sx / cv.width, u1 = (sx + SW) / cv.width, v0 = 1 - (sy + SH) / cv.height, v1 = 1 - sy / cv.height;
    for (const side of [1, -1]) { // two faces, back to back, both readable
      const g = new THREE.PlaneGeometry(bw, bh); const uv = g.attributes.uv;
      for (let k = 0; k < 4; k++) uv.setXY(k, uv.getX(k) ? u1 : u0, uv.getY(k) ? v1 : v0); // the back face is turned round, so it reads the right way too
      if (side < 0) g.rotateY(Math.PI);
      g.translate(0, lift + bh / 2, side * 0.09); g.rotateY(yaw); g.translate(x, y, z); panels.push(g);
    }
    const frame = new THREE.BoxGeometry(bw + 0.3, bh + 0.3, 0.16); frame.translate(0, lift + bh / 2, 0); frame.rotateY(yaw); frame.translate(x, y, z); posts.push(colored(frame, new THREE.Color(0x2b2f36)));
    for (const s of [-1, 1]) { const pw = 0.14, p = new THREE.BoxGeometry(pw, lift + bh * 0.5 + 0.5, pw); p.translate(s * bw * 0.36, (lift + bh * 0.5 + 0.5) / 2 - 0.5, 0); /* thin enough to stay inside the frame, never in front of the letters */ p.rotateY(yaw); p.translate(x, y, z); posts.push(colored(p, new THREE.Color(0x3a3f47))); }
    footprints.push([x, z, bw / 2, 0.6]);
    for (const s2 of [-1, 1]) colliders.push([x + Math.cos(yaw) * s2 * bw * 0.36, z - Math.sin(yaw) * s2 * bw * 0.36, 0.2, 0.2, lift + bh]);
  });
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
  const panelMat = new THREE.MeshStandardMaterial({ map: tex, emissiveMap: tex, emissive: 0xffffff, emissiveIntensity: 0.15, roughness: 0.5 });
  const postMat = patchStandard(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, metalness: 0.4 }), { wet: 1 });
  const group = new THREE.Group(); group.name = 'signs';
  const pm = new THREE.Mesh(mergeGeometries(panels), panelMat); pm.receiveShadow = true; group.add(pm);
  const ps = new THREE.Mesh(mergeGeometries(posts), postMat); ps.castShadow = true; group.add(ps);
  // boards are lit from inside at night, like real backlit signs
  return { group, colliders, setNight: (n) => { panelMat.emissiveIntensity = 0.15 + n * 0.9; } };
}
