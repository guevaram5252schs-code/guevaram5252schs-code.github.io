// Passcode gate: the app itself ships encrypted (AES-256-GCM, key from PBKDF2-SHA256). Nothing is sent anywhere;
// the passcode is checked by trying to decrypt on this device and is never stored.
const BUILD = '2026-12-01-2302-ee9ffb';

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

const $ = (id) => document.getElementById(id);
const b64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
async function unlock(pass) {
  const enc = await (await fetch(`app.enc.json?t=${Date.now()}`, { cache: 'no-store' })).json();
  const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(pass), 'PBKDF2', false, ['deriveKey']);
  const key = await crypto.subtle.deriveKey({ name: 'PBKDF2', salt: b64(enc.salt), iterations: enc.iter, hash: 'SHA-256' }, base, { name: 'AES-GCM', length: 256 }, false, ['decrypt']);
  const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b64(enc.iv) }, key, b64(enc.ct));
  return JSON.parse(new TextDecoder().decode(plain));
}
async function launch(app) {
  const css = document.createElement('link'); css.rel = 'stylesheet';
  css.href = URL.createObjectURL(new Blob([app.css], { type: 'text/css' }));
  await new Promise((r) => { css.onload = r; css.onerror = r; document.head.appendChild(css); });
  document.getElementById('gate-css')?.remove();
  document.body.className = ''; document.body.innerHTML = app.html;
  const buildLine = document.getElementById('buildLine');
  if (buildLine) buildLine.textContent = `Build ${app.build || BUILD}`;
  await import(URL.createObjectURL(new Blob([app.js], { type: 'text/javascript' })));
}
$('gateForm')?.addEventListener('submit', async (e) => {
  e.preventDefault();
  const input = $('gatePass'); const pass = input.value; input.value = '';
  $('gateMsg').textContent = 'Unlocking…';
  let app;
  try { app = await unlock(pass); } catch { $('gateMsg').textContent = "That passcode didn't work. Try again."; input.focus(); return; }
  try { await launch(app); } catch (err) { $('gateMsg').textContent = 'Could not start: ' + (err.message || err); }
});
const gateBuild = $('gateBuild');
if (gateBuild) gateBuild.textContent = `Build ${BUILD}`;
