// The country's roads (country layout, js/worldmap.js): a two-lane road beside the railway right round
// the loop, so every province is joined by road as well as rail. It stops at each group of places' edge,
// where their own roads take over, and keeps off the rail bed (28 m to the side).
import * as THREE from 'three';
import { smoothstep } from './noise.js';

export function buildHighways(WW, rail) {
  const group = new THREE.Group(); group.name = 'highways';
  const mat = new THREE.MeshStandardMaterial({ color: 0x4a4946, roughness: 0.92 }), line = new THREE.MeshStandardMaterial({ color: 0xe6e0c8, roughness: 0.8 });
  const { pts, n } = rail, OFF = 28, HW = 3.6, STEP = 6, chunks = [];
  let P = [], Lp = [], I = [], LI = [], len = 0;
  const flush = () => { if (I.length) { for (const [arr, idx, m, nm] of [[P, I, mat, 'highway'], [Lp, LI, line, 'highway-line']]) { if (!idx.length) continue; const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(arr, 3)); g.setIndex(idx); g.computeVertexNormals(); g.computeBoundingSphere(); const me = new THREE.Mesh(g, m); me.receiveShadow = true; me.name = nm; group.add(me); chunks.push(me); } }
    P = []; Lp = []; I = []; LI = []; len = 0; };
  let prev = null, dash = 0;
  for (let i = 0; i < n; i += STEP) {
    const a = pts[(i - 2 + n) % n], b = pts[(i + 2) % n], p = pts[i], dx = b.x - a.x, dz = b.z - a.z, l = Math.hypot(dx, dz) || 1, nx = dz / l, nz = -dx / l;
    const x = p.x + nx * OFF, z = p.z + nz * OFF, R = WW.riverD(x, z), wet = R.d < R.w + 26 && WW.coastSD(x, z) > 30, inside = WW.designAt(x, z) || (WW.h(x, z) < 0.3 && !wet); // (over a river the road goes on, on a bridge)
    if (inside) { prev = null; continue; }
    let y = -1e9; for (const o of [-HW - 1, -HW / 2, 0, HW / 2, HW + 1]) for (const a of [-STEP / 2, 0, STEP / 2]) y = Math.max(y, WW.h(x + nx * o - nz * a, z + nz * o + nx * a)); y += 0.35; // above the ground across its width and between samples
    if (R.d < R.w + 60 && WW.coastSD(x, z) > 30) y = Math.max(y, 1.2 + 2.6 * smoothstep(R.w + 60, R.w + 18, R.d)); // the bridge deck, 3.8 m over the water, with ramps up to it
    const cur = { l: [x - nx * HW, y, z - nz * HW], r: [x + nx * HW, y, z + nz * HW], c: [x, y + 0.03, z], nx, nz };
    if (prev) {
      const b0 = P.length / 3; P.push(...prev.l, ...prev.r, ...cur.l, ...cur.r); I.push(b0, b0 + 2, b0 + 1, b0 + 1, b0 + 2, b0 + 3);
      if ((dash++ & 1) === 0) { const c0 = Lp.length / 3, w = 0.12; Lp.push(prev.c[0] - prev.nx * w, prev.c[1], prev.c[2] - prev.nz * w, prev.c[0] + prev.nx * w, prev.c[1], prev.c[2] + prev.nz * w, cur.c[0] - cur.nx * w, cur.c[1], cur.c[2] - cur.nz * w, cur.c[0] + cur.nx * w, cur.c[1], cur.c[2] + cur.nz * w); LI.push(c0, c0 + 2, c0 + 1, c0 + 1, c0 + 2, c0 + 3); }
      len += STEP; if (len > 900) { flush(); }
    }
    prev = cur;
  }
  flush();
  const near = (cam) => { const p = cam.position, r2 = (1800 + Math.max(0, p.y) * 2) ** 2; for (const m of chunks) { const c = m.geometry.boundingSphere.center; m.visible = (c.x - p.x) ** 2 + (c.z - p.z) ** 2 < r2; } };
  return { group, near, chunks };
}
