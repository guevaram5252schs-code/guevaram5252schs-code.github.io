/* Saige's Squishy ASMR Touch Game.
   Privacy: no camera, no microphone, no recording, no tracking. The only network
   requests are same-origin files (sounds.json) and, only when "Send Idea" is tapped,
   one POST of the typed idea text to the ideas store. */
(function () {
  "use strict";

  // ---------------------------------------------------------------- helpers
  const TAU = Math.PI * 2;
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const lerp = (a, b, t) => a + (b - a) * t;
  const rand = (a, b) => a + Math.random() * (b - a);
  const easeOutBack = (t) => { const c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2); };
  const $ = (id) => document.getElementById(id);

  const canvas = $("game");
  const ctx = canvas.getContext("2d");
  const stage = canvas.parentElement;
  let W = 300, H = 300, DPR = 1;

  function resize() {
    const r = stage.getBoundingClientRect();
    W = Math.max(100, Math.floor(r.width));
    H = Math.max(100, Math.floor(r.height));
    DPR = Math.min(window.devicePixelRatio || 1, 3);
    canvas.width = Math.round(W * DPR);
    canvas.height = Math.round(H * DPR);
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    for (const m of Object.values(modes)) if (m.resize) m.resize();
  }

  // ---------------------------------------------------------------- sound
  const Sound = {
    ac: null, master: null, buffers: { mochi: [], slime: [], pop: [], plush: [] },
    enabled: true, loaded: false, decoded: 0, failed: 0, plays: 0, lastKind: null,
    init() {
      if (this.ac) { if (this.ac.state === "suspended") this.ac.resume().catch(() => {}); return; }
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      try {
        this.ac = new AC();
        this.master = this.ac.createGain();
        this.master.gain.value = 0.55; // gentle volume
        const comp = this.ac.createDynamicsCompressor();
        comp.threshold.value = -12; comp.ratio.value = 4;
        this.master.connect(comp); comp.connect(this.ac.destination);
        if (this.ac.state === "suspended") this.ac.resume().catch(() => {});
        // silent tick helps unlock on iOS
        const b = this.ac.createBuffer(1, 1, 22050);
        const s = this.ac.createBufferSource(); s.buffer = b; s.connect(this.master); s.start(0);
        this.load();
      } catch (e) { this.ac = null; }
    },
    async load() {
      try {
        const res = await fetch("sounds.json", { cache: "force-cache" });
        const data = await res.json();
        for (const kind of Object.keys(this.buffers)) {
          const list = Array.isArray(data[kind]) ? data[kind] : [];
          for (const b64 of list) {
            try {
              const bin = atob(b64);
              const bytes = new Uint8Array(bin.length);
              for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
              const buf = await this.ac.decodeAudioData(bytes.buffer);
              this.buffers[kind].push(buf);
              this.decoded++;
            } catch (e) { this.failed++; }
          }
        }
      } catch (e) { /* fallback synth will be used */ }
      this.loaded = true;
    },
    play(kind, opts) {
      if (!this.enabled || !this.ac) return;
      opts = opts || {};
      this.plays++; this.lastKind = kind;
      const list = this.buffers[kind] || [];
      const t = this.ac.currentTime;
      if (list.length) {
        const buf = list[(Math.random() * list.length) | 0];
        const src = this.ac.createBufferSource();
        src.buffer = buf;
        src.playbackRate.value = rand(0.92, 1.10) * (opts.rate || 1);
        const g = this.ac.createGain();
        g.gain.value = (opts.vol == null ? 1 : opts.vol) * (kind === "pop" ? 0.8 : 0.9);
        src.connect(g); g.connect(this.master);
        src.start(t);
        if (kind === "plush" && opts.chime) this.chime(t + 0.05);
      } else {
        this.synth(kind, t, opts);
      }
    },
    chime(t) {
      const notes = [1318.5, 1568, 1760, 2093];
      const f = notes[(Math.random() * notes.length) | 0];
      const o = this.ac.createOscillator(); o.type = "sine"; o.frequency.value = f;
      const g = this.ac.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.05, t + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.45);
      o.connect(g); g.connect(this.master); o.start(t); o.stop(t + 0.5);
    },
    // Synthesized fallback if the real clips cannot be decoded.
    synth(kind, t, opts) {
      const ac = this.ac;
      if (kind === "pop") {
        const o = ac.createOscillator(); o.type = "sine";
        const f = rand(520, 760) * (opts.rate || 1);
        o.frequency.setValueAtTime(f * 1.6, t);
        o.frequency.exponentialRampToValueAtTime(f * 0.55, t + 0.07);
        const g = ac.createGain();
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(0.35, t + 0.004);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.11);
        o.connect(g); g.connect(this.master); o.start(t); o.stop(t + 0.13);
      } else if (kind === "plush") {
        const len = Math.floor(ac.sampleRate * 0.35);
        const b = ac.createBuffer(1, len, ac.sampleRate);
        const d = b.getChannelData(0);
        for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
        const s = ac.createBufferSource(); s.buffer = b;
        const flt = ac.createBiquadFilter(); flt.type = "lowpass"; flt.frequency.value = 900;
        const g = ac.createGain(); g.gain.value = 0.25;
        s.connect(flt); flt.connect(g); g.connect(this.master); s.start(t);
        if (opts.chime) this.chime(t + 0.05);
      } else {
        const o = ac.createOscillator(); o.type = "sine";
        const f = (kind === "slime" ? rand(150, 210) : rand(200, 280)) * (opts.rate || 1);
        o.frequency.setValueAtTime(f * 0.7, t);
        o.frequency.exponentialRampToValueAtTime(f * 1.5, t + 0.08);
        o.frequency.exponentialRampToValueAtTime(f * 0.8, t + 0.3);
        const flt = ac.createBiquadFilter(); flt.type = "lowpass";
        flt.frequency.setValueAtTime(400, t); flt.frequency.exponentialRampToValueAtTime(1400, t + 0.1); flt.frequency.exponentialRampToValueAtTime(300, t + 0.32);
        const g = ac.createGain();
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(0.3, t + 0.02);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.34);
        o.connect(flt); flt.connect(g); g.connect(this.master); o.start(t); o.stop(t + 0.36);
      }
    },
    setEnabled(on) {
      this.enabled = on;
      try { localStorage.setItem("squishyAsmr.sound", on ? "1" : "0"); } catch (e) {}
      const b = $("soundBtn");
      b.textContent = on ? "🔊 Sound On" : "🔇 Sound Off";
      b.setAttribute("aria-pressed", on ? "true" : "false");
    }
  };
  try { if (localStorage.getItem("squishyAsmr.sound") === "0") Sound.enabled = false; } catch (e) {}

  // ---------------------------------------------------------------- particles
  const particles = [];
  const CONFETTI = ["#ff8fc7", "#ffd166", "#7ee0b8", "#8fc9ff", "#c3a6ff", "#ff9f7a", "#ffffff"];
  function burst(x, y, n, colors, opts) {
    opts = opts || {};
    for (let i = 0; i < n; i++) {
      const a = rand(0, TAU), sp = rand(opts.sp0 || 60, opts.sp1 || 260);
      particles.push({
        x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - (opts.up || 40),
        life: 0, max: rand(0.5, opts.max || 0.9), size: rand(3, opts.size || 7),
        color: colors[(Math.random() * colors.length) | 0], shape: opts.shape || "confetti",
        rot: rand(0, TAU), vr: rand(-8, 8), g: opts.g == null ? 420 : opts.g
      });
    }
  }
  function ring(x, y, color, r1, dur) { particles.push({ ring: true, x, y, color, r0: 4, r1, life: 0, max: dur || 0.45 }); }
  function sparkle(x, y, color) {
    particles.push({ x, y, vx: rand(-20, 20), vy: rand(-40, -5), life: 0, max: rand(0.6, 1.2), size: rand(3, 8),
      color: color || "#fff7c2", shape: "star", rot: rand(0, TAU), vr: rand(-3, 3), g: -10 });
  }
  function updateParticles(dt) {
    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.life += dt;
      if (p.life >= p.max) { particles.splice(i, 1); continue; }
      if (!p.ring) { p.vy += p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.rot += p.vr * dt; }
    }
    if (particles.length > 600) particles.splice(0, particles.length - 600);
  }
  function drawStar(c, x, y, r, rot) {
    c.beginPath();
    for (let i = 0; i < 8; i++) {
      const rr = i % 2 ? r * 0.42 : r, a = rot + (i * Math.PI) / 4;
      c.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
    }
    c.closePath();
  }
  function drawParticles(c) {
    for (const p of particles) {
      const k = 1 - p.life / p.max;
      c.save();
      c.globalAlpha = clamp(k * 1.3, 0, 1);
      if (p.ring) {
        const rr = lerp(p.r0, p.r1, 1 - Math.pow(1 - p.life / p.max, 2));
        c.strokeStyle = p.color; c.lineWidth = 2 + 5 * k;
        c.beginPath(); c.arc(p.x, p.y, rr, 0, TAU); c.stroke();
      } else if (p.shape === "star") {
        c.fillStyle = p.color; drawStar(c, p.x, p.y, p.size * (0.5 + k * 0.5), p.rot); c.fill();
      } else {
        c.translate(p.x, p.y); c.rotate(p.rot); c.fillStyle = p.color;
        c.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2);
      }
      c.restore();
    }
  }

  // ---------------------------------------------------------------- MOCHI BLOB
  const MOCHI_COLORS = {
    peach:      { base: "#ffc3a0", dark: "#f29a72", light: "#ffe3d2" },
    mint:       { base: "#a8ecd0", dark: "#6fcfaa", light: "#dcfaee" },
    lavender:   { base: "#cdb8ff", dark: "#a48bea", light: "#ece4ff" },
    strawberry: { base: "#ff9fbe", dark: "#f06f99", light: "#ffd9e6" },
    sky:        { base: "#a9dcff", dark: "#6fb8ee", light: "#e0f3ff" }
  };
  const M = 56;
  const mochi = {
    N: M, R: 100, cx: 0, cy: 0, off: new Float32Array(M), vel: new Float32Array(M),
    color: "peach", pointers: new Map(),
    sx: 1, vsx: 0, sy: 1, vsy: 0, rot: 0, vrot: 0, px: 0, vpx: 0, py: 0, vpy: 0,
    blink: 0, nextBlink: 2, happy: 0, lookX: 0, lookY: 0, lookTX: 0, lookTY: 0, idle: 0,
    lastSound: 0, squishAmt: 0,
    resize() {
      this.R = Math.min(W, H) * 0.27;
      this.cx = W / 2; this.cy = H / 2;
    },
    enter() { this.resize(); this.off.fill(0); this.vel.fill(0); },
    radius(i) { return this.R + this.off[i]; },
    pointAt(i) {
      const a = (i / M) * TAU, r = this.radius(i);
      // body transform: squash/stretch + rotation + momentum offset
      let x = Math.cos(a) * r * this.sx, y = Math.sin(a) * r * this.sy;
      const c = Math.cos(this.rot), s = Math.sin(this.rot);
      return [this.cx + this.px + x * c - y * s, this.cy + this.py + x * s + y * c];
    },
    inside(x, y) {
      const dx = x - this.cx - this.px, dy = y - this.cy - this.py;
      return Math.hypot(dx, dy) < this.R * 1.25;
    },
    indexFor(x, y) {
      const dx = x - this.cx - this.px, dy = y - this.cy - this.py;
      let a = Math.atan2(dy, dx); if (a < 0) a += TAU;
      return Math.round((a / TAU) * M) % M;
    },
    dent(x, y, depth, width) {
      const ci = this.indexFor(x, y);
      const d = Math.hypot(x - this.cx - this.px, y - this.cy - this.py);
      const near = clamp(1.25 - Math.abs(d - this.R) / this.R, 0.35, 1.25);
      for (let k = -width; k <= width; k++) {
        const i = (ci + k + M) % M;
        const w = Math.cos((k / (width + 1)) * Math.PI / 2);
        this.off[i] -= depth * w * w * near;
      }
      // keep area roughly: bulge elsewhere a bit
      for (let i = 0; i < M; i++) {
        const dist = Math.min((i - ci + M) % M, (ci - i + M) % M);
        if (dist > width + 2 && dist < width + 12) this.off[i] += depth * 0.12 * near;
      }
    },
    down(id, x, y) {
      const on = this.inside(x, y);
      this.pointers.set(id, { x, y, sx: x, sy: y, on, moved: 0 });
      this.lookTX = x; this.lookTY = y;
      if (on) {
        this.dent(x, y, this.R * 0.30, 9);
        this.happy = 1.0;
        const dx = x - this.cx, dy = y - this.cy, d = Math.hypot(dx, dy) || 1;
        // squash along press direction
        const ax = Math.abs(dx / d), ay = Math.abs(dy / d);
        this.vsx += (ay - ax) * 2.2 - 0.6; this.vsy += (ax - ay) * 2.2 - 0.6;
        this.vsx -= 0.8; this.vsy += 0.8;
        Sound.play("mochi", { vol: 0.95 });
        this.lastSound = performance.now();
        burst(x, y, 5, ["#ffffff", "#ffe3f1", "#fff3b0"], { shape: "star", sp1: 120, g: 60, max: 0.6 });
      }
    },
    move(id, x, y) {
      const p = this.pointers.get(id); if (!p) return;
      const dx = x - p.x, dy = y - p.y;
      p.moved += Math.hypot(dx, dy);
      this.lookTX = x; this.lookTY = y;
      if (p.on) {
        // dramatic stretch/pull: body follows the finger, surface pulled outward
        const pullX = x - p.sx, pullY = y - p.sy;
        this.px = clamp(pullX * 0.38, -this.R * 0.9, this.R * 0.9);
        this.py = clamp(pullY * 0.38, -this.R * 0.9, this.R * 0.9);
        const ci = this.indexFor(x, y);
        const stretch = clamp(Math.hypot(pullX, pullY) / this.R, 0, 1.6);
        for (let k = -10; k <= 10; k++) {
          const i = (ci + k + M) % M;
          const w = Math.cos((k / 11) * Math.PI / 2);
          this.off[i] += stretch * this.R * 0.05 * w;
        }
        // sides pinch in when stretched
        for (let k = 12; k <= M - 12; k++) { const i = (ci + k) % M; this.off[i] -= stretch * this.R * 0.006; }
        const pd = Math.hypot(pullX, pullY) || 1;
        const ang = Math.atan2(pullY, pullX);
        this.rot = ang * 0.0;
        const stretchX = Math.abs(Math.cos(ang)), stretchY = Math.abs(Math.sin(ang));
        this.sx = 1 + stretch * (stretchX - 0.5) * 0.55;
        this.sy = 1 + stretch * (stretchY - 0.5) * 0.55;
        this.happy = Math.max(this.happy, 0.6);
        this.dent(x, y, this.R * 0.05, 6);
        if (Math.hypot(dx, dy) > 6 && performance.now() - this.lastSound > 380) {
          Sound.play("mochi", { vol: 0.55, rate: 1.05 }); this.lastSound = performance.now();
        }
      } else if (this.inside(x, y)) {
        // dragging across the blob from outside = kneading
        p.on = true;
        this.dent(x, y, this.R * 0.22, 8);
      }
      p.x = x; p.y = y;
    },
    up(id) {
      const p = this.pointers.get(id); if (!p) return;
      this.pointers.delete(id);
      if (p.on) {
        // release: snap back with harmonic wobble
        this.vpx += -this.px * 6; this.vpy += -this.py * 6;
        this.vsx += (1 - this.sx) * 10 + rand(-1.2, 1.2);
        this.vsy += (1 - this.sy) * 10 + rand(-1.2, 1.2);
        this.vrot += rand(-1.6, 1.6);
        for (let i = 0; i < M; i++) this.vel[i] += -this.off[i] * 4 + rand(-30, 30);
        this.happy = 1.2;
        if (p.moved > 12) Sound.play("mochi", { vol: 0.8, rate: 0.95 });
        burst(this.cx + this.px, this.cy + this.py - this.R * 0.6, 6, ["#ffffff", "#ffd6ec", "#fff3b0"], { shape: "star", sp1: 150, g: 80, max: 0.7 });
      }
    },
    update(dt) {
      const n = M, o = this.off, v = this.vel;
      const k = 150, damp = 3.6, spread = 0.22;
      const steps = Math.max(1, Math.ceil(dt / 0.008));
      const h = dt / steps;
      for (let s = 0; s < steps; s++) {
        const acc = new Float32Array(n);
        for (let i = 0; i < n; i++) {
          const l = o[(i - 1 + n) % n], r = o[(i + 1) % n];
          acc[i] = -k * o[i] - damp * v[i] + spread * 900 * (l + r - 2 * o[i]) * 0.1;
        }
        for (let i = 0; i < n; i++) {
          v[i] += acc[i] * h; o[i] += v[i] * h;
          o[i] = clamp(o[i], -this.R * 0.72, this.R * 0.95);
        }
      }
      // whole-body springs (underdamped => lively jiggle)
      const spring = (x, vv, kk, dd) => { vv += (-kk * (x - 1) - dd * vv) * dt; x += vv * dt; return [x, vv]; };
      if (this.pointers.size === 0 || ![...this.pointers.values()].some(p => p.on)) {
        [this.sx, this.vsx] = spring(this.sx, this.vsx, 120, 4.2);
        [this.sy, this.vsy] = spring(this.sy, this.vsy, 120, 4.2);
        this.vpx += (-90 * this.px - 5.0 * this.vpx) * dt; this.px += this.vpx * dt;
        this.vpy += (-90 * this.py - 5.0 * this.vpy) * dt; this.py += this.vpy * dt;
      } else {
        this.vsx *= 0.9; this.vsy *= 0.9;
      }
      this.vrot += (-60 * this.rot - 3.5 * this.vrot) * dt; this.rot += this.vrot * dt;
      // idle breathing
      this.idle += dt;
      // eyes
      this.nextBlink -= dt;
      if (this.nextBlink <= 0) { this.blink = 0.16; this.nextBlink = rand(2.2, 5); }
      if (this.blink > 0) this.blink -= dt;
      if (this.happy > 0) this.happy -= dt;
      this.lookX = lerp(this.lookX, clamp((this.lookTX - this.cx) / this.R, -1, 1), 0.15);
      this.lookY = lerp(this.lookY, clamp((this.lookTY - this.cy) / this.R, -1, 1), 0.15);
    },
    draw(c) {
      const col = MOCHI_COLORS[this.color];
      const breathe = 1 + Math.sin(this.idle * 2.2) * 0.012;
      c.save();
      // shadow
      c.fillStyle = "rgba(120,70,130,0.13)";
      c.beginPath(); c.ellipse(this.cx, this.cy + this.R * 1.08, this.R * 0.95 * this.sx, this.R * 0.16, 0, 0, TAU); c.fill();
      // body path (smooth closed curve through midpoints)
      const pts = [];
      for (let i = 0; i < M; i++) pts.push(this.pointAt(i));
      const path = new Path2D();
      let [mx, my] = [(pts[0][0] + pts[M - 1][0]) / 2, (pts[0][1] + pts[M - 1][1]) / 2];
      path.moveTo(mx, my);
      for (let i = 0; i < M; i++) {
        const p = pts[i], q = pts[(i + 1) % M];
        path.quadraticCurveTo(p[0], p[1], (p[0] + q[0]) / 2, (p[1] + q[1]) / 2);
      }
      path.closePath();
      c.translate(this.cx, this.cy); c.scale(breathe, breathe); c.translate(-this.cx, -this.cy);
      const g = c.createRadialGradient(this.cx - this.R * 0.35 + this.px, this.cy - this.R * 0.4 + this.py, this.R * 0.1, this.cx + this.px, this.cy + this.py, this.R * 1.25);
      g.addColorStop(0, col.light); g.addColorStop(0.55, col.base); g.addColorStop(1, col.dark);
      c.fillStyle = g; c.fill(path);
      c.lineWidth = Math.max(2, this.R * 0.025); c.strokeStyle = "rgba(255,255,255,0.55)"; c.stroke(path);
      c.clip(path);
      // glossy specular shine
      c.fillStyle = "rgba(255,255,255,0.62)";
      c.beginPath(); c.ellipse(this.cx - this.R * 0.38 + this.px, this.cy - this.R * 0.45 + this.py, this.R * 0.26, this.R * 0.14, -0.6, 0, TAU); c.fill();
      c.fillStyle = "rgba(255,255,255,0.45)";
      c.beginPath(); c.arc(this.cx - this.R * 0.12 + this.px, this.cy - this.R * 0.62 + this.py, this.R * 0.06, 0, TAU); c.fill();
      // bottom soft shade
      c.fillStyle = "rgba(255,255,255,0.18)";
      c.beginPath(); c.ellipse(this.cx + this.px, this.cy + this.R * 0.75 + this.py, this.R * 0.7, this.R * 0.18, 0, 0, TAU); c.fill();
      c.restore();
      this.drawFace(c);
    },
    drawFace(c) {
      const R = this.R, bx = this.cx + this.px, by = this.cy + this.py + R * 0.05;
      const ex = R * 0.34 * this.sx, ey = R * 0.08;
      const happy = this.happy > 0;
      const blinking = this.blink > 0;
      c.save();
      c.lineCap = "round";
      for (const s of [-1, 1]) {
        const x = bx + s * ex, y = by - ey;
        if (happy) {
          c.strokeStyle = "#4a2c4a"; c.lineWidth = Math.max(3, R * 0.045);
          c.beginPath(); c.moveTo(x - R * 0.1, y + R * 0.03); c.quadraticCurveTo(x, y - R * 0.1, x + R * 0.1, y + R * 0.03); c.stroke();
        } else if (blinking) {
          c.strokeStyle = "#4a2c4a"; c.lineWidth = Math.max(3, R * 0.04);
          c.beginPath(); c.moveTo(x - R * 0.09, y); c.lineTo(x + R * 0.09, y); c.stroke();
        } else {
          c.fillStyle = "#3d2440";
          c.beginPath(); c.ellipse(x, y, R * 0.085, R * 0.115, 0, 0, TAU); c.fill();
          c.fillStyle = "#fff";
          c.beginPath(); c.arc(x - R * 0.028 + this.lookX * R * 0.03, y - R * 0.04 + this.lookY * R * 0.03, R * 0.034, 0, TAU); c.fill();
          c.beginPath(); c.arc(x + R * 0.03 + this.lookX * R * 0.03, y + R * 0.035 + this.lookY * R * 0.03, R * 0.016, 0, TAU); c.fill();
          // pupils look toward finger
          c.fillStyle = "rgba(255,190,220,0.0)";
        }
      }
      // rosy cheeks
      c.fillStyle = "rgba(255,110,150,0.42)";
      for (const s of [-1, 1]) { c.beginPath(); c.ellipse(bx + s * R * 0.52, by + R * 0.1, R * 0.13, R * 0.08, 0, 0, TAU); c.fill(); }
      // mouth
      c.strokeStyle = "#4a2c4a"; c.lineWidth = Math.max(3, R * 0.038);
      c.beginPath();
      if (happy) { c.fillStyle = "#e0557f"; c.moveTo(bx - R * 0.11, by + R * 0.14); c.quadraticCurveTo(bx, by + R * 0.36, bx + R * 0.11, by + R * 0.14); c.closePath(); c.fill(); c.stroke(); }
      else { c.moveTo(bx - R * 0.09, by + R * 0.15); c.quadraticCurveTo(bx, by + R * 0.25, bx + R * 0.09, by + R * 0.15); c.stroke(); }
      c.restore();
    }
  };

  // ---------------------------------------------------------------- BUBBLE POP-IT
  const RAINBOW = ["#ff8a9b", "#ffb36b", "#ffe066", "#8fe388", "#7cc8ff", "#c39bff"];
  const popit = {
    n: 6, bubbles: [], size: 40, ox: 0, oy: 0, gap: 6, count: 0, flipped: false,
    flipT: -1, flipDur: 0.9, pointers: new Map(), boardRot: 0, winT: -1,
    resize() { this.layout(); },
    enter() { this.layout(); this.showCount(); },
    showCount() { $("popCount").textContent = "Popped: " + this.count + " / " + (this.n * this.n); },
    layout() {
      const n = this.n;
      const avail = Math.min(W, H) * 0.96;
      this.gap = Math.max(4, avail * 0.018);
      this.size = (avail - this.gap * (n + 1)) / n;
      const total = this.size * n + this.gap * (n + 1);
      this.ox = (W - total) / 2; this.oy = (H - total) / 2;
      if (this.bubbles.length !== n * n) {
        this.bubbles = [];
        for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) this.bubbles.push({ r, c, popped: false, t: 1, press: 0, wave: 0 });
      }
    },
    center(b) {
      return [this.ox + this.gap + b.c * (this.size + this.gap) + this.size / 2,
              this.oy + this.gap + b.r * (this.size + this.gap) + this.size / 2];
    },
    hit(x, y) {
      // nearest bubble whose circle (slightly grown into the gap) contains the point
      let best = null, bd = Infinity;
      for (const b of this.bubbles) {
        const [cx, cy] = this.center(b);
        const d = Math.hypot(x - cx, y - cy);
        if (d <= this.size * 0.5 + this.gap * 0.5 && d < bd) { bd = d; best = b; }
      }
      return best;
    },
    pop(b) {
      if (!b || this.flipT >= 0) return;
      if (b.popped) {
        // already popped: stays popped until Flip & Reset; soft muted thud + tiny wiggle
        b.press = 1;
        Sound.play("pop", { vol: 0.22, rate: 0.55 });
        return;
      }
      b.popped = true; b.t = 0; this.count++;
      this.showCount();
      const [cx, cy] = this.center(b);
      const col = RAINBOW[this.flipped ? (5 - b.r) : b.r];
      ring(cx, cy, "#ffffff", this.size * 1.25, 0.42);
      ring(cx, cy, col, this.size * 0.95, 0.55);
      burst(cx, cy, 12, CONFETTI, { sp0: 80, sp1: 300, up: 90, max: 0.95, size: 8 });
      for (let i = 0; i < 3; i++) sparkle(cx + rand(-10, 10), cy + rand(-10, 10));
      Sound.play("pop", { rate: 0.9 + b.r * 0.04 });
      if (this.count >= this.n * this.n) {
        this.winT = 0;
        burst(W / 2, H / 2, 60, CONFETTI, { sp0: 120, sp1: 420, up: 160, max: 1.4, size: 9 });
      }
    },
    // each bubble is handled at most once per pointer gesture, so jitter or sliding
    // inside the same bubble can never change it back
    visit(g, x, y) {
      const b = this.hit(x, y);
      if (!b) return;
      const i = this.bubbles.indexOf(b);
      if (g.seen.has(i)) return;
      g.seen.add(i);
      this.pop(b);
    },
    down(id, x, y) {
      const g = { x, y, seen: new Set() };
      this.pointers.set(id, g);
      this.visit(g, x, y);
    },
    move(id, x, y) {
      const g = this.pointers.get(id);
      if (!g) return;
      // walk the segment so a fast swipe never skips a bubble
      const dist = Math.hypot(x - g.x, y - g.y);
      const steps = Math.max(1, Math.ceil(dist / (this.size * 0.25)));
      for (let s = 1; s <= steps; s++) this.visit(g, lerp(g.x, x, s / steps), lerp(g.y, y, s / steps));
      g.x = x; g.y = y;
    },
    up(id) { this.pointers.delete(id); },
    flip() {
      if (this.flipT >= 0) return;
      this.flipT = 0; this.switched = false; this.winT = -1;
      Sound.play("pop", { vol: 0.5, rate: 0.8 });
    },
    update(dt) {
      for (const b of this.bubbles) {
        if (b.t < 1) b.t = Math.min(1, b.t + dt / 0.38);
        if (b.press > 0) b.press = Math.max(0, b.press - dt * 4);
      }
      if (this.winT >= 0 && this.flipT < 0) {
        this.winT += dt;
        if (this.winT > 1.4) { this.winT = -1; this.flip(); }
      }
      if (this.flipT >= 0) {
        this.flipT += dt;
        const k = this.flipT / this.flipDur;
        if (k >= 0.5 && !this.switched) {
          this.switched = true; this.flipped = !this.flipped;
          for (const b of this.bubbles) { b.popped = false; b.t = 1; b.press = 0; }
          this.count = 0; this.showCount();
        }
        if (k >= 1) { this.flipT = -1; Sound.play("pop", { vol: 0.6, rate: 1.1 }); }
      }
    },
    draw(c) {
      const n = this.n, total = this.size * n + this.gap * (n + 1);
      let sx = 1, lift = 0;
      if (this.flipT >= 0) {
        const k = this.flipT / this.flipDur;
        sx = Math.cos(k * Math.PI); // 1 -> -1 : board turns over
        lift = Math.sin(k * Math.PI) * this.size * 0.35;
      }
      c.save();
      c.translate(W / 2, H / 2 - lift);
      c.scale(sx, 1 + Math.abs(lift) / (H * 2));
      c.rotate(this.flipT >= 0 ? Math.sin((this.flipT / this.flipDur) * TAU) * 0.04 : 0);
      c.translate(-W / 2, -H / 2);
      // board
      const bx = this.ox, by = this.oy, rad = this.size * 0.35;
      c.fillStyle = "rgba(120,70,130,0.12)";
      roundRect(c, bx + 4, by + 8 + lift, total, total, rad); c.fill();
      const bg = c.createLinearGradient(bx, by, bx + total, by + total);
      bg.addColorStop(0, "#ffffff"); bg.addColorStop(1, "#f3e8ff");
      c.fillStyle = bg; roundRect(c, bx, by, total, total, rad); c.fill();
      c.lineWidth = 3; c.strokeStyle = "rgba(255,255,255,0.9)"; c.stroke();
      for (const b of this.bubbles) {
        const [cx, cy] = this.center(b);
        const row = this.flipped ? 5 - b.r : b.r;
        const col = RAINBOW[row];
        const R = this.size / 2;
        let s = 1;
        if (!b.popped) {
          if (b.t < 1) { const k = b.t; s = k < 0.35 ? lerp(1, 0.72, k / 0.35) : lerp(0.72, 1, easeOutBack((k - 0.35) / 0.65)); }
        } else if (b.t < 1) {
          // pop: squash down, then settle slightly smaller (never springs back to dome size)
          const k = b.t;
          s = k < 0.3 ? lerp(1, 0.7, k / 0.3) : lerp(0.7, 0.9, easeOutBack((k - 0.3) / 0.7));
        } else s = 0.9;
        if (b.press > 0) s *= 1 - (b.popped ? 0.05 : 0.06) * Math.sin(b.press * Math.PI);
        let wx = 0;
        if (b.press > 0 && b.popped) wx = Math.sin(b.press * Math.PI * 3) * R * 0.05 * b.press;
        // flip wave: bubbles ripple row by row
        let wy = 0;
        if (this.flipT >= 0.5 * this.flipDur) {
          const k = (this.flipT - 0.5 * this.flipDur) / (0.5 * this.flipDur);
          const ph = k * 1.6 - (b.r + b.c) / 12 * 0.6;
          if (ph > 0 && ph < 1) { wy = -Math.sin(ph * Math.PI) * R * 0.35; s *= 1 + Math.sin(ph * Math.PI) * 0.18; }
        } else if (this.flipT >= 0) {
          const k = this.flipT / (0.5 * this.flipDur);
          s *= 1 - 0.08 * Math.sin(k * Math.PI);
        }
        c.save();
        c.translate(cx + wx, cy + wy);
        c.scale(s, s);
        if (!b.popped) {
          // raised glossy 3D silicone dome with soft drop shadow beneath
          c.fillStyle = "rgba(90,50,100,0.20)";
          c.beginPath(); c.ellipse(0, R * 0.14, R * 1.0, R * 0.94, 0, 0, TAU); c.fill();
          c.fillStyle = shade(col, -0.22);
          c.beginPath(); c.arc(0, R * 0.08, R * 0.98, 0, TAU); c.fill();
          const g = c.createRadialGradient(-R * 0.3, -R * 0.35, R * 0.05, 0, 0, R);
          g.addColorStop(0, shade(col, 0.5)); g.addColorStop(0.6, col); g.addColorStop(1, shade(col, -0.14));
          c.fillStyle = g; c.beginPath(); c.arc(0, 0, R * 0.92, 0, TAU); c.fill();
          c.fillStyle = "rgba(255,255,255,0.78)";
          c.beginPath(); c.ellipse(-R * 0.32, -R * 0.38, R * 0.26, R * 0.14, -0.6, 0, TAU); c.fill();
        } else {
          // popped: deeply sunk concave bowl, pushed down into the tray
          // 1) tray socket rim (the hole the bubble sank into)
          c.fillStyle = shade(col, -0.5);
          c.beginPath(); c.arc(0, 0, R * 0.98, 0, TAU); c.fill();
          c.fillStyle = shade(col, -0.32);
          c.beginPath(); c.arc(0, R * 0.03, R * 0.94, 0, TAU); c.fill();
          // 2) bowl: darker/deeper inner fill, lit from below (inverted lighting)
          const pr = R * 0.84;
          const g = c.createRadialGradient(R * 0.08, R * 0.3, R * 0.04, 0, R * 0.05, pr * 1.05);
          g.addColorStop(0, shade(col, -0.12));
          g.addColorStop(0.55, shade(col, -0.34));
          g.addColorStop(1, shade(col, -0.58));
          c.fillStyle = g; c.beginPath(); c.arc(0, 0, pr, 0, TAU); c.fill();
          c.save();
          c.beginPath(); c.arc(0, 0, pr, 0, TAU); c.clip();
          // 3) strong dark top-inner shadow
          const top = c.createLinearGradient(0, -pr, 0, pr * 0.45);
          top.addColorStop(0, "rgba(35,8,30,0.78)");
          top.addColorStop(0.4, "rgba(35,8,30,0.30)");
          top.addColorStop(1, "rgba(35,8,30,0)");
          c.fillStyle = top; c.fillRect(-pr, -pr, pr * 2, pr * 2);
          // 4) soft bottom-inner rim highlight
          const bot = c.createLinearGradient(0, pr * 0.1, 0, pr);
          bot.addColorStop(0, "rgba(255,255,255,0)");
          bot.addColorStop(1, "rgba(255,255,255,0.62)");
          c.fillStyle = bot; c.fillRect(-pr, -pr, pr * 2, pr * 2);
          c.restore();
          // 5) smaller inner concave ring / dimple at the bottom of the bowl
          c.strokeStyle = "rgba(30,6,25,0.42)"; c.lineWidth = R * 0.07;
          c.beginPath(); c.arc(0, R * 0.05, R * 0.36, 0, TAU); c.stroke();
          c.fillStyle = shade(col, -0.55);
          c.beginPath(); c.arc(0, R * 0.07, R * 0.24, 0, TAU); c.fill();
          c.fillStyle = "rgba(255,255,255,0.42)";
          c.beginPath(); c.ellipse(0, R * 0.17, R * 0.15, R * 0.055, 0, 0, TAU); c.fill();
          // 6) crisp dark outline of the socket so the sunk edge reads at a glance
          c.strokeStyle = "rgba(40,10,35,0.45)"; c.lineWidth = R * 0.06;
          c.beginPath(); c.arc(0, 0, R * 0.93, 0, TAU); c.stroke();
        }
        c.restore();
      }
      c.restore();
    }
  };
  function roundRect(c, x, y, w, h, r) {
    c.beginPath();
    c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r);
    c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath();
  }
  function shade(hex, amt) {
    const n = parseInt(hex.slice(1), 16);
    let r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
    if (amt >= 0) { r += (255 - r) * amt; g += (255 - g) * amt; b += (255 - b) * amt; }
    else { r *= 1 + amt; g *= 1 + amt; b *= 1 + amt; }
    return "rgb(" + (r | 0) + "," + (g | 0) + "," + (b | 0) + ")";
  }

  // ---------------------------------------------------------------- GALAXY SLIME
  const SN = 72;
  const slime = {
    off: new Float32Array(SN), vel: new Float32Array(SN), R: 100, cx: 0, cy: 0,
    pointers: new Map(), trails: [], blobs: [], stars: [], t: 0, lastSound: 0, swirl: 0, wob: 0, vwob: 0,
    resize() { this.R = Math.min(W, H) * 0.31; this.cx = W / 2; this.cy = H / 2; this.makeStars(); },
    makeStars() {
      this.stars = [];
      for (let i = 0; i < 46; i++) this.stars.push({ a: rand(0, TAU), d: Math.sqrt(Math.random()) * 0.9, s: rand(1.5, 4), p: rand(0, TAU), sp: rand(0.05, 0.2) });
    },
    enter() { this.resize(); },
    idx(x, y) { let a = Math.atan2(y - this.cy, x - this.cx); if (a < 0) a += TAU; return Math.round((a / TAU) * SN) % SN; },
    ripple(x, y, amp, width) {
      const ci = this.idx(x, y);
      for (let k = -width; k <= width; k++) {
        const i = (ci + k + SN) % SN;
        this.vel[i] += amp * Math.cos((k / (width + 1)) * Math.PI / 2);
      }
    },
    down(id, x, y) {
      this.pointers.set(id, { x, y, px: x, py: y });
      this.ripple(x, y, -520, 7);
      this.trails.push({ pts: [{ x, y }], life: 0, max: 2.4, w: rand(16, 22) });
      this.vwob += 2.5;
      Sound.play("slime", { vol: 0.9 }); this.lastSound = performance.now();
      for (let i = 0; i < 6; i++) sparkle(x + rand(-20, 20), y + rand(-20, 20), ["#fff7c2", "#ffd6ff", "#c2f0ff"][i % 3]);
    },
    move(id, x, y) {
      const p = this.pointers.get(id); if (!p) return;
      const dx = x - p.x, dy = y - p.y, dist = Math.hypot(dx, dy);
      const tr = this.trails[this.trails.length - 1];
      if (tr && dist > 3) tr.pts.push({ x, y });
      if (tr && tr.pts.length > 80) tr.pts.shift();
      // gooey stretch blobs that follow the finger
      if (dist > 2) this.blobs.push({ x, y, r: rand(14, 26), life: 0, max: rand(0.7, 1.1), vx: dx * 2, vy: dy * 2 });
      if (this.blobs.length > 60) this.blobs.shift();
      // wave push along motion
      this.ripple(x, y, -dist * 9, 6);
      const ahead = this.idx(x + dx * 3, y + dy * 3);
      this.vel[ahead] += dist * 5;
      this.swirl += dist * 0.01;
      if (dist > 4 && Math.random() < 0.55) sparkle(x + rand(-16, 16), y + rand(-16, 16), ["#fff7c2", "#ffd6ff", "#c2f0ff", "#ffffff"][(Math.random() * 4) | 0]);
      if (dist > 5 && performance.now() - this.lastSound > 330) { Sound.play("slime", { vol: 0.6, rate: 1.08 }); this.lastSound = performance.now(); }
      p.x = x; p.y = y;
    },
    up(id) {
      const p = this.pointers.get(id); if (!p) return;
      this.pointers.delete(id);
      this.ripple(p.x, p.y, 380, 8);
      this.vwob -= 2;
    },
    update(dt) {
      this.t += dt;
      const n = SN, o = this.off, v = this.vel;
      const steps = Math.max(1, Math.ceil(dt / 0.008)), h = dt / steps;
      for (let s = 0; s < steps; s++) {
        const acc = new Float32Array(n);
        for (let i = 0; i < n; i++) {
          const l = o[(i - 1 + n) % n], r = o[(i + 1) % n];
          acc[i] = -34 * o[i] - 1.7 * v[i] + 520 * (l + r - 2 * o[i]);
        }
        for (let i = 0; i < n; i++) { v[i] += acc[i] * h; o[i] = clamp(o[i] + v[i] * h, -this.R * 0.55, this.R * 0.7); }
      }
      this.vwob += (-40 * this.wob - 2.2 * this.vwob) * dt; this.wob += this.vwob * dt;
      for (let i = this.trails.length - 1; i >= 0; i--) { const tr = this.trails[i]; tr.life += dt; if (tr.life > tr.max) this.trails.splice(i, 1); }
      if (this.trails.length > 14) this.trails.shift();
      for (let i = this.blobs.length - 1; i >= 0; i--) {
        const b = this.blobs[i]; b.life += dt; b.x += b.vx * dt * 0.2; b.y += b.vy * dt * 0.2;
        if (b.life > b.max) this.blobs.splice(i, 1);
      }
      for (const s of this.stars) { s.a += s.sp * dt; }
      // ambient drifting sparkles
      if (Math.random() < dt * 6) {
        const a = rand(0, TAU), d = Math.sqrt(Math.random()) * this.R * 0.9;
        sparkle(this.cx + Math.cos(a) * d, this.cy + Math.sin(a) * d, ["#fff7c2", "#ffd6ff", "#c2f0ff"][(Math.random() * 3) | 0]);
      }
      this.swirl += dt * 0.25;
    },
    outline() {
      const path = new Path2D(), pts = [];
      for (let i = 0; i < SN; i++) {
        const a = (i / SN) * TAU;
        const idle = Math.sin(a * 3 + this.t * 1.6) * this.R * 0.025 + Math.sin(a * 5 - this.t * 2.1) * this.R * 0.015;
        const r = this.R + this.off[i] + idle;
        pts.push([this.cx + Math.cos(a) * r * (1 + this.wob * 0.03), this.cy + Math.sin(a) * r * (1 - this.wob * 0.03)]);
      }
      let mx = (pts[0][0] + pts[SN - 1][0]) / 2, my = (pts[0][1] + pts[SN - 1][1]) / 2;
      path.moveTo(mx, my);
      for (let i = 0; i < SN; i++) { const p = pts[i], q = pts[(i + 1) % SN]; path.quadraticCurveTo(p[0], p[1], (p[0] + q[0]) / 2, (p[1] + q[1]) / 2); }
      path.closePath();
      return path;
    },
    draw(c) {
      const R = this.R;
      c.save();
      c.fillStyle = "rgba(90,50,140,0.14)";
      c.beginPath(); c.ellipse(this.cx, this.cy + R * 1.02, R * 0.95, R * 0.15, 0, 0, TAU); c.fill();
      const path = this.outline();
      const g = c.createRadialGradient(this.cx - R * 0.3, this.cy - R * 0.35, R * 0.1, this.cx, this.cy, R * 1.2);
      g.addColorStop(0, "#d9c2ff"); g.addColorStop(0.35, "#a98cf0"); g.addColorStop(0.7, "#6f6ad8"); g.addColorStop(1, "#3f3a8f");
      c.fillStyle = g; c.fill(path);
      c.save();
      c.clip(path);
      // galaxy swirls
      c.globalCompositeOperation = "lighter";
      for (let arm = 0; arm < 3; arm++) {
        c.beginPath();
        for (let k = 0; k <= 60; k++) {
          const tt = k / 60, a = this.swirl + arm * (TAU / 3) + tt * 4.2, rr = tt * R * 0.95;
          const x = this.cx + Math.cos(a) * rr, y = this.cy + Math.sin(a) * rr * 0.92;
          if (k === 0) c.moveTo(x, y); else c.lineTo(x, y);
        }
        c.strokeStyle = ["rgba(255,170,230,0.28)", "rgba(140,220,255,0.26)", "rgba(255,230,160,0.2)"][arm];
        c.lineWidth = R * 0.16; c.lineCap = "round"; c.stroke();
      }
      // inner wave ripples / slosh
      c.globalCompositeOperation = "source-over";
      for (let w = 0; w < 3; w++) {
        c.beginPath();
        const rr = R * (0.35 + w * 0.2);
        for (let i = 0; i <= 64; i++) {
          const a = (i / 64) * TAU;
          const wob = Math.sin(a * 4 + this.t * (2 + w) + w) * R * 0.035 + this.off[Math.floor((i / 64) * SN) % SN] * 0.35;
          const x = this.cx + Math.cos(a) * (rr + wob), y = this.cy + Math.sin(a) * (rr + wob);
          if (i === 0) c.moveTo(x, y); else c.lineTo(x, y);
        }
        c.closePath();
        c.strokeStyle = "rgba(255,255,255," + (0.16 - w * 0.03) + ")"; c.lineWidth = 2.5; c.stroke();
      }
      // stars inside
      for (const s of this.stars) {
        const tw = 0.5 + 0.5 * Math.sin(this.t * 3 + s.p);
        const x = this.cx + Math.cos(s.a) * s.d * R, y = this.cy + Math.sin(s.a) * s.d * R;
        c.fillStyle = "rgba(255,255,255," + (0.35 + 0.6 * tw) + ")";
        drawStar(c, x, y, s.s * (0.7 + tw * 0.5), s.p); c.fill();
      }
      // gooey stretch blobs
      for (const b of this.blobs) {
        const k = 1 - b.life / b.max;
        c.fillStyle = "rgba(214,180,255," + (0.55 * k) + ")";
        c.beginPath(); c.arc(b.x, b.y, b.r * (0.5 + 0.5 * k), 0, TAU); c.fill();
      }
      // finger-trail swirls
      for (const tr of this.trails) {
        if (tr.pts.length < 2) continue;
        const k = 1 - tr.life / tr.max;
        c.lineCap = "round"; c.lineJoin = "round";
        c.strokeStyle = "rgba(255,255,255," + (0.35 * k) + ")"; c.lineWidth = tr.w * k + 2;
        c.beginPath(); c.moveTo(tr.pts[0].x, tr.pts[0].y);
        for (let i = 1; i < tr.pts.length; i++) c.lineTo(tr.pts[i].x, tr.pts[i].y);
        c.stroke();
        c.strokeStyle = "rgba(255,190,245," + (0.45 * k) + ")"; c.lineWidth = (tr.w * k) * 0.45 + 1;
        c.stroke();
      }
      // glossy shine
      c.fillStyle = "rgba(255,255,255,0.42)";
      c.beginPath(); c.ellipse(this.cx - R * 0.38, this.cy - R * 0.48, R * 0.28, R * 0.13, -0.6, 0, TAU); c.fill();
      c.restore();
      c.lineWidth = 3; c.strokeStyle = "rgba(255,255,255,0.5)"; c.stroke(path);
      c.restore();
    }
  };

  // ---------------------------------------------------------------- SLOW-RISE PLUSH KITTY
  const GW = 44, GH = 40;
  const RISE_SECS = 2.5; // dent holds, then puffs back out over ~2.5 s
  const plush = {
    depth: new Float32Array(GW * GH), bx: 0, by: 0, rx: 100, ry: 90, earL: 0, vEarL: 0, earR: 0, vEarR: 0,
    body: 0, vbody: 0, pointers: new Map(), happy: 0, blink: 0, nextBlink: 3, t: 0, lastSound: 0, maxDepthSeen: 0,
    dents: [],
    resize() {
      this.rx = Math.min(W * 0.36, H * 0.40);
      this.ry = this.rx * 0.86;
      this.bx = W / 2; this.by = H / 2 + this.ry * 0.18;
    },
    enter() { this.resize(); },
    inside(x, y) {
      const dx = (x - this.bx) / (this.rx * 1.05), dy = (y - this.by) / (this.ry * 1.05);
      if (dx * dx + dy * dy < 1) return true;
      // ears
      for (const s of [-1, 1]) {
        const ex = this.bx + s * this.rx * 0.62, ey = this.by - this.ry * 0.95;
        if (Math.hypot(x - ex, y - ey) < this.rx * 0.38) return true;
      }
      return false;
    },
    // a dent remembers where the finger pushed; it stays deep while held / just released,
    // then slowly puffs back out. Several dents can linger at once.
    addDent(x, y, id, strength) {
      for (const d of this.dents) {
        if (Math.hypot(d.x - x, d.y - y) < this.rx * 0.28) {
          d.x = lerp(d.x, x, 0.3); d.y = lerp(d.y, y, 0.3);
          d.peak = Math.max(d.peak, strength); d.age = 0; d.hold = id;
          return;
        }
      }
      this.dents.push({ x, y, peak: strength, age: 0, hold: id, r: this.rx * 0.5 });
      if (this.dents.length > 6) this.dents.shift();
    },
    dentLevel(d) {
      if (d.age <= 0.2) return d.peak;
      const k = clamp((d.age - 0.2) / (RISE_SECS - 0.2), 0, 1);
      return d.peak * Math.pow(1 - k, 1.25);
    },
    rebuildDepth() {
      this.depth.fill(0);
      const x0 = this.bx - this.rx * 1.1, y0 = this.by - this.ry * 1.6;
      const cw = (this.rx * 2.2) / GW, ch = (this.ry * 2.7) / GH;
      let mx = 0;
      for (const d of this.dents) {
        const lvl = this.dentLevel(d);
        if (lvl < 0.01) continue;
        const gx = (d.x - x0) / cw, gy = (d.y - y0) / ch;
        const gr = d.r / ((cw + ch) / 2);
        for (let j = Math.max(0, Math.floor(gy - gr)); j <= Math.min(GH - 1, Math.ceil(gy + gr)); j++) {
          for (let i = Math.max(0, Math.floor(gx - gr)); i <= Math.min(GW - 1, Math.ceil(gx + gr)); i++) {
            const dd = Math.hypot(i - gx, j - gy) / gr;
            if (dd < 1) {
              const w = 0.5 + 0.5 * Math.cos(dd * Math.PI);
              const k = j * GW + i;
              this.depth[k] = Math.min(1.6, this.depth[k] + lvl * w);
            }
          }
        }
      }
      for (let k = 0; k < this.depth.length; k++) if (this.depth[k] > mx) mx = this.depth[k];
      this.maxDepthSeen = mx;
    },
    down(id, x, y) {
      const on = this.inside(x, y);
      this.pointers.set(id, { x, y, on });
      if (!on) return;
      this.addDent(x, y, id, 1.15);
      this.happy = 1.4;
      const side = x < this.bx ? -1 : 1;
      if (side < 0) this.vEarL += 9; else this.vEarR += 9;
      this.vEarL += rand(-2, 2); this.vEarR += rand(-2, 2);
      this.vbody += 3.2;
      Sound.play("plush", { chime: Math.random() < 0.5 });
      this.lastSound = performance.now();
      for (let i = 0; i < 4; i++) sparkle(x + rand(-18, 18), y + rand(-18, 18), "#fff3d6");
    },
    move(id, x, y) {
      const p = this.pointers.get(id); if (!p) return;
      const dist = Math.hypot(x - p.x, y - p.y);
      if (this.inside(x, y)) {
        p.on = true;
        if (dist > 2) this.addDent(x, y, id, 1.0);
        else { for (const d of this.dents) if (d.hold === id) d.age = 0; }
        this.happy = Math.max(this.happy, 0.8);
        if (dist > 3) { this.vbody += Math.min(1.2, dist * 0.05) * (x > this.bx ? 1 : -1) * 0.3; }
        if (dist > 5 && performance.now() - this.lastSound > 420) { Sound.play("plush", { vol: 0.55, chime: false }); this.lastSound = performance.now(); }
      }
      p.x = x; p.y = y;
    },
    up(id) {
      const p = this.pointers.get(id); if (!p) return;
      this.pointers.delete(id);
      for (const d of this.dents) if (d.hold === id) { d.hold = null; d.age = 0; }
      if (p.on) { this.vEarL += rand(-3, 3); this.vEarR += rand(-3, 3); this.vbody -= 1.5; }
    },
    update(dt) {
      this.t += dt;
      for (const d of this.dents) {
        if (d.hold != null && this.pointers.has(d.hold)) d.age = 0;
        else { d.hold = null; d.age += dt; }
      }
      this.dents = this.dents.filter(d => d.age < RISE_SECS);
      this.rebuildDepth();
      const es = (e, v) => { v += (-70 * e - 4.2 * v) * dt; e += v * dt; return [e, v]; };
      [this.earL, this.vEarL] = es(this.earL, this.vEarL);
      [this.earR, this.vEarR] = es(this.earR, this.vEarR);
      this.vbody += (-55 * this.body - 3.6 * this.vbody) * dt; this.body += this.vbody * dt;
      if (this.happy > 0) this.happy -= dt;
      this.nextBlink -= dt;
      if (this.nextBlink <= 0) { this.blink = 0.16; this.nextBlink = rand(2.5, 5); }
      if (this.blink > 0) this.blink -= dt;
    },
    // warp a surface point: pulled inward toward each dent, bulging out on the opposite side
    warp(x, y, pull) {
      let wx = x, wy = y;
      const { bx, by, rx, ry } = this;
      for (const d of this.dents) {
        const lvl = this.dentLevel(d) / 1.15;
        if (lvl < 0.01) continue;
        const dx = d.x - x, dy = d.y - y;
        const dist = Math.hypot(dx, dy);
        const infl = d.r * 2.1;
        if (dist < infl) {
          const w = 0.5 + 0.5 * Math.cos(Math.PI * dist / infl);
          wx += dx * pull * lvl * w;
          wy += dy * pull * lvl * w;
        }
        // opposite-side bulge: push outline outward away from the dent
        const ox = bx - d.x, oy = by - d.y;
        const olen = Math.hypot(ox, oy);
        const vx = x - bx, vy = y - by;
        const vlen = Math.hypot(vx, vy) || 1;
        const dirx = olen > 1 ? ox / olen : 0, diry = olen > 1 ? oy / olen : 1;
        const align = (vx * dirx + vy * diry) / vlen;
        if (align > 0.15) {
          wx += (vx / vlen) * rx * 0.07 * lvl * align;
          wy += (vy / vlen) * ry * 0.07 * lvl * align;
        }
      }
      return [wx, wy];
    },
    outline() {
      const { bx, by, rx, ry } = this;
      const p = new Path2D();
      const N = 96;
      for (let i = 0; i <= N; i++) {
        const a = (i / N) * TAU;
        const [x, y] = this.warp(bx + Math.cos(a) * rx, by + Math.sin(a) * ry, 0.16);
        if (i === 0) p.moveTo(x, y); else p.lineTo(x, y);
      }
      p.closePath();
      return p;
    },
    bodyPath() {
      const { bx, by, rx, ry } = this;
      const p = this.outline();
      p.moveTo(bx - rx * 0.92, by - ry * 0.35);
      return p;
    },
    draw(c) {
      const { bx, by, rx, ry } = this;
      c.save();
      // shadow
      c.fillStyle = "rgba(120,80,90,0.14)";
      c.beginPath(); c.ellipse(bx, by + ry * 1.02, rx * 0.95, ry * 0.14, 0, 0, TAU); c.fill();
      // body wobble squash
      const sq = this.body * 0.03;
      c.translate(bx, by + ry); c.scale(1 + sq, 1 - sq); c.rotate(this.body * 0.012); c.translate(-bx, -(by + ry));
      // ears (drawn first, with wobble rotation; tips lean toward a nearby dent)
      for (const s of [-1, 1]) {
        const wob = s < 0 ? this.earL : this.earR;
        c.save();
        const basex = bx + s * rx * 0.55, basey = by - ry * 0.6;
        c.translate(basex, basey); c.rotate(s * wob * 0.06); c.translate(-basex, -basey);
        let lean = 0;
        for (const d of this.dents) {
          const tipx = bx + s * rx * 0.7, tipy = by - ry * 1.3;
          const dist = Math.hypot(d.x - tipx, d.y - tipy);
          if (dist < rx * 1.3) lean += ((d.x - tipx) / rx) * 0.25 * (this.dentLevel(d) / 1.15) * (1 - dist / (rx * 1.3));
        }
        const L = (px, py) => [px + lean * rx * (py < by - ry * 0.8 ? 1 : 0.2), py];
        c.beginPath();
        let q = L(bx + s * rx * 0.92, by - ry * 0.3); c.moveTo(q[0], q[1]);
        q = L(bx + s * rx * 0.78, by - ry * 1.42); c.lineTo(q[0], q[1]);
        const q1 = L(bx + s * rx * 0.72, by - ry * 1.56), q2 = L(bx + s * rx * 0.57, by - ry * 1.42);
        c.quadraticCurveTo(q1[0], q1[1], q2[0], q2[1]);
        q = L(bx + s * rx * 0.2, by - ry * 0.82); c.lineTo(q[0], q[1]);
        c.closePath();
        c.fillStyle = "#fff1e3"; c.fill();
        c.lineWidth = 3; c.strokeStyle = "rgba(230,190,170,0.8)"; c.stroke();
        c.beginPath();
        q = L(bx + s * rx * 0.8, by - ry * 0.42); c.moveTo(q[0], q[1]);
        q = L(bx + s * rx * 0.72, by - ry * 1.26); c.lineTo(q[0], q[1]);
        q = L(bx + s * rx * 0.38, by - ry * 0.8); c.lineTo(q[0], q[1]);
        c.closePath();
        c.fillStyle = "#ffc1d3"; c.fill();
        c.restore();
      }
      // head/body (outline warps inward around dents and bulges on the opposite side)
      const g = c.createRadialGradient(bx - rx * 0.3, by - ry * 0.4, rx * 0.1, bx, by, rx * 1.2);
      g.addColorStop(0, "#fffaf3"); g.addColorStop(0.6, "#fff0e2"); g.addColorStop(1, "#f3d3bf");
      const body = this.outline();
      c.fillStyle = g; c.fill(body);
      c.lineWidth = 3; c.strokeStyle = "rgba(230,190,170,0.8)"; c.stroke(body);
      // dent shading
      c.save();
      c.clip(body);
      for (const d of this.dents) {
        const lvl = this.dentLevel(d) / 1.15;
        if (lvl < 0.015) continue;
        const a = clamp(lvl, 0, 1.2);
        const R = d.r * (0.78 + 0.22 * a);
        // opposite-side compression bulge highlight
        const ox = bx + (bx - d.x) * 0.9, oy = by + (by - d.y) * 0.9;
        const bg = c.createRadialGradient(ox, oy, 0, ox, oy, rx * 0.55);
        bg.addColorStop(0, "rgba(255,255,255," + (0.28 * a) + ")");
        bg.addColorStop(1, "rgba(255,255,255,0)");
        c.fillStyle = bg; c.fillRect(ox - rx, oy - rx, rx * 2, rx * 2);
        // crater floor: deep warm-brown pit
        const pit = c.createRadialGradient(d.x, d.y + R * 0.08, R * 0.05, d.x, d.y, R);
        pit.addColorStop(0, "rgba(105,58,48," + (0.78 * a) + ")");
        pit.addColorStop(0.55, "rgba(140,82,68," + (0.55 * a) + ")");
        pit.addColorStop(0.85, "rgba(170,110,95," + (0.25 * a) + ")");
        pit.addColorStop(1, "rgba(170,110,95,0)");
        c.fillStyle = pit;
        c.beginPath(); c.arc(d.x, d.y, R, 0, TAU); c.fill();
        c.save();
        c.beginPath(); c.arc(d.x, d.y, R * 0.95, 0, TAU); c.clip();
        // strong dark top-inner shadow inside the pit
        const top = c.createLinearGradient(0, d.y - R, 0, d.y + R * 0.35);
        top.addColorStop(0, "rgba(60,28,24," + (0.62 * a) + ")");
        top.addColorStop(0.5, "rgba(60,28,24," + (0.22 * a) + ")");
        top.addColorStop(1, "rgba(60,28,24,0)");
        c.fillStyle = top; c.fillRect(d.x - R, d.y - R, R * 2, R * 2);
        c.restore();
        // lower-inner rim highlight (foam catching the light at the bottom of the pit)
        c.strokeStyle = "rgba(255,255,255," + (0.75 * a) + ")";
        c.lineWidth = Math.max(2.5, R * 0.11);
        c.lineCap = "round";
        c.beginPath(); c.arc(d.x, d.y, R * 0.86, Math.PI * 0.18, Math.PI * 0.82); c.stroke();
        // darker rim line around the top edge of the pit
        c.strokeStyle = "rgba(90,48,40," + (0.45 * a) + ")";
        c.lineWidth = Math.max(1.5, R * 0.06);
        c.beginPath(); c.arc(d.x, d.y, R * 0.9, Math.PI * 1.12, Math.PI * 1.88); c.stroke();
        // radial foam-crease lines around the dent edge
        c.lineCap = "round";
        for (let i = 0; i < 14; i++) {
          const ang = (i / 14) * TAU + 0.22;
          const r0 = R * 0.98, r1 = R * (1.22 + 0.12 * ((i * 7) % 3) / 2);
          c.strokeStyle = "rgba(120,70,60," + (0.42 * a) + ")";
          c.lineWidth = Math.max(1.5, R * 0.045);
          c.beginPath();
          c.moveTo(d.x + Math.cos(ang) * r0, d.y + Math.sin(ang) * r0);
          c.quadraticCurveTo(
            d.x + Math.cos(ang + 0.06) * (r0 + r1) / 2, d.y + Math.sin(ang + 0.06) * (r0 + r1) / 2,
            d.x + Math.cos(ang) * r1, d.y + Math.sin(ang) * r1);
          c.stroke();
        }
      }
      // soft plush highlight
      c.fillStyle = "rgba(255,255,255,0.5)";
      c.beginPath(); c.ellipse(bx - rx * 0.4, by - ry * 0.5, rx * 0.22, ry * 0.1, -0.5, 0, TAU); c.fill();
      c.restore();
      // face: features are pulled/squished toward the dent
      const happy = this.happy > 0;
      const F = (x, y) => this.warp(x, y, 0.34);
      c.lineCap = "round"; c.strokeStyle = "#5a3a42"; c.lineWidth = Math.max(3, rx * 0.035);
      for (const s of [-1, 1]) {
        const x = bx + s * rx * 0.36, y = by - ry * 0.08;
        if (happy) {
          const p0 = F(x - rx * 0.1, y + ry * 0.03), pm = F(x, y - ry * 0.11), p1 = F(x + rx * 0.1, y + ry * 0.03);
          c.beginPath(); c.moveTo(p0[0], p0[1]); c.quadraticCurveTo(pm[0], pm[1], p1[0], p1[1]); c.stroke();
        } else if (this.blink > 0) {
          const p0 = F(x - rx * 0.09, y), p1 = F(x + rx * 0.09, y);
          c.beginPath(); c.moveTo(p0[0], p0[1]); c.lineTo(p1[0], p1[1]); c.stroke();
        } else {
          const [ex, ey] = F(x, y);
          // squash the eye along the direction toward the dent
          const pull = Math.hypot(ex - x, ey - y);
          const ang = pull > 0.01 ? Math.atan2(ey - y, ex - x) : 0;
          const k = clamp(pull / (rx * 0.12), 0, 1);
          c.save(); c.translate(ex, ey); c.rotate(ang); c.scale(1 - 0.35 * k, 1 + 0.12 * k);
          c.fillStyle = "#3d2830"; c.beginPath(); c.ellipse(0, 0, rx * 0.08, ry * 0.11, 0, 0, TAU); c.fill();
          c.fillStyle = "#fff"; c.beginPath(); c.arc(-rx * 0.025, -ry * 0.04, rx * 0.03, 0, TAU); c.fill();
          c.restore();
        }
      }
      // cheeks
      c.fillStyle = "rgba(255,140,160,0.45)";
      for (const s of [-1, 1]) { const [x, y] = F(bx + s * rx * 0.56, by + ry * 0.12); c.beginPath(); c.ellipse(x, y, rx * 0.13, ry * 0.08, 0, 0, TAU); c.fill(); }
      // nose + mouth
      c.fillStyle = "#ff9fb5";
      let p0 = F(bx - rx * 0.06, by + ry * 0.1), p1 = F(bx + rx * 0.06, by + ry * 0.1), p2 = F(bx, by + ry * 0.17);
      c.beginPath(); c.moveTo(p0[0], p0[1]); c.lineTo(p1[0], p1[1]); c.lineTo(p2[0], p2[1]); c.closePath(); c.fill();
      c.strokeStyle = "#5a3a42"; c.lineWidth = Math.max(2.5, rx * 0.028);
      let m0 = F(bx, by + ry * 0.17), mc = F(bx - rx * 0.07, by + ry * 0.28), m1 = F(bx - rx * 0.14, by + ry * 0.2);
      c.beginPath(); c.moveTo(m0[0], m0[1]); c.quadraticCurveTo(mc[0], mc[1], m1[0], m1[1]); c.stroke();
      mc = F(bx + rx * 0.07, by + ry * 0.28); m1 = F(bx + rx * 0.14, by + ry * 0.2);
      c.beginPath(); c.moveTo(m0[0], m0[1]); c.quadraticCurveTo(mc[0], mc[1], m1[0], m1[1]); c.stroke();
      // whiskers
      c.strokeStyle = "rgba(120,90,90,0.7)"; c.lineWidth = Math.max(2, rx * 0.018);
      for (const s of [-1, 1]) {
        for (let k = -1; k <= 1; k++) {
          const a0 = F(bx + s * rx * 0.5, by + ry * (0.14 + k * 0.07));
          const a1 = F(bx + s * rx * 0.98, by + ry * (0.08 + k * 0.14) + this.body * 1.5);
          c.beginPath();
          c.moveTo(a0[0], a0[1]);
          c.lineTo(a1[0], a1[1]);
          c.stroke();
        }
      }
      c.restore();
    }
  };

  // ---------------------------------------------------------------- mode manager
  const modes = { mochi, popit, slime, plush };
  let mode = "mochi";
  const hints = { mochi: "Poke, squish & stretch me!", popit: "Pop the bubbles!", slime: "Swirl & squish the slime!", plush: "Squish the kitty — watch it slowly rise!" };
  function setMode(m) {
    if (!modes[m]) return;
    mode = m;
    for (const b of document.querySelectorAll(".toy")) {
      const on = b.dataset.mode === m;
      b.classList.toggle("active", on); b.setAttribute("aria-pressed", on ? "true" : "false");
    }
    $("colorPicker").hidden = m !== "mochi";
    $("popitTools").hidden = m !== "popit";
    const ml = $("modeLabel");
    ml.hidden = !(m === "slime" || m === "plush");
    ml.textContent = m === "slime" ? "🌌 Galaxy Slime" : m === "plush" ? "🐱 Slow-Rise Kitty" : "";
    particles.length = 0;
    modes[m].enter();
    const h = $("hint"); h.textContent = hints[m]; h.classList.remove("hide");
    clearTimeout(setMode.t); setMode.t = setTimeout(() => h.classList.add("hide"), 2600);
  }

  // ---------------------------------------------------------------- pointer input
  const active = new Map();
  function pos(e) { const r = canvas.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; }
  function unlock() { Sound.init(); }
  canvas.addEventListener("pointerdown", (e) => {
    e.preventDefault(); unlock();
    try { canvas.setPointerCapture(e.pointerId); } catch (err) {}
    const [x, y] = pos(e);
    active.set(e.pointerId, true);
    modes[mode].down(e.pointerId, x, y);
    $("hint").classList.add("hide");
  });
  canvas.addEventListener("pointermove", (e) => {
    if (!active.has(e.pointerId)) return;
    e.preventDefault();
    const [x, y] = pos(e);
    modes[mode].move(e.pointerId, x, y);
  });
  const end = (e) => {
    if (!active.has(e.pointerId)) return;
    active.delete(e.pointerId);
    modes[mode].up(e.pointerId);
  };
  canvas.addEventListener("pointerup", end);
  canvas.addEventListener("pointercancel", end);
  canvas.addEventListener("lostpointercapture", end);
  canvas.addEventListener("contextmenu", (e) => e.preventDefault());
  window.addEventListener("pointerdown", unlock, { passive: true });

  for (const b of document.querySelectorAll(".toy")) b.addEventListener("click", () => { unlock(); setMode(b.dataset.mode); });
  for (const s of document.querySelectorAll(".swatch")) s.addEventListener("click", () => {
    mochi.color = s.dataset.color;
    for (const o of document.querySelectorAll(".swatch")) { const on = o === s; o.classList.toggle("active", on); o.setAttribute("aria-pressed", on ? "true" : "false"); }
    mochi.happy = 0.8;
    Sound.play("mochi", { vol: 0.6, rate: 1.1 });
  });
  $("flipBtn").addEventListener("click", () => { unlock(); popit.flip(); });
  $("soundBtn").addEventListener("click", () => { unlock(); Sound.setEnabled(!Sound.enabled); });
  Sound.setEnabled(Sound.enabled);

  // ---------------------------------------------------------------- ideas box
  const IDEAS_KEY = "squishyAsmr.ideas.v1";
  const IDEAS_BASE = "https://mantledb.sh/v2/saige-squishy-ideas/ideas/";
  function loadIdeas() { try { const v = JSON.parse(localStorage.getItem(IDEAS_KEY) || "[]"); return Array.isArray(v) ? v : []; } catch (e) { return []; } }
  function saveIdeas(list) { try { localStorage.setItem(IDEAS_KEY, JSON.stringify(list.slice(-60))); } catch (e) {} }
  function renderIdeas() {
    const ul = $("ideaList"); ul.textContent = "";
    const list = loadIdeas();
    if (!list.length) { const li = document.createElement("li"); li.className = "empty"; li.textContent = "No ideas yet — send your first one! 🌟"; ul.appendChild(li); return; }
    for (const it of list.slice().reverse()) {
      const li = document.createElement("li");
      const t = document.createElement("span"); t.textContent = it.text;
      const s = document.createElement("span"); s.className = "st"; s.textContent = it.sent ? "Sent 💖" : "Saved ⏳";
      li.appendChild(t); li.appendChild(s); ul.appendChild(li);
    }
  }
  async function postIdea(it) {
    const ctrl = typeof AbortController !== "undefined" ? new AbortController() : null;
    const timer = ctrl ? setTimeout(() => ctrl.abort(), 12000) : null;
    try {
      const res = await fetch(IDEAS_BASE + encodeURIComponent(it.id), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: it.text, ts: it.ts }),
        signal: ctrl ? ctrl.signal : undefined
      });
      return res.ok;
    } catch (e) { return false; }
    finally { if (timer) clearTimeout(timer); }
  }
  async function retryUnsent() {
    const list = loadIdeas();
    let changed = false;
    for (const it of list) {
      if (!it.sent) { const ok = await postIdea(it); if (ok) { it.sent = true; changed = true; } }
    }
    if (changed) { saveIdeas(list); renderIdeas(); }
  }
  function openIdeas() {
    $("ideasBackdrop").hidden = false; $("ideasDrawer").hidden = false;
    $("ideaStatus").textContent = "";
    renderIdeas();
    retryUnsent();
    setTimeout(() => { try { $("ideaText").focus({ preventScroll: true }); } catch (e) {} }, 50);
  }
  function closeIdeas() { $("ideasBackdrop").hidden = true; $("ideasDrawer").hidden = true; }
  $("ideasBtn").addEventListener("click", openIdeas);
  $("ideasClose").addEventListener("click", closeIdeas);
  $("ideasBackdrop").addEventListener("click", closeIdeas);
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && !$("ideasDrawer").hidden) closeIdeas(); });
  $("ideaText").addEventListener("input", () => { $("ideaCount").textContent = $("ideaText").value.length + "/280"; });
  let sending = false;
  $("ideaSend").addEventListener("click", async () => {
    if (sending) return;
    const text = $("ideaText").value.replace(/\s+/g, " ").trim().slice(0, 280);
    if (!text) { $("ideaStatus").textContent = "Type an idea first! 💭"; return; }
    sending = true; $("ideaSend").disabled = true;
    const it = { id: Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 8), text, ts: new Date().toISOString(), sent: false };
    const list = loadIdeas(); list.push(it); saveIdeas(list);
    $("ideaText").value = ""; $("ideaCount").textContent = "0/280";
    renderIdeas();
    $("ideaStatus").textContent = "Sending… ✨";
    const ok = await postIdea(it);
    if (ok) {
      const l2 = loadIdeas(); const f = l2.find((x) => x.id === it.id); if (f) f.sent = true; saveIdeas(l2);
      $("ideaStatus").textContent = "Sent! 💖";
    } else {
      $("ideaStatus").textContent = "Saved on this iPad 💖 We'll send it when you're online!";
    }
    renderIdeas();
    sending = false; $("ideaSend").disabled = false;
  });

  // ---------------------------------------------------------------- loop
  let last = performance.now();
  let frames = 0;
  function frame(now) {
    let dt = (now - last) / 1000; last = now;
    dt = clamp(dt, 0.001, 0.034);
    modes[mode].update(dt);
    updateParticles(dt);
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    ctx.clearRect(0, 0, W, H);
    modes[mode].draw(ctx);
    drawParticles(ctx);
    frames++;
    requestAnimationFrame(frame);
  }

  window.addEventListener("resize", resize);
  window.addEventListener("orientationchange", () => setTimeout(resize, 150));
  if (window.ResizeObserver) new ResizeObserver(() => resize()).observe(stage);
  resize();
  setMode("mochi");
  requestAnimationFrame(frame);

  // Debug/test hook (read-only state for automated checks; no data leaves the device)
  window.__squishy = {
    get mode() { return mode; },
    get frames() { return frames; },
    sound: Sound,
    popit, mochi, slime, plush,
    ideasBase: IDEAS_BASE
  };
})();
