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
  const mat = patchStandard(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.85 }), { wet: 1 });
  mat.userData.asphalt = true; // the smoke tests check every road has it and no verge does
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
    float near = 1.0 - smoothstep(0.01, 0.06, px);      // fine speckle only where it can be seen sharply
    float mid = 1.0 - smoothstep(0.04, 0.2, px);        // coarser stones a little further out
    // dark asphalt (linear colour) with a clear speckle of light and dark stones, worn lighter
    // patches and dark repairs
    float g1 = aNoise(vAW * 7.0);
    vec2 q1 = mat2(0.8, -0.6, 0.6, 0.8) * vAW * 30.0, q2 = mat2(0.6, 0.8, -0.8, 0.6) * vAW * 11.0;
    float g2 = aHash(floor(q1)), g3 = aHash(floor(q2) + 17.0);
    // round stone chips, each a random size and set off-centre in its cell, so no grid shows
    float r1 = length(fract(q1) - 0.3 - 0.4 * vec2(aHash(floor(q1) + 3.1), aHash(floor(q1) + 5.7)));
    float r2 = length(fract(q2) - 0.3 - 0.4 * vec2(aHash(floor(q2) + 2.3), aHash(floor(q2) + 8.9)));
    float c1 = 1.0 - smoothstep(0.18, 0.3, r1 / (0.6 + g2)), c2 = 1.0 - smoothstep(0.14, 0.24, r2 / (0.6 + g3));
    float light = step(0.7, g2) * c1 * near + step(0.9, g3) * c2 * mid;   // pale chips of stone
    float dark = step(g2, 0.22) * c1 * near;                                 // dark pits
    float wear = smoothstep(0.55, 0.8, aNoise(vAW * 0.09 + 3.1));
    float patchD = smoothstep(0.72, 0.76, aNoise(vAW * 0.05 - 7.3));
    vec3 asph = vec3(0.042, 0.042, 0.045) * (1.0 + mid * 0.5 * (g1 - 0.5));
    asph = mix(asph, vec3(0.15, 0.145, 0.138), min(light, 1.0) * 0.85);
    asph = mix(asph, vec3(0.012), dark * 0.7);
    asph = mix(asph, vec3(0.05, 0.049, 0.047), wear * 0.6);
    asph = mix(asph, vec3(0.017, 0.017, 0.019), patchD * 0.7);
    // through the village (mark below zero): older, dusty grey asphalt with lighter worn tracks,
    // dark patched repairs and sand blown in from the edges, and no markings
    float vil = clamp(-mark, 0.0, 1.0);
    if (vil > 0.0) {
      float dust = smoothstep(hw - 1.6, hw - 0.2, abs(across)) * (0.6 + 0.4 * aNoise(vAW * 0.6));
      float track = smoothstep(0.35, 0.0, abs(abs(across) - 1.6) - 0.5) * 0.5;
      float rep = smoothstep(0.62, 0.66, aNoise(vAW * 0.11 + 1.7));
      vec3 old = vec3(0.105, 0.1, 0.094) * (0.85 + 0.3 * g1) + vec3(0.02) * track;
      old = mix(old, vec3(0.035, 0.034, 0.034), rep * 0.85);
      old = mix(old, vec3(0.3, 0.25, 0.19), dust * 0.75);
      old = mix(old, vec3(0.16, 0.152, 0.14), min(light, 1.0) * 0.5);
      asph = mix(asph, old, vil);
    }
    // markings: only on roads 7 m and wider, faded at road ends and junctions
    float lines = step(3.5, hw) * max(mark, 0.0);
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
  // its own program: patchStandard keys programs by its options alone, so without this, any other
  // material with the same options (the seafront grass, pavements) was drawn with the asphalt shader
  const key = mat.customProgramCacheKey; mat.customProgramCacheKey = () => 'asphalt:' + key();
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
