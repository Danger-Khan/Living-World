import * as THREE from 'three';
// Uniforms shared by every patched material, so one switch flips an effect everywhere.
export const G = {
  uTime: { value: 0 },
  uSunDir: { value: new THREE.Vector3(0, 1, 0) },     // direction to the main light (sun or moon)
  uTrueSunDir: { value: new THREE.Vector3(0, 1, 0) }, // real sun direction (for the sky)
  uMoonDir: { value: new THREE.Vector3(0, -1, 0) },
  uMoonPhase: { value: 0.5 },
  uSunColor: { value: new THREE.Color(1, 1, 1) },
  uSunI: { value: 3 },
  uDay: { value: 1 },
  uNight: { value: 0 },
  uCloud: { value: 0 },
  uDust: { value: 0 },
  uWet: { value: 0 },
  uRain: { value: 0 },
  uWind: { value: new THREE.Vector3(1, 0, 0.4) },     // x,z direction, w = strength 0..1
  uSnowLine: { value: 70 },
  uGrass: { value: new THREE.Color(0.25, 0.42, 0.14) },
  uFoliage: { value: new THREE.Color(0.18, 0.36, 0.10) },
  uFoliage2: { value: new THREE.Color(0.55, 0.30, 0.08) }, // autumn tint
  uAutumn: { value: 0 },
  uBlossom: { value: 0 },
  uBare: { value: 0 },
  uCrop: { value: new THREE.Vector4(0.2, 0.0, 0.0, 0.0) }, // wheat ripeness, mustard bloom, rice flood, harvested
  uRimColor: { value: new THREE.Color(0.5, 0.6, 0.9) },
  uLampGlow: { value: 0 },
  uFlow: { value: 0.6 },
  // effect switches (1 on, 0 off)
  uFxNoise: { value: 1 }, uFxNormal: { value: 1 }, uFxRough: { value: 1 }, uFxAO: { value: 1 },
  uFxSSS: { value: 1 }, uFxReflect: { value: 1 }, uFxCaustics: { value: 1 }, uFxRim: { value: 1 },
};

// Adds wind sway, unique per-instance shape, rim light (09) and subsurface
// scattering (06) to a MeshStandardMaterial. opts: { wind, leafAttr, sss, rim, morph }
import { NOISE } from './glsl.js';
export function patchStandard(mat, opts = {}) {
  const o = Object.assign({ wind: false, leafAttr: false, sss: 0, rim: 1, morph: 0, wet: 0, scadTree: false, decid: false }, opts);
  mat.onBeforeCompile = (sh) => {
    for (const k of ['uTime','uSunDir','uSunColor','uSunI','uWind','uRimColor','uFxRim','uFxSSS','uFoliage','uFoliage2','uAutumn','uBlossom','uBare','uNight','uWet','uFxNoise'])
      sh.uniforms[k] = G[k];
    sh.uniforms.uSSSAmt = { value: o.sss }; sh.uniforms.uRimAmt = { value: o.rim };
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>
${o.morph || o.wind ? NOISE : ''}
uniform float uTime; uniform vec3 uWind; uniform float uFxNoise; uniform float uBare;
${o.leafAttr ? 'attribute float aLeaf;' : ''}
varying float vLeaf; varying float vSeed; varying vec3 vWPosR;
${o.scadTree ? 'varying vec3 vOPos; varying float vPale;' : ''}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
      vLeaf = ${o.leafAttr ? 'aLeaf' : o.scadTree ? '(color.g > color.r * 1.12 && color.g >= color.b) ? 1.0 : 0.0' : '1.0'};
      ${o.scadTree ? 'vOPos = position; vPale = step(0.5, min(color.r, min(color.g, color.b)));' : ''}
      vec3 ip = vec3(0.0);
      #ifdef USE_INSTANCING
        ip = vec3(instanceMatrix[3][0], instanceMatrix[3][1], instanceMatrix[3][2]);
      #endif
      vSeed = fract(sin(dot(ip.xz, vec2(12.9898,78.233)))*43758.5453);

      ${o.morph ? `// every instance gets its own crown shape: no two trees repeat
      transformed += normal * vLeaf * snoise(position*${o.morph.toFixed(2)} + vSeed*61.0) * 0.32 * (0.4+0.6*uFxNoise);` : ''}
      ${o.wind ? `
      float hgt = max(position.y, 0.0);
      float gust = 0.55 + 0.45*sin(uTime*0.7 + ip.x*0.05 + ip.z*0.03);
      float sway = uWind.z * gust * (0.35 + vLeaf*0.65);
      transformed.x += sin(uTime*1.6 + ip.x*0.37 + ip.z*0.11) * 0.06 * hgt * sway + uWind.x*0.05*hgt*sway;
      transformed.z += cos(uTime*1.3 + ip.z*0.29) * 0.05 * hgt * sway + uWind.y*0.05*hgt*sway;
      // leaf flutter
      transformed += normal * vLeaf * sin(uTime*9.0 + position.x*7.0 + position.z*5.0 + vSeed*30.0) * 0.04 * uWind.z;` : ''}
      ${o.leafAttr || o.decid ? `// winter: some deciduous trees drop their leaves, leaving bare branches
      if (vLeaf > 0.9 && fract(vSeed*3.7) < uBare) transformed *= vec3(0.0, 1.0, 0.0);` : ''}
      `)
      .replace('#include <worldpos_vertex>', `#include <worldpos_vertex>
      vWPosR = (modelMatrix * vec4(transformed,1.0)).xyz;`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
uniform vec3 uSunDir; uniform vec3 uSunColor; uniform float uSunI; uniform vec3 uRimColor;
uniform float uFxRim; uniform float uFxSSS; uniform float uSSSAmt; uniform float uRimAmt;
uniform vec3 uFoliage; uniform vec3 uFoliage2; uniform float uAutumn; uniform float uBlossom; uniform float uBare; uniform float uNight; uniform float uWet;
varying float vLeaf; varying float vSeed; varying vec3 vWPosR;
${o.scadTree ? `varying vec3 vOPos; varying float vPale;
float tHash(vec2 p) { p = fract(p * vec2(127.1, 311.7)); p += dot(p, p + 19.19); return fract(p.x * p.y); }
float tNoise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(tHash(i), tHash(i + vec2(1, 0)), f.x), mix(tHash(i + vec2(0, 1)), tHash(i + vec2(1, 1)), f.x), f.y); }` : ''}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
      ${o.scadTree ? `
      if (vLeaf < 0.5) {
        // bark, drawn in the shader: brown bark gets long vertical fissures and a little moss low
        // down; pale bark (birch, palm) gets dark horizontal marks and faint rings
        float ang = atan(vOPos.z, vOPos.x) * 2.5;
        float fis = tNoise(vec2(ang * 3.0, vOPos.y * 1.3)) * 0.6 + tNoise(vec2(ang * 9.0, vOPos.y * 4.0)) * 0.4;
        float lent = step(0.72, tNoise(vec2(ang * 2.0, vOPos.y * 9.0))) * step(0.4, tNoise(vec2(ang * 6.0, vOPos.y * 1.5)));
        float ring = smoothstep(0.85, 1.0, abs(sin(vOPos.y * 9.0)));
        vec3 brown = diffuseColor.rgb * (0.62 + 0.62 * fis);
        brown = mix(brown, vec3(0.06, 0.09, 0.03), smoothstep(0.9, 0.2, vOPos.y) * smoothstep(0.45, 0.8, tNoise(vec2(ang * 4.0, vOPos.y * 3.0))) * 0.6);
        vec3 pale = diffuseColor.rgb * (0.92 + 0.1 * fis) * (1.0 - 0.18 * ring);
        pale = mix(pale, vec3(0.05, 0.045, 0.04), lent * 0.85);
        diffuseColor.rgb = mix(brown, pale, vPale);
      } else {
        // leaves: a little light and dark between facets' clumps, and the seasons
        diffuseColor.rgb *= 0.82 + 0.36 * tNoise(vOPos.xz * 1.7 + vOPos.y * 0.9 + vSeed * 20.0);
        ${o.decid ? `float turn = smoothstep(0.35, 0.9, uAutumn + (vSeed - 0.5) * 0.5);
        vec3 aut = mix(vec3(0.55, 0.16, 0.05), vec3(0.75, 0.52, 0.06), fract(vSeed * 5.3));
        diffuseColor.rgb = mix(diffuseColor.rgb, aut * (0.8 + 0.4 * fract(vSeed * 11.0)), turn);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(1.0, 0.72, 0.80), uBlossom * step(0.7, vSeed) * 0.8);` : ''}
      }` : ''}
      ${o.leafAttr ? `
      // seasons: leaves change colour per tree, some blossom in spring
      float decid = step(0.9, vLeaf);
      vec3 leafC = mix(uFoliage, uFoliage2 * (0.7 + 0.6*vSeed), decid * smoothstep(0.35, 0.9, uAutumn + (vSeed-0.5)*0.5));
      leafC = mix(leafC, vec3(1.0,0.72,0.80), uBlossom * step(0.55, vSeed) * decid);
      if (decid < 0.5) leafC = uFoliage * vec3(0.7, 0.85, 0.8);
      leafC *= 0.75 + 0.5*fract(vSeed*7.13);
      diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * leafC * 3.2, step(0.5, vLeaf));

      ` : ''}
      ${o.wet ? 'diffuseColor.rgb *= 1.0 - 0.3*uWet;' : ''}`)
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
      {
        vec3 V = normalize(vViewPosition);
        vec3 L = normalize((viewMatrix * vec4(uSunDir,0.0)).xyz);
        // 09 Fresnel rim light
        float rim = pow(1.0 - saturate(dot(normal, V)), 3.0);
        reflectedLight.indirectSpecular += uRimColor * rim * uFxRim * uRimAmt * 0.6;
        // 06 subsurface scattering: light passing through thin leaves / skin
        float trans = pow(saturate(dot(-V, L)), 4.0);
        float wrap = saturate((dot(normal, L) + 0.6) / 1.6);
        reflectedLight.directDiffuse += diffuseColor.rgb * uSunColor * uSunI * (trans*1.4 + wrap*0.18) * uSSSAmt * uFxSSS * vLeaf;
      }`);
  };
  mat.customProgramCacheKey = () => JSON.stringify(o);
  return mat;
}
