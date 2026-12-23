import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { G } from './globals.js';
import { createWorld, buildTerrain, lampUniform } from './world.js';
import { buildSky } from './sky.js';
import { buildWater } from './water.js';
import { FogShader } from './fog.js';
import { sunMoon, localParts, utcFromLocal, sunTimes, PESHAWAR } from './astro.js';
import { seasonAt } from './season.js';
import { weather, fetchLive, currentWeather } from './weather.js';
import { buildVegetation } from './vegetation.js';
import { buildCity } from './city.js';
import { buildVillage } from './village.js';
import { buildBeach } from './beach.js';
import { Creatures } from './creatures.js';
import { Traffic } from './traffic.js';
import { Rain } from './rain.js';
import { setupUI } from './ui.js';

const params = new URLSearchParams(location.search);
const isMobile = /Android|iPhone|iPad|Mobile/i.test(navigator.userAgent) || Math.min(innerWidth, innerHeight) < 600;
const QUALITY = { low: { dpr: 0.75, seg: 160, refl: 0.25, shadow: 1024, fogSteps: 8, trees: 0.45, crowd: 0.5 },
  medium: { dpr: 1, seg: 224, refl: 0.4, shadow: 2048, fogSteps: 10, trees: 0.75, crowd: 0.8 },
  high: { dpr: 1.5, seg: 256, refl: 0.5, shadow: 2048, fogSteps: 14, trees: 1, crowd: 1 } };
const qName = params.get('q') || (isMobile ? 'low' : 'medium');
const Q = { ...(QUALITY[qName] || QUALITY.medium) };
if (params.has('dpr')) Q.dpr = +params.get('dpr');
const seed = parseInt(params.get('seed') || '1984', 10);

const app = { G, Q, qName, seed, state: { timeMode: 'live', hour: 12, doy: 172, speed: 60, weatherMode: 'live', labels: true, creatures: true, simUtc: Date.now() } };
window.__app = app;

// ---------- renderer ----------
const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, Q.dpr));
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.0;
document.getElementById('stage').appendChild(renderer.domElement);
app.renderer = renderer;

const scene = new THREE.Scene();
app.scene = scene;
const camera = new THREE.PerspectiveCamera(55, innerWidth / innerHeight, 0.5, 6000);
camera.layers.enable(1);
camera.position.set(260, 150, 420);
app.camera = camera;
const controls = new OrbitControls(camera, renderer.domElement);
controls.target.set(60, 10, 60);
controls.enableDamping = true; controls.dampingFactor = 0.06;
controls.maxPolarAngle = Math.PI * 0.49; controls.minDistance = 4; controls.maxDistance = 1100;
controls.autoRotate = !params.has('still'); controls.autoRotateSpeed = 0.25;
app.controls = controls;

// ---------- world ----------
const loadMsg = (t) => { const el = document.getElementById('loadmsg'); if (el) el.textContent = t; };
const W = createWorld(seed);
app.W = W;
const terrain = buildTerrain(W, Q.seg);
scene.add(terrain);
scene.add(buildSky());
const water = buildWater(W, Q.refl);
scene.add(water.sea, water.river);
for (let i = 0; i < 48; i++) lampUniform.value.push(new THREE.Vector3(0, -100, 0));

const hemi = new THREE.HemisphereLight(0xbfd8ff, 0x403020, 0.6);
scene.add(hemi);
const sun = new THREE.DirectionalLight(0xffffff, 3);
sun.castShadow = true;
sun.shadow.mapSize.set(Q.shadow, Q.shadow);
const sc = sun.shadow.camera; sc.left = -170; sc.right = 170; sc.top = 170; sc.bottom = -170; sc.near = 1; sc.far = 1200;
sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.4; sun.shadow.radius = 3;
scene.add(sun, sun.target);
app.sun = sun; app.hemi = hemi;

const city = buildCity(W, Q, seed, app);
scene.add(city.group);
const village = buildVillage(W, Q, seed, app);
scene.add(village.group);
const beach = buildBeach(W, Q, seed);
scene.add(beach.group);
const vegetation = buildVegetation(W, Q, seed, { footprints: [...city.footprints, ...village.footprints, ...beach.footprints], parks: city.parks, streetTrees: city.streetTrees, sand: beach.sand });
scene.add(vegetation.group);
// street lamps and lanterns light the ground at night
const lamps = [...village.lamps, ...beach.lamps, ...city.lamps].slice(0, 48);
lamps.forEach((l, i) => lampUniform.value[i].set(l[0], l[2] || 6, l[1]));
const traffic = new Traffic(W, Q, seed, city, app);
scene.add(traffic.group);
app.behaviour = await fetch('data/behaviour.json').then((r) => r.json()).catch(() => ({ species: [] }));
const creatures = new Creatures(W, Q, seed, app, { city, village, vegetation, traffic, beach });
scene.add(creatures.group);
const rain = new Rain();
scene.add(rain.mesh);
app.city = city; app.village = village; app.beach = beach; app.creatures = creatures; app.traffic = traffic;

// ---------- post-processing: scene -> fog -> bloom -> ACES output ----------
const dpr = renderer.getPixelRatio();
const sceneRT = new THREE.WebGLRenderTarget(innerWidth * dpr, innerHeight * dpr, { type: THREE.HalfFloatType });
sceneRT.depthTexture = new THREE.DepthTexture(innerWidth * dpr, innerHeight * dpr);
const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(innerWidth * dpr, innerHeight * dpr, { type: THREE.HalfFloatType }));
const fogPass = new ShaderPass(FogShader);
fogPass.uniforms.tColor.value = sceneRT.texture; fogPass.uniforms.tDepth.value = sceneRT.depthTexture;
fogPass.uniforms.uSteps.value = Q.fogSteps;
const bloom = new UnrealBloomPass(new THREE.Vector2(innerWidth / 2, innerHeight / 2), 0.55, 0.55, 0.92);
const output = new OutputPass();
composer.addPass(fogPass); composer.addPass(bloom); composer.addPass(output);
app.fogPass = fogPass; app.bloom = bloom;

addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
  const d = renderer.getPixelRatio();
  sceneRT.setSize(innerWidth * d, innerHeight * d); composer.setSize(innerWidth, innerHeight);
});

// ---------- effects switches ----------
app.fx = { noise: 1, normal: 1, rough: 1, ao: 1, shadows: 1, sss: 1, reflect: 1, caustics: 1, rim: 1, fog: 1, bloom: 1, aces: 1 };
app.setFx = (k, on) => {
  app.fx[k] = on ? 1 : 0;
  const v = on ? 1 : 0;
  ({ noise: () => G.uFxNoise.value = v, normal: () => { G.uFxNormal.value = v; city.setMaps(app.fx); },
     rough: () => { G.uFxRough.value = v; city.setMaps(app.fx); }, ao: () => G.uFxAO.value = v,
     sss: () => G.uFxSSS.value = v, reflect: () => G.uFxReflect.value = v, caustics: () => G.uFxCaustics.value = v,
     rim: () => G.uFxRim.value = v, fog: () => fogPass.uniforms.uEnabled.value = v, bloom: () => bloom.enabled = on,
     aces: () => { renderer.toneMapping = on ? THREE.ACESFilmicToneMapping : THREE.NoToneMapping; },
     shadows: () => { renderer.shadowMap.type = on ? THREE.PCFSoftShadowMap : THREE.BasicShadowMap; scene.traverse((o) => { if (o.material) [].concat(o.material).forEach((m) => m.needsUpdate = true); }); },
  })[k]();
};

// ---------- time, sun, season, weather ----------
fetchLive();
setInterval(fetchLive, 15 * 60 * 1000);
const tmp = new THREE.Vector3(), tmpC = new THREE.Color();
let lastSeasonDoy = -1, flash = 0, flashT = 5;
function simUtc(dt) {
  const s = app.state;
  if (s.timeMode === 'live') s.simUtc = Date.now();
  else if (s.timeMode === 'play') s.simUtc += dt * 1000 * s.speed;
  else s.simUtc = utcFromLocal(new Date().getUTCFullYear(), s.doy, s.hour);
  return s.simUtc;
}
function updateEnvironment(dt) {
  const utc = simUtc(dt);
  const loc = localParts(utc);
  app.local = loc;
  const sm = sunMoon(utc);
  app.sm = sm;
  const sd = new THREE.Vector3(...sm.sun.dir), md = new THREE.Vector3(...sm.moon.dir);
  G.uTrueSunDir.value.copy(sd); G.uMoonDir.value.copy(md); G.uMoonPhase.value = sm.moon.phase;
  const day = THREE.MathUtils.smoothstep(sd.y, -0.1, 0.12);
  G.uDay.value = day; G.uNight.value = 1 - day;
  const wx = currentWeather(loc, app.state.weatherMode);
  app.wx = wx;
  // season
  if (Math.abs(loc.doy - lastSeasonDoy) >= 1) {
    lastSeasonDoy = loc.doy;
    const S = seasonAt(loc.doy); app.season = S;
    G.uGrass.value.copy(S.grass); G.uFoliage.value.copy(S.fol); G.uAutumn.value = S.autumn; G.uBare.value = S.bare;
    G.uBlossom.value = S.blossom; G.uCrop.value.set(...S.crop); G.uSnowLine.value = S.snow; G.uFlow.value = S.flow;
  }
  // light: sun by day, moon by night
  const moonLight = Math.max(0, 0.5 - Math.abs(sm.moon.phase - 0.5)) * 2; // 0 new .. 1 full
  const useSun = sd.y > -0.05;
  const ldir = useSun ? sd : (md.y > 0 ? md : new THREE.Vector3(0.3, 0.8, 0.2).normalize());
  G.uSunDir.value.copy(ldir);
  const sunElev = Math.max(0, sd.y);
  const warm = THREE.MathUtils.clamp(1 - sunElev * 3.2, 0, 1);
  const cloudDim = 1 - wx.cloud * 0.65 - wx.dust * 0.4 - wx.rain * 0.2;
  let lightI, lc = tmpC;
  if (useSun) { lc.setRGB(1.0, 0.93 - warm * 0.38, 0.85 - warm * 0.6); lightI = 3.2 * THREE.MathUtils.smoothstep(sd.y, -0.05, 0.1) * cloudDim; }
  else { lc.setRGB(0.55, 0.65, 1.0); lightI = 0.08 + 0.32 * moonLight * Math.max(0, md.y) * (1 - wx.cloud * 0.8); }
  G.uSunColor.value.copy(lc); G.uSunI.value = lightI;
  sun.color.copy(lc); sun.intensity = lightI;
  // the shadow box follows what the camera looks at
  const tgt = controls.target;
  sun.target.position.set(Math.round(tgt.x / 8) * 8, 0, Math.round(tgt.z / 8) * 8);
  sun.position.copy(sun.target.position).addScaledVector(ldir, 500);
  sun.castShadow = lightI > 0.04;
  // sky light
  const skyTop = new THREE.Color().setRGB(0.35, 0.5, 0.85).multiplyScalar(0.15 + 0.85 * day).lerp(new THREE.Color(0.5, 0.5, 0.52).multiplyScalar(0.1 + 0.9 * day), wx.cloud * 0.7);
  if (!useSun) skyTop.setRGB(0.05, 0.07, 0.14).multiplyScalar(0.6 + moonLight);
  hemi.color.copy(skyTop); hemi.groundColor.setRGB(0.25, 0.2, 0.14).multiplyScalar(0.1 + 0.9 * day);
  hemi.intensity = 0.45 + 0.75 * day;
  G.uRimColor.value.copy(skyTop).multiplyScalar(day > 0.5 ? 0.6 : 1.1).lerp(new THREE.Color(1.0, 0.55, 0.3), warm * day * 0.6);
  // weather
  G.uCloud.value = wx.cloud; G.uDust.value = wx.dust; G.uRain.value = wx.rain;
  G.uWet.value += ((wx.rain > 0.05 ? 1 : 0) - G.uWet.value) * Math.min(1, dt * 0.05 + (app.state.timeMode !== 'live' ? 0.02 : 0));
  const wr = THREE.MathUtils.degToRad(wx.windDir + 180); // wind blows toward
  G.uWind.value.set(Math.sin(wr), -Math.cos(wr), THREE.MathUtils.clamp(0.15 + wx.wind / 14, 0.1, 1.3));
  // fog: haze in clean air, thick for fog, dust and rain
  const fu = fogPass.uniforms;
  fu.uDensity.value = 0.0011 + wx.fog * 0.009 + wx.dust * 0.008 + wx.rain * 0.003 + wx.cloud * 0.0006;
  fu.uFalloff.value = 0.02 + (1 - wx.fog) * 0.02;
  const fogCol = new THREE.Color(0.55, 0.62, 0.72).multiplyScalar(0.03 + 0.55 * day * cloudDim + 0.02);
  fogCol.lerp(new THREE.Color(0.9, 0.55, 0.35).multiplyScalar(0.4), warm * day * 0.5);
  fogCol.lerp(new THREE.Color(0.62, 0.48, 0.32).multiplyScalar(0.15 + 0.6 * day), wx.dust);
  fu.uFogColor.value.copy(fogCol);
  fu.uLightCol.value.copy(lc).multiplyScalar(lightI * 0.12);
  // night lights
  const nightF = 1 - THREE.MathUtils.smoothstep(sd.y, -0.06, 0.08);
  G.uLampGlow.value = nightF * (1 + 0.4 * wx.fog);
  city.setNight(nightF, loc.hour); village.setNight(nightF); beach.setNight(nightF);
  // lightning
  if (wx.thunder) { flashT -= dt; if (flashT < 0) { flash = 1; flashT = 3 + Math.random() * 9; } }
  flash = Math.max(0, flash - dt * 4);
  const skyMesh = scene.getObjectByName('sky');
  skyMesh.material.uniforms.uFlash.value = flash * (Math.random() > 0.3 ? 1 : 0.2);
  hemi.intensity += flash * 2;
  rain.update(dt, camera, wx, G.uWind.value);
  renderer.toneMappingExposure = 1.0 + nightF * 0.25;
}

// ---------- loop ----------
const clock = new THREE.Clock();
let fpsAcc = 0, fpsN = 0; app.fps = 0;
function frame() {
  const dt = Math.min(clock.getDelta(), 0.1);
  G.uTime.value += dt;
  updateEnvironment(dt);
  controls.update(dt);
  if (app.follow) app.follow(dt);
  vegetation.update?.(dt);
  city.update(dt, app);
  traffic.update(dt, app);
  if (app.state.creatures) creatures.update(dt, app);
  app.ui?.update(dt);
  // render scene to HDR target with depth, then fog, bloom and ACES output
  renderer.setRenderTarget(sceneRT);
  renderer.render(scene, camera);
  renderer.setRenderTarget(null);
  const fu = fogPass.uniforms;
  fu.uProjInv.value.copy(camera.projectionMatrixInverse); fu.uViewInv.value.copy(camera.matrixWorld); fu.uCam.value.copy(camera.position);
  composer.render(dt);
  fpsAcc += dt; fpsN++; if (fpsAcc > 1) { app.fps = fpsN / fpsAcc; fpsAcc = 0; fpsN = 0; }
  requestAnimationFrame(frame);
}
setupUI(app);
if (params.has('clean')) document.body.classList.add('clean');
document.body.classList.add('ready');
requestAnimationFrame(frame);
