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
  const o = Object.assign({ wind: false, leafAttr: false, sss: 0, rim: 1, morph: 0, wet: 0 }, opts);
  mat.onBeforeCompile = (sh) => {
    for (const k of ['uTime','uSunDir','uSunColor','uSunI','uWind','uRimColor','uFxRim','uFxSSS','uFoliage','uFoliage2','uAutumn','uBlossom','uBare','uNight','uWet','uFxNoise'])
      sh.uniforms[k] = G[k];
    sh.uniforms.uSSSAmt = { value: o.sss }; sh.uniforms.uRimAmt = { value: o.rim };
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>
${o.morph || o.wind ? NOISE : ''}
uniform float uTime; uniform vec3 uWind; uniform float uFxNoise; uniform float uBare;
${o.leafAttr ? 'attribute float aLeaf;' : ''}
varying float vLeaf; varying float vSeed; varying vec3 vWPosR;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
      vLeaf = ${o.leafAttr ? 'aLeaf' : '1.0'};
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
      ${o.leafAttr ? `// winter: some deciduous trees drop their leaves, leaving bare branches
      if (vLeaf > 0.9 && fract(vSeed*3.7) < uBare) transformed *= vec3(0.0, 1.0, 0.0);` : ''}
      `)
      .replace('#include <worldpos_vertex>', `#include <worldpos_vertex>
      vWPosR = (modelMatrix * vec4(transformed,1.0)).xyz;`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
uniform vec3 uSunDir; uniform vec3 uSunColor; uniform float uSunI; uniform vec3 uRimColor;
uniform float uFxRim; uniform float uFxSSS; uniform float uSSSAmt; uniform float uRimAmt;
uniform vec3 uFoliage; uniform vec3 uFoliage2; uniform float uAutumn; uniform float uBlossom; uniform float uBare; uniform float uNight; uniform float uWet;
varying float vLeaf; varying float vSeed; varying vec3 vWPosR;`)
      .replace('#include <color_fragment>', `#include <color_fragment>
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
