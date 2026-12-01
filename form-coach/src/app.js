import { features, bodyInFrame, COUNTERS, LandmarkSmoother } from './pose-logic.js';
import { WORKOUTS, MOVES, buildPlan, planSeconds } from './workouts.js';
import { scriptFor, CueGate, PRAISE } from './coach.js';

const TV_VERSION = '1.2.3';
const CDN = `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${TV_VERSION}`;
const MODELS = {
  full: 'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_full/float16/1/pose_landmarker_full.task',
  lite: 'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task',
};
const params = new URLSearchParams(location.search);

const $ = (id) => document.getElementById(id);
const video = $('video'), canvas = $('overlay'), ctx = canvas.getContext('2d');

// ---------------- state ----------------
const S = {
  facing: 'user', stream: null, landmarker: null, connections: [], modelInfo: '',
  plan: [], idx: -1, segStart: 0, pausedAt: 0, pausedTotal: 0, running: false, paused: false,
  lastSecLeft: null, counter: null, smoother: new LandmarkSmoother(0.5), gate: new CueGate(),
  results: [], segReps: 0, segGood: 0, segCues: {}, practice: null, startedAt: 0,
  lastLms: null, lastSeen: 0, frameBadSince: null, lastFrameSpeak: -1e9, viewHintDone: false, sideFrontFrames: 0,
  fps: 0, frames: 0, fpsT: 0, lastVideoTime: -1, wakeLock: null, voiceOn: true, cueTimer: null, audio: null,
};

// ---------------- voice + beeps ----------------
let voicePick = null;
function pickVoice() {
  const vs = speechSynthesis.getVoices();
  voicePick = vs.find((v) => /en-US/i.test(v.lang) && /Samantha|Aaron|Nicky|Evan/i.test(v.name))
    || vs.find((v) => /en-US/i.test(v.lang)) || vs.find((v) => /^en/i.test(v.lang)) || null;
}
if ('speechSynthesis' in window) { pickVoice(); speechSynthesis.onvoiceschanged = pickVoice; }

function speak(text, { interrupt = false, form = false } = {}) {
  if (!S.voiceOn || !('speechSynthesis' in window)) return false;
  if (form && (speechSynthesis.speaking || speechSynthesis.pending)) return false; // don't pile up form cues
  if (interrupt) speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
  if (voicePick) u.voice = voicePick;
  u.rate = 1.05; u.pitch = 1; u.volume = 1;
  speechSynthesis.speak(u);
  return true;
}
function beep(freq = 880, ms = 120) {
  try {
    if (!S.audio) return;
    const o = S.audio.createOscillator(), g = S.audio.createGain();
    o.frequency.value = freq; o.connect(g); g.connect(S.audio.destination);
    const t = S.audio.currentTime; g.gain.setValueAtTime(0.25, t); g.gain.exponentialRampToValueAtTime(0.001, t + ms / 1000);
    o.start(t); o.stop(t + ms / 1000 + 0.02);
  } catch { /* ignore */ }
}
function unlockAudio() {
  try { S.audio = S.audio || new (window.AudioContext || window.webkitAudioContext)(); S.audio.resume(); } catch { /* ignore */ }
  if ('speechSynthesis' in window) { const u = new SpeechSynthesisUtterance(' '); u.volume = 0; speechSynthesis.speak(u); }
}

// ---------------- wake lock ----------------
async function keepAwake() {
  try { if ('wakeLock' in navigator && !S.wakeLock) { S.wakeLock = await navigator.wakeLock.request('screen'); S.wakeLock.addEventListener('release', () => { S.wakeLock = null; }); } } catch { /* ignore */ }
}
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && (S.running || S.practice)) keepAwake(); });

// ---------------- camera + model ----------------
async function startCamera() {
  if (S.stream) S.stream.getTracks().forEach((t) => t.stop());
  if (!navigator.mediaDevices?.getUserMedia) throw new Error(window.isSecureContext ? 'This browser has no camera API.' : 'Camera needs an https:// link.');
  S.stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: S.facing, width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 30 } } });
  video.srcObject = S.stream;
  await video.play().catch(() => {});
  document.body.classList.toggle('mirror', S.facing === 'user');
  await new Promise((r) => (video.readyState >= 2 ? r() : video.addEventListener('loadeddata', r, { once: true })));
  canvas.width = video.videoWidth; canvas.height = video.videoHeight;
}

let modelPromise = null;
function loadModel() {
  if (modelPromise) return modelPromise;
  modelPromise = (async () => {
    setLoad('Loading the coach (pose model, first time ~10 MB)…');
    const { FilesetResolver, PoseLandmarker } = await import(`${CDN}/vision_bundle.mjs`);
    const files = await FilesetResolver.forVisionTasks(`${CDN}/wasm`);
    const want = params.get('model') === 'lite' ? 'lite' : 'full';
    const tries = params.get('cpu') ? [[want, 'CPU']] : [[want, 'GPU'], [want, 'CPU'], ['lite', 'CPU']];
    let lastErr;
    for (const [m, delegate] of tries) {
      try {
        S.landmarker = await PoseLandmarker.createFromOptions(files, {
          baseOptions: { modelAssetPath: MODELS[m], delegate },
          runningMode: 'VIDEO', numPoses: 1,
          minPoseDetectionConfidence: 0.5, minPosePresenceConfidence: 0.5, minTrackingConfidence: 0.5,
        });
        S.connections = PoseLandmarker.POSE_CONNECTIONS;
        S.modelInfo = `${m} · ${delegate}`;
        setLoad(`Coach ready (${S.modelInfo}).`);
        window.__formCoach = { modelReady: true, modelInfo: S.modelInfo };
        return S.landmarker;
      } catch (e) { lastErr = e; }
    }
    throw lastErr || new Error('model failed');
  })().catch((e) => { modelPromise = null; setLoad('Could not load the pose model: ' + (e.message || e)); window.__formCoach = { modelReady: false, error: String(e) }; throw e; });
  return modelPromise;
}
function setLoad(t) { $('loadStatus').textContent = t; }

// ---------------- detection loop ----------------
function loop() {
  requestAnimationFrame(loop);
  if (!S.landmarker || !S.stream || video.readyState < 2) return;
  if (video.currentTime === S.lastVideoTime) return;
  S.lastVideoTime = video.currentTime;
  const now = performance.now();
  let res;
  try { res = S.landmarker.detectForVideo(video, now); S.detectErrors = 0; }
  catch (e) {
    // GPU path can fail at runtime on some Safari builds: fall back to CPU once.
    S.detectErrors = (S.detectErrors || 0) + 1;
    if (S.detectErrors > 15 && !params.get('cpu') && !S.cpuFallback) {
      S.cpuFallback = true; S.landmarker = null; modelPromise = null; params.set('cpu', '1'); loadModel().catch(() => {});
    }
    return;
  }
  S.frames++;
  if (now - S.fpsT > 1000) { S.fps = Math.round((S.frames * 1000) / (now - S.fpsT)); S.frames = 0; S.fpsT = now; }
  const lms = res.landmarks?.[0];
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  if (!lms) { S.lastLms = null; handleNoBody(now); renderStatus(); return; }
  S.lastSeen = now;
  const smooth = S.smoother.push(lms);
  S.lastLms = smooth;
  const frame = bodyInFrame(smooth);
  drawSkeleton(smooth, frame.ok);
  handleFrameCheck(frame, now);
  const active = activeMove();
  if (active && S.counter && frame.ok && !S.paused) {
    const f = features(smooth, canvas.width / canvas.height);
    viewHint(active, f, now);
    for (const e of S.counter.update(f, now)) handleEvent(e, now);
  }
  renderStatus();
}

function drawSkeleton(lms, ok) {
  const W = canvas.width, H = canvas.height;
  ctx.lineWidth = Math.max(4, W / 160); ctx.lineCap = 'round';
  ctx.strokeStyle = ok ? (S.cueActive ? '#ff8a00' : '#3ef08a') : '#e53935';
  ctx.beginPath();
  for (const c of S.connections) {
    if (c.start < 11 || c.end < 11) continue; // skip face mesh lines
    const a = lms[c.start], b = lms[c.end];
    ctx.moveTo(a.x * W, a.y * H); ctx.lineTo(b.x * W, b.y * H);
  }
  ctx.stroke();
  ctx.fillStyle = '#fff';
  for (let i = 11; i < 33; i++) { if (i > 16 && i < 23) continue; const p = lms[i]; ctx.beginPath(); ctx.arc(p.x * W, p.y * H, ctx.lineWidth * 0.9, 0, 7); ctx.fill(); }
}

const NAMES = { shoulders: 'shoulders', hips: 'hips', knees: 'knees', ankles: 'feet' };
function handleFrameCheck(frame, now) {
  const warn = $('frameWarn');
  if (frame.ok) { S.frameBadSince = null; warn.classList.add('hidden'); setFrameCheck(true); return; }
  if (S.frameBadSince == null) S.frameBadSince = now;
  if (now - S.frameBadSince > 1200) {
    warn.textContent = `Step back: I can't see your ${frame.missing.map((m) => NAMES[m] || m).join(', ')}`;
    warn.classList.remove('hidden');
    setFrameCheck(false, frame.missing);
    const seg = S.plan[S.idx];
    const speakNow = (S.practice || (seg && (seg.kind === 'work' || seg.kind === 'warmup'))) && !S.paused;
    if (speakNow && now - S.lastFrameSpeak > 12000) { S.lastFrameSpeak = now; speak('Step back. I need to see you head to feet.', { form: true }); S.gate.coachSpoke(now); }
  }
}
function handleNoBody(now) {
  if (now - S.lastSeen > 2000) {
    const warn = $('frameWarn');
    warn.textContent = "I can't see you. Step into the frame."; warn.classList.remove('hidden');
    setFrameCheck(false, ['body']);
  }
}
function setFrameCheck(ok, missing = []) {
  const el = $('frameCheck');
  if (!el || $('setup').classList.contains('hidden')) return;
  el.textContent = ok ? '✅ Full body in frame. You are set.' : `⚠️ Not all of you is visible (${missing.map((m) => NAMES[m] || m).join(', ')}). Move the phone back or tilt it.`;
}

function viewHint(move, f, now) {
  const want = MOVES[move]?.view;
  if (S.viewHintDone || want !== 'side') return;
  S.sideFrontFrames = f.view === 'front' ? S.sideFrontFrames + 1 : 0;
  if (S.sideFrontFrames > 45) { // ~1.5 s facing the camera
    S.viewHintDone = true;
    showCue('Turn sideways to the phone', false);
    if (S.gate.allowCue('view_' + move, now)) speak('Turn sideways to the phone so I can see your form.', { form: true });
  }
}

function handleEvent(e, now) {
  if (e.type === 'rep') {
    S.segReps = S.counter.reps; if (e.good !== false) S.segGood++;
    $('reps').textContent = S.counter.reps; renderSides();
    if (e.good !== false && S.gate.allowPraise(now)) {
      const t = PRAISE[Math.floor(Math.random() * PRAISE.length)];
      if (speak(t, { form: true })) showCue(t, true);
    }
  } else if (e.type === 'cue') {
    S.segCues[e.key] = (S.segCues[e.key] || 0) + 1;
    if (S.gate.allowCue(e.key, now)) { showCue(e.text, false); speak(e.text, { form: true }); }
  }
}
function showCue(text, praise) {
  const el = $('cue');
  el.textContent = text; el.classList.toggle('praise', !!praise); el.classList.remove('hidden');
  S.cueActive = !praise;
  clearTimeout(S.cueTimer);
  S.cueTimer = setTimeout(() => { el.classList.add('hidden'); S.cueActive = false; }, 2500);
}
function renderSides() {
  const c = S.counter;
  $('sides').textContent = c && 'left' in c ? `L ${c.left} · R ${c.right}` : '';
}
function renderStatus() { $('status').textContent = `${S.modelInfo} ${S.fps} fps`; }

// ---------------- workout flow ----------------
function activeMove() {
  if (S.practice) return S.practice;
  const seg = S.plan[S.idx];
  return S.running && seg && seg.kind === 'work' && MOVES[seg.move]?.counter ? seg.move : null;
}
function elapsed() { const now = S.paused ? S.pausedAt : performance.now(); return now - S.segStart - S.pausedTotal; }

function enterSegment(i) {
  finishSegment();
  S.idx = i;
  if (i >= S.plan.length) return endWorkout();
  const seg = S.plan[i];
  S.segStart = performance.now(); S.pausedTotal = 0; S.lastSecLeft = null;
  S.segReps = 0; S.segGood = 0; S.segCues = {}; S.viewHintDone = false; S.sideFrontFrames = 0;
  const C = seg.kind === 'work' && MOVES[seg.move]?.counter ? COUNTERS[MOVES[seg.move].counter] : null;
  S.counter = C ? new C() : null;
  $('reps').textContent = '0'; renderSides();
  $('repsBox').style.visibility = S.counter ? 'visible' : 'hidden';
  $('segLabel').textContent = seg.kind === 'rest' ? 'Rest' : seg.label;
  const rounds = S.plan.filter((s) => s.kind === 'roundrest').length + 1;
  $('segSub').textContent = seg.round ? `Round ${seg.round} of ${rounds}` : seg.kind === 'pose' ? `Cool-down · pose ${seg.poseIndex} of ${seg.poseCount}` : seg.kind === 'warmup' ? 'Warm-up' : '';
  const nxt = seg.next ? MOVES[seg.next] : null;
  $('nextUp').textContent = seg.kind === 'pose' ? seg.cue : nxt ? `Next: ${nxt.name}. ${nxt.setup}` : seg.kind === 'work' ? MOVES[seg.move].setup : '';
  const t = $('timer'); t.className = seg.kind === 'work' || seg.kind === 'warmup' ? 'work' : seg.kind === 'pose' ? 'pose' : 'rest';
  if (seg.kind === 'work') beep(1175, 300);
  tick();
}
function finishSegment() {
  const seg = S.plan[S.idx];
  if (seg && seg.kind === 'work' && S.counter) {
    const c = S.counter;
    S.results.push({ round: seg.round, move: seg.move, reps: c.reps, good: S.segGood, left: c.left, right: c.right, cues: { ...S.segCues } });
  }
}
function tick() {
  if (!S.running) return;
  const seg = S.plan[S.idx]; if (!seg) return;
  const ms = Math.max(0, seg.sec * 1000 - elapsed());
  const secLeft = Math.ceil(ms / 1000);
  $('timer').textContent = fmt(secLeft);
  $('progressBar').style.width = `${100 - (ms / (seg.sec * 1000)) * 100}%`;
  if (!S.paused && secLeft !== S.lastSecLeft) {
    S.lastSecLeft = secLeft;
    for (const line of scriptFor(seg, secLeft, MOVES, { reps: S.counter?.reps || 0 })) {
      speak(line.text, line); S.gate.coachSpoke(performance.now());
    }
    if (secLeft <= 3 && secLeft > 0 && seg.kind !== 'pose' && seg.kind !== 'transition') beep(secLeft === 1 ? 990 : 660, 120);
  }
  if (!S.paused && ms <= 0) enterSegment(S.idx + 1);
}
setInterval(tick, 100);
const fmt = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

async function startWorkout() {
  unlockAudio(); keepAwake();
  S.voiceOn = $('voiceChk').checked;
  const w = WORKOUTS[$('workoutSel').value];
  S.plan = buildPlan(w, { short: $('shortChk').checked });
  S.results = []; S.practice = null; S.running = true; S.paused = false; S.startedAt = performance.now();
  S.gate = new CueGate();
  showScreen('hud');
  $('skipBtn').classList.remove('hidden'); $('pauseBtn').textContent = 'Pause';
  ensureCamera();
  enterSegment(0);
}
function startPractice(move) {
  unlockAudio(); keepAwake();
  S.voiceOn = $('voiceChk').checked;
  S.practice = move; S.running = false; S.plan = []; S.idx = -1; S.gate = new CueGate();
  S.counter = new COUNTERS[MOVES[move].counter]();
  showScreen('hud');
  $('segLabel').textContent = `Practice: ${MOVES[move].name}`; $('segSub').textContent = MOVES[move].setup;
  $('timer').textContent = ''; $('progressBar').style.width = '0';
  $('nextUp').textContent = MOVES[move].view === 'side' ? 'Stand side-on to the phone.' : 'Face the phone or stand side-on.';
  $('reps').textContent = '0'; renderSides(); $('repsBox').style.visibility = 'visible';
  $('skipBtn').classList.add('hidden');
  speak(`Practice ${MOVES[move].short}. Start when you're ready.`, { interrupt: true });
  ensureCamera();
}
async function ensureCamera() {
  try {
    if (!S.stream) { setStatusMsg('Starting camera…'); await startCamera(); }
    await loadModel();
  } catch (e) {
    const msg = e?.name === 'NotAllowedError' ? 'Camera blocked. Settings › Safari › Camera › Allow, then reload. Timer and voice still work.' : `Camera/coach problem: ${e.message || e}. Timer and voice still work.`;
    const warn = $('frameWarn'); warn.textContent = msg; warn.classList.remove('hidden');
    setLoad(msg);
  }
}
function setStatusMsg(t) { $('status').textContent = t; }

function togglePause() {
  if (S.practice) return;
  if (!S.paused) { S.paused = true; S.pausedAt = performance.now(); speechSynthesis?.cancel(); $('pauseBtn').textContent = 'Resume'; $('segSub').dataset.prev = $('segSub').textContent; $('segSub').textContent = 'Paused'; }
  else { S.pausedTotal += performance.now() - S.pausedAt; S.paused = false; $('pauseBtn').textContent = 'Pause'; $('segSub').textContent = $('segSub').dataset.prev || ''; S.lastSecLeft = null; }
}
function endWorkout() {
  if (S.practice) {
    const c = S.counter; const m = S.practice;
    S.results = [{ round: 1, move: m, reps: c.reps, good: S.segGood, left: c.left, right: c.right, cues: { ...S.segCues } }];
  } else finishSegment();
  const totalMin = Math.round((performance.now() - S.startedAt) / 60000);
  S.running = false; S.practice = null; S.counter = null; S.idx = -1;
  speechSynthesis?.cancel();
  speak('Workout complete. Great job today.');
  renderSummary(totalMin);
  showScreen('summary');
}

function renderSummary(totalMin) {
  const moves = [...new Set(S.results.map((r) => r.move))];
  const rounds = [...new Set(S.results.map((r) => r.round))].sort();
  let html = '<table><tr><th>Move</th>' + rounds.map((r) => `<th class="n">R${r}</th>`).join('') + '<th class="n">Total</th></tr>';
  let grand = 0;
  for (const m of moves) {
    const row = rounds.map((r) => S.results.find((x) => x.move === m && x.round === r));
    const tot = row.reduce((a, x) => a + (x?.reps || 0), 0); grand += tot;
    html += `<tr><td>${MOVES[m].short}</td>${row.map((x) => `<td class="n">${x ? x.reps : '–'}</td>`).join('')}<td class="n"><b>${tot}</b></td></tr>`;
  }
  html += '</table>';
  const cueCount = {};
  S.results.forEach((r) => Object.entries(r.cues).forEach(([k, v]) => { cueCount[k] = (cueCount[k] || 0) + v; }));
  const CUE_TXT = { deeper: 'go a little deeper on squats', chest_up: 'keep the chest up', knees_out: 'push the knees out', snap_hips: "snap the hips on swings, don't squat them", stand_tall: 'stand tall at the top of the swing', knee_ankle: 'keep the front knee over the ankle', back_knee: 'drop the back knee lower on lunges', switch: 'alternate legs on lunges', hips_down: 'hips down on climbers', knees_higher: 'drive the knees higher' };
  const top = Object.entries(cueCount).sort((a, b) => b[1] - a[1]).slice(0, 2).map(([k]) => CUE_TXT[k]).filter(Boolean);
  html += `<p class="hint"><b>${grand}</b> counted reps${totalMin ? ` in about ${totalMin} min` : ''}.</p>`;
  if (top.length) html += `<p class="hint">Work on next time: ${top.join('; ')}.</p>`;
  html += '<p class="fine">Rep counts are camera estimates; they can miss reps when you are partly out of frame.</p>';
  $('summaryBody').innerHTML = html;
  S.summaryText = `Form Coach ${new Date().toLocaleDateString()}: ` + moves.map((m) => `${MOVES[m].short} ${rounds.map((r) => S.results.find((x) => x.move === m && x.round === r)?.reps ?? '-').join('/')}`).join(', ') + `. Total ${grand} reps.`;
}

function showScreen(name) {
  $('setup').classList.toggle('hidden', name !== 'setup');
  $('hud').classList.toggle('hidden', name !== 'hud');
  $('summary').classList.toggle('hidden', name !== 'summary');
}

// ---------------- wire up ----------------
for (const [id, w] of Object.entries(WORKOUTS)) $('workoutSel').add(new Option(w.name, id));
function renderPlanInfo() {
  const w = WORKOUTS[$('workoutSel').value]; const short = $('shortChk').checked;
  const segs = buildPlan(w, { short });
  $('planInfo').textContent = `${short ? w.shortRounds : w.rounds} rounds: ${w.moves.map((m) => MOVES[m].short).join(', ')}${w.finisher ? ', ' + MOVES[w.finisher.move].short : ''} · ${w.work}s on / ${w.rest}s off · about ${Math.round(planSeconds(segs) / 60)} min with warm-up and cool-down.`;
}
$('workoutSel').onchange = renderPlanInfo; $('shortChk').onchange = renderPlanInfo; renderPlanInfo();
$('camSel').onchange = async () => { S.facing = $('camSel').value; if (S.stream) await ensureCameraRestart(); };
async function ensureCameraRestart() { try { await startCamera(); S.smoother.reset(); } catch (e) { setLoad('Camera: ' + e.message); } }
$('camBtn').onclick = async () => { unlockAudio(); $('frameCheck').textContent = 'Starting camera…'; await ensureCamera(); if (S.stream) $('frameCheck').textContent = 'Stand where you will work out…'; };
$('startBtn').onclick = startWorkout;
$('pauseBtn').onclick = togglePause;
$('skipBtn').onclick = () => { if (S.running) { speechSynthesis?.cancel(); enterSegment(S.idx + 1); } };
$('stopBtn').onclick = () => { if (S.running || S.practice) endWorkout(); };
$('flipBtn2').onclick = async () => { S.facing = S.facing === 'user' ? 'environment' : 'user'; $('camSel').value = S.facing; await ensureCameraRestart(); };
$('againBtn').onclick = () => showScreen('setup');
$('copyBtn').onclick = async () => { try { await navigator.clipboard.writeText(S.summaryText || ''); $('copyBtn').textContent = 'Copied'; } catch { $('copyBtn').textContent = 'Copy failed'; } };
document.querySelectorAll('.practice button').forEach((b) => (b.onclick = () => startPractice(b.dataset.move)));
requestAnimationFrame(loop);
if (!window.isSecureContext) setLoad('Open this from an https:// link; the camera will not work otherwise.');
// test hook (headless checks only)
window.__formCoachDebug = { S, loadModel, buildPlan };
