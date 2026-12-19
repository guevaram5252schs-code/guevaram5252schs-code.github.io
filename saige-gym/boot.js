// Boot (no passcode): the gymnastics app ships as plain same-origin files and starts as soon as the page loads.
// Keeps the live build's update checks so a device never stays on an older cached build.
const BUILD = '2026-12-18-2146-45dc07';

async function ensureLatest() {
  try {
    const r = await fetch(`build.json?t=${Date.now()}`, { cache: 'no-store' });
    if (!r.ok) return false;
    const info = await r.json();
    if (!info.build || info.build === BUILD) return false;
    const u = new URL(location.href);
    if (u.searchParams.get('b') === info.build) return false; // already tried once for this build
    u.searchParams.set('b', info.build);
    location.replace(u.toString());
    return true;
  } catch {
    return false; // no network: stay on the cached build
  }
}

if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register(`sw.js?v=${encodeURIComponent(BUILD)}`, { updateViaCache: 'none' }).then((reg) => {
    try { reg.update(); } catch { /* ignore */ }
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') { try { reg.update(); } catch { /* ignore */ } ensureLatest(); }
    });
  }).catch(() => {});
  navigator.serviceWorker.addEventListener('message', (e) => {
    if (e.data?.type === 'SW_UPDATED' && e.data.build && e.data.build !== BUILD) ensureLatest();
  });
}
ensureLatest();

const buildLine = document.getElementById('buildLine');
if (buildLine) buildLine.textContent = `Build ${BUILD}`;

// app/app.js sits one folder down so its '../vendor/three/...' lookup resolves to ./vendor/three/, exactly as the
// live blob-loaded bundle did through the page URL.
import('./app/app.js').then(() => {
  // The unchanged app bundle writes its own (live-build) stamp into the build line; show this build's stamp instead.
  if (buildLine) buildLine.textContent = `Build ${BUILD}`;
}).catch((err) => {
  const s = document.getElementById('loadStatus');
  if (s) s.textContent = 'Could not start: ' + (err.message || err);
});
