import * as THREE from 'three';
import { patchStandard } from './globals.js';

// Asphalt for the black roads, drawn in the shader (no picture files): dark stone grain in two
// sizes, a few worn and patched areas, a solid yellow line near each edge and white centre dashes
// (3 m dash, 3 m gap) running along the road. Every road vertex carries aRoad:
//   x  distance across the road from its centre line (m)     y  distance along the road (m)
//   z  half the road's width (m)                             w  how much of the marking to draw
//                                                               (0 at road ends and junctions)
// Narrow streets (under 7 m) get plain asphalt with no lines, as in town. The grain fades out
// with distance so it never shimmers, and lines are anti-aliased with screen derivatives. Rain
// darkens it and makes it shine.

export function asphaltMaterial() {
  const mat = patchStandard(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.85 }), { wet: 1, rim: 0.2 });
  const prev = mat.onBeforeCompile;
  mat.onBeforeCompile = (sh, r) => {
    prev(sh, r);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec4 aRoad; varying vec4 vRoad; varying vec2 vAW;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvRoad = aRoad; vAW = (modelMatrix * vec4(position, 1.0)).xz;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
varying vec4 vRoad; varying vec2 vAW;
float aHash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float aNoise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(aHash(i), aHash(i + vec2(1.0, 0.0)), f.x), mix(aHash(i + vec2(0.0, 1.0)), aHash(i + vec2(1.0, 1.0)), f.x), f.y); }
float aLine(float d, float halfW, float px) { return 1.0 - smoothstep(halfW - px, halfW + px, d); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
  {
    float across = vRoad.x, along = vRoad.y, hw = vRoad.z, mark = vRoad.w;
    float px = max(fwidth(along), 0.004);              // metres per pixel here
    float near = 1.0 - smoothstep(0.02, 0.12, px);      // grain only where it can be seen sharply
    // dark asphalt (linear colour), coarse and fine stone grain, worn lighter patches, dark repairs
    float g1 = aNoise(vAW * 9.0), g2 = aHash(floor(vAW * 38.0));
    float wear = smoothstep(0.55, 0.8, aNoise(vAW * 0.09 + 3.1));
    float patchD = smoothstep(0.72, 0.76, aNoise(vAW * 0.05 - 7.3));
    vec3 asph = vec3(0.028, 0.028, 0.03) * (1.0 + near * (0.35 * (g1 - 0.5) + 0.55 * (g2 - 0.5)));
    asph = mix(asph, vec3(0.05, 0.049, 0.047), wear * 0.6);
    asph = mix(asph, vec3(0.017, 0.017, 0.019), patchD * 0.7);
    // markings: only on roads 7 m and wider, faded at road ends and junctions
    float lines = step(3.5, hw) * mark;
    float edge = aLine(abs(abs(across) - (hw - 0.45)), 0.08, px) * lines;
    float dash = aLine(abs(across), 0.075, px) * aLine(abs(fract(along / 6.0) - 0.25), 0.25, px / 6.0 + 0.002) * lines;
    float paintWear = 0.8 + 0.2 * aNoise(vAW * 3.0) * near;  // paint a little rubbed where wheels run
    asph = mix(asph, vec3(0.75, 0.52, 0.06) * paintWear, edge);
    asph = mix(asph, vec3(0.78, 0.78, 0.76) * paintWear, dash);
    diffuseColor.rgb = asph;
  }`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
  roughnessFactor = mix(0.86, 0.3, uWet);`);
  };
  return mat;
}

// aRoad for a ribbon: pts are [x, z] along the centre line, w the width. Returns per-point along
// distances and the marking amount (faded over 3 m at each end and near given junction points).
export function roadAlong(pts, w, junction = () => false) {
  const along = [0]; for (let i = 1; i < pts.length; i++) along.push(along[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  const total = along[along.length - 1];
  const mark = pts.map((p, i) => (junction(p[0], p[1]) ? 0 : Math.min(1, Math.max(0, (Math.min(along[i], total - along[i]) - 1.5) / 3))));
  return { along, total, mark };
}
