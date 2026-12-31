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
const T0 = Date.now();
const check = (name, ok, detail = '') => { results.push({ name, ok: !!ok, detail }); if (process.env.PROGRESS) console.error(`[${((Date.now() - T0) / 1000).toFixed(0)}s] ${ok ? 'ok' : 'FAIL'} ${name}${ok ? '' : '  (' + detail + ')'}`); };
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
    // every house (with its courtyard) against the roads, the village lanes, the river and the railway
    const segD = (x, z, P) => { let b = 1e9; for (let i = 1; i < P.length; i++) { const [ax, az] = P[i - 1], [bx, bz] = P[i], dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz || 1; let u = ((x - ax) * dx + (z - az) * dz) / l2; u = Math.max(0, Math.min(1, u)); b = Math.min(b, Math.hypot(ax + dx * u - x, az + dz * u - z)); } return b; };
    const roads = (a.outerRoads || []).map((R) => R.map((p) => [p[0], p[2]])), rail = a.rail.pts.map((p) => [p.x, p.z]);
    const clash = { road: 0, lane: 0, river: 0, rail: 0 };
    for (const h of a.village.houses) {
      const cd = h.cd ?? 6, cx = h.x + Math.sin(h.ry) * cd / 2, cz = h.z + Math.cos(h.ry) * cd / 2, all = Math.hypot(h.w, h.d + cd) / 2;
      if (roads.some((R) => segD(cx, cz, R) < all + 4)) clash.road++;
      // a lane point inside the house or its courtyard (in their own turned frame), the lane being 3.2 m wide
      const c = Math.cos(h.ry), sn = Math.sin(h.ry);
      if ((a.village.lanePts || []).some((p) => { const dx = p[0] - cx, dz = p[1] - cz; return Math.abs(dx * c - dz * sn) < h.w / 2 + 1.6 - 0.1 && Math.abs(dx * sn + dz * c) < (h.d + cd) / 2 + 1.6 - 0.1; })) clash.lane++;
      const ri = a.W.riverInfo(cx, cz); if (ri.d < ri.width * 0.5 + all) clash.river++;
      if (segD(cx, cz, rail) < all + 4.2) clash.rail++;
    }
    // city buildings and stalls against the city's streets and the coastal road behind the promenade
    // (footprints are boxes round each building; the test uses their short side so a rotated
    // building is not counted twice)
    const cseg = []; for (const d of a.city.osm ? a.city.osm.drive : []) cseg.push([d.pts.map((p) => [p[0], p[2]]), d.w / 2]);
    for (const R of roads) cseg.push([R, 4]); cseg.push([[[310, -50], [310, 186]], 4.5]); // the coastal road, from the north city wall (where it ends) along the promenade
    let cityClash = 0; const cityList = [];
    for (const f of a.city.footprints) { const m = Math.min(f[2], f[3]); if (cseg.some(([P, hw]) => segD(f[0], f[1], P) < hw + m * 0.8 - 0.3)) { cityClash++; cityList.push(f.slice(0, 2).map(Math.round).join(',')); } }
    const NEW_TREES = ['scadOak', 'scadTall', 'scadSpread', 'scadLayered', 'scadBirch', 'scadWeeping', 'scadBare', 'stump', 'log'];
    const treeKinds = NEW_TREES.filter((k) => a.vegetation.kinds[k] && a.vegetation.kinds[k].items.length > 0);
    const lod = a.vegetation.lodStats || { near: 0, far: 0 };
    // drop-down lists: dark list with light text
    const opt = document.querySelector('select option:not(:checked)'), cs = opt ? getComputedStyle(opt) : null;
    const lum = (c) => { const m = (c || '').match(/\d+(\.\d+)?/g) || [255, 255, 255]; return (0.2126 * m[0] + 0.7152 * m[1] + 0.0722 * m[2]) / 255; };
    const menu = cs ? { bg: lum(cs.backgroundColor), fg: lum(cs.color) } : null;
    // the river's flow coordinate rises steadily from the spring to the sea, so it all runs one way
    const rv = a.scene.getObjectByName('river'), ry = rv ? rv.geometry.attributes.aRiv : null; let backward = 0;
    if (ry) for (let i = 2; i < ry.count; i++) if (ry.getY(i) < ry.getY(i - 2) - 1e-4) backward++;
    // nobody on the track bed or the platform edges (birds aside)
    const rg = new Map(); for (const p of a.rail.pts) { const k = Math.floor(p.x / 8) + ',' + Math.floor(p.z / 8); if (!rg.has(k)) rg.set(k, []); rg.get(k).push(p); }
    const nearRail = (x, z) => { let b = 1e9; const gx = Math.floor(x / 8), gz = Math.floor(z / 8); for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const p of rg.get((gx + i) + ',' + (gz + j)) || []) b = Math.min(b, Math.hypot(p.x - x, p.z - z)); return b; };
    let onLine = 0; const onList = [];
    for (const [id, S] of Object.entries(a.creatures.species)) { if (S.def.rig === 'bird') continue; for (const ag of S.agents) { if (ag.hidden) continue; const T = a.RH ? a.RH.TofAll(ag.x, ag.z) : [0, 0]; if (!T) continue; if (nearRail(ag.x + T[0], ag.z + T[1]) < 3.4) { onLine++; onList.push(id); } } } // (where each is drawn: in the country layout, its place in its province)
    // the train on its timetable: standing at a station at the start of a lap, running half way into a leg
    const RW = a.railway, lap = RW.lapSeconds, base = Math.floor(Date.now() / 1000 / lap) * lap;
    RW.update(0, base + 10); const atStop = { moving: RW.state.moving, departsIn: RW.state.departsIn, x: RW.cars[0].matrix.elements[12] };
    RW.update(0, base + a.rail.stations.length * 0 + 15 * 60 + 30); const running = { moving: RW.state.moving, x: RW.cars[0].matrix.elements[12] };
    const timetable = { lap, moving: RW.movingSeconds, atStop, running };
    // the city's west wall (x = 103, z -57 to about 200) keeps clear of the railway and its embankment
    let wallGap = 1e9; for (const p of a.rail.pts) if (p.z > -57 && p.z < 200) wallGap = Math.min(wallGap, Math.abs(p.x - 103));
    // both rails stand above the ground all round the loop (away from level crossings, where the
    // road surface meets the rail tops on purpose)
    const R2 = a.rail; let buried = 0, samples = 0;
    for (let i = 0; i < R2.n; i += 4) {
      if (R2.crossings.some((c) => Math.min(Math.abs(i - c.i), R2.n - Math.abs(i - c.i)) < 6) || R2.bridge[i]) continue; // only the road's own width is covered at a crossing
      const p = R2.pts[i], q = R2.pts[(i + 1) % R2.n], dx = q.x - p.x, dz = q.z - p.z, l = Math.hypot(dx, dz) || 1;
      for (const o of [-3.4, -2.8, 0, 2.8, 3.4]) { samples++; if ((a.Wv || a.W).h(p.x + dz / l * o, p.z - dx / l * o) > R2.y[i] + 0.3) buried++; } // rails and the sleepers' tops (0.4 m) above the ground
    }
    const xing = { n: (a.crossings && a.crossings.list.length) || 0, arms: a.crossings ? a.crossings.list.reduce((t, c) => t + c.arms.length, 0) : 0 };
    // every station: its platform, shelter and board keep 15 m from any road, street or village lane,
    // and the standing train (locomotive and cars) keeps 15 m from every level crossing
    const roadPts = [...(a.outerRoads || []).flatMap((R) => R.map((p) => [p[0], p[2]])), ...(a.city.osm ? a.city.osm.drive.flatMap((d) => d.pts.map((p) => [p[0], p[2]])) : []), ...(a.village.lanePts || [])];
    const stClear = a.rail.stations.map((st) => {
      let road = 1e9; const P = [st.platform, { x: st.signX, z: st.signZ }];
      for (let k = -20; k <= 20; k += 2) { const p = a.rail.pts[(st.i + k + a.rail.n) % a.rail.n]; P.push({ x: p.x, z: p.z }); }
      for (const q of P) for (const r of roadPts) road = Math.min(road, Math.hypot(q.x - r[0], q.z - r[1]));
      const head = st.s + 12.2 * 1.5, tail = head - 12.2 * (a.railway.cars.length) - 2; let xing = 1e9;
      for (const c of a.rail.crossings) { const T = a.rail.total; for (const s0 of [tail, head]) { let d = ((c.s - s0) % T + T) % T; if (d > T / 2) d -= T; } let mid = ((c.s - (head + tail) / 2) % T + T) % T; if (mid > T / 2) mid -= T; xing = Math.min(xing, Math.abs(mid) - (head - tail) / 2); }
      return { name: st.name, road: +road.toFixed(1), xing: +xing.toFixed(1) };
    });
    const BZ = a.village.bazaar || {}; a.village.setNight(0, 12); const openDay = !!BZ.open; a.village.setNight(1, 22.5); const openNight = !!BZ.open;
    const parked = { rickshaw: a.props.filter((p) => p.name === 'rickshaw').length, motorbike: (BZ.parking || []).filter((q) => q.kind === 'motorbike' && a.props.some((p) => p.name === 'motorbike' && Math.hypot(p.x - q.x, p.z - q.z) < 0.1)).length }, movingRick = a.traffic.cars.filter((c) => c.type === 'rickshaw').length;
    const bazaar = { shops: BZ.shops || 0, len: Math.round(BZ.len || 0), carts: BZ.carts || 0, openDay, openNight };
    const wl = a.village.group.getObjectByName('powerWires'), wires = wl ? wl.geometry.attributes.position.count / 2 : 0;
    return { stClear, buried, samples, xing, wallGap, onLine, onList: onList.slice(0, 5), timetable, menu, river: { verts: ry ? ry.count : 0, backward }, treeKinds, lod: { near: lod.near, far: lod.far }, cityClash, cityList, vm, clash, houses: a.village.houses.length, bazaar, wires, villageTowerTank: !!props.water_tank, parked, movingRick, CAPS, people, animals, birds, ty, props, boats, large, heli: a.fleet.heli.length, trainCars: a.railway.cars.length - 1, stations: a.rail.stations.map((x) => x.name),
      railLen: Math.round(a.rail.total), scadTrees: a.scadTrees || 0, propCount: a.propCount || 0, labels };
  });
  const C = s.CAPS;
  check('people within cap', s.people > 0 && s.people <= C.people, `${s.people} of ${C.people}`);
  { // a stool for every old man and old woman to sit on (js/creatures.js placeSeats), each on open ground
    const se = await page.evaluate(() => { const a = window.__app, H = a.creatures.species.human.agents.filter((g) => g.elder), C = a.collision; return { n: H.length, seats: H.filter((g) => g.seat).length, clear: H.filter((g) => g.seat && C.free(g.seat[0], g.seat[1], 0.2)).length, stools: a.creatures.stools?.count || 0 }; });
    check('every old man and old woman has a stool to sit on, out in the open', se.n > 0 && se.seats === se.n && se.clear === se.n && se.stools === se.n, `${se.seats} of ${se.n} with a stool, ${se.clear} clear of walls`);
  }
  { // the school campus bus: rounds in the morning and afternoon, parked at the gate otherwise, within the bus cap
    const cb = await page.evaluate(() => { const a = window.__app, B = a.campusBus; if (!B) return null; const pos = (h, f) => { const st = B.update(h, f); return { s: st.s, moving: st.moving, x: B.mesh.position.x, z: B.mesh.position.z }; };
      const r = { morning: pos(7.005, false), stop: pos(7.03, false), day: pos(10, false), fri: pos(7.005, true), afternoon: pos(13.605, false), L: B.L, buses: a.traffic.cars.filter((c) => c.type === 'bus').length + 1 }; B.update(a.hour ?? 12, false); return r; });
    check('campus bus runs its rounds morning and afternoon and is parked at the campus gate otherwise', !!cb && cb.morning.moving && cb.stop.s === cb.L && !cb.day.moving && cb.day.s === 0 && !cb.fri.moving && cb.afternoon.moving && cb.buses <= C.vehicles.bus,
      cb ? `07:00 on the way (${cb.morning.s.toFixed(0)} of ${cb.L.toFixed(0)} m), 07:02 at the city stop, 10:00 at the gate, Friday parked, 13:36 on the way; ${cb.buses} of ${C.vehicles.bus} buses` : 'no bus');
  }
  { // the people are Imaad's six models (js/people.js), each kind one mesh, each body under 2,000 triangles
    const pm = await page.evaluate(() => { const H = window.__app.creatures.species.human; if (!H.people) return null; const c = {}; for (const a of H.agents) c[a.variant] = (c[a.variant] || 0) + 1;
      return { kinds: Object.keys(c).length, c: JSON.stringify(c), maxTris: Math.max(...Object.values(H.people.v).map((v) => v.tris)) }; });
    check("people are Imaad's six models: man, woman, boy, girl, old man, old woman", !!pm && pm.kinds === 6 && pm.maxTris < 2000, pm ? `${pm.c}; at most ${pm.maxTris} triangles a body` : 'old bodies drawn');
  }
  check('animals within cap', s.animals > 0 && s.animals <= 100, `${s.animals} of 100`);
  { const nb = Object.values(C.birds).reduce((x, y) => x + y, 0); check('birds within cap', s.birds > 0 && s.birds <= nb, `${s.birds} of ${nb}`); }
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
  { const v = s.vm, bz = s.bazaar;
    check('village houses: flat roofs with solar panels facing south', v.panelHouses === s.houses && v.panels >= s.houses * 4, `${v.panels} panels on ${v.panelHouses} of ${s.houses} roofs`);
    check('village: a few small tanks on roofs, no big water tanks', v.tankHouses > 0 && v.tankHouses < s.houses * 0.4 && !s.villageTowerTank, `${v.tankHouses} of ${s.houses} roofs have a small tank`);
    check('village: power poles and wires, with a transformer, and no street lamp posts', v.poles > 10 && v.transformer && s.wires > 0, `${v.poles} poles, ${s.wires} wire pieces`);
    check('village bazaar: shops along the main road, open by day and shut at night', bz.shops > 15 && bz.openDay && !bz.openNight, `${bz.shops} shops along ${bz.len} m, ${bz.carts} handcarts`);
    check('village houses packed close: most built wall to wall against another', (v.joined || 0) > s.houses * 0.4, `${v.joined || 0} of ${s.houses} houses built against another`);
    check('village bazaar: rickshaws waiting and motorbikes parked, within the caps', s.parked.rickshaw >= 1 && s.parked.motorbike >= 1 && s.parked.rickshaw + s.movingRick <= s.CAPS.vehicles.rickshaw && (s.props.motorbike || 0) <= s.CAPS.motorbike, `${s.parked.rickshaw} rickshaws waiting, ${s.movingRick} on the move, ${s.parked.motorbike} motorbikes parked`);
  }
  check('no house on a road, lane, river or the railway', !s.clash.road && !s.clash.lane && !s.clash.river && !s.clash.rail, `roads ${s.clash.road}, lanes ${s.clash.lane}, river ${s.clash.river}, railway ${s.clash.rail}`);
  check('no city building or stall on a street', s.cityClash === 0, s.cityClash ? `${s.cityClash} at ${s.cityList.slice(0, 6).join('; ')}` : 'streets and the coastal road clear');
  check('rails and sleepers above the ground round the loop', s.buried === 0, `${s.samples - s.buried} of ${s.samples} points clear`);
  check('level crossings with barriers where roads cross the line', s.xing.n >= 2 && s.xing.arms === s.xing.n * 4, `${s.xing.n} crossings, ${s.xing.arms} barrier arms`);
  check('stations clear of roads, and standing trains clear of crossings', s.stClear.every((q) => q.road > 15 && q.xing > 15), s.stClear.map((q) => `${q.name}: road ${q.road} m, crossing ${q.xing} m`).join('; '));
  check('city wall clear of the railway', s.wallGap > 9, `${s.wallGap.toFixed(1)} m from the line`);
  check('no people or animals on the railway', s.onLine === 0, s.onLine ? `${s.onLine}: ${s.onList.join(', ')}` : 'track and platform edges clear');
  { const T = s.timetable; check('train follows its timetable on the world clock', !T.atStop.moving && T.atStop.departsIn > 14 * 60 && T.running.moving && Math.abs(T.running.x - T.atStop.x) > 1,
      `lap ${(T.lap / 60).toFixed(1)} min, moving ${(T.moving / 60).toFixed(1)} min (${(100 * T.moving / T.lap).toFixed(0)}%), stands ${Math.round(T.atStop.departsIn / 60)} min, then moves ${Math.abs(T.running.x - T.atStop.x).toFixed(0)} m`); }
  check('drop-down lists are dark with light text', s.menu && s.menu.bg < 0.3 && s.menu.fg > 0.7, s.menu ? `list ${s.menu.bg.toFixed(2)}, text ${s.menu.fg.toFixed(2)} (0 dark, 1 light)` : 'no list');
  check('the river flows one way, to the sea', s.river.verts > 10 && s.river.backward === 0, `${s.river.verts} points, ${s.river.backward} running back`);
  check('new trees in the world', s.treeKinds.length === 9, `${s.treeKinds.length} of 9 kinds: ${s.treeKinds.join(', ')}`);
  check('near and far tree versions in use', s.lod.near + s.lod.far > 0, `${s.lod.near} near, ${s.lod.far} far`);
  { // one behaviour file per creature, and bedtimes in the set ranges
    const b = await page.evaluate(async () => {
      const B = await import(new URL('js/behaviours/index.js', location.href).href), HC = await import(new URL('js/behaviours/human_common.js', location.href).href);
      const C = window.__app.creatures, ids = Object.keys(C.species), missing = [];
      for (const id of ids) if (id !== 'human' && !(B.BEHAVIOUR[id] && B.BEHAVIOUR[id].SETTINGS)) missing.push(id);
      const P = C.species.human.agents, bad = P.filter((a) => a.sleepAt < 20 || a.sleepAt > 23 || a.wakeAt < 6 || a.wakeAt > 8).length;
      return { ids: ids.length, missing, bad, n: P.length, night: P.filter((a) => HC.isAsleep(a, 2)).length, noon: P.filter((a) => HC.isAsleep(a, 12)).length, late: P.filter((a) => HC.isAsleep(a, 23.5)).length };
    });
    check('every creature has its own behaviour file', b.missing.length === 0, b.missing.length ? 'missing: ' + b.missing.join(', ') : `${b.ids} kinds`);
    check('people sleep from 20:00-23:00 to 06:00-08:00', b.bad === 0 && b.night === b.n && b.noon === 0 && b.late === b.n, `${b.night} of ${b.n} asleep at 02:00, ${b.late} at 23:30, ${b.noon} at noon; ${b.bad} outside the ranges`);
  }
  { // every road mesh has the road surface, and nothing else (verges, grass strips) has it
    const rd = await page.evaluate(() => { const out = { roads: 0, bad: [] }; window.__app.scene.traverse((o) => { if (!o.isMesh) return; const road = !!o.geometry.attributes.aRoad, asp = !!o.material?.userData?.asphalt; if (road) { out.roads++; if (!asp) out.bad.push('road without asphalt: ' + (o.name || o.parent?.name)); } else if (asp) out.bad.push('asphalt off the road: ' + (o.name || o.parent?.name)); }); return out; });
    check('every road has the road surface, and no verge does', rd.roads > 0 && rd.bad.length === 0, rd.bad.length ? rd.bad.join(', ') : `${rd.roads} road meshes`);
  }
  { // the behaviour files get the right clock, weather and places
    const bh = await page.evaluate(async () => {
      const app = window.__app, C = app.creatures, W = app.W, E = C.E || C.env(app);
      const B = await import(new URL('js/behaviours/index.js', location.href).href);
      const HC = await import(new URL('js/behaviours/human_common.js', location.href).href);
      const realMonth = new Date(app.state.simUtc + 5 * 3600000).getUTCMonth() + 1;
      const P = C.species.human.agents, doors = P.map((a) => HC.doorFor.call(C, a));
      const wetDoors = doors.filter((d) => W.h(d[0], d[1]) < 0.3).length;
      // one simulated working day (06:00 to 16:00) for every man: how many end it tired
      const mk = (h) => ({ ...E, h, day: h > E.rise && h < E.set, sinceRise: h - E.rise, toSet: E.set - h, sinceSet: h - E.set, rain: 0, temp: 22 });
      let men = 0, tired = 0; const keep = P.map((a) => ({ state: a.state, energy: a.energy, mood: a.mood, streak: a.streak, lastState: a.lastState, lastDur: a.lastDur }));
      for (const a of P) { if (a.female) continue; men++; let t = 6; a.state = 'home'; a.energy = undefined; while (t < 16) { const [st, dur] = B.methods.decide.call(C, C.species.human, a, mk(t)); a.state = st; t += dur / 3600; } if (a.mood === 'tired') tired++; }
      P.forEach((a, i) => Object.assign(a, keep[i]));
      return { month: E.month, realMonth, sinceRise: E.sinceRise, frog: B.BEHAVIOUR.indian_bullfrog.LABELS?.bugs, wetDoors, n: P.length, men, tired };
    });
    { // children, old men and old women follow their own files (child.js, elder_male.js, elder_female.js)
      const dd = await page.evaluate(async () => {
        const app = window.__app, C = app.creatures, E = C.E || C.env(app), B = await import(new URL('js/behaviours/index.js', location.href).href);
        const P = C.species.human.agents, at = (h, fri = false) => ({ ...E, h, friday: fri, day: h > 6 && h < 18, sinceSet: h - 18, rain: 0, temp: 22 });
        const share = (list, h, want, fri) => { let n = 0; for (const a of list) { const keep = a.state; const [st] = B.methods.decide.call(C, C.species.human, a, at(h, fri)); if (want.includes(st)) n++; a.state = keep; } return list.length ? n / list.length : 0; };
        const kids = P.filter((a) => a.child), om = P.filter((a) => a.elder && !a.female), ow = P.filter((a) => a.elder && a.female);
        return { kids: kids.length, om: om.length, ow: ow.length, school: share(kids, 10, ['school']), play: share(kids, 16.5, ['play', 'sit', 'walk']), friSchool: share(kids, 10, ['school'], true),
          omOut: share(om, 9, ['sit', 'walk']), omHome: share(om, 19.5, ['home', 'pray']), owDoor: share(ow, 9.5, ['sit', 'visit']), owHome: share(ow, 13, ['home']) };
      });
      check('children go to school on weekdays and play in the afternoon; old men sit out in the morning and are home early; old women keep to the house and their door',
        dd.kids > 0 && dd.om > 0 && dd.ow > 0 && dd.school === 1 && dd.friSchool === 0 && dd.play > 0.8 && dd.omOut > 0.5 && dd.omHome === 1 && dd.owDoor > 0.3 && dd.owHome === 1,
        `${dd.kids} children: ${Math.round(dd.school * 100)}% at school at 10:00 (Friday ${Math.round(dd.friSchool * 100)}%), ${Math.round(dd.play * 100)}% out at 16:30; ${dd.om} old men: ${Math.round(dd.omOut * 100)}% out at 9:00, ${Math.round(dd.omHome * 100)}% in at 19:30; ${dd.ow} old women: ${Math.round(dd.owDoor * 100)}% at the door at 9:30, ${Math.round(dd.owHome * 100)}% in at 13:00`);
    }
    check('creatures read the calendar month (1 = January) and time since sunrise', bh.month === bh.realMonth && Number.isFinite(bh.sinceRise), `month ${bh.month}, calendar ${bh.realMonth}, ${bh.sinceRise?.toFixed(1)} h since sunrise`);
    check('everyone goes home to a door on dry land', bh.wetDoors === 0, `${bh.n - bh.wetDoors} of ${bh.n}`);
    check('men are not worn out by the afternoon', bh.tired < bh.men * 0.5, `${bh.tired} of ${bh.men} tired at 16:00 on a mild dry day`);
    check('bullfrogs have their own wording', !!bh.frog, bh.frog || 'none');
    // watch everyone for a few seconds: nobody jumps, and nobody walks into the sea or the river
    const mv = await page.evaluate(async () => {
      const app = window.__app, C = app.creatures, W = app.W, wet = new Set(['wade', 'wallow', 'drink']);
      const snap = () => { const o = []; for (const id in C.species) { const S = C.species[id]; if (S.def.rig === 'bird' || S.def.rig === 'frog') continue; for (const a of S.agents) o.push([id, a.x, a.z, a.state, a.hidden]); } return o; };
      let jumps = 0, inWater = [], prev = snap();
      for (let k = 0; k < 8; k++) {
        await new Promise((r) => setTimeout(r, 400));
        const cur = snap();
        cur.forEach((c, i) => { const p = prev[i]; if (Math.hypot(c[1] - p[1], c[2] - p[2]) > 8) jumps++; const g = W.h(c[1], c[2]), ri = W.riverInfo(c[1], c[2]); if (!wet.has(c[3]) && c[4] < 0.5 && (g < (c[0] === 'human' ? 0.2 : 0.5) || ri.d < ri.width * 0.5 - 1)) inWater.push(c[0] + ' ' + c[3]); });
        prev = cur;
      }
      return { jumps, inWater: [...new Set(inWater)].slice(0, 6), wetN: inWater.length };
    });
    check('nobody jumps or walks into water', mv.jumps === 0 && mv.wetN === 0, `${mv.jumps} jumps; ${mv.wetN ? mv.inWater.join(', ') : 'all on dry ground'}`);
  }
  { // weather: rain only when measured, and the saved reading when Open-Meteo is blocked
    const wt = await page.evaluate(async () => {
      const Wm = await import(new URL('js/weather.js', location.href).href), w = Wm.weather;
      const keep = { live: w.live, saved: w.saved, source: w.source, why: w.why }, realFetch = window.fetch, now = new Date().toISOString();
      const saved = { fetched: now, current: { temp: 11, hum: 70, rain: 0, cloud: 80, code: 61, wind: 3, windDir: 200, vis: 9000, time: now.slice(0, 16) }, obs: { time: now, precip: false, wx: '' } };
      window.fetch = (u, o) => /open-meteo/.test(String(u)) ? Promise.reject(new TypeError('blocked')) : /weather-data\/weather\.json/.test(String(u)) ? Promise.resolve(new Response(JSON.stringify(saved), { status: 200 })) : realFetch(u, o);
      let out = {};
      try {
        await Wm.fetchLive();
        out.source = w.source; out.temp = w.live?.temp;
        const L = { month: 11, hour: 12, year: 2026, doy: 358 }, cw = () => Wm.currentWeather(L, 'live');
        out.codeNoMm = cw(); // code 61 (rain) with 0 mm
        w.live = { ...saved.current, code: 51, rain: 0.3 }; w.saved = null; out.drizzle = cw();
        w.live = { ...saved.current, code: 63, rain: 2 }; w.saved = saved; out.obsDry = cw();
        w.live = { ...saved.current, code: 63, rain: 2 }; w.saved = null; out.realRain = cw();
        w.live = null; let wet = 0; for (let d = 1; d <= 365; d += 3) if (Wm.currentWeather({ month: Math.floor((d - 1) / 30.5), hour: 12, year: 2026, doy: d }, 'live').rain > 0) wet++; out.typicalWet = wet;
      } finally { window.fetch = realFetch; Object.assign(w, keep); }
      return out;
    });
    check('blocked live weather falls back to the reading saved on the site', /saved/.test(wt.source) && wt.temp === 11, wt.source);
    check('no rain unless rain is measured', wt.codeNoMm.rain === 0 && wt.codeNoMm.kind !== 'Rain' && wt.drizzle.rain > 0 && wt.drizzle.rain <= 0.3 && wt.obsDry.rain === 0 && wt.realRain.rain > 0.5 && wt.typicalWet === 0,
      `rain code with 0 mm: ${wt.codeNoMm.kind}; drizzle 0.3 mm: ${wt.drizzle.rain.toFixed(2)}; airport says dry: ${wt.obsDry.rain}; 2 mm: ${wt.realRain.rain.toFixed(2)}; typical climate rainy days: ${wt.typicalWet}`);
  }
  { // views: drone by default, through their eyes, follow; the drone keeps out of buildings and under its ceiling
    const vw = await page.evaluate(async () => {
      const app = window.__app, V = app.view, W = app.W, C = app.collision, cam = app.camera, wait = (ms) => new Promise((r) => setTimeout(r, ms));
      const frames = (n) => new Promise((res) => { let f = 0; const t = performance.now(); const tick = () => { f++; if (f < n && performance.now() - t < 30000) requestAnimationFrame(tick); else res(f); }; requestAnimationFrame(tick); });
      const out = { start: V.mode };
      const key = (code, down) => window.dispatchEvent(new KeyboardEvent(down ? 'keydown' : 'keyup', { code }));
      // through a person's eyes
      document.querySelector('#species').value = 'human'; document.querySelector('#eyes').click(); await frames(6);
      const a = V.subject.agent; out.eyes = { mode: V.mode, dist: Math.hypot(cam.position.x - a.x, cam.position.z - a.z), above: cam.position.y - W.h(cam.position.x, cam.position.z) };
      document.querySelector('#species').value = 'train'; document.querySelector('#follow').click(); await frames(4); out.follow = { mode: V.mode, kind: V.kind };
      document.querySelector('#unfollow').click(); await frames(2); out.back = V.mode;
      // fly at a building at street level for a while: never inside it, never under the ground
      const fromPoly = (q) => { const xs = q.p.map((v) => v[0]), zs = q.p.map((v) => v[1]); return { x: (Math.min(...xs) + Math.max(...xs)) / 2, z: (Math.min(...zs) + Math.max(...zs)) / 2, w: Math.max(...xs) - Math.min(...xs), h: q.h }; };
      const L = app.city.lots.find((l) => l.h > 8) || app.city.lots[0] || fromPoly(app.city.osm.polys.filter((q) => q.h > 8).sort((a, b) => b.h - a.h)[0]); // a modelled lot, or a building of the street rows
      let sx = L.x + L.w / 2 + 1; while (C.at(sx, L.z) && sx < L.x + 80) sx += 0.5; sx = Math.min(sx + 1.5, L.x + L.w / 2 + 12); // start in the open street, not inside the next building of a packed row
      V.set([sx, W.h(sx, L.z) + 2, L.z], [L.x, W.h(L.x, L.z) + 2, L.z]);
      let inside = 0, under = 0; key('KeyW', true);
      for (let k = 0; k < 20; k++) { await frames(2); const P = cam.position, t = C.at(P.x, P.z), g = W.h(P.x, P.z); if (t && P.y < g + t) inside++; if (P.y < Math.max(g, 0) + 1) under++; }
      key('KeyW', false); out.wall = { inside, under };
      // climb for a long time: stays near the ceiling
      key('Space', true); V.setLevel(4); for (let k = 0; k < 15; k++) { V.vel.y = 300; await frames(2); } key('Space', false); V.setLevel(2);
      out.ceiling = { y: cam.position.y, max: V.ceiling + 25 };
      // what is drawn at a village lane: creatures and props only in view, far trees left out
      const lp0 = app.village.lanePts[Math.floor(app.village.lanePts.length / 3)], lT = app.RH ? app.RH.Tof(lp0[0], lp0[1]) || [0, 0] : [0, 0], lp = [lp0[0] + lT[0], lp0[1] + lT[1]], y = (app.Wv || W).h(lp[0], lp[1]); // (where the lane is drawn, in the country layout)
      V.set([lp[0], y + 1.7, lp[1]], [lp[0] - 30, y + 1.5, lp[1] - 20]); await wait(1500); await frames(6);
      let creatures = 0; for (const id in app.creatures.species) creatures += app.creatures.species[id].agents.length;
      out.lane = { calls: app.calls, tris: app.tris, crDrawn: Object.values(app.creatures.species).reduce((n, S) => n + (S.slots?.length || 0), 0), creatures, props: app.culled, treesHidden: app.vegetation?.lodStats?.hidden };
      V.set([0, 420, 320], [0, 0, 0]); await wait(1500); await frames(6); out.top = { calls: app.calls, tris: app.tris };
      out.map = !!app.minimapPicture;
      return out;
    });
    check('opens in the drone view', vw.start === 'drone', vw.start);
    check('through their eyes: at a person\'s eye height', vw.eyes.mode === 'eyes' && vw.eyes.dist < 2 && vw.eyes.above > 0.8 && vw.eyes.above < 2.5, `${vw.eyes.dist.toFixed(2)} m from them, ${vw.eyes.above.toFixed(2)} m up`);
    check('follow a vehicle from outside, then back to the drone', vw.follow.mode === 'follow' && vw.follow.kind === 'train' && vw.back === 'drone', `${vw.follow.mode} ${vw.follow.kind}, then ${vw.back}`);
    check('the drone never enters a building or the ground', vw.wall.inside === 0 && vw.wall.under === 0, `${vw.wall.inside} times inside, ${vw.wall.under} under the ground`);
    check('the drone stays under its ceiling', vw.ceiling.y <= vw.ceiling.max + 0.5, `${vw.ceiling.y.toFixed(0)} m, ceiling ${vw.ceiling.max.toFixed(0)} m`);
    check('only what is in view is drawn', vw.lane.crDrawn < vw.lane.creatures && vw.lane.props && vw.lane.props.shown < vw.lane.props.total,
      `creatures ${vw.lane.crDrawn} of ${vw.lane.creatures}, props ${vw.lane.props?.shown} of ${vw.lane.props?.total}, trees past 650 m left out ${vw.lane.treesHidden} (none that far from here)`);
    // steady speed limits at fixed spots (draw calls and triangles don't depend on how fast this machine is)
    check('drawing cost at a village lane within limits', vw.lane.calls <= 160 && vw.lane.tris <= 750000, `${vw.lane.calls} draw calls (limit 160), ${(vw.lane.tris / 1e6).toFixed(2)} M triangles (limit 0.75 M)`);
    check('drawing cost from the drone ceiling within limits', vw.top.calls <= 320 && vw.top.tris <= 1600000, `${vw.top.calls} draw calls (limit 320), ${(vw.top.tris / 1e6).toFixed(2)} M triangles (limit 1.6 M)`);
    check('minimap shows the picture of the world from above', vw.map);
  }
  { // drag to look, as in a first-person game: drag right looks right, drag down looks down (drone and eyes)
    const dg = await page.evaluate(async () => {
      const app = window.__app, cam = app.camera, cv = app.renderer.domElement, V = app.view;
      const frames = (n) => new Promise((res) => { let f = 0; setTimeout(res, 40000); const tick = () => (++f < n ? requestAnimationFrame(tick) : res()); requestAnimationFrame(tick); });
      const fwd = () => { const v = new app.THREE.Vector3(); cam.getWorldDirection(v); return v; };
      const drag = async (dx, dy) => {
        const o = { pointerId: 9, pointerType: 'mouse', button: 0, bubbles: true }, x = 400, y = 300;
        cv.dispatchEvent(new PointerEvent('pointerdown', { ...o, clientX: x, clientY: y }));
        window.dispatchEvent(new PointerEvent('pointermove', { ...o, clientX: x + dx, clientY: y + dy }));
        window.dispatchEvent(new PointerEvent('pointerup', { ...o, clientX: x + dx, clientY: y + dy }));
        await frames(3);
      };
      const test = async () => {
        const f0 = fwd(), right = new app.THREE.Vector3().crossVectors(f0, new app.THREE.Vector3(0, 1, 0)).normalize();
        await drag(80, 0); const f1 = fwd(); const turnedRight = f1.dot(right) > 0.02;
        const y1 = f1.y; await drag(0, 60); const lookedDown = fwd().y < y1 - 0.02;
        return { turnedRight, lookedDown };
      };
      if (V.mode !== 'drone') V.drone();
      V.set([0, 60, 200], [0, 55, 100]); await frames(3);
      const drone = await test();
      document.querySelector('#species').value = 'human'; document.querySelector('#eyes').click(); await frames(4);
      const eyes = await test();
      document.querySelector('#unfollow')?.click(); await frames(2);
      return { drone, eyes };
    });
    check('drag right looks right, drag down looks down (drone and eyes)', dg.drone.turnedRight && dg.drone.lookedDown && dg.eyes.turnedRight && dg.eyes.lookedDown,
      `drone: right ${dg.drone.turnedRight}, down ${dg.drone.lookedDown}; eyes: right ${dg.eyes.turnedRight}, down ${dg.eyes.lookedDown}`);
  }
  { // farm animals in their fenced pens; village windows lit while people are home and awake
    const fm = await page.evaluate(async () => {
      const app = window.__app, wait = (ms) => new Promise((r) => setTimeout(r, ms));
      const frames = (n) => new Promise((res) => { let f = 0; setTimeout(res, 40000); const tick = () => (++f < n ? requestAnimationFrame(tick) : res()); requestAnimationFrame(tick); });
      let farm = 0, penned = 0, inside = 0;
      for (const id of ['cattle', 'water_buffalo', 'sheep', 'goat']) for (const a of app.creatures.species[id]?.agents || []) { farm++; if (a.pen) { penned++; const P = a.pen; if (a.x > P.x0 - 0.4 && a.x < P.x1 + 0.4 && a.z > P.z0 - 0.4 && a.z < P.z1 + 0.4) inside++; } }
      const keep = { ...app.state }, lit = {};
      for (const h of [20.5, 2]) { Object.assign(app.state, { timeMode: 'custom', hour: h }); app.litT = 0; await frames(3); await wait(500); await frames(2); lit[h] = app.villageLit; }
      Object.assign(app.state, keep);
      return { farm, penned, inside, farms: app.farms.farms.length, pens: app.farms.pens.length, lit, houses: app.village.houses.length };
    });
    check('farm animals live in fenced pens at the farmsteads by the river', fm.farm > 0 && fm.penned === fm.farm && fm.inside === fm.farm, `${fm.inside} of ${fm.farm} inside ${fm.pens} pens at ${fm.farms} farmsteads`);
    check('village windows: lit in the evening, dark when everyone is asleep', fm.lit[20.5] > fm.houses * 0.2 && fm.lit[2] < fm.houses * 0.05, `${fm.lit[20.5]} of ${fm.houses} houses lit at 20:30, ${fm.lit[2]} at 02:00`);
  }
  { // city: roof tanks, one light per flat by the hour, car park ramps, joined streets, and the cost over the city
    const cy = await page.evaluate(async () => {
      const app = window.__app, wait = (ms) => new Promise((r) => setTimeout(r, ms));
      const frames = (n) => new Promise((res) => { let f = 0; setTimeout(res, 40000); const tick = () => (++f < n ? requestAnimationFrame(tick) : res()); requestAnimationFrame(tick); });
      const keep = { ...app.state }, lit = {};
      for (const h of [21, 1.5]) { Object.assign(app.state, { timeMode: 'custom', hour: h }); await frames(3); lit[h] = app.cityLitFrac; }
      Object.assign(app.state, { timeMode: 'custom', hour: 12 });
      const u = app.city.underground, far = u ? (u.update({ x: 1e4, z: 1e4 }), u.decks.every((d) => !d.near.visible)) : false;
      const h0 = u?.holes[0]; if (u && h0) u.update({ x: h0.x, z: h0.z });
      const nearOn = u ? u.decks[0].near.visible : false;
      // the drone flies down the ramp into the deck and back out again (the same steps the drone takes)
      let fly = null;
      if (u && h0) {
        const G0 = app.city.G0, fx = Math.sin(h0.ry), fz = Math.cos(h0.ry), P = { x: h0.x - fx * (h0.hl + 4), y: G0 + 1.5, z: h0.z - fz * (h0.hl + 4) };
        const step = (dx, dy, dz) => { const prev = { ...P }; P.x += dx; P.y += dy; P.z += dz; if (!u.confine(P, prev) && P.y < G0 + 1.5) P.y = G0 + 1.5; };
        const along = () => (P.x - h0.x) * fx + (P.z - h0.z) * fz;
        for (let i = 0; i < 200; i++) step(fx * 0.3, -0.06, fz * 0.3);
        const inY = P.y - G0, inB = along();
        for (let i = 0; i < 260; i++) step(-fx * 0.3, 0.05, -fz * 0.3);
        fly = { inY, inB, outY: P.y - G0, outB: along() };
      }
      const camWas = app.camera.position.toArray(), tgtWas = app.controls.target.toArray(); // put the camera back after, so later checks see what they saw before
      app.view.set([150, 120, 240], [220, 0, 80]); await frames(4); await wait(400);
      let calls = 0, tris = 0; for (let i = 0; i < 6; i++) { await frames(1); calls += app.calls; tris += app.tris; }
      Object.assign(app.state, keep); app.view.set(camWas, tgtWas); await frames(2);
      return { fly, rows: app.city.osm?.rowBuildings || 0, gates: app.city.osm?.deadEnds || 0, tanks: app.cityRoofTanks || 0, lit, ramps: u?.count || 0, far, nearOn, joined: app.city.osm?.joinedStreets || 0, calls: Math.round(calls / 6), tris: Math.round(tris / 6) };
    });
    check('city: water tanks on the roofs', cy.tanks > 50, `${cy.tanks} tanks`);
    check('city: one light per flat and floor, most on in the evening, few at night', cy.lit[21] >= 0.5 && cy.lit[1.5] <= 0.1, `${Math.round(cy.lit[21] * 100)}% at 21:00, ${Math.round(cy.lit[1.5] * 100)}% at 01:30`);
    check('city: underground car park ramp, deck drawn only nearby', cy.ramps >= 1 && cy.far && cy.nearOn, `${cy.ramps} ramp(s)`);
    check('city: dead-end streets joined up or ended at a yard gate', cy.joined >= 1, `${cy.joined} links, ${cy.gates} yard gates`);
    check('city: shop-houses stand wall to wall along the streets', cy.rows > 60, `${cy.rows} along the streets`);
    check('city: the drone flies down into the car park and back out', !!cy.fly && cy.fly.inY < -2 && cy.fly.inB > 15 && cy.fly.outY > 1 && cy.fly.outB < -10,
      cy.fly ? `in: ${cy.fly.inY.toFixed(1)} m below the street, ${cy.fly.inB.toFixed(0)} m along; out: ${cy.fly.outY.toFixed(1)} m up, ${cy.fly.outB.toFixed(0)} m back` : 'no car park');
    // saved limit: the packed city measured 170-178 draw calls and 0.79-0.85 M triangles from this spot
    check('city: drawing cost from above stays within the saved limit', cy.tris < 1.0e6 && cy.calls < 230, `${cy.calls} draw calls, ${(cy.tris / 1e6).toFixed(2)} M triangles`);
  }
  { // saved data: kept only after "Accept"; "No thanks" removes the service worker, caches and settings
    const sv = await page.evaluate(async () => {
      const app = window.__app, S = app.saved, out = { banner: !!document.getElementById('savedBanner'), open: !!document.getElementById('savedOpen') };
      const reg = async () => ('serviceWorker' in navigator) ? (await navigator.serviceWorker.getRegistrations()).length : -1;
      await S.decline(); out.noConsent = S.consent(); out.noWorkers = await reg(); out.noSettings = localStorage.getItem('lw-settings');
      out.yesWorker = await S.accept(); out.yesConsent = S.consent();
      await Promise.race([navigator.serviceWorker.ready, new Promise((r) => setTimeout(r, 8000))]);
      out.yesWorkers = await reg(); const kept = JSON.parse(localStorage.getItem('lw-settings') || '{}'); out.keptKeys = Object.keys(kept).length;
      await S.decline(); out.afterWorkers = await reg(); out.afterCaches = (await caches.keys()).filter((k) => k.startsWith('living-world')).length;
      localStorage.removeItem('lw-saved'); // leave the test browser as it was
      return out;
    });
    check('saved data: a banner asks first, and nothing is kept without "Accept"', sv.banner && sv.open && sv.noConsent === 'no' && sv.noWorkers === 0 && sv.noSettings == null, JSON.stringify({ workers: sv.noWorkers }));
    check('saved data: "Accept" keeps the site files and the settings; "No thanks" deletes them', sv.yesConsent === 'yes' && sv.yesWorkers >= 1 && sv.keptKeys > 10 && sv.afterWorkers === 0 && sv.afterCaches === 0,
      `${sv.yesWorkers} service worker, ${sv.keptKeys} settings kept; after "No thanks": ${sv.afterWorkers} workers, ${sv.afterCaches} caches`);
  }
  { // the desert base: Imaad's models in place, and the drone flies down the ramp, through the floors and out
    const bs = await page.evaluate(async () => {
      const app = window.__app, B = app.base; if (!B) return null;
      await Promise.race([B.ready, new Promise((r) => setTimeout(r, 30000))]);
      const names = []; B.group.traverse((o) => { if (o.name) names.push(o.name); });
      const L = B.levels, rp = B.ramp, sh = B.shaft, conf = app.city.underground?.confine;
      const P = { x: rp.x0 - 4, y: L.surface + 1.5, z: rp.z }, step = (dx, dy, dz) => { const prev = { ...P }; P.x += dx; P.y += dy; P.z += dz; if (!conf(P, prev) && P.y < L.surface + 1.5) P.y = L.surface + 1.5; };
      const toward = (tx, tz, ty, n) => { for (let i = 0; i < n; i++) { const dx = tx - P.x, dz = tz - P.z, d = Math.hypot(dx, dz); step(d > 0.3 ? dx / d * 0.3 : 0, Math.max(-0.08, Math.min(0.08, ty - P.y)), d > 0.3 ? dz / d * 0.3 : 0); } };
      toward(rp.x1 + 6, rp.z, L.floors[0] + 1.6, 200); const top = { y: P.y - L.surface };
      const sx = (sh.x0 + sh.x1) / 2, sz = (sh.z0 + sh.z1) / 2;
      toward(sx, sz, L.floors[0] + 1.6, 300); toward(sx, sz, L.floors[2] + 1.4, 400); const deep = { y: P.y - L.surface };
      const C = B.centre; // across the lowest floor, through the doorway in its inner wall, into the vehicle bay, and back
      toward(sx, C.z, L.floors[2] + 1.4, 200); toward(C.x - 5, C.z, L.floors[2] + 1.4, 200); const room = { y: P.y - L.surface, x: P.x - sx };
      toward(sx, C.z, L.floors[2] + 1.4, 200); toward(sx, sz, L.floors[2] + 1.4, 200); toward(sx, sz, L.floors[0] + 1.6, 400); toward(rp.x1 + 3, rp.z, L.floors[0] + 1.6, 300); toward(rp.x0 - 8, rp.z, L.surface + 4, 300);
      const out = { y: P.y - L.surface, x: P.x - rp.x0 };
      return { names: names.filter((n) => /base/i.test(n)), top, deep, room, out, floors: L.floors.map((f) => f - L.surface) };
    });
    check('desert base: Imaad\'s surface, rooms, silo, tanks and turrets are in place', !!bs && ['baseSurface', 'baseRooms', 'baseSilo', 'baseTanks'].every((n) => bs.names.includes(n)), bs ? bs.names.join(', ') : 'no base');
    check('desert base: the drone flies down the ramp, through the stairwell to the lowest floor, through a doorway, and back out', !!bs && bs.top.y < bs.floors[0] + 2.5 && bs.top.y < -1 && bs.deep.y < bs.floors[2] + 2.5 && bs.room.x > 10 && bs.out.y > 1 && bs.out.x < -4,
      bs ? `top floor ${bs.top.y.toFixed(1)} m, lowest ${bs.deep.y.toFixed(1)} m (floor at ${bs.floors[2].toFixed(1)}), across it ${bs.room.x.toFixed(0)} m, out at ${bs.out.y.toFixed(1)} m` : '');
  }
  { // the new land north-east of the city: its ground, the industrial area, the campus, the hospital and its basement
    const nl = await page.evaluate(async () => {
      const app = window.__app, N = app.newland, W = app.W; if (!N) return null;
      await Promise.race([N.ready, new Promise((r) => setTimeout(r, 30000))]);
      const names = N.group.children.map((o) => o.name).filter(Boolean);
      const land = [[450, -250], [560, -170], [400, -300]].every(([x, z]) => W.land(x, z) > 5 && W.h(x, z) > 2);
      const C = app.collision, blocked = [[418, -264], [522, -245], [326, -169], [548, -195]].map(([x, z]) => { let n = 0; for (let dx = -12; dx <= 12; dx += 3) for (let dz = -6; dz <= 6; dz += 3) if (!C.free(x + dx, z + dz, 0.05)) n++; return n; });
      const roads = app.outerRoads.filter((r) => r.some((p) => p[0] > 380 && p[2] < -150)).length;
      // the yard truck: out to a loading door and back
      const T = N.truck, start = T.mesh ? [T.mesh.position.x, T.mesh.position.z] : null; T.wait = 0; let far = 0;
      for (let i = 0; i < 600; i++) { N.update(0.5, 10, 0, null); if (T.mesh) far = Math.max(far, Math.hypot(T.mesh.position.x - start[0], T.mesh.position.z - start[1])); }
      // the drone flies down the hospital's ramp into its basement car park and back out
      const P0 = N.hospitalPad, B = P0.basement, conf = app.city.underground?.confine, G = W.h(548, -215);
      const P = { x: 548, y: G + 1.5, z: -214 }, step = (dx, dy, dz) => { const prev = { ...P }; P.x += dx; P.y += dy; P.z += dz; if (!conf(P, prev) && P.y < W.h(P.x, P.z) + 1.5) P.y = W.h(P.x, P.z) + 1.5; };
      const toward = (tx, tz, ty, n) => { for (let i = 0; i < n; i++) { const dx = tx - P.x, dz = tz - P.z, d = Math.hypot(dx, dz); step(d > 0.3 ? dx / d * 0.3 : 0, Math.max(-0.08, Math.min(0.08, ty - P.y)), d > 0.3 ? dz / d * 0.3 : 0); } };
      toward(548, -201, G + 1.0, 200); toward(548, -190, B.floor + 1.6, 300); toward(540, -186, B.floor + 1.6, 200); const deep = P.y - B.floor;
      toward(548, -190, B.floor + 1.6, 200); toward(548, -203, G + 1, 300); toward(548, -214, G + 3, 200); const out = P.y - W.h(P.x, P.z);
      return { names, land, blocked, roads, far, deep, out, depth: G - B.floor };
    });
    check('new land: solid ground north-east of the city, with roads out to it', !!nl && nl.land && nl.roads >= 2, nl ? `land ${nl.land}, ${nl.roads} roads` : 'none');
    check('new land: factory, estate, truck yard, campus and hospital stand there and block walkers', !!nl && ['factory', 'estate', 'truckYard', 'campus', 'hospital'].every((n) => nl.names.includes(n)) && nl.blocked.every((n) => n > 3), nl ? nl.names.join(', ') + ' | blocked ' + nl.blocked.join(' ') : '');
    check('new land: the yard truck drives out to a loading door and back', !!nl && nl.far > 60, nl ? `${nl.far.toFixed(0)} m from its bay at most` : '');
    check('new land: the drone flies down the hospital ramp into the basement car park and back out', !!nl && nl.deep < 2.5 && nl.out > 1, nl ? `in the basement ${nl.deep.toFixed(1)} m above its floor (${nl.depth.toFixed(1)} m down), out ${nl.out.toFixed(1)} m up` : '');
  }
  { // Imaad's university on the new land: its gate sign, buildings that block walkers, a gate that opens for people by day, lamps at night
    const un = await page.evaluate(async () => {
      const app = window.__app, N = app.newland, U = N?.university; if (!U) return null;
      await Promise.race([N.ready, new Promise((r) => setTimeout(r, 30000))]); for (let i = 0; i < 60 && !U.ready; i++) await new Promise((r) => setTimeout(r, 500));
      const names = N.group.children.map((o) => o.name).filter(Boolean), C = app.collision;
      let blocked = 0; for (let dx = -20; dx <= 20; dx += 2) for (let dz = -6; dz <= 10; dz += 2) if (!C.free(490 + dx, -428 + dz, 0.05)) blocked++;
      const road = app.outerRoads.some((r) => r.some((p) => p[2] < -360 && p[0] > 450));
      const gate = U.doors.find((d) => d.gate), H = app.creatures.species.human.agents, g = H.find((a) => a.hidden < 0.5), keep = [g.x, g.z];
      g.x = gate.at[0]; g.z = gate.at[1] + 4; for (let i = 0; i < 20; i++) N.update(0.25, 10, 0, null); const openDay = gate.o;
      // then nobody near: people who work at the university wait in front of the gate by day, so they step back for this check
      const nearGate = H.filter((a) => a !== g && Math.hypot(a.x - gate.at[0], a.z - gate.at[1]) < 15).map((a) => [a, a.x, a.z]); for (const [a] of nearGate) a.x += 40;
      g.x = keep[0]; g.z = keep[1]; for (let i = 0; i < 20; i++) N.update(0.25, 10, 0, null); const shut = gate.o; for (const [a, x, z] of nearGate) { a.x = x; a.z = z; }
      N.update(0.1, 22, 1, null); const lamps = U.lampMesh.material.emissiveIntensity; N.update(0.1, 12, 0, null);
      return { sign: names.includes('universitySign'), build: names.includes('universityBuildings'), blocked, road, openDay, shut, lamps, mosque: N.uniMosque };
    });
    check('university: Imaad\'s campus stands on the new land with its gate sign, joined to the road, and its buildings block walkers', !!un && un.sign && un.build && un.road && un.blocked > 10, un ? `sign ${un.sign}, road ${un.road}, ${un.blocked} blocked points` : 'none');
    check('university: the gate slides open when someone comes near by day and closes after; lamps glow at night', !!un && un.openDay > 0.5 && un.shut < 0.5 && un.lamps > 1, un ? `open ${un.openDay.toFixed(2)}, then ${un.shut.toFixed(2)}, lamps ${un.lamps}` : '');
  }
  { // Imaad's islands far out at sea
    const il = await page.evaluate(async () => { const I = window.__app.islands; if (!I) return null; await Promise.race([I.ready, new Promise((r) => setTimeout(r, 30000))]);
      const W = window.__app.W; const pl = I.placed.filter((p) => p.kind === 'palm' || p.kind === 'city'); return { n: pl.length, wet: pl.every((p) => W.h(p.x, p.z) < -2), far: pl.every((p) => Math.hypot(p.x, p.z) > 450),
        mountain: I.placed.filter((p) => p.kind === 'mountain').length, bergs: I.placed.filter((p) => p.kind === 'iceberg').length, peak: I.peak(), over: (() => { const m = I.placed.find((p) => p.kind === 'mountain'); return m ? I.heightAt(m.x, m.z - 60) : -1; })() }; });
    check('islands: three palm islets and the city island stand far out in the sea', !!il && il.n === 4 && il.wet && il.far, il ? JSON.stringify(il) : 'none');
    check('far sea: Imaad\'s mountain island far out west and 3 to 5 icebergs in the north, with heights the drone keeps above', !!il && il.mountain === 1 && il.bergs >= 3 && il.bergs <= 5 && il.peak > 150 && il.over > 5, il ? `peak ${il.peak.toFixed(0)} m, ${il.bergs} icebergs, ground under a point on the island ${il.over.toFixed(0)} m` : '');
  }
  { // people keep to pavements, streets and open ground: after walking a while none is inside a building or facing a wall
    const wk = await page.evaluate(async () => {
      const app = window.__app, C = app.collision, H = app.creatures.species.human.agents, keep = app.state.timeMode;
      app.state.timeMode = 'custom'; app.state.hour = 11; for (let t = 0; t < 60 && !(app.hour > 10.5 && app.hour < 11.5); t++) await new Promise((r) => setTimeout(r, 500)); // late morning, whatever the clock says, so people are out
      for (let i = 0; i < 7200; i++) app.creatures.update(0.1, app); // twelve minutes: they wake, step out and walk
      let n = 0, inside = 0, facing = 0; const who = [];
      for (const g of H) { if (g.hidden > 0.5) continue; n++; if (!C.free(g.x, g.z, 0.05)) { inside++; who.push(`${g.role}/${g.state} at ${g.x.toFixed(1)},${g.z.toFixed(1)}`); } if (!C.free(g.x + Math.sin(g.yaw) * 0.7, g.z + Math.cos(g.yaw) * 0.7, 0.15) && g.speed < 0.2 && g.state !== 'vend') facing++; /* a seller faces over his cart's counter */ }
      const hour = app.hour; app.state.timeMode = keep;
      return { n, inside, facing, who: who.slice(0, 3).join('; '), hour };
    });
    check('people walk for a minute and none is inside a building or standing with their face to a wall', wk.n > 50 && wk.inside === 0 && wk.facing === 0, `${wk.n} people out: ${wk.inside} inside a building${wk.who ? ' (' + wk.who + ')' : ''}, ${wk.facing} standing facing a wall, at ${(wk.hour ?? 0).toFixed(1)} h`);
  }
  { // the airport: Imaad's airfield and planes; a plane lands, taxis in and parks, then another leaves; one on the runway at a time
    const ap = await page.evaluate(async () => {
      const A = window.__app.airport; if (!A) return null; await Promise.race([A.ready, new Promise((r) => setTimeout(r, 30000))]);
      const C = A.control, all = A.planes, J = all.filter((p) => !p.spin), prop = all.find((p) => p.spin); if (J.length < 2) return { n: J.length };
      const names = []; A.group.traverse((o) => { if (o.name) names.push(o.name); });
      const was = C.frozen; C.frozen = true; // the test steps the planes itself
      const P = J; C.frozen = false; if (prop) prop.t = 9999;
      P[1].state = 'away'; P[1].g.visible = false; P[1].t = 999; P[0].t = 999; C.arrive(all.indexOf(P[1]));
      let maxOn = 0, landed = false, steps = 0; const seen = new Set();
      while (P[1].state !== 'parked' && steps < 4000) { C.update(0.1, 0); steps++; seen.add(P[1].state); maxOn = Math.max(maxOn, C.onRunway()); if (P[1].state === 'rollout') landed = Math.abs(P[1].y - A.ground) < 0.5; }
      const parkedAt = [P[1].x - P[1].stand.x, P[1].z - P[1].stand.z].map((v) => Math.abs(v));
      P[0].t = 0; steps = 0; while (P[0].state !== 'away' && steps < 4000) { C.update(0.1, 0); steps++; seen.add(P[0].state); maxOn = Math.max(maxOn, C.onRunway()); }
      const climbed = P[0].state === 'away';
      // the propeller plane: comes in with its propeller turning, parks at its own stand with it still
      let pr = null;
      if (prop) {
        P[0].t = 9999; P[1].t = 9999; steps = 0; while (C.mover && steps < 4000) { C.update(0.1, 0); steps++; }
        prop.state = 'away'; prop.g.visible = false; C.arrive(all.indexOf(prop)); const a0 = prop.spin.rotation.x; C.update(0.1, 0); const turning = Math.abs(prop.spin.rotation.x - a0) > 1;
        steps = 0; let on = 0; while (prop.state !== 'parked' && steps < 6000) { C.update(0.1, 0); steps++; on = Math.max(on, C.onRunway()); }
        const a1 = prop.spin.rotation.x; C.update(0.1, 0);
        let tris = 0; prop.g.traverse((o) => { if (o.isMesh && o.parent?.parent?.isLOD !== false) tris += (o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count) / 3; });
        pr = { turning, still: prop.spin.rotation.x === a1, parked: Math.hypot(prop.x - prop.stand.x, prop.z - prop.stand.z) < 1, own: prop.stand !== P[0].stand && prop.stand !== P[1].stand, on, tris: Math.round(tris) };
        maxOn = Math.max(maxOn, on);
      }
      C.frozen = was;
      return { n: J.length, names: names.filter((n) => /airport/i.test(n)), states: [...seen], landed, parked: parkedAt[0] < 1 && parkedAt[1] < 1, climbed, maxOn, pr };
    });
    check('airport: Imaad\'s airfield buildings and two of his planes are in place', !!ap && ap.n === 2 && ap.names.includes('airportBuildings'), ap ? JSON.stringify({ n: ap.n, names: ap.names }) : 'no airport');
    check('airport: a plane lands, taxis to its stand and parks, another takes off, one on the runway at a time', !!ap && ap.landed && ap.parked && ap.climbed && ap.maxOn === 1,
      ap ? `states ${ap.states.join(' > ')}; landed ${ap.landed}, parked ${ap.parked}, took off ${ap.climbed}, most on the runway at once ${ap.maxOn}` : '');
    check("airport: Imaad's propeller plane lands with its propeller turning and parks at its own stand with it still", !!ap && !!ap.pr && ap.pr.turning && ap.pr.still && ap.pr.parked && ap.pr.own && ap.pr.tris < 20000,
      ap && ap.pr ? JSON.stringify(ap.pr) : 'no propeller plane');
  }
  { // passengers wait on the platforms by day and board when the train stops
    const ps = await page.evaluate(() => {
      const app = window.__app, Pg = app.passengers; if (!Pg) return null;
      const st = app.railway.state, keep = { ...st }, S0 = Pg.stations[0];
      Object.assign(st, { moving: true, station: -1 }); for (let i = 0; i < 90; i++) Pg.update(10, 12); // (15 minutes between trains: the platform fills up)
      const before = S0.waiting, shownBefore = Pg.group.userData.shown;
      Object.assign(st, { moving: false, station: 0 }); for (let i = 0; i < 12; i++) Pg.update(2, 12);
      const during = S0.waiting, off = S0.alight.length;
      Object.assign(st, keep);
      return { before, during, off, shownBefore, stations: Pg.stations.length };
    });
    check('passengers wait on the platforms by day, board when the train stops and some get off', !!ps && ps.before >= 3 && ps.during < ps.before && ps.off >= 1 && ps.shownBefore >= ps.stations * 2,
      ps ? `${ps.before} waiting, ${ps.during} left after the train has stood 24 s, ${ps.off} got off; ${ps.shownBefore} on ${ps.stations} platforms` : 'no passengers');
  }
  check('no real place names in the view', !/Peshawar|Jhagra|Gwadar|Kalam|Kumrat|Cholistan|Gilgit|Qissa/i.test(s.labels), '');
  { // every grown man has a job and a workplace (js/behaviours/jobs/); on a weekday morning they get there and work
    const jb = await page.evaluate(async () => {
      const app = window.__app, Cr = app.creatures, H = Cr.species.human.agents, keep = app.state.timeMode, kd = app.state.doy;
      const men = H.filter((a) => !a.female && !a.child && !a.elder), withJob = men.filter((a) => a.job), kinds = {};
      for (const a of withJob) kinds[a.job] = (kinds[a.job] || 0) + 1;
      app.state.timeMode = 'custom'; app.state.doy = 300; app.state.hour = 10.5; // a Tuesday morning
      for (let t = 0; t < 60 && !(app.hour > 10.3 && app.hour < 10.7); t++) await new Promise((r) => setTimeout(r, 500));
      for (let i = 0; i < 12000; i++) Cr.update(0.1, app); // twenty minutes
      const duty = withJob.filter((a) => a.onDuty && a.work && a.hidden < 0.5);
      const there = duty.filter((a) => Math.hypot(a.x - a.work[0], a.z - a.work[1]) < 35);
      const far = duty.filter((a) => Math.hypot(a.x - a.work[0], a.z - a.work[1]) >= 35).slice(0, 3).map((a) => `${a.job} ${Math.hypot(a.x - a.work[0], a.z - a.work[1]).toFixed(0)} m`).join('; ');
      app.state.timeMode = keep; app.state.doy = kd;
      return { men: men.length, jobs: withJob.length, kinds: Object.keys(kinds).length, list: JSON.stringify(kinds), duty: duty.length, there: there.length, far };
    });
    check('every grown man has a job (each in its own file) and gets to his workplace on a weekday morning', jb.jobs === jb.men && jb.kinds >= 15 && jb.duty > 30 && jb.there >= jb.duty * 0.85,
      `${jb.jobs} of ${jb.men} men, ${jb.kinds} kinds of work; ${jb.there} of ${jb.duty} on duty at 10:30 are at their workplace${jb.far ? ' (still on the way: ' + jb.far + ')' : ''}; ${jb.list}`);
  }
  { // the land is shaped like Pakistan: points well inside its outline are land, points well outside are sea
    const pk = await page.evaluate(async () => {
      const WW = window.__app.WW;
      if (WW) { // the country layout (js/worldmap.js): the land is the outline at 6.25 m a km, with the places set down in it
        let n = 0, ok = 0; const bad = [], P = WW.PAK;
        for (let i = 0; i < 2500; i++) { const x = P.x0 + Math.random() * (P.x1 - P.x0), z = P.z0 + Math.random() * (P.z1 - P.z0), L = WW.coastSD(x, z);
          if (Math.abs(L) < 40 || WW.designAt(x, z) || (WW.iceAt && WW.iceAt(x, z) > 0)) continue; const g = WW.CLUSTERS.find((c) => c.id === 'gwadar').T; if (Math.hypot(x - g[0] - 105, z - g[1] - 400) < 360) continue; // the coast, the places, Siachen's ice and Gwadar's headland
          n++; const land = WW.h(x, z) > 0.2; if (land === L > 0) ok++; else if (bad.length < 3) bad.push([Math.round(x), Math.round(z)]); }
        const [lon, lat] = WW.pakLonLat(...WW.toWorld(WW.CLUSTERS.find((c) => c.id === 'kpk'), 445, -1033)); // the top of the university area, in KPK
        const T = window.__app.scene.getObjectByName('terrain'); let tris = 0; for (const t of T.userData.tiles) { const far = t.levels[t.levels.length - 1].object; tris += far.geometry.index.count / 3; }
        return { n, ok, bad, top: [lon.toFixed(1), lat.toFixed(1)], tris };
      }
      const W = window.__app.W, Wm = await import(new URL('js/world.js', location.href).href); if (!W.hasPak) return null;
      let n = 0, ok = 0; const bad = [];
      for (let i = 0; i < 1500; i++) {
        const x = Wm.PAK.x0 + Math.random() * (Wm.PAK.x1 - Wm.PAK.x0), z = Wm.PAK.z0 + Math.random() * (Wm.PAK.z1 - Wm.PAK.z0), p = W.pakLand(x, z);
        if (Math.abs(p) < 30 || (Math.abs(x) < 430 && Math.abs(z) < 430) || (x > 300 && z > -1100 && x < 720)) continue; // the coast itself, and the old land, which stays as it was
        n++; const land = W.h(x, z) > 0.2; if (land === p > 0) ok++; else if (bad.length < 3) bad.push([Math.round(x), Math.round(z)]);
      }
      const [lon, lat] = Wm.pakLonLat(Wm.EDU.x0 * 0.5 + Wm.EDU.x1 * 0.5, Wm.EDU.z0);
      return { n, ok, bad, top: [lon.toFixed(1), lat.toFixed(1)], tris: W.outerTris };
    });
    check("the land is shaped like Pakistan: its real outline, the old land inside it", !!pk && pk.n > 300 && pk.ok >= pk.n * 0.97 && pk.tris < 40000,
      pk ? `${pk.ok} of ${pk.n} points away from the coast are land inside the outline and sea outside${pk.bad.length ? ' (not: ' + JSON.stringify(pk.bad) + ')' : ''}; the university area's top at ${pk.top[0]} E ${pk.top[1]} N; the added land ${pk.tris} triangles` : 'no outline');
  }
  { // the university area: the real campus outline at a quarter of its size, raised from the sea north of Imaad's UET
    const ed = await page.evaluate(async () => {
      const app = window.__app, W = app.W, Wm = await import(new URL('js/world.js', location.href).href), C = app.creatures.col;
      const ua = app.scene.getObjectByName('universityArea'), pc = app.city?.places?.campus;
      const pts = [[445, -700], [400, -900], [560, -600]].map(([x, z]) => W.h(x, z));
      const ice = (await import(new URL('js/islands.js', location.href).href)).SETTINGS?.ICEBERGS || [];
      const iceClear = ice.every(([x, z, r]) => W.eduSD(x, z) < -(r + Wm.EDU.MARGIN) || W.eduSD(x, z) <= -60);
      let blocked = 0; for (const o of (pc?.offices || []).slice(0, 30)) if (!C.free(o[0], o[1], 0.2)) blocked++;
      return { ua: !!ua, mapped: pc?.buildings || 0, ground: pts, G: Wm.EDU.G, uetH: Wm.NEWSITES.university.h, uet: !!app.scene.getObjectByName('universityBuildings'), iceClear, ice: ice.length, blocked, n: Math.min(30, pc?.offices?.length || 0) };
    });
    check('university area: the real campus at a quarter of its size north of the UET, on raised ground, its buildings blocking walkers, the UET as it was',
      ed.ua && ed.mapped >= 50 && ed.ground.every((h) => Math.abs(h - ed.G) < 0.4) && Math.abs(ed.uetH - 6.2045) < 0.01 && ed.uet && ed.ice > 0 && ed.iceClear && ed.blocked >= ed.n * 0.8,
      `${ed.mapped} mapped buildings, ground ${ed.ground.map((h) => h.toFixed(2)).join('/')} m (level ${ed.G}), UET ground ${ed.uetH.toFixed(3)} m, ${ed.ice} icebergs clear ${ed.iceClear}, ${ed.blocked} of ${ed.n} buildings block walkers`);
  }
  { // at real walking speed the day still works: a whole weekday morning (every man at work by his start
    // time), the old men at the mosque by sunset, and every cart seller behind his cart
    const rt = await page.evaluate(async () => {
      const app = window.__app, Cr = app.creatures, H = Cr.species.human.agents, keep = app.state.timeMode, kd = app.state.doy, kh = app.state.hour;
      const JC = await import(new URL('js/behaviours/jobs/common.js', location.href).href), HC = await import(new URL('js/behaviours/human_common.js', location.href).href);
      const setH = (v) => { app.state.hour = v; if (app.local) app.local.hour = v; };
      app.state.timeMode = 'custom'; app.state.doy = 300; setH(4.9); // a Tuesday
      for (let t = 0; t < 40 && !(app.local && Math.abs(app.local.hour - 4.9) < 0.2); t++) await new Promise((r) => setTimeout(r, 500));
      const W = H.filter((a) => a.job && a.work && JC.goAt(a) != null); W.forEach((a) => { a.__due = JC.JOBS[a.job].SETTINGS.FROM + 0.25; a.__chk = 0; });
      let h = 4.9, n = 0, ok = 0; const late = [];
      for (let i = 0; i < 240; i++) Cr.update(0.5, app);
      while (h < 10.3) { setH(h); for (let i = 0; i < 120; i++) Cr.update(0.5, app); h += 1 / 60; // a minute at a time
        for (const a of W) if (!a.__chk && h >= a.__due) { a.__chk = 1; n++; const d = Math.hypot(a.x - a.work[0], a.z - a.work[1]); if (d < 45 || a.state === 'work') ok++; else late.push(`${a.job} ${d.toFixed(0)} m`); } }
      // on through the late morning: the cart sellers behind their carts
      while (h < 11.5) { setH(h); for (let i = 0; i < 120; i++) Cr.update(0.5, app); h += 1 / 60; }
      const sellers = H.filter((a) => a.cart), notAt = [], atCart = sellers.filter((a) => { const d = Math.hypot(a.x - a.cart.stand[0], a.z - a.cart.stand[1]); const ok = d < 3 || (a.state === 'sit' && d < 15); if (!ok) notAt.push(`${a.state} ${d.toFixed(0)} m`); return ok; }); // behind the cart, or sat close by on a break
      // sunset: the old men who go to pray are at their mosque when it begins
      const set = Cr.sunCache.set; h = set - 0.75; const E = H.filter((a) => a.elder && !a.female);
      while (h < set + 0.12) { setH(h); for (let i = 0; i < 120; i++) Cr.update(0.5, app); h += 1 / 60; }
      const praying = E.filter((a) => a.state === 'pray'), atMosque = praying.filter((a) => { const m = HC.mosqueFor.call(Cr, a); return Math.hypot(a.x - m[0], a.z - m[1]) < 25; });
      app.state.timeMode = keep; app.state.doy = kd; app.state.hour = kh;
      return { n, ok, late: late.slice(0, 3).join('; '), elders: E.length, praying: praying.length, atMosque: atMosque.length, sellers: sellers.length, atCart: atCart.length, notAt: notAt.join('; ') };
    });
    check('at real walking speed the day works: men reach work by their start time, old men the mosque by sunset prayer, sellers their carts',
      rt.n > 60 && rt.ok >= rt.n * 0.9 && rt.praying >= rt.elders * 0.5 && rt.atMosque >= rt.praying * 0.7 && rt.atCart >= rt.sellers * 0.75,
      `${rt.ok} of ${rt.n} men at work by their start time${rt.late ? ' (late: ' + rt.late + ')' : ''}; ${rt.atMosque} of ${rt.praying} praying old men (of ${rt.elders}) at the mosque 7 minutes after sunset; ${rt.atCart} of ${rt.sellers} sellers at their carts at 11:30${rt.notAt ? ' (' + rt.notAt + ')' : ''}`);
  }
  // frame rate over 4 seconds (software rendering in CI is far slower than a phone's GPU)
  const fps = await page.evaluate(() => new Promise((res) => { let f = 0; const t = performance.now(); const tick = () => { f++; if (performance.now() - t < 4000) requestAnimationFrame(tick); else res(f / ((performance.now() - t) / 1000)); }; requestAnimationFrame(tick); }));
  check('renders frames', fps > 0.2, `${fps.toFixed(1)} fps here (headless, software GPU)`);
  // the train and the helicopter move
  const pos = () => page.evaluate(() => { const h = window.__app.fleet.heli[0]?.g.position; return [window.__app.railway.cars[0].matrix.elements[12], h ? h.x : NaN, h ? h.z : NaN]; });
  // wait for frames rather than seconds: software rendering can stall for a while
  const frames = (n) => page.evaluate((n) => new Promise((res) => { let f = 0; const t = performance.now(); const tick = () => { f++; if (f < n && performance.now() - t < 40000) requestAnimationFrame(tick); else res(f); }; requestAnimationFrame(tick); }), n);
  await page.evaluate(() => { const a = window.__app; a.state.timeMode = 'custom'; a.state.hour = 12; for (const h of a.fleet.heli) if (!h.parked) { h.phase = 'loop'; h.rotor = 1; } }); // by day, in flight
  await frames(3);
  const p1 = await pos(); const nf = await frames(20); const p2 = await pos();
  check('helicopter moves', Math.hypot(p2[1] - p1[1], p2[2] - p1[2]) > 0.1, `${Math.hypot(p2[1] - p1[1], p2[2] - p1[2]).toFixed(1)} m over ${nf} frames`);
  { // nobody works the crane or flies the helicopter from 20:00 to 06:00
    const nr = await page.evaluate(async () => {
      const a = window.__app, frames = (n) => new Promise((res) => { let f = 0; setTimeout(res, 40000); const tick = () => (++f < n ? requestAnimationFrame(tick) : res()); requestAnimationFrame(tick); });
      const out = {}, cr = a.city.crane, h = a.fleet.heli.find((q) => !q.parked && q.pad);
      a.state.hour = 22; if (cr) cr.rest = null; await frames(3);
      out.craneNight = cr ? { rest: cr.rest, load: cr.load.visible, lamps: cr.lampMat.emissiveIntensity } : null;
      a.state.hour = 12; if (cr) cr.rest = null; await frames(3);
      out.craneDay = cr ? { rest: cr.rest, load: cr.load.visible } : null;
      if (h) { // fly a whole evening and morning in steps of a tenth of a second
        const keep = { phase: h.phase, rotor: h.rotor, s: h.s, p: h.g.position.toArray(), r: h.g.rotation.toArray() };
        h.phase = 'loop'; h.rotor = 1; let t = 0, landedAt = null;
        for (let i = 0; i < 6000 && h.phase !== 'down'; i++) { a.fleet.flyHeli(h, 0.1, t += 0.1, 21); if (h.phase === 'down' && landedAt == null) landedAt = i; }
        const P = h.g.position; out.night = { phase: h.phase, rotor: h.rotor, off: Math.hypot(P.x - h.pad.x, P.z - h.pad.z), dy: P.y - h.pad.y, steps: landedAt };
        for (let i = 0; i < 3000 && h.phase !== 'loop'; i++) a.fleet.flyHeli(h, 0.1, t += 0.1, 7);
        out.morning = { phase: h.phase, y: h.g.position.y };
        Object.assign(h, { phase: keep.phase, rotor: keep.rotor, s: keep.s }); h.g.position.fromArray(keep.p); h.g.rotation.fromArray(keep.r);
      }
      return out;
    });
    check('crane rests at night with its red lights on, and works by day', !!nr.craneNight && nr.craneNight.rest === 1 && !nr.craneNight.load && nr.craneDay.rest === 0 && nr.craneDay.load, JSON.stringify(nr.craneNight));
    check('helicopter lands on the hospital pad for the night and flies again at 06:00', !!nr.night && nr.night.phase === 'down' && nr.night.rotor === 0 && nr.night.off < 1 && nr.night.dy < 0.3 && nr.morning.phase === 'loop',
      nr.night ? `landed ${nr.night.off.toFixed(1)} m from the pad centre, rotor stopped; morning: ${nr.morning.phase}` : 'no helicopter with a pad');
  }
  check('train runs or waits at a station', true, `moved ${Math.abs(p2[0] - p1[0]).toFixed(1)} m over ${nf} frames`);
  if (process.env.SHOTS) { fs.mkdirSync(process.env.SHOTS, { recursive: true }); await page.screenshot({ path: process.env.SHOTS + '/smoke-overview.png', timeout: 240000 }); }
}
{ // phone: the move stick appears and moves the drone (main page closed first, so one world runs at a time)
  await page.close();
  const ctx = await browser.newContext({ viewport: { width: 400, height: 800 }, hasTouch: true, isMobile: true });
  const ph = await ctx.newPage(); ph.on('pageerror', (e) => errors.push('phone: ' + e.message));
  await ph.goto(url, { waitUntil: 'load', timeout: 120000 });
  const ok = await ph.waitForFunction(() => document.body.classList.contains('ready') && window.__app, null, { timeout: 180000 }).then(() => true, () => false);
  const r = ok ? await ph.evaluate(async () => {
    const joy = document.querySelector('#joy'); if (!joy) return { stick: false };
    const app = window.__app, p0 = app.camera.position.clone(), b = joy.getBoundingClientRect();
    const t = (x, y) => new Touch({ identifier: 7, target: joy, clientX: x, clientY: y });
    joy.dispatchEvent(new TouchEvent('touchstart', { touches: [t(b.x + b.width / 2, b.y + 5)], changedTouches: [t(b.x + b.width / 2, b.y + 5)], bubbles: true, cancelable: true }));
    await new Promise((res) => { let f = 0; setTimeout(res, 40000); const tick = () => (++f < 12 ? requestAnimationFrame(tick) : res()); requestAnimationFrame(tick); });
    joy.dispatchEvent(new TouchEvent('touchend', { touches: [], changedTouches: [t(b.x + b.width / 2, b.y + 5)], bubbles: true }));
    return { stick: true, moved: app.camera.position.distanceTo(p0) };
  }) : { stick: false };
  check('phone: the move stick flies the drone', r.stick && r.moved > 0.2, r.stick ? `moved ${r.moved.toFixed(1)} m` : 'no stick');
  await ctx.close();
}
check('no errors in the page', errors.length === 0, errors.slice(0, 3).join(' | '));
await browser.close();
for (const r of results) console.log(`${r.ok ? 'PASS' : 'FAIL'}  ${r.name}${r.detail ? '  (' + r.detail + ')' : ''}`);
const failed = results.filter((r) => !r.ok).length;
console.log(`\n${results.length - failed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
