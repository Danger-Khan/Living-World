// Saved data on this device, only with the visitor's say-so.
// A banner asks once. With a yes, a service worker (sw.js) keeps the site's files so later visits load
// from the device, the vehicle models are kept in the browser's cache, and the settings in the panels
// (effects, time, weather, signboards, drone speed) come back next time. With a no, nothing is kept:
// the service worker is removed and the caches and saved settings are deleted. "Saved data" in the
// World controls opens the banner again to change the answer. Only the answer itself is remembered.
const KEY = 'lw-saved', SETTINGS = 'lw-settings';
const get = (k) => { try { return localStorage.getItem(k); } catch (e) { return null; } };
const set = (k, v) => { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch (e) { /* private mode */ } };

export const consent = () => get(KEY); // 'yes', 'no' or null (not asked yet)
export const savedOk = () => consent() === 'yes';

// the settings kept: every control in the two panels that has an id
const controls = () => [...document.querySelectorAll('#fxPanel input[id], #ctrl input[id], #ctrl select[id]')];
function saveSettings() {
  if (!savedOk()) return;
  const o = {}; for (const el of controls()) o[el.id] = el.type === 'checkbox' ? el.checked : el.value;
  set(SETTINGS, JSON.stringify(o));
}
function restoreSettings() {
  let o = null; try { o = JSON.parse(get(SETTINGS) || 'null'); } catch (e) { o = null; }
  if (!o) return 0; let n = 0;
  for (const el of controls()) {
    if (!(el.id in o)) continue;
    const v = o[el.id];
    if (el.type === 'checkbox') { if (el.checked !== v) { el.checked = !!v; el.dispatchEvent(new Event('change', { bubbles: true })); n++; } }
    else if (el.value !== String(v)) { el.value = v; el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); n++; }
  }
  return n;
}

async function startWorker() {
  if (!('serviceWorker' in navigator)) return false;
  try { await navigator.serviceWorker.register('./sw.js'); return true; } catch (e) { return false; }
}
async function forget() {
  set(SETTINGS, null);
  try { if ('serviceWorker' in navigator) for (const r of await navigator.serviceWorker.getRegistrations()) await r.unregister(); } catch (e) { /* none */ }
  try { if ('caches' in window) for (const k of await caches.keys()) if (k.startsWith('living-world')) await caches.delete(k); } catch (e) { /* none */ }
}

export async function accept() { set(KEY, 'yes'); hide(); saveSettings(); return startWorker(); }
export async function decline() { set(KEY, 'no'); hide(); await forget(); }
function hide() { const b = document.getElementById('savedBanner'); if (b) b.hidden = true; }
export function ask() { const b = document.getElementById('savedBanner'); if (b) b.hidden = false; }

export function setupSaved(app) {
  const b = document.getElementById('savedBanner');
  document.getElementById('savedYes')?.addEventListener('click', () => accept());
  document.getElementById('savedNo')?.addEventListener('click', () => decline());
  document.getElementById('savedOpen')?.addEventListener('click', () => ask());
  if (consent() === 'yes') { startWorker(); app.restoredSettings = restoreSettings(); }
  else if (consent() == null && b && !document.body.classList.contains('clean')) b.hidden = false;
  addEventListener('change', (e) => { if (e.target.closest?.('#fxPanel, #ctrl')) saveSettings(); });
  app.saved = { consent, accept, decline, ask, saveSettings, restoreSettings };
}
