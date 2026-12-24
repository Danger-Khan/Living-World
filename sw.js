// Living World's service worker: runs only after the visitor accepts saved data (js/saved.js).
// The site's own files are kept on the device and served from there, then refreshed in the
// background; the page itself and the saved weather reading always try the network first.
const CACHE = 'living-world-site-v1';
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k.startsWith('living-world-site') && k !== CACHE) await caches.delete(k);
  await self.clients.claim();
})()));
self.addEventListener('fetch', (e) => {
  const req = e.request, url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== location.origin) return; // other sites (weather, models) are not touched
  const fresh = req.mode === 'navigate' || /\/data\/.*\.json$/.test(url.pathname);
  e.respondWith((async () => {
    const c = await caches.open(CACHE);
    if (fresh) {
      try { const res = await fetch(req); if (res.ok) c.put(req, res.clone()); return res; } catch (err) { return (await c.match(req)) || Response.error(); }
    }
    const hit = await c.match(req);
    const net = fetch(req).then((res) => { if (res.ok) c.put(req, res.clone()); return res; }).catch(() => null);
    return hit || (await net) || Response.error();
  })());
});
