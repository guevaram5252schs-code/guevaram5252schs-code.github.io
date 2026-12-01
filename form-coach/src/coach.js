// Coach voice + scripting. speak() is injected so this file stays testable.

// What the coach says at given seconds-left of a segment. Returns array of lines (usually 0 or 1).
export function scriptFor(seg, secLeft, MOVES, ctx = {}) {
  const lines = [];
  const say = (t, opts = {}) => lines.push({ text: t, ...opts });
  const total = seg.sec;
  const atStart = secLeft === total;
  if (seg.kind === 'work') {
    const m = MOVES[seg.move];
    if (atStart) say(`${m.short}. Go!`, { interrupt: true });
    else if (secLeft === 15 && total >= 30) say(ctx.reps > 0 ? `Halfway. ${ctx.reps} so far, keep it going.` : 'Halfway, keep it going.');
    else if (secLeft === 10) say('10 seconds left, finish strong.');
    else if (secLeft === 3) say('3', { interrupt: true });
    else if (secLeft === 2) say('2', { interrupt: true });
    else if (secLeft === 1) say('1', { interrupt: true });
  } else if (seg.kind === 'warmup') {
    if (atStart) say(`Warm-up. ${MOVES[seg.move].setup} One minute.`, { interrupt: true });
    else if (secLeft === 30) say('30 seconds. Loosen up the shoulders.');
    else if (secLeft === 10 && seg.next) say(`10 seconds. ${MOVES[seg.next].short} first. ${MOVES[seg.next].setup}`);
    else if (secLeft <= 3) say(String(secLeft), { interrupt: true });
  } else if (seg.kind === 'rest' || seg.kind === 'roundrest') {
    const next = MOVES[seg.next];
    if (atStart) {
      const head = seg.kind === 'roundrest' ? `Round ${seg.round} done. One minute rest, sip some water.` : 'Rest.';
      say(`${head} ${next.short} next, get set.`, { interrupt: true });
    } else if (seg.kind === 'roundrest' && secLeft === 30) say(`30 seconds. ${next.setup}`);
    else if (secLeft === 10) say(`${next.short} in 10. ${seg.kind === 'rest' ? next.setup : 'Get in position.'}`);
    else if (secLeft <= 3) say(String(secLeft), { interrupt: true });
  } else if (seg.kind === 'transition') {
    if (atStart) say(`Great work, the circuit is done. Get on the floor for the cool-down. First pose: ${seg.nextPose}.`, { interrupt: true });
  } else if (seg.kind === 'pose') {
    if (atStart) say(`Pose ${seg.poseIndex} of ${seg.poseCount}. ${seg.label}. ${seg.cue}`, { interrupt: true });
    else if (seg.swapAt && secLeft === total - seg.swapAt) say('Swap sides.');
    else if (secLeft === 10 && seg.poseIndex < seg.poseCount) say('10 seconds. Breathe slow through the nose.');
  }
  return lines;
}

// Rate limiter for form cues / praise so the coach doesn't nag.
export class CueGate {
  constructor({ minGap = 3500, sameGap = 9000, praiseGap = 6000 } = {}) {
    this.minGap = minGap; this.sameGap = sameGap; this.praiseGap = praiseGap;
    this.lastAny = -1e9; this.last = {}; this.lastPraise = -1e9; this.goodStreak = 0;
  }
  allowCue(key, now) {
    if (now - this.lastAny < this.minGap) return false;
    if (now - (this.last[key] ?? -1e9) < this.sameGap) return false;
    this.lastAny = now; this.last[key] = now; this.goodStreak = 0;
    return true;
  }
  // praise every 2-3 good reps, never on top of a recent cue
  allowPraise(now) {
    this.goodStreak++;
    if (this.goodStreak < 2) return false;
    if (now - this.lastAny < this.minGap || now - this.lastPraise < this.praiseGap) return false;
    this.lastAny = now; this.lastPraise = now; this.goodStreak = 0;
    return true;
  }
  coachSpoke(now) { this.lastAny = now; }
}

export const PRAISE = ['Nice rep.', "That's it.", 'Good. Keep that.', 'Strong.', 'Looking good.'];
