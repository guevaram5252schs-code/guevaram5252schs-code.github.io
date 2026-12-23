/* Workout Coach PWA — app.js (build 2026-12-23-workout-coach-1)
 * 100% camera-free, no pose tracking, no voice. Soft synthesized Web Audio chimes only.
 * All data stays on this device in localStorage. No network calls.
 */
(function () {
  "use strict";

  var D = window.WORKOUT_DATA;
  var DAYS = D.CYCLE_DAYS;
  var POOL = D.STRETCH_POOL;
  var K_SESS = "workoutCoach.sessions.v1";
  var K_STATE = "workoutCoach.state.v1";
  var K_ACTIVE = "workoutCoach.active.v1";

  var $ = function (id) { return document.getElementById(id); };
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function pad(n) { return (n < 10 ? "0" : "") + n; }
  function fmt(sec) { sec = Math.max(0, Math.ceil(sec)); return Math.floor(sec / 60) + ":" + pad(sec % 60); }
  function uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }
  function clampDay(n) { n = parseInt(n, 10); if (!isFinite(n)) return 1; return ((n - 1) % 28 + 28) % 28 + 1; }
  function dayInfo(n) { return DAYS[clampDay(n) - 1]; }

  function load(key, fallback) {
    try { var v = localStorage.getItem(key); return v ? JSON.parse(v) : fallback; } catch (e) { return fallback; }
  }
  function save(key, val) { try { localStorage.setItem(key, JSON.stringify(val)); return true; } catch (e) { return false; } }
  function remove(key) { try { localStorage.removeItem(key); } catch (e) {} }

  var state = Object.assign({ cycleDay: 1, rounds: D.TIMING.defaultRounds || 3, muted: false }, load(K_STATE, {}));
  state.cycleDay = clampDay(state.cycleDay);
  state.rounds = state.rounds === 2 ? 2 : 3;
  function saveState() { save(K_STATE, state); }
  function sessions() { var s = load(K_SESS, []); return Array.isArray(s) ? s : []; }
  function saveSessions(list) { save(K_SESS, list); }

  /* ---------- Chimes (soft synthesized Web Audio, mixes with music) ---------- */
  var actx = null;
  function audio() {
    if (!actx) { try { var AC = window.AudioContext || window.webkitAudioContext; if (AC) actx = new AC(); } catch (e) { actx = null; } }
    if (actx && actx.state === "suspended") { try { actx.resume(); } catch (e) {} }
    return actx;
  }
  function tone(freq, start, dur, peak) {
    var c = actx; if (!c) return;
    var o = c.createOscillator(), g = c.createGain();
    o.type = "sine"; o.frequency.value = freq;
    var t = c.currentTime + start;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(c.destination);
    o.start(t); o.stop(t + dur + 0.05);
  }
  function chime(kind) {
    if (state.muted) return;
    if (!audio()) return;
    if (kind === "rest") { tone(523.25, 0, 0.45, 0.12); }
    else if (kind === "work") { tone(659.25, 0, 0.35, 0.12); tone(783.99, 0.18, 0.4, 0.1); }
    else if (kind === "done") { tone(523.25, 0, 0.4, 0.1); tone(659.25, 0.2, 0.4, 0.1); tone(783.99, 0.4, 0.7, 0.1); }
    else { tone(587.33, 0, 0.25, 0.08); }
  }
  function renderMute() {
    ["muteBtn", "runnerMuteBtn"].forEach(function (id) {
      var b = $(id); b.classList.toggle("muted-on", !!state.muted);
      b.setAttribute("aria-pressed", state.muted ? "true" : "false");
      b.setAttribute("aria-label", state.muted ? "Unmute chimes" : "Mute chimes");
    });
  }

  /* ---------- Toast ---------- */
  var toastTimer = null;
  function toast(msg) {
    var t = $("toast"); t.textContent = msg; t.hidden = false;
    clearTimeout(toastTimer); toastTimer = setTimeout(function () { t.hidden = true; }, 2600);
  }

  /* ---------- Views ---------- */
  var currentView = "today";
  function showView(v) {
    currentView = v;
    ["today", "plan", "log"].forEach(function (name) {
      var tab = document.querySelector('.tab[data-view="' + name + '"]');
      var view = document.querySelector('.view[data-view="' + name + '"]');
      var on = name === v;
      tab.classList.toggle("active", on); tab.setAttribute("aria-selected", on ? "true" : "false");
      view.hidden = !on;
    });
    if (v === "today") renderToday();
    if (v === "plan") renderPlan();
    if (v === "log") renderLog();
    window.scrollTo(0, 0);
  }

  function isHingeDay(date) { return D.HINGE_WEEKDAYS.indexOf((date || new Date()).getDay()) !== -1; }

  function exerciseChips(list) {
    return list.map(function (e) { return "<li>" + esc(e.name) + " <span class=\"muted\">&middot; " + esc(e.detail) + "</span></li>"; }).join("");
  }

  /* ---------- Today ---------- */
  function renderToday() {
    var info = dayInfo(state.cycleDay);
    $("heroKicker").textContent = "Cycle Day " + info.day + " of 28 · Week " + info.week;
    $("heroTitle").textContent = info.title;
    $("heroSub").textContent = info.focus + " · " + info.exercises.length + " moves per round";
    $("heroExercises").innerHTML = exerciseChips(info.exercises);
    $("hingeBadge").classList.toggle("hidden", !isHingeDay());
    $("rounds2").classList.toggle("active", state.rounds === 2);
    $("rounds3").classList.toggle("active", state.rounds === 3);
    var sel = $("daySelect");
    if (!sel.options.length) {
      for (var i = 1; i <= 28; i++) { var o = document.createElement("option"); o.value = String(i); o.textContent = "Day " + i; sel.appendChild(o); }
    }
    sel.value = String(state.cycleDay);
    var act = load(K_ACTIVE, null);
    $("resumeCard").hidden = !act;
    if (act) { var ai = dayInfo(act.day); $("resumeText").textContent = "Day " + ai.day + " · " + ai.title + " · " + act.rounds + " rounds"; }
  }

  function setDay(n) { state.cycleDay = clampDay(n); saveState(); renderToday(); renderPlan(); }

  function logHoops(kind) {
    var list = sessions();
    var label = kind === "pre" ? "Pre-Shift Hoops" : "Post-Shift Hoops";
    list.push({ id: uid(), type: "hoops", hoops: kind, title: label, finishedAt: new Date().toISOString() });
    saveSessions(list);
    toast(label + " logged · " + new Date().toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }));
  }

  /* ---------- 28-Day Plan ---------- */
  var selectedDay = null;
  function completedDays() {
    var set = {};
    sessions().forEach(function (s) { if (s.type === "circuit" && s.day) set[s.day] = true; });
    return set;
  }
  function renderPlan() {
    var done = completedDays();
    var doneCount = Object.keys(done).length;
    $("planNote").textContent = D.placeholderNote;
    $("planProgress").textContent = doneCount + " / 28 done";
    var html = "";
    for (var w = 1; w <= 4; w++) {
      html += '<div class="week-block"><p class="week-title">Week ' + w + " · Days " + ((w - 1) * 7 + 1) + "–" + (w * 7) + '</p><div class="day-grid">';
      for (var d = (w - 1) * 7 + 1; d <= w * 7; d++) {
        var info = dayInfo(d);
        var cls = "day-card" + (d === state.cycleDay ? " current" : "") + (done[d] ? " done" : "") + (d === selectedDay ? " selected" : "");
        html += '<button type="button" class="' + cls + '" data-day="' + d + '" aria-label="Day ' + d + " " + esc(info.title) + (done[d] ? ", completed" : "") + (d === state.cycleDay ? ", current day" : "") + '">' +
          '<span class="d-num">DAY ' + d + (d === state.cycleDay ? " · TODAY" : "") + "</span>" +
          '<span class="d-title">' + esc(info.title) + "</span>" +
          '<span class="d-block">Week ' + w + "</span>" +
          '<span class="d-check" aria-hidden="true">&#10003;</span></button>';
      }
      html += "</div></div>";
    }
    $("planWeeks").innerHTML = html;
    if (selectedDay) renderPreview(selectedDay);
  }
  function renderPreview(d) {
    var info = dayInfo(d), done = completedDays();
    $("dayPreview").hidden = false;
    $("previewKicker").textContent = "Day " + d + " of 28 · Week " + info.week;
    $("previewTitle").textContent = info.title;
    $("previewSub").textContent = info.focus;
    $("previewExercises").innerHTML = exerciseChips(info.exercises);
    $("previewStatus").textContent = done[d] ? "Completed" : (d === state.cycleDay ? "Current day" : "Not started");
  }

  /* ---------- Session runner ---------- */
  var active = null; // { day, rounds, checks: [[bool]], round, hingeDone, hingeMin, stretches: [{id, done}], stretchIdx, timer: {...}, cooldown: {...} }

  function newActive(day) {
    var info = dayInfo(day);
    var checks = [];
    for (var r = 0; r < state.rounds; r++) checks.push(info.exercises.map(function () { return false; }));
    var startIds = D.COOLDOWN_START.map(function (i) { return POOL[i % POOL.length].id; }).slice(0, D.COOLDOWN_COUNT);
    return {
      day: info.day, rounds: state.rounds, checks: checks, round: 0,
      hingeDone: false, hingeMin: "",
      stretches: startIds.map(function (id) { return { id: id, done: false }; }), stretchIdx: 0,
      startedAt: new Date().toISOString(),
      timer: { phase: "work", remaining: D.TIMING.workSec, total: D.TIMING.workSec, running: false, endAt: 0, exIdx: 0 },
      cooldown: { remaining: 0, running: false, endAt: 0 }
    };
  }
  function persistActive() { if (active) save(K_ACTIVE, active); }

  function stretchById(id) { for (var i = 0; i < POOL.length; i++) if (POOL[i].id === id) return POOL[i]; return POOL[0]; }

  function openRunner(day, fresh) {
    var saved = load(K_ACTIVE, null);
    if (!fresh && saved && saved.day === clampDay(day)) active = saved;
    else active = newActive(day);
    active.timer.running = false; active.cooldown.running = false;
    persistActive();
    $("runner").hidden = false;
    document.body.style.overflow = "hidden";
    renderRunner();
  }
  function closeRunner() {
    pauseTimer(); pauseCooldown(); persistActive();
    $("runner").hidden = true;
    document.body.style.overflow = "";
    renderToday();
  }

  function renderRunner() {
    var info = dayInfo(active.day);
    $("runnerDayLabel").textContent = "Day " + info.day + " · Week " + info.week;
    $("runnerRoundsPill").textContent = active.rounds + " Rounds";
    $("runnerTitle").textContent = info.title;
    var tabs = "";
    for (var r = 0; r < active.rounds; r++) {
      var complete = active.checks[r].every(Boolean);
      tabs += '<button type="button" role="tab" class="round-tab' + (r === active.round ? " active" : "") + (complete ? " complete" : "") + '" data-round="' + r + '" aria-selected="' + (r === active.round) + '">R' + (r + 1) + "</button>";
    }
    $("roundTabs").innerHTML = tabs;
    var doneCount = active.checks[active.round].filter(Boolean).length;
    $("roundStatus").textContent = "Round " + (active.round + 1) + " of " + active.rounds + " · " + doneCount + " / " + info.exercises.length + " checked";
    $("exerciseList").innerHTML = info.exercises.map(function (e, i) {
      var on = active.checks[active.round][i];
      return '<li><label class="check-row"><input type="checkbox" data-ex="' + i + '"' + (on ? " checked" : "") + '><span class="check-box" aria-hidden="true"></span><span class="check-text">' + esc(e.name) + "<small>" + esc(e.detail) + "</small></span></label></li>";
    }).join("");
    $("hingeDone").checked = !!active.hingeDone;
    $("hingeMin").value = active.hingeMin || "";
    renderStretches();
    renderTimer();
    renderMute();
  }

  function renderStretches() {
    $("stretchList").innerHTML = active.stretches.map(function (s, i) {
      var st = stretchById(s.id);
      return '<li data-stretch="' + i + '" class="' + (i === active.stretchIdx ? "active" : "") + (s.done ? " done" : "") + '">' + (i + 1) + ". " + esc(st.name) + (s.done ? " &#10003;" : "") + "</li>";
    }).join("");
    var cur = stretchById(active.stretches[active.stretchIdx].id);
    $("stretchName").textContent = cur.name;
    $("stretchName").setAttribute("data-stretch-id", cur.id);
    $("stretchCue").textContent = cur.cue;
    if (!active.cooldown.running && active.cooldown.remaining <= 0) active.cooldown.remaining = cur.seconds;
    $("cooldownDisplay").textContent = fmt(active.cooldown.remaining);
    $("cooldownStart").textContent = active.cooldown.running ? "Pause" : "Start Stretch";
  }

  /* Timer engine */
  var tickHandle = null;
  function ensureTick() {
    if (tickHandle) return;
    tickHandle = setInterval(tick, 250);
  }
  function tick() {
    if (!active) return;
    var now = Date.now();
    if (active.timer.running) {
      active.timer.remaining = (active.timer.endAt - now) / 1000;
      if (active.timer.remaining <= 0) advancePhase();
      renderTimer();
    }
    if (active.cooldown.running) {
      active.cooldown.remaining = (active.cooldown.endAt - now) / 1000;
      if (active.cooldown.remaining <= 0) {
        active.cooldown.running = false; active.cooldown.remaining = 0;
        active.stretches[active.stretchIdx].done = true;
        chime("done"); persistActive(); renderStretches();
      }
      $("cooldownDisplay").textContent = fmt(active.cooldown.remaining);
    }
  }
  function phaseSeconds(phase) { return phase === "rest" ? D.TIMING.restSec : D.TIMING.workSec; }
  function advancePhase() {
    var t = active.timer;
    var info = dayInfo(active.day);
    if (t.phase === "work") { t.phase = "rest"; chime("rest"); }
    else {
      t.phase = "work"; chime("work");
      t.exIdx = (t.exIdx + 1) % info.exercises.length;
    }
    t.total = phaseSeconds(t.phase);
    t.remaining = t.total;
    if (t.running) t.endAt = Date.now() + t.remaining * 1000;
    persistActive();
  }
  function renderTimer() {
    if (!active) return;
    var t = active.timer, info = dayInfo(active.day);
    $("timerDisplay").textContent = fmt(t.remaining);
    var ph = $("timerPhase");
    ph.textContent = t.phase === "rest" ? "REST" : "WORK";
    ph.className = "phase" + (t.phase === "rest" ? " rest" : "");
    $("timerExercise").textContent = t.phase === "rest" ? "Next: " + info.exercises[(t.exIdx + 1) % info.exercises.length].name : info.exercises[t.exIdx % info.exercises.length].name;
    var pct = t.total > 0 ? Math.max(0, Math.min(100, (t.remaining / t.total) * 100)) : 0;
    $("timerFill").style.width = pct + "%";
    $("timerFill").className = "timer-fill" + (t.phase === "rest" ? " rest" : "");
    $("timerStart").textContent = t.running ? "Running" : (t.remaining < t.total ? "Resume" : "Start");
    $("timerCard").setAttribute("data-running", t.running ? "true" : "false");
  }
  function startTimer() {
    audio();
    var t = active.timer;
    if (t.running) return;
    if (t.remaining <= 0) t.remaining = t.total;
    t.running = true; t.endAt = Date.now() + t.remaining * 1000;
    ensureTick(); persistActive(); renderTimer();
  }
  function pauseTimer() {
    if (!active) return;
    var t = active.timer;
    if (t.running) { t.remaining = Math.max(0, (t.endAt - Date.now()) / 1000); t.running = false; persistActive(); }
    if (!$("runner").hidden) renderTimer();
  }
  function resetTimer() {
    var t = active.timer;
    t.running = false; t.phase = "work"; t.exIdx = 0; t.total = D.TIMING.workSec; t.remaining = t.total;
    persistActive(); renderTimer();
  }
  function plus15() {
    var t = active.timer;
    t.remaining += 15; t.total = Math.max(t.total, t.remaining);
    if (t.running) t.endAt = Date.now() + t.remaining * 1000;
    persistActive(); renderTimer();
  }

  function startCooldown() {
    audio();
    var c = active.cooldown, cur = stretchById(active.stretches[active.stretchIdx].id);
    if (c.running) { c.remaining = Math.max(0, (c.endAt - Date.now()) / 1000); c.running = false; }
    else { if (c.remaining <= 0) c.remaining = cur.seconds; c.running = true; c.endAt = Date.now() + c.remaining * 1000; ensureTick(); }
    persistActive(); renderStretches();
  }
  function pauseCooldown() {
    if (!active) return;
    var c = active.cooldown;
    if (c.running) { c.remaining = Math.max(0, (c.endAt - Date.now()) / 1000); c.running = false; }
  }
  function swapStretch() {
    pauseCooldown();
    var slot = active.stretches[active.stretchIdx];
    var used = active.stretches.map(function (s) { return s.id; });
    var idx = POOL.findIndex(function (p) { return p.id === slot.id; });
    var next = null;
    for (var k = 1; k <= POOL.length; k++) {
      var cand = POOL[(idx + k) % POOL.length];
      if (used.indexOf(cand.id) === -1) { next = cand; break; }
    }
    if (!next) next = POOL[(idx + 1) % POOL.length];
    slot.id = next.id; slot.done = false;
    active.cooldown.remaining = next.seconds; active.cooldown.running = false;
    persistActive(); renderStretches();
    toast("Swapped to " + next.name);
  }

  /* ---------- Wrap-up ---------- */
  var wrapSaved = null; // saved entry after Save Session
  function roundsCompleted() {
    var n = 0;
    for (var r = 0; r < active.rounds; r++) if (active.checks[r].every(Boolean)) n++;
    return n;
  }
  function openWrap() {
    pauseTimer(); pauseCooldown();
    wrapSaved = null;
    $("weightToggle").setAttribute("aria-pressed", "false");
    $("weightToggle").textContent = "Show Weight Entry";
    $("weightField").classList.add("hidden");
    $("weightHiddenNote").classList.remove("hidden");
    $("weightInput").value = "";
    $("includeWeight").checked = false;
    document.querySelectorAll(".effort-seg .seg-btn").forEach(function (b) { b.classList.remove("active"); });
    $("sessionNote").value = "";
    $("afterSave").classList.add("hidden");
    $("saveSession").classList.remove("hidden");
    $("copyPreview").classList.add("hidden");
    $("shortcutSetup").open = false;
    var info = dayInfo(active.day);
    $("wrapSummary").textContent = "Day " + info.day + " · " + info.title + " · " + roundsCompleted() + " of " + active.rounds + " rounds checked" + (active.hingeDone ? " · Hinge Health done" : "");
    $("wrapBackdrop").hidden = false; $("wrapup").hidden = false;
    $("wrapup").scrollTop = 0;
  }
  function closeWrap() { $("wrapBackdrop").hidden = true; $("wrapup").hidden = true; }

  function effortValue() {
    var b = document.querySelector(".effort-seg .seg-btn.active");
    return b ? b.getAttribute("data-effort") : "";
  }

  function saveSession() {
    var info = dayInfo(active.day);
    var w = parseFloat($("weightInput").value);
    var entry = {
      id: uid(), type: "circuit",
      day: info.day, week: info.week, title: info.title, block: info.block,
      roundsPlanned: active.rounds, roundsDone: roundsCompleted(),
      checks: active.checks.map(function (r) { return r.filter(Boolean).length; }),
      hingeDone: !!active.hingeDone, hingeMin: active.hingeMin ? Number(active.hingeMin) : null,
      stretches: active.stretches.map(function (s) { return stretchById(s.id).name; }),
      effort: effortValue(), note: $("sessionNote").value.trim(),
      weight: isFinite(w) && w > 0 ? Math.round(w * 10) / 10 : null,
      startedAt: active.startedAt, finishedAt: new Date().toISOString()
    };
    var list = sessions(); list.push(entry); saveSessions(list);
    var next = (info.day % 28) + 1;
    state.cycleDay = next; saveState();
    remove(K_ACTIVE);
    wrapSaved = entry;
    $("saveSession").classList.add("hidden");
    $("afterSave").classList.remove("hidden");
    $("savedNote").textContent = "Saved on this device. Next up: Day " + next + ".";
    $("appleHealth").setAttribute("href", healthUrl(entry));
    chime("done");
    renderToday();
  }

  function whenText(iso) {
    var d = new Date(iso);
    return d.toLocaleDateString([], { weekday: "short", month: "short", day: "numeric", year: "numeric" }) + " " + d.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
  }

  function healthSummary(entry, withWeight) {
    if (entry.type === "hoops") return "Workout Coach · " + entry.title + "\n" + whenText(entry.finishedAt);
    var lines = [];
    lines.push("Workout Coach · Day " + entry.day + " · " + entry.title);
    lines.push(whenText(entry.finishedAt));
    lines.push("Rounds: " + entry.roundsDone + "/" + entry.roundsPlanned);
    lines.push("Hinge Health: " + (entry.hingeDone ? "done" + (entry.hingeMin ? " · " + entry.hingeMin + " min" : "") : "not logged"));
    if (entry.stretches && entry.stretches.length) lines.push("Cool-down: " + entry.stretches.join(", "));
    if (entry.effort) lines.push("Effort: " + entry.effort);
    if (entry.note) lines.push("Note: " + entry.note);
    if (withWeight && entry.weight) lines.push("Weight: " + entry.weight + " lb");
    return lines.join("\n");
  }

  function healthUrl(entry) {
    var start = new Date(entry.startedAt || entry.finishedAt), end = new Date(entry.finishedAt);
    var mins = Math.max(1, Math.round((end - start) / 60000));
    var payload = {
      type: entry.type === "hoops" ? "Basketball" : "Functional Strength Training",
      name: entry.type === "hoops" ? entry.title : "Day " + entry.day + " · " + entry.title,
      start: start.toISOString(), end: end.toISOString(), durationMin: mins
    };
    if (entry.type !== "hoops") { payload.rounds = entry.roundsDone + "/" + entry.roundsPlanned; if (entry.effort) payload.effort = entry.effort; }
    return "shortcuts://run-shortcut?name=Log%20Workout&input=text&text=" + encodeURIComponent(JSON.stringify(payload));
  }

  function copyText(text) {
    return new Promise(function (resolve) {
      var fallback = function () {
        try {
          var ta = document.createElement("textarea");
          ta.value = text; ta.setAttribute("readonly", ""); ta.style.position = "fixed"; ta.style.opacity = "0";
          document.body.appendChild(ta); ta.select();
          var ok = document.execCommand && document.execCommand("copy");
          document.body.removeChild(ta); resolve(!!ok);
        } catch (e) { resolve(false); }
      };
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(function () { resolve(true); }, fallback);
      else fallback();
    });
  }

  function copyForHealth() {
    if (!wrapSaved) return;
    var include = !$("weightField").classList.contains("hidden") && $("includeWeight").checked;
    var text = healthSummary(wrapSaved, include);
    var prev = $("copyPreview");
    prev.textContent = text;
    prev.setAttribute("data-summary", text);
    copyText(text).then(function (ok) {
      prev.classList.toggle("hidden", ok);
      toast(ok ? "Summary copied for Health" : "Copy not available. Summary shown below.");
    });
  }

  /* ---------- Log ---------- */
  var logReveal = false;
  function renderLog() {
    $("logWeightToggle").setAttribute("aria-pressed", logReveal ? "true" : "false");
    $("logWeightToggle").textContent = logReveal ? "Hide Weight" : "Show Weight";
    var list = sessions().slice().sort(function (a, b) { return new Date(b.finishedAt) - new Date(a.finishedAt); });
    $("logEmpty").classList.toggle("hidden", list.length > 0);
    $("logList").innerHTML = list.map(function (s) {
      var meta = [];
      if (s.type === "hoops") {
        meta.push("<span>Hoops quick-log</span>");
      } else {
        meta.push("<span>Day " + s.day + "</span>");
        meta.push("<span>Rounds " + s.roundsDone + "/" + s.roundsPlanned + "</span>");
        if (s.hingeDone) meta.push("<span>Hinge Health" + (s.hingeMin ? " · " + s.hingeMin + " min" : "") + "</span>");
        if (s.effort) meta.push("<span>Effort: " + esc(s.effort) + "</span>");
        if (s.weight) meta.push('<span class="w-val" data-weight="' + (logReveal ? "shown" : "masked") + '">Weight: ' + (logReveal ? esc(s.weight) : "&#8226;&#8226;&#8226;") + " lb</span>");
      }
      return '<article class="log-item' + (s.type === "hoops" ? " hoops" : "") + '" data-id="' + esc(s.id) + '">' +
        '<div class="log-top"><div><div class="log-title">' + esc(s.type === "hoops" ? s.title : "Day " + s.day + " · " + s.title) + "</div>" +
        '<div class="log-when">' + esc(whenText(s.finishedAt)) + "</div></div>" +
        '<button type="button" class="del-btn" data-del="' + esc(s.id) + '">Delete</button></div>' +
        '<div class="log-meta">' + meta.join("") + "</div>" +
        (s.note ? '<p class="log-note">' + esc(s.note) + "</p>" : "") + "</article>";
    }).join("");
  }

  function csvCell(v) { v = v == null ? "" : String(v); return /[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; }
  function toCsv(list) {
    var cols = ["id", "type", "finishedAt", "day", "title", "roundsDone", "roundsPlanned", "hingeDone", "hingeMin", "effort", "weight", "note"];
    var rows = [cols.join(",")];
    list.forEach(function (s) { rows.push(cols.map(function (c) { return csvCell(s[c]); }).join(",")); });
    return rows.join("\n");
  }
  function download(name, text, mime) {
    try {
      var blob = new Blob([text], { type: mime });
      var url = URL.createObjectURL(blob);
      var a = document.createElement("a");
      a.href = url; a.download = name; a.style.display = "none";
      document.body.appendChild(a); a.click();
      setTimeout(function () { document.body.removeChild(a); URL.revokeObjectURL(url); }, 1500);
      return true;
    } catch (e) { return false; }
  }
  function stamp() { var d = new Date(); return d.getFullYear() + pad(d.getMonth() + 1) + pad(d.getDate()); }
  function exportData(kind) {
    var list = sessions();
    var ok = kind === "json"
      ? download("workout-coach-backup-" + stamp() + ".json", JSON.stringify({ app: "workout-coach", exportedAt: new Date().toISOString(), sessions: list }, null, 2), "application/json")
      : download("workout-coach-backup-" + stamp() + ".csv", toCsv(list), "text/csv");
    $("exportStatus").textContent = (ok ? "Exported " : "Export failed for ") + list.length + " entr" + (list.length === 1 ? "y" : "ies") + " as " + kind.toUpperCase() + ".";
    toast(ok ? kind.toUpperCase() + " backup exported" : "Export failed");
  }

  /* ---------- Events ---------- */
  function on(id, ev, fn) { $(id).addEventListener(ev, fn); }

  document.querySelectorAll(".tab").forEach(function (t) { t.addEventListener("click", function () { showView(t.getAttribute("data-view")); }); });
  on("refreshBtn", "click", function () { location.reload(); });
  function toggleMute() { state.muted = !state.muted; saveState(); renderMute(); if (!state.muted) chime("tap"); }
  on("muteBtn", "click", toggleMute);
  on("runnerMuteBtn", "click", toggleMute);

  on("rounds2", "click", function () { state.rounds = 2; saveState(); renderToday(); });
  on("rounds3", "click", function () { state.rounds = 3; saveState(); renderToday(); });
  on("dayPrev", "click", function () { setDay(state.cycleDay - 1); });
  on("dayNext", "click", function () { setDay(state.cycleDay + 1); });
  on("daySelect", "change", function () { setDay(this.value); });
  on("startTodayBtn", "click", function () { var a = load(K_ACTIVE, null); openRunner(state.cycleDay, !(a && a.day === state.cycleDay)); });
  on("hoopsPre", "click", function () { logHoops("pre"); });
  on("hoopsPost", "click", function () { logHoops("post"); });
  on("resumeBtn", "click", function () { var a = load(K_ACTIVE, null); if (a) openRunner(a.day, false); });
  on("discardBtn", "click", function () { remove(K_ACTIVE); renderToday(); toast("Session discarded"); });

  $("planWeeks").addEventListener("click", function (e) {
    var b = e.target.closest(".day-card"); if (!b) return;
    selectedDay = clampDay(b.getAttribute("data-day"));
    renderPlan();
    $("dayPreview").scrollIntoView({ behavior: "smooth", block: "nearest" });
  });
  on("previewStart", "click", function () { if (selectedDay) openRunner(selectedDay, true); });
  on("previewSetCurrent", "click", function () { if (selectedDay) { setDay(selectedDay); toast("Current day set to Day " + selectedDay); } });

  on("runnerClose", "click", closeRunner);
  on("timerStart", "click", startTimer);
  on("timerPause", "click", pauseTimer);
  on("timerReset", "click", resetTimer);
  on("timerPlus", "click", plus15);
  on("timerSkip", "click", function () { if (active.timer.running) active.timer.remaining = 0; advancePhase(); renderTimer(); });

  $("roundTabs").addEventListener("click", function (e) {
    var b = e.target.closest(".round-tab"); if (!b) return;
    active.round = parseInt(b.getAttribute("data-round"), 10) || 0; persistActive(); renderRunner();
  });
  $("exerciseList").addEventListener("change", function (e) {
    var i = e.target.getAttribute("data-ex"); if (i == null) return;
    active.checks[active.round][+i] = !!e.target.checked; persistActive();
    var info = dayInfo(active.day);
    var doneCount = active.checks[active.round].filter(Boolean).length;
    $("roundStatus").textContent = "Round " + (active.round + 1) + " of " + active.rounds + " · " + doneCount + " / " + info.exercises.length + " checked";
    var tab = document.querySelector('.round-tab[data-round="' + active.round + '"]');
    if (tab) tab.classList.toggle("complete", doneCount === info.exercises.length);
    if (doneCount === info.exercises.length) chime("tap");
  });
  on("hingeDone", "change", function () { active.hingeDone = this.checked; persistActive(); });
  on("hingeMin", "input", function () { active.hingeMin = this.value; persistActive(); });
  on("cooldownStart", "click", startCooldown);
  on("swapStretch", "click", swapStretch);
  $("stretchList").addEventListener("click", function (e) {
    var li = e.target.closest("li"); if (!li) return;
    pauseCooldown();
    active.stretchIdx = +li.getAttribute("data-stretch");
    active.cooldown.remaining = stretchById(active.stretches[active.stretchIdx].id).seconds;
    persistActive(); renderStretches();
  });
  on("finishBtn", "click", openWrap);

  on("wrapClose", "click", closeWrap);
  on("wrapBackdrop", "click", function () { if (!wrapSaved) closeWrap(); });
  on("weightToggle", "click", function () {
    var show = $("weightField").classList.contains("hidden");
    $("weightField").classList.toggle("hidden", !show);
    $("weightHiddenNote").classList.toggle("hidden", show);
    this.setAttribute("aria-pressed", show ? "true" : "false");
    this.textContent = show ? "Hide Weight" : "Show Weight Entry";
    if (!show) { $("weightInput").value = ""; $("includeWeight").checked = false; }
  });
  document.querySelectorAll(".effort-seg .seg-btn").forEach(function (b) {
    b.addEventListener("click", function () {
      document.querySelectorAll(".effort-seg .seg-btn").forEach(function (x) { x.classList.remove("active"); });
      b.classList.add("active");
    });
  });
  on("saveSession", "click", saveSession);
  on("copyHealth", "click", copyForHealth);
  on("appleHealth", "click", function (e) {
    var href = this.getAttribute("href") || "";
    if (href.indexOf("shortcuts://run-shortcut") !== 0) { e.preventDefault(); return; }
    toast("Opening the Log Workout shortcut…");
  });
  on("wrapDone", "click", function () {
    closeWrap();
    $("runner").hidden = true; document.body.style.overflow = "";
    active = null;
    showView("log");
  });

  on("logWeightToggle", "click", function () { logReveal = !logReveal; renderLog(); });
  on("exportJson", "click", function () { exportData("json"); });
  on("exportCsv", "click", function () { exportData("csv"); });
  $("logList").addEventListener("click", function (e) {
    var b = e.target.closest(".del-btn"); if (!b) return;
    if (!b.classList.contains("confirm")) {
      document.querySelectorAll(".del-btn.confirm").forEach(function (x) { x.classList.remove("confirm"); x.textContent = "Delete"; });
      b.classList.add("confirm"); b.textContent = "Tap to confirm"; return;
    }
    var id = b.getAttribute("data-del");
    saveSessions(sessions().filter(function (s) { return s.id !== id; }));
    renderLog(); renderPlan(); toast("Entry deleted");
  });

  /* ---------- Boot ---------- */
  renderMute();
  showView("today");
  window.WorkoutCoach = {
    getState: function () { return JSON.parse(JSON.stringify(state)); },
    getSessions: sessions,
    healthUrl: healthUrl,
    summary: healthSummary
  };
})();
