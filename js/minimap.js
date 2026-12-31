// Minimap in the top-left corner: the island drawn once from the world's own masks (sea, beach,
// farms, village, forest, mountains, desert, city), with the roads, the river and the village
// houses on top. Each frame only the marker for the camera (where you are and which way you face)
// is redrawn. Tap or click the map to fly there.
import { CITY } from './world.js';

export function buildMinimap(W, app, { city, village }) {
  const BB = app.WW?.PAK, S = 192, R = BB ? 5300 : 1040, CX = BB ? (BB.x0 + BB.x1) / 2 : 210, CZ = BB ? (BB.z0 + BB.z1) / 2 : -510, K = 2, el = document.createElement('div'); // K: drawn at twice the size, for sharp screens; it shows the whole of Pakistan
  el.id = 'minimap'; el.className = 'panel';
  el.innerHTML = '<canvas width="' + S * K + '" height="' + S * K + '"></canvas><span class="mmN">N</span>';
  document.body.appendChild(el);
  // on a narrow screen the top bar wraps to more lines, so the minimap sits just under it, wherever it ends
  const hud = document.getElementById('hud'), fit = () => { const top = innerWidth <= 760 && hud ? Math.round(hud.getBoundingClientRect().bottom + 8) + 'px' : ''; el.style.top = top; document.documentElement.style.setProperty('--hudTop', top || '106px'); };
  if (hud && 'ResizeObserver' in window) new ResizeObserver(fit).observe(hud); addEventListener('resize', fit); fit();
  const cv = el.querySelector('canvas'), ctx = cv.getContext('2d'); ctx.scale(K, K);
  const toPx = (x, z) => [(x - CX + R) / (2 * R) * S, (z - CZ + R) / (2 * R) * S];
  // ---- the base map, drawn once ----
  const base = document.createElement('canvas'); base.width = base.height = S * K;
  const b = base.getContext('2d'), img = b.createImageData(S, S); const plain = document.createElement('canvas'); plain.width = plain.height = S;
  for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) {
    const x = CX - R + (i + 0.5) / S * 2 * R, z = CZ - R + (j + 0.5) / S * 2 * R, gh = W.h(x, z), k = (j * S + i) * 4;
    let c;
    if (gh < 0.3) { const deep = Math.min(1, -gh / 12); c = [40 - 20 * deep, 120 - 50 * deep, 150 - 40 * deep]; } // sea where the ground is under water (past the map's edge too)
    else {
      const m = W.masks(x, z), h = gh;
      c = [96, 150, 70];                                                    // grass
      if (h < 2.2) c = [222, 205, 160];                                     // beach
      if (m.farm > 0.5) c = (Math.floor((x * 0.97 + z * 0.21) / 28) + Math.floor((z * 0.97 - x * 0.21) / 19)) % 2 ? [150, 190, 80] : [200, 180, 100];
      if (m.village > 0.5) c = [170, 200, 120];
      if (m.forest > 0.5) c = [46, 100, 52];
      if (m.mtn > 0.4) { const t = Math.min(1, h / 120); c = [110 + 110 * t, 108 + 112 * t, 100 + 120 * t]; }
      if (m.barren > 0.5) c = [214, 170, 110];
      if (m.city > 0.5) c = [150, 150, 152];
    }
    img.data[k] = c[0]; img.data[k + 1] = c[1]; img.data[k + 2] = c[2]; img.data[k + 3] = 255;
  }
  plain.getContext('2d').putImageData(img, 0, 0); b.imageSmoothingEnabled = true; b.drawImage(plain, 0, 0, S * K, S * K); b.scale(K, K);
  const line = (pts, color, w) => { b.strokeStyle = color; b.lineWidth = w; b.beginPath(); pts.forEach(([x, z], i) => { const [u, v] = toPx(x, z); i ? b.lineTo(u, v) : b.moveTo(u, v); }); b.stroke(); };
  // river
  line(W.river.pts, '#3a8fb0', 2);
  // roads: the farm roads, the real map's streets and the city grid where it is used
  for (const r of app.outerRoads || []) line(r.map((p) => [p[0], p[2]]), '#30333a', 1.6);
  // the railway loop
  if (app.rail) { const rp = app.rail.pts.filter((_, i) => i % 4 === 0).map((p) => [p.x, p.z]); rp.push(rp[0]); line(rp, '#6b4a2e', 2.2); }
  const osm = city.osm;
  if (osm && osm.drive) for (const d of osm.drive) line(d.pts.map((p) => [p[0], p[2]]), '#3b3e46', d.w > 7 ? 1.4 : 0.9);
  else for (let k = 0; k <= CITY.nx; k++) { line([[CITY.x0 + k * CITY.cell, CITY.z0], [CITY.x0 + k * CITY.cell, CITY.z0 + CITY.nz * CITY.cell]], '#3b3e46', 1); }
  // village houses as little roofs
  b.fillStyle = '#c0504a';
  for (const h of village.houses || []) { const [u, v] = toPx(h.x, h.z); b.fillRect(u - 1.2, v - 1.2, 2.4, 2.4); }
  // ---- live part: the camera marker ----
  const cam = app.camera, tgt = app.controls.target;
  let n = 0;
  function update() {
    if (++n % 3) return; // about 20 times a second is plenty
    ctx.drawImage(base, 0, 0, S, S);
    let x = cam.position.x, z = cam.position.z;
    const off = Math.abs(x - CX) > R || Math.abs(z - CZ) > R;
    x = Math.max(CX - R, Math.min(CX + R, x)); z = Math.max(CZ - R, Math.min(CZ + R, z));
    const [u, v] = toPx(x, z), a = Math.atan2(tgt.x - cam.position.x, tgt.z - cam.position.z);
    // view cone
    ctx.fillStyle = 'rgba(255,255,255,0.22)'; ctx.beginPath(); ctx.moveTo(u, v);
    ctx.arc(u, v, 30, Math.PI / 2 - a - 0.45, Math.PI / 2 - a + 0.45); ctx.closePath(); ctx.fill();
    // arrow
    ctx.save(); ctx.translate(u, v); ctx.rotate(-a);
    ctx.fillStyle = off ? '#ffcc33' : '#ffffff'; ctx.strokeStyle = '#111'; ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.moveTo(0, 7); ctx.lineTo(4.5, -4.5); ctx.lineTo(0, -2); ctx.lineTo(-4.5, -4.5); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.restore();
  }
  // tap or click to send the drone there, still facing the same way
  cv.addEventListener('pointerdown', (ev) => {
    const r = cv.getBoundingClientRect(), x = CX + (ev.clientX - r.left) / r.width * 2 * R - R, z = CZ + (ev.clientY - r.top) / r.height * 2 * R - R;
    const fx = tgt.x - cam.position.x, fz = tgt.z - cam.position.z, l = Math.hypot(fx, fz) || 1, g = W.h(x, z);
    const back = 70, hgt = Math.max(g, 0) + 45;
    app.view.flyTo([x - fx / l * back, hgt, z - fz / l * back], [x, Math.max(g, 0), z]);
    const fc = document.getElementById('followCard'); if (fc) fc.hidden = true;
    ev.preventDefault(); ev.stopPropagation();
  });
  // the real picture of the world from above (made by main.js), softened: a little blur, calmer
  // colours, a touch lighter, so the arrow stays easy to read. It replaces the drawn map.
  function setPicture(src, sx, sy, sw, sh) {
    b.save(); b.setTransform(1, 0, 0, 1, 0, 0);
    b.filter = 'blur(0.8px) saturate(0.9) brightness(0.9) contrast(1.1)';
    b.drawImage(src, sx, sy, sw, sh, 0, 0, S * K, S * K);
    b.filter = 'none'; b.restore();
    app.minimapPicture = true; n = 2;
  }
  return { update, el, setPicture, range: R, centre: [CX, CZ] };
}
