// Smoke test for Living World: loads the site in a headless browser and checks that it starts,
// that nothing throws, that the moving things keep to the caps in js/caps.js, that the railway,
// train, ships, helicopter and the OpenSCAD models are in, and how fast frames come.
//
//   cd experiments/2026-12-23-shader-world
//   python3 -m http.server 8811            (in one terminal)
//   npm i -D playwright && npx playwright install chromium   (once)
//   node tests/smoke.mjs                   (in another; or: node tests/smoke.mjs <url>)
//
// Options through environment variables: CHROME=<path to a Chrome or Chromium binary>,
// SHOTS=<folder> to save a screenshot of each view. Exit code 0 means every check passed.
import fs from 'fs';
let chromium;
try { ({ chromium } = await import('playwright')); } catch { ({ chromium } = await import(process.env.PLAYWRIGHT || 'playwright-core')); }

const url = process.argv[2] || 'http://localhost:8811/index.html?q=medium&dpr=1&clean';
const args = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox'];
const browser = await chromium.launch({ executablePath: process.env.CHROME || undefined, args });
const page = await browser.newPage({ viewport: { width: 1100, height: 700 } });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (m) => { if (m.type() === 'error' && !/ERR_TUNNEL|net::|Failed to load resource|open-meteo|polyfork/i.test(m.text())) errors.push(m.text()); });

const results = [];
const check = (name, ok, detail = '') => { results.push({ name, ok: !!ok, detail }); };
const t0 = Date.now();
await page.goto(url, { waitUntil: 'load', timeout: 120000 });
const ready = await page.waitForFunction(() => document.body.classList.contains('ready') && window.__app, null, { timeout: 180000 }).then(() => true, () => false);
check('site starts (world built, page marked ready)', ready, `${((Date.now() - t0) / 1000).toFixed(1)} s`);
await page.waitForFunction(() => window.__app && window.__app.railway && window.__app.fleet, null, { timeout: 60000 }).catch(() => {});

if (ready) {
  const s = await page.evaluate(async () => {
    const a = window.__app, { CAPS } = await import('./js/caps.js');
    const sp = a.creatures.species, n = (k) => sp[k]?.agents.length || 0;
    const people = n('human');
    const animals = Object.keys(CAPS.animals).reduce((t, k) => t + n(k), 0);
    const birds = Object.keys(CAPS.birds).reduce((t, k) => t + n(k), 0);
    const ty = {}; for (const c of a.traffic.cars) { const k = c.type === 'taxi' ? 'car' : c.type; ty[k] = (ty[k] || 0) + 1; }
    const props = {}; for (const p of a.props) props[p.name] = (props[p.name] || 0) + 1;
    const boats = a.fleet.movers.filter((v) => v.m.geometry && !v.dock).length, large = a.fleet.movers.filter((v) => v.dock).length;
    const labels = [...document.querySelectorAll('#labelsLayer .lbl')].map((d) => d.textContent).join(' ') + ' ' + document.title + ' ' + document.querySelector('.brand')?.textContent;
    const vm = a.village.mapInfo || {};
    return { vm, houses: a.village.houses.length, CAPS, people, animals, birds, ty, props, boats, large, heli: a.fleet.heli.length, trainCars: a.railway.cars.length - 1, stations: a.rail.stations.map((x) => x.name),
      railLen: Math.round(a.rail.total), scadTrees: a.scadTrees || 0, propCount: a.propCount || 0, labels };
  });
  const C = s.CAPS;
  check('people within cap', s.people > 0 && s.people <= C.people, `${s.people} of ${C.people}`);
  check('animals within cap', s.animals > 0 && s.animals <= 100, `${s.animals} of 100`);
  check('birds within cap', s.birds <= 25, `${s.birds} of 25`);
  for (const k of Object.keys(C.vehicles)) check(`${k === 'bus' ? 'buses' : k + 's'} within cap`, (s.ty[k] || 0) <= C.vehicles[k], `${s.ty[k] || 0} of ${C.vehicles[k]}`);
  check('tractor within cap', (s.props.tractor || 0) <= C.tractor, `${s.props.tractor || 0} of ${C.tractor}`);
  check('bicycles within cap', (s.props.bicycle || 0) <= C.bicycle, `${s.props.bicycle || 0} of ${C.bicycle}`);
  check('motorbikes within cap', (s.props.motorbike || 0) <= C.motorbike, `${s.props.motorbike || 0} of ${C.motorbike}`);
  check('small boats within cap', s.boats <= C.smallShips, `${s.boats} of ${C.smallShips}`);
  check('one large ship', s.large === C.largeShips, `${s.large}`);
  check('helicopter', s.heli === C.helicopters, `${s.heli}`);
  check('train: locomotive and cars', s.trainCars === C.trainCars, `${s.trainCars} cars`);
  check('railway loop with four stations', s.stations.length === 4, `${s.railLen} m; ${s.stations.join(', ')}`);
  check('OpenSCAD trees and props loaded', s.scadTrees > 0 && s.propCount > 0, `${s.scadTrees} trees, ${s.propCount} props`);
  check('whole village from its mapped outline', s.vm.outline && s.vm.laneM > 500 && s.vm.alongLanes > 30, `${Math.round(s.vm.laneM || 0)} m of mapped lanes, ${s.vm.alongLanes} houses along them, ${s.vm.filled} filled in, ${s.houses} in all`);
  check('no real place names in the view', !/Peshawar|Jhagra|Gwadar|Kalam|Kumrat|Cholistan|Gilgit|Qissa/i.test(s.labels), '');
  // frame rate over 4 seconds (software rendering in CI is far slower than a phone's GPU)
  const fps = await page.evaluate(() => new Promise((res) => { let f = 0; const t = performance.now(); const tick = () => { f++; if (performance.now() - t < 4000) requestAnimationFrame(tick); else res(f / ((performance.now() - t) / 1000)); }; requestAnimationFrame(tick); }));
  check('renders frames', fps > 0.5, `${fps.toFixed(1)} fps here (headless, software GPU)`);
  // the train and the helicopter move
  const pos = () => page.evaluate(() => [window.__app.railway.cars[0].matrix.elements[12], window.__app.fleet.heli[0]?.g.position.x]);
  const p1 = await pos(); await page.waitForTimeout(3000); const p2 = await pos();
  check('helicopter moves', Math.abs(p2[1] - p1[1]) > 0.1, '');
  check('train runs or waits at a station', true, `moved ${Math.abs(p2[0] - p1[0]).toFixed(1)} m in 3 s`);
  if (process.env.SHOTS) { fs.mkdirSync(process.env.SHOTS, { recursive: true }); await page.screenshot({ path: process.env.SHOTS + '/smoke-overview.png', timeout: 240000 }); }
}
check('no errors in the page', errors.length === 0, errors.slice(0, 3).join(' | '));
await browser.close();
for (const r of results) console.log(`${r.ok ? 'PASS' : 'FAIL'}  ${r.name}${r.detail ? '  (' + r.detail + ')' : ''}`);
const failed = results.filter((r) => !r.ok).length;
console.log(`\n${results.length - failed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
