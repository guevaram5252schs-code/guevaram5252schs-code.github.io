// Pure pose math + rep counters. No DOM. Works in the browser and in Node tests.
// Landmarks follow MediaPipe Pose (33 points): {x, y, visibility}, x/y normalized 0..1.

export const LM = {
  NOSE: 0, L_SH: 11, R_SH: 12, L_EL: 13, R_EL: 14, L_WR: 15, R_WR: 16,
  L_HIP: 23, R_HIP: 24, L_KNEE: 25, R_KNEE: 26, L_ANK: 27, R_ANK: 28,
  L_HEEL: 29, R_HEEL: 30, L_FOOT: 31, R_FOOT: 32,
};

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

export function angle(a, b, c) {
  const v1x = a.x - b.x, v1y = a.y - b.y, v2x = c.x - b.x, v2y = c.y - b.y;
  const d = Math.hypot(v1x, v1y) * Math.hypot(v2x, v2y);
  if (!d) return 180;
  return (Math.acos(clamp((v1x * v2x + v1y * v2y) / d, -1, 1)) * 180) / Math.PI;
}

const VIS = 0.5;

// Is the whole body (shoulders to ankles) visible and inside the frame?
export function bodyInFrame(lms, margin = 0.01) {
  if (!lms || lms.length < 33) return { ok: false, missing: ['body'] };
  const groups = { shoulders: [11, 12], hips: [23, 24], knees: [25, 26], ankles: [27, 28] };
  const missing = [];
  for (const [name, [l, r]] of Object.entries(groups)) {
    const good = [l, r].some((i) => {
      const p = lms[i];
      const v = p.visibility ?? 1;
      return v >= VIS && p.x > margin && p.x < 1 - margin && p.y > margin && p.y < 1 - margin;
    });
    if (!good) missing.push(name);
  }
  return { ok: missing.length === 0, missing };
}

// Turn raw landmarks into the handful of numbers the counters use.
export function features(lms, aspect = 1) {
  const P = (i) => ({ x: lms[i].x * aspect, y: lms[i].y, v: lms[i].visibility ?? 1 });
  const sh = [P(11), P(12)], hip = [P(23), P(24)], knee = [P(25), P(26)], ank = [P(27), P(28)];
  const heel = [P(29), P(30)], foot = [P(31), P(32)];
  const sideVis = [0, 1].map((s) => sh[s].v + hip[s].v + knee[s].v + ank[s].v);
  const mid = (a, b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
  const midSh = mid(sh[0], sh[1]), midHip = mid(hip[0], hip[1]);
  const torsoLen = dist(midSh, midHip) || 1e-6;
  const shoulderW = Math.abs(sh[0].x - sh[1].x);
  const view = shoulderW / torsoLen > 0.45 ? 'front' : 'side';
  const kneeA = [0, 1].map((s) => angle(hip[s], knee[s], ank[s]));
  const hipA = [0, 1].map((s) => angle(sh[s], hip[s], knee[s]));
  const lineA = [0, 1].map((s) => angle(sh[s], hip[s], ank[s]));
  const w = sideVis[0] + sideVis[1] || 1;
  const wavg = (arr) => (arr[0] * sideVis[0] + arr[1] * sideVis[1]) / w;
  const best = sideVis[0] >= sideVis[1] ? 0 : 1;
  // torso lean from vertical (0 = upright)
  const lean = (Math.atan2(Math.abs(midSh.x - midHip.x), midHip.y - midSh.y) * 180) / Math.PI;
  const thigh = [0, 1].map((s) => dist(hip[s], knee[s]));
  const shin = [0, 1].map((s) => dist(knee[s], ank[s]));
  return {
    view, best, sideVis, sh, hip, knee, ank, heel, foot,
    kneeA, hipA, lineA, lean, torsoLen, shoulderW, thigh, shin,
    kneeAvg: view === 'front' ? (kneeA[0] + kneeA[1]) / 2 : wavg(kneeA),
    hipAvg: view === 'front' ? (hipA[0] + hipA[1]) / 2 : wavg(hipA),
    hipY: (hip[0].y + hip[1].y) / 2,
    kneeY: (knee[0].y + knee[1].y) / 2,
    floorY: Math.max(ank[0].y, ank[1].y, heel[0].y, heel[1].y),
    kneeW: Math.abs(knee[0].x - knee[1].x),
    ankW: Math.abs(ank[0].x - ank[1].x),
  };
}

// Slow-decaying max, used to learn standing limb lengths (2D lengths shrink when a limb points at the camera).
class RefMax {
  constructor(decay = 0.998) { this.v = 0; this.decay = decay; }
  push(x) { this.v = Math.max(this.v * this.decay, x); return this.v; }
}

const ev = {
  rep: (extra = {}) => ({ type: 'rep', good: true, ...extra }),
  cue: (key, text) => ({ type: 'cue', key, text }),
};

// ---------- Squat ----------
// Depth = (kneeY - hipY) / standing thigh length: ~1 standing, ~0 at parallel. Works side or front view.
export class SquatCounter {
  constructor() { this.reps = 0; this.state = 'up'; this.thighRef = new RefMax(); this.torsoRef = new RefMax(); this.reset(); }
  reset() { this.minD = 9; this.maxLean = 0; this.minTorso = 9; this.minKneeRatio = 9; }
  update(f) {
    const out = [];
    const thighRef = this.thighRef.push((f.thigh[0] + f.thigh[1]) / 2);
    const torsoRef = this.torsoRef.push(f.torsoLen);
    const d = (f.kneeY - f.hipY) / (thighRef || 1);
    if (this.state === 'up') {
      if (d < 0.75) { this.state = 'down'; this.reset(); }
    }
    if (this.state === 'down') {
      this.minD = Math.min(this.minD, d);
      this.maxLean = Math.max(this.maxLean, f.lean);
      this.minTorso = Math.min(this.minTorso, f.torsoLen / (torsoRef || 1));
      if (f.view === 'front' && f.ankW > 0.5 * f.shoulderW && d < 0.55) {
        this.minKneeRatio = Math.min(this.minKneeRatio, f.kneeW / (f.ankW || 1));
      }
      if (d > 0.85) {
        this.state = 'up';
        const chestDrop = f.view === 'side' ? this.maxLean > 55 : this.minTorso < 0.7;
        const caved = this.minKneeRatio < 0.8;
        if (this.minD < 0.55) {
          this.reps++;
          const deepEnough = this.minD <= 0.35;
          const good = deepEnough && !chestDrop && !caved;
          out.push(ev.rep({ good }));
          if (caved) out.push(ev.cue('knees_out', 'Knees out'));
          else if (chestDrop) out.push(ev.cue('chest_up', 'Chest up'));
          else if (!deepEnough) out.push(ev.cue('deeper', 'A little deeper'));
        } else {
          out.push(ev.cue('deeper', 'A little deeper'));
        }
      }
    }
    return out;
  }
}

// ---------- Reverse lunge ----------
// Down when either knee bends past ~115 degrees. Front leg = the leg whose knee stays higher.
export class LungeCounter {
  constructor() { this.reps = 0; this.left = 0; this.right = 0; this.lastSide = null; this.state = 'up'; this.legRef = new RefMax(); this.reset(); }
  reset() { this.minFront = 180; this.frontSide = null; this.minGap = 9; this.maxOver = -9; this.samples = 0; this.frontVotes = [0, 0]; this.maxSplit = 0; }
  update(f) {
    const out = [];
    const legRef = this.legRef.push(Math.max(f.thigh[0] + f.shin[0], f.thigh[1] + f.shin[1]));
    const minKnee = Math.min(f.kneeA[0], f.kneeA[1]);
    if (this.state === 'up' && minKnee < 130) { this.state = 'down'; this.reset(); }
    if (this.state === 'down') {
      // front leg: knee higher (smaller y)
      const front = f.knee[0].y < f.knee[1].y ? 0 : 1;
      const back = 1 - front;
      if (minKnee < 135) this.frontVotes[front]++;
      this.minFront = Math.min(this.minFront, f.kneeA[front]);
      // a lunge is split-stance: back knee clearly lower than the front knee (a squat keeps them level)
      this.maxSplit = Math.max(this.maxSplit, Math.abs(f.knee[0].y - f.knee[1].y) / (legRef || 1));
      const gap = (f.floorY - f.knee[back].y) / (legRef || 1);
      this.minGap = Math.min(this.minGap, gap);
      if (f.view === 'side') {
        const dir = Math.sign(f.foot[front].x - f.heel[front].x) || 1;
        const over = ((f.knee[front].x - f.ank[front].x) * dir) / (f.shin[front] || 1);
        if (minKnee < 120) this.maxOver = Math.max(this.maxOver, over);
      }
      if (f.kneeA[0] > 155 && f.kneeA[1] > 155) {
        this.state = 'up';
        if (this.minFront < 125 && this.maxSplit > 0.15) {
          const side = this.frontVotes[0] >= this.frontVotes[1] ? 'left' : 'right';
          this.reps++; this[side]++;
          const kneeOver = this.maxOver > 0.45;
          const shallow = this.minGap > 0.22;
          const sameSide = this.lastSide === side;
          this.lastSide = side;
          out.push(ev.rep({ side, good: !kneeOver && !shallow }));
          if (kneeOver) out.push(ev.cue('knee_ankle', 'Front knee over ankle'));
          else if (shallow) out.push(ev.cue('back_knee', 'Back knee toward the floor'));
          else if (sameSide) out.push(ev.cue('switch', 'Switch legs'));
        } else if (this.maxSplit > 0.08) {
          out.push(ev.cue('back_knee', 'Back knee toward the floor'));
        }
      }
    }
    return out;
  }
}

// ---------- Kettlebell two-hand swing ----------
// Hip hinge (hip angle < 125) to standing lockout (hip > 160, knees > 155).
export class SwingCounter {
  constructor() { this.reps = 0; this.state = 'top'; this.torsoRef = new RefMax(); this.reset(); }
  reset() { this.minKnee = 180; this.minHip = 180; this.peak = 0; this.rising = false; }
  hipMetric(f) {
    const torsoRef = this.torsoRef.push(f.torsoLen);
    if (f.view === 'side') return f.hipA[f.best];
    // front view: hinge shows up as a shorter torso. Map torso ratio 0.95 -> 180, 0.4 -> 90.
    const r = f.torsoLen / (torsoRef || 1);
    return 90 + 90 * clamp((r - 0.4) / 0.55, 0, 1);
  }
  update(f) {
    const out = [];
    const hip = this.hipMetric(f);
    const knee = f.view === 'side' ? f.kneeA[f.best] : f.kneeAvg;
    if (this.state === 'top') {
      if (hip < 125) { this.state = 'hinge'; this.reset(); }
      return out;
    }
    // hinge phase
    this.minKnee = Math.min(this.minKnee, knee);
    this.minHip = Math.min(this.minHip, hip);
    if (hip > this.minHip + 15) this.rising = true;
    if (this.rising) this.peak = Math.max(this.peak, hip);
    if (hip > 160 && knee > 150) {
      this.state = 'top';
      this.reps++;
      const squatted = this.minKnee < 120;
      out.push(ev.rep({ good: !squatted }));
      if (squatted) out.push(ev.cue('snap_hips', "Snap the hips, don't squat it"));
      return out;
    }
    // came back down without locking out
    if (this.rising && this.peak > 138 && hip < this.peak - 25 && hip < 128) {
      out.push(ev.cue('stand_tall', 'Stand tall at the top'));
      this.reset();
    }
    return out;
  }
}

// ---------- Mountain climbers (hands on couch) ----------
// Each knee drive (that leg's hip angle < 110, then back > 145) is one rep.
export class ClimberCounter {
  constructor() { this.reps = 0; this.up = [false, false]; this.badSince = null; this.lastT = 0; }
  update(f, t = 0) {
    const out = [];
    if (f.lean < 30) { this.badSince = null; return out; } // standing, not in plank
    for (const s of [0, 1]) {
      const a = f.hipA[s];
      if (!this.up[s] && a < 110) this.up[s] = true;
      else if (this.up[s] && a > 145) { this.up[s] = false; this.reps++; out.push(ev.rep({ side: s ? 'right' : 'left' })); }
    }
    // plank leg = straighter leg; body line shoulder-hip-ankle should be near straight
    const plank = f.hipA[0] > f.hipA[1] ? 0 : 1;
    const line = f.lineA[plank];
    if (line < 150) {
      if (this.badSince == null) this.badSince = t;
      if (t - this.badSince > 800) { out.push(ev.cue('hips_down', 'Hips down, flat back')); this.badSince = t; }
    } else this.badSince = null;
    return out;
  }
}

// ---------- High knees ----------
// Lift = (hipY - kneeY) / standing thigh: ~-1 standing, ~0 knee at hip height.
export class HighKneesCounter {
  constructor() { this.reps = 0; this.up = [false, false]; this.peak = [-9, -9]; this.thighRef = new RefMax(); this.low = 0; }
  update(f) {
    const out = [];
    const ref = this.thighRef.push(Math.max(f.thigh[0], f.thigh[1])) || 1;
    const lifts = [0, 1].map((s) => (f.hip[s].y - f.knee[s].y) / ref);
    for (const s of [0, 1]) {
      const lift = lifts[s];
      const otherDown = lifts[1 - s] < -0.7; // one knee at a time (a squat lifts both)
      if (otherDown) this.peak[s] = Math.max(this.peak[s], lift);
      if (!this.up[s] && lift > -0.4 && otherDown) { this.up[s] = true; }
      else if (this.up[s] && lift < -0.75) {
        this.up[s] = false; this.reps++; this.peak[s] = -9;
        out.push(ev.rep({ side: s ? 'right' : 'left' }));
      } else if (!this.up[s] && lift < -0.8 && this.peak[s] > -0.68 && this.peak[s] <= -0.4) {
        this.peak[s] = -9; this.low++;
        out.push(ev.cue('knees_higher', 'Knees higher'));
      } else if (!this.up[s] && lift < -0.8) this.peak[s] = -9;
    }
    return out;
  }
}

export const COUNTERS = {
  squat: SquatCounter,
  lunge: LungeCounter,
  swing: SwingCounter,
  climber: ClimberCounter,
  highknees: HighKneesCounter,
};

// Per-landmark exponential smoothing to calm jitter before counting.
export class LandmarkSmoother {
  constructor(alpha = 0.5) { this.alpha = alpha; this.prev = null; }
  push(lms) {
    if (!this.prev || this.prev.length !== lms.length) { this.prev = lms.map((p) => ({ ...p })); return this.prev; }
    const a = this.alpha;
    this.prev = lms.map((p, i) => ({
      x: a * p.x + (1 - a) * this.prev[i].x,
      y: a * p.y + (1 - a) * this.prev[i].y,
      z: p.z,
      visibility: p.visibility,
    }));
    return this.prev;
  }
  reset() { this.prev = null; }
}
