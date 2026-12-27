/* Shot Coach Pro v3 service worker — offline shell, same-origin static assets only. No camera frames, no uploads. */
const SW_VERSION = "2026-12-27-shot-coach-pro-3";
const CACHE = "shot-coach-pro-" + SW_VERSION;
const SHELL = ["./", "./index.html", "./app.js", "./pro-v3.js", "./court-w2.js", "./make-miss-engine.js", "./styles.css", "./pro-v3.css", "./court-w2.css", "./build.json", "./manifest.webmanifest", "./icon.svg"];
self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener("activate", (e) => {
  e.waitUntil((async () => {
    const keys = await caches.keys();
    const purgedCaches = keys.filter((k) => k.startsWith("shot-coach-") && k !== CACHE);
    await Promise.all(purgedCaches.map((k) => caches.delete(k)));
    await self.clients.claim();
  })());
});
self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  e.respondWith((async () => {
    try {
      const fresh = await fetch(req);
      if (fresh && fresh.ok) { const c = await caches.open(CACHE); c.put(req, fresh.clone()).catch(() => {}); }
      return fresh;
    } catch {
      const cached = await caches.match(req, { ignoreSearch: true });
      if (cached) return cached;
      if (req.mode === "navigate") { const idx = await caches.match("./index.html"); if (idx) return idx; }
      return new Response("", { status: 504, statusText: "Offline" });
    }
  })());
});
