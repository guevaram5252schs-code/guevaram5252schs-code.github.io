/* Shot Coach v2 · 2K Basketball Trainer
   Privacy: 100% on-device live camera + pose tracking only.
   Zero video/photo recording, zero canvas export, zero uploads, zero ads, zero TTS.
   Saved data is numbers-only in localStorage (shotCoach.session.v1). */

const APP_VERSION = "2026-12-23-shot-coach-duo-m1";
const STORAGE_KEY = "shotCoach.session.v1";
const PREFS_KEY = "shotCoach.prefs.v1";
const RELOAD_GUARD_KEY = "shotCoach.reloadedTo";
const VENDOR_BASE = new URL("../vendor/mediapipe-1.2.3/", location.href).href;
const ZOOMS = [0.5, 0.75, 1, 1.5, 2, 3, 4];
const ZOOM_MIN = 0.5, ZOOM_MAX = 4;
const ZOOM_PRESETS = [0.5, 1, 1.5, 2];
const normZoom = (z) => Math.round(clamp(z, ZOOM_MIN, ZOOM_MAX) * 20) / 20;

const $ = (id) => document.getElementById(id);
const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
const lerp = (a, b, t) => a + (b - a) * t;
const r2 = (v) => Math.round(v * 100) / 100;

function angleDeg(a, b, c) {
  const v1x = a.x - b.x, v1y = a.y - b.y, v2x = c.x - b.x, v2y = c.y - b.y;
  const denom = Math.hypot(v1x, v1y) * Math.hypot(v2x, v2y);
  if (!denom) return 180;
  return (Math.acos(clamp((v1x * v2x + v1y * v2y) / denom, -1, 1)) * 180) / Math.PI;
}

// ------------------------------------------------------------ Update & Home Screen Auto-Reload
let pendingUpdateVersion = null;
let reloadInFlight = false;

async function clearCachesAndReload(targetVersion) {
  if (reloadInFlight) return;
  reloadInFlight = true;
  try { sessionStorage.setItem(RELOAD_GUARD_KEY, String(targetVersion || "manual")); } catch {}
  try {
    if ("serviceWorker" in navigator) {
      const regs = await navigator.serviceWorker.getRegistrations();
      await Promise.all(regs.map((r) => r.unregister().catch(() => {})));
    }
  } catch {}
  try {
    if ("caches" in window) {
      const keys = await caches.keys();
      await Promise.all(keys.map((k) => caches.delete(k).catch(() => {})));
    }
  } catch {}
  const url = new URL(location.href);
  url.searchParams.set("v", String(targetVersion || Date.now()));
  location.replace(url.toString());
}

async function checkBuildVersion(autoReload) {
  try {
    const res = await fetch("./build.json?t=" + Date.now(), { cache: "no-store" });
    if (!res.ok) return;
    const data = await res.json();
    const liveVer = data && typeof data.version === "string" ? data.version.trim() : "";
    if (!liveVer || liveVer === APP_VERSION) {
      pendingUpdateVersion = null;
      $("updateBtn")?.classList.add("hidden");
      return;
    }
    pendingUpdateVersion = liveVer;
    let guard = null;
    try { guard = sessionStorage.getItem(RELOAD_GUARD_KEY); } catch {}
    if (autoReload && guard !== liveVer) { await clearCachesAndReload(liveVer); return; }
    $("updateBtn")?.classList.remove("hidden");
  } catch {
    // offline: stay on the loaded build, never loop
  }
}

function initUpdateWatcher() {
  checkBuildVersion(true);
  window.addEventListener("pageshow", () => checkBuildVersion(true));
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") checkBuildVersion(true);
  });
  window.addEventListener("focus", () => checkBuildVersion(true));
  setInterval(() => {
    if (document.visibilityState === "visible") checkBuildVersion(false);
  }, 30 * 1000);
  $("updateBtn")?.addEventListener("click", () => clearCachesAndReload(pendingUpdateVersion || Date.now()));
}

// ------------------------------------------------------------ Web Audio Engine (Zero TTS)
const Sound = {
  ac: null, master: null, enabled: true,
  init() {
    if (this.ac) { if (this.ac.state === "suspended") this.ac.resume().catch(() => {}); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    try {
      this.ac = new AC();
      this.master = this.ac.createGain();
      this.master.gain.value = 0.45;
      this.master.connect(this.ac.destination);
      if (this.ac.state === "suspended") this.ac.resume().catch(() => {});
    } catch { this.ac = null; }
  },
  tone(freq, startOffset, dur, type, vol, endFreq) {
    if (!this.enabled || !this.ac || !this.master) return;
    const t = this.ac.currentTime + startOffset;
    const osc = this.ac.createOscillator();
    const g = this.ac.createGain();
    osc.type = type || "sine";
    osc.frequency.setValueAtTime(freq, t);
    if (endFreq) osc.frequency.exponentialRampToValueAtTime(endFreq, t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(g); g.connect(this.master);
    osc.start(t); osc.stop(t + dur + 0.02);
  },
  swish(startOffset) {
    if (!this.enabled || !this.ac || !this.master) return;
    const len = Math.floor(this.ac.sampleRate * 0.22);
    const buf = this.ac.createBuffer(1, len, this.ac.sampleRate);
    const ch = buf.getChannelData(0);
    for (let i = 0; i < len; i++) ch[i] = (Math.random() * 2 - 1) * Math.sin((i / len) * Math.PI) * 0.35;
    const src = this.ac.createBufferSource();
    src.buffer = buf;
    const filter = this.ac.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.setValueAtTime(2400, this.ac.currentTime + startOffset);
    filter.Q.value = 1.6;
    const g = this.ac.createGain();
    g.gain.value = 0.28;
    src.connect(filter); filter.connect(g); g.connect(this.master);
    src.start(this.ac.currentTime + startOffset);
  },
  playGreen() {
    this.init();
    this.tone(1318.5, 0.0, 0.34, "triangle", 0.32);
    this.tone(1975.5, 0.03, 0.42, "sine", 0.26);
    this.tone(2637.0, 0.06, 0.48, "sine", 0.20);
    this.swish(0.05);
  },
  playSlightly() { this.init(); this.tone(420, 0.0, 0.09, "triangle", 0.22, 290); },
  playVery() { this.init(); this.tone(160, 0.0, 0.16, "sine", 0.28, 78); },
  playTakeover() {
    this.init();
    [523.25, 659.25, 783.99, 1046.5, 1318.5].forEach((f, i) => this.tone(f, 0.12 + i * 0.055, 0.32, "triangle", 0.18));
  },
};

// ------------------------------------------------------------ Same-Origin MediaPipe Pose Loader
let cachedAssetsPromise = null;

function decodeB64(b64) {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

async function fetchParts(spec, onStep) {
  const chunks = [];
  for (const part of spec.parts) {
    const res = await fetch(VENDOR_BASE + part);
    if (!res.ok) throw new Error("Failed to load pose asset: " + part);
    chunks.push(decodeB64(await res.text()));
    if (onStep) onStep();
  }
  const total = chunks.reduce((s, c) => s + c.length, 0);
  let bytes = new Uint8Array(total);
  let off = 0;
  for (const c of chunks) { bytes.set(c, off); off += c.length; }
  if (spec.gzip) {
    bytes = new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream("gzip"))).arrayBuffer());
  }
  const digest = [...new Uint8Array(await crypto.subtle.digest("SHA-256", bytes))].map((b) => b.toString(16).padStart(2, "0")).join("");
  if (digest !== spec.sha256 || bytes.length !== spec.size) throw new Error("Pose model integrity check failed — reload page");
  return bytes;
}

function loadPoseAssets(onStep) {
  if (!cachedAssetsPromise) {
    cachedAssetsPromise = (async () => {
      const m = await fetch(VENDOR_BASE + "manifest.json");
      if (!m.ok) throw new Error("Pose manifest unavailable");
      const manifest = await m.json();
      const [wasmBytes, modelBytes] = await Promise.all([fetchParts(manifest.wasm, onStep), fetchParts(manifest.model, onStep)]);
      return { wasmUrl: URL.createObjectURL(new Blob([wasmBytes], { type: "application/wasm" })), modelBytes };
    })().catch((err) => { cachedAssetsPromise = null; throw err; });
  }
  return cachedAssetsPromise;
}

async function createPoseLandmarker(onStep) {
  const { wasmUrl, modelBytes } = await loadPoseAssets(onStep);
  const { PoseLandmarker } = await import(VENDOR_BASE + "vision_bundle.mjs");
  const fileset = { wasmLoaderPath: VENDOR_BASE + "vision_wasm_internal.js", wasmBinaryPath: wasmUrl };
  let lastErr = null;
  for (const delegate of ["GPU", "CPU"]) {
    try {
      const landmarker = await PoseLandmarker.createFromOptions(fileset, {
        baseOptions: { modelAssetBuffer: modelBytes.slice(), delegate },
        runningMode: "VIDEO", numPoses: 1,
        minPoseDetectionConfidence: 0.5, minPosePresenceConfidence: 0.5, minTrackingConfidence: 0.5,
      });
      return { landmarker, delegate };
    } catch (err) { lastErr = err; }
  }
  throw lastErr || new Error("Could not initialize pose tracker");
}

// ------------------------------------------------------------ State
const GRADE_CODES = {
  VE: { code: "VE", label: "VERY EARLY", tier: "red" },
  SE: { code: "SE", label: "SLIGHTLY EARLY", tier: "amber" },
  GR: { code: "GR", label: "EXCELLENT · GREEN!", tier: "green" },
  SL: { code: "SL", label: "SLIGHTLY LATE", tier: "amber" },
  VL: { code: "VL", label: "VERY LATE", tier: "red" },
};

const state = {
  mode: "jump", hand: "R", facing: "user", zoom: 1,
  lenses: [], lensIdx: 0, lensFront: true, lensLabel: "Front",
  fit: "fit",            // "fit" = object-fit contain (default, full frame) | "fill" = cover
  hwZoom: null,          // hardware zoom capabilities {min,max,step} or null
  hwApplied: 1,          // hardware zoom currently applied
  digitalScale: 1,       // client-side scale on top of hardware zoom
  track: null,
  camActive: false, stream: null, landmarker: null, loadingModel: false, lastVideoTime: -1,
  smoothLms: null, lastPoseAt: 0, lastLiveBox: null,
  phase: "READY", phaseStartMs: 0,
  hist: [],            // rolling pose history for live detection (numbers per frame)
  base: null,          // standing baseline (hipY, ankleY, noseY, torso)
  dipMinKnee: 180, setElbow: 90, setTuck: 0,
  cooldownUntil: 0, pending: null,
  apexEstMs: 0, apexConfirmed: false, releaseMs: 0,
  lastReleaseWrist: null,
  meterProgress: 0, meterLocked: false, meterGrade: null, meterBonusMs: 0, meterFlashUntil: 0,
  splashRings: [], particles: [],
  shots: [], streak: 0, bestStreak: 0,
  demoActive: false, demoStartMs: 0, demoIndex: 0, demoScenario: null, demoReleased: false,
  demoLms: null,
  view: "fit",           // Wide Basket View: "fit" | "wide" (wide = full frame, never cropped)
  hoopGuide: true,       // rim/backboard alignment guide overlay
  layout: "outer",
};

function loadSession() {
  try {
    const raw = JSON.parse(localStorage.getItem(STORAGE_KEY) || "null");
    if (raw && Array.isArray(raw.shots)) {
      state.shots = raw.shots.filter((s) => s && typeof s.ms === "number" && typeof s.form === "number" && GRADE_CODES[s.g]).slice(-100);
      state.streak = Number.isFinite(raw.streak) ? Math.max(0, Math.round(raw.streak)) : 0;
      state.bestStreak = Number.isFinite(raw.bestStreak) ? Math.max(0, Math.round(raw.bestStreak)) : 0;
    }
  } catch {}
  try {
    const p = JSON.parse(localStorage.getItem(PREFS_KEY) || "null");
    if (p) {
      if (p.mode === "jump" || p.mode === "set") state.mode = p.mode;
      if (p.hand === "R" || p.hand === "L") state.hand = p.hand;
      if (typeof p.sound === "boolean") Sound.enabled = p.sound;
      if (Number.isFinite(p.zoom) && p.zoom >= ZOOM_MIN && p.zoom <= ZOOM_MAX) state.zoom = normZoom(p.zoom);
      if (p.fit === "fit" || p.fit === "fill") state.fit = p.fit;
      if (p.view === "fit" || p.view === "wide") state.view = p.view;
      if (typeof p.hoopGuide === "boolean") state.hoopGuide = p.hoopGuide;
    }
  } catch {}
}

function saveSession() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ shots: state.shots.slice(-100), streak: state.streak, bestStreak: state.bestStreak }));
  } catch {}
}

function savePrefs() {
  try { localStorage.setItem(PREFS_KEY, JSON.stringify({ mode: state.mode, hand: state.hand, sound: Sound.enabled, zoom: state.zoom, fit: state.fit, view: state.view, hoopGuide: state.hoopGuide })); } catch {}
}

// ------------------------------------------------------------ Safe stage (dynamic HUD bounds)
function safeStage() {
  const stageR = $("stage").getBoundingClientRect();
  const tb = document.querySelector(".top-bar").getBoundingClientRect();
  const bb = document.querySelector(".bottom-hud").getBoundingClientRect();
  const H = canvasH;
  let top = tb.bottom - stageR.top;
  const tk = $("takeoverBanner");
  if (tk && !tk.classList.contains("hidden")) top = Math.max(top, tk.getBoundingClientRect().bottom - stageR.top);
  // Always reserve the grade-callout slot so a release banner can never cover the figure.
  const gc = $("gradeCallout");
  if (gc) {
    const wasHidden = gc.classList.contains("hidden");
    if (wasHidden) { gc.style.visibility = "hidden"; gc.classList.remove("hidden"); }
    const r = gc.getBoundingClientRect();
    if (wasHidden) { gc.classList.add("hidden"); gc.style.visibility = ""; }
    top = Math.max(top, r.bottom - stageR.top);
  }
  const sidePanel = state.layout !== "outer" && bb.left - stageR.left > canvasW * 0.4;
  const bottom = sidePanel ? H : Math.min(H, bb.top - stageR.top);
  const pad = Math.max(8, Math.round(H * 0.018));
  top = clamp(top + pad, 0, H);
  const right = sidePanel ? Math.min(canvasW, bb.left - stageR.left) - pad : canvasW - 8;
  return { top, bottom: Math.max(top + 60, bottom - pad), left: 8, right: Math.max(right, 120) };
}

// ------------------------------------------------------------ Grading & Coaching
function computeGreenWindowMs(setElbow, dipMinKnee) {
  let bonus = 0;
  if (setElbow >= 76 && setElbow <= 106) bonus += 9;
  else if (setElbow >= 68 && setElbow <= 114) bonus += 4;
  if (dipMinKnee <= 156 && dipMinKnee >= 110) bonus += 5;
  return { halfWindowMs: 36 + bonus, bonusMs: bonus };
}

// m: { deltaMs, setElbow, releaseExt, dipMinKnee, lift, relH, tuck, holdSec, demo? }
function gradeShot(m) {
  const { halfWindowMs, bonusMs } = computeGreenWindowMs(m.setElbow, m.dipMinKnee);
  const absDelta = Math.abs(m.deltaMs);
  let code = "GR";
  if (absDelta <= halfWindowMs) code = "GR";
  else if (m.deltaMs < 0) code = absDelta <= halfWindowMs + 52 ? "SE" : "VE";
  else code = absDelta <= halfWindowMs + 52 ? "SL" : "VL";

  const legOk = state.mode === "set" ? m.dipMinKnee <= 162 : m.lift >= 0.035;
  const heightOk = m.relH >= 0.02;
  const tuckOk = m.tuck <= 0.36;
  const holdOk = m.holdSec >= 0.28;

  const timingScore = clamp(40 - (absDelta / 120) * 40, 4, 40);
  const elbowErr = Math.abs(m.setElbow - 90);
  const elbowScore = clamp(25 - (elbowErr / 35) * 25, 5, 25) * (tuckOk ? 1 : 0.72);
  const heightScore = heightOk ? 12 : clamp(12 + m.relH * 30, 3, 12);
  const holdScore = clamp((m.holdSec / 0.4) * 8, 1, 8);
  const legScore = legOk ? 15 : 6;
  const formScore = Math.round(clamp(timingScore + elbowScore + heightScore + holdScore + legScore, 20, 100));

  const sign = m.deltaMs > 0 ? "+" : "";
  let cue;
  if (code !== "GR") {
    cue = m.deltaMs < 0
      ? (state.mode === "jump" ? "Released " + Math.abs(Math.round(m.deltaMs)) + " ms early — ride the rise to the top before snapping." : "Rushed the release — let the ball reach full set-point extension.")
      : "Released " + Math.round(m.deltaMs) + " ms late — snap right as the rise peaks.";
  } else if (!legOk && state.mode === "jump") {
    cue = "Flat-footed — load knees & lift through release";
  } else if (!heightOk) {
    cue = "Low/pushed release — finish higher above forehead";
  } else if (!tuckOk) {
    cue = "Elbow flared — tuck under ball";
  } else if (!holdOk) {
    cue = "Hold that gooseneck follow-through!";
  } else if (elbowErr <= 7) {
    cue = "Money one-motion release at the top — elbow locked at " + Math.round(m.setElbow) + "°!";
  } else {
    cue = "Pure green bean! Clean rhythm and silky gooseneck follow-through.";
  }

  return {
    grade: GRADE_CODES[code], deltaMs: Math.round(m.deltaMs), setElbow: Math.round(m.setElbow),
    releaseExt: Math.round(m.releaseExt), dipMinKnee: Math.round(m.dipMinKnee),
    lift: r2(m.lift), relH: r2(m.relH), tuck: r2(m.tuck), holdSec: r2(m.holdSec),
    legOk, heightOk, tuckOk, holdOk, formScore, bonusMs, halfWindowMs, cue, sign,
  };
}

let gradeHideTimer = null;

function recordShotResult(result) {
  const isGreen = result.grade.code === "GR";
  state.streak = isGreen ? state.streak + 1 : 0;
  if (state.streak > state.bestStreak) state.bestStreak = state.streak;
  const checks = (result.legOk ? 1 : 0) + (result.heightOk ? 2 : 0) + (result.tuckOk ? 4 : 0) + (result.holdOk ? 8 : 0);
  state.shots.push({
    n: state.shots.length + 1, g: result.grade.code, ms: result.deltaMs, el: result.setElbow,
    rel: result.releaseExt, dip: result.dipMinKnee, form: result.formScore, m: state.mode === "jump" ? 1 : 0,
    lf: result.lift, hd: result.holdSec, ck: checks,
  });
  saveSession();

  state.meterLocked = true;
  state.meterProgress = clamp(0.82 + (result.deltaMs / 160) * 0.30, 0.25, 1.08);
  state.meterGrade = result.grade;
  state.meterBonusMs = result.bonusMs;
  state.meterFlashUntil = performance.now() + 1800;

  if (isGreen) {
    Sound.playGreen();
    if (state.streak >= 3) Sound.playTakeover();
    triggerGreenSplash();
  } else if (result.grade.tier === "amber") Sound.playSlightly();
  else Sound.playVery();

  showGradeCallout(result);
  updateHudNumbers(result);
  renderLogDrawer();
}

function triggerGreenSplash() {
  const flash = $("greenFlash");
  if (flash) { flash.classList.add("active"); setTimeout(() => flash.classList.remove("active"), 260); }
  const safe = safeStage();
  let cx = canvasW * 0.62, cy = (safe.top + safe.bottom) / 2;
  if (lastMeterCenter) { cx = lastMeterCenter.x; cy = lastMeterCenter.y; }
  state.splashRings.push({ x: cx, y: cy, r: 16, maxR: 130, alpha: 1 });
  for (let i = 0; i < 24; i++) {
    const ang = (Math.PI * 2 * i) / 24 + Math.random() * 0.2;
    const spd = 2.2 + Math.random() * 4.5;
    state.particles.push({ x: cx, y: cy, vx: Math.cos(ang) * spd, vy: Math.sin(ang) * spd, size: 2.5 + Math.random() * 3.5, alpha: 1,
      color: state.streak >= 3 ? (i % 2 === 0 ? "#00ff87" : "#ffb800") : "#00ff87" });
  }
}

function showGradeCallout(result) {
  const box = $("gradeCallout");
  if (!box) return;
  box.classList.remove("hidden", "grade-green", "grade-amber", "grade-red");
  box.classList.add("grade-" + result.grade.tier);
  $("gradeTitle").textContent = result.grade.label;
  const dir = result.grade.code === "GR" ? "ON TIME" : result.deltaMs < 0 ? "EARLY" : "LATE";
  $("gradeDelta").textContent = result.sign + result.deltaMs + " ms · " + dir + " · FORM " + result.formScore + " · HOLD " + result.holdSec.toFixed(2) + "s";
  $("gradeCue").textContent = result.cue;
  clearTimeout(gradeHideTimer);
  gradeHideTimer = setTimeout(() => box.classList.add("hidden"), 3400);
}

function setChip(id, label, ok) {
  const el = $(id);
  if (!el) return;
  el.classList.remove("ok", "warn");
  if (ok == null) { el.textContent = label + " · --"; return; }
  el.classList.add(ok ? "ok" : "warn");
  el.textContent = label + (ok ? " · ✓" : " · FIX");
}

function updateHudNumbers(r) {
  const last = r || (state.shots.length ? state.shots[state.shots.length - 1] : null);
  if (r) {
    $("mTiming").textContent = r.sign + r.deltaMs + "ms";
    $("mElbow").textContent = r.setElbow + "°";
    $("mRelease").textContent = r.releaseExt + "°";
    $("mLift").textContent = (r.lift >= 0 ? "+" : "") + r.lift.toFixed(2);
    $("mHold").textContent = r.holdSec.toFixed(2) + "s";
    $("mForm").textContent = String(r.formScore);
    setChip("cLeg", "LEGS", r.legOk);
    setChip("cHeight", "HEIGHT", r.heightOk);
    setChip("cElbow", "TUCK", r.tuckOk);
    setChip("cHold", "GOOSENECK", r.holdOk);
  } else if (last) {
    $("mTiming").textContent = (last.ms > 0 ? "+" : "") + last.ms + "ms";
    $("mElbow").textContent = last.el + "°";
    $("mRelease").textContent = last.rel + "°";
    $("mLift").textContent = typeof last.lf === "number" ? (last.lf >= 0 ? "+" : "") + last.lf.toFixed(2) : "--";
    $("mHold").textContent = typeof last.hd === "number" ? last.hd.toFixed(2) + "s" : "--";
    $("mForm").textContent = String(last.form);
    const ck = typeof last.ck === "number" ? last.ck : null;
    setChip("cLeg", "LEGS", ck == null ? null : !!(ck & 1));
    setChip("cHeight", "HEIGHT", ck == null ? null : !!(ck & 2));
    setChip("cElbow", "TUCK", ck == null ? null : !!(ck & 4));
    setChip("cHold", "GOOSENECK", ck == null ? null : !!(ck & 8));
  } else {
    for (const id of ["mTiming", "mElbow", "mRelease", "mLift", "mHold", "mForm"]) $(id).textContent = "--";
    setChip("cLeg", "LEGS", null); setChip("cHeight", "HEIGHT", null); setChip("cElbow", "TUCK", null); setChip("cHold", "GOOSENECK", null);
  }

  const total = state.shots.length;
  const greens = state.shots.filter((s) => s.g === "GR").length;
  const greenPct = (total ? Math.round((greens / total) * 100) : 0) + "%";
  const avgForm = total ? String(Math.round(state.shots.reduce((a, s) => a + s.form, 0) / total)) : "--";
  $("sGreenPct").textContent = greenPct; $("sGreenPctL").textContent = greenPct;
  $("sShots").textContent = String(total); $("sShotsL").textContent = String(total);
  $("sAvgForm").textContent = avgForm;
  $("sStreak").textContent = String(state.streak); $("sStreakL").textContent = String(state.streak);
  const rc = resultCounts();
  if ($("sMade")) $("sMade").textContent = String(rc.made);
  if ($("sMiss")) $("sMiss").textContent = String(rc.miss);
  if ($("sGreenN")) $("sGreenN").textContent = String(rc.green);
  if ($("sFgPct")) $("sFgPct").textContent = rc.fg;
  $("logCountBadge").textContent = String(total);
  $("logBestStreak").textContent = String(state.bestStreak);
  $("logWindowBonus").textContent = "+" + state.meterBonusMs + " ms";

  const recent = state.shots.slice(-10);
  const avgMs = recent.length ? recent.reduce((a, s) => a + s.ms, 0) / recent.length : 0;
  const marker = $("biasMarker");
  if (marker) {
    marker.style.left = clamp(50 + (avgMs / 100) * 42, 8, 92) + "%";
    marker.style.backgroundColor = Math.abs(avgMs) <= 28 ? "#00ff87" : Math.abs(avgMs) <= 65 ? "#ffb800" : "#ff3b5c";
  }

  const banner = $("takeoverBanner"), text = $("takeoverText");
  if (banner && text) {
    if (state.streak >= 3) {
      banner.classList.remove("hidden"); banner.classList.add("on-fire");
      text.textContent = "🔥 ON FIRE · TAKEOVER (" + state.streak + " GREENS)";
    } else if (state.streak >= 1) {
      banner.classList.remove("hidden", "on-fire");
      text.textContent = "GREEN STREAK · " + state.streak;
    } else {
      banner.classList.add("hidden"); banner.classList.remove("on-fire");
    }
  }
}

function renderLogDrawer() {
  const tbody = $("logBody");
  if (!tbody) return;
  if (!state.shots.length) {
    tbody.innerHTML = '<tr class="empty-row"><td colspan="9">No shots yet — tap ▶ Demo or Start Live Camera!</td></tr>';
    return;
  }
  tbody.innerHTML = [...state.shots].reverse().slice(0, 40).map((s) => {
    const info = GRADE_CODES[s.g] || GRADE_CODES.GR;
    const short = s.g === "GR" ? "GREEN" : s.g === "SE" ? "S. EARLY" : s.g === "VE" ? "V. EARLY" : s.g === "SL" ? "S. LATE" : "V. LATE";
    const ck = typeof s.ck === "number" ? s.ck : null;
    const checks = ck == null ? "--" : [1, 2, 4, 8].filter((b) => ck & b).length + "/4";
    return "<tr><td>" + s.n + "</td>" +
      '<td class="tag-' + info.tier + '">' + short + "</td>" +
      "<td>" + (s.ms > 0 ? "+" : "") + s.ms + "ms</td>" +
      "<td>" + s.el + "°</td>" +
      "<td>" + (typeof s.lf === "number" ? s.lf.toFixed(2) : "--") + "</td>" +
      "<td>" + (typeof s.hd === "number" ? s.hd.toFixed(2) + "s" : "--") + "</td>" +
      "<td>" + s.form + "</td>" +
      "<td>" + checks + "</td>" +
      "<td>" + (s.r === "made" ? "✓ MADE" : s.r === "miss" ? "✗ MISS" : "--") + "</td></tr>";
  }).join("");
}

function zoomLabel() { const z = Math.round(state.zoom * 100) / 100; return (Number.isInteger(z) ? z.toFixed(1) : String(z)) + "×"; }

function lensIsUltra(l) { return !!l && !l.front && /Ultra/.test(l.name); }
function findLensIdx(pred) { return state.lenses.findIndex(pred); }

function readHwZoomCaps(track) {
  try {
    const caps = track && track.getCapabilities ? track.getCapabilities() : null;
    if (caps && caps.zoom && Number.isFinite(caps.zoom.min) && Number.isFinite(caps.zoom.max) && caps.zoom.max > caps.zoom.min) {
      return { min: caps.zoom.min, max: caps.zoom.max, step: caps.zoom.step || 0.1 };
    }
  } catch {}
  return null;
}

async function applyHwZoom(z) {
  const t = state.track;
  if (!t || !state.hwZoom) return false;
  try {
    await t.applyConstraints({ advanced: [{ zoom: z }] });
    state.hwApplied = z;
    return true;
  } catch { return false; }
}

// Hybrid hardware + digital zoom. Target is the displayed zoom label (0.5..4).
async function applyZoomEngine() {
  const target = state.zoom;
  if (!state.camActive || !state.track) {
    state.hwApplied = 1;
    state.digitalScale = target; // demo mode: visual stage zoom
    applyZoom();
    return;
  }
  const ultra = lensIsUltra(currentLens());
  // Optical base: a dedicated ultra-wide lens is ~0.5x of the main lens.
  const base = ultra ? 0.5 : 1;
  let hw = 1;
  if (state.hwZoom) {
    const want = target / base;
    hw = clamp(want, state.hwZoom.min, state.hwZoom.max);
    await applyHwZoom(hw);
    hw = state.hwApplied;
  } else {
    state.hwApplied = 1;
  }
  state.digitalScale = clamp(target / (base * hw), 0.25, 8);
  applyZoom();
}

async function setZoom(target) {
  state.zoom = target;
  // Lens hand-offs on the rear cameras.
  if (state.camActive && !isFrontLens()) {
    const cur = currentLens();
    const uw = findLensIdx(lensIsUltra);
    const main = findLensIdx((l) => !l.front && /Main/.test(l.name));
    if (target <= 0.5 && uw >= 0 && !lensIsUltra(cur)) {
      state.lensIdx = uw;
      savePrefs();
      await startCamera({ keepZoom: true });
      return;
    }
    if (target >= 1 && lensIsUltra(cur) && main >= 0 && !state.hwZoom) {
      state.lensIdx = main;
      savePrefs();
      await startCamera({ keepZoom: true });
      return;
    }
  }
  savePrefs();
  await applyZoomEngine();
  syncControlLabels();
}

function stepZoom(dir) {
  let i = ZOOMS.indexOf(state.zoom);
  if (i < 0) i = ZOOMS.indexOf(1);
  i = clamp(i + dir, 0, ZOOMS.length - 1);
  return setZoom(ZOOMS[i]);
}

// Mirror ONLY front-facing lenses; never mirror rear lenses.
function isFrontLens() {
  return !!state.lensFront;
}

// ------------------------------------------------------------ Multi-lens camera switcher
function classifyLens(label, idx, total) {
  const l = (label || "").toLowerCase();
  if (!l) return null;
  const front = /front|facetime|user|truedepth|center stage|inner/.test(l) && !/back|rear/.test(l);
  if (front) {
    if (/center/.test(l)) return { front: true, name: "Front Center Stage" };
    if (/inner/.test(l)) return { front: true, name: "Inner Front" };
    if (/outer|cover/.test(l)) return { front: true, name: "Outer Front" };
    return { front: true, name: "Front" };
  }
  if (/ultra|0[.,]5/.test(l)) return { front: false, name: "Rear Ultra-Wide 0.5×" };
  if (/tele/.test(l)) return { front: false, name: "Rear Telephoto" };
  if (/back|rear|environment|wide/.test(l)) return { front: false, name: "Rear Main 1×" };
  return { front: false, name: "Camera " + (idx + 1) };
}

async function refreshLenses() {
  if (!navigator.mediaDevices || !navigator.mediaDevices.enumerateDevices) return;
  try {
    const devs = (await navigator.mediaDevices.enumerateDevices()).filter((d) => d.kind === "videoinput");
    const labeled = devs.length > 0 && devs.every((d) => d.label);
    if (!labeled) {
      // Before permission (or labels hidden): clean facingMode fallback.
      state.lenses = [
        { deviceId: "", facing: "user", front: true, name: "Front" },
        { deviceId: "", facing: "environment", front: false, name: "Rear" },
      ];
    } else {
      const list = devs.map((d, i) => {
        const c = classifyLens(d.label, i, devs.length) || { front: false, name: "Camera " + (i + 1) };
        return { deviceId: d.deviceId, facing: c.front ? "user" : "environment", front: c.front, name: c.name };
      });
      // Order: rear main, rear ultra-wide, rear telephoto, then front lenses.
      const rank = (x) => (x.front ? 4 : x.name.includes("Main") ? 0 : x.name.includes("Ultra") ? 1 : 2);
      list.sort((a, b) => rank(a) - rank(b));
      // De-duplicate identical friendly names.
      const seen = {};
      for (const x of list) { seen[x.name] = (seen[x.name] || 0) + 1; if (seen[x.name] > 1) x.name += " " + seen[x.name]; }
      state.lenses = list;
    }
    if (state.lensIdx >= state.lenses.length) state.lensIdx = 0;
  } catch { /* keep fallback */ }
}

function currentLens() {
  if (!state.lenses.length) {
    state.lenses = [
      { deviceId: "", facing: "user", front: true, name: "Front" },
      { deviceId: "", facing: "environment", front: false, name: "Rear" },
    ];
    state.lensIdx = state.facing === "environment" ? 1 : 0;
  }
  return state.lenses[state.lensIdx] || state.lenses[0];
}

function applyLens() {
  const l = currentLens();
  state.facing = l.facing;
  state.lensFront = l.front;
  state.lensLabel = l.name;
}

function applyZoom() {
  const v = $("video");
  const mirror = isFrontLens();
  const sc = state.camActive ? state.digitalScale : 1;
  v.style.transform = (mirror ? "scaleX(-1) " : "") + "scale(" + sc + ")";
  const fill = state.fit === "fill" && state.view !== "wide";
  v.classList.toggle("fit-fill", fill);
  v.classList.toggle("fit-fit", !fill);
}

function syncControlLabels() {
  $("modePill").textContent = state.mode === "jump" ? "JUMP" : "SET·FT";
  $("modeBtn").textContent = state.mode === "jump" ? "🏀 Jump" : "🎯 Set";
  $("handPill").textContent = state.hand === "R" ? "R-HAND" : "L-HAND";
  $("handBtn").textContent = state.hand === "R" ? "✋ R" : "✋ L";
  $("soundBtn").textContent = Sound.enabled ? "🔊" : "🔇";
  $("soundBtn").setAttribute("aria-pressed", String(Sound.enabled));
  $("camBtn").textContent = state.camActive ? "⏹ Stop" : "📷 Cam";
  const fl = $("flipBtn");
  if (fl) {
    if (window.innerWidth <= 420) {
      fl.textContent = "🔄 " + (state.lensFront ? "F" : "R");
      fl.title = "Switch lens: " + state.lensLabel;
    } else {
    const short = state.lensLabel.replace("Rear ", "R·").replace("Front ", "F·").replace(" Ultra-Wide", " UW").replace(" Telephoto", " Tele").replace(" Center Stage", " Ctr");
    fl.textContent = "🔄 " + short;
    fl.title = "Switch lens: " + state.lensLabel;
    }
  }
  $("camBtn").classList.toggle("ctrl-active", state.camActive);
  $("zoomPill").textContent = zoomLabel();
  $("zoomPill").classList.toggle("zoom-on", state.zoom !== 1);
  $("zoomOutBtn").disabled = state.zoom <= ZOOMS[0];
  $("zoomInBtn").disabled = state.zoom >= ZOOMS[ZOOMS.length - 1];
  const fill = state.fit === "fill";
  $("fitBtn").textContent = fill ? "Fill" : "Fit";
  $("fitBtn").setAttribute("aria-pressed", String(!fill));
  $("fitBtn").classList.toggle("fit-fill-on", fill);
  $("fitCtrlBtn").textContent = fill ? "▣ Fill" : "▭ Fit";
  $("fitCtrlBtn").classList.toggle("fit-fill-on", fill);
  syncDuoControls();
  applyZoom();
}

// ------------------------------------------------------------ iPhone Duo: layout, zoom presets/slider, Wide Basket View, hoop guide
// Automatic responsive layout: outer 5.4" (~375x812) single column; inner 7.6" unfolded
// (>=700px wide) uses a side-by-side coach panel so the basket viewport stays clear.
function detectLayout() {
  const w = window.innerWidth, h = window.innerHeight;
  if (w >= 700) return w > h ? "inner-landscape" : "inner-portrait";
  return "outer";
}

function applyLayout() {
  const lay = detectLayout();
  state.layout = lay;
  document.body.dataset.layout = lay;
  const pill = $("layoutPill");
  if (pill) pill.textContent = lay === "outer" ? "OUTER 5.4″" : lay === "inner-portrait" ? "INNER 7.6″" : "INNER 7.6″ ▭";
  demoFit = null;
  resizeCanvas();
}

function effectiveFit() { return state.view === "wide" ? "fit" : state.fit; }

function zoomEngineLabel() {
  if (!state.camActive) return "PREVIEW ZOOM";
  if (state.hwZoom) return "HW ZOOM";
  return "DIGITAL ZOOM";
}

function syncDuoControls() {
  const z = state.zoom;
  document.querySelectorAll(".zoom-preset").forEach((b) => {
    const on = Math.abs(Number(b.dataset.zoom) - z) < 0.001;
    b.classList.toggle("active", on);
    b.setAttribute("aria-pressed", String(on));
  });
  const sl = $("zoomSlider");
  if (sl && document.activeElement !== sl) sl.value = String(z);
  else if (sl) sl.value = String(z);
  if ($("zoomOut")) $("zoomOut").textContent = zoomLabel();
  const wide = state.view === "wide";
  for (const [id, on] of [["viewFitBtn", !wide], ["viewWideBtn", wide]]) {
    const b = $(id);
    if (b) { b.classList.toggle("active", on); b.setAttribute("aria-pressed", String(on)); }
  }
  const hg = $("hoopGuideBtn");
  if (hg) {
    hg.textContent = state.hoopGuide ? "◎ Hoop Guide On" : "◎ Hoop Guide Off";
    hg.classList.toggle("active", state.hoopGuide);
    hg.setAttribute("aria-pressed", String(state.hoopGuide));
  }
  const guide = $("hoopGuide");
  if (guide) {
    guide.classList.toggle("hidden", !state.hoopGuide);
    positionHoopGuide();
  }
  const zm = $("zoomModePill");
  if (zm) zm.textContent = zoomEngineLabel();
  document.body.classList.toggle("wide-view", wide);
}

// Keep the hoop guide inside the visible camera area (between top bar and bottom HUD / left of side panel).
function positionHoopGuide() {
  const guide = $("hoopGuide");
  if (!guide || guide.classList.contains("hidden")) return;
  const safe = safeStage();
  const h = Math.max(80, safe.bottom - safe.top);
  const w = safe.right - safe.left;
  const gw = clamp(Math.min(w * 0.30, h * 0.34), 70, 210);
  guide.style.width = gw + "px";
  guide.style.left = Math.round(safe.left + w * 0.06) + "px";
  guide.style.top = Math.round(safe.top + h * 0.10) + "px";
}

async function setView(view) {
  state.view = view === "wide" ? "wide" : "fit";
  if (state.view === "wide") {
    state.fit = "fit";              // never crop the hoop in Wide Basket View
    await setZoom(0.5);             // 0.5x Wide full-frame basket framing
    return;
  }
  savePrefs();
  syncControlLabels();
}

function toggleHoopGuide() {
  state.hoopGuide = !state.hoopGuide;
  savePrefs();
  syncControlLabels();
}

// ------------------------------------------------------------ Make / Miss result logging (numbers only, on-device)
function markResult(outcome) {
  // Tag the most recent shot that has no result yet; otherwise the latest shot (lets Michael correct a tap).
  let idx = -1;
  for (let i = state.shots.length - 1; i >= 0; i--) { if (state.shots[i].r == null) { idx = i; break; } }
  if (idx < 0) idx = state.shots.length - 1;
  if (idx < 0) { showToast("Take a shot first (▶ Demo or live), then tap Made / Miss."); setTimeout(() => showToast(""), 2200); return; }
  const s = state.shots[idx];
  s.r = s.r === outcome ? null : outcome;   // tap again to clear
  saveSession();
  updateHudNumbers(null);
  renderLogDrawer();
}

function resultCounts() {
  const made = state.shots.filter((s) => s.r === "made").length;
  const miss = state.shots.filter((s) => s.r === "miss").length;
  const green = state.shots.filter((s) => s.g === "GR").length;
  return { made, miss, green, fg: made + miss ? Math.round((made / (made + miss)) * 100) + "%" : "--" };
}

// ------------------------------------------------------------ Live pose geometry (aspect-corrected)
function aspect() {
  const v = $("video");
  return v.videoWidth && v.videoHeight ? v.videoWidth / v.videoHeight : 16 / 9;
}

function smoothLandmarks(raw) {
  if (!state.smoothLms) {
    state.smoothLms = raw.map((p) => ({ x: p.x, y: p.y, z: p.z || 0, visibility: p.visibility ?? 1 }));
    return state.smoothLms;
  }
  for (let i = 0; i < raw.length; i++) {
    const p = raw[i], s = state.smoothLms[i];
    s.x = lerp(s.x, p.x, 0.5); s.y = lerp(s.y, p.y, 0.5); s.z = lerp(s.z, p.z || 0, 0.5);
    s.visibility = p.visibility ?? 1;
  }
  return state.smoothLms;
}

// Geometry points in "height units" (x scaled by aspect) so angles are true in landscape video.
function geo(lms) {
  const a = aspect();
  return lms.map((p) => ({ x: p.x * a, y: p.y, v: p.visibility ?? 1 }));
}

function poseFeatures(lms) {
  const g = geo(lms);
  const isR = state.hand === "R";
  const S = isR ? 12 : 11, E = isR ? 14 : 13, W = isR ? 16 : 15, H = isR ? 24 : 23, K = isR ? 26 : 25, A = isR ? 28 : 27;
  const sh = { x: (g[11].x + g[12].x) / 2, y: (g[11].y + g[12].y) / 2 };
  const hip = { x: (g[23].x + g[24].x) / 2, y: (g[23].y + g[24].y) / 2 };
  const ank = { x: (g[27].x + g[28].x) / 2, y: (g[27].y + g[28].y) / 2 };
  const torso = Math.max(0.03, Math.hypot(sh.x - hip.x, sh.y - hip.y));
  const knee = Math.min(angleDeg(g[23], g[25], g[27]), angleDeg(g[24], g[26], g[28]));
  const elbow = angleDeg(g[S], g[E], g[W]);
  // Elbow tuck: perpendicular distance of elbow from the shoulder→wrist line, / torso.
  const dx = g[W].x - g[S].x, dy = g[W].y - g[S].y;
  const len = Math.hypot(dx, dy) || 1e-6;
  const tuck = Math.abs((g[E].x - g[S].x) * dy - (g[E].y - g[S].y) * dx) / len / torso;
  return {
    t: 0, sh, hip, ank, torso, knee, elbow, tuck,
    hipY: hip.y, ankleY: ank.y, noseY: g[0].y, wrY: g[W].y, wrX: g[W].x, noseX: g[0].x,
    wristAboveSh: (sh.y - g[W].y) / torso,
  };
}

// Facing: +1 = facing/shooting toward screen right, -1 = toward left, 0 = front-on.
function detectFacingDir(lms) {
  const g = geo(lms);
  const shMid = (g[11].x + g[12].x) / 2;
  const noseDx = g[0].x - shMid;
  const toeDx = ((g[31].x - g[29].x) + (g[32].x - g[30].x)) / 2;
  const shoulderSpan = Math.abs(g[11].x - g[12].x);
  const torso = Math.max(0.03, Math.abs(((g[23].y + g[24].y) / 2) - ((g[11].y + g[12].y) / 2)));
  const sideProfile = shoulderSpan < torso * 0.55;
  const score = noseDx * 0.6 + toeDx * 0.8;
  if (!sideProfile && Math.abs(score) < torso * 0.12) return 0;
  return score >= 0 ? 1 : -1;
}

function resetShotTracking() {
  state.phase = "READY";
  state.hist = [];
  state.pending = null;
}

function processLivePose(lms, nowMs) {
  const f = poseFeatures(lms);
  f.t = nowMs;
  state.hist.push(f);
  while (state.hist.length && nowMs - state.hist[0].t > 1600) state.hist.shift();

  // Standing baseline while ready
  if (state.phase === "READY" && !state.pending) {
    if (!state.base) state.base = { hipY: f.hipY, ankleY: f.ankleY, torso: f.torso };
    else if (f.knee > 160) {
      state.base.hipY = lerp(state.base.hipY, f.hipY, 0.06);
      state.base.ankleY = lerp(state.base.ankleY, f.ankleY, 0.06);
      state.base.torso = lerp(state.base.torso, f.torso, 0.06);
    }
    state.meterProgress = lerp(state.meterProgress, 0, 0.18);
    if (nowMs > state.cooldownUntil) state.meterLocked = false;
    if ($("statusPill").textContent !== "LIVE") $("statusPill").textContent = "TRACKING";
  }

  // Pending shot: wait for apex confirmation + follow-through hold, then grade.
  if (state.pending) { finalizePending(nowMs, f); return; }
  if (nowMs < state.cooldownUntil) return;

  const torso = state.base ? state.base.torso : f.torso;
  const prev = state.hist.length > 3 ? state.hist[state.hist.length - 4] : state.hist[0];
  const dt = Math.max(0.02, (nowMs - prev.t) / 1000);
  const wrVelUp = (prev.wrY - f.wrY) / dt / torso; // torso/s upward

  if (state.phase === "READY") {
    if (f.knee < 158 || (f.wristAboveSh > -0.05 && f.elbow < 125 && wrVelUp > 0.6)) {
      state.phase = "DIP"; state.phaseStartMs = nowMs;
      state.dipMinKnee = f.knee; state.setElbow = f.elbow; state.setTuck = f.tuck;
    }
  } else if (state.phase === "DIP") {
    state.dipMinKnee = Math.min(state.dipMinKnee, f.knee);
    state.meterProgress = clamp(0.18 + (165 - f.knee) / 140, 0.12, 0.35);
    $("statusPill").textContent = "DIP";
    if (f.wristAboveSh > 0.02 || wrVelUp > 1.0) {
      state.phase = "SET"; state.setElbow = f.elbow; state.setTuck = f.tuck;
    } else if (nowMs - state.phaseStartMs > 1600) state.phase = "READY";
  } else if (state.phase === "SET") {
    if (f.wristAboveSh < 0.6) {
      state.setElbow = lerp(state.setElbow, f.elbow, 0.35);
      state.setTuck = lerp(state.setTuck, f.tuck, 0.35);
    }
    state.meterProgress = clamp(0.35 + f.wristAboveSh * 0.38, 0.32, 0.68);
    $("statusPill").textContent = "SET POINT";
    if (f.wristAboveSh > 0.42 || f.elbow > 125) state.phase = "RISE";
    else if (nowMs - state.phaseStartMs > 1800) state.phase = "READY";
  } else if (state.phase === "RISE") {
    const extFrac = clamp((f.elbow - 85) / 85, 0, 1);
    state.meterProgress = clamp(0.55 + extFrac * 0.42, 0.55, 1.05);
    $("statusPill").textContent = "RISE";
    const released = f.elbow >= 150 && f.wristAboveSh > 0.5;
    if (released) beginPending(nowMs, f);
    else if (nowMs - state.phaseStartMs > 1600) state.phase = "READY";
  }
}

function beginPending(nowMs, f) {
  const base = state.base || { hipY: f.hipY, ankleY: f.ankleY, torso: f.torso };
  const torso = base.torso;
  const win = state.hist.filter((h) => nowMs - h.t <= 1200);
  let hipMin = Infinity, hipMinT = nowMs, ankMin = Infinity, kneeMin = state.dipMinKnee;
  for (const h of win) {
    if (h.hipY < hipMin) { hipMin = h.hipY; hipMinT = h.t; }
    if (h.ankleY < ankMin) ankMin = h.ankleY;
    kneeMin = Math.min(kneeMin, h.knee);
  }
  state.pending = {
    releaseMs: nowMs,
    releaseExt: f.elbow,
    relH: (f.noseY - f.wrY) / torso,           // + = wrist above nose/forehead line
    setElbow: state.setElbow,
    tuck: state.setTuck,
    dipMinKnee: kneeMin,
    hipLift: (base.hipY - hipMin) / torso,
    ankleLift: (base.ankleY - ankMin) / torso,
    hipMinT,
    apexConfirmed: false,
    apexMs: hipMinT,
    holdMs: 0,
    lastT: nowMs,
    wristApexT: nowMs,
    wristMinY: f.wrY,
  };
  state.phase = "FOLLOW";
  state.releaseMs = nowMs;
  $("statusPill").textContent = "RELEASE";
}

function finalizePending(nowMs, f) {
  const p = state.pending;
  const dtMs = nowMs - p.lastT;
  p.lastT = nowMs;
  // Gooseneck hold: arm stays extended and wrist stays high after release.
  if (f.elbow >= 142 && f.wristAboveSh > 0.35) p.holdMs += dtMs;
  if (f.wrY < p.wristMinY) { p.wristMinY = f.wrY; p.wristApexT = nowMs; }

  // Apex confirmation: hip (jump) — highest point; apex is confirmed once hips start descending.
  const win = state.hist.filter((h) => h.t >= p.releaseMs - 700);
  if (state.mode === "jump") {
    let hipMin = Infinity, hipMinT = p.hipMinT;
    for (const h of win) if (h.hipY < hipMin) { hipMin = h.hipY; hipMinT = h.t; }
    p.apexMs = hipMinT;
    const torso = state.base ? state.base.torso : f.torso;
    if (f.hipY > hipMin + torso * 0.025 || nowMs - hipMinT > 260) p.apexConfirmed = true;
  } else {
    p.apexMs = p.wristApexT;
    if (nowMs - p.wristApexT > 200) p.apexConfirmed = true;
  }

  const done = nowMs - p.releaseMs >= 650 || (p.apexConfirmed && nowMs - p.releaseMs >= 420);
  if (!done) return;

  let deltaMs;
  if (state.mode === "jump") {
    const lift = Math.max(p.hipLift, p.ankleLift);
    if (lift < 0.035) {
      // One-motion / low-hop or flat-footed: time against the wrist-rise peak instead of a jump apex.
      deltaMs = clamp(p.releaseMs - p.wristApexT, -60, 140);
      if (deltaMs < 0) deltaMs *= 0.5;
    } else {
      deltaMs = p.releaseMs - p.apexMs;
      // One-motion shooters release slightly before the peak of a modest hop — allow that as on time.
      if (deltaMs < 0) deltaMs = deltaMs * 0.55;
    }
  } else {
    deltaMs = p.releaseMs - p.apexMs;
    if (deltaMs < 0) deltaMs *= 0.6;
  }
  deltaMs = clamp(Math.round(deltaMs), -180, 220);

  const res = gradeShot({
    deltaMs,
    setElbow: p.setElbow,
    releaseExt: p.releaseExt,
    dipMinKnee: p.dipMinKnee,
    lift: state.mode === "jump" ? Math.max(p.hipLift, p.ankleLift) : Math.max(0, (162 - p.dipMinKnee) / 100),
    relH: p.relH,
    tuck: p.tuck,
    holdSec: Math.min(0.65, p.holdMs / 1000),
  });
  recordShotResult(res);
  state.pending = null;
  state.phase = "READY";
  state.cooldownUntil = nowMs + 700;
}

// ------------------------------------------------------------ Demo (side-profile shooter on the right, shooting left)
// Local units: hip at origin, y down, body height ~1.0. Shooter faces LEFT (toward hoop).
const DEMO_SCENARIOS = [
  { deltaMs: 4, setElbow: 91, releaseExt: 171, dipMinKnee: 136, lift: 0.07, relH: 0.34, tuck: 0.14, holdSec: 0.48 },
  { deltaMs: -11, setElbow: 88, releaseExt: 168, dipMinKnee: 140, lift: 0.06, relH: 0.31, tuck: 0.16, holdSec: 0.44 },
  { deltaMs: 2, setElbow: 90, releaseExt: 173, dipMinKnee: 137, lift: 0.08, relH: 0.36, tuck: 0.12, holdSec: 0.50 },
  { deltaMs: -56, setElbow: 78, releaseExt: 158, dipMinKnee: 154, lift: 0.05, relH: 0.12, tuck: 0.22, holdSec: 0.28 },
  { deltaMs: 64, setElbow: 96, releaseExt: 162, dipMinKnee: 144, lift: 0.02, relH: 0.05, tuck: 0.40, holdSec: 0.22 },
];

// Returns 33 landmarks in local units.
function buildDemoPoseLocal(t) {
  const jump = state.mode === "jump";
  let crouch = 0, hop = 0;
  if (t < 0.25) { crouch = Math.sin((t / 0.25) * Math.PI / 2); }
  else if (t < 0.48) { crouch = lerp(1, 0.35, (t - 0.25) / 0.23); }
  else if (t < 0.9) { const k = (t - 0.48) / 0.42; hop = Math.sin(k * Math.PI); crouch = 0; }
  const liftAmt = jump ? 0.075 : 0.02;
  const dy = crouch * 0.05 - hop * liftAmt;

  const hipY = dy;
  const shY = -0.30 + dy;
  const headY = -0.43 + dy;
  const kneeY = 0.25 + dy * 0.6 + crouch * 0.0;
  const ankY = 0.50 - hop * liftAmt * 0.9;
  const kneeX = 0.0 - crouch * 0.07; // knees travel forward (left) on the dip

  // Shooting arm (near side), facing left: set point in front of face, release up-forward.
  let el, wr;
  if (t < 0.25) {
    const k = t / 0.25;
    el = { x: lerp(0.02, -0.06, k), y: lerp(-0.16, -0.20, k) };
    wr = { x: lerp(-0.08, -0.13, k), y: lerp(-0.20, -0.28, k) };
  } else if (t < 0.50) {
    const k = (t - 0.25) / 0.25;
    el = { x: lerp(-0.06, -0.13, k), y: lerp(-0.20, -0.33, k) };
    wr = { x: lerp(-0.13, -0.14, k), y: lerp(-0.28, -0.47, k) };
  } else if (t < 0.72) {
    const k = (t - 0.50) / 0.22;
    el = { x: lerp(-0.13, -0.17, k), y: lerp(-0.33, -0.50, k) };
    wr = { x: lerp(-0.14, -0.27, k), y: lerp(-0.47, -0.66, k) };
  } else {
    // gooseneck follow-through: arm extended up-forward, wrist flicked down
    el = { x: -0.17, y: -0.50 };
    wr = { x: -0.28, y: -0.65 };
  }
  const guideEl = { x: -0.10, y: lerp(-0.20, -0.36, clamp(t * 1.6, 0, 1)) + dy };
  const guideWr = { x: -0.17, y: lerp(-0.24, -0.45, clamp(t * 1.6, 0, 1)) + dy };

  const P = (x, y) => ({ x, y, z: 0, visibility: 1 });
  const lms = Array.from({ length: 33 }, () => P(0, hipY));
  lms[0] = P(-0.02, headY);          // nose (facing left)
  lms[2] = P(-0.035, headY - 0.01); lms[5] = P(-0.035, headY - 0.01);
  lms[7] = P(0.035, headY); lms[8] = P(0.035, headY);
  lms[11] = P(0.012, shY); lms[12] = P(-0.012, shY);
  const isR = state.hand === "R";
  const sE = P(el.x, el.y + dy), sW = P(wr.x, wr.y + dy);
  const gE = P(guideEl.x + 0.03, guideEl.y), gW = P(guideWr.x + 0.03, guideWr.y);
  if (isR) { lms[14] = sE; lms[16] = sW; lms[13] = gE; lms[15] = gW; }
  else { lms[13] = sE; lms[15] = sW; lms[14] = gE; lms[16] = gW; }
  // fingertips slightly beyond the wrist along the forearm direction
  const fx = sW.x + (sW.x - sE.x) * 0.35, fy = sW.y + (sW.y - sE.y) * 0.35;
  lms[19] = P(fx, fy); lms[20] = P(fx, fy);
  lms[23] = P(0.012, hipY); lms[24] = P(-0.012, hipY);
  lms[25] = P(kneeX + 0.01, kneeY); lms[26] = P(kneeX - 0.01, kneeY);
  lms[27] = P(0.01, ankY); lms[28] = P(-0.01, ankY);
  lms[29] = P(0.03, ankY + 0.02); lms[30] = P(0.01, ankY + 0.02);
  lms[31] = P(-0.06, ankY + 0.025); lms[32] = P(-0.08, ankY + 0.025); // toes point left
  return lms;
}

let demoFit = null;
// Demo preview zooms out fully to 0.5x; zoom-in is capped at 2x visually so the shooter stays on stage.
function demoVisualScale() { return Math.min(state.digitalScale, 2); }

function demoBounds() {
  if (!demoFit) return null;
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  for (let i = 0; i <= 40; i++) {
    for (const p of buildDemoPoseLocal(i / 40)) {
      minX = Math.min(minX, p.x); maxX = Math.max(maxX, p.x);
      minY = Math.min(minY, p.y); maxY = Math.max(maxY, p.y);
    }
  }
  minY -= 0.07;
  return { top: demoFit.oy + minY * demoFit.scale, bottom: demoFit.oy + maxY * demoFit.scale, left: demoFit.ox + minX * demoFit.scale, right: demoFit.ox + maxX * demoFit.scale };
}
function computeDemoFit() {
  const safe = safeStage();
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  for (let i = 0; i <= 40; i++) {
    const lms = buildDemoPoseLocal(i / 40);
    for (const idx of [0, 7, 8, 11, 12, 13, 14, 15, 16, 19, 20, 23, 24, 25, 26, 27, 28, 29, 30, 31, 32]) {
      const p = lms[idx];
      minX = Math.min(minX, p.x); maxX = Math.max(maxX, p.x);
      minY = Math.min(minY, p.y); maxY = Math.max(maxY, p.y);
    }
  }
  minY -= 0.07; // head circle above nose
  const lw = maxX - minX, lh = maxY - minY;
  const availH = safe.bottom - safe.top;
  const availW = safe.right - safe.left;
  // Keep room beside the figure for the 2K meter.
  const meterRoom = clamp(availH * 0.42, 70, 150);
  const scale = Math.min((availH * 0.94) / lh, (availW - meterRoom) / lw, availH * 0.92);
  const figH = lh * scale;
  const topY = safe.top + (availH - figH) / 2;
  // Place figure slightly right of center (backyard view: shooter right, hoop left), leaving meter room to its right.
  const cxAvail = (safe.left + safe.right) / 2 + Math.min(availW * 0.06, 40);
  const ox = cxAvail - ((minX + maxX) / 2) * scale;
  const oy = topY - minY * scale;
  demoFit = { scale, ox, oy, safe };
  return demoFit;
}

function demoToScreen(lms) {
  const fit = demoFit || computeDemoFit();
  return lms.map((p) => ({ x: (fit.ox + p.x * fit.scale) / canvasW, y: (fit.oy + p.y * fit.scale) / canvasH, visibility: 1, z: 0 }));
}

function startDemoShot() {
  Sound.init();
  $("startOverlay")?.classList.add("hidden");
  state.demoScenario = DEMO_SCENARIOS[state.demoIndex % DEMO_SCENARIOS.length];
  state.demoIndex++;
  state.demoActive = true;
  state.demoStartMs = performance.now();
  state.demoReleased = false;
  state.meterLocked = false;
  state.meterProgress = 0;
  state.meterGrade = null;
  state.phase = "DIP";
  computeDemoFit();
  $("statusPill").textContent = "DEMO SHOT";
}

function stepDemo(nowMs) {
  const dur = 1500;
  const t = clamp((nowMs - state.demoStartMs) / dur, 0, 1);
  const sc = state.demoScenario;
  const targetReleaseT = clamp(0.70 + sc.deltaMs / 500, 0.56, 0.84);
  if (!state.demoReleased) {
    if (t < 0.25) { state.phase = "DIP"; state.meterProgress = (t / 0.25) * 0.24; }
    else if (t < 0.50) { state.phase = "SET"; state.meterProgress = 0.24 + ((t - 0.25) / 0.25) * 0.30; }
    else {
      state.phase = "RISE";
      const riseFrac = (t - 0.50) / Math.max(0.1, targetReleaseT - 0.50);
      const targetMeter = clamp(0.82 + (sc.deltaMs / 160) * 0.30, 0.35, 1.05);
      state.meterProgress = lerp(0.54, targetMeter, clamp(riseFrac, 0, 1));
    }
    if (t >= targetReleaseT) {
      state.demoReleased = true;
      state.phase = "FOLLOW";
      recordShotResult(gradeShot(sc));
    }
  }
  if (t >= 1) {
    state.demoActive = false;
    state.phase = "READY";
    $("statusPill").textContent = state.camActive ? "TRACKING" : "READY";
  }
  return demoToScreen(buildDemoPoseLocal(t));
}

// ------------------------------------------------------------ Canvas
const canvas = $("hudCanvas");
const ctx = canvas.getContext("2d");
let canvasW = 390;
let canvasH = 844;
let lastMeterCenter = null;

function resizeCanvas() {
  const rect = canvas.getBoundingClientRect();
  canvasW = Math.max(240, Math.round(rect.width));
  canvasH = Math.max(240, Math.round(rect.height));
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.round(canvasW * dpr);
  canvas.height = Math.round(canvasH * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  demoFit = null;
}

// Pure mapping: normalized landmark -> canvas px, matching the rendered <video> content rect
// for object-fit contain (letterbox/pillarbox) or cover (crop), front mirror, and CSS digital scale.
function mapVideoPoint(nx, ny, o) {
  const s = (o.fit === "fill" ? Math.max(o.cw / o.vw, o.ch / o.vh) : Math.min(o.cw / o.vw, o.ch / o.vh));
  const dw = o.vw * s, dh = o.vh * s;
  const ox = (o.cw - dw) / 2, oy = (o.ch - dh) / 2;
  let px = ox + (o.mirrored ? 1 - nx : nx) * dw;
  let py = oy + ny * dh;
  const k = o.cssScale || 1;
  px = o.cw / 2 + (px - o.cw / 2) * k;
  py = o.ch / 2 + (py - o.ch / 2) * k;
  return { x: px, y: py };
}

// Map normalized landmark coords to canvas pixels, matching object-fit (contain/cover) + digital zoom + mirror.
function videoMapper(mirrored) {
  const v = $("video");
  const vw = v.videoWidth || 1280, vh = v.videoHeight || 720;
  const o = { vw, vh, cw: canvasW, ch: canvasH, fit: state.view === "wide" ? "fit" : state.fit, mirrored, cssScale: state.digitalScale };
  return (p) => { const m = mapVideoPoint(p.x, p.y, o); return { x: m.x, y: m.y, v: p.visibility ?? 1 }; };
}
const normMapper = (p) => ({ x: p.x * canvasW, y: p.y * canvasH, v: p.visibility ?? 1 });

function drawCourtBackdrop() {
  if (state.camActive) return;
  const safe = safeStage();
  ctx.save();
  ctx.strokeStyle = "rgba(56, 189, 248, 0.10)";
  ctx.lineWidth = 1.5;
  const cx = canvasW * 0.5, cy = (safe.top + safe.bottom) / 2;
  ctx.beginPath();
  ctx.arc(cx, cy, Math.min(canvasW, safe.bottom - safe.top) * 0.42, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
}

const BODY_EDGES = [[11, 12], [11, 23], [12, 24], [23, 24], [23, 25], [25, 27], [24, 26], [26, 28]];

function skeletonBox(lms, map) {
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  for (const idx of [0, 11, 12, 13, 14, 15, 16, 23, 24, 25, 26, 27, 28, 31, 32]) {
    const p = map(lms[idx]);
    if (p.v < 0.3) continue;
    minX = Math.min(minX, p.x); maxX = Math.max(maxX, p.x);
    minY = Math.min(minY, p.y); maxY = Math.max(maxY, p.y);
  }
  if (!isFinite(minY)) return null;
  return { minX, maxX, minY, maxY, h: Math.max(20, maxY - minY), cx: (minX + maxX) / 2, cy: (minY + maxY) / 2 };
}

function drawSkeleton(lms, map) {
  if (!lms || lms.length < 29) return null;
  const box = skeletonBox(lms, map);
  if (!box) return null;
  // Auto-scale stroke/joints by detected body height: small 15–30% shooters stay crisp.
  const k = clamp(box.h / 300, 0.62, 1.25);
  const toPt = (i) => map(lms[i]);

  ctx.save();
  ctx.lineCap = "round"; ctx.lineJoin = "round";

  if (state.streak >= 3) {
    const r = clamp(box.h * 0.55, 50, 140);
    const grad = ctx.createRadialGradient(box.cx, box.cy, 8, box.cx, box.cy, r);
    grad.addColorStop(0, "rgba(255, 107, 0, 0.28)");
    grad.addColorStop(0.6, "rgba(0, 255, 135, 0.10)");
    grad.addColorStop(1, "rgba(255, 107, 0, 0)");
    ctx.fillStyle = grad;
    ctx.beginPath(); ctx.arc(box.cx, box.cy, r, 0, Math.PI * 2); ctx.fill();
  }

  ctx.strokeStyle = "rgba(56, 189, 248, 0.9)";
  ctx.lineWidth = 3.5 * k;
  ctx.shadowColor = "rgba(56, 189, 248, 0.6)"; ctx.shadowBlur = 10;
  for (const [a, b] of BODY_EDGES) {
    const pa = toPt(a), pb = toPt(b);
    if (pa.v < 0.35 || pb.v < 0.35) continue;
    ctx.beginPath(); ctx.moveTo(pa.x, pa.y); ctx.lineTo(pb.x, pb.y); ctx.stroke();
  }

  const isR = state.hand === "R";
  ctx.strokeStyle = "rgba(148, 163, 184, 0.85)"; ctx.lineWidth = 3 * k; ctx.shadowBlur = 4;
  for (const [a, b] of isR ? [[11, 13], [13, 15]] : [[12, 14], [14, 16]]) {
    const pa = toPt(a), pb = toPt(b);
    ctx.beginPath(); ctx.moveTo(pa.x, pa.y); ctx.lineTo(pb.x, pb.y); ctx.stroke();
  }

  const sIdx = isR ? [12, 14, 16] : [11, 13, 15];
  const sSh = toPt(sIdx[0]), sEl = toPt(sIdx[1]), sWr = toPt(sIdx[2]);
  ctx.strokeStyle = state.meterGrade?.code === "GR" && performance.now() < state.meterFlashUntil ? "#00ff87" : "#ffd166";
  ctx.lineWidth = 5 * k;
  ctx.shadowColor = "rgba(0, 255, 135, 0.75)"; ctx.shadowBlur = 14;
  ctx.beginPath(); ctx.moveTo(sSh.x, sSh.y); ctx.lineTo(sEl.x, sEl.y); ctx.lineTo(sWr.x, sWr.y); ctx.stroke();

  const nose = toPt(0);
  ctx.strokeStyle = "rgba(56, 189, 248, 0.9)"; ctx.lineWidth = 2.5 * k;
  ctx.beginPath(); ctx.arc(nose.x, nose.y, 13 * k, 0, Math.PI * 2); ctx.stroke();

  ctx.shadowBlur = 8;
  for (const idx of [11, 12, 13, 14, 15, 16, 23, 24, 25, 26, 27, 28]) {
    const p = toPt(idx);
    if (p.v < 0.35) continue;
    const shoot = sIdx.includes(idx);
    ctx.fillStyle = shoot ? "#00ff87" : "#e0f2fe";
    ctx.beginPath(); ctx.arc(p.x, p.y, (shoot ? 5.5 : 4) * k, 0, Math.PI * 2); ctx.fill();
  }

  // Elbow badge (aspect-corrected angle)
  const g = geo(lms);
  const liveElbow = Math.round(angleDeg(g[sIdx[0]], g[sIdx[1]], g[sIdx[2]]));
  ctx.shadowBlur = 0;
  const bw = 40, bh = 20;
  let bx = sEl.x + (sEl.x < box.cx ? -bw - 10 : 10);
  let by = sEl.y - 10;
  bx = clamp(bx, 4, canvasW - bw - 4);
  ctx.fillStyle = "rgba(7, 11, 18, 0.82)"; ctx.strokeStyle = "rgba(0, 255, 135, 0.65)"; ctx.lineWidth = 1.2;
  ctx.beginPath(); ctx.roundRect(bx, by, bw, bh, 6); ctx.fill(); ctx.stroke();
  ctx.fillStyle = "#00ff87";
  ctx.font = "800 11px -apple-system, BlinkMacSystemFont, sans-serif";
  ctx.textAlign = "center"; ctx.textBaseline = "middle";
  ctx.fillText(liveElbow + "°", bx + bw / 2, by + bh / 2 + 0.5);
  ctx.restore();
  return box;
}

function draw2KShotMeter(nowMs, box, facingDir) {
  const safe = safeStage();
  const safeH = safe.bottom - safe.top;
  let radius, cx, cy;
  if (box) {
    radius = clamp(box.h * 0.42, 46, Math.min(118, safeH * 0.40));
    // Place meter on the side opposite the hoop direction (behind the shooter), else on shooting-hand side.
    let side;
    if (facingDir === -1) side = 1;       // shooting left -> meter to the right
    else if (facingDir === 1) side = -1;  // shooting right -> meter to the left
    else side = state.hand === "R" ? 1 : -1;
    const gap = clamp(box.h * 0.12, 10, 40);
    cx = side > 0 ? box.maxX + gap + radius * 0.55 : box.minX - gap - radius * 0.55;
    // If no room on that side, flip.
    if (cx + radius * 0.75 > safe.right || cx - radius * 0.75 < safe.left) {
      cx = side > 0 ? box.minX - gap - radius * 0.55 : box.maxX + gap + radius * 0.55;
    }
    cy = box.minY + box.h * 0.36;
  } else {
    radius = clamp(safeH * 0.26, 46, 118);
    cx = state.hand === "R" ? canvasW * 0.64 : canvasW * 0.36;
    cy = (safe.top + safe.bottom) / 2;
  }
  const halfW = radius + 14;
  cx = clamp(cx, safe.left + halfW, safe.right - halfW);
  cy = clamp(cy, safe.top + radius + 12, safe.bottom - radius - 12);
  lastMeterCenter = { x: cx, y: cy };

  const isRightSide = cx >= (box ? box.cx : canvasW / 2);
  const startAngle = isRightSide ? 0.42 * Math.PI : 0.58 * Math.PI;
  const endAngle = isRightSide ? -0.44 * Math.PI : 1.44 * Math.PI;
  const ccw = isRightSide;
  const angleAt = (frac) => startAngle + (endAngle - startAngle) * (clamp(frac, 0, 1.08) / 1.08);

  const bonusFrac = (state.meterBonusMs / 14) * 0.04;
  const greenLo = 0.82 - (0.075 + bonusFrac), greenHi = 0.82 + (0.075 + bonusFrac);

  ctx.save();
  ctx.lineCap = "round";
  ctx.strokeStyle = "rgba(10, 16, 28, 0.86)"; ctx.lineWidth = 20;
  ctx.beginPath(); ctx.arc(cx, cy, radius, startAngle, endAngle, ccw); ctx.stroke();
  ctx.strokeStyle = "rgba(148, 163, 184, 0.32)"; ctx.lineWidth = 14;
  ctx.beginPath(); ctx.arc(cx, cy, radius, startAngle, endAngle, ccw); ctx.stroke();
  ctx.strokeStyle = "rgba(0, 255, 135, 0.45)"; ctx.lineWidth = 14;
  ctx.shadowColor = "rgba(0, 255, 135, 0.65)"; ctx.shadowBlur = 12;
  ctx.beginPath(); ctx.arc(cx, cy, radius, angleAt(greenLo), angleAt(greenHi), ccw); ctx.stroke();

  const fillVal = clamp(state.meterProgress, 0, 1.08);
  if (fillVal > 0.02) {
    let c = "#38bdf8";
    if (state.meterLocked && state.meterGrade) c = state.meterGrade.tier === "green" ? "#00ff87" : state.meterGrade.tier === "amber" ? "#ffb800" : "#ff3b5c";
    else if (fillVal >= greenLo && fillVal <= greenHi) c = "#00ff87";
    else if (fillVal > greenHi) c = "#ff3b5c";
    else if (fillVal > 0.55) c = "#ffb800";
    ctx.strokeStyle = c; ctx.lineWidth = 11; ctx.shadowColor = c;
    ctx.shadowBlur = state.meterGrade?.code === "GR" && nowMs < state.meterFlashUntil ? 24 : 12;
    ctx.beginPath(); ctx.arc(cx, cy, radius, startAngle, angleAt(fillVal), ccw); ctx.stroke();
    const a = angleAt(fillVal);
    ctx.fillStyle = "#ffffff"; ctx.shadowBlur = 10;
    ctx.beginPath(); ctx.arc(cx + Math.cos(a) * radius, cy + Math.sin(a) * radius, 6, 0, Math.PI * 2); ctx.fill();
  }

  const aMid = angleAt(0.82);
  ctx.strokeStyle = "#ffffff"; ctx.lineWidth = 2.5; ctx.shadowBlur = 0;
  ctx.beginPath();
  ctx.moveTo(cx + Math.cos(aMid) * (radius - 11), cy + Math.sin(aMid) * (radius - 11));
  ctx.lineTo(cx + Math.cos(aMid) * (radius + 11), cy + Math.sin(aMid) * (radius + 11));
  ctx.stroke();

  const lx = cx + (isRightSide ? radius - 22 : -radius + 22);
  const ly = cy + radius * 0.56;
  ctx.fillStyle = "rgba(15, 23, 42, 0.85)"; ctx.strokeStyle = "rgba(0, 255, 135, 0.4)"; ctx.lineWidth = 1;
  ctx.beginPath(); ctx.roundRect(lx - 32, ly - 11, 64, 22, 6); ctx.fill(); ctx.stroke();
  ctx.fillStyle = state.meterLocked && state.meterGrade?.code === "GR" ? "#00ff87" : "#e2e8f0";
  ctx.font = "900 10px -apple-system, BlinkMacSystemFont, sans-serif";
  ctx.textAlign = "center"; ctx.textBaseline = "middle";
  const lbl = state.meterLocked && state.meterGrade ? (state.meterGrade.code === "GR" ? "GREEN!" : state.meterGrade.code) : state.phase;
  ctx.fillText(lbl, lx, ly + 0.5);
  ctx.restore();
}

function drawSplashEffects() {
  ctx.save();
  for (let i = state.splashRings.length - 1; i >= 0; i--) {
    const r = state.splashRings[i];
    r.r += 4.5; r.alpha -= 0.032;
    if (r.alpha <= 0 || r.r >= r.maxR) { state.splashRings.splice(i, 1); continue; }
    ctx.strokeStyle = "rgba(0, 255, 135, " + r.alpha.toFixed(3) + ")";
    ctx.lineWidth = 4; ctx.shadowColor = "#00ff87"; ctx.shadowBlur = 16;
    ctx.beginPath(); ctx.arc(r.x, r.y, r.r, 0, Math.PI * 2); ctx.stroke();
  }
  for (let i = state.particles.length - 1; i >= 0; i--) {
    const p = state.particles[i];
    p.x += p.vx; p.y += p.vy; p.vx *= 0.96; p.vy *= 0.96; p.alpha -= 0.025;
    if (p.alpha <= 0) { state.particles.splice(i, 1); continue; }
    ctx.globalAlpha = p.alpha; ctx.fillStyle = p.color;
    ctx.beginPath(); ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
}

// ------------------------------------------------------------ Camera
const videoEl = $("video");

function showToast(msg) {
  const el = $("poseToast");
  if (!el) return;
  if (!msg) { el.classList.add("hidden"); return; }
  el.textContent = msg;
  el.classList.remove("hidden");
}

async function startCamera(opts) {
  opts = opts || {};
  Sound.init();
  $("startOverlay")?.classList.add("hidden");
  stopCamera();
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
    showToast("Camera unavailable in this browser — use ▶ Demo Shot to test the 2K HUD.");
    return;
  }
  try {
    await refreshLenses();
    // Rear start: auto-prefer the Ultra-Wide lens (Max Wide) when exposed.
    if (!opts.keepZoom && !isFrontLens()) {
      const uw = findLensIdx(lensIsUltra);
      if (uw >= 0) state.lensIdx = uw;
    }
    applyLens();
    const lens = currentLens();
    showToast("Starting live camera (on-device only)...");
    let stream = await navigator.mediaDevices.getUserMedia({
      audio: false,
      video: Object.assign(
        lens.deviceId ? { deviceId: { exact: lens.deviceId } } : { facingMode: { ideal: lens.facing } },
        { width: { ideal: 1920 }, height: { ideal: 1080 } }
      ),
    });
    state.stream = stream;
    videoEl.srcObject = stream;
    videoEl.classList.add("active");
    // Labels become available only after permission — refresh and sync the active lens.
    await refreshLenses();
    try {
      const track = stream.getVideoTracks()[0];
      const st = track && track.getSettings ? track.getSettings() : {};
      if (st.deviceId) {
        const i = state.lenses.findIndex((l) => l.deviceId === st.deviceId);
        if (i >= 0) state.lensIdx = i;
      } else if (st.facingMode) {
        const i = state.lenses.findIndex((l) => l.facing === st.facingMode);
        if (i >= 0) state.lensIdx = i;
      }
    } catch {}
    applyLens();
    // Labels may only appear after permission: if a rear main lens opened and an Ultra-Wide exists, switch to it (Max Wide).
    if (!opts.keepZoom && !isFrontLens() && !lensIsUltra(currentLens())) {
      const uw = findLensIdx(lensIsUltra);
      if (uw >= 0) {
        state.lensIdx = uw;
        applyLens();
        stream.getTracks().forEach((t) => t.stop());
        const ul = currentLens();
        stream = await navigator.mediaDevices.getUserMedia({
          audio: false,
          video: { deviceId: { exact: ul.deviceId }, width: { ideal: 1920 }, height: { ideal: 1080 } },
        });
        state.stream = stream;
        videoEl.srcObject = stream;
      }
    }
    state.track = stream.getVideoTracks()[0] || null;
    state.hwZoom = readHwZoomCaps(state.track);
    state.hwApplied = 1;
    state.camActive = true;
    // Rear start: open at Max Wide.
    if (!opts.keepZoom && !isFrontLens()) {
      if (lensIsUltra(currentLens()) || (state.hwZoom && state.hwZoom.min < 1) || !currentLens().deviceId) state.zoom = 0.5;
      else state.zoom = 1;
    }
    if (!isFrontLens() && state.hwZoom && !opts.keepZoom && state.zoom <= 0.5) {
      await applyHwZoom(state.hwZoom.min);
    }
    await applyZoomEngine();
    syncControlLabels();
    await videoEl.play();
    state.lastVideoTime = -1;
    state.base = null;
    resetShotTracking();
    syncControlLabels();
    if (!state.landmarker && !state.loadingModel) {
      state.loadingModel = true;
      let steps = 0;
      showToast("Loading on-device pose tracker (0/9)...");
      try {
        const res = await createPoseLandmarker(() => { steps++; showToast("Loading on-device pose tracker (" + Math.min(steps, 9) + "/9)..."); });
        state.landmarker = res.landmarker;
        $("statusPill").textContent = "LIVE";
        showToast("");
      } catch (err) {
        showToast("Pose tracker load failed: " + (err?.message || "check connection"));
      } finally { state.loadingModel = false; }
    } else {
      showToast("");
      $("statusPill").textContent = "TRACKING";
    }
  } catch {
    showToast("Camera permission denied or unavailable. Tap ▶ Demo to test 2K Shot Meter.");
    state.camActive = false;
    syncControlLabels();
  }
}

function stopCamera() {
  if (state.stream) { state.stream.getTracks().forEach((t) => t.stop()); state.stream = null; }
  videoEl.srcObject = null;
  videoEl.classList.remove("active");
  state.camActive = false;
  state.track = null;
  state.hwZoom = null;
  state.digitalScale = state.zoom;
  state.smoothLms = null;
  syncControlLabels();
  showToast("");
  $("statusPill").textContent = "READY";
}

// ------------------------------------------------------------ Loop
let lastFacingDir = -1;
function frameLoop(nowMs) {
  ctx.clearRect(0, 0, canvasW, canvasH);
  drawCourtBackdrop();

  let lms = null, map = normMapper, facingDir = -1;
  if (state.demoActive) {
    lms = stepDemo(nowMs);
    state.demoLms = lms;
    facingDir = -1;
  } else if (!state.camActive && state.demoLms) {
    // keep the last demo pose on stage so zoom controls visibly scale the demo figure
    lms = demoToScreen(buildDemoPoseLocal(1));
  }

  if (!state.demoActive && state.camActive && state.landmarker && videoEl.readyState >= 2) {
    const vt = videoEl.currentTime;
    if (vt !== state.lastVideoTime) {
      state.lastVideoTime = vt;
      try {
        const res = state.landmarker.detectForVideo(videoEl, nowMs);
        if (res && res.landmarks && res.landmarks.length > 0) {
          state.lastPoseAt = nowMs;
          processLivePose(smoothLandmarks(res.landmarks[0]), nowMs);
        }
      } catch {}
    }
    if (state.smoothLms && nowMs - state.lastPoseAt < 600) {
      lms = state.smoothLms;
      map = videoMapper(isFrontLens());
      const fd = detectFacingDir(lms);
      lastFacingDir = isFrontLens() ? -fd : fd;
      facingDir = lastFacingDir;
    }
  }

  let box = null;
  const demoZoom = !state.camActive && state.digitalScale !== 1;
  if (demoZoom) {
    const safe = safeStage();
    let cx = canvasW / 2, cy = (safe.top + safe.bottom) / 2;
    if (demoFit) {
      // Anchor demo zoom on the shooter so close-ups stay on the figure.
      const b = demoBounds();
      if (b) { cx = (b.left + b.right) / 2; cy = (b.top + b.bottom) / 2; }
    }
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, safe.top - 6, canvasW, safe.bottom - safe.top + 12);
    ctx.clip();
    ctx.translate(cx, cy);
    ctx.scale(demoVisualScale(), demoVisualScale());
    ctx.translate(-cx, -cy);
    drawCourtBackdrop();
  }
  if (lms) box = drawSkeleton(lms, map);
  if (demoZoom) ctx.restore();
  draw2KShotMeter(nowMs, box, facingDir);
  drawSplashEffects();
  requestAnimationFrame(frameLoop);
}

// ------------------------------------------------------------ Events
function toggleFit() {
  if (state.view === "wide") { state.view = "fit"; state.fit = "fill"; savePrefs(); syncControlLabels(); return; }
  state.fit = state.fit === "fill" ? "fit" : "fill";
  savePrefs();
  syncControlLabels();
}

function wireEvents() {
  $("startCamBtn")?.addEventListener("click", () => startCamera());
  $("startDemoBtn")?.addEventListener("click", () => startDemoShot());
  $("demoBtn")?.addEventListener("click", () => startDemoShot());
  $("camBtn")?.addEventListener("click", () => { if (state.camActive) stopCamera(); else startCamera(); });
  $("flipBtn")?.addEventListener("click", async () => {
    await refreshLenses();
    state.lensIdx = (state.lensIdx + 1) % Math.max(1, state.lenses.length);
    applyLens();
    syncControlLabels();
    if (state.camActive) startCamera();
    else showToast("Lens: " + state.lensLabel + (state.lenses.length > 2 ? " (" + (state.lensIdx + 1) + "/" + state.lenses.length + ")" : ""));
    setTimeout(() => { if (!state.loadingModel && $("poseToast")?.textContent?.startsWith("Lens:")) showToast(""); }, 1800);
  });
  $("modeBtn")?.addEventListener("click", () => { state.mode = state.mode === "jump" ? "set" : "jump"; demoFit = null; savePrefs(); syncControlLabels(); });
  $("handBtn")?.addEventListener("click", () => { state.hand = state.hand === "R" ? "L" : "R"; savePrefs(); syncControlLabels(); });
  $("soundBtn")?.addEventListener("click", () => { Sound.enabled = !Sound.enabled; if (Sound.enabled) Sound.init(); savePrefs(); syncControlLabels(); });
  $("zoomOutBtn")?.addEventListener("click", () => stepZoom(-1));
  $("zoomInBtn")?.addEventListener("click", () => stepZoom(1));
  $("zoomPill")?.addEventListener("click", () => setZoom(1));
  $("fitBtn")?.addEventListener("click", toggleFit);
  $("fitCtrlBtn")?.addEventListener("click", toggleFit);
  document.querySelectorAll(".zoom-preset").forEach((b) => b.addEventListener("click", () => setZoom(normZoom(Number(b.dataset.zoom)))));
  $("zoomSlider")?.addEventListener("input", (e) => { const z = normZoom(Number(e.target.value)); if (Number.isFinite(z)) setZoom(z); });
  $("viewFitBtn")?.addEventListener("click", () => setView("fit"));
  $("viewWideBtn")?.addEventListener("click", () => setView("wide"));
  $("hoopGuideBtn")?.addEventListener("click", toggleHoopGuide);
  $("madeBtn")?.addEventListener("click", () => markResult("made"));
  $("missBtn")?.addEventListener("click", () => markResult("miss"));
  $("logBtn")?.addEventListener("click", () => { renderLogDrawer(); $("logDrawer")?.classList.toggle("hidden"); });
  $("closeLogBtn")?.addEventListener("click", () => $("logDrawer")?.classList.add("hidden"));
  $("resetBtn")?.addEventListener("click", () => {
    state.shots = []; state.streak = 0; state.bestStreak = 0;
    state.meterBonusMs = 0; state.meterLocked = false; state.meterProgress = 0; state.meterGrade = null;
    state.demoIndex = 0;
    saveSession(); updateHudNumbers(null); renderLogDrawer();
  });
  const onResize = () => { applyLayout(); positionHoopGuide(); };
  window.addEventListener("resize", onResize);
  window.addEventListener("orientationchange", () => setTimeout(onResize, 120));
}

function boot() {
  loadSession();
  applyLayout();
  resizeCanvas();
  syncControlLabels();
  updateHudNumbers(null);
  renderLogDrawer();
  wireEvents();
  initUpdateWatcher();
  requestAnimationFrame(frameLoop);
  refreshLenses().then(() => { applyLens(); syncControlLabels(); });
  window.__shotCoachDebug = {
    safe: () => safeStage(),
    demoFit: () => demoFit,
    demoBounds: () => {
      if (!demoFit) return null;
      let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
      for (let i = 0; i <= 40; i++) {
        for (const p of buildDemoPoseLocal(i / 40)) {
          minX = Math.min(minX, p.x); maxX = Math.max(maxX, p.x);
          minY = Math.min(minY, p.y); maxY = Math.max(maxY, p.y);
        }
      }
      minY -= 0.07;
      return { top: demoFit.oy + minY * demoFit.scale, bottom: demoFit.oy + maxY * demoFit.scale, left: demoFit.ox + minX * demoFit.scale, right: demoFit.ox + maxX * demoFit.scale };
    },
    lenses: () => ({ list: state.lenses.map((l) => l.name + (l.front ? " [front]" : " [rear]")), idx: state.lensIdx, label: state.lensLabel, front: state.lensFront, transform: $("video").style.transform }),
    layout: () => state.layout,
    results: () => resultCounts(),
    duo: () => ({ view: state.view, hoopGuide: state.hoopGuide, effectiveFit: effectiveFit(), slider: $("zoomSlider")?.value }),
    shotsRaw: () => state.shots.map((s) => ({ ...s })),
    state: () => ({ shots: state.shots.length, streak: state.streak, zoom: state.zoom, mode: state.mode, hand: state.hand, fit: state.fit, hwZoom: state.hwZoom, hwApplied: state.hwApplied, digitalScale: state.digitalScale, camActive: state.camActive }),
    mapVideoPoint,
    videoInfo: () => { const v = $("video"); return { vw: v.videoWidth, vh: v.videoHeight, objectFit: getComputedStyle(v).objectFit, transform: v.style.transform }; },
    startWithStream: null,
  };
}

boot();
