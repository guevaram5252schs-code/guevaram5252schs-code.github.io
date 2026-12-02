// Offline support. Network-first for the app shell so a new visit gets the latest build.
// Cache is used only when the network fails. Never caches camera data.
const APP_CACHE = 'saige-gym-cff3356cdf';
const VENDOR_CACHE = 'mp-vendor-1.2.3';
const VENDOR = new URL('/vendor/mediapipe-1.2.3/', self.location.origin).href;
const APP_FILES = ['./', 'index.html', 'gate.js', 'gate.css', 'manifest.webmanifest', 'app.enc.json', 'build.json'];
const SHELL = /\/(index\.html)?$|\/(gate\.js|gate\.css|app\.enc\.json|build\.json|manifest\.webmanifest|sw\.js)$/;

self.addEventListener('install', (e) => {
  e.waitUntil((async () => {
    const app = await caches.open(APP_CACHE);
    await app.addAll(APP_FILES.map((f) => new Request(f, { cache: 'reload' })));
    const v = await caches.open(VENDOR_CACHE);
    const man = await (await fetch(VENDOR + 'manifest.json', { cache: 'reload' })).json();
    const files = ['manifest.json', 'vision_bundle.mjs', 'vision_wasm_internal.js', ...man.wasm.parts, ...man.model.parts].map((f) => VENDOR + f);
    for (const f of files) if (!(await v.match(f))) await v.add(new Request(f, { cache: 'reload' }));
    // Optional same-origin Three.js (gym demos). Missing on other apps, so never fail install.
    try {
      const threeUrl = new URL('./vendor/three/three.module.min.js', self.registration.scope).href;
      const tr = await fetch(threeUrl, { cache: 'reload' });
      if (tr.ok) { const appC = await caches.open(APP_CACHE); await appC.put(threeUrl, tr.clone()); }
    } catch { /* form-coach and older shells have no three.js vendor */ }
    await self.skipWaiting();
  })());
});
self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k.startsWith('saige-gym-') && k !== APP_CACHE) await caches.delete(k);
    await self.clients.claim();
    const clients = await self.clients.matchAll({ type: 'window' });
    for (const c of clients) c.postMessage({ type: 'SW_UPDATED', build: '2026-12-01-2320-69b9f4' });
  })());
});
self.addEventListener('message', (e) => {
  if (e.data === 'SKIP_WAITING' || e.data?.type === 'SKIP_WAITING') self.skipWaiting();
});
self.addEventListener('fetch', (e) => {
  const req = e.request; const url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== self.location.origin) return;
  if (url.href.startsWith(VENDOR)) {
    e.respondWith(caches.open(VENDOR_CACHE).then(async (c) => (await c.match(req)) || fetch(req).then((r) => { if (r.ok) c.put(req, r.clone()); return r; })));
    return;
  }
  if (!url.pathname.startsWith(new URL('./', self.location).pathname)) return;
  e.respondWith((async () => {
    const c = await caches.open(APP_CACHE);
    try {
      const r = await fetch(url.href, { cache: 'no-store' });
      if (r.ok) { c.put(req, r.clone()); return r; }
    } catch { /* offline: fall back to cache only */ }
    return (await c.match(req, { ignoreSearch: true })) || (await c.match('index.html')) || Response.error();
  })());
});
