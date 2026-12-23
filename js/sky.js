import * as THREE from 'three';
import { G } from './globals.js';
import { NOISE, SKY } from './glsl.js';

// Sky dome: gradient, sun, moon with phase, stars, and procedural clouds (01).
export function buildSky() {
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: {
      uSunDir: G.uTrueSunDir, uMoonDir: G.uMoonDir, uDay: G.uDay, uCloud: G.uCloud, uDust: G.uDust,
      uMoonPhase: G.uMoonPhase, uTime: G.uTime, uFxNoise: G.uFxNoise, uWind: G.uWind, uFlash: { value: 0 },
    },
    vertexShader: `varying vec3 vDir; void main(){ vDir = position; vec4 p = projectionMatrix*modelViewMatrix*vec4(position,1.0); gl_Position = p.xyww; }`,
    fragmentShader: `${NOISE}${SKY}
uniform float uTime, uFxNoise, uFlash; uniform vec3 uWind; varying vec3 vDir;
void main(){
  vec3 d = normalize(vDir);
  vec3 col = skyBase(d);
  float night = 1.0 - smoothstep(-0.18, 0.02, uSunDir.y);
  // sun disc and glow
  float sd = max(dot(d, uSunDir), 0.0);
  vec3 sunC = mix(vec3(1.4,0.55,0.25), vec3(1.25,1.15,1.0), smoothstep(0.0,0.3,uSunDir.y));
  col += sunC * (pow(sd, 1600.0)*60.0 + pow(sd, 40.0)*0.35 + pow(sd,6.0)*0.12) * smoothstep(-0.05,0.02,uSunDir.y) * (1.0 - uCloud*0.85);
  // stars
  if (night > 0.01 && d.y > 0.0) {
    vec3 sp = d * 220.0; vec3 cell = floor(sp); float h = fract(sin(dot(cell, vec3(12.99,78.23,37.71)))*43758.5);
    float star = step(0.9965, h) * smoothstep(0.5, 0.0, length(fract(sp)-0.5));
    star *= 0.6 + 0.4*sin(uTime*3.0 + h*90.0);
    col += vec3(star) * night * (1.0 - uCloud) * (1.0 - uDust) * 2.0 * smoothstep(0.0, 0.15, d.y);
  }
  // moon with phase
  float md = dot(d, uMoonDir);
  if (md > 0.9985) {
    vec3 mx = normalize(cross(uMoonDir, vec3(0,1,0))); vec3 my = cross(mx, uMoonDir);
    vec2 q = vec2(dot(d-uMoonDir*md, mx), dot(d-uMoonDir*md, my)) / 0.0547;
    float r = length(q);
    if (r < 1.0) {
      float z = sqrt(1.0 - r*r);
      float ang = uMoonPhase * 6.2831;
      vec3 L = vec3(sin(ang), 0.0, -cos(ang));
      float lit = smoothstep(-0.05, 0.1, dot(vec3(q, z), L));
      float mare = 0.85 + 0.15*snoise(q*3.0);
      col = mix(col, vec3(1.6,1.55,1.4)*mare*lit + col*0.4, smoothstep(1.0,0.96,r) * (1.0 - uCloud*0.8));
    }
  }
  col += vec3(0.6,0.7,1.0) * pow(max(md,0.0), 300.0) * 0.4 * night;
  // procedural clouds (effect 01)
  if (d.y > 0.0 && uFxNoise > 0.5) {
    vec2 uv = d.xz / (d.y + 0.12) * 1.2 + uWind.xy * uTime * 0.004 * (0.3+uWind.z);
    float c = fbm2(uv*0.9 + fbm2(uv*0.5)*0.6);
    float cover = mix(-0.15, 0.55, uCloud) + 0.15;
    float a = smoothstep(0.55 - cover, 0.95 - cover, c*0.5+0.5) * smoothstep(0.0, 0.18, d.y);
    vec3 lit = mix(vec3(0.02,0.025,0.035), vec3(1.0), smoothstep(-0.15, 0.2, uSunDir.y));
    lit = mix(lit, vec3(1.2,0.6,0.35), clamp(1.0 - abs(uSunDir.y)*5.0, 0.0, 1.0)*0.7);
    float shade = 0.65 + 0.35*smoothstep(-0.2, 0.6, c);
    vec3 cc = lit * shade * mix(1.0, 0.55, uCloud);
    col = mix(col, cc, a * 0.92);
  }
  col += vec3(0.8,0.85,1.0) * uFlash * smoothstep(-0.1, 0.4, d.y) * 3.0;
  gl_FragColor = vec4(col, 1.0);
}`,
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(2500, 48, 24), mat);
  mesh.renderOrder = -10; mesh.frustumCulled = false; mesh.name = 'sky';
  return mesh;
}
