/* Shot Coach — court-w2.js (build 2026-12-23-shot-coach-duo-2)
 * Adds: interactive 6-spot half-court chart (5 spots + free throw), drill presets,
 * court session history & personal bests. Additive: hooks the existing Made / Miss buttons
 * so a tapped result is also tagged to the selected court spot.
 * Privacy: live view only. No recording, no frame capture, no uploads. Chimes only (no voice).
 * localStorage holds numbers/text only: shotCoach.court.v2, shotCoach.courtSessions.v2.
 */
(function () {
  "use strict";
  const $ = (id) => document.getElementById(id);
  if (!$("courtPanel")) return;
  const K_CUR = "shotCoach.court.v2";
  const K_HIST = "shotCoach.courtSessions.v2";
  const SPOTS = [
    { id: "LC", name: "Left Corner", short: "L Corner", x: 42, y: 372 },
    { id: "LW", name: "Left Wing", short: "L Wing", x: 92, y: 196 },
    { id: "TK", name: "Top of Key", short: "Top Key", x: 250, y: 118 },
    { id: "RW", name: "Right Wing", short: "R Wing", x: 408, y: 196 },
    { id: "RC", name: "Right Corner", short: "R Corner", x: 458, y: 372 },
    { id: "FT", name: "Free Throw", short: "Free Throw", x: 250, y: 232 },
  ];
  const DRILLS = {
    atw: { name: "Around the World", spots: ["LC", "LW", "TK", "RW", "RC"], goal: 2, unit: "makes" },
    ft10: { name: "Free Throw 10", spots: ["FT"], goal: 10, unit: "attempts" },
    corner3: { name: "Corner 3s", spots: ["LC", "RC"], goal: 5, unit: "attempts" },
    open: { name: "Open Shootaround", spots: [], goal: 0, unit: "" },
  };
  const ids = SPOTS.map((s) => s.id);
  const load = (k, fb) => { try { const v = JSON.parse(localStorage.getItem(k) || "null"); return v == null ? fb : v; } catch { return fb; } };
  const save = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} };

  let cur = load(K_CUR, null);
  if (!cur || !Array.isArray(cur.shots)) cur = { spot: "TK", drill: "", step: 0, startedAt: 0, shots: [] };
  cur.shots = cur.shots.filter((s) => s && ids.includes(s.s) && (s.m === 0 || s.m === 1)).map((s) => { const o = { s: s.s, m: s.m, t: Number(s.t) || 0 }; if (typeof s.id === "number") o.id = s.id; return o; });
  if (!ids.includes(cur.spot)) cur.spot = "TK";
  if (!DRILLS[cur.drill]) cur.drill = "";
  let hist = load(K_HIST, []);
  if (!Array.isArray(hist)) hist = [];
  hist = hist.filter((h) => h && typeof h.t === "number" && Array.isArray(h.c) && h.c.length === 6);
  const saveCur = () => save(K_CUR, { spot: cur.spot, drill: cur.drill, step: cur.step || 0, startedAt: cur.startedAt || 0, shots: cur.shots.slice(-500) });
  const saveHist = () => save(K_HIST, hist.slice(-200));

  const pct = (m, a) => (a ? Math.round((m / a) * 100) : null);
  function spotStats(shots) {
    const o = {}; ids.forEach((id) => (o[id] = { m: 0, a: 0 }));
    shots.forEach((s) => { o[s.s].a++; o[s.s].m += s.m; });
    return o;
  }
  function totals(shots) { return { m: shots.reduce((a, s) => a + s.m, 0), a: shots.length }; }
  function longestStreak(shots) { let b = 0, c = 0; shots.forEach((s) => { c = s.m ? c + 1 : 0; if (c > b) b = c; }); return b; }
  function currentStreak(shots) { let c = 0; for (let i = shots.length - 1; i >= 0 && shots[i].m; i--) c++; return c; }
  function heat(m, a) { if (!a) return "none"; const p = (m / a) * 100; return p >= 50 ? "hot" : p >= 35 ? "warm" : "cold"; }

  function soundOn() { const b = $("soundBtn"); return !b || b.getAttribute("aria-pressed") !== "false"; }
  let ac = null;
  function chime(kind) {
    if (!soundOn()) return;
    try {
      if (!ac) { const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return; ac = new AC(); }
      if (ac.state === "suspended") ac.resume();
      const seq = kind === "make" ? [[659.25, 0], [987.77, 0.09]] : kind === "drill" ? [[523.25, 0], [659.25, 0.12], [783.99, 0.24]] : [[392, 0]];
      seq.forEach(([f, st]) => {
        const o = ac.createOscillator(), g = ac.createGain(), t = ac.currentTime + st;
        o.type = "sine"; o.frequency.value = f;
        g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.09, t + 0.015); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.28);
        o.connect(g); g.connect(ac.destination); o.start(t); o.stop(t + 0.32);
      });
    } catch {}
  }

  /* ---------- Court SVG ---------- */
  function buildCourt() {
    const svg = $("courtSvg");
    const line = 'fill="none" stroke="rgba(226,232,240,0.55)" stroke-width="2.5"';
    let s = '<rect x="0" y="0" width="500" height="400" rx="14" fill="rgba(120,72,32,0.28)"/>';
    s += '<path d="M30 470 L30 372 A235 235 0 0 1 470 372 L470 470" ' + line + '/>';
    s += '<path d="M30 372 L30 400 M470 372 L470 400" ' + line + '/>';
    s += '<rect x="170" y="232" width="160" height="168" ' + line + '/>';
    s += '<circle cx="250" cy="232" r="60" ' + line + '/>';
    s += '<path d="M190 400 A60 60 0 0 1 310 400" ' + line + '/>';
    s += '<line x1="220" y1="388" x2="280" y2="388" ' + line + '/>';
    s += '<circle cx="250" cy="378" r="9" fill="none" stroke="#ff8a3d" stroke-width="3"/>';
    SPOTS.forEach((p) => {
      s += '<g class="court-spot heat-none" id="spot' + p.id + '" data-spot="' + p.id + '" role="button" tabindex="0" aria-label="' + p.name + '">' +
        '<circle class="spot-ring" cx="' + p.x + '" cy="' + p.y + '" r="36"/>' +
        '<text class="spot-name" x="' + p.x + '" y="' + (p.y - 12) + '">' + p.short.toUpperCase() + "</text>" +
        '<text class="spot-ma" id="spotMA' + p.id + '" x="' + p.x + '" y="' + (p.y + 7) + '">0/0</text>' +
        '<text class="spot-pct" id="spotPct' + p.id + '" x="' + p.x + '" y="' + (p.y + 25) + '">--</text>' +
        "</g>";
    });
    svg.innerHTML = s;
  }

  /* ---------- Drills ---------- */
  function drillProgress() {
    const d = DRILLS[cur.drill];
    if (!d) return null;
    const st = spotStats(cur.shots);
    if (cur.drill === "open") { const t = totals(cur.shots); return { text: "Open Shootaround · " + t.m + "/" + t.a + (t.a ? " · " + pct(t.m, t.a) + "%" : ""), frac: 0, done: false }; }
    const step = Math.min(cur.step || 0, d.spots.length);
    if (step >= d.spots.length) return { text: d.name + " · complete ✓", frac: 1, done: true };
    const sp = d.spots[step];
    const base = (cur.drillBase && cur.drillBase[step]) || { m: 0, a: 0 };
    const got = d.unit === "makes" ? st[sp].m - base.m : st[sp].a - base.a;
    const name = SPOTS.find((x) => x.id === sp).name;
    return { text: d.name + " · " + name + " · " + Math.max(0, got) + "/" + d.goal + " " + d.unit + " · stop " + (step + 1) + "/" + d.spots.length, frac: (step + Math.min(1, Math.max(0, got) / d.goal)) / d.spots.length, done: false, got: Math.max(0, got), goal: d.goal, sp };
  }
  function startDrill(id) {
    if (cur.drill === id) { cur.drill = ""; cur.step = 0; cur.drillBase = null; saveCur(); render(); return; }
    cur.drill = id; cur.step = 0;
    const st = spotStats(cur.shots);
    cur.drillBase = (DRILLS[id].spots || []).map((sp) => ({ m: st[sp].m, a: st[sp].a }));
    if (DRILLS[id].spots.length) cur.spot = DRILLS[id].spots[0];
    saveCur(); render();
  }
  function advanceDrill() {
    const p = drillProgress();
    if (!p || p.done || cur.drill === "open" || !p.sp) return;
    if (p.got >= p.goal) {
      cur.step = (cur.step || 0) + 1;
      const d = DRILLS[cur.drill];
      if (cur.step < d.spots.length) {
        cur.spot = d.spots[cur.step];
        const st = spotStats(cur.shots);
        cur.drillBase[cur.step] = { m: st[cur.spot].m, a: st[cur.spot].a };
      } else chime("drill");
    }
  }

  /* ---------- Logging ---------- */
  function logShot(made) {
    if (!cur.startedAt) cur.startedAt = Date.now();
    cur.shots.push({ s: cur.spot, m: made ? 1 : 0, t: Date.now() });
    advanceDrill();
    saveCur(); render();
    chime(made ? "make" : "miss");
    if (!$("courtHistory").classList.contains("hidden")) renderHistory();
  }
  function undoShot() {
    if (!cur.shots.length) return;
    cur.shots.pop(); saveCur(); render();
  }

  /* ---------- Render ---------- */
  function render() {
    const st = spotStats(cur.shots);
    SPOTS.forEach((p) => {
      const g = $("spot" + p.id), x = st[p.id];
      g.setAttribute("class", "court-spot heat-" + heat(x.m, x.a) + (cur.spot === p.id ? " selected" : ""));
      g.setAttribute("aria-pressed", cur.spot === p.id ? "true" : "false");
      $("spotMA" + p.id).textContent = x.m + "/" + x.a;
      const pc = pct(x.m, x.a);
      $("spotPct" + p.id).textContent = pc == null ? "--" : pc + "%";
    });
    const sel = SPOTS.find((p) => p.id === cur.spot), sx = st[cur.spot];
    $("courtSelName").textContent = sel.name;
    $("courtSelStats").textContent = sx.m + "/" + sx.a + " · " + (sx.a ? pct(sx.m, sx.a) + "%" : "--");
    const t = totals(cur.shots);
    $("courtTotMA").textContent = t.m + "/" + t.a;
    $("courtTotFG").textContent = t.a ? pct(t.m, t.a) + "%" : "--";
    $("courtStreak").textContent = currentStreak(cur.shots);
    document.querySelectorAll(".drill-btn").forEach((b) => { const on = b.dataset.drill === cur.drill; b.classList.toggle("active", on); b.setAttribute("aria-pressed", on ? "true" : "false"); });
    const p = drillProgress();
    $("drillStatus").textContent = p ? p.text : "No drill · tap a spot, then Made / Miss";
    $("drillFill").style.width = (p ? p.frac * 100 : 0).toFixed(1) + "%";
    $("courtSave").disabled = !cur.shots.length;
    const badge = $("courtCountBadge"); if (badge) badge.textContent = String(t.a);
  }

  function fmtDate(ms) { const d = new Date(ms); return d.toLocaleDateString([], { month: "short", day: "numeric" }) + " " + d.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }); }
  function sessionFG(h) { const a = h.c.reduce((s, x) => s + x[1], 0), m = h.c.reduce((s, x) => s + x[0], 0); return { m, a, fg: pct(m, a) }; }
  function renderHistory() {
    let tm = 0, ta = 0, bestFg = null, bestStreak = 0;
    hist.forEach((h) => { const f = sessionFG(h); tm += f.m; ta += f.a; if (f.a >= 5 && (bestFg == null || f.fg > bestFg)) bestFg = f.fg; bestStreak = Math.max(bestStreak, h.k || 0); });
    const live = totals(cur.shots);
    $("chSessions").textContent = hist.length;
    $("chBestFG").textContent = bestFg == null ? "--" : bestFg + "%";
    $("chBestStreak").textContent = Math.max(bestStreak, longestStreak(cur.shots));
    $("chTotal").textContent = (tm + live.m) + "/" + (ta + live.a);
    const list = $("chList");
    const rows = hist.slice(-10).reverse();
    list.innerHTML = rows.length ? rows.map((h, i) => {
      const f = sessionFG(h);
      const idx = hist.length - 1 - i, prev = hist[idx - 1];
      let badge = '<span class="ch-badge first">First</span>';
      if (prev) {
        const pf = sessionFG(prev).fg || 0, cf = f.fg || 0, d = cf - pf;
        const isBest = f.a >= 5 && hist.slice(0, idx).every((q) => (sessionFG(q).fg || 0) < cf);
        badge = isBest ? '<span class="ch-badge pr">Best FG%</span>' : '<span class="ch-badge ' + (d > 0 ? "up" : d < 0 ? "down" : "same") + '">' + (d > 0 ? "+" : "") + d + "% FG</span>";
      }
      const per = SPOTS.map((p, j) => '<span class="ch-spot heat-' + heat(h.c[j][0], h.c[j][1]) + '">' + p.id + " " + h.c[j][0] + "/" + h.c[j][1] + "</span>").join("");
      return '<li class="ch-row"><div class="ch-top"><span>' + fmtDate(h.t) + (h.d && DRILLS[h.d] ? " · " + DRILLS[h.d].name : "") + "</span>" + badge + "</div>" +
        '<div class="ch-sub">' + f.m + "/" + f.a + " · FG " + (f.fg == null ? "--" : f.fg + "%") + " · best streak " + (h.k || 0) + "</div>" +
        '<div class="ch-spots">' + per + "</div></li>";
    }).join("") : '<li class="ch-empty">No saved court sessions yet. Log shots, then tap Save Session.</li>';
    resetClear();
  }
  function resetClear() { const b = $("chClear"); b.classList.remove("confirm"); b.textContent = "Clear History"; }
  function saveCourtSession() {
    if (!cur.shots.length) return;
    const st = spotStats(cur.shots);
    hist.push({ t: Date.now(), d: cur.drill || "", k: longestStreak(cur.shots), c: ids.map((id) => [st[id].m, st[id].a]) });
    saveHist();
    cur = { spot: cur.spot, drill: "", step: 0, startedAt: 0, shots: [] };
    saveCur(); render();
    $("drillStatus").textContent = "Session saved to Court History ✓";
  }

  /* ---------- Panel open/close ---------- */
  function openPanel() { $("courtPanel").classList.remove("hidden"); $("courtBtn").setAttribute("aria-pressed", "true"); $("logDrawer") && $("logDrawer").classList.add("hidden"); render(); }
  function closePanel() { $("courtPanel").classList.add("hidden"); $("courtBtn").setAttribute("aria-pressed", "false"); }
  function openHistory() { renderHistory(); $("courtHistory").classList.remove("hidden"); }
  function closeHistory() { $("courtHistory").classList.add("hidden"); resetClear(); }

  buildCourt();
  $("courtBtn").addEventListener("click", () => { if ($("courtPanel").classList.contains("hidden")) openPanel(); else closePanel(); });
  $("courtCloseBtn").addEventListener("click", closePanel);
  $("courtSvg").addEventListener("click", (e) => { const g = e.target.closest(".court-spot"); if (!g) return; cur.spot = g.dataset.spot; saveCur(); render(); });
  $("courtSvg").addEventListener("keydown", (e) => { const g = e.target.closest && e.target.closest(".court-spot"); if (g && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); cur.spot = g.dataset.spot; saveCur(); render(); } });
  $("courtMadeBtn").addEventListener("click", () => logShot(true));
  $("courtMissBtn").addEventListener("click", () => logShot(false));
  $("courtUndoBtn").addEventListener("click", undoShot);
  $("courtSave").addEventListener("click", saveCourtSession);
  document.querySelectorAll(".drill-btn").forEach((b) => b.addEventListener("click", () => startDrill(b.dataset.drill)));
  $("courtHistBtn").addEventListener("click", openHistory);
  $("chClose").addEventListener("click", closeHistory);
  $("chClear").addEventListener("click", () => {
    const b = $("chClear");
    if (!b.classList.contains("confirm")) { b.classList.add("confirm"); b.textContent = "Tap again to clear"; return; }
    hist = []; saveHist(); renderHistory();
  });

  // Existing Made / Miss buttons: when they tag a shot result, mirror it onto the selected court spot.
  // Pro v3 fix: bottom-bar Made / Miss are mirrored by app.js through syncShotResult(shotId, result),
  // which updates, flips, or clears THAT shot's court entry in place (never appends a phantom attempt).
  $("logBtn") && $("logBtn").addEventListener("click", closePanel);

  render();
  function syncShotResult(id, result) {
    const i = cur.shots.findIndex((x) => x.id === id);
    if (result == null) {
      if (i >= 0) cur.shots.splice(i, 1);
    } else {
      const m = result === "made" ? 1 : 0;
      if (i >= 0) cur.shots[i].m = m;
      else {
        if (!cur.startedAt) cur.startedAt = Date.now();
        cur.shots.push({ s: cur.spot, m, t: Date.now(), id });
      }
    }
    if (result != null) advanceDrill();
    saveCur(); render();
    if (result != null) chime(result === "made" ? "make" : "miss");
    if (!$("courtHistory").classList.contains("hidden")) renderHistory();
  }
  function selectSpot(id) {
    if (!ids.includes(id)) return false;
    cur.spot = id; saveCur(); render();
    return true;
  }

  window.__shotCoachCourt = {
    state: () => JSON.parse(JSON.stringify({ cur, hist })),
    spots: () => spotStats(cur.shots),
    syncShotResult,
    selectSpot,
    selected: () => cur.spot,
  };
})();
