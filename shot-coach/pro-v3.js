/* Shot Coach Pro v3 — floating HUD glue: session pill, timer, mini court heatmap, typed + spoken cue,
 * controls sheet, stats tabs, service worker. Reads numbers only; no recording, no uploads. */
(function () {
  "use strict";
  const $ = (id) => document.getElementById(id);
  const VERSION = "2026-12-27-shot-coach-pro-3";

  // ---------- Session timer ----------
  let sessionStart = null;
  let sessionFrozen = null;
  function fmt(sec) {
    sec = Math.max(0, Math.floor(sec));
    const m = Math.floor(sec / 60), s = sec % 60;
    return String(m).padStart(2, "0") + ":" + String(s).padStart(2, "0");
  }
  function elapsed() {
    if (sessionStart == null) return 0;
    return ((sessionFrozen == null ? Date.now() : sessionFrozen) - sessionStart) / 1000;
  }
  function startTimer() { if (sessionStart == null) sessionStart = Date.now(); }
  function tickTimer() {
    const t = fmt(elapsed());
    if ($("sessionTimer")) $("sessionTimer").textContent = t;
    if ($("sumTime")) $("sumTime").textContent = t;
  }
  setInterval(tickTimer, 500);

  // ---------- Pill numbers ----------
  function courtSpots() {
    try { return window.__shotCoachCourt ? window.__shotCoachCourt.spots() : null; } catch { return null; }
  }
  function courtTotals() {
    const sp = courtSpots();
    if (!sp) return { m: 0, a: 0 };
    let m = 0, a = 0;
    Object.values(sp).forEach((x) => { m += x.m; a += x.a; });
    return { m, a };
  }
  function refreshPill() {
    const dbg = window.__shotCoachDebug;
    const shots = dbg && dbg.shotsRaw ? dbg.shotsRaw() : [];
    const ct = courtTotals();
    const att = Math.max(shots.length, ct.a);
    const made = ct.m;
    if ($("pillMade")) $("pillMade").textContent = String(made);
    if ($("pillAtt")) $("pillAtt").textContent = String(att);
    const greens = shots.filter((s) => s.g === "GR").length;
    const gp = shots.length ? Math.round((greens / shots.length) * 100) : 0;
    if ($("pillGreen")) $("pillGreen").textContent = gp + "%";
    const st = dbg && dbg.state ? dbg.state() : { streak: 0, bestStreak: 0 };
    if ($("pillStreak")) $("pillStreak").textContent = String(st.streak || 0);
    // summary card
    if ($("sumMA")) $("sumMA").textContent = made + "/" + att;
    if ($("sumGreen")) $("sumGreen").textContent = gp + "%";
    if ($("sumForm")) $("sumForm").textContent = shots.length ? String(Math.round(shots.reduce((a, s) => a + (s.form || 0), 0) / shots.length)) : "--";
    let best = 0, c = 0;
    shots.forEach((s) => { c = s.g === "GR" ? c + 1 : 0; if (c > best) best = c; });
    if ($("sumBest")) $("sumBest").textContent = String(best);
    drawMiniCourt();
    syncModeButtons();
  }

  // ---------- Mini half-court heatmap ----------
  const MINI = [
    { id: "LC", x: 13, y: 118 },
    { id: "LW", x: 27, y: 62 },
    { id: "TK", x: 70, y: 27 },
    { id: "RW", x: 113, y: 62 },
    { id: "RC", x: 127, y: 118 },
    { id: "FT", x: 70, y: 76 },
  ];
  function heatColor(m, a) {
    if (!a) return { fill: "rgba(148, 163, 184, 0.35)", stroke: "rgba(226, 232, 240, 0.7)" };
    const p = (m / a) * 100;
    if (p >= 50) return { fill: "rgba(0, 220, 120, 0.78)", stroke: "#00ff87" };
    if (p >= 35) return { fill: "rgba(255, 184, 0, 0.75)", stroke: "#ffb800" };
    return { fill: "rgba(255, 59, 92, 0.75)", stroke: "#ff6b85" };
  }
  function drawMiniCourt() {
    const svg = $("miniCourtSvg");
    if (!svg) return;
    const sp = courtSpots() || {};
    const line = 'fill="none" stroke="rgba(241, 245, 249, 0.75)" stroke-width="1.4"';
    let s = '<rect x="1" y="1" width="138" height="130" rx="6" fill="rgba(150, 92, 42, 0.55)" stroke="rgba(255,255,255,0.25)"/>';
    s += '<path d="M8 132 L8 118 A66 66 0 0 1 132 118 L132 132" ' + line + '/>';
    s += '<rect x="48" y="76" width="44" height="56" ' + line + '/>';
    s += '<circle cx="70" cy="76" r="16" ' + line + '/>';
    s += '<line x1="61" y1="127" x2="79" y2="127" stroke="#ff9a4d" stroke-width="2.6"/>';
    MINI.forEach((p) => {
      const x = sp[p.id] || { m: 0, a: 0 };
      const c = heatColor(x.m, x.a);
      const r = 14;
      const sel = window.__shotCoachCourt && window.__shotCoachCourt.selected ? window.__shotCoachCourt.selected() === p.id : false;
      s += '<circle class="mc-zone" data-spot="' + p.id + '" cx="' + p.x + '" cy="' + p.y + '" r="' + r + '" fill="' + c.fill + '" stroke="' + (sel ? "#ffffff" : c.stroke) + '" stroke-width="' + (sel ? 3.2 : 1.6) + '"/>';
      s += '<text class="mc-label" data-spot="' + p.id + '" x="' + p.x + '" y="' + (p.y + 3.2) + '" font-size="8.5">' + x.m + "/" + x.a + "</text>";
    });
    svg.innerHTML = s;
  }

  // ---------- Live / Demo toggle state ----------
  function syncModeButtons() {
    const dbg = window.__shotCoachDebug;
    const st = dbg && dbg.state ? dbg.state() : {};
    const live = !!st.camActive;
    $("camBtn") && $("camBtn").classList.toggle("on", live);
    $("demoBtn") && $("demoBtn").classList.toggle("on", !live && !!st.demoActive);
  }

  // ---------- Typed + spoken cue ----------
  let voiceOn = true;
  try { const v = localStorage.getItem("shotCoach.voiceCue.v3"); if (v === "0") voiceOn = false; } catch {}
  function syncVoiceBtn() {
    const b = $("voiceBtn");
    if (!b) return;
    b.textContent = voiceOn ? "🗣 Voice Cue On" : "🤫 Voice Cue Off";
    b.setAttribute("aria-pressed", String(voiceOn));
    b.classList.toggle("active", voiceOn);
  }
  let typeTimer = null;
  let lastCueSeen = "";
  function typeCue(text) {
    const el = $("gradeCue");
    if (!el) return;
    clearInterval(typeTimer);
    el.textContent = "";
    let i = 0;
    typeTimer = setInterval(() => {
      i++;
      el.textContent = text.slice(0, i);
      if (i >= text.length) clearInterval(typeTimer);
    }, 18);
  }
  function speak(text) {
    if (!voiceOn) return;
    try {
      if (!("speechSynthesis" in window) || typeof window.SpeechSynthesisUtterance !== "function") return;
      window.speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(text);
      u.rate = 1.05; u.pitch = 1; u.volume = 0.9;
      window.speechSynthesis.speak(u);
    } catch {}
  }
  function cleanDead(s) { return String(s || "").replace(/N\/?A°?/g, "").replace(/\s{2,}/g, " ").trim(); }
  const cueEl = $("gradeCue");
  const callout = $("gradeCallout");
  if (cueEl && callout) {
    const obs = new MutationObserver(() => {
      if (callout.classList.contains("hidden")) return;
      const txt = cleanDead(cueEl.textContent);
      if (!txt || txt === lastCueSeen) return;
      // ignore our own typing updates (prefixes of the cue)
      if (lastCueSeen && lastCueSeen.startsWith(txt)) return;
      lastCueSeen = txt;
      const delta = $("gradeDelta");
      if (delta) delta.textContent = cleanDead(delta.textContent);
      typeCue(txt);
      const title = $("gradeTitle") ? $("gradeTitle").textContent : "";
      speak(cleanDead(title) + ". " + txt);
      refreshPill();
    });
    obs.observe(cueEl, { childList: true, characterData: true, subtree: true });
    const hideObs = new MutationObserver(() => { if (callout.classList.contains("hidden")) lastCueSeen = ""; });
    hideObs.observe(callout, { attributes: true, attributeFilter: ["class"] });
  }

  // ---------- Sheets ----------
  function closeControls() { $("controlsSheet").classList.add("hidden"); $("controlsBtn").setAttribute("aria-pressed", "false"); }
  function openControls() {
    $("courtPanel").classList.add("hidden");
    $("courtHistory").classList.add("hidden");
    $("logDrawer") && $("logDrawer").classList.add("hidden");
    $("controlsSheet").classList.remove("hidden");
    $("controlsBtn").setAttribute("aria-pressed", "true");
  }
  $("controlsBtn").addEventListener("click", () => { if ($("controlsSheet").classList.contains("hidden")) openControls(); else closeControls(); });
  $("controlsCloseBtn").addEventListener("click", closeControls);
  $("voiceBtn").addEventListener("click", () => {
    voiceOn = !voiceOn;
    try { localStorage.setItem("shotCoach.voiceCue.v3", voiceOn ? "1" : "0"); } catch {}
    if (!voiceOn) { try { window.speechSynthesis && window.speechSynthesis.cancel(); } catch {} }
    syncVoiceBtn();
  });
  function syncFitButtons() {
    const fit = $("video").classList.contains("fit-fit");
    $("fitCtrlBtn").classList.toggle("active", fit);
    $("fitCtrlBtn").setAttribute("aria-pressed", String(fit));
    $("fitBtn").classList.toggle("active", !fit);
    $("fitBtn").setAttribute("aria-pressed", String(!fit));
  }
  ["fitBtn", "fitCtrlBtn", "viewFitBtn", "viewWideBtn"].forEach((id) => $(id) && $(id).addEventListener("click", () => setTimeout(syncFitButtons, 20)));

  function setTab(tab) {
    const panel = $("courtPanel");
    panel.dataset.tab = tab;
    document.querySelectorAll(".stats-tab").forEach((b) => {
      const on = b.dataset.tab === tab;
      b.classList.toggle("active", on);
      b.setAttribute("aria-selected", String(on));
    });
    const hist = $("courtHistory"), log = $("logDrawer");
    if (tab === "history") { $("courtHistBtn").click(); }
    else { hist.classList.add("hidden"); }
    if (tab === "log") { if (log) { log.classList.remove("hidden"); } }
    else if (log) log.classList.add("hidden");
    refreshPill();
  }
  document.querySelectorAll(".stats-tab").forEach((b) => b.addEventListener("click", () => setTab(b.dataset.tab)));
  function openStats() {
    closeControls();
    const panel = $("courtPanel");
    if (panel.classList.contains("hidden")) $("courtBtn").click();
    setTab("chart");
  }
  $("miniCourt").addEventListener("click", (e) => {
    const z = e.target && e.target.closest ? e.target.closest("[data-spot]") : null;
    if (z && $("miniCourt").contains(z)) {
      // Zone tap selects that court spot; does NOT open Stats.
      try { window.__shotCoachCourt && window.__shotCoachCourt.selectSpot(z.dataset.spot); } catch {}
      drawMiniCourt();
      return;
    }
    openStats();
  });
  $("courtBtn").addEventListener("click", () => {
    closeControls();
    setTimeout(() => { if (!$("courtPanel").classList.contains("hidden")) setTab("chart"); }, 0);
  });
  $("chClose") && $("chClose").addEventListener("click", () => setTab("chart"));

  // start timer on session activity
  ["demoBtn", "camBtn", "startDemoBtn", "startCamBtn", "madeBtn", "missBtn"].forEach((id) => {
    $(id) && $(id).addEventListener("click", () => { startTimer(); setTimeout(refreshPill, 30); setTimeout(refreshPill, 400); });
  });
  ["courtMadeBtn", "courtMissBtn", "courtUndoBtn"].forEach((id) => $(id) && $(id).addEventListener("click", () => setTimeout(refreshPill, 30)));
  document.addEventListener("click", () => setTimeout(refreshPill, 60));

  // ---------- Service worker (offline shell, same-origin only) ----------
  if ("serviceWorker" in navigator) {
    window.addEventListener("load", () => {
      navigator.serviceWorker.register("./sw.js").catch(() => {});
    });
  }

  syncVoiceBtn();
  refreshPill();
  tickTimer();
  setTimeout(syncFitButtons, 50);
  window.__shotCoachV3 = {
    version: VERSION,
    refresh: refreshPill,
    layout: () => document.body.dataset.layout,
    timer: () => fmt(elapsed()),
    voice: () => voiceOn,
    courtTotals,
    speak,
    cancelSpeech: () => { try { window.speechSynthesis && window.speechSynthesis.cancel(); } catch {} },
  };
})();
