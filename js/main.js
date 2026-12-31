import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { FXAAShader } from 'three/addons/shaders/FXAAShader.js';
import { G } from './globals.js';
import { createWorld, buildTerrain, buildWorldTerrain, lampUniform, BASE, AIRPORT, SIZE } from './world.js';
import { createWorldMap } from './worldmap.js';
import { buildAirport } from './airport.js';
import { buildNewLand } from './newland.js';
import { buildFoodCarts } from './foodcarts.js';
import { loadPeople } from './people.js';
import { buildCampusBus } from './campusbus.js';
import { buildOffices } from './offices.js';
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
import { buildSeafront } from './seafront.js';
import { buildQuayWall } from './quaywall.js';
import { buildMinimap } from './minimap.js';
import { planProps, loadProps } from './props.js';
import { planRailway, buildRailway, raiseRoadsAtCrossings } from './railway.js';
import { buildCrossings } from './crossings.js';
import { buildFleet } from './fleet.js';
import { loadKit, bakePlacements } from './kit.js';
import { Creatures } from './creatures.js';
import { Traffic } from './traffic.js';
import { Rain } from './rain.js';
import { setupUI } from './ui.js';
import { setupSaved } from './saved.js';
import { buildBase } from './base.js';
import { buildPassengers } from './passengers.js';
import { buildIslands, SETTINGS as ISLAND_SET } from './islands.js';
import { buildKarachi } from './karachi.js';
import { buildHighways } from './highways.js';
import { setupView } from './view.js';
import { makeCuller } from './cull.js';
const culler = makeCuller();
import { buildSigns } from './signs.js';
import { buildCollision, Crowd } from './physics.js';
import { buildFarmsteads } from './farmsteads.js';
import { isAsleep } from './behaviours/human_common.js';
import { buildGrass } from './grass.js';

const params = new URLSearchParams(location.search);
const isMobile = /Android|iPhone|iPad|Mobile/i.test(navigator.userAgent) || Math.min(innerWidth, innerHeight) < 600;
// world density by quality; render resolution adapts on its own in auto mode
const QUALITY = { low: { dpr: 0.6, seg: 160, refl: 0.22, shadow: 1024, fogSteps: 7, trees: 0.45, crowd: 0.5, reflEvery: 2 },
  medium: { dpr: 0.85, seg: 224, refl: 0.3, shadow: 1536, fogSteps: 9, trees: 0.75, crowd: 0.8, reflEvery: 2 },
  high: { dpr: 1.25, seg: 256, refl: 0.45, shadow: 2048, fogSteps: 12, trees: 1, crowd: 1, reflEvery: 1 } };
const qParam = params.get('q') || 'auto';
const qName = qParam === 'auto' ? (isMobile ? 'low' : 'medium') : qParam;
const Q = { ...(QUALITY[qName] || QUALITY.medium) };
Q.auto = qParam === 'auto';
if (params.has('dpr')) { Q.dpr = +params.get('dpr'); Q.auto = false; }
Q.maxScale = Math.min(devicePixelRatio, isMobile ? 1.25 : 1.5);
const seed = parseInt(params.get('seed') || '1984', 10);

const app = { G, Q, qName: qParam, seed, state: { timeMode: 'live', hour: 12, doy: 172, speed: 60, weatherMode: 'live', labels: true, creatures: true, simUtc: Date.now() } };
window.__app = app; app.THREE = THREE; // for tests and the console

// ---------- renderer ----------
const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, Q.dpr));
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.shadowMap.autoUpdate = false; // shadows are redrawn every second frame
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
controls.autoRotate = false; controls.autoRotateSpeed = 0.25; // the camera only moves by itself when following a creature
app.controls = controls;

// ---------- world ----------
const loadMsg = (t) => { const el = document.getElementById('loadmsg'); if (el) el.textContent = t; };
// real elevation for the mountains and the desert (data/real, from the Fetch map data action)
const loadDem = async (n) => {
  try { const [m, b] = await Promise.all([fetch(`data/real/dem_${n}.json`).then((r) => r.json()), fetch(`data/real/dem_${n}.bin`).then((r) => r.arrayBuffer())]); return { ...m, data: new Uint16Array(b) }; }
  catch { return null; }
};
const realDem = params.has('procedural') ? {} : Object.fromEntries(await Promise.all(['kalam', 'kumrat', 'cholistan'].map(async (n) => [n, await loadDem(n)])));
// the land is shaped like Pakistan (world.js PAK): its real outline, from Natural Earth (public domain)
const pakOutline = await fetch('data/real/pakistan_outline.json').then((r) => (r.ok ? r.json() : null)).catch(() => null);
// ?big lays the places out over the whole country (js/worldmap.js); otherwise the land at 1.25 m a km
const BIG = !params.has('small') && !!pakOutline; // ?small: the earlier layout (the land at 1.25 m a km round the places)
if (!BIG) realDem.pakistan = pakOutline;
const W = createWorld(seed, realDem);
app.W = W;
if (BIG) buildTerrain(W, Q.seg, true); // the designed world's height lookups
const WW = BIG ? createWorldMap(W, pakOutline, seed) : null; app.WW = WW;
app.Wv0 = BIG ? Object.assign(Object.create(W), { h: (x, z) => WW.h(x, z), land: (x, z) => WW.land(x, z), height: (x, z) => WW.height(x, z), riverInfo: (x, z) => WW.riverInfo(x, z) }) : W; // the ground where things are drawn
const Hh = (x, z) => (BIG ? WW.h(x, z) : W.h(x, z)), Lh = (x, z) => (BIG ? WW.land(x, z) : W.land(x, z)); app.Hh = Hh; // heights where the camera is (world)
const terrain = BIG ? buildWorldTerrain(W, WW, SIZE / Q.seg) : buildTerrain(W, Q.seg);
scene.add(terrain);
const skyMesh = buildSky(); scene.add(skyMesh);
const water = buildWater(W, Q.refl, WW);
scene.add(water.sea, water.river);
for (let i = 0; i < 48; i++) lampUniform.value.push(new THREE.Vector3(0, -100, 0));

const hemi = new THREE.HemisphereLight(0xbfd8ff, 0x403020, 0.6);
scene.add(hemi);
const sun = new THREE.DirectionalLight(0xffffff, 3);
sun.castShadow = true;
sun.shadow.mapSize.set(Q.shadow, Q.shadow);
const sc = sun.shadow.camera; sc.left = -120; sc.right = 120; sc.top = 120; sc.bottom = -120; sc.near = 1; sc.far = 1200; // a tighter box round the view: sharper shadows, fewer objects drawn into the map
sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.4;
scene.add(sun, sun.target);
app.sun = sun; app.hemi = hemi;

// a real piece of Peshawar from OpenStreetMap (data/real, fetched by the repo's Fetch map data action);
// ?procedural uses the made-up street grid instead
const osmPeshawar = params.has('procedural') ? null : await fetch('data/real/osm_peshawar.json').then((r) => (r.ok ? r.json() : null)).catch(() => null);
const osmGwadar = osmPeshawar ? await fetch('data/real/osm_gwadar.json').then((r) => (r.ok ? r.json() : null)).catch(() => null) : null;
const osmEdu = osmPeshawar ? await fetch('data/real/osm_education.json').then((r) => (r.ok ? r.json() : null)).catch(() => null) : null; // the university area (world.js EDU)
const city = buildCity(W, Q, seed, app, { osm: osmPeshawar, gwadar: osmGwadar, edu: osmEdu });
if (osmPeshawar) { const el = document.getElementById('osmcredit'); if (el) el.innerHTML = 'Map data &copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap contributors</a>'; }
scene.add(city.group);
const osmJhagra = params.has('procedural') ? null : await fetch('data/real/osm_jhagra.json').then((r) => (r.ok ? r.json() : null)).catch(() => null);
const village = buildVillage(W, Q, seed, app, osmJhagra);
for (const n of ['solarPanels', 'roofTanks']) { const im = village.group.getObjectByName(n); if (im) culler.add(im, 260); } // small roof things drawn only near the camera
scene.add(village.group);
// Blender-made buildings load in the background; the simple ones show until then
loadKit('assets/city_kit.glb').then((k) => { k.bake = (p) => bakePlacements(k, p); app.kitTris = city.useKit(k) + (village.useKit ? village.useKit(k) : 0); })
  .catch((e) => console.warn('City kit not loaded, keeping simple buildings:', e.message));
const beach = buildBeach(W, Q, seed);
scene.add(beach.group);
const seafront = buildSeafront(W, Q, seed, city.G0);
scene.add(seafront.group); app.seafront = seafront;
const quay = buildQuayWall(W, city.G0); scene.add(quay.group); seafront.colliders.push(...quay.colliders);
// the new land north-east of the city: its roads join the others, so traffic drives out there too
const foodCarts = buildFoodCarts(W, city, village); scene.add(foodCarts.group); app.foodCarts = foodCarts; // Imaad's food carts on city corners and in the village bazaar
const newland = buildNewLand(W, app); scene.add(newland.group); app.newland = newland; (app.outerRoads || (app.outerRoads = [])).push(...newland.roads);
const offices = buildOffices(W); scene.add(offices.group); app.offices = offices; // small offices on the new land (js/offices.js)
const campusBus = buildCampusBus(W); scene.add(campusBus.mesh); app.campusBus = campusBus; // the school campus bus (js/campusbus.js)
// trees stay off the roads between the city and the village too
const roadFoot = [...newland.footprints, ...offices.footprints]; for (const R of app.outerRoads || []) for (let k = 0; k < R.length; k += 2) roadFoot.push([R[k][0], R[k][2], 5.5, 5.5]);
// Imaad's toy-train railway: a wandering loop; its line is known now so nothing is built on it
// in the country layout the line runs right round Pakistan through four stations (world metres): the
// port station at Karachi, the city station at Lahore, the mountain station in KPK, the desert station in
// Balochistan, by way of real towns on the way (as lon, lat)
const RAIL_BIG = BIG ? (() => {
  const P = (lo, la) => WW.pakXZ(lo, la), K = WW.clusterById || null;
  const kpk = WW.CLUSTERS.find((c) => c.id === 'kpk').T;
  const way = [P(67.08, 24.98), P(67.55, 25.15), P(68.37, 25.42), P(68.6, 26.5), P(68.86, 27.65), P(69.6, 28.1), P(70.3, 28.45), P(71.0, 28.95), P(71.6, 29.45), P(71.5, 30.15), P(72.3, 30.5), P(73.1, 30.7), P(73.7, 31.1),
    [40, 232], [86, 196], [86, 140], [85, 60], [84, -8], [84, -52], [108, -86], [150, -80], [205, -92], [228, -128], [180, -160], [120, -148], [60, -160], [-150, -420], [-380, -720], P(73.05, 33.55), P(72.4, 33.78), [-60 + kpk[0] + 120, -172 + kpk[1] + 60], [-60 + kpk[0], -172 + kpk[1]], [-60 + kpk[0] - 150, -172 + kpk[1] + 260],
    P(71.2, 33.2), P(70.9, 31.9), P(70.1, 31.55), P(69.45, 31.35), P(68.4, 30.7), P(67.1, 30.15), P(66.4, 29.4), P(65.9, 28.9), P(65.3, 28.5), P(65.6, 28.0), P(66.6, 27.75), P(66.5, 27.0), P(66.3, 26.2), P(66.7, 25.5), P(66.95, 25.1)];
  const stations = [{ name: 'Port station', x: way[0][0], z: way[0][1] }, { name: 'City station', x: 150, z: -80 }, { name: 'Mountain station', x: -60 + kpk[0], z: -172 + kpk[1] }, { name: 'Desert station', x: P(65.3, 28.5)[0], z: P(65.3, 28.5)[1] }];
  return { way, stations };
})() : null;
const designRail = BIG ? planRailway(W, app.outerRoads || []) : null; // (the design layout's own loop: people, animals, trees and buildings still keep off it there)
const rail = BIG ? planRailway(app.Wv0, app.outerRoads || [], { ...RAIL_BIG, roadOk: (q) => WW.clusterOfDesign(q[0], q[2])?.id === 'punjab', pointOk: (p) => { const c = WW.CLUSTERS[0].w; return p.x > c[0] - 20 && p.x < c[1] + 20 && p.z > c[2] - 20 && p.z < c[3] + 20; } }) : planRailway(W, app.outerRoads || []); app.rail = rail;
{ const ramps = raiseRoadsAtCrossings(rail, app.outerRoads || [], app.outerRoadMeshes || [], W); if (ramps) scene.add(ramps); } roadFoot.push(...(BIG ? designRail.foot : rail.foot));
// the military base in the desert, mostly underground (Imaad's base, turret and tank)
if (BIG) { // the islands out in the country's seas (world metres): the city and palm islands off the coast between Gwadar and Karachi, the mountain island far out to the west, the icebergs north of the Karakoram
  const K = ISLAND_SET; K.PALM[0][0] = -6000; K.PALM[0][1] = 4870; K.PALM[1][0] = -4900; K.PALM[1][1] = 4980; K.PALM[2][0] = -4600; K.PALM[2][1] = 5450;
  K.CITY[0] = -5600; K.CITY[1] = 5230; K.MOUNTAIN[0] = -8750; K.MOUNTAIN[1] = 4650;
  [[-700, -4000], [-200, -4150], [300, -3990], [800, -4100], [1300, -3870]].forEach(([x, z], i) => { K.ICEBERGS[i][0] = x; K.ICEBERGS[i][1] = z; });
}
const islands = buildIslands(); scene.add(islands.group); app.islands = islands; // Imaad's islands far out at sea
islands.ready.then(() => { if (app.view) app.view.ceiling = Math.max(app.view.ceiling, islands.peak() + 70); }); // the drone can rise over the mountain island's peaks
const base = buildBase(W); scene.add(base.group); app.base = base; roadFoot.push([BASE.x, BASE.z, 2.6 * 15, 2.2 * 15]);
const airport = buildAirport(W); scene.add(airport.group); app.airport = airport; roadFoot.push([AIRPORT.x, AIRPORT.z, AIRPORT.hw + 1, AIRPORT.hd + 2]); // Imaad's airfield and planes
// farmsteads up the river, with the farm animals in fenced pens
const farms = buildFarmsteads(W, seed, [...city.footprints.filter((f) => f[4] !== -1), ...village.footprints, ...roadFoot]);
scene.add(farms.group); app.farms = farms; roadFoot.push(...farms.footprints);
// OpenSCAD props and the map's facilities: placed now (so collisions know them), drawn once loaded
const modelInfo = await fetch('models/models.json').then((r) => (r.ok ? r.json() : {})).catch(() => ({}));
const props = params.has('noprops') ? [] : planProps(W, seed, { village, city, sizes: modelInfo, avoid: [...city.footprints.filter((f) => f[4] !== -1), ...village.footprints, ...(village.laneFoot || []), ...beach.footprints, ...seafront.footprints, ...roadFoot] });
const propFoot = props.filter((p) => !p.osm).map((p) => [p.x, p.z, Math.max(p.hw, p.hd) + 1, Math.max(p.hw, p.hd) + 1]);
const propLoad = loadProps(props, W, city.G0); scene.add(propLoad.group);
propLoad.done.then((g) => {
  app.propTris = g.userData.tris; app.propCount = props.length;
  for (const im of g.children) culler.add(im, 420); // props: only the copies in view and within reach are drawn
  setTimeout(() => app.retakeMap(), 1500); // the minimap's picture, once the models are in
  const geos = g.userData.geos || {}, mat = g.userData.mat;
  if (!mat) return;
  // the railway and the train, ships, boats, dolphins and helicopters, and Imaad's trees
  app.railway = buildRailway(rail, BIG ? app.Wv0 : W, geos, mat); scene.add(app.railway.group);
  app.crossings = buildCrossings(rail, app.railway); scene.add(app.crossings.group);
  app.passengers = buildPassengers(rail, app.railway); scene.add(app.passengers.group); // people waiting on the platforms
  app.fleet = buildFleet(W, geos, mat, { city, beach, props, seed, rail, hospitalPad: newland.hospitalPad }); scene.add(app.fleet.group);
  if (BIG) { app.karachi = buildKarachi(WW, app.fleet, WW.CLUSTERS.find((c) => c.id === 'gwadar').T); scene.add(app.karachi.group); app.highways = buildHighways(WW, rail); scene.add(app.highways.group); } // the port at Karachi and the cargo run Gwadar - Karachi
  if (geos.cargo_ship) for (const m of city.oldShips || []) m.visible = false;
  app.scadTrees = vegetation.useScad(geos);
});
app.props = props;
const vegetation = buildVegetation(W, Q, seed, { footprints: [...city.footprints, ...village.footprints, ...(village.laneFoot || []), ...beach.footprints, ...seafront.footprints, ...roadFoot, ...propFoot], parks: city.parks, belt: seafront.trees, streetTrees: city.streetTrees, sand: beach.sand, shade: farms.shade });
scene.add(vegetation.group); app.vegetation = vegetation;
// street lamps and lanterns light the ground at night
const lamps = [...village.lamps, ...beach.lamps, ...city.lamps].slice(0, 48);
lamps.forEach((l, i) => lampUniform.value[i].set(l[0], l[2] || 6, l[1]));
const traffic = new Traffic(W, Q, seed, city, app);
scene.add(traffic.group);
app.behaviour = await fetch('data/behaviour.json').then((r) => r.json()).catch(() => ({ species: [] }));
app.peopleData = params.has('oldpeople') ? null : await loadPeople().catch(() => null); // Imaad's six people models (js/people.js)
const creatures = new Creatures(W, Q, seed, app, { city, village, vegetation, traffic, beach, farms });
scene.add(creatures.group);
const rain = new Rain();
scene.add(rain.mesh);
app.city = city; app.village = village; app.beach = beach;
// place names on signboards in the world
const signs = buildSigns(W, [...city.labels, ...village.labels, ...beach.labels, ...seafront.labels,
  ...rail.stations.map((st) => ({ name: st.name, x: st.signX, y: 0, z: st.signZ, kind: 'transport', yaw: st.signYaw, fixed: true, y: st.signY })),
  { name: 'River', x: 30, y: 0, z: -20, kind: 'nature' }, { name: 'Forest', x: -200, y: 0, z: 30, kind: 'nature' },
  { name: 'Mountains', x: -60, y: 0, z: -170, kind: 'nature' }, { name: 'Valley', x: -300, y: 0, z: -20, kind: 'nature' }, { name: 'Desert', x: -230, y: 0, z: 130, kind: 'nature' }],
  [...city.footprints, ...village.footprints, ...beach.footprints, ...roadFoot]);
scene.add(signs.group); app.signs = signs;
// collisions: buildings, walls, trees, posts and props block walkers, birds and the camera
const tCol = performance.now();
// (in the country layout the line runs in world metres, and people and animals walk in their design layout:
// only the stretch inside Punjab, where the two are the same, fences them off)
const railForWalkers = !BIG ? rail : (() => { const inP = (p) => WW.clusterOfDesign(p.x, p.z)?.id === 'punjab', far = { x: 1e5, z: 1e5 };
  return { ...rail, pts: rail.pts.map((p) => (inP(p) ? p : far)), stations: rail.stations.filter((st) => inP(st)) }; })();
const collision = buildCollision({ city, village, beach, seafront, signs, vegetation, props, rail: BIG ? designRail : rail, farms, base });
creatures.setCollision(collision, new Crowd());
app.collision = collision; const camLast = camera.position.clone();
{ const n0 = base.colliders.length; base.ready.then(() => { for (const c of base.colliders.slice(n0)) collision.addBox(c[0], c[1], c[2], c[3], c[4]); }); } // the base's models block walkers once they load
for (const c of offices.colliders) collision.addBox(c[0], c[1], c[2], c[3], c[4]); // the small offices
newland.ready.then(() => { for (const c of newland.colliders) collision.addBox(c[0], c[1], c[2], c[3], c[4]); }); // the new land's buildings block walkers and the drone
for (const c of airport.colliders) collision.addBox(c[0], c[1], c[2], c[3], c[4]); { const n0 = airport.colliders.length; airport.ready.then(() => { for (const c of airport.colliders.slice(n0)) collision.addBox(c[0], c[1], c[2], c[3], c[4]); }); } // the airfield's fence and buildings
// instanced grass and crops round the camera
const grass = params.has('nograss') ? null : buildGrass(W, Q, app, collision); if (grass) { scene.add(grass.group); grass.group.traverse((o) => o.layers.set(1)); } app.grass = grass; /* grass is left out of the water's mirror image (a whole second drawing of it) */ app.colMs = Math.round(performance.now() - tCol); app.creatures = creatures; app.traffic = traffic;

// ---------- post-processing: scene -> half-res volumetric fog -> bloom -> ACES output ----------
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { FogComposite } from './fog.js';
const sceneRT = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType });
sceneRT.depthTexture = new THREE.DepthTexture(4, 4);
const fogRT = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType });
const fogMat = new THREE.ShaderMaterial(FogShader); fogMat.uniforms = FogShader.uniforms;
const fogQuad = new FullScreenQuad(fogMat);
const fu = FogShader.uniforms;
fu.tColor.value = sceneRT.texture; fu.tDepth.value = sceneRT.depthTexture; fu.uSteps.value = Q.fogSteps;
const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType }));
const fogPass = new ShaderPass(FogComposite);
fogPass.uniforms.tColor.value = sceneRT.texture; fogPass.uniforms.tFog.value = fogRT.texture;
fogPass.uniforms.uEnabled = fu.uEnabled; // the switch lives on the march shader
const bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.4, 0.5, 0.94); // gentler glow round lamps and windows
const output = new OutputPass();
composer.addPass(fogPass); composer.addPass(bloom); composer.addPass(output);
// edge smoothing (FXAA) after tone mapping, so stepped edges on walls and roofs stay smooth even at a lowered render scale
const fxaa = new ShaderPass(FXAAShader); composer.addPass(fxaa);
app.fogPass = { uniforms: fu }; app.bloom = bloom;
let scale = Q.dpr;
function applySize() {
  renderer.setPixelRatio(scale);
  renderer.setSize(innerWidth, innerHeight);
  const w = Math.max(2, Math.floor(innerWidth * scale)), h = Math.max(2, Math.floor(innerHeight * scale));
  sceneRT.setSize(w, h); fogRT.setSize(Math.ceil(w / 2), Math.ceil(h / 2));
  composer.setPixelRatio(scale); composer.setSize(innerWidth, innerHeight);
  bloom.resolution.set(w / 3, h / 3);
  fxaa.material.uniforms.resolution.value.set(1 / w, 1 / h);
  app.renderScale = scale;
}
applySize();
addEventListener('resize', () => { camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); applySize(); });
// auto quality: when frames are slow, turn the costly effects down one step at a time, and only
// then lower the render resolution (never below 0.75, so edges stay sharp); step back up when
// there is room. Steps change after the frame rate has been out of range for three checks (6 s).
const SHADOW_EVERY = { v: 2 };
const STEPS = [
  { name: 'full', on: () => {} },
  { name: 'slower mirror and shadow updates', on: (u) => { Q.reflEvery = u ? QUALITY[qName].reflEvery : 4; SHADOW_EVERY.v = u ? 2 : 4; } },
  { name: 'no grass', on: (u) => { if (grass) grass.group.visible = !!u; } },
  { name: 'no water mirror', on: (u) => { mirrorOff = !u; G.uFxReflect.value = u ? app.fx.reflect : 0; } },
  { name: 'light fog, no glow', on: (u) => { fu.uSteps.value = u ? Q.fogSteps : Math.max(4, Math.round(Q.fogSteps / 2)); bloom.enabled = u ? !!app.fx.bloom : false; } },
  { name: 'no fog', on: (u) => { fu.uEnabled.value = u ? app.fx.fog : 0; } },
  { name: 'smaller shadows', on: (u) => { const n = u ? Q.shadow : 1024; if (sun.shadow.mapSize.x !== n) { sun.shadow.mapSize.set(n, n); if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; } } } },
];
let mirrorOff = false, qStep = 0;
let autoT = 0, autoFrames = 0, autoLow = 0, autoHigh = 0, autoCool = 0;
const MIN_SCALE = 0.75;
function setStep(n) { while (qStep < n) { qStep++; STEPS[qStep].on(false); } while (qStep > n) { STEPS[qStep].on(true); qStep--; } app.qStep = qStep; app.qStepName = STEPS[qStep].name; }
app.setStep = setStep;
// stats line: add ?stats=1 to the address, or press I
app.showStats = params.has('stats');
addEventListener('keydown', (e) => { if ((e.key === 'i' || e.key === 'I') && !/INPUT|SELECT|TEXTAREA/.test(document.activeElement?.tagName || '')) { app.showStats = !app.showStats; document.body.classList.toggle('stats', app.showStats); } });
if (app.showStats) document.body.classList.add('stats'); app.qStep = 0; app.qStepName = 'full';
function autoQuality(dt) {
  if (!Q.auto) return;
  autoT += dt; autoFrames++;
  if (autoT < 2) return;
  const fps = autoFrames / autoT; autoT = 0; autoFrames = 0;
  autoLow = fps < 40 ? autoLow + 1 : 0; autoHigh = fps > 57 ? autoHigh + 1 : 0; autoCool -= 2;
  if (autoCool > 0) return;
  if (autoLow >= 3) { // effects first, then resolution
    if (qStep < STEPS.length - 1) setStep(qStep + (fps < 22 && qStep < STEPS.length - 2 ? 2 : 1));
    else if (scale > MIN_SCALE + 0.01) { scale = Math.max(MIN_SCALE, scale - 0.08); applySize(); }
    autoLow = autoHigh = 0; autoCool = 6;
  } else if (autoHigh >= 4) { // resolution first, then effects back
    if (scale < Q.dpr - 0.01) { scale = Math.min(Q.dpr, scale + 0.05); applySize(); }
    else if (qStep > 0) setStep(qStep - 1);
    else if (scale < Q.maxScale - 0.01) { scale = Math.min(Q.maxScale, scale + 0.05); applySize(); }
    autoLow = autoHigh = 0; autoCool = 14;
  }
}
// the graphics chip in use, so a slow machine can be told apart from slow code
app.gpu = (() => { try { const gl = renderer.getContext(), x = gl.getExtension('WEBGL_debug_renderer_info'); return (x ? gl.getParameter(x.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER)) || ''; } catch (e) { return ''; } })()
  .replace(/^ANGLE \((.*)\)$/, '$1').replace(/,? ?(Direct3D|D3D)11.*$/i, '').replace(/ \(0x[0-9A-F]+\)/gi, '').slice(0, 60);
app.setScale = (v) => { scale = v; applySize(); };

// ---------- effects switches ----------
app.fx = { noise: 1, normal: 1, rough: 1, ao: 1, shadows: 1, sss: 1, reflect: 1, caustics: 1, fog: 1, bloom: 1, aces: 1 };
app.setFx = (k, on) => {
  app.fx[k] = on ? 1 : 0;
  const v = on ? 1 : 0;
  ({ noise: () => G.uFxNoise.value = v, normal: () => { G.uFxNormal.value = v; city.setMaps(app.fx); },
     rough: () => { G.uFxRough.value = v; city.setMaps(app.fx); }, ao: () => G.uFxAO.value = v,
     sss: () => G.uFxSSS.value = v, reflect: () => G.uFxReflect.value = v, caustics: () => G.uFxCaustics.value = v,
     fog: () => fu.uEnabled.value = v, bloom: () => bloom.enabled = on,
     aces: () => { renderer.toneMapping = on ? THREE.ACESFilmicToneMapping : THREE.NoToneMapping; },
     shadows: () => { renderer.shadowMap.type = on ? THREE.PCFShadowMap : THREE.BasicShadowMap; scene.traverse((o) => { if (o.material) [].concat(o.material).forEach((m) => m.needsUpdate = true); }); },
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
// Village windows: a house is lit while someone who lives there is indoors and awake. Houses with
// nobody of their own among the people on the map keep the usual hours of a village home: lit from
// dusk to a bedtime between 20:30 and 23:00, and for a while after waking before dawn.
let residents = null;
function villageLights(hour) {
  const H = village.houses, ppl = creatures.species?.human?.agents || [];
  if (!residents) {
    residents = H.map(() => []);
    for (const a of ppl) { const d = a.door || a.home; if (!d) continue; let bi = -1, bd = 4; H.forEach((h, i) => { const q = Math.hypot(h.door[0] - d[0], h.door[1] - d[1]); if (q < bd) { bd = q; bi = i; } }); if (bi >= 0) residents[bi].push(a); }
  }
  const on = new Float32Array(H.length), frac = (x) => x - Math.floor(x);
  H.forEach((h, i) => {
    const R = residents[i];
    if (R.length) { const inside = R.filter((a) => a.hidden > 0.5); on[i] = inside.some((a) => !isAsleep(a, hour)) ? 1 : 0; return; }
    const k = frac(Math.sin(i * 12.9898) * 43758.5453), bed = 20.5 + 2.5 * k, wake = 5.6 + 1.4 * frac(k * 7.3);
    on[i] = k < 0.12 ? 0 : (hour >= 16.5 && hour < bed) || (hour >= wake && hour < wake + 1.2) ? 1 : 0;
  });
  village.setHouseLights(on); app.villageLit = on.reduce((s, v) => s + v, 0);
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
  else { lc.setRGB(0.6, 0.7, 1.0); lightI = 0.22 + 0.75 * moonLight * Math.max(0.2, md.y) * (1 - wx.cloud * 0.6); } // moonlight bright enough for shapes to read
  G.uSunColor.value.copy(lc); G.uSunI.value = lightI;
  sun.color.copy(lc); sun.intensity = lightI;
  // the shadow box follows what the camera looks at
  const tgt = controls.target;
  sun.target.position.set(Math.round(tgt.x / 8) * 8, 0, Math.round(tgt.z / 8) * 8);
  sun.position.copy(sun.target.position).addScaledVector(ldir, 500);
  // low sun: shadows fade out before sunset (long, thin shadows striped the ground), and the bias
  // grows as the light grazes the surface; the shadow pass is skipped once they are gone
  const shF = useSun ? THREE.MathUtils.smoothstep(sd.y, 0.06, 0.22) : 0.5;
  sun.shadow.intensity = shF; sun.shadow.bias = -0.0006 - 0.0025 * (1 - THREE.MathUtils.smoothstep(sd.y, 0.1, 0.5));
  sun.shadow.normalBias = 0.4 + 0.8 * (1 - THREE.MathUtils.smoothstep(sd.y, 0.1, 0.5));
  sun.castShadow = lightI > 0.04 && shF > 0.02;
  // sky light
  // dusk: the sky keeps lighting the ground for about half an hour after sunset, so the floor of the
  // sky light is raised while the sun is near the horizon
  const dusk = useSun ? 1 - THREE.MathUtils.smoothstep(sd.y, 0.02, 0.25) : 0;
  const skyTop = new THREE.Color().setRGB(0.35, 0.5, 0.85).multiplyScalar(0.15 + 0.85 * day + 0.3 * dusk).lerp(new THREE.Color(0.5, 0.5, 0.52).multiplyScalar(0.1 + 0.9 * day), wx.cloud * 0.7);
  if (!useSun) skyTop.setRGB(0.11, 0.14, 0.24).multiplyScalar(0.85 + 0.6 * moonLight);
  // by day the pavements and walls bounce light into narrow streets, so shaded walls and doorways are not black
  hemi.color.copy(skyTop); hemi.groundColor.setRGB(0.4, 0.35, 0.28).multiplyScalar(0.1 + 0.9 * day);
  hemi.intensity = useSun ? 0.45 + 0.95 * day + 0.55 * dusk : 1.0;
  if (dusk > 0) hemi.color.lerp(new THREE.Color(0.62, 0.55, 0.62), dusk * 0.35);
  // weather
  G.uCloud.value = wx.cloud; G.uDust.value = wx.dust; G.uRain.value = wx.rain;
  G.uWet.value += ((wx.rain > 0.05 ? 1 : 0) - G.uWet.value) * Math.min(1, dt * 0.05 + (app.state.timeMode !== 'live' ? 0.02 : 0));
  const wr = THREE.MathUtils.degToRad(wx.windDir + 180); // wind blows toward
  G.uWind.value.set(Math.sin(wr), -Math.cos(wr), THREE.MathUtils.clamp(0.15 + wx.wind / 14, 0.1, 1.3));
  // fog: haze in clean air, thick for fog, dust and rain
  const fu = FogShader.uniforms;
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
  app.hour = loc.hour; // read by the crane and the helicopter, which rest from 20:00 to 06:00
  city.setNight(nightF, loc.hour); village.setNight(nightF, loc.hour); farms.setNight(nightF);
  if (!(app.litT > performance.now() - 2000)) { app.litT = performance.now(); try { villageLights(loc.hour); } catch (e) { /* the people are not made yet */ } } beach.setNight(nightF); seafront.setNight(nightF); signs.setNight(nightF);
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
let fpsAcc = 0, fpsN = 0, frameN = 0; app.fps = 0;
// The minimap's picture: the world itself seen from straight above at midday, in clear weather,
// without the sky, rain or creatures, drawn once the models are in (and again when asked)
let mapShot = 0;
app.retakeMap = () => { mapShot = 1; };
function captureMap() {
  const s = app.state, keep = { timeMode: s.timeMode, doy: s.doy, hour: s.hour, simUtc: s.simUtc, weatherMode: s.weatherMode };
  Object.assign(s, { timeMode: 'custom', doy: 172, hour: 12, weatherMode: 'clear' }); updateEnvironment(0);
  // the sea and river are left out (their mirror would show the sky) and painted in flat instead
  const hide = [skyMesh, rain.mesh, creatures.group].filter(Boolean), was = hide.map((o) => o.visible); hide.forEach((o) => { o.visible = false; });
  const wet = [water.sea, scene.getObjectByName('river')].filter(Boolean), wetMat = wet.map((o) => o.material);
  const flat = new THREE.MeshBasicMaterial({ color: 0x2c86ad }); wet.forEach((o) => { o.material = flat; o.visible = true; }); // shown even while the camera is below ground
  const clear = renderer.getClearColor(new THREE.Color()), clearA = renderer.getClearAlpha(); renderer.setClearColor(0x2c86ad, 1);
  const skip = water.sea.userData.skip; water.sea.userData.skip = true;
  const R = minimap.range, cam = new THREE.OrthographicCamera(-R, R, R, -R, 10, 3000); const [mcx, mcz] = minimap.centre || [0, 0]; cam.position.set(mcx, 1500, mcz); cam.up.set(0, 0, -1); cam.lookAt(mcx, 0, mcz); cam.layers.enableAll();
  const size = Math.min(512, renderer.domElement.width, renderer.domElement.height), pr = renderer.getPixelRatio();
  renderer.setRenderTarget(null); renderer.setViewport(0, 0, size / pr, size / pr); renderer.setScissorTest(false);
  if (terrain.userData.tiles) { terrain.userData.tiles.forEach((t) => { t.visible = true; }); terrain.userData.clusters.forEach((t) => { t.visible = true; }); }
  renderer.render(scene, cam);
  minimap.setPicture(renderer.domElement, 0, renderer.domElement.height - size, size, size);
  renderer.setViewport(0, 0, renderer.domElement.width / pr, renderer.domElement.height / pr);
  hide.forEach((o, i) => { o.visible = was[i]; }); water.sea.userData.skip = skip; renderer.setClearColor(clear, clearA); wet.forEach((o, i) => { o.material = wetMat[i]; }); flat.dispose();
  Object.assign(s, keep); updateEnvironment(0);
}
function frame() {
  const dt = Math.min(clock.getDelta(), 0.1);
  if (mapShot === 1) { mapShot = 2; try { captureMap(); } catch (e) { console.warn('minimap picture', e); } }
  G.uTime.value += dt;
  const P = app.prof || (app.prof = { env: 0, sim: 0, render: 0, post: 0, n: 0 });
  let t0 = performance.now(); const tFrame = t0;
  updateEnvironment(dt);
  movement(dt);
  // the world wraps around: fly far past one edge and you come back in from the other side
  const WRAP = 4400; // well past Pakistan's coasts all round
  const WB = BIG ? { x: [WW.PAK.x0 - 1500, WW.PAK.x1 + 1500], z: [WW.PAK.z0 - 1500, WW.PAK.z1 + 1500] } : { x: [-WRAP / 2, WRAP / 2], z: [-WRAP / 2, WRAP / 2] };
  for (const ax of ['x', 'z']) {
    const p = camera.position[ax], [lo, hi] = WB[ax], span = hi - lo;
    if (p > hi || p < lo) { const d = p > hi ? -span : span; camera.position[ax] += d; controls.target[ax] += d; }
  }
  // the sea follows the camera, so it never ends
  water.sea.position.set(Math.round(camera.position.x / 50) * 50, 0, Math.round(camera.position.z / 50) * 50);
  water.sea.updateMatrixWorld(); water.toSea.copy(water.sea.matrixWorld).invert();
  if (app.view.mode === 'follow') controls.update(dt);
  // the outside follow view can't pass through buildings, walls or the ground (the drone keeps itself out)
  if (app.view.mode === 'follow') {
    const P = camera.position, g = Hh(P.x, P.z);
    if (P.y < g + 1.2) P.y = g + 1.2;
    const inside = (x, z, y) => { const t = app.colAt ? app.colAt(x, z) : collision.at(x, z); return t && y < Hh(x, z) + t + 0.8; };
    if (inside(P.x, P.z, P.y)) {
      const L = camLast; let nx = L.x, nz = L.z;
      if (!inside(P.x, L.z, P.y)) nx = P.x; else if (!inside(L.x, P.z, P.y)) nz = P.z;
      controls.target.x += nx - P.x; controls.target.z += nz - P.z; P.x = nx; P.z = nz;
    }
    camLast.copy(P);
  }
  if (BIG) { camD.copy(camera, false); const m = WW.camDesign(camera.position.x, camera.position.z); camT = m.c.T; camD.position.x = m.x; camD.position.z = m.z; camD.updateMatrixWorld(); }
  vegetation.update(camera, G.uTime.value); // near and far versions of the model trees
  culler.update(camera); app.culled = culler.stats;
  city.update(dt, app); city.lod(camera); city.underground?.update(camera.position); app.base?.update(app.G.uTime.value, BIG ? camD.position : camera.position); app.islands?.update(app.G.uTime.value, app.G.uNight.value); app.newland?.update(dt, app.hour ?? 12, app.G.uNight.value, camera.position); app.foodCarts?.update(app.hour ?? 12, camera.position); app.airport?.update(dt, app.G.uTime.value, app.G.uNight.value);
  water.sea.visible = water.river.visible = !app.camUnder; if (grass) { grass.update(BIG ? camD : camera); if (BIG) grass.group.position.set(camT[0], 0, camT[1]); }
  traffic.update(dt, app);
  if (app.railway) { app.railway.update(dt, app.state.simUtc / 1000); if (app.railway.near) app.railway.near(camera); } if (app.highways) app.highways.near(camera);
  if (app.passengers) app.passengers.update(dt * (app.state.timeMode === "play" ? app.state.speed : 1), app.hour ?? 12, camera.position); // in world time
  if (app.crossings) app.crossings.update(dt, G.uTime.value);
  if (app.fleet) app.fleet.update(dt, app.G.uTime.value, app.hour ?? 12, app.G.uNight.value, app.state.simUtc ?? Date.now()); // the cargo ship's loop runs by the world clock
  if (app.karachi) app.karachi.update(app.state.simUtc ?? Date.now(), G.uTime.value);
  campusBus.update(app.hour ?? 12, new Date((app.state.simUtc ?? Date.now()) + 5 * 3600000).getUTCDay() === 5);
  P.env += (performance.now() - t0); t0 = performance.now();
  if (app.state.creatures) creatures.update(dt, app);
  app.ui?.update(dt);
  minimap.update();
  P.sim += (performance.now() - t0); t0 = performance.now();
  // shadows and the mirror image are redrawn every other frame (sun and water move slowly)
  frameN++;
  renderer.shadowMap.needsUpdate = frameN % SHADOW_EVERY.v === 0;
  // low down and well inland the sea is hidden behind the land, so its mirror image is not redrawn there (the last one stays)
  water.sea.userData.skip = mirrorOff || (frameN % Q.reflEvery) !== 0 || (camera.position.y < Hh(camera.position.x, camera.position.z) + 25 && Lh(camera.position.x, camera.position.z) > 70);
  skyMesh.position.set(camera.position.x, 0, camera.position.z); // the sky dome goes with the camera (the country is far wider than it)
  if (terrain.userData.update) terrain.userData.update(camera);
  if (app.dyn) app.dyn.shift();
  renderer.setRenderTarget(sceneRT);
  renderer.render(scene, camera);
  if (app.dyn) app.dyn.unshift();
  app.calls = renderer.info.render.calls; app.tris = renderer.info.render.triangles;
  P.render += (performance.now() - t0); t0 = performance.now();
  fu.uProjInv.value.copy(camera.projectionMatrixInverse); fu.uViewInv.value.copy(camera.matrixWorld); fu.uCam.value.copy(camera.position);
  if (fu.uEnabled.value > 0.5) { renderer.setRenderTarget(fogRT); fogQuad.render(renderer); }
  else { renderer.setRenderTarget(fogRT); renderer.setClearColor(0x000000, 1); renderer.clear(); }
  renderer.setRenderTarget(null);
  composer.render(dt);
  autoQuality(dt);
  P.post += (performance.now() - t0); P.n++;
  // stats: the page's own work this frame (CPU) against the time between frames; when the frame
  // time is far longer than the CPU time, the graphics chip is the limit
  const cpu = performance.now() - tFrame; app.cpuMs = app.cpuMs ? app.cpuMs * 0.9 + cpu * 0.1 : cpu; app.frameMs = app.frameMs ? app.frameMs * 0.9 + dt * 1000 * 0.1 : dt * 1000;
  fpsAcc += dt; fpsN++; if (fpsAcc > 1) { app.fps = fpsN / fpsAcc; fpsAcc = 0; fpsN = 0; }
  requestAnimationFrame(frame);
}
setupUI(app); setupSaved(app); // the saved-data banner, and the settings kept from last time if accepted
app.Wv = BIG ? Object.assign(Object.create(W), { h: WW.h, land: WW.land, height: WW.height }) : W; // the ground where things are drawn
const minimap = buildMinimap(app.Wv, app, { city, village }); app.minimap = minimap; // (for tests and pictures)
// the country layout (?big): every place set down where its cluster is (js/rehome.js)
const camD = camera.clone(); app.camD = BIG ? camD : null; let camT = [0, 0];
if (BIG) {
  const RH = await import('./rehome.js'); app.RH = RH;
  vegetation.rehome(RH.Tof); culler.rehome(RH.Tof);
  const dyn = RH.makeDyn(); app.dyn = dyn;
  const moving = [creatures.group, traffic.group, campusBus.mesh, app.fleet?.group, ...(city.anims || []).filter((a) => (a.t === 'ferry' || a.t === 'trolley') && a.m).map((a) => a.m)].filter(Boolean);
  for (const o of moving) { if (o.isInstancedMesh || o.isMesh || o.parent !== scene) dyn.add(o); else dyn.addTree(o); }
  const dynSet = new Set(moving);
  RH.placeGroup(base.group, WW.CLUSTERS.find((c) => c.id === 'bal').T);
  const skip = (o) => o === terrain || o === skyMesh || o === water.sea || o === rain.mesh || o === islands.group || o === base.group || o === app.railway?.group || o === app.crossings?.group || o === app.karachi?.group || o === app.highways?.group || o === app.passengers?.group || (grass && o === grass.group) || dynSet.has(o) || o.userData.ownRehome || o.isCamera || o === sun || o === sun.target || o === hemi;
  // the old roads that ran from one group of places to another (the city's west road to the village) are left out: their two
  // ends now lie hundreds of kilometres apart, so each would stop in the fields; the country road joins the provinces
  (app.outerRoads || []).forEach((r, k) => { const ids = new Set(r.map((q) => WW.clusterOfDesign(q[0], q[2])?.id || '-')); const m = (app.outerRoadMeshes || [])[k]; if (m && ids.size > 1) { m.visible = false; m.userData.rehomed = true; } });
  app.rehomeNow = () => RH.rehomeStatic(scene, skip);
  app.rehomeStats = app.rehomeNow();
  // models that load later are set down when they arrive
  let n = 0; const again = setInterval(() => { app.rehomeNow(); if (++n > 40) clearInterval(again); }, 1500);
}
app.colAt = BIG ? (x, z) => { const m = WW.designAt(x, z); return m ? collision.at(m.x, m.z) : null; } : null; // buildings and walls where they are drawn
const movement = setupView(app); // drone, follow and through-their-eyes views
if (params.has('clean')) document.body.classList.add('clean');
document.body.classList.add('ready');
// Compile every material's shader early, hidden things too (far trees, underground rooms, platform
// people...), so a shader is never compiled in the middle of play when something first comes into
// view; that compile can hold up a frame for a long moment on a slow phone. Again once the models
// that load later are in.
function warmShaders() { const hid = []; scene.traverse((o) => { if (!o.visible) { hid.push(o); o.visible = true; } }); try { renderer.compile(scene, camera); } catch (e) { console.warn('shader warm-up', e); } finally { for (const o of hid) o.visible = false; } }
setTimeout(warmShaders, 2500);
Promise.allSettled([app.newland?.ready, app.islands?.ready, app.airport?.ready, app.foodCarts?.ready].filter(Boolean)).then(() => setTimeout(warmShaders, 500));
requestAnimationFrame(frame);
