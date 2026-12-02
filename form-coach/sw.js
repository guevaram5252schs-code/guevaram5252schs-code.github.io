// Offline support. Caches only this site's own files (app shell + pose files). Never caches camera data.
const APP_CACHE = 'form-coach-4be491a26c';
const VENDOR_CACHE = 'mp-vendor-1.2.3';
const VENDOR = new URL('/vendor/mediapipe-1.2.3/', self.location.origin).href;
const APP_FILES = ['./', 'index.html', 'gate.js', 'gate.css', 'manifest.webmanifest', 'app.enc.json'];
self.addEventListener('install', (e) => {
  e.waitUntil((async () => {
    const app = await caches.open(APP_CACHE);
    await app.addAll(APP_FILES.map((f) => new Request(f, { cache: 'reload' })));
    const v = await caches.open(VENDOR_CACHE);
    const man = await (await fetch(VENDOR + 'manifest.json', { cache: 'reload' })).json();
    const files = ['manifest.json', 'vision_bundle.mjs', 'vision_wasm_internal.js', ...man.wasm.parts, ...man.model.parts].map((f) => VENDOR + f);
    for (const f of files) if (!(await v.match(f))) await v.add(new Request(f, { cache: 'reload' }));
    await self.skipWaiting();
  })());
});
self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k.startsWith('form-coach-') && k !== APP_CACHE) await caches.delete(k);
    await self.clients.claim();
  })());
});
self.addEventListener('fetch', (e) => {
  const req = e.request; const url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== self.location.origin) return; // never touch anything else
  if (url.href.startsWith(VENDOR)) {
    e.respondWith(caches.open(VENDOR_CACHE).then(async (c) => (await c.match(req)) || fetch(req).then((r) => { if (r.ok) c.put(req, r.clone()); return r; })));
    return;
  }
  if (!url.pathname.startsWith(new URL('./', self.location).pathname)) return;
  e.respondWith((async () => {
    const c = await caches.open(APP_CACHE);
    try { const r = await fetch(url.href, { cache: 'no-cache' }); if (r.ok) c.put(req, r.clone()); return r; }
    catch { return (await c.match(req, { ignoreSearch: true })) || (await c.match('index.html')); }
  })());
});
