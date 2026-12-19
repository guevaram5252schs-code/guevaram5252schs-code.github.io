/* Shot Coach · 2K Basketball Trainer
   Privacy: 100% on-device live camera + pose tracking only.
   Zero video/photo recording, zero canvas export, zero uploads, zero ads, zero TTS.
   Saved data is numbers-only in localStorage (shotCoach.session.v1). */

const APP_VERSION = "2026-12-19-shot-coach-1";
const STORAGE_KEY = "shotCoach.session.v1";
const PREFS_KEY = "shotCoach.prefs.v1";
const RELOAD_GUARD_KEY = "shotCoach.reloadedTo";
const VENDOR_BASE = new URL("../vendor/mediapipe-1.2.3/", location.href).href;

const $ = (id) => document.getElementById(id);
const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
const lerp = (a, b, t) => a + (b - a) * t;

function angleDeg(a, b, c) {
  const v1x = a.x - b.x;
  const v1y = a.y - b.y;
  const v2x = c.x - b.x;
  const v2y = c.y - b.y;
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
  try {
    sessionStorage.setItem(RELOAD_GUARD_KEY, String(targetVersion || "manual"));
  } catch { /* ignore */ }
  try {
    if ("serviceWorker" in navigator) {
      const regs = await navigator.serviceWorker.getRegistrations();
      await Promise.all(regs.map((r) => r.unregister().catch(() => {})));
    }
  } catch { /* ignore */ }
  try {
    if ("caches" in window) {
      const keys = await caches.keys();
      await Promise.all(keys.map((k) => caches.delete(k).catch(() => {})));
    }
  } catch { /* ignore */ }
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
    const alreadyReloadedTo = (() => {
      try { return sessionStorage.getItem(RELOAD_GUARD_KEY); } catch { return null; }
    })();
    if (autoReload && alreadyReloadedTo !== liveVer) {
      await clearCachesAndReload(liveVer);
      return;
    }
    $("updateBtn")?.classList.remove("hidden");
  } catch {
    // Offline or transient network error — graceful fallback, never loop
  }
}

function initUpdateWatcher() {
  checkBuildVersion(true);

  window.addEventListener("pageshow", () => {
    checkBuildVersion(true);
  });

  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") {
      checkBuildVersion(true);
    }
  });

  window.addEventListener("focus", () => {
    checkBuildVersion(true);
  });

  setInterval(() => {
    if (document.visibilityState === "visible") {
      checkBuildVersion(false);
    }
  }, 30 * 1000);

  $("updateBtn")?.addEventListener("click", () => {
    clearCachesAndReload(pendingUpdateVersion || Date.now());
  });
}

// ------------------------------------------------------------ Web Audio Engine (Zero TTS)
const Sound = {
  ac: null,
  master: null,
  enabled: true,
  init() {
    if (this.ac) {
      if (this.ac.state === "suspended") this.ac.resume().catch(() => {});
      return;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    try {
      this.ac = new AC();
      this.master = this.ac.createGain();
      this.master.gain.value = 0.45;
      this.master.connect(this.ac.destination);
      if (this.ac.state === "suspended") this.ac.resume().catch(() => {});
    } catch {
      this.ac = null;
    }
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
    osc.connect(g);
    g.connect(this.master);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  },
  swish(startOffset) {
    if (!this.enabled || !this.ac || !this.master) return;
    const len = Math.floor(this.ac.sampleRate * 0.22);
    const buf = this.ac.createBuffer(1, len, this.ac.sampleRate);
    const ch = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      const env = Math.sin((i / len) * Math.PI);
      ch[i] = (Math.random() * 2 - 1) * env * 0.35;
    }
    const src = this.ac.createBufferSource();
    src.buffer = buf;
    const filter = this.ac.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.setValueAtTime(2400, this.ac.currentTime + startOffset);
    filter.Q.value = 1.6;
    const g = this.ac.createGain();
    g.gain.value = 0.28;
    src.connect(filter);
    filter.connect(g);
    g.connect(this.master);
    src.start(this.ac.currentTime + startOffset);
  },
  playGreen() {
    this.init();
    this.tone(1318.5, 0.0, 0.34, "triangle", 0.32); // E6
    this.tone(1975.5, 0.03, 0.42, "sine", 0.26);    // B6
    this.tone(2637.0, 0.06, 0.48, "sine", 0.20);    // E7
    this.swish(0.05);
  },
  playSlightly() {
    this.init();
    this.tone(420, 0.0, 0.09, "triangle", 0.22, 290);
  },
  playVery() {
    this.init();
    this.tone(160, 0.0, 0.16, "sine", 0.28, 78);
  },
  playTakeover() {
    this.init();
    const notes = [523.25, 659.25, 783.99, 1046.5, 1318.5];
    notes.forEach((f, idx) => {
      this.tone(f, 0.12 + idx * 0.055, 0.32, "triangle", 0.18);
    });
  }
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
  const total = chunks.reduce((sum, c) => sum + c.length, 0);
  let bytes = new Uint8Array(total);
  let offset = 0;
  for (const c of chunks) {
    bytes.set(c, offset);
    offset += c.length;
  }
  if (spec.gzip) {
    bytes = new Uint8Array(
      await new Response(
        new Blob([bytes]).stream().pipeThrough(new DecompressionStream("gzip"))
      ).arrayBuffer()
    );
  }
  const digest = [...new Uint8Array(await crypto.subtle.digest("SHA-256", bytes))]
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
  if (digest !== spec.sha256 || bytes.length !== spec.size) {
    throw new Error("Pose model integrity check failed — reload page");
  }
  return bytes;
}

function loadPoseAssets(onStep) {
  if (!cachedAssetsPromise) {
    cachedAssetsPromise = (async () => {
      const manifestRes = await fetch(VENDOR_BASE + "manifest.json");
      if (!manifestRes.ok) throw new Error("Pose manifest unavailable");
      const manifest = await manifestRes.json();
      const [wasmBytes, modelBytes] = await Promise.all([
        fetchParts(manifest.wasm, onStep),
        fetchParts(manifest.model, onStep),
      ]);
      return {
        wasmUrl: URL.createObjectURL(new Blob([wasmBytes], { type: "application/wasm" })),
        modelBytes,
      };
    })().catch((err) => {
      cachedAssetsPromise = null;
      throw err;
    });
  }
  return cachedAssetsPromise;
}

async function createPoseLandmarker(onStep) {
  const { wasmUrl, modelBytes } = await loadPoseAssets(onStep);
  const { PoseLandmarker } = await import(VENDOR_BASE + "vision_bundle.mjs");
  const fileset = {
    wasmLoaderPath: VENDOR_BASE + "vision_wasm_internal.js",
    wasmBinaryPath: wasmUrl,
  };
  let lastErr = null;
  for (const delegate of ["GPU", "CPU"]) {
    try {
      const landmarker = await PoseLandmarker.createFromOptions(fileset, {
        baseOptions: { modelAssetBuffer: modelBytes.slice(), delegate },
        runningMode: "VIDEO",
        numPoses: 1,
        minPoseDetectionConfidence: 0.5,
        minPosePresenceConfidence: 0.5,
        minTrackingConfidence: 0.5,
      });
      return { landmarker, delegate };
    } catch (err) {
      lastErr = err;
    }
  }
  throw lastErr || new Error("Could not initialize pose tracker");
}

// ------------------------------------------------------------ App State & Numbers-Only Storage
const GRADE_CODES = {
  VE: { code: "VE", label: "VERY EARLY", tier: "red" },
  SE: { code: "SE", label: "SLIGHTLY EARLY", tier: "amber" },
  GR: { code: "GR", label: "EXCELLENT · GREEN!", tier: "green" },
  SL: { code: "SL", label: "SLIGHTLY LATE", tier: "amber" },
  VL: { code: "VL", label: "VERY LATE", tier: "red" },
};

const state = {
  mode: "jump",
  hand: "R",
  facing: "user",
  camActive: false,
  stream: null,
  landmarker: null,
  loadingModel: false,
  lastVideoTime: -1,
  smoothLms: null,
  lastPoseAt: 0,
  phase: "READY",
  dipMinKnee: 180,
  setElbow: 90,
  riseStartMs: 0,
  hipBaselineY: null,
  hipPeakY: 1,
  hipPeakMs: 0,
  wristPeakY: 1,
  wristPeakMs: 0,
  prevWristY: null,
  prevHipY: null,
  prevTs: 0,
  cooldownUntil: 0,
  meterProgress: 0,
  meterLocked: false,
  meterLockVal: 0.82,
  meterGrade: null,
  meterBonusMs: 0,
  meterFlashUntil: 0,
  splashRings: [],
  particles: [],
  shots: [],
  streak: 0,
  bestStreak: 0,
  demoActive: false,
  demoStartMs: 0,
  demoIndex: 0,
  demoScenario: null,
  demoReleased: false,
};

function loadSession() {
  try {
    const raw = JSON.parse(localStorage.getItem(STORAGE_KEY) || "null");
    if (raw && Array.isArray(raw.shots)) {
      state.shots = raw.shots
        .filter((s) => s && typeof s.ms === "number" && typeof s.form === "number" && GRADE_CODES[s.g])
        .slice(-100);
      state.streak = Number.isFinite(raw.streak) ? Math.max(0, Math.round(raw.streak)) : 0;
      state.bestStreak = Number.isFinite(raw.bestStreak) ? Math.max(0, Math.round(raw.bestStreak)) : 0;
    }
  } catch { /* ignore */ }
  try {
    const prefs = JSON.parse(localStorage.getItem(PREFS_KEY) || "null");
    if (prefs) {
      if (prefs.mode === "jump" || prefs.mode === "set") state.mode = prefs.mode;
      if (prefs.hand === "R" || prefs.hand === "L") state.hand = prefs.hand;
      if (typeof prefs.sound === "boolean") Sound.enabled = prefs.sound;
    }
  } catch { /* ignore */ }
}

function saveSession() {
  try {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        shots: state.shots.slice(-100),
        streak: state.streak,
        bestStreak: state.bestStreak,
      })
    );
  } catch { /* ignore */ }
}

function savePrefs() {
  try {
    localStorage.setItem(
      PREFS_KEY,
      JSON.stringify({
        mode: state.mode,
        hand: state.hand,
        sound: Sound.enabled,
      })
    );
  } catch { /* ignore */ }
}

// ------------------------------------------------------------ Grading & Coaching Logic
function computeGreenWindowMs(setElbow, dipMinKnee) {
  let bonus = 0;
  if (setElbow >= 78 && setElbow <= 104) bonus += 9;
  else if (setElbow >= 70 && setElbow <= 112) bonus += 4;
  if (dipMinKnee <= 152 && dipMinKnee >= 115) bonus += 5;
  return { halfWindowMs: 32 + bonus, bonusMs: bonus };
}

function gradeShot({ deltaMs, setElbow, releaseExt, dipMinKnee, followHoldSec }) {
  const { halfWindowMs, bonusMs } = computeGreenWindowMs(setElbow, dipMinKnee);
  const absDelta = Math.abs(deltaMs);
  let gradeCode = "GR";
  if (absDelta <= halfWindowMs) {
    gradeCode = "GR";
  } else if (deltaMs < 0) {
    gradeCode = absDelta <= halfWindowMs + 52 ? "SE" : "VE";
  } else {
    gradeCode = absDelta <= halfWindowMs + 52 ? "SL" : "VL";
  }

  const timingScore = clamp(40 - (absDelta / 120) * 40, 4, 40);
  const elbowErr = Math.abs(setElbow - 90);
  const elbowScore = clamp(25 - (elbowErr / 35) * 25, 5, 25);
  const extScore = clamp(((releaseExt - 130) / 42) * 14, 2, 14) + clamp((followHoldSec / 0.4) * 6, 1, 6);
  const dipErr = Math.abs(dipMinKnee - 138);
  const dipScore = clamp(15 - (dipErr / 38) * 15, 3, 15);
  const formScore = Math.round(clamp(timingScore + elbowScore + extScore + dipScore, 20, 100));

  let cue = "";
  if (gradeCode === "GR") {
    if (elbowErr <= 7) {
      cue = "Money release at apex — elbow locked at " + Math.round(setElbow) + "°!";
    } else if (followHoldSec >= 0.35) {
      cue = "Pure green bean! Clean rhythm and silky gooseneck follow-through.";
    } else {
      cue = "Cash! Hold that gooseneck wrist snap a beat longer for extra consistency.";
    }
  } else if (gradeCode === "SE" || gradeCode === "VE") {
    cue = state.mode === "jump"
      ? "Released early — ride the jump to the top before snapping the wrist."
      : "Rushed the release — let the ball reach full set-point extension.";
  } else {
    cue = state.mode === "jump"
      ? "Released on the way down — snap right as you hit peak lift."
      : "Held slightly late — smooth upward flow right into the release.";
  }

  return {
    grade: GRADE_CODES[gradeCode],
    deltaMs: Math.round(deltaMs),
    setElbow: Math.round(setElbow),
    releaseExt: Math.round(releaseExt),
    dipMinKnee: Math.round(dipMinKnee),
    followHoldSec: Math.round(followHoldSec * 100) / 100,
    formScore,
    bonusMs,
    halfWindowMs,
    cue,
  };
}

let gradeHideTimer = null;

function recordShotResult(result) {
  const isGreen = result.grade.code === "GR";
  state.streak = isGreen ? state.streak + 1 : 0;
  if (state.streak > state.bestStreak) state.bestStreak = state.streak;

  const entry = {
    n: state.shots.length + 1,
    g: result.grade.code,
    ms: result.deltaMs,
    el: result.setElbow,
    rel: result.releaseExt,
    dip: result.dipMinKnee,
    form: result.formScore,
    m: state.mode === "jump" ? 1 : 0,
  };
  state.shots.push(entry);
  saveSession();

  state.meterLocked = true;
  state.meterLockVal = clamp(0.82 + (result.deltaMs / 160) * 0.30, 0.25, 1.08);
  state.meterProgress = state.meterLockVal;
  state.meterGrade = result.grade;
  state.meterBonusMs = result.bonusMs;
  state.meterFlashUntil = performance.now() + 1800;

  if (isGreen) {
    Sound.playGreen();
    if (state.streak >= 3) Sound.playTakeover();
    triggerGreenSplash();
  } else if (result.grade.tier === "amber") {
    Sound.playSlightly();
  } else {
    Sound.playVery();
  }

  showGradeCallout(result);
  updateHudNumbers(result);
  renderLogDrawer();
}

function triggerGreenSplash() {
  const flash = $("greenFlash");
  if (flash) {
    flash.classList.add("active");
    setTimeout(() => flash.classList.remove("active"), 260);
  }
  const cx = canvasW * (state.hand === "R" ? 0.68 : 0.32);
  const cy = canvasH * 0.40;
  state.splashRings.push({ x: cx, y: cy, r: 16, maxR: 130, alpha: 1 });
  for (let i = 0; i < 24; i++) {
    const ang = (Math.PI * 2 * i) / 24 + Math.random() * 0.2;
    const spd = 2.2 + Math.random() * 4.5;
    state.particles.push({
      x: cx,
      y: cy,
      vx: Math.cos(ang) * spd,
      vy: Math.sin(ang) * spd,
      size: 2.5 + Math.random() * 3.5,
      alpha: 1,
      color: state.streak >= 3 ? (i % 2 === 0 ? "#00ff87" : "#ffb800") : "#00ff87",
    });
  }
}

function showGradeCallout(result) {
  const box = $("gradeCallout");
  if (!box) return;
  box.classList.remove("hidden", "grade-green", "grade-amber", "grade-red");
  box.classList.add("grade-" + result.grade.tier);

  $("gradeTitle").textContent = result.grade.label;
  const sign = result.deltaMs > 0 ? "+" : "";
  const dir = result.grade.code === "GR" ? "ON TIME" : result.deltaMs < 0 ? "EARLY" : "LATE";
  $("gradeDelta").textContent = sign + result.deltaMs + " ms · " + dir + " · FORM " + result.formScore;
  $("gradeCue").textContent = result.cue;

  clearTimeout(gradeHideTimer);
  gradeHideTimer = setTimeout(() => {
    box.classList.add("hidden");
  }, 3200);
}

function updateHudNumbers(lastResult) {
  if (lastResult) {
    const sign = lastResult.deltaMs > 0 ? "+" : "";
    $("mTiming").textContent = sign + lastResult.deltaMs + "ms";
    $("mElbow").textContent = lastResult.setElbow + "°";
    $("mRelease").textContent = lastResult.releaseExt + "°";
    $("mForm").textContent = String(lastResult.formScore);
  } else if (state.shots.length === 0) {
    $("mTiming").textContent = "--";
    $("mElbow").textContent = "--";
    $("mRelease").textContent = "--";
    $("mForm").textContent = "--";
  } else {
    const last = state.shots[state.shots.length - 1];
    const sign = last.ms > 0 ? "+" : "";
    $("mTiming").textContent = sign + last.ms + "ms";
    $("mElbow").textContent = last.el + "°";
    $("mRelease").textContent = last.rel + "°";
    $("mForm").textContent = String(last.form);
  }

  const total = state.shots.length;
  const greens = state.shots.filter((s) => s.g === "GR").length;
  const greenPct = total ? Math.round((greens / total) * 100) : 0;
  const avgForm = total ? Math.round(state.shots.reduce((a, s) => a + s.form, 0) / total) : null;

  $("sGreenPct").textContent = greenPct + "%";
  $("sShots").textContent = String(total);
  $("sAvgForm").textContent = avgForm != null ? String(avgForm) : "--";
  $("sStreak").textContent = String(state.streak);
  $("logCountBadge").textContent = String(total);
  $("logBestStreak").textContent = String(state.bestStreak);
  $("logWindowBonus").textContent = "+" + state.meterBonusMs + " ms";

  const recent = state.shots.slice(-10);
  const avgMs = recent.length ? recent.reduce((a, s) => a + s.ms, 0) / recent.length : 0;
  const pct = clamp(50 + (avgMs / 100) * 42, 8, 92);
  const marker = $("biasMarker");
  if (marker) {
    marker.style.left = pct + "%";
    marker.style.backgroundColor = Math.abs(avgMs) <= 28 ? "#00ff87" : Math.abs(avgMs) <= 65 ? "#ffb800" : "#ff3b5c";
  }

  const banner = $("takeoverBanner");
  const text = $("takeoverText");
  if (banner && text) {
    if (state.streak >= 3) {
      banner.classList.remove("hidden");
      banner.classList.add("on-fire");
      text.textContent = "🔥 ON FIRE · TAKEOVER (" + state.streak + " GREENS)";
    } else if (state.streak >= 1) {
      banner.classList.remove("hidden", "on-fire");
      text.textContent = "GREEN STREAK · " + state.streak;
    } else {
      banner.classList.add("hidden");
      banner.classList.remove("on-fire");
    }
  }
}

function renderLogDrawer() {
  const tbody = $("logBody");
  if (!tbody) return;
  if (!state.shots.length) {
    tbody.innerHTML = '<tr class="empty-row"><td colspan="6">No shots yet — tap ▶ Demo or Start Live Camera!</td></tr>';
    return;
  }
  const rows = [...state.shots].reverse().slice(0, 40).map((s) => {
    const info = GRADE_CODES[s.g] || GRADE_CODES.GR;
    const cls = "tag-" + info.tier;
    const shortLabel = s.g === "GR" ? "GREEN" : s.g === "SE" ? "S. EARLY" : s.g === "VE" ? "V. EARLY" : s.g === "SL" ? "S. LATE" : "V. LATE";
    const sign = s.ms > 0 ? "+" : "";
    return "<tr>" +
      "<td>" + s.n + "</td>" +
      '<td class="' + cls + '">' + shortLabel + "</td>" +
      "<td>" + sign + s.ms + "ms</td>" +
      "<td>" + s.el + "°</td>" +
      "<td>" + s.form + "</td>" +
      "<td>" + (s.m ? "JUMP" : "SET") + "</td>" +
      "</tr>";
  });
  tbody.innerHTML = rows.join("");
}

function syncControlLabels() {
  $("modePill").textContent = state.mode === "jump" ? "JUMP" : "SET·FT";
  $("modeBtn").textContent = state.mode === "jump" ? "🏀 Jump" : "🎯 Set";
  $("handPill").textContent = state.hand === "R" ? "R-HAND" : "L-HAND";
  $("handBtn").textContent = state.hand === "R" ? "✋ R" : "✋ L";
  $("soundBtn").textContent = Sound.enabled ? "🔊" : "🔇";
  $("soundBtn").setAttribute("aria-pressed", String(Sound.enabled));
  $("camBtn").textContent = state.camActive ? "⏹ Stop" : "📷 Cam";
  $("camBtn").classList.toggle("ctrl-active", state.camActive);
}

// ------------------------------------------------------------ Pose Analysis (Real Camera)
function smoothLandmarks(raw) {
  if (!state.smoothLms) {
    state.smoothLms = raw.map((p) => ({ x: p.x, y: p.y, z: p.z || 0, visibility: p.visibility ?? 1 }));
    return state.smoothLms;
  }
  const alpha = 0.45;
  for (let i = 0; i < raw.length; i++) {
    const p = raw[i];
    const s = state.smoothLms[i];
    s.x = lerp(s.x, p.x, alpha);
    s.y = lerp(s.y, p.y, alpha);
    s.z = lerp(s.z, p.z || 0, alpha);
    s.visibility = p.visibility ?? 1;
  }
  return state.smoothLms;
}

function getShootingJoints(lms) {
  const isR = state.hand === "R";
  return {
    nose: lms[0],
    sh: lms[isR ? 12 : 11],
    el: lms[isR ? 14 : 13],
    wr: lms[isR ? 16 : 15],
    hip: lms[isR ? 24 : 23],
    knee: lms[isR ? 26 : 25],
    ank: lms[isR ? 28 : 27],
    gSh: lms[isR ? 11 : 12],
    gEl: lms[isR ? 13 : 14],
    gWr: lms[isR ? 15 : 16],
  };
}

function processLivePose(lms, nowMs) {
  const j = getShootingJoints(lms);
  const elbowAngle = angleDeg(j.sh, j.el, j.wr);
  const kneeAngle = angleDeg(j.hip, j.knee, j.ank);
  const torsoH = Math.max(0.08, Math.abs(j.hip.y - j.sh.y));
  const wristAboveSh = (j.sh.y - j.wr.y) / torsoH;
  const dt = Math.max(0.008, (nowMs - (state.prevTs || nowMs - 16)) / 1000);
  const wristVelY = state.prevWristY != null ? (state.prevWristY - j.wr.y) / dt : 0;
  const hipVelY = state.prevHipY != null ? (state.prevHipY - j.hip.y) / dt : 0;

  state.prevWristY = j.wr.y;
  state.prevHipY = j.hip.y;
  state.prevTs = nowMs;

  if (nowMs < state.cooldownUntil) {
    return { elbowAngle, kneeAngle };
  }

  if (state.phase === "READY") {
    state.hipBaselineY = state.hipBaselineY == null ? j.hip.y : lerp(state.hipBaselineY, j.hip.y, 0.05);
    state.meterProgress = lerp(state.meterProgress, 0, 0.18);
    state.meterLocked = false;
    $("statusPill").textContent = "TRACKING";

    if (kneeAngle < 158 || (wristAboveSh > -0.1 && elbowAngle < 125 && wristVelY > 0.25)) {
      state.phase = "DIP";
      state.dipMinKnee = kneeAngle;
      state.setElbow = elbowAngle;
      state.hipPeakY = j.hip.y;
      state.hipPeakMs = nowMs;
      state.wristPeakY = j.wr.y;
      state.wristPeakMs = nowMs;
      state.riseStartMs = nowMs;
    }
  } else if (state.phase === "DIP") {
    state.dipMinKnee = Math.min(state.dipMinKnee, kneeAngle);
    state.meterProgress = clamp(0.18 + (165 - kneeAngle) / 140, 0.12, 0.35);
    $("statusPill").textContent = "DIP";

    if (wristAboveSh > 0.05 || wristVelY > 0.45) {
      state.phase = "SET";
      state.setElbow = elbowAngle;
      state.riseStartMs = nowMs;
    } else if (nowMs - state.riseStartMs > 1600) {
      state.phase = "READY";
    }
  } else if (state.phase === "SET") {
    if (wristAboveSh < 0.55) {
      state.setElbow = lerp(state.setElbow, elbowAngle, 0.35);
    }
    state.meterProgress = clamp(0.35 + wristAboveSh * 0.38, 0.32, 0.68);
    $("statusPill").textContent = "SET POINT";

    if (wristAboveSh > 0.42 || wristVelY > 0.65) {
      state.phase = "RISE";
      state.hipPeakY = j.hip.y;
      state.hipPeakMs = nowMs;
      state.wristPeakY = j.wr.y;
      state.wristPeakMs = nowMs;
    } else if (nowMs - state.riseStartMs > 1800) {
      state.phase = "READY";
    }
  } else if (state.phase === "RISE") {
    if (j.hip.y < state.hipPeakY) {
      state.hipPeakY = j.hip.y;
      state.hipPeakMs = nowMs;
    }
    if (j.wr.y < state.wristPeakY) {
      state.wristPeakY = j.wr.y;
      state.wristPeakMs = nowMs;
    }
    const extFrac = clamp((elbowAngle - 85) / 85, 0, 1);
    state.meterProgress = clamp(0.55 + extFrac * 0.42, 0.55, 1.05);
    $("statusPill").textContent = "RISE";

    const released = elbowAngle >= 148 && wristAboveSh > 0.52;
    const timedOut = nowMs - state.riseStartMs > 1400;
    if (released) {
      const refPeakMs = state.mode === "jump" ? state.hipPeakMs : state.wristPeakMs;
      let deltaMs = nowMs - refPeakMs;
      if (state.mode === "jump" && hipVelY > 0.18) {
        deltaMs = -Math.min(115, Math.round(hipVelY * 180));
      } else if (state.mode === "set" && wristVelY > 0.45) {
        deltaMs = -Math.min(95, Math.round((wristVelY - 0.35) * 90));
      }
      const res = gradeShot({
        deltaMs,
        setElbow: state.setElbow,
        releaseExt: elbowAngle,
        dipMinKnee: state.dipMinKnee,
        followHoldSec: 0.42,
      });
      recordShotResult(res);
      state.phase = "READY";
      state.cooldownUntil = nowMs + 1350;
      $("statusPill").textContent = "RELEASE";
    } else if (timedOut) {
      state.phase = "READY";
    }
  }

  return { elbowAngle, kneeAngle };
}

// ------------------------------------------------------------ Interactive Demo Shot Synthesizer
const DEMO_SCENARIOS = [
  { deltaMs: 4, setElbow: 91, releaseExt: 171, dipMinKnee: 136, followHoldSec: 0.48 },
  { deltaMs: -11, setElbow: 88, releaseExt: 168, dipMinKnee: 140, followHoldSec: 0.44 },
  { deltaMs: 2, setElbow: 90, releaseExt: 173, dipMinKnee: 137, followHoldSec: 0.50 },
  { deltaMs: -56, setElbow: 78, releaseExt: 158, dipMinKnee: 154, followHoldSec: 0.28 },
  { deltaMs: 64, setElbow: 96, releaseExt: 162, dipMinKnee: 144, followHoldSec: 0.32 },
];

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
  $("statusPill").textContent = "DEMO SHOT";
}

function buildDemoPose(tNorm) {
  const isR = state.hand === "R";
  const dir = isR ? 1 : -1;
  const cx = 0.44;

  let jumpOffset = 0;
  let kneeBend = 0;
  if (tNorm < 0.25) {
    const k = Math.sin((tNorm / 0.25) * (Math.PI / 2));
    kneeBend = k * 0.055;
    jumpOffset = k * 0.04;
  } else if (tNorm < 0.48) {
    const k = (tNorm - 0.25) / 0.23;
    kneeBend = lerp(0.055, 0.025, k);
    jumpOffset = lerp(0.04, 0.01, k);
  } else if (tNorm < 0.85) {
    const k = (tNorm - 0.48) / 0.37;
    const lift = state.mode === "jump" ? -0.10 : -0.022;
    jumpOffset = Math.sin(k * Math.PI) * lift;
    kneeBend = 0.008;
  } else {
    const k = (tNorm - 0.85) / 0.15;
    jumpOffset = lerp(0, 0.01, k);
    kneeBend = lerp(0.008, 0.02, k);
  }

  const headY = 0.28 + jumpOffset;
  const shY = 0.36 + jumpOffset;
  const hipY = 0.52 + jumpOffset;
  const kneeY = 0.65 + jumpOffset * 0.85 + kneeBend * 0.4;
  const ankY = 0.76 + jumpOffset * 0.75;

  let elX = cx + dir * 0.07;
  let elY = shY + 0.06;
  let wrX = cx + dir * 0.09;
  let wrY = shY + 0.02;

  if (tNorm < 0.25) {
    const k = tNorm / 0.25;
    elX = cx + dir * lerp(0.06, 0.08, k);
    elY = shY + lerp(0.09, 0.06, k);
    wrX = cx + dir * lerp(0.08, 0.05, k);
    wrY = shY + lerp(0.10, 0.02, k);
  } else if (tNorm < 0.50) {
    const k = (tNorm - 0.25) / 0.25;
    elX = cx + dir * lerp(0.08, 0.09, k);
    elY = shY + lerp(0.06, -0.02, k);
    wrX = cx + dir * lerp(0.05, 0.07, k);
    wrY = shY + lerp(0.02, -0.10, k);
  } else if (tNorm < 0.74) {
    const k = (tNorm - 0.50) / 0.24;
    elX = cx + dir * lerp(0.09, 0.08, k);
    elY = shY + lerp(-0.02, -0.09, k);
    wrX = cx + dir * lerp(0.07, 0.11, k);
    wrY = shY + lerp(-0.10, -0.20, k);
  } else {
    elX = cx + dir * 0.08;
    elY = shY - 0.09;
    wrX = cx + dir * 0.12;
    wrY = shY - 0.19;
  }

  const lms = Array.from({ length: 33 }, () => ({ x: cx, y: hipY, z: 0, visibility: 0.98 }));
  lms[0] = { x: cx, y: headY, z: 0, visibility: 1 };
  lms[11] = { x: cx - 0.055, y: shY, z: 0, visibility: 1 };
  lms[12] = { x: cx + 0.055, y: shY, z: 0, visibility: 1 };

  const guideEl = { x: cx - dir * 0.085, y: lerp(shY + 0.06, shY - 0.06, clamp(tNorm * 1.4, 0, 1)), z: 0, visibility: 1 };
  const guideWr = { x: cx - dir * 0.025, y: lerp(shY + 0.04, shY - 0.10, clamp(tNorm * 1.4, 0, 1)), z: 0, visibility: 1 };

  if (isR) {
    lms[14] = { x: elX, y: elY, z: 0, visibility: 1 };
    lms[16] = { x: wrX, y: wrY, z: 0, visibility: 1 };
    lms[13] = guideEl;
    lms[15] = guideWr;
  } else {
    lms[13] = { x: elX, y: elY, z: 0, visibility: 1 };
    lms[15] = { x: wrX, y: wrY, z: 0, visibility: 1 };
    lms[14] = guideEl;
    lms[16] = guideWr;
  }

  lms[23] = { x: cx - 0.045, y: hipY, z: 0, visibility: 1 };
  lms[24] = { x: cx + 0.045, y: hipY, z: 0, visibility: 1 };
  lms[25] = { x: cx - 0.05 - kneeBend * 0.8, y: kneeY, z: 0, visibility: 1 };
  lms[26] = { x: cx + 0.05 + kneeBend * 0.8, y: kneeY, z: 0, visibility: 1 };
  lms[27] = { x: cx - 0.05, y: ankY, z: 0, visibility: 1 };
  lms[28] = { x: cx + 0.05, y: ankY, z: 0, visibility: 1 };

  return lms;
}

function stepDemo(nowMs) {
  const dur = 1350;
  const elapsed = nowMs - state.demoStartMs;
  const t = clamp(elapsed / dur, 0, 1);
  const lms = buildDemoPose(t);

  const sc = state.demoScenario;
  const targetReleaseT = clamp(0.70 + sc.deltaMs / 500, 0.56, 0.84);

  if (!state.demoReleased) {
    if (t < 0.25) {
      state.phase = "DIP";
      state.meterProgress = (t / 0.25) * 0.24;
    } else if (t < 0.50) {
      state.phase = "SET";
      state.meterProgress = 0.24 + ((t - 0.25) / 0.25) * 0.30;
    } else {
      state.phase = "RISE";
      const riseFrac = (t - 0.50) / Math.max(0.1, targetReleaseT - 0.50);
      const targetMeter = clamp(0.82 + (sc.deltaMs / 160) * 0.30, 0.35, 1.05);
      state.meterProgress = lerp(0.54, targetMeter, clamp(riseFrac, 0, 1));
    }

    if (t >= targetReleaseT) {
      state.demoReleased = true;
      state.phase = "FOLLOW";
      const res = gradeShot(sc);
      recordShotResult(res);
    }
  }

  if (t >= 1) {
    state.demoActive = false;
    state.phase = "READY";
    $("statusPill").textContent = state.camActive ? "TRACKING" : "READY";
  }

  return lms;
}

// ------------------------------------------------------------ Canvas Renderer (Skeleton + 2K Meter)
const canvas = $("hudCanvas");
const ctx = canvas.getContext("2d");
let canvasW = 390;
let canvasH = 844;

function resizeCanvas() {
  const rect = $("stage").getBoundingClientRect();
  canvasW = Math.max(240, Math.round(rect.width));
  canvasH = Math.max(320, Math.round(rect.height));
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.round(canvasW * dpr);
  canvas.height = Math.round(canvasH * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}

const BODY_EDGES = [
  [11, 12], [11, 23], [12, 24], [23, 24],
  [23, 25], [25, 27], [24, 26], [26, 28],
];

function drawCourtBackdrop() {
  if (state.camActive) return;
  ctx.save();
  ctx.strokeStyle = "rgba(56, 189, 248, 0.10)";
  ctx.lineWidth = 1.5;
  const cx = canvasW * 0.5;
  const cy = canvasH * 0.48;
  ctx.beginPath();
  ctx.arc(cx, cy, Math.min(canvasW, canvasH) * 0.34, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(0, cy);
  ctx.lineTo(canvasW, cy);
  ctx.stroke();
  ctx.restore();
}

function drawSkeleton(lms, mirrored) {
  if (!lms || lms.length < 29) return;
  const toPt = (idx) => {
    const p = lms[idx];
    return {
      x: (mirrored ? 1 - p.x : p.x) * canvasW,
      y: p.y * canvasH,
      v: p.visibility ?? 1,
    };
  };

  ctx.save();
  ctx.lineCap = "round";
  ctx.lineJoin = "round";

  if (state.streak >= 3) {
    const hipL = toPt(23);
    const hipR = toPt(24);
    const cx = (hipL.x + hipR.x) * 0.5;
    const cy = (hipL.y + hipR.y) * 0.5 - 30;
    const grad = ctx.createRadialGradient(cx, cy, 12, cx, cy, 120);
    grad.addColorStop(0, "rgba(255, 107, 0, 0.28)");
    grad.addColorStop(0.6, "rgba(0, 255, 135, 0.10)");
    grad.addColorStop(1, "rgba(255, 107, 0, 0)");
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(cx, cy, 120, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.strokeStyle = "rgba(56, 189, 248, 0.85)";
  ctx.lineWidth = 3.5;
  ctx.shadowColor = "rgba(56, 189, 248, 0.6)";
  ctx.shadowBlur = 10;
  for (const [a, b] of BODY_EDGES) {
    const pa = toPt(a);
    const pb = toPt(b);
    if (pa.v < 0.35 || pb.v < 0.35) continue;
    ctx.beginPath();
    ctx.moveTo(pa.x, pa.y);
    ctx.lineTo(pb.x, pb.y);
    ctx.stroke();
  }

  const isR = state.hand === "R";
  const gEdges = isR ? [[11, 13], [13, 15]] : [[12, 14], [14, 16]];
  ctx.strokeStyle = "rgba(148, 163, 184, 0.85)";
  ctx.lineWidth = 3;
  ctx.shadowBlur = 4;
  for (const [a, b] of gEdges) {
    const pa = toPt(a);
    const pb = toPt(b);
    ctx.beginPath();
    ctx.moveTo(pa.x, pa.y);
    ctx.lineTo(pb.x, pb.y);
    ctx.stroke();
  }

  const sIdx = isR ? [12, 14, 16] : [11, 13, 15];
  const sSh = toPt(sIdx[0]);
  const sEl = toPt(sIdx[1]);
  const sWr = toPt(sIdx[2]);
  ctx.strokeStyle = state.meterGrade?.code === "GR" && performance.now() < state.meterFlashUntil ? "#00ff87" : "#ffd166";
  ctx.lineWidth = 5;
  ctx.shadowColor = "rgba(0, 255, 135, 0.75)";
  ctx.shadowBlur = 14;
  ctx.beginPath();
  ctx.moveTo(sSh.x, sSh.y);
  ctx.lineTo(sEl.x, sEl.y);
  ctx.lineTo(sWr.x, sWr.y);
  ctx.stroke();

  const nose = toPt(0);
  ctx.strokeStyle = "rgba(56, 189, 248, 0.9)";
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.arc(nose.x, nose.y, 14, 0, Math.PI * 2);
  ctx.stroke();

  const nodes = [11, 12, 13, 14, 15, 16, 23, 24, 25, 26, 27, 28];
  ctx.shadowBlur = 8;
  for (const idx of nodes) {
    const p = toPt(idx);
    if (p.v < 0.35) continue;
    const isShoot = sIdx.includes(idx);
    ctx.fillStyle = isShoot ? "#00ff87" : "#e0f2fe";
    ctx.beginPath();
    ctx.arc(p.x, p.y, isShoot ? 5.5 : 4, 0, Math.PI * 2);
    ctx.fill();
  }

  const liveElbow = Math.round(angleDeg(lms[sIdx[0]], lms[sIdx[1]], lms[sIdx[2]]));
  ctx.shadowBlur = 0;
  ctx.fillStyle = "rgba(7, 11, 18, 0.82)";
  ctx.strokeStyle = "rgba(0, 255, 135, 0.65)";
  ctx.lineWidth = 1.2;
  const bx = sEl.x + (isR ? 14 : -54);
  const by = sEl.y - 12;
  ctx.beginPath();
  ctx.roundRect(bx, by, 40, 20, 6);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = "#00ff87";
  ctx.font = "800 11px -apple-system, BlinkMacSystemFont, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(liveElbow + "°", bx + 20, by + 10.5);

  ctx.restore();
}

function draw2KShotMeter(nowMs) {
  const isR = state.hand === "R";
  const radius = Math.min(canvasW * 0.28, 118);
  const cx = isR ? Math.min(canvasW - 52, canvasW * 0.60) : Math.max(52, canvasW * 0.40);
  const cy = clamp(canvasH * 0.45, 205, canvasH - 275);

  const startAngle = isR ? 0.42 * Math.PI : 0.58 * Math.PI;
  const endAngle = isR ? -0.44 * Math.PI : 1.44 * Math.PI;
  const ccw = isR;

  const angleAt = (frac) => {
    const f = clamp(frac, 0, 1.08);
    return startAngle + (endAngle - startAngle) * (f / 1.08);
  };

  const bonusFrac = (state.meterBonusMs / 14) * 0.04;
  const greenCenter = 0.82;
  const greenHalf = 0.075 + bonusFrac;
  const greenLo = greenCenter - greenHalf;
  const greenHi = greenCenter + greenHalf;

  ctx.save();
  ctx.lineCap = "round";

  ctx.strokeStyle = "rgba(10, 16, 28, 0.86)";
  ctx.lineWidth = 20;
  ctx.beginPath();
  ctx.arc(cx, cy, radius, startAngle, endAngle, ccw);
  ctx.stroke();

  ctx.strokeStyle = "rgba(148, 163, 184, 0.32)";
  ctx.lineWidth = 14;
  ctx.beginPath();
  ctx.arc(cx, cy, radius, startAngle, endAngle, ccw);
  ctx.stroke();

  ctx.strokeStyle = "rgba(0, 255, 135, 0.45)";
  ctx.lineWidth = 14;
  ctx.shadowColor = "rgba(0, 255, 135, 0.65)";
  ctx.shadowBlur = 12;
  ctx.beginPath();
  ctx.arc(cx, cy, radius, angleAt(greenLo), angleAt(greenHi), ccw);
  ctx.stroke();

  const fillVal = clamp(state.meterProgress, 0, 1.08);
  if (fillVal > 0.02) {
    let fillColor = "#38bdf8";
    if (state.meterLocked && state.meterGrade) {
      fillColor = state.meterGrade.tier === "green" ? "#00ff87" : state.meterGrade.tier === "amber" ? "#ffb800" : "#ff3b5c";
    } else if (fillVal >= greenLo && fillVal <= greenHi) {
      fillColor = "#00ff87";
    } else if (fillVal > greenHi) {
      fillColor = "#ff3b5c";
    } else if (fillVal > 0.55) {
      fillColor = "#ffb800";
    }

    ctx.strokeStyle = fillColor;
    ctx.lineWidth = 11;
    ctx.shadowColor = fillColor;
    ctx.shadowBlur = state.meterGrade?.code === "GR" && nowMs < state.meterFlashUntil ? 24 : 12;
    ctx.beginPath();
    ctx.arc(cx, cy, radius, startAngle, angleAt(fillVal), ccw);
    ctx.stroke();

    const aTip = angleAt(fillVal);
    const tx = cx + Math.cos(aTip) * radius;
    const ty = cy + Math.sin(aTip) * radius;
    ctx.fillStyle = "#ffffff";
    ctx.shadowBlur = 10;
    ctx.beginPath();
    ctx.arc(tx, ty, 6, 0, Math.PI * 2);
    ctx.fill();
  }

  const aMid = angleAt(greenCenter);
  const mx1 = cx + Math.cos(aMid) * (radius - 11);
  const my1 = cy + Math.sin(aMid) * (radius - 11);
  const mx2 = cx + Math.cos(aMid) * (radius + 11);
  const my2 = cy + Math.sin(aMid) * (radius + 11);
  ctx.strokeStyle = "#ffffff";
  ctx.lineWidth = 2.5;
  ctx.shadowBlur = 0;
  ctx.beginPath();
  ctx.moveTo(mx1, my1);
  ctx.lineTo(mx2, my2);
  ctx.stroke();

  const lx = cx + (isR ? radius - 22 : -radius + 22);
  const ly = cy + radius * 0.56;
  ctx.fillStyle = "rgba(15, 23, 42, 0.85)";
  ctx.strokeStyle = "rgba(0, 255, 135, 0.4)";
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.roundRect(lx - 32, ly - 11, 64, 22, 6);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = state.meterLocked && state.meterGrade?.code === "GR" ? "#00ff87" : "#e2e8f0";
  ctx.font = "900 10px -apple-system, BlinkMacSystemFont, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  const lbl = state.meterLocked && state.meterGrade
    ? (state.meterGrade.code === "GR" ? "GREEN!" : state.meterGrade.code)
    : state.phase;
  ctx.fillText(lbl, lx, ly + 0.5);

  ctx.restore();
}

function drawSplashEffects() {
  ctx.save();
  for (let i = state.splashRings.length - 1; i >= 0; i--) {
    const r = state.splashRings[i];
    r.r += 4.5;
    r.alpha -= 0.032;
    if (r.alpha <= 0 || r.r >= r.maxR) {
      state.splashRings.splice(i, 1);
      continue;
    }
    ctx.strokeStyle = "rgba(0, 255, 135, " + r.alpha.toFixed(3) + ")";
    ctx.lineWidth = 4;
    ctx.shadowColor = "#00ff87";
    ctx.shadowBlur = 16;
    ctx.beginPath();
    ctx.arc(r.x, r.y, r.r, 0, Math.PI * 2);
    ctx.stroke();
  }
  for (let i = state.particles.length - 1; i >= 0; i--) {
    const p = state.particles[i];
    p.x += p.vx;
    p.y += p.vy;
    p.vx *= 0.96;
    p.vy *= 0.96;
    p.alpha -= 0.025;
    if (p.alpha <= 0) {
      state.particles.splice(i, 1);
      continue;
    }
    ctx.globalAlpha = p.alpha;
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

// ------------------------------------------------------------ Camera Lifecycle
const videoEl = $("video");

function showToast(msg) {
  const el = $("poseToast");
  if (!el) return;
  if (!msg) {
    el.classList.add("hidden");
    return;
  }
  el.textContent = msg;
  el.classList.remove("hidden");
}

async function startCamera() {
  Sound.init();
  $("startOverlay")?.classList.add("hidden");
  stopCamera();

  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
    showToast("Camera unavailable in this browser — use ▶ Demo Shot to test the 2K HUD.");
    return;
  }

  try {
    showToast("Starting live camera (on-device only)...");
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: false,
      video: {
        facingMode: { ideal: state.facing },
        width: { ideal: 1280 },
        height: { ideal: 720 },
      },
    });
    state.stream = stream;
    videoEl.srcObject = stream;
    videoEl.classList.add("active");
    videoEl.classList.toggle("mirror", state.facing === "user");
    await videoEl.play();
    state.camActive = true;
    state.lastVideoTime = -1;
    syncControlLabels();

    if (!state.landmarker && !state.loadingModel) {
      state.loadingModel = true;
      let steps = 0;
      showToast("Loading on-device pose tracker (0/9)...");
      try {
        const res = await createPoseLandmarker(() => {
          steps++;
          showToast("Loading on-device pose tracker (" + Math.min(steps, 9) + "/9)...");
        });
        state.landmarker = res.landmarker;
        $("statusPill").textContent = "LIVE · " + res.delegate;
        showToast("");
      } catch (err) {
        showToast("Pose tracker load failed: " + (err?.message || "check connection"));
      } finally {
        state.loadingModel = false;
      }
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
  if (state.stream) {
    state.stream.getTracks().forEach((t) => t.stop());
    state.stream = null;
  }
  videoEl.srcObject = null;
  videoEl.classList.remove("active");
  state.camActive = false;
  state.smoothLms = null;
  syncControlLabels();
  showToast("");
  $("statusPill").textContent = "READY";
}

// ------------------------------------------------------------ Main Animation Loop
function frameLoop(nowMs) {
  ctx.clearRect(0, 0, canvasW, canvasH);
  drawCourtBackdrop();

  let activeLms = null;
  let mirrored = false;

  if (state.demoActive) {
    activeLms = stepDemo(nowMs);
    mirrored = false;
  } else if (state.camActive && state.landmarker && videoEl.readyState >= 2) {
    const vt = videoEl.currentTime;
    if (vt !== state.lastVideoTime) {
      state.lastVideoTime = vt;
      try {
        const res = state.landmarker.detectForVideo(videoEl, nowMs);
        if (res && res.landmarks && res.landmarks.length > 0) {
          state.lastPoseAt = nowMs;
          const sm = smoothLandmarks(res.landmarks[0]);
          processLivePose(sm, nowMs);
        }
      } catch { /* ignore transient frame error */ }
    }
    if (state.smoothLms && nowMs - state.lastPoseAt < 600) {
      activeLms = state.smoothLms;
      mirrored = state.facing === "user";
    }
  }

  if (activeLms) {
    drawSkeleton(activeLms, mirrored);
  }

  draw2KShotMeter(nowMs);
  drawSplashEffects();

  requestAnimationFrame(frameLoop);
}

// ------------------------------------------------------------ Event Wiring & Boot
function wireEvents() {
  $("startCamBtn")?.addEventListener("click", () => startCamera());
  $("startDemoBtn")?.addEventListener("click", () => startDemoShot());
  $("demoBtn")?.addEventListener("click", () => startDemoShot());

  $("camBtn")?.addEventListener("click", () => {
    if (state.camActive) stopCamera();
    else startCamera();
  });

  $("flipBtn")?.addEventListener("click", () => {
    state.facing = state.facing === "user" ? "environment" : "user";
    if (state.camActive) startCamera();
  });

  $("modeBtn")?.addEventListener("click", () => {
    state.mode = state.mode === "jump" ? "set" : "jump";
    savePrefs();
    syncControlLabels();
  });

  $("handBtn")?.addEventListener("click", () => {
    state.hand = state.hand === "R" ? "L" : "R";
    savePrefs();
    syncControlLabels();
  });

  $("soundBtn")?.addEventListener("click", () => {
    Sound.enabled = !Sound.enabled;
    if (Sound.enabled) Sound.init();
    savePrefs();
    syncControlLabels();
  });

  $("logBtn")?.addEventListener("click", () => {
    renderLogDrawer();
    $("logDrawer")?.classList.toggle("hidden");
  });

  $("closeLogBtn")?.addEventListener("click", () => {
    $("logDrawer")?.classList.add("hidden");
  });

  $("resetBtn")?.addEventListener("click", () => {
    state.shots = [];
    state.streak = 0;
    state.bestStreak = 0;
    state.meterBonusMs = 0;
    state.meterLocked = false;
    state.meterProgress = 0;
    state.meterGrade = null;
    saveSession();
    updateHudNumbers(null);
    renderLogDrawer();
  });

  window.addEventListener("resize", resizeCanvas);
  window.addEventListener("orientationchange", () => setTimeout(resizeCanvas, 120));
}

function boot() {
  loadSession();
  resizeCanvas();
  syncControlLabels();
  updateHudNumbers(null);
  renderLogDrawer();
  wireEvents();
  initUpdateWatcher();
  requestAnimationFrame(frameLoop);
}

boot();
