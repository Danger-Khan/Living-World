import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { G } from './globals.js';
import { NOISE } from './glsl.js';

// Surface layers for the Blender-made models, all in the shader so the models stay light:
//   1. colour layer  - the paint or material colour (with a per-building tint)
//   2. texture layer - a procedural pattern for the material: plaster grain, brick courses,
//                      concrete formwork lines, brushed metal, glass panes (projected on world space)
//   3. noise sheet   - low-frequency noise on top for weathering, dirt and stains, so no two walls look alike
const PATTERN = { wall: 1, trim: 2, brick: 3, roof: 2, shutter: 4, rail: 4, frame: 4, steel: 4, scaffold: 4, tank: 0, net: 5, sign: 0, glass: 6, blue: 1, green: 4, school: 1, mud: 7, wood: 4, paint: 4, cloth: 1, goods: 1 };
export const kitUniforms = { uLit: { value: 0 }, uLitFrac: { value: 0.6 } };

export function kitMaterial(name, src) {
  const glass = name === 'glass';
  const m = new THREE.MeshStandardMaterial({
    // materials that take each copy's own colour start from white, so the colour isn't darkened twice
    color: ['mud', 'paint', 'cloth'].includes(name) ? new THREE.Color(1, 1, 1) : src.color.clone(), roughness: src.roughness, metalness: src.metalness, vertexColors: true,
    side: name === 'net' || name === 'sign' ? THREE.DoubleSide : THREE.FrontSide,
    transparent: name === 'net', opacity: name === 'net' ? 0.85 : 1,
  });
  if (glass) { m.emissive = new THREE.Color(1, 1, 1); m.emissiveIntensity = 1; }
  const pat = PATTERN[name] ?? 1;
  m.onBeforeCompile = (sh) => {
    for (const k of ['uFxNoise', 'uFxNormal', 'uFxRough', 'uWet']) sh.uniforms[k] = G[k];
    sh.uniforms.uLit = kitUniforms.uLit; sh.uniforms.uLitFrac = kitUniforms.uLitFrac;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vKW; varying vec3 vKN;')
      .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvKW = (modelMatrix * vec4(transformed, 1.0)).xyz; vKN = normalize(mat3(modelMatrix) * objectNormal);');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
${NOISE}
uniform float uFxNoise, uFxNormal, uFxRough, uWet, uLit, uLitFrac;
varying vec3 vKW; varying vec3 vKN;
// planar coordinates on the face the pixel belongs to (wall faces use horizontal + height)
vec2 faceUV(vec3 p, vec3 n){ vec3 a = abs(n); return a.y > 0.7 ? p.xz : (a.x > a.z ? p.zy : p.xy); }
float pattern(vec2 uv, out float bump){
  bump = 0.0;
  ${pat === 1 ? `// plaster: fine grain
  float g = snoise(uv * 6.0) * 0.5 + snoise(uv * 19.0) * 0.5; bump = g * 0.5; return 0.93 + 0.07 * g;` : ''}
  ${pat === 2 ? `// concrete: formwork panel lines every 1.2 m x 0.6 m and tie holes
  vec2 f = fract(uv / vec2(1.2, 0.6)); float line = min(min(f.x, 1.0 - f.x) * 1.2, min(f.y, 1.0 - f.y) * 0.6);
  float l = smoothstep(0.0, 0.03, line); bump = (1.0 - l); return 0.9 + 0.1 * l + 0.05 * snoise(uv * 9.0);` : ''}
  ${pat === 3 ? `// brick: 230 x 75 mm bricks with 10 mm mortar, stretcher bond
  vec2 b = uv / vec2(0.24, 0.085); b.x += step(1.0, mod(b.y, 2.0)) * 0.5; vec2 f = fract(b);
  float mortar = step(f.x, 0.04) + step(f.y, 0.12); float shade = 0.85 + 0.3 * fract(sin(dot(floor(b), vec2(12.9, 78.2))) * 437.5);
  bump = 1.0 - min(mortar, 1.0); return mix(shade, 1.45, min(mortar, 1.0));` : ''}
  ${pat === 4 ? `// metal: brushed streaks
  float s = snoise(vec2(uv.x * 40.0, uv.y * 1.5)); bump = s * 0.2; return 0.92 + 0.08 * s;` : ''}
  ${pat === 5 ? `// safety net mesh
  vec2 f = fract(uv * 8.0); float w = step(f.x, 0.15) + step(f.y, 0.15); bump = w; return 0.7 + 0.3 * min(w, 1.0);` : ''}
  ${pat === 6 ? `// glass: pane edges
  vec2 f = fract(uv / vec2(1.5, 3.2)); float e = step(min(f.x, 1.0 - f.x), 0.02); bump = e; return 1.0 - 0.3 * e;` : ''}
  ${pat === 7 ? `// mud plaster: smooth, hand-spread, with soft patches (no fine grain, which read as gravel)
  float g = snoise(uv * 0.7) * 0.6 + snoise(uv * 2.5) * 0.4; bump = g * 0.12; return 0.96 + 0.06 * g;` : ''}
  ${pat === 0 ? 'return 1.0;' : ''}
}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
  vec2 kuv = faceUV(vKW, vKN);
  float kbump; float tex = pattern(kuv, kbump);
  // 1 colour layer (diffuseColor already holds paint x tint), 2 texture layer, 3 noise sheet
  float sheet = 1.0;
  if (uFxNoise > 0.5) {
    sheet = 0.88 + 0.12 * (0.5 + 0.5 * snoise(vKW.xz * 0.05 + vKW.y * 0.03));            // large stains
    sheet *= 1.0 - 0.22 * smoothstep(0.2, 0.9, snoise(vec2(kuv.x * 0.7, vKW.y * 0.15)))     // rain streaks run down walls
                     * (1.0 - abs(vKN.y));
    diffuseColor.rgb *= tex;
  }
  diffuseColor.rgb *= sheet;
  diffuseColor.rgb *= 1.0 - 0.25 * uWet;`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
  if (uFxRough > 0.5) roughnessFactor = clamp(roughnessFactor * (0.85 + 0.3 * sheet * tex) - 0.35 * uWet, 0.04, 1.0);`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
  if (uFxNormal > 0.5 && ${pat > 0 ? 'true' : 'false'}) {
    vec3 nW;
    // bend the normal by the pattern's height (mortar joints, formwork lines, grain)
    float e = 0.02; float b1, b2; pattern(kuv + vec2(e, 0.0), b1); pattern(kuv + vec2(0.0, e), b2);
    vec3 t = normalize(cross(abs(vKN.y) > 0.7 ? vec3(0.0, 0.0, 1.0) : vec3(0.0, 1.0, 0.0), vKN)); vec3 bt = cross(vKN, t);
    nW = normalize(vKN - (t * (b1 - kbump) + bt * (b2 - kbump)) / e * 0.012);
    normal = normalize((viewMatrix * vec4(nW, 0.0)).xyz);
  }`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
  ${glass ? `// one light per home or floor: every window of a flat (about 9 m across) on one floor, on all its
  // sides, is lit or dark together, as if one light inside shone out through them; the share of
  // lit flats follows the hour (uLitFrac), so the city goes dark floor by floor late at night
  { vec3 cell = vec3(floor(vKW.x / 9.0), floor((vKW.y + 0.4) / 3.3), floor(vKW.z / 9.0)); float h = fract(sin(dot(cell, vec3(12.9898, 78.233, 37.719))) * 43758.5453);
    float on = step(1.0 - uLitFrac, h) * uLit; vec3 warm = mix(vec3(1.0, 0.68, 0.36), vec3(0.85, 0.92, 1.0), step(0.86, fract(h * 13.7)));
    float curtain = 0.75 + 0.25 * step(0.5, fract((vKW.x + vKW.z) * 0.37 + h * 5.0));
    totalEmissiveRadiance = warm * on * (0.42 + 0.3 * fract(h * 7.0)) * curtain; }` : 'totalEmissiveRadiance *= 0.0;'}`)
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>`);
  };
  m.customProgramCacheKey = () => 'kit' + name;
  return m;
}

// Loads assets/city_kit.glb and returns { variants: {name: {parts:[{geo, mat}], W, D, H, kind, cls}}, materials }
export async function loadKit(url) {
  const gltf = await new GLTFLoader().loadAsync(url);
  const variants = {}, materials = {};
  gltf.scene.updateMatrixWorld(true);
  for (const obj of gltf.scene.children) {
    const extras = obj.userData || {};
    const parts = [];
    const inv = new THREE.Matrix4().makeTranslation(-obj.position.x, -obj.position.y, -obj.position.z);
    obj.traverse((o) => {
      if (!o.isMesh) return;
      const mname = (o.material.name || 'wall').replace(/\.\d+$/, '');
      if (!materials[mname]) materials[mname] = kitMaterial(mname, o.material);
      const g = o.geometry.clone(); g.applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld));
      for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k);
      parts.push({ geo: g, mat: mname });
    });
    variants[obj.name] = { parts, W: extras.W, D: extras.D, H: extras.H, kind: extras.kind, cls: extras.cls, storeys: extras.storeys, Droom: extras.Droom };
  }
  return { variants, materials };
}

// Bakes many placed copies into one mesh per material (a handful of draw calls for the whole city).
export function bakePlacements(kit, placements) {
  const buckets = {};
  const col = new THREE.Color();
  let tris = 0;
  for (const p of placements) {
    const v = kit.variants[p.name]; if (!v) continue;
    for (const part of v.parts) {
      const g = part.geo.clone(); g.applyMatrix4(p.matrix);
      const n = g.attributes.position.count, c = new Float32Array(n * 3);
      col.set(['wall', 'paint', 'cloth', 'mud'].includes(part.mat) ? p.tint : 0xffffff); // these take each copy's own colour
      for (let i = 0; i < n; i++) { c[i * 3] = col.r; c[i * 3 + 1] = col.g; c[i * 3 + 2] = col.b; }
      g.setAttribute('color', new THREE.BufferAttribute(c, 3));
      (buckets[part.mat] = buckets[part.mat] || []).push(g);
      tris += (g.index ? g.index.count : n) / 3;
    }
  }
  const group = new THREE.Group(); group.name = 'kitBuildings';
  for (const name in buckets) {
    const mesh = new THREE.Mesh(mergeGeometries(buckets[name]), kit.materials[name]);
    mesh.castShadow = name !== 'glass' && name !== 'net'; mesh.receiveShadow = true;
    group.add(mesh);
  }
  group.userData.tris = tris;
  return group;
}
