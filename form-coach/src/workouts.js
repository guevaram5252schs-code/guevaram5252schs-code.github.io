// Workouts as data. Add another day by adding an entry to WORKOUTS.
// move ids with a camera rep counter: swing, squat, climber, lunge, highknees (see pose-logic.js COUNTERS).

export const MOVES = {
  march:     { name: 'Warm-up march', short: 'March', counter: null,
               setup: 'March in place or do jumping jacks. Easy pace.' },
  swing:     { name: 'Kettlebell swing', short: 'Swings', counter: 'swing', view: 'side',
               setup: 'Bell a foot in front of you. Hike it back, snap the hips, stand tall.' },
  squat:     { name: 'Bodyweight squat', short: 'Squats', counter: 'squat', view: 'either',
               setup: 'Feet shoulder width. Sit back and down, chest up.' },
  climber:   { name: 'Mountain climbers', short: 'Mountain climbers', counter: 'climber', view: 'side',
               setup: 'Hands on the couch, body in one straight line. Drive the knees.' },
  lunge:     { name: 'Alternating reverse lunge', short: 'Reverse lunges', counter: 'lunge', view: 'side',
               setup: 'Step back, drop the back knee toward the floor, switch legs.' },
  highknees: { name: 'High knees', short: 'High knees', counter: 'highknees', view: 'either',
               setup: 'Fast feet. Knees up to hip height, or a fast march.' },
};

// DAREBEE Daily Yoga (darebee.com/workouts/daily-yoga-workout.html): 9 poses x 60 sec.
export const DAILY_YOGA = [
  { name: 'Plank', cue: 'Straight arms, hands under shoulders. Squeeze the glutes, one line head to heels.' },
  { name: 'Low lunge, right leg forward', cue: 'Hands on the floor. Front knee over the ankle, let the hips sink.' },
  { name: 'Low lunge, left leg forward', cue: 'Other leg now. Front knee over the ankle, hips sink.' },
  { name: 'Cat', cue: 'On hands and knees. Press the floor away and round the back, head hanging.' },
  { name: 'Cow', cue: 'Let the belly soften toward the floor, lift the chest and gaze.' },
  { name: 'Cobra', cue: 'Hips down, press the hands into the floor, shoulders away from the ears.' },
  { name: "Child's pose", cue: 'Sit the hips back on the heels, arms forward, forehead down. Rest.' },
  { name: 'Bridge', cue: 'Feet close to the hips. Press up until straight from shoulders to knees.' },
  { name: 'Knee hug', cue: 'Hug one knee in, let the other leg float. Swap sides halfway.', swapAt: 30 },
];

export const WORKOUTS = {
  'fat-burn': {
    name: 'Fat-Burn Circuit',
    warmup: { move: 'march', sec: 60 },
    rounds: 3, shortRounds: 2,
    work: 30, rest: 30, roundRest: 60,
    moves: ['swing', 'squat', 'climber', 'lunge'],
    finisher: { move: 'highknees', sec: 30 },
    cooldown: {
      name: 'DAREBEE Daily Yoga', sec: 60, poses: DAILY_YOGA,
      // Short mode: a 2 minute cool-down.
      short: { sec: 30, pick: ["Child's pose", 'Low lunge, right leg forward', 'Low lunge, left leg forward', 'Knee hug'] },
    },
  },
};

// Turn a workout into a flat list of timed segments.
// Segment: { kind: 'warmup'|'work'|'rest'|'roundrest'|'transition'|'pose', sec, move?, round?, label, next? }
export function buildPlan(w, { short = false } = {}) {
  const segs = [];
  const rounds = short ? w.shortRounds ?? w.rounds : w.rounds;
  if (w.warmup) segs.push({ kind: 'warmup', sec: w.warmup.sec, move: w.warmup.move, label: MOVES[w.warmup.move].name, next: w.moves[0] });
  for (let r = 1; r <= rounds; r++) {
    const list = [...w.moves.map((m) => ({ move: m, sec: w.work })), ...(w.finisher ? [{ move: w.finisher.move, sec: w.finisher.sec }] : [])];
    list.forEach((item, i) => {
      segs.push({ kind: 'work', sec: item.sec, move: item.move, round: r, label: MOVES[item.move].name });
      const last = i === list.length - 1;
      if (!last) segs.push({ kind: 'rest', sec: w.rest, round: r, label: 'Rest', next: list[i + 1].move });
    });
    if (r < rounds) segs.push({ kind: 'roundrest', sec: w.roundRest, round: r, label: `Round ${r} done. Rest`, next: list[0].move });
  }
  if (w.cooldown) {
    const c = w.cooldown;
    let poses = c.poses.map((p) => ({ ...p, sec: c.sec }));
    if (short && c.short) poses = c.short.pick.map((n) => ({ ...c.poses.find((p) => p.name === n), sec: c.short.sec }));
    segs.push({ kind: 'transition', sec: 15, label: 'Get on the floor for the cool-down', nextPose: poses[0].name });
    poses.forEach((p, i) => segs.push({
      kind: 'pose', sec: p.sec, label: p.name, cue: p.cue, poseIndex: i + 1, poseCount: poses.length,
      swapAt: p.swapAt && p.sec >= 60 ? p.swapAt : p.swapAt ? Math.round(p.sec / 2) : null,
    }));
  }
  return segs;
}

export const planSeconds = (segs) => segs.reduce((a, s) => a + s.sec, 0);
