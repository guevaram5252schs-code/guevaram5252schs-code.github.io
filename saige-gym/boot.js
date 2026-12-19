// Boot (no passcode): the gymnastics app ships as plain same-origin files and starts as soon as the page loads.
// iOS Home Screen reopen auto-reload: on cold start, pageshow (incl. bfcache restore), becoming visible, and focus,
// check ./build.json (no-store). If a newer build is live, clear Cache Storage, unregister service workers, and
// reload once (sessionStorage loop guard). Offline / network error: keep running the current build.
// localStorage (Saige's best scores, saigeGym.records.v1) is never touched.
const BUILD = '2026-12-18-2236-reload';
const APP_BUILD_VERSION = BUILD;
window.APP_BUILD_VERSION = APP_BUILD_VERSION;
const RELOAD_GUARD_KEY = '__reloadedBuild';
let lastResumeCheckAt = 0;
let reloadingNow = false;

async function clearStaleCaches() {
  try {
    if (window.caches && caches.keys) {
      const keys = await caches.keys();
      await Promise.all(keys.map((k) => caches.delete(k)));
    }
    if (navigator.serviceWorker && navigator.serviceWorker.getRegistrations) {
      const regs = await navigator.serviceWorker.getRegistrations();
      await Promise.all(regs.map((r) => r.unregister()));
    }
  } catch { /* ignore */ }
}
function guardGet() { try { return sessionStorage.getItem(RELOAD_GUARD_KEY); } catch { return null; } }
function guardSet(v) { try { sessionStorage.setItem(RELOAD_GUARD_KEY, v); } catch { /* ignore */ } }

async function ensureLatest() {
  let remote = null;
  try {
    const r = await fetch(`build.json?t=${Date.now()}`, { cache: 'no-store' });
    if (!r.ok) return false;
    const info = await r.json();
    remote = (info && typeof info.version === 'string' && info.version) || (info && typeof info.build === 'string' && info.build) || null;
  } catch {
    return false; // offline / no network: stay on the current build
  }
  if (!remote || remote === APP_BUILD_VERSION || reloadingNow) return false;
  const u = new URL(location.href);
  if (guardGet() === remote || u.searchParams.get('v') === remote || u.searchParams.get('b') === remote) return false; // loop guard
  guardSet(remote);
  reloadingNow = true;
  await clearStaleCaches();
  location.replace(location.pathname + '?v=' + encodeURIComponent(remote));
  return true;
}
function resumeCheck(force) {
  const now = Date.now();
  if (!force && now - lastResumeCheckAt < 2000) return; // visibilitychange + focus + pageshow together: one fetch
  lastResumeCheckAt = now;
  ensureLatest();
}

if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register(`sw.js?v=${encodeURIComponent(BUILD)}`, { updateViaCache: 'none' }).then((reg) => {
    try { reg.update(); } catch { /* ignore */ }
  }).catch(() => {});
  navigator.serviceWorker.addEventListener('message', (e) => {
    if (e.data?.type === 'SW_UPDATED' && e.data.build && e.data.build !== BUILD) resumeCheck(true);
  });
}
// Cold start
resumeCheck(true);
// iOS Home Screen reopen / bfcache restore
window.addEventListener('pageshow', (e) => { resumeCheck(Boolean(e && e.persisted)); });
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') resumeCheck(false);
});
window.addEventListener('focus', () => { resumeCheck(false); });

const buildLine = document.getElementById('buildLine');
if (buildLine) buildLine.textContent = `Build ${BUILD}`;

// app/app.js sits one folder down so its '../vendor/three/...' lookup resolves to ./vendor/three/, exactly as the
// live blob-loaded bundle did through the page URL.
import(`./app/app.js?v=${encodeURIComponent(BUILD)}`).then(() => {
  // The unchanged app bundle writes its own (live-build) stamp into the build line; show this build's stamp instead.
  if (buildLine) buildLine.textContent = `Build ${BUILD}`;
}).catch((err) => {
  const s = document.getElementById('loadStatus');
  if (s) s.textContent = 'Could not start: ' + (err.message || err);
});

