import * as THREE from 'three';
import { sunTimes, PESHAWAR } from './astro.js';
import { weather } from './weather.js';
import { CITY, VILLAGE } from './world.js';

const FX = [
  ['noise', 'Procedural noise', 'Terrain detail, clouds, fog and tree shapes all come from noise maths, not image files.'],
  ['normal', 'Normal mapping', 'Bends the light on flat surfaces to fake bumps: rock grain, cracked earth, windows, water ripples.'],
  ['rough', 'Roughness map', 'Says which parts are shiny and which are matte: wet roads, glass, calm vs windy water.'],
  ['ao', 'Ambient occlusion', 'Darkens valleys, gullies and corners where sky light cannot reach.'],
  ['shadows', 'Soft shadows', 'PCF soft shadows from the sun or moon, blurred at the edges.'],
  ['sss', 'Subsurface scattering', 'Sunlight glowing through leaves, ears and skin when lit from behind.'],
  ['reflect', 'Planar reflection', 'A mirrored camera renders the world for the sea and river.'],
  ['caustics', 'Water caustics', 'Moving bright light patterns on the river bed and shallow sea floor.'],
  ['fog', 'Volumetric fog', 'Ray-marched 3D fog lit by the sun or moon, thick in winter haze, dust or rain.'],
  ['bloom', 'Emissive bloom', 'Lamps, windows, headlights and signs spill a soft glow.'],
  ['aces', 'ACES tone mapping', 'Filmic curve that squeezes bright HDR light into screen colours.'],
];
const TOUR = {
  Overview: [[260, 180, 430], [40, 10, 40]], City: [[330, 90, 260], [220, 20, 90]], Port: [[300, 40, 330], [230, 6, 225]],
  Construction: [[290, 120, 170], [210, 60, 90]], Bazaar: [[245, 22, 150], [210, 5, 125]], Flyover: [[150, 18, 140], [190, 8, 110]],
  Village: [[-10, 40, 100], [-50, 5, 30]], Farms: [[-40, 45, 230], [-90, 5, 140]], River: [[90, 30, -40], [30, 5, -10]],
  Forest: [[-160, 60, 80], [-240, 20, -60]], Mountains: [[-60, 150, -120], [-120, 80, -300]], Desert: [[-180, 60, 270], [-290, 20, 170]], 'Military base': [[-150, 45, 200], [-205, 4, 135]], Airport: [[200, 60, -40], [118, 4, -112]], 'Industrial area': [[400, 70, -120], [478, 6, -228]], 'School campus': [[300, 45, -80], [318, 6, -160]], Hospital: [[515, 32, -160], [548, 8, -196]], 'University (UET)': [[489, 50, -330], [489, 6, -420]], 'Mountain island': [[-700, 140, 40], [-1020, 70, -60]], Icebergs: [[-40, 60, -470], [-40, 10, -620]], Sea: [[60, 25, 330], [200, 2, 300]], Seafront: [[365, 18, 40], [318, 5, 95]],
};
const SPECIES_UI = [['human', 'People'], ['cattle', 'Cattle'], ['sheep', 'Sheep'], ['goat', 'Goats'], ['water_buffalo', 'Water buffalo'], ['markhor', 'Markhor'], ['chital', 'Chital deer'],
  ['starling', 'Starlings'], ['gull', 'Gulls'], ['black_kite', 'Black kites'], ['flying_fox', 'Fruit bats'], ['indian_bullfrog', 'Indian bullfrogs'], ['asian_common_toad', 'Asian toads']];
const VEHICLES_UI = [['car', 'Cars'], ['taxi', 'Taxis'], ['rickshaw', 'Rickshaws'], ['bus', 'Buses'], ['truck', 'Trucks'], ['train', 'The train'], ['boat', 'Fishing boats'], ['ship', 'The cargo ship'], ['helicopter', 'The helicopter'], ['plane', 'Aeroplanes']];
const KIND_NAME = Object.fromEntries(VEHICLES_UI.map(([k, n]) => [k, { car: 'Car', taxi: 'Taxi', rickshaw: 'Auto-rickshaw', bus: 'Bus', truck: 'Truck', train: 'Train', plane: 'Aeroplane', boat: 'Fishing boat', ship: 'Cargo ship', helicopter: 'Helicopter' }[k]]));

export function setupUI(app) {
  const $ = (s) => document.querySelector(s);
  // only touch the page when the text really changes: rewriting it every half second made the
  // blurred panels repaint, which showed as a blink on phones
  const lastText = {};
  const setText = (sel, t) => { if (lastText[sel] === t) return; lastText[sel] = t; const el = $(sel); if (el) el.textContent = t; };
  // effects list
  const fxBox = $('#fx');
  FX.forEach(([k, name, tip], i) => {
    const el = document.createElement('label'); el.className = 'fx on'; el.title = tip;
    el.innerHTML = `<input type="checkbox" checked data-k="${k}" id="fx_${k}"><span class="n">${String(i + 1).padStart(2, '0')}</span><span>${name}</span>`;
    el.querySelector('input').addEventListener('change', (ev) => { app.setFx(k, ev.target.checked); el.classList.toggle('on', ev.target.checked); });
    fxBox.appendChild(el);
  });
  $('#fxAll').addEventListener('click', () => {
    const anyOn = Object.values(app.fx).some((v) => v);
    fxBox.querySelectorAll('input').forEach((inp) => { inp.checked = !anyOn; inp.dispatchEvent(new Event('change')); });
  });
  // time and weather
  const S = app.state;
  const timeMode = $('#timeMode'), hourIn = $('#hour'), dayIn = $('#day'), speedIn = $('#speed');
  const syncTimeInputs = () => { const L = app.local; if (L) { hourIn.value = L.hour.toFixed(2); dayIn.value = L.doy; } };
  timeMode.addEventListener('change', () => { if (timeMode.value === 'custom') syncTimeInputs(); S.timeMode = timeMode.value; if (timeMode.value === 'play') S.simUtc = S.simUtc || Date.now(); document.body.dataset.time = S.timeMode; });
  hourIn.addEventListener('input', () => { S.timeMode = 'custom'; timeMode.value = 'custom'; S.hour = +hourIn.value; S.doy = +dayIn.value; document.body.dataset.time = 'custom'; });
  dayIn.addEventListener('input', () => { S.timeMode = 'custom'; timeMode.value = 'custom'; S.hour = +hourIn.value; S.doy = +dayIn.value; document.body.dataset.time = 'custom'; });
  speedIn.addEventListener('change', () => { S.speed = +speedIn.value; });
  $('#wxlive').addEventListener('click', () => { S.weatherMode = 'live'; $('#weather').value = 'live'; });
  $('#weather').addEventListener('change', (e) => { S.weatherMode = e.target.value; });
  $('#labels').addEventListener('change', (e) => { S.labels = e.target.checked; app.signs.group.visible = S.labels; });
  $('#creatures').addEventListener('change', (e) => { S.creatures = e.target.checked; app.creatures.group.visible = e.target.checked; });
  $('#orbit').addEventListener('change', (e) => { app.controls.autoRotate = e.target.checked; });
  document.querySelectorAll('.collapse').forEach((b) => b.addEventListener('click', () => b.closest('.panel').classList.toggle('closed')));
  // tour
  const tourBox = $('#tour');
  const flyTo = (pos, tgt) => { $('#followCard').hidden = true; app.view.flyTo(pos, tgt); };
  const P = app.city.places;
  if (P.port) TOUR.Port = [[P.port.cx - 45, 32, P.port.cz + 75], [P.port.cx, 6, P.port.cz + 10]];
  if (P.markets[0]) TOUR.Bazaar = [[P.markets[0].x + 28, 30, P.markets[0].z + 34], [P.markets[0].x, 4, P.markets[0].z]];
  { const vb = app.village?.bazaar; if (vb && vb.shops) TOUR['Village bazaar'] = [[vb.x + 14, (app.W?.h(vb.x, vb.z) || 5) + 9, vb.z + 26], [vb.x - 6, (app.W?.h(vb.x, vb.z) || 5) + 2, vb.z]]; }
  const bl = app.beach?.labels?.[0]; if (bl) TOUR.Beach = [[bl.x + 30, 18, bl.z + 35], [bl.x, 1, bl.z - 4]];
  TOUR['City wall'] = [[20, 60, 135], [110, 10, 40]];
  if (!app.flyover) delete TOUR.Flyover;
  if (app.city?.osm) TOUR['Old city'] = [[150, 45, -60], [200, 4, 20]];
  for (const k in TOUR) { const b = document.createElement('button'); b.textContent = k; b.onclick = () => flyTo(...TOUR[k]); tourBox.appendChild(b); }
  app.flyTo = flyTo;
  // follow a creature
  const sel = $('#species');
  const grp = (label, list) => { const g = document.createElement('optgroup'); g.label = label; list.forEach(([id, name]) => { const o = document.createElement('option'); o.value = id; o.textContent = name; g.appendChild(o); }); sel.appendChild(g); };
  grp('Creatures', SPECIES_UI); grp('Vehicles', VEHICLES_UI);
  // through their eyes, or from outside; previous and next jump between them
  const watch = (mode, step = 0) => {
    const V = app.view; if (!V.watch(sel.value, mode || (V.mode === 'drone' ? 'follow' : V.mode), step)) return;
    $('#followCard').hidden = false; $('#fcSwap').textContent = V.mode === 'eyes' ? 'From outside' : 'Their eyes'; infoT = 0; // show the new one's card at once
  };
  $('#eyes').onclick = () => watch('eyes');
  $('#follow').onclick = () => watch('follow');
  $('#next').onclick = () => watch(null, 1); $('#prev').onclick = () => watch(null, -1);
  $('#fcNext').onclick = () => watch(null, 1); $('#fcPrev').onclick = () => watch(null, -1);
  $('#fcSwap').onclick = () => { app.view.setMode(app.view.mode === 'eyes' ? 'follow' : 'eyes'); $('#fcSwap').textContent = app.view.mode === 'eyes' ? 'From outside' : 'Their eyes'; };
  $('#unfollow').onclick = () => { app.view.drone(); $('#followCard').hidden = true; };
  sel.onchange = () => { if (app.view.mode !== 'drone') watch(app.view.mode); };
  $('#droneSpeed').oninput = (e) => app.view.setLevel(+e.target.value - 1);
  // place labels
  const labelBox = $('#labelsLayer');
  const all = [...app.city.labels, ...app.village.labels, ...(app.beach?.labels || []), { name: 'River', x: 30, y: 12, z: -20, kind: 'nature' }, { name: 'Forest', x: -250, y: 50, z: -60, kind: 'nature' },
    { name: 'Mountains', x: -100, y: 170, z: -300, kind: 'nature' }, { name: 'Desert', x: -290, y: 45, z: 170, kind: 'nature' }, { name: 'Sea', x: 150, y: 6, z: 340, kind: 'nature' }];
  const labelEls = all.map((l) => { const d = document.createElement('div'); d.className = 'lbl ' + l.kind; d.textContent = l.name; labelBox.appendChild(d); return { l, d, v: new THREE.Vector3(l.x, l.y, l.z) }; });
  const v = new THREE.Vector3();
  let infoT = 0;
  app.ui = {
    update(dt) {
      if (false) for (const L of labelEls) {
        v.copy(L.v).project(app.camera);
        const dist = app.camera.position.distanceTo(L.v);
        const vis = v.z < 1 && Math.abs(v.x) < 1.1 && Math.abs(v.y) < 1.1 && dist < 650 && dist > 15;
        L.d.style.display = vis ? '' : 'none';
        if (vis) { L.d.style.transform = `translate(-50%,-100%) translate(${(v.x * 0.5 + 0.5) * innerWidth}px,${(-v.y * 0.5 + 0.5) * innerHeight}px)`; L.d.style.opacity = Math.min(1, (650 - dist) / 200); }
      }
      infoT -= dt; if (infoT > 0) return; infoT = 0.5;
      const L = app.local, wx = app.wx; if (!L || !wx) return;
      const hh = Math.floor(L.hour), mm = Math.floor((L.hour - hh) * 60);
      const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
      const st = sunTimes(L.year, L.doy);
      const fmt = (h) => h == null ? '--' : `${String(Math.floor(h)).padStart(2, '0')}:${String(Math.floor((h % 1) * 60)).padStart(2, '0')}`;
      const ph = app.sm.moon.phase, moonName = ph < 0.03 || ph > 0.97 ? 'New moon' : ph < 0.22 ? 'Waxing crescent' : ph < 0.28 ? 'First quarter' : ph < 0.47 ? 'Waxing gibbous' : ph < 0.53 ? 'Full moon' : ph < 0.72 ? 'Waning gibbous' : ph < 0.78 ? 'Last quarter' : 'Waning crescent';
      setText('#clock', `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`);
      setText('#date', `${L.day} ${months[L.month]} ${L.year} · ${app.season.name}`);
      setText('#wx', `${wx.kind}, ${Math.round(wx.temp)} °C, wind ${Math.round(wx.wind * 3.6)} km/h`);
      $('#wxlive').hidden = S.weatherMode === 'live';
      setText('#wxsrc', S.weatherMode === 'live' ? (weather.source === 'loading' ? 'Checking live weather…' : weather.source) : 'Weather set by hand');
      setText('#sun', `Sunrise ${fmt(st.rise)} · Sunset ${fmt(st.set)} · ${moonName}`);
      setText('#fps', `${Math.round(app.fps)} fps`); const stOn = app.showStats; setText('#gpu', stOn
        ? `CPU ${Math.round(app.cpuMs || 0)} ms · frame ${Math.round(app.frameMs || 0)} ms · ${app.calls} draws · ${((app.tris || 0) / 1e6).toFixed(2)} M tris · scale ${(app.renderScale || 1).toFixed(2)}${app.qStep ? ' · step ' + app.qStep + ': ' + app.qStepName : ''} · ${app.gpu || ''}`
        : `${app.gpu || ''}${app.qStep ? ' · saving speed: ' + app.qStepName : ''}`);
      const V = app.view;
      if (V && V.mode !== 'drone' && V.subject) {
        if (app.followAgent) {
          const d = app.creatures.describe(app.followAgent);
          $('#fcName').textContent = d.name; // the name only: what it is doing and its sources stay in SOURCES.md and the behaviour files
        } else {
          $('#fcName').textContent = KIND_NAME[V.kind] || V.kind;
        }
        // gone indoors, asleep or hiding: say so, and offer the next one
        const g = $('#fcGone'); g.hidden = !V.gone;
        if (V.gone) g.textContent = V.kind === 'human' ? 'Gone indoors for now. Press Next for someone who is out.' : 'Out of sight for now (hiding or resting). Press Next for another.';
      }
    },
  };
  // a short hint when the browser draws on a built-in graphics chip (Intel HD, UHD, Iris...)
  if (/Intel|Iris|UHD|HD Graphics/i.test(app.gpu || '') && !localStorage.getItem('gpuHintSeen')) {
    $('#gpuHint').hidden = false; $('#gpuHintX').onclick = () => { $('#gpuHint').hidden = true; try { localStorage.setItem('gpuHintSeen', '1'); } catch (e) {} };
  }
  document.body.dataset.time = S.timeMode;
  if (innerWidth < 760) document.querySelectorAll('#fxPanel, #ctrl').forEach((p) => p.classList.add('closed'));
}
