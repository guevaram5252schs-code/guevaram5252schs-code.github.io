import test from 'node:test';
import assert from 'node:assert/strict';
import { features, COUNTERS, bodyInFrame, LandmarkSmoother } from '../src/pose-logic.js';
import { pose, sequence, lerp } from './synth.mjs';

function run(kind, frames, { smooth = false } = {}) {
  const c = new COUNTERS[kind]();
  const sm = new LandmarkSmoother(0.5);
  const events = [];
  frames.forEach((lms, i) => {
    const l = smooth ? sm.push(lms) : lms;
    for (const e of c.update(features(l, 1), i * 33)) events.push(e);
  });
  const cues = events.filter((e) => e.type === 'cue').map((e) => e.key);
  const reps = events.filter((e) => e.type === 'rep');
  return { c, events, cues, reps };
}

const standLegs = [{ phi: 0, K: 178 }, { phi: 0, K: 178 }];

// ---- squat ----
const squatSpec = (o = {}) => (u) => ({
  view: o.view || 'side', lean: lerp(5, o.lean ?? 40, u), kneeIn: (o.kneeIn ?? 0) * u,
  legs: [0, 1].map(() => ({ phi: lerp(0, o.phi ?? 85, u), K: lerp(178, o.K ?? 85, u) })),
});

test('squat: 5 good side-view reps -> 5 reps, no cues', () => {
  const r = run('squat', sequence(5, squatSpec()));
  assert.equal(r.c.reps, 5);
  assert.ok(r.reps.every((e) => e.good));
  assert.deepEqual(r.cues, []);
});
test('squat: works with jitter + smoothing', () => {
  const r = run('squat', sequence(8, squatSpec(), { noise: 0.006 }), { smooth: true });
  assert.equal(r.c.reps, 8);
});
test('squat: half squats -> "a little deeper"', () => {
  const r = run('squat', sequence(3, squatSpec({ phi: 55, K: 115 })));
  assert.ok(r.cues.includes('deeper'), JSON.stringify(r.cues));
  assert.ok(r.reps.every((e) => !e.good));
});
test('squat: quarter squats are not counted', () => {
  const r = run('squat', sequence(3, squatSpec({ phi: 30, K: 145 })));
  assert.equal(r.c.reps, 0);
});
test('squat: big forward lean -> "chest up"', () => {
  const r = run('squat', sequence(3, squatSpec({ lean: 68 })));
  assert.equal(r.c.reps, 3);
  assert.ok(r.cues.includes('chest_up'));
});
test('squat: front view good reps counted, no knee cue', () => {
  const r = run('squat', sequence(4, squatSpec({ view: 'front' })));
  assert.equal(r.c.reps, 4);
  assert.ok(!r.cues.includes('knees_out'), JSON.stringify(r.cues));
});
test('squat: front view knees caving -> "knees out"', () => {
  const r = run('squat', sequence(3, squatSpec({ view: 'front', kneeIn: 0.05 })));
  assert.ok(r.cues.includes('knees_out'));
});

// ---- lunge ----
// front leg: thigh forward ~80, knee 90. back leg: thigh back -20, knee 90 => back knee near floor.
const lungeSpec = (o = {}) => (u, rep) => {
  const frontIdx = rep % 2; // alternate legs
  const legs = [null, null];
  legs[frontIdx] = { phi: lerp(0, o.fphi ?? 80, u), K: lerp(178, o.fK ?? 92, u) };
  legs[1 - frontIdx] = { phi: lerp(0, o.bphi ?? -25, u), K: lerp(178, o.bK ?? 88, u) };
  return { view: 'side', lean: 8, legs };
};
test('lunge: 6 alternating reps -> 3 left / 3 right, no cues', () => {
  const r = run('lunge', sequence(6, lungeSpec()));
  assert.equal(r.c.reps, 6);
  assert.equal(r.c.left, 3);
  assert.equal(r.c.right, 3);
  assert.deepEqual(r.cues, []);
});
test('lunge: shallow back knee -> "back knee toward the floor"', () => {
  const r = run('lunge', sequence(2, lungeSpec({ fphi: 55, fK: 118, bphi: -15, bK: 140 })));
  assert.ok(r.cues.includes('back_knee'), JSON.stringify(r.cues));
});
test('lunge: front knee shoots past toes -> "front knee over ankle"', () => {
  // thigh forward and down, shin tilted well forward
  const r = run('lunge', sequence(2, lungeSpec({ fphi: 70, fK: 75 })));
  assert.ok(r.cues.includes('knee_ankle'), JSON.stringify(r.cues));
});
test('lunge: same leg twice -> "switch legs"', () => {
  const r = run('lunge', sequence(2, (u) => lungeSpec()(u, 0)));
  assert.equal(r.c.reps, 2);
  assert.ok(r.cues.includes('switch'));
});

// ---- swing ----
// hinge: lean 70, thigh 10 forward, knee 150 (soft). top: lean 0, straight.
const swingSpec = (o = {}) => (u) => ({
  view: 'side', lean: lerp(2, o.lean ?? 72, u),
  legs: [0, 1].map(() => ({ phi: lerp(0, o.phi ?? 12, u), K: lerp(178, o.K ?? 150, u) })),
});
test('swing: 8 good hinge swings -> 8 reps, no cues', () => {
  const r = run('swing', sequence(8, swingSpec(), { repSec: 1.4, holdSec: 0.15 }));
  assert.equal(r.c.reps, 8);
  assert.deepEqual(r.cues, []);
});
test('swing: squatting the swing -> "snap the hips"', () => {
  const r = run('swing', sequence(3, swingSpec({ lean: 40, phi: 55, K: 95 })));
  assert.ok(r.cues.includes('snap_hips'));
});
test('swing: never locking out -> "stand tall at the top"', () => {
  // oscillate between hinge (lean 72) and half-up (lean 30), never standing tall
  const frames = [];
  const base = swingSpec();
  for (let i = 0; i < 10; i++) frames.push(base(1));
  for (let r = 0; r < 4; r++) for (let i = 0; i < 40; i++) {
    frames.push(base(0.725 + 0.275 * Math.cos((2 * Math.PI * i) / 40))); // hinge <-> half-up, never tall
  }
  const r = run('swing', frames.map((s) => pose(s)));
  assert.ok(r.cues.includes('stand_tall'), JSON.stringify(r.cues) + ' reps ' + r.c.reps);
});

// ---- mountain climbers ----
const climberFrames = (drives, { pike = 0 } = {}) => {
  const lean = 65, out = [];
  const plankPhi = -lean + pike; // pike >0 bends hips
  const at = (s, u) => {
    const legs = [{ phi: plankPhi, K: 175 }, { phi: plankPhi, K: 175 }];
    legs[s] = { phi: lerp(plankPhi, 180 - 75 - lean, u), K: lerp(175, 80, u) };
    return { view: 'side', lean, legs };
  };
  for (let i = 0; i < 10; i++) out.push(pose(at(0, 0)));
  for (let d = 0; d < drives; d++) for (let i = 0; i < 18; i++) out.push(pose(at(d % 2, Math.sin(Math.PI * i / 18))));
  for (let i = 0; i < 10; i++) out.push(pose(at(0, 0)));
  return out;
};
test('climbers: 10 alternating knee drives -> 10 reps, no cue', () => {
  const r = run('climber', climberFrames(10));
  assert.equal(r.c.reps, 10);
  assert.deepEqual(r.cues, []);
});
test('climbers: hips piked up -> "hips down, flat back"', () => {
  const r = run('climber', climberFrames(10, { pike: 45 }));
  assert.ok(r.cues.includes('hips_down'));
});

// ---- high knees ----
const hkFrames = (steps, peakPhi = 90) => {
  const out = [];
  const at = (s, u) => {
    const legs = [{ phi: 0, K: 178 }, { phi: 0, K: 178 }];
    legs[s] = { phi: lerp(0, peakPhi, u), K: lerp(178, 80, u) };
    return { view: 'front', lean: 3, legs };
  };
  for (let i = 0; i < 6; i++) out.push(pose(at(0, 0)));
  for (let d = 0; d < steps; d++) for (let i = 0; i < 12; i++) out.push(pose(at(d % 2, Math.sin(Math.PI * i / 12))));
  for (let i = 0; i < 6; i++) out.push(pose(at(0, 0)));
  return out;
};
test('high knees: 20 knee lifts -> 20 reps', () => {
  const r = run('highknees', hkFrames(20));
  assert.equal(r.c.reps, 20);
  assert.ok(!r.cues.includes('knees_higher'));
});
test('high knees: low lifts -> "knees higher"', () => {
  const r = run('highknees', hkFrames(6, 50));
  assert.ok(r.cues.includes('knees_higher'), JSON.stringify(r.cues));
  assert.equal(r.c.reps, 0);
});

// ---- body check ----
test('body check: full body visible -> ok', () => {
  assert.equal(bodyInFrame(pose({ view: 'side', legs: standLegs })).ok, true);
});
test('body check: feet cut off -> warns ankles', () => {
  const p = pose({ view: 'side', legs: standLegs }).map((q, i) => (i >= 25 ? { ...q, y: q.y + 0.2 } : q));
  const r = bodyInFrame(p);
  assert.equal(r.ok, false);
  assert.ok(r.missing.includes('ankles'));
});
test('body check: low visibility -> warns', () => {
  const p = pose({ view: 'side', legs: standLegs }).map((q) => ({ ...q, visibility: 0.2 }));
  assert.equal(bodyInFrame(p).ok, false);
});

test('squats are not counted as lunges, high knees or climbers', () => {
  for (const view of ['side', 'front']) {
    const frames = sequence(5, squatSpec({ view }));
    for (const k of ['lunge', 'highknees', 'climber']) assert.equal(run(k, frames).c.reps, 0, `${k} ${view}`);
  }
});
