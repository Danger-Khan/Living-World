import * as THREE from 'three';
import { Reflector } from 'three/addons/objects/Reflector.js';
import { G } from './globals.js';
import { NOISE, SKY } from './glsl.js';
import { WATER_HALF } from './world.js';

const WATER_FRAG = `${NOISE}${SKY}
uniform sampler2D tDiffuse; uniform sampler2D uHeight; uniform vec4 uHBox; uniform float uTime, uSunI, uFxReflect, uFxNormal, uFxRough, uRain, uWet, uRiver, uFlow;
uniform vec3 uSunColor, uLightDir, uWind; uniform vec3 color;
varying vec4 vUv; varying vec3 vW; varying vec2 vRiv; varying float vSlope;
vec3 waterNormal(vec2 p){
  // 02 normal mapping for water: scrolling noise slopes, flow follows the river
  vec2 w = uWind.xy * (0.4 + uWind.z);
  float e = 0.08; float t = uTime;
  vec2 q1, q2;
  // river: vRiv.y is the water's travel time from the spring (built on the CPU, so steep stretches
  // run faster without the pattern shearing as time goes on); both ripple layers and the foam move
  // the same way, downstream, at the same speed
  if (uRiver > 0.5) { q1 = vec2(vRiv.x*0.6, vRiv.y*0.35 - t*uFlow*0.35); q2 = vec2(vRiv.x*1.3+3.1, vRiv.y*0.8 - t*uFlow*0.8); }
  else { q1 = p*0.03 + w*t*0.02; q2 = p*0.08 - w.yx*t*0.03 + 4.0; }
  // small gentle waves: one broad swell and a faint finer ripple on top (Imaad: less noisy)
  float h0 = snoise(q1) + 0.25*snoise(q2);
  float hx = snoise(q1+vec2(e,0.0)) + 0.25*snoise(q2+vec2(e,0.0));
  float hz = snoise(q1+vec2(0.0,e)) + 0.25*snoise(q2+vec2(0.0,e));
  float amp = (uRiver > 0.5 ? 0.07 + vSlope*1.5 : 0.045) * (0.6 + 0.6*uWind.z);
  vec3 n = normalize(vec3(-(hx-h0)/e*amp, 1.0, -(hz-h0)/e*amp));
  // rain drop rings
  if (uRain > 0.01) {
    vec2 c = floor(p*0.6); vec2 f = fract(p*0.6) - 0.5; float h = fract(sin(dot(c, vec2(12.9,78.2)))*437.5);
    float ph = fract(t*1.3 + h); float r = length(f + (vec2(h, fract(h*7.0))-0.5)*0.4);
    float ring = sin((r - ph*0.5)*60.0) * smoothstep(0.5*ph+0.06, 0.5*ph, r) * (1.0-ph);
    n.xz += f/max(r,0.01) * ring * 0.15 * uRain;
  }
  return normalize(mix(vec3(0,1,0), n, uFxNormal));
}
void main(){
  vec3 V = normalize(cameraPosition - vW);
  vec3 N = waterNormal(vW.xz);
  vec2 huv = (vW.xz - uHBox.xy) / uHBox.zw; // the depth map's box (the whole country when it is laid out)
  float ground = (huv.x > 0.0 && huv.x < 1.0 && huv.y > 0.0 && huv.y < 1.0) ? texture2D(uHeight, huv).r : -40.0;
  float depth = max(vW.y - ground, 0.0);
  // 03 roughness map: wind streaks and foam are rough, calm patches mirror-like
  float rough = 0.14;
  if (uFxRough > 0.5) rough = mix(0.12, 0.2, smoothstep(-0.3, 0.6, snoise(vW.xz*0.01 + uTime*0.01))) + uRain*0.2; // a soft, even sheen: no mirror-bright patches
  // 07 planar reflection (mirror camera) or sky colour
  vec3 R = reflect(-V, N);
  vec3 refl;
  if (uFxReflect > 0.5) {
    vec4 uv = vUv; uv.xy += N.xz * (0.012 + rough*0.05) * uv.w;
    refl = texture2DProj(tDiffuse, uv).rgb;
    if (uRiver > 0.5) refl = mix(refl, skyBase(R), clamp(vW.y/25.0, 0.0, 0.7));
  } else refl = skyBase(R) * 0.9;
  if (any(isnan(refl)) || any(isinf(refl))) refl = skyBase(R) * 0.9; // a bad mirror pixel must never reach the screen (it spread as a black block through fog and bloom)
  refl = mix(refl, skyBase(R) * 0.9, 0.45); // the mirror image softened toward the sky: shapes show only as a faint hint
  refl *= 1.0 - rough*1.5;
  // water reflects more at grazing angles (Schlick's Fresnel term, part of the reflection)
  // reflections only as a faint hint (Imaad: less reflective): a quarter of the Fresnel term
  float F = (0.02 + 0.98*pow(1.0 - max(dot(N, V), 0.0), 5.0)) * 0.14;
  // colour from depth, painted and opaque: light turquoise over the shallows, smoothly darker to deep
  // blue far out (fully deep by 14 m, the depth of the open sea floor, so the edge of the map data shows no seam)
  vec3 shallow = vec3(0.10,0.40,0.40), mid = vec3(0.025,0.17,0.27), deep = vec3(0.004,0.035,0.10);
  // the river uses the sea's colours, so the two read as one water where they meet
  float dayL = clamp(uSunI/3.0, 0.03, 1.0);
  float dk = clamp(depth/14.0, 0.0, 1.0);
  vec3 body = mix(mix(shallow, mid, smoothstep(0.0, 0.35, dk)), deep, smoothstep(0.25, 1.0, dk)) * (0.07 + 0.93*dayL) * (uSunColor*0.5+0.5); // dark at night: the light colours would glow otherwise
  vec3 col = mix(body, refl, F);
  // sun glint, wider when rough
  vec3 H = normalize(uLightDir + V);
  float sp = pow(max(dot(N, H), 0.0), 2.0/(rough*rough+0.0005));
  col += uSunColor * uSunI * sp * (0.25/(rough*30.0+1.0)) * step(0.0, uLightDir.y);
  // shore foam and white water on rapids
  float foam = smoothstep(0.35, 0.0, depth) * smoothstep(0.2, 0.7, 0.5 + 0.5*snoise(vW.xz*0.35 + uTime*0.3)) * 0.6; // a thin line at the shore
  if (uRiver > 0.5) foam = max(foam*0.6, smoothstep(0.03, 0.12, vSlope) * (0.5+0.5*snoise(vec2(vRiv.x*2.0, vRiv.y*0.6 - uTime*uFlow*0.6))) * 0.6);
  col = mix(col, vec3(0.9)*(0.3+0.7*dayL), clamp(foam, 0.0, 1.0)*0.75);
  float alpha = mix(0.72, 1.0, smoothstep(0.0, 1.2, depth)); // opaque: the bottom shows only at the very edge of the shore
  if (uRiver > 0.5) alpha *= smoothstep(0.0, 0.45, depth); // the river fades into its banks instead of ending in a hard jagged edge
  if (any(isnan(col))) col = vec3(0.02, 0.1, 0.12);
  gl_FragColor = vec4(col, alpha);
}`;
const WATER_VERT = `uniform mat4 textureMatrix; uniform mat4 uToSea; attribute vec2 aRiv; attribute float aSlope; varying vec4 vUv; varying vec3 vW; varying vec2 vRiv; varying float vSlope;
void main(){ vec4 w = modelMatrix*vec4(position,1.0); vW = w.xyz; vRiv = aRiv; vSlope = aSlope; vUv = textureMatrix*uToSea*vec4(vW,1.0); gl_Position = projectionMatrix*viewMatrix*w; }`;

const TOSEA = { value: new THREE.Matrix4() };
const HBOX = { value: new THREE.Vector4(-WATER_HALF, -WATER_HALF, 2 * WATER_HALF, 2 * WATER_HALF) };
function waterUniforms(extra) {
  return Object.assign({
    color: { value: new THREE.Color(0x7f7f7f) }, tDiffuse: { value: null }, textureMatrix: { value: null },
    uHeight: { value: null }, uHBox: HBOX, uTime: G.uTime, uSunI: G.uSunI, uSunColor: G.uSunColor, uLightDir: G.uSunDir,
    uSunDir: G.uTrueSunDir, uMoonDir: G.uMoonDir, uDay: G.uDay, uCloud: G.uCloud, uDust: G.uDust, uMoonPhase: G.uMoonPhase,
    uFxReflect: G.uFxReflect, uFxNormal: G.uFxNormal, uFxRough: G.uFxRough,
    uWind: G.uWind, uRain: G.uRain, uWet: G.uWet, uRiver: { value: 0 }, uFlow: G.uFlow, uToSea: TOSEA,
  }, extra || {});
}

export function buildWater(W, scale, WW) {
  if (WW) { const b = WW.heightTexBox; HBOX.value.set(b[0], b[1], b[2], b[3]); }
  const w = Math.max(64, Math.floor(innerWidth * Math.min(devicePixelRatio, 1.5) * scale));
  const h = Math.max(64, Math.floor(innerHeight * Math.min(devicePixelRatio, 1.5) * scale));
  const geo = new THREE.PlaneGeometry(WW ? 16000 : 6000, WW ? 16000 : 6000, 1, 1); if (WW) geo.translate((WW.PAK.x0 + WW.PAK.x1) / 2, -(WW.PAK.z0 + WW.PAK.z1) / 2, 0);
  geo.setAttribute('aRiv', new THREE.BufferAttribute(new Float32Array(8), 2));
  geo.setAttribute('aSlope', new THREE.BufferAttribute(new Float32Array(4), 1));
  const sea = new Reflector(geo, {
    textureWidth: w, textureHeight: h, clipBias: 0.003, multisample: 0,
  });
  sea.rotation.x = -Math.PI / 2;
  sea.updateMatrixWorld(true);
  TOSEA.value.copy(sea.matrixWorld).invert();
  const su = waterUniforms();
  su.tDiffuse = sea.material.uniforms.tDiffuse; su.textureMatrix = sea.material.uniforms.textureMatrix; su.uHeight.value = WW ? WW.heightTex : W.heightTex;
  sea.material.dispose();
  sea.material = new THREE.ShaderMaterial({ uniforms: su, vertexShader: WATER_VERT, fragmentShader: WATER_FRAG, transparent: true, depthWrite: true });
  sea.frustumCulled = false; sea.renderOrder = 1; sea.name = 'sea';
  sea.camera.layers.set(0); // the mirror camera skips layer 1 (creatures, rain, cars)
  // redraw the mirror image only on some frames; the water shader keeps using the last one
  const full = sea.onBeforeRender;
  sea.onBeforeRender = function (renderer, scene, camera) { if (this.userData.skip) return; full.call(this, renderer, scene, camera); renderer.setRenderTarget(renderer.getRenderTarget()); }; // put the viewport back after the mirror pass

  // River ribbon following the path, its own flow direction and slope
  const R = W.river; let segs = R.pts.length;
  // stop the river where it reaches the sea, so it never lies on top of the sea as a strip
  // and start it where its spring is on land (the first points lie past the island's edge, over the sea)
  let i0 = 0; while (i0 < R.pts.length - 2 && (Math.max(Math.abs(R.pts[i0][0]), Math.abs(R.pts[i0][1])) > 320 || W.h(R.pts[i0][0], R.pts[i0][1]) < R.levelAt(R.cum[i0] / R.total) - 3)) i0++;
  for (let i = i0 + 4; i < R.pts.length; i++) if (W.land(R.pts[i][0], R.pts[i][1]) < -1) { segs = i + 1; break; }
  const pos = [], riv = [], slope = [], idx = []; let travel = 0;
  for (let i = i0; i < segs; i++) {
    const p = R.pts[i], q = R.pts[Math.min(segs - 1, i + 1)], o = R.pts[Math.max(i0, i - 1)];
    let dx = q[0] - o[0], dz = q[1] - o[1]; const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
    const t = R.cum[i] / R.total, wdt = R.widthAt(t) * 0.5 + 2.5, lv = R.levelAt(t);
    const t2 = R.cum[Math.min(segs - 1, i + 1)] / R.total;
    const s = Math.max(0, (lv - R.levelAt(t2)) / Math.max(1, R.cum[Math.min(segs - 1, i + 1)] - R.cum[i]));
    for (const side of [-1, 1]) {
      pos.push(p[0] - dz * wdt * side, lv + 0.05, p[1] + dx * wdt * side);
      riv.push(side * wdt * 0.5, travel);
      slope.push(s);
    }
    travel += (R.cum[Math.min(segs - 1, i + 1)] - R.cum[i]) * 0.25 / (1 + s * 6); // water runs faster down steep stretches
    if (i < segs - 1) { const a = (i - i0) * 2; idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
  }
  const rg = new THREE.BufferGeometry();
  rg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  rg.setAttribute('aRiv', new THREE.Float32BufferAttribute(riv, 2));
  rg.setAttribute('aSlope', new THREE.Float32BufferAttribute(slope, 1));
  rg.setIndex(idx);
  const ru = waterUniforms({ uRiver: { value: 1 } });
  ru.tDiffuse = sea.material.uniforms.tDiffuse; ru.textureMatrix = sea.material.uniforms.textureMatrix; ru.uHeight.value = WW ? WW.heightTex : W.heightTex;
  const river = new THREE.Mesh(rg, new THREE.ShaderMaterial({ uniforms: ru, vertexShader: WATER_VERT, fragmentShader: WATER_FRAG, transparent: true, side: THREE.DoubleSide }));
  river.renderOrder = 2; river.name = 'river'; river.layers.set(1); // not drawn into its own reflection
  return { sea, river, riverUniforms: ru, toSea: TOSEA.value };
}
