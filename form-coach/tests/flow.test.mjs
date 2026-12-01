import test from 'node:test';
import assert from 'node:assert/strict';
import { WORKOUTS, MOVES, buildPlan, planSeconds, DAILY_YOGA } from '../src/workouts.js';
import { scriptFor, CueGate } from '../src/coach.js';
import { COUNTERS, features } from '../src/pose-logic.js';
import { pose } from './synth.mjs';

const w = WORKOUTS['fat-burn'];
test('plan: full = warm-up + 3 rounds (5 work, 4 rest) + 2 round rests + transition + 9 poses', () => {
  const p = buildPlan(w);
  assert.equal(p.filter((s) => s.kind === 'work').length, 15);
  assert.equal(p.filter((s) => s.kind === 'rest').length, 12);
  assert.equal(p.filter((s) => s.kind === 'roundrest').length, 2);
  assert.equal(p.filter((s) => s.kind === 'pose').length, 9);
  assert.deepEqual(p.filter((s) => s.kind === 'work' && s.round === 1).map((s) => s.move), ['swing', 'squat', 'climber', 'lunge', 'highknees']);
  assert.ok(p.filter((s) => s.kind === 'work').every((s) => s.sec === 30));
  assert.ok(p.filter((s) => s.kind === 'pose').every((s) => s.sec === 60));
  assert.equal(p[0].kind, 'warmup'); assert.equal(p[0].sec, 60);
});
test('plan: short = 2 rounds + 2 min cool-down', () => {
  const p = buildPlan(w, { short: true });
  assert.equal(p.filter((s) => s.kind === 'work').length, 10);
  assert.equal(p.filter((s) => s.kind === 'pose').reduce((a, s) => a + s.sec, 0), 120);
});
test('every counted move has a counter', () => {
  for (const m of Object.values(MOVES)) if (m.counter) assert.ok(COUNTERS[m.counter], m.name);
});
test('yoga: 9 DAREBEE poses', () => assert.equal(DAILY_YOGA.length, 9));
test('script: work segment lines', () => {
  const seg = { kind: 'work', sec: 30, move: 'squat' };
  assert.match(scriptFor(seg, 30, MOVES)[0].text, /Squats\. Go!/);
  assert.match(scriptFor(seg, 10, MOVES)[0].text, /10 seconds left, finish strong/);
  assert.deepEqual([3, 2, 1].map((s) => scriptFor(seg, s, MOVES)[0].text), ['3', '2', '1']);
  assert.equal(scriptFor(seg, 20, MOVES).length, 0);
});
test('script: rest says what is next', () => {
  const seg = { kind: 'rest', sec: 30, next: 'squat' };
  assert.match(scriptFor(seg, 30, MOVES)[0].text, /Rest\. Squats next, get set\./);
});
test('script: knee hug swap at 30s', () => {
  const p = buildPlan(w).at(-1);
  assert.match(scriptFor(p, 30, MOVES)[0].text, /Swap sides/);
});
test('cue gate: no nagging', () => {
  const g = new CueGate();
  assert.equal(g.allowCue('deeper', 0), true);
  assert.equal(g.allowCue('chest_up', 1000), false); // too soon after any cue
  assert.equal(g.allowCue('deeper', 5000), false);   // same cue too soon
  assert.equal(g.allowCue('chest_up', 5000), true);
  assert.equal(g.allowCue('deeper', 10000), true);
});
test('counters ignore standing still', () => {
  const stand = pose({ view: 'side', legs: [{ phi: 0, K: 178 }, { phi: 0, K: 178 }] });
  for (const [k, C] of Object.entries(COUNTERS)) {
    const c = new C();
    for (let i = 0; i < 120; i++) c.update(features(stand), i * 33);
    assert.equal(c.reps, 0, k);
  }
});
