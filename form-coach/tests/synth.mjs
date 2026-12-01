// Synthetic MediaPipe-style landmark generator (2D stick figure) for testing counters.
const rad = (d) => (d * Math.PI) / 180;
const L = { torso: 0.26, thigh: 0.21, shin: 0.21, head: 0.1, foot: 0.06, heel: 0.02 };

// spec: { view:'side'|'front', lean, legs:[{phi, K}, {phi, K}], hipX, lateralKnee:[l,r] }
// phi = thigh angle from straight down, forward positive (deg). K = knee interior angle (deg).
export function pose(spec) {
  const { view = 'side', lean = 0, legs, kneeIn = 0, ankleSpread = 0.09 } = spec;
  const hip = { x: 0, y: 0 };
  const fwd = (len, ang) => ({ dx: len * Math.sin(rad(ang)), dy: len * Math.cos(rad(ang)) });
  const sh = { x: hip.x + L.torso * Math.sin(rad(lean)), y: hip.y - L.torso * Math.cos(rad(lean)) };
  const head = { x: sh.x + L.head * Math.sin(rad(lean)), y: sh.y - L.head * Math.cos(rad(lean)) };
  const leg = legs.map(({ phi, K }) => {
    const t = fwd(L.thigh, phi);
    const knee = { x: hip.x + t.dx, y: hip.y + t.dy };
    const sa = phi - (180 - K);
    const s = fwd(L.shin, sa);
    const ank = { x: knee.x + s.dx, y: knee.y + s.dy };
    return { knee, ank };
  });
  const floor = Math.max(...leg.map((l) => l.ank.y));
  const oy = 0.9 - floor, ox = 0.5 - hip.x;
  const pts = new Array(33).fill(null).map(() => ({ x: 0.5, y: 0.5, visibility: 0.3 }));
  const set = (i, p, v = 0.95) => { pts[i] = { x: p.x, y: p.y, z: 0, visibility: v }; };
  if (view === 'side') {
    const vis = [0.95, 0.85];
    set(0, { x: head.x + ox, y: head.y + oy });
    [11, 12].forEach((i, s) => set(i, { x: sh.x + ox + s * 0.01, y: sh.y + oy }, vis[s]));
    [23, 24].forEach((i, s) => set(i, { x: hip.x + ox + s * 0.01, y: hip.y + oy }, vis[s]));
    leg.forEach((l, s) => {
      set(25 + s, { x: l.knee.x + ox, y: l.knee.y + oy }, vis[s]);
      set(27 + s, { x: l.ank.x + ox, y: l.ank.y + oy }, vis[s]);
      set(29 + s, { x: l.ank.x + ox - L.heel, y: l.ank.y + oy + 0.01 }, vis[s]);
      set(31 + s, { x: l.ank.x + ox + L.foot, y: l.ank.y + oy + 0.01 }, vis[s]);
    });
    [13, 14, 15, 16].forEach((i) => set(i, { x: sh.x + ox + 0.05, y: sh.y + oy + 0.12 }, 0.8));
  } else {
    // front view: forward components vanish; lateral spread added. Person's left appears at image right.
    const side = [1, -1];
    set(0, { x: 0.5, y: head.y + oy });
    [11, 12].forEach((i, s) => set(i, { x: 0.5 + side[s] * 0.1, y: sh.y + oy }));
    [23, 24].forEach((i, s) => set(i, { x: 0.5 + side[s] * 0.06, y: hip.y + oy }));
    leg.forEach((l, s) => {
      const kx = 0.5 + side[s] * (0.075 - kneeIn);
      const ax = 0.5 + side[s] * ankleSpread;
      set(25 + s, { x: kx, y: l.knee.y + oy });
      set(27 + s, { x: ax, y: l.ank.y + oy });
      set(29 + s, { x: ax, y: l.ank.y + oy + 0.01 });
      set(31 + s, { x: ax + side[s] * 0.01, y: l.ank.y + oy + 0.02 });
    });
    [13, 14, 15, 16].forEach((i, k) => set(i, { x: 0.5 + (k % 2 ? -1 : 1) * 0.15, y: sh.y + oy + 0.15 }));
  }
  return pts;
}

export const lerp = (a, b, t) => a + (b - a) * t;
// cosine ease 0->1->0 over one rep
export const wave = (t) => (1 - Math.cos(2 * Math.PI * t)) / 2;

let seed = 12345;
const rand = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
export function jitter(pts, amt = 0.004) {
  return pts.map((p) => ({ ...p, x: p.x + (rand() - 0.5) * 2 * amt, y: p.y + (rand() - 0.5) * 2 * amt }));
}

// Run a rep-shaped animation: specAt(u) where u in [0,1] is depth (0 = start pose, 1 = bottom).
export function sequence(reps, specAt, { fps = 30, repSec = 2, holdSec = 0.4, noise = 0 } = {}) {
  const frames = [];
  const n = Math.round(fps * repSec), hold = Math.round(fps * holdSec);
  for (let h = 0; h < hold; h++) frames.push(specAt(0, 0));
  for (let r = 0; r < reps; r++) {
    for (let i = 0; i < n; i++) frames.push(specAt(wave(i / n), r));
    for (let h = 0; h < hold; h++) frames.push(specAt(0, r));
  }
  return frames.map((s) => (noise ? jitter(pose(s), noise) : pose(s)));
}
