import * as THREE from 'three';
import { G } from './globals.js';
import { NOISE, SKY } from './glsl.js';

// 10 Volumetric fog: a full-screen pass that marches each pixel's view ray
// through 3D noise fog, lit by the sun or moon with a forward-scattering phase.
export const FogShader = {
  uniforms: {
    tDiffuse: { value: null }, tColor: { value: null }, tDepth: { value: null },
    uProjInv: { value: new THREE.Matrix4() }, uViewInv: { value: new THREE.Matrix4() }, uCam: { value: new THREE.Vector3() },
    uDensity: { value: 0.004 }, uOut: { value: 1 }, uFalloff: { value: 0.035 }, uEnabled: { value: 1 }, uSteps: { value: 12 },
    uFogColor: { value: new THREE.Color() }, uLightCol: { value: new THREE.Color() },
    uTime: G.uTime, uSunDir: G.uTrueSunDir, uLightDir: G.uSunDir, uMoonDir: G.uMoonDir, uDay: G.uDay, uCloud: G.uCloud, uDust: G.uDust, uMoonPhase: G.uMoonPhase,
    uWind: G.uWind, uFxNoise: G.uFxNoise,
  },
  vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
  fragmentShader: `${NOISE}${SKY}
uniform sampler2D tColor, tDepth; uniform mat4 uProjInv, uViewInv; uniform vec3 uCam, uFogColor, uLightCol, uLightDir, uWind;
uniform float uDensity, uFalloff, uEnabled, uSteps, uTime, uFxNoise, uOut; varying vec2 vUv;
float density(vec3 p){
  float base = uDensity * exp(-max(p.y, -5.0) * uFalloff);
  if (uFxNoise > 0.5) base *= clamp(0.35 + 1.3*(fbm3l(p*0.012 + vec3(uWind.x, 0.0, uWind.y)*uTime*0.015*(0.3+uWind.z)) + 0.3), 0.0, 2.5);
  return base;
}
void main(){
  // runs at half resolution and outputs (in-scattered light, transmittance)
  if (uEnabled < 0.5) { gl_FragColor = vec4(0.0, 0.0, 0.0, 1.0); return; }
  float d = texture2D(tDepth, vUv).x;
  vec4 ndc = vec4(vUv*2.0-1.0, d*2.0-1.0, 1.0);
  vec4 vp = uProjInv * ndc; vp /= vp.w;
  vec3 wp = (uViewInv * vec4(vp.xyz, 1.0)).xyz;
  vec3 rd = wp - uCam; float dist = length(rd); rd /= dist;
  if (d >= 1.0) dist = 1400.0;
  dist = min(dist, 1400.0);
  float steps = uSteps;
  float stepL = dist / steps;
  float jitter = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
  float T = 1.0; vec3 S = vec3(0.0);
  float mu = dot(rd, uLightDir);
  float g = 0.6; float hg = (1.0-g*g) / (12.566 * pow(1.0 + g*g - 2.0*g*mu, 1.5));
  vec3 amb = uFogColor;
  for (float i = 0.0; i < 32.0; i++) {
    if (i >= steps) break;
    vec3 p = uCam + rd * (i + jitter) * stepL;
    float sig = density(p);
    float a = exp(-sig * stepL);
    vec3 inscat = amb + uLightCol * hg * 4.0;
    S += T * (1.0 - a) * inscat;
    T *= a;
    if (T < 0.02) break;
  }
  gl_FragColor = vec4(S, T);
}`,
};

// full-resolution composite: scene colour * transmittance + in-scattered light
export const FogComposite = {
  uniforms: { tDiffuse: { value: null }, tColor: { value: null }, tFog: { value: null } },
  vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
  fragmentShader: `uniform sampler2D tColor, tFog; varying vec2 vUv;
void main(){ vec4 f = texture2D(tFog, vUv); vec3 c = texture2D(tColor, vUv).rgb;
  // one bad pixel (from any material) must not reach bloom, which would spread it as a black block
  if (any(isnan(c)) || any(isinf(c))) c = vec3(0.0); if (any(isnan(f)) || any(isinf(f))) f = vec4(0.0, 0.0, 0.0, 1.0);
  gl_FragColor = vec4(c * f.a + f.rgb, 1.0); }`,
};
