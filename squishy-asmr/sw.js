const SCOPE = "/squishy-asmr/";
// Legacy cache identifiers are kept so existing private caches are still cleared.
const LEGACY = atob("c2FpZ2U=");
const PREFIXES = ["squishy-asmr", LEGACY + "sWorld", LEGACY + "World", LEGACY];

self.addEventListener("install", (event) => { event.waitUntil(self.skipWaiting()); });

self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    const purgedCaches = [];
    try {
      for (const key of await caches.keys()) {
        if (key.startsWith(LEGACY + "-gym-") || key === "mp-vendor-1.2.3") continue;
        if (PREFIXES.some((prefix) => key.startsWith(prefix))) {
          await caches.delete(key);
          purgedCaches.push(key);
        }
      }
    } finally {
      const windows = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
      await self.registration.unregister();
      for (const client of windows) {
        try {
          const url = new URL(client.url);
          if (url.origin === self.location.origin && (url.pathname === SCOPE.slice(0, -1) || url.pathname.startsWith(SCOPE))) {
            await client.navigate(SCOPE);
          }
        } catch (_) {}
      }
    }
  })());
});

self.addEventListener("fetch", (event) => {
  if (event.request.mode === "navigate") {
    const url = new URL(event.request.url);
    if (url.pathname === SCOPE || url.pathname === SCOPE + "index.html") {
      event.respondWith(fetch(event.request, { cache: "no-store" }));
    } else {
      event.respondWith(Response.redirect(new URL(SCOPE, self.location.origin).href, 302));
    }
  }
});
