  function tipsOn() { return !document.body.classList.contains("tips-off"); }
/* Saige's Squishy ASMR Touch Game.
   Privacy: zero device capture, zero recording, zero device info or personal tracking. The only network
   requests are same-origin files (sounds.json); when the 💡 Ideas box is used: one read of the
   ideas store when it opens, and one POST of the typed idea text when "Send Idea" is tapped; and a silent, throttled POST of
   numbers-only in-game counters (game opens, tool picks, pages started/completed, lastActive) to this world's private
   MantleDB namespace. No device info, no text, no photos/camera, no UI. */
(function () {
  "use strict";

  // ---------------------------------------------------------------- helpers
  const TAU = Math.PI * 2;
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const lerp = (a, b, t) => a + (b - a) * t;
  const rand = (a, b) => a + Math.random() * (b - a);
  const easeOutBack = (t) => { const c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2); };
  const $ = (id) => document.getElementById(id);

  // ---------------------------------------------------------------- private family usage counters (numbers only)
  // Strictly in-game input counts: game/room opens, tool selections, coloring pages started/completed, plus lastActive.
  // Zero device info, zero text, zero photos/camera, zero UI. Silent fire-and-forget POST (throttled, never blocks, offline-safe).
  const USAGE = (() => {
    const URL_SUM = "https://mantledb.sh/v2/saige-squishy-ideas/usage/summary", KEY = "squishyAsmr.usage.v1", ID = /^[a-z0-9][a-z0-9-]{0,31}$/, PID = /^[a-z0-9][a-z0-9-]{0,95}$/, GAP = 20 * 1000;
    let d = null, dirty = false, lastSent = 0, timer = 0;
    const n = (v) => (Number.isFinite(v) && v >= 0 ? Math.floor(v) : 0);
    function load() {
      if (d) return d; let v = null; try { v = JSON.parse(localStorage.getItem(KEY) || "null"); } catch (e) {}
      d = { opens: {}, tools: {}, started: 0, completed: 0, lastActive: "", pagesS: [], pagesC: [] };
      if (v && typeof v === "object") {
        for (const k of ["opens", "tools"]) if (v[k] && typeof v[k] === "object") for (const id of Object.keys(v[k]).slice(0, 60)) if (ID.test(id)) d[k][id] = n(v[k][id]);
        d.started = n(v.started); d.completed = n(v.completed); d.lastActive = typeof v.lastActive === "string" ? v.lastActive.slice(0, 30) : "";
        for (const k of ["pagesS", "pagesC"]) if (Array.isArray(v[k])) d[k] = v[k].filter((x) => typeof x === "string" && PID.test(x)).slice(-300);
      }
      return d;
    }
    function persist() { try { localStorage.setItem(KEY, JSON.stringify(d)); } catch (e) {} }
    function summary() {
      const s = load(), o = {}, t = {};
      for (const id of Object.keys(s.opens)) o[id] = n(s.opens[id]);
      for (const id of Object.keys(s.tools)) t[id] = n(s.tools[id]);
      return { schema: 1, lastActive: s.lastActive, opens: o, tools: t, pages: { started: n(s.started), completed: n(s.completed) } };
    }
    function send(final) {
      timer = 0; if (!dirty) return; dirty = false; lastSent = Date.now();
      try { fetch(URL_SUM, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(summary()), keepalive: !!final, credentials: "omit", cache: "no-store" }).catch(() => {}); } catch (e) {}
    }
    function bump() {
      const s = load(); s.lastActive = new Date().toISOString(); persist(); dirty = true;
      if (!timer) timer = setTimeout(() => send(false), Math.max(1500, GAP - (Date.now() - lastSent)));
    }
    const inc = (k, id) => { if (!ID.test(String(id))) return; const s = load(); if (!(id in s[k]) && Object.keys(s[k]).length >= 60) return; s[k][id] = n(s[k][id]) + 1; bump(); };
    const flush = () => { if (timer) { clearTimeout(timer); timer = 0; } send(true); };
    addEventListener("pagehide", flush);
    document.addEventListener("visibilitychange", () => { if (document.hidden) flush(); });
    return {
      open: (id) => inc("opens", id),
      tool: (id) => inc("tools", id),
      pageStarted: (id) => { const s = load(); if (!PID.test(String(id)) || s.pagesS.includes(id)) return; s.pagesS.push(id); s.pagesS = s.pagesS.slice(-300); s.started++; bump(); },
      pageCompleted: (id) => { const s = load(); if (!PID.test(String(id)) || s.pagesC.includes(id)) return; s.pagesC.push(id); s.pagesC = s.pagesC.slice(-300); s.completed++; bump(); },
      summary, flush
    };
  })();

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
    ac: null, master: null, limiter: null, buffers: { mochi: [], slime: [], pop: [], plush: [] },
    enabled: true, loaded: false, decoded: 0, failed: 0, plays: 0, lastKind: null,
    init() {
      if (this.ac) { if (this.ac.state === "suspended") this.ac.resume().catch(() => {}); return; }
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      try {
        this.ac = new AC();
        this.master = this.ac.createGain();
        this.master.gain.value = 0.55; // gentle, normalized level (safe listening)
        const comp = this.ac.createDynamicsCompressor(); // hard peak limiter: no sudden loud spikes on kids' headphones
        comp.threshold.value = -12; comp.knee.value = 4; comp.ratio.value = 20; comp.attack.value = 0.002; comp.release.value = 0.08;
        this.limiter = comp;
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
    // Dumpling unboxing: crisp paper/box crinkle (filtered noise bursts) + soft ASMR pop.
    unbox() {
      if (!this.enabled || !this.ac) return;
      const ac = this.ac, t = ac.currentTime;
      for (let i = 0; i < 9; i++) {
        const start = t + i * 0.028 + rand(0, 0.014);
        const dur = rand(0.025, 0.06);
        const len = Math.floor(ac.sampleRate * dur);
        const b = ac.createBuffer(1, len, ac.sampleRate);
        const d = b.getChannelData(0);
        for (let j = 0; j < len; j++) d[j] = (Math.random() * 2 - 1) * Math.pow(1 - j / len, 1.5);
        const s = ac.createBufferSource(); s.buffer = b;
        const flt = ac.createBiquadFilter(); flt.type = "bandpass";
        flt.frequency.value = rand(2200, 5200); flt.Q.value = 1.1;
        const g = ac.createGain(); g.gain.value = rand(0.22, 0.42);
        s.connect(flt); flt.connect(g); g.connect(this.master); s.start(start);
      }
      // soft pop as the lid lifts
      const tp = t + 0.26;
      const o = ac.createOscillator(); o.type = "sine";
      o.frequency.setValueAtTime(640, tp);
      o.frequency.exponentialRampToValueAtTime(190, tp + 0.09);
      const og = ac.createGain();
      og.gain.setValueAtTime(0.0001, tp);
      og.gain.exponentialRampToValueAtTime(0.34, tp + 0.005);
      og.gain.exponentialRampToValueAtTime(0.0001, tp + 0.14);
      o.connect(og); og.connect(this.master); o.start(tp); o.stop(tp + 0.16);
      // tiny sparkle chime for the reveal
      this.chime(t + 0.42);
      // layered with the real CC0 squishy clips
      this.play("pop", { vol: 0.5, rate: 1.1 });
      setTimeout(() => this.play("mochi", { vol: 0.5, rate: 0.95 }), 380);
    },
    setEnabled(on) {
      this.enabled = on;
      try { localStorage.setItem("squishyAsmr.sound", on ? "1" : "0"); } catch (e) {}
      const b = $("soundBtn");
      b.textContent = on ? "🔊" : "🔇";
      const sl = document.createElement("span");
      sl.className = "snd-lbl";
      sl.textContent = on ? " Sound On" : " Sound Off";
      b.appendChild(sl);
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

  // ---------------------------------------------------------------- BUBBLE POPPER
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
          const f = this.feel();
          acc[i] = -f.k * o[i] - f.d * v[i] + f.spring * (l + r - 2 * o[i]);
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


  // ---------------------------------------------------------------- MAKE YOUR OWN SLIME (custom slime studio inside Slime mode)
  // Saved locally only (numbers/text recipe in localStorage). No network, no camera, no recording.
  const SLIME_KEY = "saigesWorld.customSlimes.v1";
  const SLIME_BASES = [
    { id: "glossy", label: "Glossy", emoji: "✨", k: 34, d: 1.7, sug: "Mirror" },
    { id: "fluffy", label: "Fluffy Cloud", emoji: "☁️", k: 20, d: 2.9, sug: "Cloud" },
    { id: "jelly", label: "Clear Jelly", emoji: "🫧", k: 30, d: 1.0, sug: "Jelly" },
    { id: "butter", label: "Butter", emoji: "🧈", k: 24, d: 3.4, sug: "Butter" },
    { id: "foam", label: "Crunchy Foam", emoji: "🥣", k: 42, d: 2.2, sug: "Crunch" },
  ];
  const SLIME_COLORS = [
    { id: "pink", hex: "#ff8fc7", name: "Pink" }, { id: "purple", hex: "#b28dff", name: "Purple" },
    { id: "blue", hex: "#6cc4ff", name: "Blue" }, { id: "mint", hex: "#7fe3c0", name: "Mint" },
    { id: "yellow", hex: "#ffe066", name: "Yellow" }, { id: "orange", hex: "#ffb36b", name: "Orange" },
    { id: "red", hex: "#ff7b8a", name: "Red" }, { id: "white", hex: "#f6f1ff", name: "White" },
  ];
  const SLIME_MIXINS = [
    { id: "glitter", label: "Glitter", emoji: "✨" }, { id: "beads", label: "Foam Beads", emoji: "⚪" },
    { id: "stars", label: "Mini Stars", emoji: "⭐" }, { id: "hearts", label: "Hearts", emoji: "💗" },
    { id: "fruit", label: "Fruit Slices", emoji: "🍊" }, { id: "boba", label: "Boba Pearls", emoji: "🧋" },
  ];
  const SLIME_RAINBOW = ["#ff7b8a", "#ffb36b", "#ffe066", "#7fe3c0", "#6cc4ff", "#b28dff", "#ff8fc7"];
  const slimeBase = (id) => SLIME_BASES.find((b) => b.id === id) || SLIME_BASES[0];
  const slimeHex = (id) => (SLIME_COLORS.find((c) => c.id === id) || SLIME_COLORS[0]).hex;
  const slimeColorName = (id) => (SLIME_COLORS.find((c) => c.id === id) || SLIME_COLORS[0]).name;

  function normalizeSlime(s) {
    s = s && typeof s === "object" ? s : {};
    const base = SLIME_BASES.some((b) => b.id === s.base) ? s.base : "glossy";
    const style = ["one", "two", "rainbow"].includes(s.style) ? s.style : "one";
    const ok = (c) => SLIME_COLORS.some((x) => x.id === c);
    const c1 = ok(s.c1) ? s.c1 : "pink", c2 = ok(s.c2) ? s.c2 : "blue";
    const mixins = Array.isArray(s.mixins) ? s.mixins.filter((m) => SLIME_MIXINS.some((x) => x.id === m)) : [];
    const name = typeof s.name === "string" && s.name.trim() ? s.name.trim().slice(0, 24) : "My Slime";
    return { id: typeof s.id === "string" ? s.id : "sl" + Date.now().toString(36), name, base, style, c1, c2, mixins };
  }
  function loadCustomSlimes() {
    try { const v = JSON.parse(localStorage.getItem(SLIME_KEY) || "[]"); return Array.isArray(v) ? v.map(normalizeSlime) : []; } catch (_) { return []; }
  }
  function saveCustomSlimes(list) { try { localStorage.setItem(SLIME_KEY, JSON.stringify(list.slice(-16))); } catch (_) {} }
  function suggestSlimeName(r) {
    const b = slimeBase(r.base).sug;
    if (r.style === "rainbow") return "Rainbow " + b + " Slime";
    if (r.style === "two") return slimeColorName(r.c1) + " " + slimeColorName(r.c2) + " Swirl";
    return slimeColorName(r.c1) + " " + b + " Slime";
  }
  function slimePalette(r) {
    if (r.style === "rainbow") return SLIME_RAINBOW;
    if (r.style === "two") return [slimeHex(r.c1), slimeHex(r.c2)];
    return [slimeHex(r.c1)];
  }

  // deterministic layout of mix-ins (polar coords inside the slime), stable per recipe
  function slimeSeed(str) { let h = 2166136261; for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
  function slimeRng(seed) { let s = seed || 1; return () => { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; return (s >>> 0) / 4294967296; }; }
  const mixCache = new Map();
  function mixLayout(r) {
    const key = r.id + "|" + r.mixins.join(",") + "|" + r.base;
    if (mixCache.has(key)) return mixCache.get(key);
    const rnd = slimeRng(slimeSeed(key));
    const items = [];
    const add = (kind, n, smin, smax) => { for (let i = 0; i < n; i++) items.push({ kind, a: rnd() * TAU, d: Math.sqrt(rnd()) * 0.86, s: smin + rnd() * (smax - smin), p: rnd() * TAU, v: (rnd() - 0.5) * 0.12, t: rnd(), hue: Math.floor(rnd() * 6), spin: rnd() * TAU }); };
    if (r.base === "foam") add("foambead", 70, 0.035, 0.075);
    if (r.base === "fluffy") add("puff", 16, 0.16, 0.26);
    for (const m of r.mixins) {
      if (m === "glitter") add("glitter", 60, 0.012, 0.026);
      if (m === "beads") add("bead", 34, 0.035, 0.06);
      if (m === "stars") add("star", 11, 0.07, 0.1);
      if (m === "hearts") add("heart", 9, 0.07, 0.1);
      if (m === "fruit") add("fruit", 7, 0.1, 0.13);
      if (m === "boba") add("boba", 18, 0.045, 0.06);
    }
    if (r.base === "jelly") add("bubble", 12, 0.03, 0.08);
    if (mixCache.size > 40) mixCache.clear();
    mixCache.set(key, items);
    return items;
  }

  function heartPath(c, x, y, s, rot) {
    c.save(); c.translate(x, y); c.rotate(rot); c.beginPath();
    c.moveTo(0, s * 0.35);
    c.bezierCurveTo(-s * 1.1, -s * 0.35, -s * 0.5, -s * 1.05, 0, -s * 0.4);
    c.bezierCurveTo(s * 0.5, -s * 1.05, s * 1.1, -s * 0.35, 0, s * 0.35);
    c.closePath(); c.restore();
  }
  const FRUIT_COLS = [["#ffb347", "#ff8c1a"], ["#b6f08a", "#6ccf5a"], ["#ffe066", "#f5c400"], ["#ff9fc0", "#ff6f9c"], ["#d7b3ff", "#a97cf0"], ["#ff8f6b", "#f26a4b"]];

  // Draw the body + contents of a custom slime clipped to "path" (used for play + bowl preview).
  function drawCustomSlimeBody(c, r, path, cx, cy, R, t, swirl, alpha) {
    const pal = slimePalette(r);
    const base = r.base;
    c.save();
    c.globalAlpha = alpha == null ? 1 : alpha;
    // body fill
    let g;
    if (base === "jelly") {
      g = c.createRadialGradient(cx - R * 0.25, cy - R * 0.3, R * 0.05, cx, cy, R * 1.15);
      g.addColorStop(0, shade(pal[0], 0.55)); g.addColorStop(0.6, shade(pal[0], 0.15)); g.addColorStop(1, shade(pal[pal.length - 1], -0.12));
    } else if (base === "fluffy") {
      g = c.createRadialGradient(cx - R * 0.3, cy - R * 0.35, R * 0.1, cx, cy, R * 1.2);
      g.addColorStop(0, shade(pal[0], 0.62)); g.addColorStop(0.55, shade(pal[0], 0.32)); g.addColorStop(1, shade(pal[pal.length - 1], 0.08));
    } else if (base === "butter") {
      g = c.createRadialGradient(cx - R * 0.3, cy - R * 0.35, R * 0.1, cx, cy, R * 1.2);
      g.addColorStop(0, shade(pal[0], 0.42)); g.addColorStop(0.6, shade(pal[0], 0.12)); g.addColorStop(1, shade(pal[pal.length - 1], -0.1));
    } else {
      g = c.createRadialGradient(cx - R * 0.3, cy - R * 0.35, R * 0.1, cx, cy, R * 1.2);
      g.addColorStop(0, shade(pal[0], 0.38)); g.addColorStop(0.5, pal[0]); g.addColorStop(1, shade(pal[pal.length - 1], -0.22));
    }
    c.fillStyle = g;
    if (base === "jelly") { c.save(); c.globalAlpha *= 0.86; c.fill(path); c.restore(); } else c.fill(path);
    c.save();
    c.clip(path);

    // fluffy cloud puffs (soft matte blobs)
    const items = mixLayout(r);
    if (base === "fluffy") {
      for (const it of items) if (it.kind === "puff") {
        const a = it.a + t * it.v + swirl * 0.3;
        const x = cx + Math.cos(a) * it.d * R, y = cy + Math.sin(a) * it.d * R, rr = it.s * R * (1 + 0.05 * Math.sin(t * 1.5 + it.p));
        const pg = c.createRadialGradient(x - rr * 0.3, y - rr * 0.3, rr * 0.1, x, y, rr);
        pg.addColorStop(0, "rgba(255,255,255,0.85)"); pg.addColorStop(0.7, "rgba(255,255,255,0.35)"); pg.addColorStop(1, "rgba(255,255,255,0)");
        c.fillStyle = pg; c.beginPath(); c.arc(x, y, rr, 0, TAU); c.fill();
      }
    }

    // color swirls
    if (pal.length > 1) {
      const arms = r.style === "rainbow" ? 7 : 4;
      c.lineCap = "round";
      for (let arm = 0; arm < arms; arm++) {
        const col = r.style === "rainbow" ? pal[arm % pal.length] : pal[arm % 2 === 0 ? 1 : 0];
        c.beginPath();
        for (let k = 0; k <= 70; k++) {
          const tt = k / 70, a = swirl * 0.8 + arm * (TAU / arms) + tt * 4.6 + (base === "butter" ? Math.sin(tt * 6 + t) * 0.15 : 0), rr = tt * R * 1.02;
          const x = cx + Math.cos(a) * rr, y = cy + Math.sin(a) * rr * 0.94;
          if (k === 0) c.moveTo(x, y); else c.lineTo(x, y);
        }
        c.strokeStyle = col;
        c.globalAlpha = (alpha == null ? 1 : alpha) * (base === "jelly" ? 0.55 : base === "fluffy" ? 0.6 : base === "butter" ? 0.7 : 0.82);
        c.lineWidth = R * (base === "butter" ? 0.2 : 0.15);
        c.stroke();
      }
      c.globalAlpha = alpha == null ? 1 : alpha;
    } else if (base === "butter") {
      // soft creamy swirls in a lighter tone
      c.lineCap = "round";
      for (let arm = 0; arm < 3; arm++) {
        c.beginPath();
        for (let k = 0; k <= 60; k++) {
          const tt = k / 60, a = swirl * 0.5 + arm * (TAU / 3) + tt * 3.8, rr = tt * R * 0.95;
          const x = cx + Math.cos(a) * rr, y = cy + Math.sin(a) * rr * 0.94;
          if (k === 0) c.moveTo(x, y); else c.lineTo(x, y);
        }
        c.strokeStyle = shade(pal[0], 0.45); c.globalAlpha = (alpha == null ? 1 : alpha) * 0.55; c.lineWidth = R * 0.14; c.stroke();
      }
      c.globalAlpha = alpha == null ? 1 : alpha;
    }

    // mix-ins
    for (const it of items) {
      if (it.kind === "puff") continue;
      const a = it.a + t * it.v + swirl * 0.35;
      const x = cx + Math.cos(a) * it.d * R, y = cy + Math.sin(a) * it.d * R, s = it.s * R;
      if (it.kind === "foambead" || it.kind === "bead") {
        const cols = ["#ffffff", "#ffd6ec", "#d6f0ff", "#fff3bf", "#e3d6ff"];
        c.fillStyle = it.kind === "foambead" ? cols[Math.floor(it.t * cols.length)] : cols[(Math.floor(it.t * 97) % cols.length)];
        c.beginPath(); c.arc(x, y, s, 0, TAU); c.fill();
        c.lineWidth = Math.max(1, s * 0.18); c.strokeStyle = "rgba(150,110,160,0.35)"; c.stroke();
        c.fillStyle = "rgba(255,255,255,0.9)"; c.beginPath(); c.arc(x - s * 0.3, y - s * 0.3, s * 0.28, 0, TAU); c.fill();
      } else if (it.kind === "glitter") {
        const tw = 0.5 + 0.5 * Math.sin(t * 5 + it.p * 3);
        c.fillStyle = ["#ffffff", "#fff3a8", "#ffd1f0", "#c9f3ff"][Math.floor(it.t * 4)];
        c.globalAlpha = (alpha == null ? 1 : alpha) * (0.35 + 0.65 * tw);
        drawStar(c, x, y, s * (0.8 + tw * 0.9), it.spin + t * 0.6); c.fill();
        c.globalAlpha = alpha == null ? 1 : alpha;
      } else if (it.kind === "star") {
        c.fillStyle = "#ffe066"; drawStar(c, x, y, s, it.spin + swirl * 0.2); c.fill();
        c.lineWidth = Math.max(1, s * 0.14); c.strokeStyle = "#f0a800"; c.stroke();
      } else if (it.kind === "heart") {
        heartPath(c, x, y, s, Math.sin(it.spin) * 0.5); c.fillStyle = "#ff5f9e"; c.fill();
        c.lineWidth = Math.max(1, s * 0.14); c.strokeStyle = "#d63b7c"; c.stroke();
      } else if (it.kind === "fruit") {
        const fc = FRUIT_COLS[it.hue % FRUIT_COLS.length];
        c.save(); c.translate(x, y); c.rotate(it.spin + swirl * 0.2);
        c.fillStyle = fc[1]; c.beginPath(); c.arc(0, 0, s, 0, TAU); c.fill();
        c.fillStyle = "#fff9e6"; c.beginPath(); c.arc(0, 0, s * 0.82, 0, TAU); c.fill();
        c.fillStyle = fc[0];
        for (let k = 0; k < 6; k++) { const a0 = (k / 6) * TAU + 0.08, a1 = ((k + 1) / 6) * TAU - 0.08; c.beginPath(); c.moveTo(0, 0); c.arc(0, 0, s * 0.72, a0, a1); c.closePath(); c.fill(); }
        c.restore();
      } else if (it.kind === "boba") {
        c.fillStyle = "#3b2418"; c.beginPath(); c.arc(x, y, s, 0, TAU); c.fill();
        c.fillStyle = "#6b4632"; c.beginPath(); c.arc(x, y, s * 0.78, 0, TAU); c.fill();
        c.fillStyle = "rgba(255,255,255,0.75)"; c.beginPath(); c.arc(x - s * 0.32, y - s * 0.34, s * 0.24, 0, TAU); c.fill();
      } else if (it.kind === "bubble") {
        c.lineWidth = Math.max(1, s * 0.18); c.strokeStyle = "rgba(255,255,255,0.75)";
        c.beginPath(); c.arc(x, y, s, 0, TAU); c.stroke();
      }
    }

    // surface finish
    if (base === "glossy") {
      c.fillStyle = "rgba(255,255,255,0.62)";
      c.beginPath(); c.ellipse(cx - R * 0.38, cy - R * 0.48, R * 0.3, R * 0.13, -0.6, 0, TAU); c.fill();
      c.fillStyle = "rgba(255,255,255,0.45)";
      c.beginPath(); c.ellipse(cx - R * 0.12, cy - R * 0.62, R * 0.07, R * 0.04, -0.6, 0, TAU); c.fill();
      c.strokeStyle = "rgba(255,255,255,0.35)"; c.lineWidth = R * 0.05;
      c.beginPath(); c.ellipse(cx, cy, R * 0.78, R * 0.7, 0, Math.PI * 0.15, Math.PI * 0.42); c.stroke();
    } else if (base === "jelly") {
      // glassy crystal highlights + rim refraction
      c.fillStyle = "rgba(255,255,255,0.7)";
      c.beginPath(); c.ellipse(cx - R * 0.36, cy - R * 0.46, R * 0.22, R * 0.09, -0.6, 0, TAU); c.fill();
      c.strokeStyle = "rgba(255,255,255,0.55)"; c.lineWidth = R * 0.035;
      c.beginPath(); c.arc(cx, cy, R * 0.86, Math.PI * 1.05, Math.PI * 1.55); c.stroke();
      c.strokeStyle = "rgba(255,255,255,0.4)"; c.lineWidth = R * 0.06;
      c.beginPath(); c.arc(cx, cy, R * 0.8, Math.PI * 0.1, Math.PI * 0.45); c.stroke();
      const tw = 0.5 + 0.5 * Math.sin(t * 2.2);
      c.fillStyle = "rgba(255,255,255," + (0.5 + 0.4 * tw) + ")";
      drawStar(c, cx + R * 0.42, cy - R * 0.3, R * 0.07 * (0.7 + tw * 0.5), t * 0.4); c.fill();
    } else if (base === "butter") {
      c.fillStyle = "rgba(255,255,255,0.32)";
      c.beginPath(); c.ellipse(cx - R * 0.34, cy - R * 0.44, R * 0.26, R * 0.12, -0.6, 0, TAU); c.fill();
    } else if (base === "fluffy") {
      c.fillStyle = "rgba(255,255,255,0.35)";
      c.beginPath(); c.ellipse(cx - R * 0.3, cy - R * 0.42, R * 0.3, R * 0.16, -0.5, 0, TAU); c.fill();
    } else if (base === "foam") {
      c.fillStyle = "rgba(255,255,255,0.3)";
      c.beginPath(); c.ellipse(cx - R * 0.34, cy - R * 0.46, R * 0.22, R * 0.1, -0.6, 0, TAU); c.fill();
    }
    c.restore(); // clip
    c.lineWidth = base === "fluffy" ? 5 : 3;
    c.strokeStyle = base === "jelly" ? "rgba(255,255,255,0.8)" : base === "fluffy" ? "rgba(255,255,255,0.75)" : "rgba(255,255,255,0.55)";
    c.stroke(path);
    c.restore();
  }

  // ------------------------------------------------ sounds for mixing + crunch (synthesized, on-device)
  Sound.glug = function () {
    if (!this.enabled || !this.ac) return;
    const ac = this.ac, t0 = ac.currentTime;
    for (let i = 0; i < 5; i++) {
      const t = t0 + i * 0.13 + rand(0, 0.03);
      const o = ac.createOscillator(); o.type = "sine";
      const f = rand(180, 260);
      o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(f * 2.1, t + 0.09);
      const g = ac.createGain();
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.28, t + 0.015); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.12);
      o.connect(g); g.connect(this.master); o.start(t); o.stop(t + 0.14);
    }
    this.play("slime", { vol: 0.7, rate: 0.85 });
  };
  Sound.crunch = function (vol) {
    if (!this.enabled || !this.ac) return;
    const ac = this.ac, t = ac.currentTime;
    const n = 4 + ((Math.random() * 4) | 0);
    for (let i = 0; i < n; i++) {
      const start = t + i * rand(0.012, 0.03);
      const dur = rand(0.012, 0.035);
      const len = Math.floor(ac.sampleRate * dur);
      const b = ac.createBuffer(1, len, ac.sampleRate);
      const d = b.getChannelData(0);
      for (let j = 0; j < len; j++) d[j] = (Math.random() * 2 - 1) * Math.pow(1 - j / len, 2);
      const s = ac.createBufferSource(); s.buffer = b;
      const flt = ac.createBiquadFilter(); flt.type = "bandpass"; flt.frequency.value = rand(1800, 6000); flt.Q.value = 1.4;
      const g = ac.createGain(); g.gain.value = (vol == null ? 0.5 : vol) * rand(0.5, 1);
      s.connect(flt); flt.connect(g); g.connect(this.master); s.start(start);
    }
  };

  // ------------------------------------------------ slime state extensions
  Object.assign(slime, {
    custom: null,          // active custom slime recipe, or null = classic Galaxy Slime
    studio: null,          // studio state while mixing
    crunchPops: [],
    lastCrunch: 0,
    selectCustom(rec) {
      this.custom = rec ? normalizeSlime(rec) : null;
      this.studio = null;
      this.off.fill(0); this.vel.fill(0);
      this.crunchPops.length = 0;
      renderSlimeTools();
    },
    feel() {
      if (!this.custom || this.studio) return { k: 34, d: 1.7, pull: 1, spring: 520 };
      const b = slimeBase(this.custom.base);
      const pull = this.custom.base === "glossy" ? 1.15 : this.custom.base === "butter" ? 0.8 : this.custom.base === "fluffy" ? 0.9 : 1;
      return { k: b.k, d: b.d, pull, spring: this.custom.base === "jelly" ? 600 : 520 };
    },
  });

  // ------------------------------------------------ studio (mix a new slime on the canvas)
  const STUDIO_STEPS = [
    { id: "base", label: "1 · Base" }, { id: "color", label: "2 · Colors" }, { id: "mixins", label: "3 · Mix-Ins" },
    { id: "mix", label: "4 · Pour & Stir" }, { id: "save", label: "5 · Name & Save" },
  ];
  function openSlimeStudio(editRec) {
    const draft = editRec ? normalizeSlime(editRec) : normalizeSlime({ id: "draft", base: "glossy", style: "two", c1: "pink", c2: "blue", mixins: ["glitter"] });
    slime.studio = { step: "base", draft, editId: editRec ? editRec.id : null, poured: 0, pourAnim: null, stir: 0, stirAngle: 0, lastA: null, spoon: 0, name: editRec ? editRec.name : "", drops: [], t: 0, done: false };
    slime.pointers.clear();
    $("hint").classList.add("hide");
    renderSlimeTools();
  }
  function closeSlimeStudio() { slime.studio = null; slime.pointers.clear(); renderSlimeTools(); }
  function studioBowl() {
    const R = Math.min(W, H) * 0.33;
    return { cx: W / 2, cy: H * 0.5, R, rx: R * 1.18, ry: R * 0.98 };
  }
  function studioPour() {
    const s = slime.studio; if (!s) return;
    unlockSlimeAudio();
    s.pourAnim = { t: 0, dur: 1.3 };
    s.poured = Math.min(1, s.poured + 0.5);
    Sound.glug();
  }
  function studioStirBy(amount) {
    const s = slime.studio; if (!s) return;
    if (s.poured < 1) { studioPour(); }
    const before = s.stir;
    s.stir = Math.min(1, s.stir + amount);
    s.stirAngle += amount * 9;
    if (s.stir >= 1 && before < 1) {
      s.done = true;
      Sound.chime && Sound.ac && Sound.enabled && Sound.chime(Sound.ac.currentTime);
      for (let i = 0; i < 18; i++) sparkle(W / 2 + rand(-90, 90), H * 0.5 + rand(-70, 70), ["#fff7c2", "#ffd6ff", "#c2f0ff"][i % 3]);
      renderSlimeTools();
    } else if (Math.floor(before * 5) !== Math.floor(s.stir * 5)) renderSlimeTools();
    else updateStirMeter();
  }
  function unlockSlimeAudio() { try { Sound.init(); } catch (_) {} }

  // pointer handling while studio is open
  const studioPtrs = {
    down(id, x, y) {
      const s = slime.studio, b = studioBowl();
      unlockSlimeAudio();
      if (s.step !== "mix") return;
      if (Math.hypot((x - b.cx) / b.rx, (y - b.cy) / b.ry) > 1.25) return;
      s.lastA = Math.atan2(y - b.cy, x - b.cx);
      s.stirPtrs = s.stirPtrs || new Set(); s.stirPtrs.add(id);
    },
    move(id, x, y) {
      const s = slime.studio, b = studioBowl();
      if (s.step !== "mix" || !s.stirPtrs || !s.stirPtrs.has(id) || s.lastA == null) return;
      const a = Math.atan2(y - b.cy, x - b.cx);
      let da = a - s.lastA; if (da > Math.PI) da -= TAU; if (da < -Math.PI) da += TAU;
      s.lastA = a;
      const dist = Math.abs(da);
      if (dist > 0.005) {
        s.spoon = a;
        studioStirBy(dist * 0.075);
        if (performance.now() - (s.lastSnd || 0) > 280) { Sound.play("slime", { vol: 0.55, rate: 0.95 }); if (s.draft.base === "foam") Sound.crunch(0.35); s.lastSnd = performance.now(); }
      }
    },
    up(id) { const s = slime.studio; if (s && s.stirPtrs) s.stirPtrs.delete(id); if (s) s.lastA = null; },
  };

  function drawStudio(c) {
    const s = slime.studio, b = studioBowl();
    const r = s.draft;
    s.t += 0; // time advanced in update
    const cx = b.cx, cy = b.cy;
    // table shadow
    c.save();
    c.fillStyle = "rgba(120,70,140,0.13)";
    c.beginPath(); c.ellipse(cx, cy + b.ry * 1.02, b.rx * 1.05, b.ry * 0.2, 0, 0, TAU); c.fill();
    // bowl outer (glass)
    const bowl = new Path2D(); bowl.ellipse(cx, cy, b.rx, b.ry, 0, 0, TAU);
    const bg = c.createLinearGradient(cx, cy - b.ry, cx, cy + b.ry);
    bg.addColorStop(0, "rgba(255,255,255,0.95)"); bg.addColorStop(1, "rgba(226,214,255,0.9)");
    c.fillStyle = bg; c.fill(bowl);
    c.lineWidth = 5; c.strokeStyle = "rgba(255,255,255,0.95)"; c.stroke(bowl);
    c.lineWidth = 2; c.strokeStyle = "rgba(190,150,210,0.55)"; c.stroke(bowl);
    // inside
    const inner = new Path2D(); inner.ellipse(cx, cy, b.rx * 0.88, b.ry * 0.84, 0, 0, TAU);
    c.fillStyle = "rgba(250,246,255,0.95)"; c.fill(inner);

    const mixing = s.step === "mix" || s.step === "save";
    const mixed = mixing ? s.stir : 1; // before mixing step show the recipe preview fully mixed
    if (!mixing || s.poured > 0) {
      c.save(); c.clip(inner);
      // unmixed blobs -> mixed body
      const fillAmt = mixing ? s.poured : 1;
      const slimePath = new Path2D();
      const rr = b.R * 0.92 * (0.55 + 0.45 * fillAmt);
      slimePath.ellipse(cx, cy + b.ry * 0.04, rr * 1.02, rr * 0.86, 0, 0, TAU);
      if (mixed < 1) {
        // base puddle in first color, second color as separate blob that gets stirred in
        const pal = slimePalette(r);
        c.globalAlpha = 0.35 + 0.65 * mixed;
        drawCustomSlimeBody(c, r, slimePath, cx, cy, rr, s.t, s.stirAngle * 0.4 + s.t * 0.2, 1);
        c.globalAlpha = 1;
        if (pal.length > 0 && mixed < 0.98) {
          // unmixed dollops
          const dollops = r.style === "rainbow" ? SLIME_RAINBOW : r.style === "two" ? [slimeHex(r.c2), shade(slimeHex(r.c1), 0.3)] : [shade(slimeHex(r.c1), 0.35)];
          dollops.forEach((col, i) => {
            const a = s.stirAngle * 0.6 + (i / dollops.length) * TAU;
            const d = rr * 0.45 * (1 - mixed);
            const x = cx + Math.cos(a) * d, y = cy + Math.sin(a) * d * 0.8;
            c.globalAlpha = (1 - mixed) * 0.9;
            c.fillStyle = typeof col === "string" && col.startsWith("#") ? col : col;
            c.beginPath(); c.ellipse(x, y, rr * 0.3, rr * 0.24, a, 0, TAU); c.fill();
          });
          c.globalAlpha = 1;
        }
      } else {
        drawCustomSlimeBody(c, r, slimePath, cx, cy, rr, s.t, s.stirAngle * 0.4 + s.t * 0.2, 1);
      }
      c.restore();
    } else {
      c.fillStyle = "#b08ac0"; c.font = "800 " + Math.round(Math.min(W, H) * 0.05) + "px -apple-system, sans-serif";
      c.textAlign = "center"; c.textBaseline = "middle";
      c.fillText("Tap 🫗 Pour!", cx, cy);
    }

    // pour animation: bottle + stream + splashes
    if (s.pourAnim) {
      const p = s.pourAnim.t / s.pourAnim.dur;
      const bx = cx + b.rx * 0.55, by = cy - b.ry * 1.25 + Math.sin(p * Math.PI) * -6;
      c.save();
      c.translate(bx, by); c.rotate(-0.9 * Math.sin(Math.min(1, p * 1.4) * Math.PI));
      c.fillStyle = shade(slimeHex(r.c1), 0.1);
      roundRectPath(c, -16, -10, 32, 54, 9); c.fill();
      c.fillStyle = "#ffffff"; roundRectPath(c, -8, -26, 16, 18, 4); c.fill();
      c.restore();
      if (p > 0.1 && p < 0.9) {
        c.strokeStyle = slimeHex(r.style === "two" ? r.c2 : r.c1); c.lineWidth = 9; c.lineCap = "round";
        c.beginPath(); c.moveTo(bx - 18, by + 30); c.quadraticCurveTo(cx + 20, cy - b.ry * 0.5, cx + 6, cy - 4); c.stroke();
      }
    }
    // spoon while stirring
    if (s.step === "mix" && s.poured > 0 && s.stir < 1) {
      const a = s.spoon || -0.8;
      const sx = cx + Math.cos(a) * b.R * 0.5, sy = cy + Math.sin(a) * b.R * 0.4;
      c.save(); c.translate(sx, sy); c.rotate(a + Math.PI / 2);
      c.fillStyle = "#f3d9b1"; roundRectPath(c, -4, -b.R * 0.9, 8, b.R * 0.8, 4); c.fill();
      c.fillStyle = "#ffe9c9"; c.beginPath(); c.ellipse(0, 0, 13, 18, 0, 0, TAU); c.fill();
      c.restore();
    }
    // glass shine on bowl
    c.strokeStyle = "rgba(255,255,255,0.7)"; c.lineWidth = 6; c.lineCap = "round";
    c.beginPath(); c.ellipse(cx, cy, b.rx * 0.93, b.ry * 0.9, 0, Math.PI * 1.08, Math.PI * 1.42); c.stroke();

    // title / progress text at top of stage
    c.textAlign = "center"; c.textBaseline = "middle";
    c.font = "900 " + Math.round(Math.min(W * 0.06, 26)) + "px -apple-system, BlinkMacSystemFont, sans-serif";
    c.fillStyle = "#8a4f9a";
    const titles = { base: "🧪 Pick a Slime Base", color: "🎨 Pick Colors & Swirl", mixins: "💖 Pick Mix-Ins", mix: "🥣 Pour & Stir!", save: "🏷️ Name Your Slime" };
    c.fillText(titles[s.step] || "", W / 2, Math.max(22, H * 0.07));
    if (s.step === "mix") {
      const pct = Math.round(s.stir * 100);
      const bw = Math.min(W * 0.7, 300), bh = 18, x0 = W / 2 - bw / 2, y0 = H - Math.max(30, H * 0.08);
      c.fillStyle = "rgba(255,255,255,0.85)"; roundRectPath(c, x0, y0, bw, bh, bh / 2); c.fill();
      const mg = c.createLinearGradient(x0, 0, x0 + bw, 0); mg.addColorStop(0, "#ff9fd0"); mg.addColorStop(1, "#a98cf0");
      c.fillStyle = mg; if (pct > 0) { roundRectPath(c, x0, y0, Math.max(bh, bw * s.stir), bh, bh / 2); c.fill(); }
      c.font = "800 14px -apple-system, sans-serif"; c.fillStyle = "#8a4f9a";
      c.fillText(pct >= 100 ? "All mixed! 🎉 Tap Next" : "Mixed: " + pct + "%  ·  swirl your finger in the bowl", W / 2, y0 - 14);
    }
    if (s.step === "save") {
      c.font = "800 " + Math.round(Math.min(W * 0.05, 20)) + "px -apple-system, sans-serif"; c.fillStyle = "#8a4f9a";
      const nm = ($("slimeName") && $("slimeName").value.trim()) || suggestSlimeName(r);
      c.fillText("“" + nm + "”", W / 2, H - Math.max(26, H * 0.07));
    }
    c.restore();
  }
  function roundRectPath(c, x, y, w, h, r) {
    c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r);
    c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath();
  }

  // ------------------------------------------------ playable custom slime drawing
  function drawPlayCustomSlime(c) {
    const R = slime.R, r = slime.custom;
    c.save();
    c.fillStyle = "rgba(120,70,140,0.13)";
    c.beginPath(); c.ellipse(slime.cx, slime.cy + R * 1.02, R * 0.95, R * 0.15, 0, 0, TAU); c.fill();
    const path = slime.outline();
    drawCustomSlimeBody(c, r, path, slime.cx, slime.cy, R, slime.t, slime.swirl, 1);
    c.save(); c.clip(path);
    // gooey stretch blobs follow finger (tinted with the slime color)
    const pal = slimePalette(r);
    for (const b of slime.blobs) {
      const k = 1 - b.life / b.max;
      c.globalAlpha = 0.5 * k; c.fillStyle = shade(pal[0], 0.35);
      c.beginPath(); c.arc(b.x, b.y, b.r * (0.5 + 0.5 * k), 0, TAU); c.fill();
    }
    c.globalAlpha = 1;
    for (const tr of slime.trails) {
      if (tr.pts.length < 2) continue;
      const k = 1 - tr.life / tr.max;
      c.lineCap = "round"; c.lineJoin = "round";
      c.strokeStyle = "rgba(255,255,255," + ((r.base === "fluffy" ? 0.22 : 0.38) * k) + ")"; c.lineWidth = tr.w * k + 2;
      c.beginPath(); c.moveTo(tr.pts[0].x, tr.pts[0].y);
      for (let i = 1; i < tr.pts.length; i++) c.lineTo(tr.pts[i].x, tr.pts[i].y);
      c.stroke();
    }
    // crunch foam pops
    for (const p of slime.crunchPops) {
      const k = 1 - p.life / p.max;
      c.strokeStyle = "rgba(255,255,255," + (0.8 * k) + ")"; c.lineWidth = 2;
      c.beginPath(); c.arc(p.x, p.y, p.r * (1 + (1 - k) * 0.8), 0, TAU); c.stroke();
    }
    c.restore();
    // name tag
    c.font = "800 " + Math.round(Math.min(W * 0.042, 17)) + "px -apple-system, BlinkMacSystemFont, sans-serif";
    c.textAlign = "center"; c.textBaseline = "middle";
    const label = "🧪 " + r.name;
    const tw = c.measureText(label).width;
    const ly = Math.min(H - 18, slime.cy + R * 1.25);
    c.fillStyle = "rgba(255,255,255,0.82)"; roundRectPath(c, slime.cx - tw / 2 - 12, ly - 14, tw + 24, 28, 14); c.fill();
    c.fillStyle = "#8a4f9a"; c.fillText(label, slime.cx, ly + 1);
    c.restore();
  }

  // ------------------------------------------------ slime hooks (wrap original behavior; Galaxy stays unchanged)
  const _sl = { down: slime.down, move: slime.move, up: slime.up, update: slime.update, draw: slime.draw, enter: slime.enter, ripple: slime.ripple };
  slime.down = function (id, x, y) {
    if (this.studio) { studioPtrs.down(id, x, y); return; }
    _sl.down.call(this, id, x, y);
    if (this.custom && this.custom.base === "foam") { Sound.crunch(0.55); this.crunchPops.push({ x, y, r: 10, life: 0, max: 0.45 }); }
    if (this.custom && this.custom.base === "jelly") this.vwob += 2;
  };
  slime.move = function (id, x, y) {
    if (this.studio) { studioPtrs.move(id, x, y); return; }
    _sl.move.call(this, id, x, y);
    if (this.custom && this.custom.base === "foam" && performance.now() - this.lastCrunch > 140) { Sound.crunch(0.35); this.lastCrunch = performance.now(); this.crunchPops.push({ x, y, r: rand(6, 12), life: 0, max: 0.4 }); }
  };
  slime.up = function (id) {
    if (this.studio) { studioPtrs.up(id); return; }
    _sl.up.call(this, id);
    if (this.custom && this.custom.base === "fluffy") this.vwob -= 3; // pillowy bounce back
  };
  slime.update = function (dt) {
    if (this.studio) {
      const s = this.studio;
      s.t += dt;
      if (s.pourAnim) { s.pourAnim.t += dt; if (s.pourAnim.t >= s.pourAnim.dur) s.pourAnim = null; }
      this.t += dt;
      return;
    }
    _sl.update.call(this, dt);
    for (let i = this.crunchPops.length - 1; i >= 0; i--) { const p = this.crunchPops[i]; p.life += dt; if (p.life > p.max) this.crunchPops.splice(i, 1); }
  };
  slime.draw = function (c) {
    if (this.studio) { drawStudio(c); return; }
    if (this.custom) { drawPlayCustomSlime(c); return; }
    _sl.draw.call(this, c);
  };
  slime.enter = function () {
    _sl.enter.call(this);
    // restore last played custom slime if it still exists
    const list = loadCustomSlimes();
    if (this.custom && !list.some((x) => x.id === this.custom.id)) this.custom = null;
    renderSlimeTools();
  };
  slime.leave = function () { this.studio = null; this.pointers.clear(); };

  // ------------------------------------------------ bottom panel UI
  function el(tag, cls, text) { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  function slimeChip(label, opts) {
    const b = el("button", "sl-chip" + (opts.active ? " active" : "") + (opts.cls ? " " + opts.cls : ""));
    b.type = "button";
    if (opts.swatch) {
      const sw = el("span", "sl-swatch");
      sw.style.background = opts.swatch;
      b.appendChild(sw);
    }
    b.appendChild(el("span", "", label));
    b.setAttribute("aria-pressed", opts.active ? "true" : "false");
    if (opts.aria) b.setAttribute("aria-label", opts.aria);
    b.addEventListener("click", () => { unlockSlimeAudio(); opts.onClick(); });
    return b;
  }
  function swatchBg(r) {
    const pal = slimePalette(r);
    if (r.style === "rainbow") return "conic-gradient(" + SLIME_RAINBOW.join(",") + "," + SLIME_RAINBOW[0] + ")";
    if (r.style === "two") return "linear-gradient(135deg," + pal[0] + " 0 50%," + pal[1] + " 50% 100%)";
    return pal[0];
  }
  let pendingDelete = null;
  function renderSlimeShelf(host) {
    const shelf = el("div", "sl-shelf");
    shelf.id = "slimeShelf";
    shelf.setAttribute("role", "group"); shelf.setAttribute("aria-label", "Slime shelf");
    const mix = el("button", "mini-pill sl-mix", "🧪 Mix New Slime!");
    mix.type = "button"; mix.id = "mixSlimeBtn";
    mix.addEventListener("click", () => { unlockSlimeAudio(); openSlimeStudio(null); });
    shelf.appendChild(mix);
    shelf.appendChild(slimeChip("🌌 Galaxy", { active: !slime.custom, onClick: () => slime.selectCustom(null), aria: "Galaxy Slime" }));
    for (const rec of loadCustomSlimes()) {
      const wrap = el("span", "sl-saved" + (slime.custom && slime.custom.id === rec.id ? " active" : ""));
      const chip = slimeChip(rec.name, { active: slime.custom && slime.custom.id === rec.id, swatch: swatchBg(rec), onClick: () => { slime.selectCustom(rec); Sound.play("slime", { vol: 0.6 }); }, aria: "Play " + rec.name });
      chip.dataset.slimeId = rec.id;
      wrap.appendChild(chip);
      const del = el("button", "sl-del", pendingDelete === rec.id ? "Delete?" : "✕");
      del.type = "button"; del.setAttribute("aria-label", "Delete " + rec.name);
      del.addEventListener("click", (e) => {
        e.stopPropagation();
        if (pendingDelete !== rec.id) { pendingDelete = rec.id; renderSlimeTools(); setTimeout(() => { if (pendingDelete === rec.id) { pendingDelete = null; renderSlimeTools(); } }, 2600); return; }
        pendingDelete = null;
        saveCustomSlimes(loadCustomSlimes().filter((x) => x.id !== rec.id));
        if (slime.custom && slime.custom.id === rec.id) slime.custom = null;
        renderSlimeTools();
      });
      wrap.appendChild(del);
      shelf.appendChild(wrap);
    }
    host.appendChild(shelf);
  }
  function updateStirMeter() { /* meter is drawn on canvas */ }
  function renderSlimeTools() {
    const host = $("slimeTools"); if (!host) return;
    if (mode !== "slime") { host.hidden = true; return; }
    host.hidden = false;
    $("modeLabel").hidden = true;
    host.textContent = "";
    const s = slime.studio;
    if (!s) { renderSlimeShelf(host); return; }
    const r = s.draft;
    // step tabs + nav
    const tabs = el("div", "studio-tabs sl-steps");
    STUDIO_STEPS.forEach((st) => {
      const t = slimeChip(st.label, { active: s.step === st.id, onClick: () => { s.step = st.id; if (st.id === "save" && !$("slimeName")) {} renderSlimeTools(); } });
      t.dataset.step = st.id;
      tabs.appendChild(t);
    });
    host.appendChild(tabs);
    const opts = el("div", "studio-opts sl-opts");
    opts.id = "slimeOpts";
    if (s.step === "base") {
      for (const b of SLIME_BASES) opts.appendChild(slimeChip(b.emoji + " " + b.label, { active: r.base === b.id, onClick: () => { r.base = b.id; Sound.play(b.id === "foam" ? "pop" : "slime", { vol: 0.6 }); if (b.id === "foam") Sound.crunch(0.5); renderSlimeTools(); } }));
    } else if (s.step === "color") {
      const styles = el("div", "sl-group");
      styles.appendChild(slimeChip("1 Color", { active: r.style === "one", onClick: () => { r.style = "one"; renderSlimeTools(); } }));
      styles.appendChild(slimeChip("2-Color Swirl", { active: r.style === "two", onClick: () => { r.style = "two"; renderSlimeTools(); } }));
      styles.appendChild(slimeChip("🌈 Rainbow", { active: r.style === "rainbow", onClick: () => { r.style = "rainbow"; renderSlimeTools(); } }));
      opts.appendChild(styles);
      if (r.style !== "rainbow") {
        const pick = (key) => {
          const g = el("div", "sl-group");
          if (r.style === "two") g.appendChild(el("span", "sl-lbl", key === "c1" ? "A" : "B"));
          for (const col of SLIME_COLORS) {
            const b = el("button", "sl-color" + (r[key] === col.id ? " active" : ""));
            b.type = "button"; b.style.background = col.hex; b.setAttribute("aria-label", (key === "c2" ? "Swirl color B " : "Color ") + col.name);
            b.dataset.color = col.id; b.dataset.key = key;
            b.addEventListener("click", () => { unlockSlimeAudio(); r[key] = col.id; Sound.play("mochi", { vol: 0.4, rate: 1.2 }); renderSlimeTools(); });
            g.appendChild(b);
          }
          opts.appendChild(g);
        };
        pick("c1");
        if (r.style === "two") pick("c2");
      }
    } else if (s.step === "mixins") {
      for (const m of SLIME_MIXINS) {
        const on = r.mixins.includes(m.id);
        opts.appendChild(slimeChip(m.emoji + " " + m.label + (on ? " ✓" : ""), { active: on, onClick: () => { r.mixins = on ? r.mixins.filter((x) => x !== m.id) : r.mixins.concat([m.id]); Sound.play("pop", { vol: 0.35, rate: 1.3 }); renderSlimeTools(); } }));
      }
    } else if (s.step === "mix") {
      const pour = el("button", "mini-pill sl-pour", s.poured >= 1 ? "🫗 Poured ✓" : "🫗 Pour");
      pour.type = "button"; pour.id = "slimePourBtn";
      pour.addEventListener("click", () => { studioPour(); renderSlimeTools(); });
      const stir = el("button", "mini-pill sl-stir", "🥄 Stir!");
      stir.type = "button"; stir.id = "slimeStirBtn";
      stir.addEventListener("click", () => { unlockSlimeAudio(); studioStirBy(0.2); Sound.play("slime", { vol: 0.6 }); if (s.draft.base === "foam") Sound.crunch(0.4); renderSlimeTools(); });
      const meter = el("span", "counter sl-meter", "Mixed: " + Math.round(s.stir * 100) + "%");
      meter.id = "slimeMeter";
      opts.appendChild(pour); opts.appendChild(stir); opts.appendChild(meter);
    } else if (s.step === "save") {
      const inp = el("input", "sl-name");
      inp.id = "slimeName"; inp.type = "text"; inp.maxLength = 24; inp.autocomplete = "off";
      inp.placeholder = suggestSlimeName(r);
      inp.value = s.name || "";
      inp.setAttribute("aria-label", "Name your slime");
      inp.addEventListener("input", () => { s.name = inp.value; });
      const save = el("button", "mini-pill sl-save", "💾 Save & Play!");
      save.type = "button"; save.id = "slimeSaveBtn";
      save.addEventListener("click", () => {
        unlockSlimeAudio();
        const name = (inp.value || "").trim().slice(0, 24) || suggestSlimeName(r);
        const list = loadCustomSlimes();
        const id = s.editId || ("sl" + Date.now().toString(36) + Math.floor(Math.random() * 1296).toString(36));
        const rec = normalizeSlime({ ...r, id, name });
        const i = list.findIndex((x) => x.id === id);
        if (i >= 0) list[i] = rec; else list.push(rec);
        saveCustomSlimes(list);
        slime.selectCustom(rec);
        Sound.play("slime", { vol: 0.8 });
        if (Sound.ac && Sound.enabled) Sound.chime(Sound.ac.currentTime + 0.05);
        const h = $("hint"); h.textContent = "Poke, stretch & swirl " + rec.name + "!"; h.classList.remove("hide");
        clearTimeout(setMode.t); setMode.t = setTimeout(() => h.classList.add("hide"), 2600);
      });
      opts.appendChild(inp); opts.appendChild(save);
    }
    host.appendChild(opts);
    // footer nav
    const nav = el("div", "sl-nav");
    const idx = STUDIO_STEPS.findIndex((x) => x.id === s.step);
    const cancel = el("button", "mini-pill sl-cancel", "✕ Cancel");
    cancel.type = "button"; cancel.id = "slimeCancelBtn";
    cancel.addEventListener("click", () => closeSlimeStudio());
    nav.appendChild(cancel);
    if (idx > 0) {
      const back = el("button", "mini-pill", "‹ Back"); back.type = "button"; back.id = "slimeBackBtn";
      back.addEventListener("click", () => { s.step = STUDIO_STEPS[idx - 1].id; renderSlimeTools(); });
      nav.appendChild(back);
    }
    if (idx < STUDIO_STEPS.length - 1) {
      const next = el("button", "mini-pill accent", "Next ›"); next.type = "button"; next.id = "slimeNextBtn";
      next.addEventListener("click", () => {
        s.step = STUDIO_STEPS[idx + 1].id;
        if (s.step === "mix" && s.poured === 0) { /* wait for pour */ }
        renderSlimeTools();
      });
      nav.appendChild(next);
    }
    host.appendChild(nav);
  }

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

  const DUMPLING_DEX_KEY = "saigesWorld.dumplingDex.v1";
  // ---------------------------------------------------------------- 5. SQUISHY DUMPLINGS (+ Dumpling Unboxing)
  const DUMPLING_FLAVORS = [
    { id: "pork",       name: "Classic Cream Pork Bao",    short: "Pork",    rarity: "Common",      w: 22, tint: "#fff6e6", shade: "#f2d8c2", pleat: "rgba(204,165,136,0.55)", outline: "rgba(210,170,140,0.45)" },
    { id: "matcha",     name: "Matcha Green Tea Bao",      short: "Matcha",  rarity: "Common",      w: 22, tint: "#cdeeb2", shade: "#9ccc78", pleat: "rgba(110,160,80,0.6)",   outline: "rgba(130,175,95,0.5)" },
    { id: "strawberry", name: "Strawberry Mochi Dumpling", short: "Berry",   rarity: "Common",      w: 22, tint: "#ffc9da", shade: "#f2a0ba", pleat: "rgba(215,120,155,0.55)", outline: "rgba(220,140,170,0.5)" },
    { id: "taro",       name: "Taro Lavender Dumpling",    short: "Taro",    rarity: "Common",      w: 20, tint: "#e2d4f8", shade: "#bda6e2", pleat: "rgba(150,120,200,0.55)", outline: "rgba(160,135,205,0.5)" },
    { id: "peach",      name: "Peach Blossom Dumpling",    short: "Peach",   rarity: "Uncommon",    w: 12, tint: "#ffd3bf", shade: "#f5a98c", pleat: "rgba(220,140,110,0.55)", outline: "rgba(225,150,120,0.5)" },
    { id: "mango",      name: "Honey Mango Dumpling",      short: "Mango",   rarity: "Uncommon",    w: 11, tint: "#ffe08a", shade: "#f0b84a", pleat: "rgba(205,150,40,0.55)",  outline: "rgba(215,160,50,0.5)" },
    { id: "galaxy",     name: "Sparkly Galaxy Dumpling",   short: "Galaxy",  rarity: "Rare ✨",      w: 6,  tint: "#8f7be8", shade: "#4b3a9e", pleat: "rgba(220,210,255,0.7)",  outline: "rgba(200,185,255,0.6)", dark: true },
    { id: "golden",     name: "Golden Crown Dumpling",     short: "Crown",   rarity: "Super Rare 👑", w: 3, tint: "#ffd95e", shade: "#e0a21e", pleat: "rgba(190,130,20,0.6)", outline: "rgba(200,145,30,0.6)" },
  ];
  const flavorById = (id) => DUMPLING_FLAVORS.find((f) => f.id === id) || DUMPLING_FLAVORS[0];
  function pickFlavor() {
    let total = 0; for (const f of DUMPLING_FLAVORS) total += f.w;
    let r = Math.random() * total;
    for (const f of DUMPLING_FLAVORS) { r -= f.w; if (r <= 0) return f; }
    return DUMPLING_FLAVORS[0];
  }
  const dumplings = {
    items: [],
    steam: [],
    basketR: 120,
    cx: 150, cy: 150,
    ptrs: new Map(),
    steamTimer: 0,
    dex: [],
    box: null,          // unboxing state: { state: "enter"|"wait"|"open"|"reveal", t, prizes, newIds, lidDrag, ptr }
    mini: null,         // { x, y, r } little mystery steamer on the canvas
    promoT: 3,
    layout: [
      [4, [[-0.36, -0.28], [0.36, -0.26], [-0.34, 0.30], [0.36, 0.32]]],
      [3, [[-0.40, -0.18], [0.40, -0.18], [0.0, 0.36]]],
    ],
    makeItem(i, flavorId, off) {
      return {
        id: i, flavor: flavorId, ox: off[0], oy: off[1],
        x: 0, y: 0, dx: 0, dy: 0, vdx: 0, vdy: 0,
        sx: 1, sy: 1, vsx: 0, vsy: 0, rot: 0, vrot: 0,
        happy: 0, drop: 0, dropDelay: 0,
      };
    },
    resize() {
      this.cx = W / 2;
      this.cy = H / 2 + 8;
      this.basketR = Math.min(W, H) * 0.40;
      const n = this.items.length || 4;
      if (!this.items.length) {
        const offs = this.layout[0][1];
        const start = ["pork", "pork", "strawberry", "strawberry"];
        for (let i = 0; i < 4; i++) this.items.push(this.makeItem(i, start[i], offs[i]));
      } else {
        const lay = this.layout.find((l) => l[0] === n) || this.layout[0];
        this.items.forEach((d, i) => { d.ox = lay[1][i % lay[1].length][0]; d.oy = lay[1][i % lay[1].length][1]; });
      }
      for (const d of this.items) {
        d.x = this.cx + d.ox * this.basketR;
        d.y = this.cy + d.oy * this.basketR;
      }
      const mr = clamp(Math.min(W, H) * 0.105, 30, 46);
      this.mini = { x: W - mr - 8, y: mr + 10, r: mr };
    },
    enter() {
      this.loadDex();
      this.resize(); this.ptrs.clear();
      this.updateTools();
    },
    leave() { this.box = null; this.ptrs.clear(); },
    // ---- collection (localStorage only, stays on this device)
    loadDex() {
      try {
        const v = JSON.parse(localStorage.getItem(DUMPLING_DEX_KEY) || "[]");
        this.dex = Array.isArray(v) ? v.filter((id) => DUMPLING_FLAVORS.some((f) => f.id === id)) : [];
      } catch (e) { this.dex = []; }
    },
    saveDex() { try { localStorage.setItem(DUMPLING_DEX_KEY, JSON.stringify(this.dex)); } catch (e) {} },
    updateTools() {
      const c = $("dumplingCount");
      if (c) c.textContent = "Collected: " + this.dex.length + " / " + DUMPLING_FLAVORS.length;
      const strip = $("dumplingDex");
      if (strip) {
        strip.textContent = "";
        for (const f of DUMPLING_FLAVORS) {
          const s = document.createElement("span");
          const got = this.dex.includes(f.id);
          s.className = "dexdot" + (got ? " got" : "") + (f.id === "golden" ? " gold" : "") + (f.id === "galaxy" ? " galaxy" : "");
          s.style.setProperty("--dc", f.tint);
          s.title = got ? f.name : "???";
          strip.appendChild(s);
        }
      }
    },
    // ---- unboxing flow
    boxGeom() {
      const R = this.basketR;
      return { x: this.cx, y: this.cy - R * 0.02, rw: R * 0.92, rh: R * 0.62 };
    },
    startUnbox() {
      if (this.box && this.box.state !== "reveal") return;
      if (this.box && this.box.state === "reveal" && this.box.t < 1.2) return;
      this.ptrs.clear();
      const n = Math.random() < 0.5 ? 3 : 4;
      const prizes = [];
      for (let i = 0; i < n; i++) prizes.push(pickFlavor().id);
      // make sure very long streaks still let rare ones show up sometimes: nothing forced, just random
      this.box = { state: "enter", t: 0, prizes, newIds: [], lidDrag: 0, ptr: null, opened: false, steamDone: false };
      Sound.play("plush", { vol: 0.35, rate: 1.2 });
    },
    openBox() {
      const b = this.box;
      if (!b || b.opened) return;
      b.opened = true; b.state = "open"; b.t = 0; b.lidDrag = 0; b.ptr = null;
      Sound.unbox();
      const g = this.boxGeom();
      this.spawnSteam(g.x, g.y - g.rh * 0.3, 16);
      burst(g.x, g.y - g.rh * 0.4, 26, CONFETTI, { shape: "star", sp1: 260, up: 160, g: 300, max: 1.3, size: 9 });
      burst(g.x, g.y - g.rh * 0.2, 18, ["#ffd6ec", "#fff3b0", "#c9f7e3", "#d9ccff"], { sp1: 220, up: 120, g: 340, max: 1.1 });
      ring(g.x, g.y - g.rh * 0.2, "#ffe8a3", g.rw * 1.2, 0.6);
      // collection update
      const newIds = [];
      for (const id of b.prizes) {
        if (!this.dex.includes(id)) { this.dex.push(id); if (!newIds.includes(id)) newIds.push(id); }
      }
      b.newIds = newIds;
      if (newIds.length) this.saveDex();
      this.updateTools();
    },
    revealToBasket() {
      const b = this.box;
      const n = b.prizes.length;
      const lay = this.layout.find((l) => l[0] === n) || this.layout[0];
      this.items = b.prizes.map((fid, i) => {
        const d = this.makeItem(i, fid, lay[1][i]);
        d.x = this.cx + d.ox * this.basketR;
        d.y = this.cy + d.oy * this.basketR;
        d.drop = 1; d.dropDelay = i * 0.12;
        d.happy = 1.4;
        return d;
      });
      b.state = "reveal"; b.t = 0;
    },
    bestPrize(b) {
      let best = b.prizes[0];
      for (const id of b.prizes) if (flavorById(id).w < flavorById(best).w) best = id;
      return flavorById(best);
    },
    pick(x, y) {
      const r = this.basketR * (this.items.length === 3 ? 0.36 : 0.33);
      let best = null, bd = r * 1.15;
      for (const d of this.items) {
        const dist = Math.hypot(x - (d.x + d.dx), y - (d.y + d.dy));
        if (dist < bd) { bd = dist; best = d; }
      }
      return best;
    },
    spawnSteam(x, y, n) {
      for (let i = 0; i < n; i++) {
        this.steam.push({
          x: x + rand(-18, 18), y: y - rand(8, 22),
          vx: rand(-12, 12), vy: -rand(28, 56),
          r: rand(9, 18), life: 0, max: rand(1.1, 1.9),
        });
      }
    },
    hitMini(x, y) {
      const m = this.mini; if (!m) return false;
      return Math.hypot(x - m.x, y - m.y) < m.r * 1.25;
    },
    down(id, x, y) {
      const b = this.box;
      if (b && b.state !== "reveal") {
        if (b.state === "wait") b.ptr = { id, sx: x, sy: y, moved: 0 };
        return;
      }
      if (!b && this.hitMini(x, y)) { this.startUnbox(); return; }
      if (b && b.state === "reveal" && this.hitMini(x, y) && b.t > 1.2) { this.box = null; this.startUnbox(); return; }
      const d = this.pick(x, y);
      if (!d) return;
      this.ptrs.set(id, { d, lx: x, ly: y });
      d.sx = 1.24; d.sy = 0.74; d.vsx += 2.2; d.vsy -= 2.4;
      d.vrot += rand(-2.2, 2.2);
      d.happy = 1.1;
      Sound.play("mochi", { vol: 0.72, rate: 1.02 + d.id * 0.06 });
      this.spawnSteam(d.x + d.dx, d.y + d.dy, 4);
      burst(x, y, 7, ["#fff6e6", "#ffd6ec", "#ffe8a3"], { shape: "star", sp1: 140, g: 50, max: 0.55 });
    },
    move(id, x, y) {
      const b = this.box;
      if (b && b.ptr && b.ptr.id === id && b.state === "wait") {
        const up = b.ptr.sy - y;
        b.lidDrag = clamp(up, 0, 60);
        b.ptr.moved = Math.max(b.ptr.moved, Math.hypot(x - b.ptr.sx, y - b.ptr.sy));
        if (up > 34) this.openBox();
        return;
      }
      const p = this.ptrs.get(id); if (!p) return;
      const d = p.d;
      const mx = x - p.lx, my = y - p.ly;
      p.lx = x; p.ly = y;
      d.dx = clamp(d.dx + mx * 0.45, -28, 28);
      d.dy = clamp(d.dy + my * 0.45, -28, 28);
      d.sx = clamp(1 + Math.abs(mx) * 0.015, 0.85, 1.32);
      d.sy = clamp(1 - Math.abs(my) * 0.012, 0.72, 1.18);
      if (Math.hypot(mx, my) > 6 && Math.random() < 0.35) this.spawnSteam(d.x + d.dx, d.y + d.dy, 1);
    },
    up(id) {
      const b = this.box;
      if (b && b.ptr && b.ptr.id === id) {
        const tap = b.ptr.moved < 12;
        b.ptr = null; b.lidDrag = 0;
        if (b.state === "wait" && tap) this.openBox();
        return;
      }
      const p = this.ptrs.get(id); if (!p) return;
      this.ptrs.delete(id);
      const d = p.d;
      d.vsx += (1 - d.sx) * 12; d.vsy += (1 - d.sy) * 12;
      d.happy = 1.3;
      Sound.play("pop", { vol: 0.45, rate: 1.18 });
    },
    update(dt) {
      this.steamTimer += dt;
      if (this.steamTimer > 0.42) {
        this.steamTimer = 0;
        const d = this.items[Math.floor(Math.random() * this.items.length)];
        if (d) this.spawnSteam(d.x + d.dx, d.y + d.dy, 1);
      }
      this.promoT += dt;
      const b = this.box;
      if (b) {
        b.t += dt;
        if (b.state === "enter" && b.t >= 0.55) { b.state = "wait"; b.t = 0; }
        else if (b.state === "open") {
          if (b.t < 0.9 && Math.random() < 0.5) { const g = this.boxGeom(); this.spawnSteam(g.x + rand(-g.rw * 0.5, g.rw * 0.5), g.y - g.rh * 0.3, 1); }
          if (b.t >= 1.0) this.revealToBasket();
        } else if (b.state === "reveal" && b.t >= 3.4) { this.box = null; }
      }
      for (let i = this.steam.length - 1; i >= 0; i--) {
        const s = this.steam[i];
        s.life += dt;
        if (s.life >= s.max) { this.steam.splice(i, 1); continue; }
        s.x += (s.vx + Math.sin(s.life * 4) * 10) * dt;
        s.y += s.vy * dt;
        s.r += 8 * dt;
      }
      for (const d of this.items) {
        if (d.drop > 0) {
          if (d.dropDelay > 0) d.dropDelay -= dt;
          else {
            d.drop = Math.max(0, d.drop - dt / 0.55);
            if (d.drop === 0) { d.vsy -= 3; d.vsx += 2; Sound.play("pop", { vol: 0.3, rate: 1.3 }); }
          }
        }
        d.vdx += (-120 * d.dx - 7 * d.vdx) * dt; d.dx += d.vdx * dt;
        d.vdy += (-120 * d.dy - 7 * d.vdy) * dt; d.dy += d.vdy * dt;
        d.vsx += (-160 * (d.sx - 1) - 6.5 * d.vsx) * dt; d.sx += d.vsx * dt;
        d.vsy += (-160 * (d.sy - 1) - 6.5 * d.vsy) * dt; d.sy += d.vsy * dt;
        d.vrot += (-90 * d.rot - 6 * d.vrot) * dt; d.rot += d.vrot * dt;
        d.happy = Math.max(0, d.happy - dt);
      }
    },
    drawBasket(c) {
      const R = this.basketR;
      c.save();
      c.translate(this.cx, this.cy);
      c.fillStyle = "rgba(130, 88, 60, 0.14)";
      c.beginPath(); c.ellipse(0, R * 0.94, R * 0.95, R * 0.16, 0, 0, TAU); c.fill();
      const rimG = c.createRadialGradient(-R * 0.25, -R * 0.25, R * 0.1, 0, 0, R * 1.06);
      rimG.addColorStop(0, "#f2cf96"); rimG.addColorStop(0.8, "#d9a964"); rimG.addColorStop(1, "#b88240");
      c.fillStyle = rimG;
      c.beginPath(); c.arc(0, 0, R * 1.04, 0, TAU); c.fill();
      const inG = c.createRadialGradient(0, 0, R * 0.1, 0, 0, R * 0.9);
      inG.addColorStop(0, "#f8e2b8"); inG.addColorStop(1, "#cfa060");
      c.fillStyle = inG;
      c.beginPath(); c.arc(0, 0, R * 0.89, 0, TAU); c.fill();
      c.fillStyle = "rgba(255,250,240,0.58)";
      c.beginPath(); c.arc(0, 0, R * 0.84, 0, TAU); c.fill();
      c.strokeStyle = "rgba(184, 130, 64, 0.35)";
      c.lineWidth = 3;
      c.beginPath(); c.arc(0, 0, R * 0.89, 0, TAU); c.stroke();
      c.restore();
    },
    drawDumpling(c, d, dr, opt) {
      const f = flavorById(d.flavor);
      opt = opt || {};
      c.save();
      c.translate(opt.x != null ? opt.x : d.x + d.dx, opt.y != null ? opt.y : d.y + d.dy);
      c.rotate(d.rot || 0);
      let dropScale = 1, dropY = 0;
      if (d.drop > 0) {
        const p = 1 - d.drop; // 0 -> 1
        dropY = -this.basketR * 1.6 * d.drop * d.drop;
        dropScale = 0.55 + 0.45 * easeOutBack(p);
      }
      c.translate(0, dropY);
      c.scale((d.sx || 1) * dropScale, (d.sy || 1) * dropScale);
      if (opt.scale) c.scale(opt.scale, opt.scale);

      c.fillStyle = "rgba(130, 88, 60, 0.16)";
      c.beginPath(); c.ellipse(0, dr * 0.62 - dropY * 0.3, dr * 0.92, dr * 0.32, 0, 0, TAU); c.fill();

      const g = c.createRadialGradient(-dr * 0.3, -dr * 0.35, dr * 0.1, 0, 0, dr * 1.15);
      if (f.id === "golden") { g.addColorStop(0, "#fff7cf"); g.addColorStop(0.5, f.tint); g.addColorStop(1, f.shade); }
      else if (f.id === "galaxy") { g.addColorStop(0, "#c9bcff"); g.addColorStop(0.5, f.tint); g.addColorStop(1, f.shade); }
      else { g.addColorStop(0, "#ffffff"); g.addColorStop(0.55, f.tint); g.addColorStop(1, f.shade); }
      c.fillStyle = g;
      c.beginPath();
      c.moveTo(-dr * 0.96, dr * 0.25);
      c.bezierCurveTo(-dr * 1.05, -dr * 0.65, -dr * 0.32, -dr * 0.96, 0, -dr * 1.05);
      c.bezierCurveTo(dr * 0.32, -dr * 0.96, dr * 1.05, -dr * 0.65, dr * 0.96, dr * 0.25);
      c.bezierCurveTo(dr * 0.88, dr * 0.78, -dr * 0.88, dr * 0.78, -dr * 0.96, dr * 0.25);
      c.closePath();
      c.fill();
      c.strokeStyle = f.outline;
      c.lineWidth = 2;
      c.stroke();

      // galaxy speckles
      if (f.id === "galaxy") {
        c.fillStyle = "rgba(255,255,255,0.85)";
        const sp = [[-0.55, -0.35], [0.5, -0.42], [-0.7, 0.25], [0.68, 0.3], [0.05, -0.62], [-0.25, 0.5], [0.3, 0.52]];
        for (const [px, py] of sp) { c.beginPath(); c.arc(px * dr, py * dr, dr * 0.035, 0, TAU); c.fill(); }
        c.fillStyle = "#fff7c2";
        drawStar(c, -dr * 0.62, -dr * 0.1, dr * 0.09, 0.3); c.fill();
        drawStar(c, dr * 0.6, -dr * 0.05, dr * 0.08, 0.8); c.fill();
      }
      if (f.id === "strawberry") {
        c.fillStyle = "rgba(230, 70, 110, 0.55)";
        for (const [px, py] of [[-0.62, -0.3], [0.62, -0.3], [-0.3, -0.62], [0.3, -0.62]]) { c.beginPath(); c.ellipse(px * dr, py * dr, dr * 0.035, dr * 0.055, 0.4, 0, TAU); c.fill(); }
      }

      // Pleated top folds
      c.strokeStyle = f.pleat;
      c.lineWidth = 2.4;
      c.lineCap = "round";
      for (const a of [-0.45, -0.15, 0.15, 0.45]) {
        c.beginPath();
        c.moveTo(a * dr * 0.28, -dr * 0.98);
        c.quadraticCurveTo(a * dr * 0.7, -dr * 0.72, a * dr * 0.95, -dr * 0.52);
        c.stroke();
      }

      // golden crown
      if (f.id === "golden") {
        c.fillStyle = "#ffb627"; c.strokeStyle = "#c9820c"; c.lineWidth = 1.6;
        c.beginPath();
        c.moveTo(-dr * 0.34, -dr * 0.86); c.lineTo(-dr * 0.40, -dr * 1.22); c.lineTo(-dr * 0.17, -dr * 1.02);
        c.lineTo(0, -dr * 1.34); c.lineTo(dr * 0.17, -dr * 1.02); c.lineTo(dr * 0.40, -dr * 1.22);
        c.lineTo(dr * 0.34, -dr * 0.86); c.closePath(); c.fill(); c.stroke();
        c.fillStyle = "#ff6fae"; c.beginPath(); c.arc(0, -dr * 1.02, dr * 0.055, 0, TAU); c.fill();
      }
      // peach blossom on top
      if (f.id === "peach") {
        c.fillStyle = "#ff9ec4";
        for (let k = 0; k < 5; k++) { const a = (k / 5) * TAU - Math.PI / 2; c.beginPath(); c.arc(Math.cos(a) * dr * 0.09, -dr * 0.9 + Math.sin(a) * dr * 0.09, dr * 0.07, 0, TAU); c.fill(); }
        c.fillStyle = "#fff3a8"; c.beginPath(); c.arc(0, -dr * 0.9, dr * 0.045, 0, TAU); c.fill();
      }
      // matcha leaf
      if (f.id === "matcha") {
        c.fillStyle = "#5faa4a";
        c.beginPath(); c.ellipse(dr * 0.08, -dr * 0.92, dr * 0.17, dr * 0.07, -0.6, 0, TAU); c.fill();
      }

      const ink = f.dark ? "#ffffff" : "#5a3a52";
      c.fillStyle = ink;
      if ((d.happy || 0) > 0.15) {
        c.lineWidth = 3.2;
        c.strokeStyle = ink;
        for (const s of [-1, 1]) {
          c.beginPath(); c.arc(s * dr * 0.32, dr * 0.05, dr * 0.11, Math.PI * 1.1, Math.PI * 1.9); c.stroke();
        }
      } else {
        for (const s of [-1, 1]) {
          c.beginPath(); c.arc(s * dr * 0.32, dr * 0.02, dr * 0.095, 0, TAU); c.fill();
          c.fillStyle = f.dark ? "#d9ccff" : "#fff";
          c.beginPath(); c.arc(s * dr * 0.32 - dr * 0.03, -dr * 0.01, dr * 0.032, 0, TAU); c.fill();
          c.fillStyle = ink;
        }
      }
      c.fillStyle = f.dark ? "rgba(255, 160, 220, 0.6)" : "rgba(255, 152, 195, 0.55)";
      c.beginPath(); c.ellipse(-dr * 0.52, dr * 0.16, dr * 0.15, dr * 0.09, 0, 0, TAU); c.fill();
      c.beginPath(); c.ellipse(dr * 0.52, dr * 0.16, dr * 0.15, dr * 0.09, 0, 0, TAU); c.fill();

      c.strokeStyle = ink; c.lineWidth = 2.8;
      c.beginPath(); c.arc(0, dr * 0.12, dr * 0.12, 0.18 * Math.PI, 0.82 * Math.PI); c.stroke();
      c.restore();
    },
    roundRect(c, x, y, w, h, r) {
      c.beginPath();
      c.moveTo(x + r, y); c.lineTo(x + w - r, y); c.quadraticCurveTo(x + w, y, x + w, y + r);
      c.lineTo(x + w, y + h - r); c.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
      c.lineTo(x + r, y + h); c.quadraticCurveTo(x, y + h, x, y + h - r);
      c.lineTo(x, y + r); c.quadraticCurveTo(x, y, x + r, y); c.closePath();
    },
    drawMini(c) {
      const m = this.mini; if (!m) return;
      const bob = Math.sin(this.promoT * 2.4) * 2.5;
      const r = m.r;
      c.save();
      c.translate(m.x, m.y + bob);
      c.fillStyle = "rgba(130,88,60,0.16)";
      c.beginPath(); c.ellipse(0, r * 0.95, r * 0.95, r * 0.2, 0, 0, TAU); c.fill();
      // little takeout box body (pastel pink) with bamboo lid
      const bg = c.createLinearGradient(0, -r * 0.2, 0, r * 0.9);
      bg.addColorStop(0, "#ffd0e4"); bg.addColorStop(1, "#ff9fc9");
      c.fillStyle = bg;
      this.roundRect(c, -r * 0.85, -r * 0.15, r * 1.7, r * 1.0, r * 0.18); c.fill();
      c.strokeStyle = "#e57cad"; c.lineWidth = 2; c.stroke();
      // ribbon
      c.fillStyle = "#fff3a8"; c.fillRect(-r * 0.13, -r * 0.15, r * 0.26, r * 1.0);
      // lid
      const lg = c.createLinearGradient(0, -r * 0.85, 0, -r * 0.05);
      lg.addColorStop(0, "#f6d9a6"); lg.addColorStop(1, "#d9a964");
      c.fillStyle = lg;
      this.roundRect(c, -r * 0.98, -r * 0.78, r * 1.96, r * 0.66, r * 0.22); c.fill();
      c.strokeStyle = "#b88240"; c.lineWidth = 2; c.stroke();
      c.fillStyle = "#fff3a8"; c.fillRect(-r * 0.13, -r * 0.78, r * 0.26, r * 0.66);
      // bow
      c.fillStyle = "#ff7fb6";
      c.beginPath(); c.ellipse(-r * 0.24, -r * 0.86, r * 0.24, r * 0.14, -0.4, 0, TAU); c.fill();
      c.beginPath(); c.ellipse(r * 0.24, -r * 0.86, r * 0.24, r * 0.14, 0.4, 0, TAU); c.fill();
      c.beginPath(); c.arc(0, -r * 0.84, r * 0.1, 0, TAU); c.fill();
      // mystery mark
      c.fillStyle = "#a0406e"; c.font = "900 " + Math.round(r * 0.62) + "px system-ui, sans-serif";
      c.textAlign = "center"; c.textBaseline = "middle";
      c.fillText("?", r * 0.48, r * 0.38);
      c.restore();
      // label
      c.save();
      c.font = "800 " + Math.round(clamp(r * 0.36, 10, 14)) + "px system-ui, sans-serif";
      c.textAlign = "center"; c.textBaseline = "middle";
      const lbl = "Tap to unbox!";
      const tw = c.measureText(lbl).width + 12;
      c.fillStyle = "#ffffffdd";
      this.roundRect(c, m.x - tw / 2, m.y + r * 1.05, tw, r * 0.52, r * 0.26); c.fill();
      c.fillStyle = "#a0406e";
      c.fillText(lbl, m.x, m.y + r * 1.05 + r * 0.27);
      c.restore();
    },
    drawBox(c) {
      const b = this.box; if (!b) return;
      const g = this.boxGeom();
      let enter = 1, dim = 1;
      if (b.state === "enter") enter = easeOutBack(clamp(b.t / 0.55, 0, 1));
      if (b.state === "reveal") dim = clamp(1 - b.t / 0.45, 0, 1);
      if (dim <= 0) return;
      const yOff = (1 - enter) * -(g.y + g.rh * 2.4);
      const rw = g.rw, rh = g.rh;
      const openAmt = b.opened ? (b.state === "reveal" ? 1 : clamp(b.t / 0.6, 0, 1)) : 0;
      c.save();
      c.globalAlpha = dim;
      c.fillStyle = "rgba(120, 70, 110," + (0.22 * dim * clamp(enter, 0, 1)).toFixed(3) + ")";
      c.fillRect(0, 0, W, H);
      c.translate(g.x, g.y + yOff + (1 - dim) * 30);
      c.rotate(b.state === "wait" ? Math.sin(b.t * 6) * 0.015 : 0);

      // ground shadow
      c.fillStyle = "rgba(110,70,50,0.18)";
      c.beginPath(); c.ellipse(0, rh * 1.02, rw * 1.08, rh * 0.16, 0, 0, TAU); c.fill();

      // ---- steamer body (front wall) : drawn first, surprises peek out above its rim
      const rimY = -rh * 0.05;           // top rim of the open steamer
      const bodyBot = rh * 0.82;
      // inside back wall (visible opening)
      c.fillStyle = "#b9854a";
      c.beginPath(); c.ellipse(0, rimY, rw, rh * 0.30, 0, 0, TAU); c.fill();
      c.fillStyle = "#8c5e2e";
      c.beginPath(); c.ellipse(0, rimY + rh * 0.02, rw * 0.9, rh * 0.24, 0, 0, TAU); c.fill();

      if (b.opened) {
        const n = b.prizes.length;
        const dr = rw * (n === 4 ? 0.25 : 0.29);
        const pop = easeOutBack(clamp((b.t - 0.25) / 0.55, 0, 1));
        for (let i = 0; i < n; i++) {
          const px = (i - (n - 1) / 2) * dr * 1.8;
          const py = rimY + rh * 0.02 - pop * rh * (0.42 + (i % 2) * 0.05);
          const fake = { flavor: b.prizes[i], rot: 0, sx: 1, sy: 1, drop: 0, happy: 1 };
          c.save(); c.globalAlpha = dim * clamp(pop * 1.6, 0, 1);
          this.drawDumpling(c, fake, dr * Math.max(0.05, pop), { x: px, y: py });
          c.restore();
        }
      }

      // front wall of the steamer
      const wg = c.createLinearGradient(0, rimY, 0, bodyBot);
      wg.addColorStop(0, "#f3d3a0"); wg.addColorStop(0.5, "#e2b472"); wg.addColorStop(1, "#c8924e");
      c.fillStyle = wg;
      c.beginPath();
      c.moveTo(-rw, rimY);
      c.bezierCurveTo(-rw * 1.0, bodyBot * 0.75, -rw * 0.7, bodyBot, 0, bodyBot);
      c.bezierCurveTo(rw * 0.7, bodyBot, rw * 1.0, bodyBot * 0.75, rw, rimY);
      c.closePath(); c.fill();
      c.strokeStyle = "#a8743c"; c.lineWidth = 2.5; c.stroke();
      // top rim band
      c.fillStyle = "#e9bf82";
      c.beginPath();
      c.moveTo(-rw * 1.03, rimY - rh * 0.02);
      c.quadraticCurveTo(0, rimY + rh * 0.30, rw * 1.03, rimY - rh * 0.02);
      c.lineTo(rw * 1.03, rimY + rh * 0.12);
      c.quadraticCurveTo(0, rimY + rh * 0.44, -rw * 1.03, rimY + rh * 0.12);
      c.closePath(); c.fill();
      c.strokeStyle = "#a8743c"; c.lineWidth = 2; c.stroke();
      // bamboo weave lines
      c.strokeStyle = "rgba(150, 100, 50, 0.40)"; c.lineWidth = 3;
      c.beginPath(); c.moveTo(-rw * 0.96, rimY + rh * 0.55); c.quadraticCurveTo(0, rimY + rh * 0.82, rw * 0.96, rimY + rh * 0.55); c.stroke();
      // ribbon down the front
      c.fillStyle = "#ff8fc0";
      c.beginPath();
      c.moveTo(-rw * 0.10, rimY + rh * 0.02); c.lineTo(rw * 0.10, rimY + rh * 0.02);
      c.lineTo(rw * 0.10, bodyBot - rh * 0.03); c.quadraticCurveTo(0, bodyBot + rh * 0.01, -rw * 0.10, bodyBot - rh * 0.03);
      c.closePath(); c.fill();
      // kawaii face on the steamer
      c.fillStyle = "#7a4a62";
      for (const s of [-1, 1]) { c.beginPath(); c.arc(s * rw * 0.42, rimY + rh * 0.50, rw * 0.035, 0, TAU); c.fill(); }
      c.fillStyle = "rgba(255,130,180,0.6)";
      for (const s of [-1, 1]) { c.beginPath(); c.ellipse(s * rw * 0.56, rimY + rh * 0.58, rw * 0.06, rh * 0.045, 0, 0, TAU); c.fill(); }
      c.strokeStyle = "#7a4a62"; c.lineWidth = 2.5;
      c.beginPath(); c.arc(0, rimY + rh * 0.52, rw * 0.06, 0.15 * Math.PI, 0.85 * Math.PI); c.stroke();

      // ---- lid (domed bamboo lid sitting on top; lifts up & tilts away when opened)
      const drag = b.state === "wait" ? b.lidDrag * 0.6 : 0;
      const lidLift = openAmt * rh * 2.3 + drag;
      const lidSide = openAmt * rw * 0.75;
      const lidAlpha = 1 - clamp((openAmt - 0.6) / 0.4, 0, 1);
      if (lidAlpha > 0) {
        c.save();
        c.globalAlpha = dim * lidAlpha;
        c.translate(lidSide, -lidLift);
        c.rotate(openAmt * -0.45);
        const lb = rimY + rh * 0.06;       // lid bottom edge
        const lt = rimY - rh * 0.78;       // lid dome top
        // lid side wall
        c.fillStyle = "#d9a964";
        c.beginPath();
        c.moveTo(-rw * 1.06, lb - rh * 0.22);
        c.lineTo(-rw * 1.06, lb);
        c.quadraticCurveTo(0, lb + rh * 0.30, rw * 1.06, lb);
        c.lineTo(rw * 1.06, lb - rh * 0.22);
        c.closePath(); c.fill();
        c.strokeStyle = "#a8743c"; c.lineWidth = 2; c.stroke();
        // domed top
        const lg = c.createRadialGradient(-rw * 0.3, lt + rh * 0.2, rw * 0.05, 0, rimY - rh * 0.3, rw * 1.2);
        lg.addColorStop(0, "#fbe6bf"); lg.addColorStop(0.6, "#ecc488"); lg.addColorStop(1, "#d3a05c");
        c.fillStyle = lg;
        c.beginPath();
        c.moveTo(-rw * 1.06, lb - rh * 0.20);
        c.bezierCurveTo(-rw * 1.02, lt + rh * 0.05, -rw * 0.55, lt, 0, lt);
        c.bezierCurveTo(rw * 0.55, lt, rw * 1.02, lt + rh * 0.05, rw * 1.06, lb - rh * 0.20);
        c.closePath(); c.fill();
        c.strokeStyle = "#a8743c"; c.lineWidth = 2.5; c.stroke();
        // weave rings on the dome
        c.strokeStyle = "rgba(150,100,50,0.35)"; c.lineWidth = 2;
        c.beginPath(); c.ellipse(0, rimY - rh * 0.36, rw * 0.66, rh * 0.17, 0, Math.PI * 1.05, Math.PI * 1.95); c.stroke();
        c.beginPath(); c.ellipse(0, rimY - rh * 0.40, rw * 0.34, rh * 0.09, 0, Math.PI * 1.05, Math.PI * 1.95); c.stroke();
        // ribbon over the dome + bow on top
        c.fillStyle = "#ff8fc0";
        c.fillRect(-rw * 0.10, lt + rh * 0.02, rw * 0.20, lb - lt - rh * 0.02);
        c.beginPath(); c.ellipse(-rw * 0.22, lt + rh * 0.02, rw * 0.17, rh * 0.11, -0.35, 0, TAU); c.fill();
        c.beginPath(); c.ellipse(rw * 0.22, lt + rh * 0.02, rw * 0.17, rh * 0.11, 0.35, 0, TAU); c.fill();
        c.fillStyle = "#ff6fae"; c.beginPath(); c.arc(0, lt + rh * 0.03, rw * 0.07, 0, TAU); c.fill();
        // seal sticker with ?
        c.fillStyle = "#fff7d6"; c.strokeStyle = "#e0b050"; c.lineWidth = 2;
        c.beginPath(); c.arc(rw * 0.56, rimY - rh * 0.30, rw * 0.15, 0, TAU); c.fill(); c.stroke();
        c.fillStyle = "#c98a1a"; c.font = "900 " + Math.round(rw * 0.2) + "px system-ui, sans-serif";
        c.textAlign = "center"; c.textBaseline = "middle";
        c.fillText("?", rw * 0.56, rimY - rh * 0.29);
        // little steam wisps from under the lid while waiting
        if (!b.opened) {
          c.strokeStyle = "rgba(255,255,255,0.75)"; c.lineWidth = 3; c.lineCap = "round";
          for (const s of [-0.5, 0.5]) {
            const ph = Math.sin(b.t * 3 + s * 4) * 4;
            c.beginPath();
            c.moveTo(s * rw, lt - rh * 0.10);
            c.quadraticCurveTo(s * rw + 8 + ph, lt - rh * 0.28, s * rw - 2, lt - rh * 0.44);
            c.stroke();
          }
        }
        c.restore();
      }
      c.restore();

      // prompt while waiting
      if (b.state === "wait" || b.state === "enter") {
        const py = Math.min(H - 26, g.y + rh * 1.25);
        const pulse = 1 + Math.sin(b.t * 5) * 0.03;
        c.save();
        c.globalAlpha = dim * clamp(enter, 0, 1);
        c.translate(g.x, py); c.scale(pulse, pulse);
        const txt = "Tap or swipe lid to unbox! ✨";
        c.font = "800 " + Math.round(clamp(W * 0.042, 14, 19)) + "px system-ui, sans-serif";
        const tw = c.measureText(txt).width + 28;
        c.fillStyle = "#ffffffee";
        this.roundRect(c, -tw / 2, -17, tw, 34, 17); c.fill();
        c.strokeStyle = "#ffb3d1"; c.lineWidth = 2; c.stroke();
        c.fillStyle = "#a0406e"; c.textAlign = "center"; c.textBaseline = "middle";
        c.fillText(txt, 0, 1);
        c.restore();
      }
      // reveal banner
      if (b.opened && (b.state === "open" || b.state === "reveal")) {
        const f = this.bestPrize(b);
        const isNew = b.newIds.includes(f.id);
        const tIn = b.state === "open" ? clamp((b.t - 0.3) / 0.35, 0, 1) : 1;
        const tOut = b.state === "reveal" ? clamp(1 - (b.t - 2.9) / 0.5, 0, 1) : 1;
        const s = easeOutBack(tIn);
        const by = Math.max(44, g.y - rh * 2.35);
        c.save();
        c.globalAlpha = tOut;
        c.translate(W / 2, by); c.scale(Math.max(0.01, s), Math.max(0.01, s));
        const line1 = "✨ Unboxed: " + f.name + "!";
        const line2 = f.rarity + (b.prizes.length > 1 ? "  ·  " + b.prizes.length + " dumplings" : "");
        c.font = "900 " + Math.round(clamp(W * 0.046, 15, 21)) + "px system-ui, sans-serif";
        const w1 = c.measureText(line1).width;
        const bw = Math.min(W - 16, Math.max(w1 + 36, 220));
        const bh = 62;
        c.fillStyle = "#ffffff";
        this.roundRect(c, -bw / 2, -bh / 2, bw, bh, 20); c.fill();
        c.strokeStyle = f.id === "golden" ? "#f0b429" : "#ff9fc9"; c.lineWidth = 3.5; c.stroke();
        c.fillStyle = "#8a3f6a"; c.textAlign = "center"; c.textBaseline = "middle";
        let fs = Math.round(clamp(W * 0.046, 15, 21));
        while (c.measureText(line1).width > bw - 24 && fs > 10) { fs--; c.font = "900 " + fs + "px system-ui, sans-serif"; }
        c.fillText(line1, 0, -10);
        c.font = "800 " + Math.round(clamp(W * 0.034, 12, 15)) + "px system-ui, sans-serif";
        c.fillStyle = "#b0608a";
        c.fillText(line2, 0, 15);
        if (isNew) {
          c.save(); c.translate(bw / 2 - 8, -bh / 2 + 2); c.rotate(0.25);
          c.fillStyle = "#ff4f9a";
          this.roundRect(c, -26, -13, 52, 26, 13); c.fill();
          c.fillStyle = "#fff"; c.font = "900 14px system-ui, sans-serif";
          c.fillText("NEW!", 0, 1);
          c.restore();
        }
        c.restore();
      }
    },
    draw(c) {
      this.drawBasket(c);
      const dr = this.basketR * (this.items.length === 3 ? 0.34 : 0.31);
      const hideItems = this.box && this.box.state !== "reveal";
      if (!hideItems) for (const d of this.items) this.drawDumpling(c, d, dr);
      for (const s of this.steam) {
        const a = Math.sin((s.life / s.max) * Math.PI) * 0.42;
        c.fillStyle = "rgba(255,255,255," + a.toFixed(3) + ")";
        c.beginPath(); c.arc(s.x, s.y, s.r, 0, TAU); c.fill();
      }
      const b = this.box;
      if (!b || b.state === "reveal") this.drawMini(c);
      if (b) this.drawBox(c);
    }
  };

  // ---------------------------------------------------------------- 6. SQUISHY NOODLES
  const noodles = {
    cx: 150, cy: 150, R: 120,
    strands: [],
    toppings: [],
    ptrs: new Map(),
    soundCd: 0,
    resize() {
      this.cx = W / 2;
      this.cy = H / 2 + 6;
      this.R = Math.min(W, H) * 0.41;
      if (!this.strands.length) {
        for (let s = 0; s < 10; s++) {
          const pts = [];
          const rowY = -0.58 + (s / 9) * 1.16;
          for (let j = 0; j < 9; j++) {
            const tx = -0.68 + (j / 8) * 1.36;
            const wave = Math.sin(j * 1.35 + s * 0.9) * 0.09;
            pts.push({ rx: tx, ry: rowY + wave, x: 0, y: 0, vx: 0, vy: 0 });
          }
          this.strands.push({ pts, w: 7 + (s % 3) * 1.8, shade: s % 2 === 0 ? "#ffe699" : "#ffd977" });
        }
        this.toppings = [
          { kind: "naruto", ox: -0.34, oy: -0.26, x: 0, y: 0, vx: 0, vy: 0, rot: 0, vrot: 0 },
          { kind: "egg", ox: 0.34, oy: -0.22, x: 0, y: 0, vx: 0, vy: 0, rot: 0.25, vrot: 0 },
          { kind: "scallion", ox: -0.1, oy: 0.34, x: 0, y: 0, vx: 0, vy: 0, rot: 0, vrot: 0 },
          { kind: "scallion", ox: 0.28, oy: 0.28, x: 0, y: 0, vx: 0, vy: 0, rot: 0.8, vrot: 0 },
          { kind: "scallion", ox: -0.42, oy: 0.14, x: 0, y: 0, vx: 0, vy: 0, rot: 1.4, vrot: 0 },
        ];
      }
      for (const st of this.strands) {
        for (const p of st.pts) {
          p.x = this.cx + p.rx * this.R * 0.82;
          p.y = this.cy + p.ry * this.R * 0.78;
        }
      }
      for (const tp of this.toppings) {
        tp.x = this.cx + tp.ox * this.R;
        tp.y = this.cy + tp.oy * this.R;
      }
    },
    enter() { this.resize(); this.ptrs.clear(); },
    swirl(x, y, vx, vy, radius) {
      for (const st of this.strands) {
        for (const p of st.pts) {
          const dx = p.x - x, dy = p.y - y;
          const d = Math.hypot(dx, dy);
          if (d < radius) {
            const f = (1 - d / radius);
            p.vx += (vx * 0.75 + (dx / (d + 1)) * 40) * f;
            p.vy += (vy * 0.75 + (dy / (d + 1)) * 40) * f;
          }
        }
      }
      for (const tp of this.toppings) {
        const dx = tp.x - x, dy = tp.y - y;
        const d = Math.hypot(dx, dy);
        if (d < radius * 1.15) {
          const f = 1 - d / (radius * 1.15);
          tp.vx += vx * 0.55 * f;
          tp.vy += vy * 0.55 * f;
          tp.vrot += (vx - vy) * 0.008 * f;
        }
      }
    },
    down(id, x, y) {
      this.ptrs.set(id, { lx: x, ly: y });
      this.swirl(x, y, rand(-160, 160), rand(-160, 160), this.R * 0.42);
      Sound.play("slime", { vol: 0.7, rate: 1.05 + Math.random() * 0.14 });
      ring(x, y, "rgba(255, 240, 195, 0.75)", this.R * 0.32, 0.45);
      burst(x, y, 6, ["#fff3c4", "#ffb5d8", "#a8ecd0"], { sp1: 130, g: 40, max: 0.5 });
    },
    move(id, x, y) {
      const p = this.ptrs.get(id); if (!p) return;
      const vx = (x - p.lx) * 26, vy = (y - p.ly) * 26;
      p.lx = x; p.ly = y;
      this.swirl(x, y, vx, vy, this.R * 0.38);
      if (Math.hypot(vx, vy) > 260 && this.soundCd <= 0) {
        Sound.play("slime", { vol: 0.45, rate: 0.98 + Math.random() * 0.18 });
        this.soundCd = 0.22;
      }
    },
    up(id) { this.ptrs.delete(id); },
    update(dt) {
      this.soundCd = Math.max(0, this.soundCd - dt);
      const maxR = this.R * 0.80;
      for (const st of this.strands) {
        for (let j = 0; j < st.pts.length; j++) {
          const p = st.pts[j];
          const tx = this.cx + p.rx * this.R * 0.82;
          const ty = this.cy + p.ry * this.R * 0.78;
          p.vx += ((tx - p.x) * 42 - p.vx * 5.2) * dt;
          p.vy += ((ty - p.y) * 42 - p.vy * 5.2) * dt;
          // Neighbor coupling so noodles ripple like elastic strands
          if (j > 0) {
            const prev = st.pts[j - 1];
            p.vx += (prev.x - p.x) * 2.5 * dt;
            p.vy += (prev.y - p.y) * 2.5 * dt;
          }
          if (j < st.pts.length - 1) {
            const next = st.pts[j + 1];
            p.vx += (next.x - p.x) * 2.5 * dt;
            p.vy += (next.y - p.y) * 2.5 * dt;
          }
          p.x += p.vx * dt;
          p.y += p.vy * dt;
          const dx = p.x - this.cx, dy = p.y - this.cy, d = Math.hypot(dx, dy);
          if (d > maxR) { p.x = this.cx + (dx / d) * maxR; p.y = this.cy + (dy / d) * maxR; }
        }
      }
      for (const tp of this.toppings) {
        const tx = this.cx + tp.ox * this.R, ty = this.cy + tp.oy * this.R;
        tp.vx += ((tx - tp.x) * 18 - tp.vx * 4.5) * dt;
        tp.vy += ((ty - tp.y) * 18 - tp.vy * 4.5) * dt;
        tp.x += tp.vx * dt; tp.y += tp.vy * dt;
        tp.vrot *= Math.pow(0.2, dt);
        tp.rot += tp.vrot * dt;
      }
    },
    draw(c) {
      const R = this.R;
      c.save();
      c.translate(this.cx, this.cy);
      // Bowl shadow
      c.fillStyle = "rgba(110, 68, 120, 0.14)";
      c.beginPath(); c.ellipse(0, R * 0.94, R * 0.92, R * 0.16, 0, 0, TAU); c.fill();

      // Cute pastel pink ramen bowl rim
      const bowlG = c.createRadialGradient(-R * 0.25, -R * 0.25, R * 0.1, 0, 0, R * 1.06);
      bowlG.addColorStop(0, "#ffc7e3"); bowlG.addColorStop(0.82, "#ff97cb"); bowlG.addColorStop(1, "#df6ea8");
      c.fillStyle = bowlG;
      c.beginPath(); c.arc(0, 0, R * 1.03, 0, TAU); c.fill();

      // White inner bowl lip
      c.fillStyle = "#fff9fc";
      c.beginPath(); c.arc(0, 0, R * 0.92, 0, TAU); c.fill();

      // Cozy golden broth
      const brothG = c.createRadialGradient(-R * 0.2, -R * 0.2, R * 0.08, 0, 0, R * 0.87);
      brothG.addColorStop(0, "#fff0b8"); brothG.addColorStop(0.7, "#f7c873"); brothG.addColorStop(1, "#e2a24a");
      c.fillStyle = brothG;
      c.beginPath(); c.arc(0, 0, R * 0.86, 0, TAU); c.fill();
      c.restore();

      // Clip noodles inside the broth
      c.save();
      c.beginPath(); c.arc(this.cx, this.cy, R * 0.85, 0, TAU); c.clip();

      // Draw wavy springy noodle strands
      c.lineCap = "round"; c.lineJoin = "round";
      for (const st of this.strands) {
        // Soft noodle shadow
        c.strokeStyle = "rgba(196, 134, 48, 0.35)";
        c.lineWidth = st.w + 3;
        c.beginPath();
        st.pts.forEach((p, idx) => {
          if (idx === 0) c.moveTo(p.x, p.y + 3);
          else {
            const prev = st.pts[idx - 1];
            c.quadraticCurveTo(prev.x, prev.y + 3, (prev.x + p.x) / 2, (prev.y + p.y) / 2 + 3);
          }
        });
        c.stroke();

        // Main glossy noodle strand
        c.strokeStyle = st.shade;
        c.lineWidth = st.w;
        c.beginPath();
        st.pts.forEach((p, idx) => {
          if (idx === 0) c.moveTo(p.x, p.y);
          else {
            const prev = st.pts[idx - 1];
            c.quadraticCurveTo(prev.x, prev.y, (prev.x + p.x) / 2, (prev.y + p.y) / 2);
          }
        });
        c.stroke();

        // Highlight glint
        c.strokeStyle = "rgba(255,255,255,0.45)";
        c.lineWidth = st.w * 0.28;
        c.stroke();
      }

      // Draw cute floating toppings
      for (const tp of this.toppings) {
        c.save();
        c.translate(tp.x, tp.y);
        c.rotate(tp.rot);
        if (tp.kind === "naruto") {
          const r = R * 0.20;
          c.fillStyle = "#fff";
          c.beginPath();
          for (let i = 0; i < 16; i++) {
            const a = (i / 16) * TAU;
            const rr = r * (i % 2 === 0 ? 1.0 : 0.88);
            if (i === 0) c.moveTo(Math.cos(a) * rr, Math.sin(a) * rr);
            else c.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
          }
          c.closePath(); c.fill();
          c.strokeStyle = "#ff85bc"; c.lineWidth = 4; c.lineCap = "round";
          c.beginPath();
          for (let t = 0; t < 3.6 * Math.PI; t += 0.2) {
            const rr = (t / (3.6 * Math.PI)) * r * 0.62;
            const px = Math.cos(t) * rr, py = Math.sin(t) * rr;
            if (t === 0) c.moveTo(px, py); else c.lineTo(px, py);
          }
          c.stroke();
        } else if (tp.kind === "egg") {
          const r = R * 0.21;
          c.fillStyle = "#fffdf7";
          c.beginPath(); c.ellipse(0, 0, r * 0.88, r * 1.06, 0, 0, TAU); c.fill();
          c.fillStyle = "#ffb833";
          c.beginPath(); c.arc(0, r * 0.14, r * 0.48, 0, TAU); c.fill();
          c.fillStyle = "rgba(255,255,255,0.45)";
          c.beginPath(); c.arc(-r * 0.16, -r * 0.04, r * 0.14, 0, TAU); c.fill();
        } else {
          const r = R * 0.085;
          c.strokeStyle = "#5cc976"; c.lineWidth = 5;
          c.beginPath(); c.arc(0, 0, r, 0, TAU); c.stroke();
        }
        c.restore();
      }
      c.restore();
    }
  };

  // ---------------------------------------------------------------- SHARED CUSTOM SQUISHY SHELF
  const CUSTOM_KEY = "saigesWorld.customSquishies.v1";
  function loadCustomSquishies() {
    try {
      const v = JSON.parse(localStorage.getItem(CUSTOM_KEY) || "[]");
      return Array.isArray(v) ? v : [];
    } catch (_) { return []; }
  }
  function saveCustomSquishies(list) {
    try { localStorage.setItem(CUSTOM_KEY, JSON.stringify(list.slice(-24))); } catch (_) {}
  }

  // Reusable cute custom squishy renderer (used in BOTH Make Your Own Squishy AND Squishy Tower!)
  function drawCustomSquishy(c, cfg, R, happy, dents) {
    const base = cfg.color || "#ffb5d8";
    const light = shade(base, 0.22);
    const dark = shade(base, -0.14);
    const shape = cfg.shape || "bear";

    const fillG = c.createRadialGradient(-R * 0.28, -R * 0.34, R * 0.1, 0, 0, R * 1.15);
    fillG.addColorStop(0, light); fillG.addColorStop(0.58, base); fillG.addColorStop(1, dark);

    // Draw base shape path
    c.save();
    const traceShape = () => {
      c.beginPath();
      if (shape === "bear") {
        c.arc(0, R * 0.08, R * 0.84, 0, TAU);
      } else if (shape === "cat") {
        c.ellipse(0, R * 0.1, R * 0.9, R * 0.78, 0, 0, TAU);
      } else if (shape === "dumpling") {
        c.moveTo(-R * 0.92, R * 0.26);
        c.bezierCurveTo(-R * 1.0, -R * 0.58, -R * 0.3, -R * 0.88, 0, -R * 0.96);
        c.bezierCurveTo(R * 0.3, -R * 0.88, R * 1.0, -R * 0.58, R * 0.92, R * 0.26);
        c.bezierCurveTo(R * 0.82, R * 0.78, -R * 0.82, R * 0.78, -R * 0.92, R * 0.26);
      } else if (shape === "star") {
        for (let i = 0; i < 10; i++) {
          const a = (i * Math.PI) / 5 - Math.PI / 2;
          const rr = i % 2 === 0 ? R * 0.96 : R * 0.52;
          if (i === 0) c.moveTo(Math.cos(a) * rr, Math.sin(a) * rr);
          else c.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
        }
        c.closePath();
      } else if (shape === "heart") {
        c.moveTo(0, R * 0.86);
        c.bezierCurveTo(-R * 1.15, R * 0.25, -R * 1.05, -R * 0.82, 0, -R * 0.28);
        c.bezierCurveTo(R * 1.05, -R * 0.82, R * 1.15, R * 0.25, 0, R * 0.86);
      } else if (shape === "cupcake") {
        c.arc(0, -R * 0.14, R * 0.78, Math.PI, 0);
        c.lineTo(R * 0.62, R * 0.82);
        c.lineTo(-R * 0.62, R * 0.82);
        c.closePath();
      } else if (shape === "boba") {
        roundRect(c, -R * 0.66, -R * 0.76, R * 1.32, R * 1.56, R * 0.28);
      } else if (shape === "cloud") {
        c.moveTo(-R * 0.72, R * 0.52);
        c.bezierCurveTo(-R * 1.08, R * 0.48, -R * 1.05, -R * 0.18, -R * 0.56, -R * 0.24);
        c.bezierCurveTo(-R * 0.48, -R * 0.88, R * 0.48, -R * 0.88, R * 0.56, -R * 0.24);
        c.bezierCurveTo(R * 1.05, -R * 0.18, R * 1.08, R * 0.48, R * 0.72, R * 0.52);
        c.bezierCurveTo(R * 0.45, R * 0.72, -R * 0.45, R * 0.72, -R * 0.72, R * 0.52);
        c.closePath();
      } else if (shape === "donut") {
        c.arc(0, 0, R * 0.9, 0, TAU);
      }
    };

    // Ears / straw behind body
    if (shape === "bear") {
      c.fillStyle = fillG;
      for (const s of [-1, 1]) {
        c.beginPath(); c.arc(s * R * 0.64, -R * 0.56, R * 0.30, 0, TAU); c.fill();
        c.fillStyle = "#ffbfd8";
        c.beginPath(); c.arc(s * R * 0.64, -R * 0.56, R * 0.15, 0, TAU); c.fill();
        c.fillStyle = fillG;
      }
    } else if (shape === "cat") {
      for (const s of [-1, 1]) {
        c.fillStyle = fillG;
        c.beginPath();
        c.moveTo(s * R * 0.24, -R * 0.58);
        c.lineTo(s * R * 0.78, -R * 0.98);
        c.lineTo(s * R * 0.80, -R * 0.22);
        c.closePath(); c.fill();
        c.fillStyle = "#ffbfd8";
        c.beginPath();
        c.moveTo(s * R * 0.38, -R * 0.56);
        c.lineTo(s * R * 0.69, -R * 0.82);
        c.lineTo(s * R * 0.70, -R * 0.36);
        c.closePath(); c.fill();
      }
    } else if (shape === "boba") {
      c.fillStyle = "#ff85c0";
      roundRect(c, -R * 0.12, -R * 1.18, R * 0.24, R * 0.5, R * 0.08);
      c.fill();
    }

    // Fill body
    traceShape();
    c.fillStyle = fillG;
    c.fill();
    c.strokeStyle = "rgba(255,255,255,0.65)";
    c.lineWidth = Math.max(2, R * 0.04);
    c.stroke();

    // Cupcake wrapper stripes / Boba pearls
    c.save();
    traceShape();
    c.clip();

    if (shape === "cupcake") {
      c.fillStyle = "#ffd6ec";
      c.fillRect(-R, R * 0.12, R * 2, R);
      c.strokeStyle = "rgba(210,120,165,0.35)"; c.lineWidth = Math.max(2, R * 0.05);
      for (let x = -R * 0.5; x <= R * 0.5; x += R * 0.22) {
        c.beginPath(); c.moveTo(x, R * 0.12); c.lineTo(x * 0.85, R * 0.9); c.stroke();
      }
    } else if (shape === "boba") {
      c.fillStyle = "#4c3242";
      for (let i = -2; i <= 2; i++) {
        c.beginPath(); c.arc(i * R * 0.22, R * 0.58 + (i % 2) * R * 0.08, R * 0.1, 0, TAU); c.fill();
      }
    }

    // Glaze / frosting drip
    if (cfg.glaze && cfg.glaze !== "none") {
      const glazeColors = {
        strawberry: "#ff8ec6", chocolate: "#7c4c34", matcha: "#9be09e",
        vanilla: "#fff8e8", galaxy: "#8e6cff",
      };
      c.fillStyle = glazeColors[cfg.glaze] || "#ff8ec6";
      c.beginPath();
      c.moveTo(-R * 1.1, -R * 1.1);
      c.lineTo(R * 1.1, -R * 1.1);
      c.lineTo(R * 1.1, -R * 0.12);
      for (let i = 4; i >= -4; i--) {
        const px = (i / 4) * R;
        const dripY = -R * 0.12 + (i % 2 === 0 ? R * 0.26 : R * 0.04);
        c.quadraticCurveTo(px + R * 0.12, dripY, px, -R * 0.10);
      }
      c.closePath();
      c.fill();
    }

    // Sprinkles / sparkles
    if (cfg.sprinkles && cfg.sprinkles !== "none") {
      const spPts = [
        [-0.45, -0.42], [0.42, -0.44], [-0.18, -0.58], [0.16, -0.52],
        [-0.58, -0.14], [0.56, -0.18], [0, -0.34], [-0.34, -0.22], [0.34, -0.26],
      ];
      const spCols = ["#ff6fb5", "#ffe066", "#7be3c8", "#7ecaff", "#c59bff"];
      spPts.forEach(([sx, sy], idx) => {
        c.save();
        c.translate(sx * R, sy * R);
        c.rotate(idx * 0.8);
        c.fillStyle = cfg.sprinkles === "pearls" ? "#ffffff" : spCols[idx % spCols.length];
        if (cfg.sprinkles === "rainbow") {
          roundRect(c, -R * 0.09, -R * 0.03, R * 0.18, R * 0.06, R * 0.03); c.fill();
        } else if (cfg.sprinkles === "stars") {
          drawStar(c, 0, 0, R * 0.08, idx);
        } else if (cfg.sprinkles === "pearls") {
          c.beginPath(); c.arc(0, 0, R * 0.055, 0, TAU); c.fill();
        } else if (cfg.sprinkles === "hearts") {
          c.fillStyle = "#ff5c9e";
          c.beginPath();
          c.arc(-R * 0.03, -R * 0.01, R * 0.038, 0, TAU);
          c.arc(R * 0.03, -R * 0.01, R * 0.038, 0, TAU);
          c.moveTo(-R * 0.065, 0); c.lineTo(0, R * 0.075); c.lineTo(R * 0.065, 0);
          c.fill();
        }
        c.restore();
      });
    }

    // Small fingertip indents for Slow-Rise Foam feel
    if (dents && dents.length) {
      for (const d of dents) {
        const dr = R * 0.20;
        const g = c.createRadialGradient(d.x - dr * 0.2, d.y - dr * 0.2, dr * 0.05, d.x, d.y, dr);
        g.addColorStop(0, "rgba(80, 40, 75, " + (0.34 * d.depth).toFixed(3) + ")");
        g.addColorStop(0.7, "rgba(80, 40, 75, " + (0.14 * d.depth).toFixed(3) + ")");
        g.addColorStop(1, "rgba(80, 40, 75, 0)");
        c.fillStyle = g;
        c.beginPath(); c.arc(d.x, d.y, dr, 0, TAU); c.fill();
      }
    }

    // Gloss highlight
    c.fillStyle = "rgba(255,255,255,0.42)";
    c.beginPath(); c.ellipse(-R * 0.32, -R * 0.38, R * 0.22, R * 0.12, -0.45, 0, TAU); c.fill();
    c.restore();

    // Donut hole
    if (shape === "donut") {
      c.fillStyle = "rgba(255, 240, 250, 0.9)";
      c.beginPath(); c.arc(0, R * 0.02, R * 0.24, 0, TAU); c.fill();
      c.strokeStyle = "rgba(200,150,185,0.35)"; c.lineWidth = 2; c.stroke();
    }

    // Cute Face
    const fy = shape === "donut" ? R * 0.42 : R * 0.12;
    const face = cfg.face || "happy";
    c.fillStyle = "#4d2f4e"; c.strokeStyle = "#4d2f4e"; c.lineWidth = Math.max(2, R * 0.045); c.lineCap = "round";
    for (const s of [-1, 1]) {
      const ex = s * R * 0.28, ey = fy - R * 0.06;
      if (face === "sleepy") {
        c.beginPath(); c.arc(ex, ey, R * 0.09, 0.1 * Math.PI, 0.9 * Math.PI); c.stroke();
      } else if ((face === "wink" && s === 1) || happy > 0.2) {
        c.beginPath(); c.arc(ex, ey + R * 0.02, R * 0.09, Math.PI * 1.1, Math.PI * 1.9); c.stroke();
      } else {
        c.beginPath(); c.arc(ex, ey, R * 0.085, 0, TAU); c.fill();
        c.fillStyle = "#fff";
        c.beginPath(); c.arc(ex - R * 0.028, ey - R * 0.028, R * 0.03, 0, TAU); c.fill();
        if (face === "starry") {
          c.fillStyle = "#fff08a";
          drawStar(c, ex + R * 0.02, ey + R * 0.02, R * 0.038, 0);
        }
        c.fillStyle = "#4d2f4e";
      }
    }
    // Rosy cheeks
    c.fillStyle = "rgba(255, 130, 185, 0.48)";
    c.beginPath(); c.ellipse(-R * 0.46, fy + R * 0.06, R * 0.12, R * 0.07, 0, 0, TAU); c.fill();
    c.beginPath(); c.ellipse(R * 0.46, fy + R * 0.06, R * 0.12, R * 0.07, 0, 0, TAU); c.fill();
    // Mouth
    if (face === "giggles") {
      c.fillStyle = "#ff6b9e";
      c.beginPath(); c.arc(0, fy + R * 0.04, R * 0.11, 0, Math.PI); c.fill();
    } else {
      c.beginPath(); c.arc(0, fy + R * 0.02, R * 0.11, 0.15 * Math.PI, 0.85 * Math.PI); c.stroke();
    }
    c.restore();
  }

  // ---------------------------------------------------------------- 7. SQUISHY TOWER
  const tower = {
    stack: [],
    cx: 150, baseY: 320,
    ptrs: new Map(),
    customIdx: 0,
    resize() {
      this.cx = W / 2;
      this.baseY = H - 34;
    },
    enter() {
      this.resize();
      if (!this.stack.length) {
        this.add("mochi", true);
        this.add("kitty", true);
        this.add("dumpling", true);
      }
      this.syncCustomBtn();
    },
    syncCustomBtn() {
      const btn = $("towerCustomBtn");
      if (!btn) return;
      const list = loadCustomSquishies();
      btn.hidden = list.length === 0;
    },
    add(kind, silent, customCfg) {
      if (this.stack.length >= 9) {
        this.wobbleAll(1.2);
        if (!silent) Sound.play("pop", { vol: 0.5, rate: 1.25 });
        return;
      }
      const colors = ["#ffb5d8", "#a8ecd0", "#cdb8ff", "#ffd1a8", "#a9dcff"];
      this.stack.push({
        kind,
        custom: customCfg || null,
        color: colors[this.stack.length % colors.length],
        ox: 0, vox: rand(-35, 35),
        sx: 1.25, sy: 0.72, vsx: 0, vsy: 0,
        rot: 0, vrot: rand(-0.6, 0.6),
        happy: 0.9,
      });
      if (!silent) {
        Sound.play("mochi", { vol: 0.7, rate: 0.95 + this.stack.length * 0.05 });
        this.wobbleAll(0.75);
      }
    },
    wobbleAll(strength = 1) {
      this.stack.forEach((it, idx) => {
        const dir = idx % 2 === 0 ? 1 : -1;
        it.vox += dir * (85 + idx * 24) * strength;
        it.vsx += 2.6 * strength;
        it.vsy -= 2.4 * strength;
        it.vrot += dir * (1.2 + idx * 0.25) * strength;
        it.happy = 1.0;
      });
      Sound.play("mochi", { vol: 0.65, rate: 1.05 });
    },
    reset() {
      this.stack = [];
      this.add("mochi", true);
      this.add("kitty", true);
      this.add("dumpling", true);
      Sound.play("pop", { vol: 0.6, rate: 1.1 });
    },
    layerMetrics() {
      const n = Math.max(1, this.stack.length);
      const maxH = Math.min(H - 64, 520);
      const step = clamp(maxH / Math.max(n, 3.6), 44, 88);
      const r = step * 0.56;
      return { step, r };
    },
    down(id, x, y) {
      const { step, r } = this.layerMetrics();
      let hitIdx = -1;
      for (let i = 0; i < this.stack.length; i++) {
        const ly = this.baseY - r - i * step * 0.88;
        const lx = this.cx + this.stack[i].ox;
        if (Math.hypot(x - lx, y - ly) < r * 1.25) { hitIdx = i; break; }
      }
      if (hitIdx === -1 && this.stack.length) hitIdx = this.stack.length - 1;
      if (hitIdx >= 0) {
        this.ptrs.set(id, { idx: hitIdx, lx: x });
        const it = this.stack[hitIdx];
        it.sx = 1.32; it.sy = 0.68; it.happy = 1.2;
        it.vox += (x - this.cx) * 1.8;
        // Propagate playful wave up and down the tower
        for (let j = 0; j < this.stack.length; j++) {
          const dist = Math.abs(j - hitIdx);
          if (dist > 0) {
            this.stack[j].vox += (j > hitIdx ? 1 : -1) * (95 / dist);
            this.stack[j].vsy -= 1.8 / dist;
          }
        }
        Sound.play("mochi", { vol: 0.72, rate: 0.92 + hitIdx * 0.06 });
        burst(x, y, 7, ["#ffd6ec", "#cdb8ff", "#fff0a6"], { shape: "star", sp1: 150, g: 60, max: 0.55 });
      }
    },
    move(id, x) {
      const p = this.ptrs.get(id); if (!p) return;
      const it = this.stack[p.idx]; if (!it) return;
      const dx = x - p.lx; p.lx = x;
      it.ox = clamp(it.ox + dx * 0.55, -65, 65);
      it.vrot += dx * 0.03;
    },
    up(id) { this.ptrs.delete(id); },
    update(dt) {
      for (let i = 0; i < this.stack.length; i++) {
        const it = this.stack[i];
        const below = i > 0 ? this.stack[i - 1].ox : 0;
        // Spring toward layer below + gentle sway
        it.vox += ((below - it.ox) * 95 - it.ox * 28 - it.vox * 4.2) * dt;
        it.ox += it.vox * dt;
        it.vsx += (-160 * (it.sx - 1) - 6 * it.vsx) * dt; it.sx += it.vsx * dt;
        it.vsy += (-160 * (it.sy - 1) - 6 * it.vsy) * dt; it.sy += it.vsy * dt;
        it.vrot += (-80 * it.rot - 5.2 * it.vrot) * dt; it.rot += it.vrot * dt;
        it.happy = Math.max(0, it.happy - dt);
      }
    },
    draw(c) {
      const { step, r } = this.layerMetrics();
      // Cute pastel platform
      c.fillStyle = "rgba(180, 120, 180, 0.16)";
      c.beginPath(); c.ellipse(this.cx, this.baseY + 4, r * 1.9, 14, 0, 0, TAU); c.fill();

      for (let i = 0; i < this.stack.length; i++) {
        const it = this.stack[i];
        const lx = this.cx + it.ox;
        const ly = this.baseY - r * 0.85 - i * step * 0.88;
        c.save();
        c.translate(lx, ly);
        c.rotate(it.rot + it.ox * 0.004);
        c.scale(it.sx, it.sy);

        if (it.kind === "custom" && it.custom) {
          drawCustomSquishy(c, it.custom, r * 0.96, it.happy, null);
        } else if (it.kind === "kitty") {
          drawCustomSquishy(c, { shape: "cat", color: "#ffdfc6", face: "happy", glaze: "none", sprinkles: "none" }, r * 0.96, it.happy, null);
        } else if (it.kind === "dumpling") {
          drawCustomSquishy(c, { shape: "dumpling", color: "#fff6e6", face: "happy", glaze: "none", sprinkles: "none" }, r * 0.96, it.happy, null);
        } else if (it.kind === "noodles") {
          // Mini ramen cup
          c.fillStyle = "#ff97cb";
          roundRect(c, -r * 0.82, -r * 0.56, r * 1.64, r * 1.24, r * 0.34); c.fill();
          c.fillStyle = "#ffe07d";
          c.beginPath(); c.ellipse(0, -r * 0.45, r * 0.72, r * 0.24, 0, 0, TAU); c.fill();
          c.fillStyle = "#4d2f4e";
          c.beginPath(); c.arc(-r * 0.25, r * 0.08, r * 0.08, 0, TAU); c.arc(r * 0.25, r * 0.08, r * 0.08, 0, TAU); c.fill();
          c.strokeStyle = "#4d2f4e"; c.lineWidth = 2.5;
          c.beginPath(); c.arc(0, r * 0.16, r * 0.1, 0.15 * Math.PI, 0.85 * Math.PI); c.stroke();
        } else if (it.kind === "pal") {
          drawCustomSquishy(c, { shape: "star", color: "#ffe28a", face: "starry", glaze: "none", sprinkles: "none" }, r * 0.96, it.happy, null);
        } else {
          drawCustomSquishy(c, { shape: "cloud", color: it.color, face: "happy", glaze: "none", sprinkles: "none" }, r * 0.94, it.happy, null);
        }
        c.restore();
      }
    }
  };

  // ---------------------------------------------------------------- 8. MAKE YOUR OWN SQUISHY STUDIO
  const MAKER_SHAPES = [
    { id: "bear", name: "🐻 Bear" }, { id: "cat", name: "🐱 Cat" }, { id: "dumpling", name: "🥟 Dumpling" },
    { id: "star", name: "⭐ Star" }, { id: "heart", name: "💖 Heart" }, { id: "cupcake", name: "🧁 Cupcake" },
    { id: "boba", name: "🧋 Boba" }, { id: "cloud", name: "☁️ Cloud" }, { id: "donut", name: "🍩 Donut" },
  ];
  const MAKER_COLORS = [
    { id: "#ffb5d8", name: "Pink" }, { id: "#ffc3a0", name: "Peach" }, { id: "#a8ecd0", name: "Mint" },
    { id: "#cdb8ff", name: "Lavender" }, { id: "#a9dcff", name: "Sky" }, { id: "#ffe68f", name: "Butter" },
    { id: "#fff5e6", name: "Cream" }, { id: "#ff9bb5", name: "Berry" }, { id: "#c9f299", name: "Matcha" },
  ];
  const MAKER_GLAZES = [
    { id: "none", name: "None" }, { id: "strawberry", name: "🍓 Pink" }, { id: "chocolate", name: "🍫 Choco" },
    { id: "matcha", name: "🍵 Matcha" }, { id: "vanilla", name: "🍦 Vanilla" }, { id: "galaxy", name: "🌌 Galaxy" },
  ];
  const MAKER_SPRINKLES = [
    { id: "none", name: "None" }, { id: "rainbow", name: "🌈 Rainbow" }, { id: "stars", name: "✨ Stars" },
    { id: "pearls", name: "⚪ Pearls" }, { id: "hearts", name: "💕 Hearts" },
  ];
  const MAKER_FACES = [
    { id: "happy", name: "😊 Happy" }, { id: "starry", name: "🤩 Starry" }, { id: "wink", name: "😉 Wink" },
    { id: "giggles", name: "😄 Giggles" }, { id: "sleepy", name: "😴 Sleepy" },
  ];
  const MAKER_FEELS = [
    { id: "mochi", name: "🍡 Jiggly Mochi" }, { id: "foam", name: "☁️ Slow-Rise" }, { id: "pop", name: "🫧 Bubbly Pop" },
  ];
  const MAKER_TABS = [
    { id: "shape", label: "Shape" }, { id: "color", label: "Color" }, { id: "glaze", label: "Glaze" },
    { id: "sprinkles", label: "Sparkles" }, { id: "face", label: "Face" }, { id: "feel", label: "Feel" },
    { id: "shelf", label: "⭐ Shelf" },
  ];

  const maker = {
    cfg: { name: "My Squishy", shape: "bear", color: "#ffb5d8", glaze: "strawberry", sprinkles: "rainbow", face: "happy", feel: "mochi" },
    tab: "shape",
    cx: 150, cy: 150, R: 110,
    sx: 1, sy: 1, vsx: 0, vsy: 0, dx: 0, dy: 0, vdx: 0, vdy: 0, happy: 0,
    dents: [],
    ptrs: new Map(),
    resize() {
      this.cx = W / 2;
      this.cy = H / 2 + 4;
      this.R = Math.min(W, H) * 0.34;
    },
    enter() { this.resize(); this.renderUI(); },
    down(id, x, y) {
      if (Math.hypot(x - this.cx, y - this.cy) > this.R * 1.25) return;
      this.ptrs.set(id, { lx: x, ly: y });
      this.happy = 1.0;
      if (this.cfg.feel === "foam") {
        this.dents.push({ x: x - this.cx, y: y - this.cy, depth: 1.0, hold: 0.35 });
        if (this.dents.length > 8) this.dents.shift();
        this.sx = 1.12; this.sy = 0.88;
        Sound.play("plush", { vol: 0.72, rate: 0.96 });
      } else if (this.cfg.feel === "pop") {
        this.sx = 1.28; this.sy = 0.74; this.vsx += 3; this.vsy -= 3;
        Sound.play("pop", { vol: 0.78, rate: 1.08 + Math.random() * 0.16 });
        ring(x, y, "#ff9fd0", this.R * 0.55, 0.4);
        burst(x, y, 8, ["#ffffff", "#ffd6ec", "#a9dcff"], { shape: "star", sp1: 180, g: 50, max: 0.55 });
      } else {
        this.sx = 1.26; this.sy = 0.76; this.vsx += 2.5; this.vsy -= 2.5;
        Sound.play("mochi", { vol: 0.75, rate: 1.02 + Math.random() * 0.14 });
        burst(x, y, 6, ["#fff", "#ffd6ec", "#fff0a6"], { shape: "star", sp1: 150, g: 55, max: 0.5 });
      }
    },
    move(id, x, y) {
      const p = this.ptrs.get(id); if (!p) return;
      const mx = x - p.lx, my = y - p.ly; p.lx = x; p.ly = y;
      this.dx = clamp(this.dx + mx * 0.45, -36, 36);
      this.dy = clamp(this.dy + my * 0.45, -36, 36);
    },
    up(id) {
      if (!this.ptrs.has(id)) return;
      this.ptrs.delete(id);
      this.vsx += (1 - this.sx) * 12; this.vsy += (1 - this.sy) * 12;
    },
    update(dt) {
      this.vdx += (-110 * this.dx - 6.5 * this.vdx) * dt; this.dx += this.vdx * dt;
      this.vdy += (-110 * this.dy - 6.5 * this.vdy) * dt; this.dy += this.vdy * dt;
      this.vsx += (-150 * (this.sx - 1) - 5.8 * this.vsx) * dt; this.sx += this.vsx * dt;
      this.vsy += (-150 * (this.sy - 1) - 5.8 * this.vsy) * dt; this.sy += this.vsy * dt;
      this.happy = Math.max(0, this.happy - dt);
      for (let i = this.dents.length - 1; i >= 0; i--) {
        const d = this.dents[i];
        if (d.hold > 0) d.hold -= dt;
        else { d.depth -= dt / 2.4; if (d.depth <= 0) this.dents.splice(i, 1); }
      }
    },
    draw(c) {
      c.save();
      c.translate(this.cx + this.dx, this.cy + this.dy);
      c.fillStyle = "rgba(150, 95, 155, 0.14)";
      c.beginPath(); c.ellipse(0, this.R * 0.92, this.R * 0.85, this.R * 0.16, 0, 0, TAU); c.fill();
      c.scale(this.sx, this.sy);
      drawCustomSquishy(c, this.cfg, this.R, this.happy, this.dents);
      c.restore();
    },
    renderUI() {
      const tabsEl = $("makerTabs"), optsEl = $("makerOpts");
      if (!tabsEl || !optsEl) return;
      tabsEl.textContent = "";
      for (const t of MAKER_TABS) {
        const b = document.createElement("button");
        b.type = "button";
        b.className = "stab" + (this.tab === t.id ? " active" : "");
        b.textContent = t.label;
        b.addEventListener("click", () => { this.tab = t.id; this.renderUI(); });
        tabsEl.appendChild(b);
      }

      optsEl.textContent = "";
      const addChips = (arr, key) => {
        for (const it of arr) {
          const b = document.createElement("button");
          b.type = "button";
          b.className = "opt-chip" + (this.cfg[key] === it.id ? " active" : "");
          b.textContent = it.name;
          b.addEventListener("click", () => {
            this.cfg[key] = it.id;
            this.sx = 1.18; this.sy = 0.84; this.happy = 0.8;
            Sound.play("pop", { vol: 0.55, rate: 1.1 });
            this.renderUI();
          });
          optsEl.appendChild(b);
        }
      };

      if (this.tab === "shape") addChips(MAKER_SHAPES, "shape");
      else if (this.tab === "color") {
        for (const col of MAKER_COLORS) {
          const b = document.createElement("button");
          b.type = "button";
          b.className = "opt-dot" + (this.cfg.color === col.id ? " active" : "");
          b.style.background = col.id;
          b.setAttribute("aria-label", col.name);
          b.addEventListener("click", () => {
            this.cfg.color = col.id;
            this.sx = 1.16; this.sy = 0.86;
            Sound.play("pop", { vol: 0.55, rate: 1.12 });
            this.renderUI();
          });
          optsEl.appendChild(b);
        }
      } else if (this.tab === "glaze") addChips(MAKER_GLAZES, "glaze");
      else if (this.tab === "sprinkles") addChips(MAKER_SPRINKLES, "sprinkles");
      else if (this.tab === "face") addChips(MAKER_FACES, "face");
      else if (this.tab === "feel") addChips(MAKER_FEELS, "feel");
      else if (this.tab === "shelf") {
        const row = document.createElement("div");
        row.className = "maker-save-row";
        const inp = document.createElement("input");
        inp.type = "text"; inp.maxLength = 24; inp.className = "maker-name";
        inp.placeholder = "Name squishy..."; inp.value = this.cfg.name || "";
        inp.setAttribute("aria-label", "Squishy name");
        inp.addEventListener("input", () => { this.cfg.name = inp.value; });
        const saveBtn = document.createElement("button");
        saveBtn.type = "button"; saveBtn.className = "opt-chip active";
        saveBtn.textContent = "💾 Save";
        saveBtn.addEventListener("click", () => {
          const nm = (inp.value || "My Squishy").trim().slice(0, 24) || "My Squishy";
          const list = loadCustomSquishies();
          list.push({ ...this.cfg, name: nm, id: Date.now().toString(36) });
          saveCustomSquishies(list);
          tower.syncCustomBtn();
          Sound.play("mochi", { vol: 0.7, rate: 1.16 });
          this.happy = 1.2;
          this.renderUI();
        });
        row.appendChild(inp); row.appendChild(saveBtn);
        optsEl.appendChild(row);

        const list = loadCustomSquishies();
        for (const item of list.slice().reverse()) {
          const card = document.createElement("div");
          card.className = "shelf-card";
          const loadB = document.createElement("button");
          loadB.type = "button"; loadB.className = "shelf-load";
          loadB.textContent = "✨ " + item.name;
          loadB.addEventListener("click", () => {
            this.cfg = { ...item };
            this.sx = 1.2; this.sy = 0.82; this.happy = 1.0;
            Sound.play("mochi", { vol: 0.65, rate: 1.08 });
            this.renderUI();
          });
          const delB = document.createElement("button");
          delB.type = "button"; delB.className = "shelf-del";
          delB.setAttribute("aria-label", "Delete " + item.name);
          delB.textContent = "✕";
          delB.addEventListener("click", () => {
            const next = loadCustomSquishies().filter((x) => x.id !== item.id);
            saveCustomSquishies(next);
            tower.syncCustomBtn();
            this.renderUI();
          });
          card.appendChild(loadB); card.appendChild(delB);
          optsEl.appendChild(card);
        }
      }
    }
  };

  // 3D mode shims (delegated to plush3d.js and avatar3d.js)
  const plush3dMode = {
    is3D: true,
    enter() { if (window.__plush3d) window.__plush3d.enter(); },
    leave() { if (window.__plush3d) window.__plush3d.leave(); },
    resize() { if (window.__plush3d) window.__plush3d.resize(); },
    down() {}, move() {}, up() {}, update() {}, draw() {},
  };
  const avatarMode = {
    is3D: true,
    enter() { if (window.__avatar3d) window.__avatar3d.enter(); },
    leave() { if (window.__avatar3d) window.__avatar3d.leave(); },
    resize() { if (window.__avatar3d) window.__avatar3d.resize(); },
    down() {}, move() {}, up() {}, update() {}, draw() {},
  };


  // ---------------------------------------------------------------- COLOR BY NUMBER (touch-first, vector art, on-device only)
  const CBN_KEY = "saigesWorld.colorByNumber.v1";
  const CBN_INK = "#2f2236";
  const CBN_PAINT_KEY = "saigesWorld.colorPaint.v1";
  const cbn = {
    T: (window.CBN_TEMPLATES || []), tpl: null, regions: [], paths: [], used: [], filled: [], fillAnim: [], byId: {}, sel: 1,
    S: 1, ox: 0, oy: 0, t: 0, wig: null, boost: 0, built: false, hitCtx: null, card: null, celebrated: false,
    store: { tpl: "kitty", filled: {}, done: {} },
    // ---------- freehand paint studio: Marker / Crayon / Glitter / Fill / Eraser, locked inside the lines
    PX: 640, FREE: ["#ff4d4d", "#ff8a3d", "#ffc933", "#ffe96b", "#9be15d", "#34c76b", "#27c4b6", "#4fc3ff", "#3f7bff", "#7a5cff", "#c15bff", "#ff6fb5", "#ffb3d1", "#8b5a3c", "#ffffff", "#3a2a44"],
    style: "paint", lines: true, tool: "marker", size: 1, color: "#ff6fb5", pc: null, pcs: {}, undoSt: [], ps: null, sc: null, mcv: null, mk: null, pv: null, ll: null, linesDirty: true, clearArm: 0, saveT: 0, lastSpark: 0,
    newCanvas() { const c = document.createElement("canvas"); c.width = c.height = this.PX; return c; },
    initLayers() { if (this.sc) return; this.sc = this.newCanvas(); this.mcv = this.newCanvas(); this.mk = this.newCanvas(); this.pv = this.newCanvas(); },
    attachPaint(id) {
      this.initLayers(); this.ps = null; this.undoSt = []; this.linesDirty = true;
      let c = this.pcs[id];
      if (!c) {
        c = this.newCanvas(); this.pcs[id] = c;
        try {
          const m = JSON.parse(localStorage.getItem(CBN_PAINT_KEY) || "{}"), u = m && m[id];
          if (typeof u === "string" && u.indexOf("data:image/png") === 0) {
            const im = new Image();
            im.onload = () => { const g = c.getContext("2d"); g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = "source-over"; g.drawImage(im, 0, 0, c.width, c.height); };
            im.src = u;
          }
        } catch (e) {}
      }
      this.pc = c;
    },
    savePaintSoon() { clearTimeout(this.saveT); this.saveT = setTimeout(() => this.savePaint(), 700); },
    savePaint() {
      if (!this.tpl || !this.pc) return;
      try {
        const url = this.pc.toDataURL("image/png");
        let m = JSON.parse(localStorage.getItem(CBN_PAINT_KEY) || "{}"); if (!m || typeof m !== "object") m = {};
        if (url.length > 7e5) return;
        m[this.tpl.id] = url;
        const s = JSON.stringify(m); if (s.length > 3e6) return;
        localStorage.setItem(CBN_PAINT_KEY, s);
      } catch (e) {}
    },
    say(msg) { const h = $("hint"); h.textContent = msg; h.classList.remove("hide"); clearTimeout(this.sayT); this.sayT = setTimeout(() => h.classList.add("hide"), 2200); },
    setStyle(s) { this.style = s === "numbers" ? "numbers" : "paint"; this.ps = null; this.save(); this.refreshStyleUI(); Sound.play("pop", { vol: 0.35, rate: 1.2 }); },
    refreshStyleUI() {
      const p = this.style === "paint";
      for (const [id, on] of [["cbnModeNum", !p], ["cbnModePaint", p]]) { const b = $(id); b.classList.toggle("on", on); b.setAttribute("aria-pressed", on ? "true" : "false"); }
      $("cbnLines").hidden = !p; $("cbnBrushes").hidden = !p; $("cbnFree").hidden = !p; $("cbnUndo").hidden = !p; $("cbnClear").hidden = !p;
      $("cbnPalette").hidden = p; $("cbnReset").hidden = p;
      const L = $("cbnLines"); L.classList.toggle("on", this.lines); L.setAttribute("aria-pressed", this.lines ? "true" : "false"); L.textContent = (this.lines ? "🔒" : "🔓") + " In Lines";
      for (const b of document.querySelectorAll(".cbn-br")) { const on = b.dataset.tool === this.tool; b.classList.toggle("active", on); b.setAttribute("aria-pressed", on ? "true" : "false"); }
      for (const b of document.querySelectorAll(".cbn-size")) { const on = Number(b.dataset.i) === this.size; b.classList.toggle("active", on); b.setAttribute("aria-pressed", on ? "true" : "false"); b.hidden = this.tool === "bucket"; }
      for (const b of document.querySelectorAll(".cbn-fc")) { const on = b.dataset.c === this.color && this.tool !== "eraser"; b.classList.toggle("active", on); b.setAttribute("aria-pressed", on ? "true" : "false"); }
      this.linesDirty = true;
    },
    buildPaintUI() {
      const br = $("cbnBrushes");
      for (const [id, em, nm] of [["marker", "🖊️", "Marker"], ["crayon", "🖍️", "Crayon"], ["glitter", "✨", "Glitter"], ["bucket", "🪣", "Fill"], ["eraser", "🧽", "Eraser"]]) {
        const b = document.createElement("button"); b.type = "button"; b.className = "cbn-br"; b.dataset.tool = id; b.setAttribute("aria-label", nm);
        const e = document.createElement("span"); e.textContent = em; const s = document.createElement("small"); s.textContent = nm; b.appendChild(e); b.appendChild(s);
        b.addEventListener("click", () => { unlock(); this.tool = id; this.save(); this.refreshStyleUI(); Sound.play("pop", { vol: 0.3, rate: 1.3 }); });
        br.appendChild(b);
      }
      const sz = document.createElement("div"); sz.className = "cbn-sizes"; br.appendChild(sz);
      [6, 11, 17].forEach((px, i) => {
        const b = document.createElement("button"); b.type = "button"; b.className = "cbn-size"; b.dataset.i = String(i); b.setAttribute("aria-label", "Brush size " + (i + 1));
        const d = document.createElement("i"); d.style.width = d.style.height = px + "px"; b.appendChild(d);
        b.addEventListener("click", () => { unlock(); this.size = i; this.save(); this.refreshStyleUI(); Sound.play("pop", { vol: 0.2, rate: 1 + i * 0.1 }); });
        sz.appendChild(b);
      });
      const fr = $("cbnFree");
      for (const hex of this.FREE) {
        const b = document.createElement("button"); b.type = "button"; b.className = "cbn-fc"; b.dataset.c = hex; b.style.setProperty("--c", hex); b.setAttribute("aria-label", "Paint color " + hex);
        b.addEventListener("click", () => { unlock(); this.color = hex; if (this.tool === "eraser") this.tool = "marker"; this.save(); this.refreshStyleUI(); Sound.play("pop", { vol: 0.25, rate: 1.4 }); });
        fr.appendChild(b);
      }
      $("cbnModeNum").addEventListener("click", () => { unlock(); this.setStyle("numbers"); });
      $("cbnModePaint").addEventListener("click", () => { unlock(); this.setStyle("paint"); });
      $("cbnLines").addEventListener("click", () => { unlock(); this.lines = !this.lines; this.save(); this.refreshStyleUI(); this.say(this.lines ? "In Lines on — paint stays inside! 🔒" : "In Lines off — paint anywhere! 🔓"); Sound.play("pop", { vol: 0.3, rate: this.lines ? 1.3 : 0.9 }); });
      $("cbnUndo").addEventListener("click", () => { unlock(); this.undo(); });
      $("cbnClear").addEventListener("click", () => { unlock(); this.tapClear(); });
    },
    pushUndo() { const c = this.newCanvas(); c.getContext("2d").drawImage(this.pc, 0, 0); this.undoSt.push(c); if (this.undoSt.length > 10) this.undoSt.shift(); },
    undo() {
      const c = this.undoSt.pop(); if (!c || !this.pc) { this.say("Nothing to undo yet ✨"); return; }
      const g = this.pc.getContext("2d"); g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = "source-over"; g.clearRect(0, 0, this.PX, this.PX); g.drawImage(c, 0, 0);
      this.ps = null; this.savePaintSoon(); Sound.play("pop", { vol: 0.3, rate: 0.8 });
    },
    disarm() { this.clearArm = 0; const b = $("cbnClear"); b.textContent = "🗑️"; b.classList.remove("arm"); },
    tapClear() {
      const b = $("cbnClear");
      if (!this.clearArm) { this.clearArm = 1; b.textContent = "Tap again!"; b.classList.add("arm"); clearTimeout(this.clearT); this.clearT = setTimeout(() => this.disarm(), 2500); return; }
      clearTimeout(this.clearT); this.disarm();
      if (!this.pc) return;
      this.pushUndo(); const g = this.pc.getContext("2d"); g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, this.PX, this.PX);
      this.ps = null; this.savePaintSoon(); Sound.play("pop", { vol: 0.4, rate: 0.7 }); this.say("Fresh page! ✨");
    },
    brushW() { const base = [5, 10, 18][this.size] || 10; return this.tool === "eraser" ? base * 1.7 : this.tool === "glitter" ? base * 1.25 : base; },
    // The exact region R the finger landed in: its path minus every region painted on top of it (so eyes/mouth etc. stay separate).
    buildMask(i, cardOnly) {
      const g = this.mk.getContext("2d"), P = this.PX, k = P / 300;
      g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = "source-over"; g.clearRect(0, 0, P, P);
      g.setTransform(k, 0, 0, k, 0, 0); g.fillStyle = "#000";
      g.fill(this.paths[cardOnly ? 0 : i]);
      if (!cardOnly) { g.globalCompositeOperation = "destination-out"; for (let j = i + 1; j < this.paths.length; j++) g.fill(this.paths[j]); }
      g.globalCompositeOperation = "source-over"; g.setTransform(1, 0, 0, 1, 0, 0);
    },
    applyMask() {
      const g = this.mcv.getContext("2d"), P = this.PX;
      g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = "source-over"; g.clearRect(0, 0, P, P); g.drawImage(this.sc, 0, 0);
      g.globalCompositeOperation = "destination-in"; g.drawImage(this.mk, 0, 0); g.globalCompositeOperation = "source-over";
    },
    dab(g, x, y, w) {
      const col = this.color;
      if (this.tool === "crayon") {
        const cnt = Math.ceil(w * 0.9) + 2;
        for (let n = 0; n < cnt; n++) {
          const a = Math.random() * TAU, r = Math.sqrt(Math.random()) * w * 0.5;
          g.globalAlpha = 0.5 + Math.random() * 0.5; g.fillStyle = Math.random() < 0.18 ? p2shade(col, 0.28) : col;
          g.beginPath(); g.arc(x + Math.cos(a) * r, y + Math.sin(a) * r, 0.5 + Math.random() * w * 0.09, 0, TAU); g.fill();
        }
        g.globalAlpha = 1;
      } else if (this.tool === "glitter") {
        const cnt = Math.ceil(w * 0.22) + 1;
        const cols = ["#ffffff", "#fff3a8", p2shade(col, 0.55), col, "#ffd6f0"];
        for (let n = 0; n < cnt; n++) {
          const a = Math.random() * TAU, r = Math.sqrt(Math.random()) * w * 0.55, s = 0.9 + Math.random() * (1.2 + w * 0.12), px = x + Math.cos(a) * r, py = y + Math.sin(a) * r;
          g.globalAlpha = 0.75 + Math.random() * 0.25; g.fillStyle = cols[(Math.random() * cols.length) | 0];
          g.beginPath(); g.moveTo(px, py - s * 1.5); g.lineTo(px + s * 0.5, py); g.lineTo(px, py + s * 1.5); g.lineTo(px - s * 0.5, py); g.closePath(); g.fill();
          g.beginPath(); g.moveTo(px - s * 1.5, py); g.lineTo(px, py + s * 0.5); g.lineTo(px + s * 1.5, py); g.lineTo(px, py - s * 0.5); g.closePath(); g.fill();
        }
        g.globalAlpha = 1;
      }
    },
    dot(tx, ty) {
      const g = this.sc.getContext("2d"), k = this.PX / 300, w = this.brushW(); g.setTransform(k, 0, 0, k, 0, 0);
      if (this.tool === "marker" || this.tool === "eraser") { g.fillStyle = this.tool === "eraser" ? "#000" : this.color; g.beginPath(); g.arc(tx, ty, w / 2, 0, TAU); g.fill(); }
      else { if (this.tool === "glitter") { g.globalAlpha = 0.5; g.fillStyle = this.color; g.beginPath(); g.arc(tx, ty, w * 0.35, 0, TAU); g.fill(); g.globalAlpha = 1; } for (let n = 0; n < 4; n++) this.dab(g, tx, ty, w); }
    },
    drawCurve(p0, c, p2) {
      const g = this.sc.getContext("2d"), k = this.PX / 300, w = this.brushW(); g.setTransform(k, 0, 0, k, 0, 0); g.lineCap = g.lineJoin = "round";
      if (this.tool === "marker" || this.tool === "eraser") { g.strokeStyle = this.tool === "eraser" ? "#000" : this.color; g.lineWidth = w; g.beginPath(); g.moveTo(p0[0], p0[1]); g.quadraticCurveTo(c[0], c[1], p2[0], p2[1]); g.stroke(); return; }
      g.strokeStyle = this.color; g.globalAlpha = this.tool === "glitter" ? 0.45 : 0.32; g.lineWidth = w * (this.tool === "glitter" ? 0.7 : 0.8);
      g.beginPath(); g.moveTo(p0[0], p0[1]); g.quadraticCurveTo(c[0], c[1], p2[0], p2[1]); g.stroke(); g.globalAlpha = 1;
      const len = Math.hypot(c[0] - p0[0], c[1] - p0[1]) + Math.hypot(p2[0] - c[0], p2[1] - c[1]);
      const step = this.tool === "crayon" ? Math.max(0.8, w * 0.18) : Math.max(1.4, w * 0.3), n = Math.max(1, Math.ceil(len / step));
      for (let s = 1; s <= n; s++) { const t = s / n, u = 1 - t; this.dab(g, u * u * p0[0] + 2 * u * t * c[0] + t * t * p2[0], u * u * p0[1] + 2 * u * t * c[1] + t * t * p2[1], w); }
    },
    downPaint(id, x, y) {
      if (this.ps) return;
      const [tx, ty] = this.toLocal(x, y);
      if (tx < 0 || ty < 0 || tx > 300 || ty > 300) return;
      const i = this.hit(tx, ty); if (i < 0) return;
      this.initLayers(); this.disarm();
      const P = this.PX, sg = this.sc.getContext("2d");
      sg.setTransform(1, 0, 0, 1, 0, 0); sg.globalCompositeOperation = "source-over"; sg.clearRect(0, 0, P, P);
      if (this.tool === "bucket") {
        this.pushUndo(); this.buildMask(i, false);
        sg.fillStyle = this.color; sg.fillRect(0, 0, P, P); this.applyMask();
        const p = this.pc.getContext("2d"); p.setTransform(1, 0, 0, 1, 0, 0); p.globalCompositeOperation = "source-over"; p.drawImage(this.mcv, 0, 0); sg.clearRect(0, 0, P, P);
        burst(x, y, 14, [this.color, "#ffffff", "#ffe066", "#ff8fc7"], { sp0: 40, sp1: 170, max: 0.8, size: 6, up: 50, g: 240 });
        ring(x, y, this.color, 38, 0.45); Sound.play("pop", { vol: 0.5, rate: 0.9 + Math.random() * 0.3 }); this.savePaintSoon();
        return;
      }
      this.pushUndo(); this.buildMask(this.lines ? i : 0, !this.lines);
      this.ps = { id, p0: [tx, ty], p1: [tx, ty], dirty: true, region: i, eraser: this.tool === "eraser" };
      this.dot(tx, ty); Sound.play("pop", { vol: 0.12, rate: 1.5 + Math.random() * 0.3 });
    },
    movePaint(x, y) {
      const ps = this.ps, [tx, ty] = this.toLocal(x, y);
      if (Math.hypot(tx - ps.p1[0], ty - ps.p1[1]) < 0.5) return;
      const mid = [(ps.p1[0] + tx) / 2, (ps.p1[1] + ty) / 2];
      this.drawCurve(ps.p0, ps.p1, mid); ps.p0 = mid; ps.p1 = [tx, ty]; ps.dirty = true;
      if (this.tool === "glitter") { const now = performance.now(); if (now - this.lastSpark > 360) { this.lastSpark = now; sparkle(x + rand(-8, 8), y + rand(-8, 8), Math.random() < 0.5 ? "#fff7c2" : this.color); } }
    },
    commitStroke() {
      const ps = this.ps; if (!ps) return;
      this.drawCurve(ps.p0, ps.p1, ps.p1); this.applyMask();
      const g = this.pc.getContext("2d"); g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = ps.eraser ? "destination-out" : "source-over"; g.drawImage(this.mcv, 0, 0); g.globalCompositeOperation = "source-over";
      this.sc.getContext("2d").clearRect(0, 0, this.PX, this.PX); this.ps = null; this.savePaintSoon();
    },
    livePaint() {
      if (!this.ps || !this.pc) return this.pc;
      if (this.ps.dirty) {
        this.applyMask();
        const g = this.pv.getContext("2d"); g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = "source-over"; g.clearRect(0, 0, this.PX, this.PX); g.drawImage(this.pc, 0, 0);
        g.globalCompositeOperation = this.ps.eraser ? "destination-out" : "source-over"; g.drawImage(this.mcv, 0, 0); g.globalCompositeOperation = "source-over"; this.ps.dirty = false;
      }
      return this.pv;
    },
    // Crisp line art lives on its own layer (painter's order, so hidden outlines stay hidden) and is always composited ABOVE the paint.
    buildLines() {
      const side = Math.max(2, Math.round(300 * this.S * DPR));
      if (!this.ll || this.ll.width !== side) { this.ll = document.createElement("canvas"); this.ll.width = this.ll.height = side; }
      const g = this.ll.getContext("2d"), k = side / 300;
      g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = "source-over"; g.clearRect(0, 0, side, side); g.setTransform(k, 0, 0, k, 0, 0); g.lineJoin = g.lineCap = "round";
      for (let i = 1; i < this.paths.length; i++) {
        const p = this.paths[i], r = this.regions[i];
        g.save();
        if (this.wig && this.wig.i === i) { const w = this.wig, l = r.ls[0], a = Math.sin(w.t * 34) * 0.06 * (1 - w.t / 0.55); g.translate(l[0], l[1]); g.rotate(a); g.translate(-l[0], -l[1]); }
        g.globalCompositeOperation = "destination-out"; g.fill(p); g.globalCompositeOperation = "source-over";
        g.lineWidth = 3.2; g.strokeStyle = CBN_INK; g.stroke(p); g.restore();
      }
      g.lineWidth = 3.6; g.strokeStyle = CBN_INK; g.stroke(this.card);
      this.linesDirty = false;
    },
    load() {
      try { const v = JSON.parse(localStorage.getItem(CBN_KEY) || "null"); if (v && typeof v === "object") { this.store.tpl = typeof v.tpl === "string" ? v.tpl : "kitty"; this.store.filled = v.filled && typeof v.filled === "object" ? v.filled : {}; this.store.done = v.done && typeof v.done === "object" ? v.done : {}; this.style = v.style === "numbers" ? "numbers" : "paint"; this.lines = v.lines !== false; if (["marker", "crayon", "glitter", "bucket", "eraser"].indexOf(v.tool) >= 0) this.tool = v.tool; if (v.size === 0 || v.size === 1 || v.size === 2) this.size = v.size; if (typeof v.color === "string" && /^#[0-9a-f]{6}$/i.test(v.color)) this.color = v.color; } } catch (e) {}
    },
    save() { try { localStorage.setItem(CBN_KEY, JSON.stringify({ v: 1, tpl: this.store.tpl, filled: this.store.filled, done: this.store.done, style: this.style, lines: this.lines, tool: this.tool, size: this.size, color: this.color })); } catch (e) {} },
    persist() {
      if (!this.tpl) return;
      const arr = []; this.filled.forEach((f, i) => { if (f) arr.push(i); });
      this.store.filled[this.tpl.id] = arr;
      if (arr.length === this.regions.length) this.store.done[this.tpl.id] = 1; else delete this.store.done[this.tpl.id];
      this.store.tpl = this.tpl.id; this.save();
    },
    buildUI() {
      if (this.built) return; this.built = true;
      this.hitCtx = document.createElement("canvas").getContext("2d");
      const pick = $("cbnPicker");
      for (const t of this.T) {
        const b = document.createElement("button");
        b.type = "button"; b.className = "cbn-tab"; b.dataset.tpl = t.id; b.setAttribute("aria-label", t.name); b.title = t.name;
        const e = document.createElement("span"); e.className = "cbn-tab-emoji"; e.textContent = t.emoji;
        const n = document.createElement("span"); n.className = "cbn-tab-name"; n.textContent = t.name;
        const ck = document.createElement("span"); ck.className = "cbn-tab-done"; ck.textContent = "✅"; ck.hidden = true;
        b.appendChild(e); b.appendChild(n); b.appendChild(ck);
        b.addEventListener("click", () => { unlock(); this.setTemplate(t.id); Sound.play("pop", { vol: 0.4, rate: 1.2 }); });
        pick.appendChild(b);
      }
      $("cbnReset").addEventListener("click", () => { unlock(); this.reset(); });
      this.buildPaintUI();
    },
    refreshTabs() {
      for (const b of document.querySelectorAll("#cbnPicker .cbn-tab")) {
        const on = this.tpl && b.dataset.tpl === this.tpl.id;
        b.classList.toggle("active", Boolean(on)); b.setAttribute("aria-pressed", on ? "true" : "false");
        b.querySelector(".cbn-tab-done").hidden = !this.store.done[b.dataset.tpl];
      }
    },
    setTemplate(id) {
      const t = this.T.find((x) => x.id === id) || this.T[0];
      if (!t) return;
      this.tpl = t; this.regions = t.regions; this.paths = t.regions.map((r) => new Path2D(r.d));
      this.card = this.paths[0];
      this.byId = {}; t.regions.forEach((r, i) => { if (r.id) this.byId[r.id] = i; });
      this.used = []; t.regions.forEach((r) => { if (this.used.indexOf(r.n) < 0) this.used.push(r.n); }); this.used.sort((a, b) => a - b);
      this.filled = t.regions.map(() => 0); this.fillAnim = t.regions.map(() => 1);
      const saved = this.store.filled[t.id];
      if (Array.isArray(saved)) for (const i of saved) if (Number.isInteger(i) && i >= 0 && i < this.filled.length) this.filled[i] = 1;
      this.wig = null; this.celebrated = false; this.attachPaint(t.id);
      this.buildPalette(); this.pickNext(); this.refreshTabs(); this.updateBadge(); this.persist();
    },
    remaining(n) { let c = 0; this.regions.forEach((r, i) => { if (r.n === n && !this.filled[i]) c++; }); return c; },
    allDone() { return this.filled.every((f) => f); },
    pickNext() { if (this.remaining(this.sel) === 0 || this.used.indexOf(this.sel) < 0) { const nx = this.used.find((n) => this.remaining(n) > 0); this.sel = nx == null ? this.used[0] : nx; } this.refreshPalette(); },
    buildPalette() {
      const pal = $("cbnPalette"); pal.textContent = "";
      for (const n of this.used) {
        const [hex, name] = this.tpl.palette[n];
        const b = document.createElement("button");
        b.type = "button"; b.className = "cbn-sw"; b.dataset.n = String(n); b.style.setProperty("--c", hex);
        b.setAttribute("aria-label", "Color " + n + ", " + name);
        const lum = (parseInt(hex.slice(1, 3), 16) * 0.299 + parseInt(hex.slice(3, 5), 16) * 0.587 + parseInt(hex.slice(5, 7), 16) * 0.114);
        b.style.setProperty("--tc", lum > 150 ? "#4a2c4a" : "#ffffff");
        const num = document.createElement("b"); num.textContent = String(n);
        const ck = document.createElement("i"); ck.className = "chk"; ck.textContent = "✓"; ck.setAttribute("aria-hidden", "true");
        b.appendChild(num); b.appendChild(ck);
        b.addEventListener("click", () => { unlock(); this.sel = n; this.boost = 1.2; this.refreshPalette(); Sound.play("pop", { vol: 0.3, rate: 1.4 }); });
        pal.appendChild(b);
      }
    },
    refreshPalette() {
      for (const b of document.querySelectorAll(".cbn-sw")) {
        const n = Number(b.dataset.n);
        b.classList.toggle("active", n === this.sel); b.setAttribute("aria-pressed", n === this.sel ? "true" : "false");
        const done = this.remaining(n) === 0; b.classList.toggle("done", done);
        b.dataset.left = String(this.remaining(n));
      }
    },
    updateBadge() { $("cbnBadge").hidden = !(this.tpl && this.allDone()); },
    reset() {
      if (!this.tpl) return;
      this.filled = this.regions.map(() => 0); this.fillAnim = this.regions.map(() => 1); this.celebrated = false; this.sel = this.used[0];
      this.persist(); this.pickNext(); this.refreshTabs(); this.updateBadge();
      Sound.play("pop", { vol: 0.4, rate: 0.8 });
    },
    // -------- lifecycle
    enter() {
      this.buildUI(); this.load();
      this.setTemplate(this.tpl ? this.tpl.id : this.store.tpl);
      this.layout(); this.refreshStyleUI();
    },
    leave() { $("cbnBadge").hidden = true; if (this.ps) this.commitStroke(); this.disarm(); },
    layout() { const m = 6; this.S = Math.max(0.2, Math.min((W - m * 2) / 300, (H - m * 2) / 300)); this.ox = Math.round((W - 300 * this.S) / 2 * DPR) / DPR; this.oy = Math.round((H - 300 * this.S) / 2 * DPR) / DPR; this.linesDirty = true; },
    resize() { this.layout(); },
    move(id, x, y) { if (this.style === "paint" && this.ps && this.ps.id === id) this.movePaint(x, y); },
    up(id) { if (this.ps && this.ps.id === id) this.commitStroke(); },
    toLocal(x, y) { return [(x - this.ox) / this.S, (y - this.oy) / this.S]; },
    toScreen(x, y) { return [this.ox + x * this.S, this.oy + y * this.S]; },
    hit(tx, ty) {
      const g = this.hitCtx;
      for (let i = this.paths.length - 1; i >= 0; i--) if (g.isPointInPath(this.paths[i], tx, ty)) return i;
      return -1;
    },
    findNear(tx, ty) {
      const g = this.hitCtx, rad = 6;
      for (let ring = 1; ring <= 1; ring++) {
        for (let a = 0; a < 8; a++) {
          const px = tx + Math.cos(a * Math.PI / 4) * rad, py = ty + Math.sin(a * Math.PI / 4) * rad;
          const i = this.hit(px, py);
          if (i >= 0 && !this.filled[i] && this.regions[i].n === this.sel) return i;
        }
      }
      return -1;
    },
    down(id, x, y) { if (!this.tpl) return; if (this.style === "paint") this.downPaint(id, x, y); else this.downNum(id, x, y); },
    downNum(id, x, y) {
      if (!this.tpl) return;
      const [tx, ty] = this.toLocal(x, y);
      if (tx < 0 || ty < 0 || tx > 300 || ty > 300) return;
      let i = this.hit(tx, ty);
      if (i >= 0 && !(this.regions[i].n === this.sel && !this.filled[i])) { const near = this.findNear(tx, ty); if (near >= 0) i = near; }
      if (i < 0) return;
      const r = this.regions[i];
      if (this.filled[i]) { this.wig = { i, t: 0 }; Sound.play("pop", { vol: 0.15, rate: 0.7 }); return; }
      if (r.n !== this.sel) { this.wig = { i, t: 0 }; this.boost = 1.4; Sound.play("pop", { vol: 0.25, rate: 0.6 }); return; }
      this.fill(i, x, y);
    },
    fill(i, x, y) {
      const r = this.regions[i];
      this.filled[i] = 1; this.fillAnim[i] = 0;
      const col = this.tpl.palette[r.n][0];
      burst(x, y, 16, [col, "#ffffff", "#ffe066", "#ff8fc7"], { sp0: 40, sp1: 190, max: 0.9, size: 7, up: 60, g: 260 });
      for (let k = 0; k < 6; k++) sparkle(x + rand(-14, 14), y + rand(-14, 14), k % 2 ? "#fff7c2" : col);
      ring(x, y, col, 40, 0.5);
      Sound.play("pop", { vol: 0.6, rate: 0.9 + (r.n % 7) * 0.07 });
      if (Sound.ac && Sound.enabled) Sound.chime(Sound.ac.currentTime + 0.04);
      const wasSel = this.sel;
      this.persist(); this.pickNext(); this.refreshTabs();
      if (this.remaining(wasSel) === 0 && !this.allDone()) { Sound.play("mochi", { vol: 0.35, rate: 1.3 }); }
      if (this.allDone()) this.celebrate();
    },
    celebrate() {
      this.celebrated = true; this.updateBadge();
      const b = $("cbnBadge"); b.classList.remove("pop"); void b.offsetWidth; b.classList.add("pop");
      for (let k = 0; k < 6; k++) setTimeout(() => { if (mode === "color") burst(rand(W * 0.15, W * 0.85), rand(H * 0.1, H * 0.5), 26, CONFETTI, { sp0: 120, sp1: 380, max: 1.6, size: 10, up: 220, g: 380 }); }, k * 400);
      if (Sound.ac && Sound.enabled) { const t = Sound.ac.currentTime; Sound.chime(t); Sound.chime(t + 0.16); Sound.chime(t + 0.34); Sound.chime(t + 0.55); }
      Sound.play("plush", { vol: 0.35, rate: 1.2, chime: true });
    },
    update(dt) {
      this.t += dt;
      for (let i = 0; i < this.fillAnim.length; i++) if (this.fillAnim[i] < 1) this.fillAnim[i] = Math.min(1, this.fillAnim[i] + dt / 0.4);
      if (this.wig) { this.wig.t += dt; if (this.wig.t > 0.55) { this.wig = null; this.linesDirty = true; } }
      if (this.boost > 0) this.boost = Math.max(0, this.boost - dt);
    },
    // clean=true: no numbers / hints (used for the 📸 Share picture)
    paint(c, clean) {
      if (!this.tpl) return;
      const t = this.tpl, numMode = this.style === "numbers";
      if (this.linesDirty || this.wig) this.buildLines();
      c.save(); c.translate(this.ox, this.oy); c.scale(this.S, this.S);
      c.lineJoin = "round"; c.lineCap = "round";
      c.save(); c.clip(this.card);
      for (let i = 0; i < this.paths.length; i++) {
        const p = this.paths[i], r = this.regions[i];
        c.save();
        if (this.wig && this.wig.i === i && i !== 0) { const w = this.wig, l = r.ls[0], a = Math.sin(w.t * 34) * 0.06 * (1 - w.t / 0.55); c.translate(l[0], l[1]); c.rotate(a); c.translate(-l[0], -l[1]); }
        c.fillStyle = "#ffffff"; c.fill(p);
        if (this.filled[i]) {
          const a = easeOutBack(clamp(this.fillAnim[i], 0, 1));
          c.globalAlpha = clamp(a, 0, 1); c.fillStyle = t.palette[r.n][0]; c.fill(p); c.globalAlpha = 1;
        } else if (!clean && numMode && r.n === this.sel) {
          const pulse = 0.42 + 0.26 * Math.sin(this.t * 5) + (this.boost > 0 ? 0.22 : 0);
          c.globalAlpha = clamp(pulse, 0, 0.85); c.fillStyle = t.palette[r.n][0]; c.fill(p); c.globalAlpha = 1;
          c.lineWidth = 3; c.strokeStyle = t.palette[r.n][0] === "#ffffff" ? "#ff8fc7" : t.palette[r.n][0]; c.setLineDash([5, 4]); c.stroke(p); c.setLineDash([]);
        }
        c.restore();
      }
      const src = this.livePaint(); if (src) c.drawImage(src, 0, 0, 300, 300);
      c.restore();
      if (this.ll) c.drawImage(this.ll, 0, 0, 300, 300);
      for (const d of (t.deco || [])) {
        if (d.if != null && !this.filled[this.byId[d.if]]) continue;
        const p = new Path2D(d.d);
        if (d.f) { c.fillStyle = d.f; c.fill(p); }
        if (d.s && d.s !== "none") { c.strokeStyle = d.s; c.lineWidth = d.w || 2; c.stroke(p); }
      }
      if (!clean && numMode) {
        c.textAlign = "center"; c.textBaseline = "middle";
        for (let i = 0; i < this.regions.length; i++) {
          if (this.filled[i]) continue;
          const r = this.regions[i], hot = r.n === this.sel;
          const fs = r.fs * (hot ? 1.12 : 1);
          c.font = "800 " + fs + "px -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Arial, sans-serif";
          c.lineWidth = 3.2; c.strokeStyle = "rgba(255,255,255,0.92)"; c.fillStyle = hot ? "#3b1f47" : CBN_INK;
          for (const l of r.ls) { c.strokeText(String(r.n), l[0], l[1] + 0.5); c.fillText(String(r.n), l[0], l[1] + 0.5); }
        }
      }
      c.restore();
    },
    draw(c) { this.paint(c, false); },
    snapshotCanvas() {
      const out = document.createElement("canvas"); out.width = canvas.width; out.height = canvas.height;
      const g = out.getContext("2d"); g.setTransform(DPR, 0, 0, DPR, 0, 0);
      const keepWig = this.wig; this.wig = null; this.linesDirty = true;
      this.paint(g, true); this.wig = keepWig; this.linesDirty = true;
      return out;
    },
    // test helper: fill a given template region by index (same path as a real tap)
    tapRegion(i) { const l = this.regions[i].ls[0]; const [sx, sy] = this.toScreen(l[0], l[1]); this.sel = this.regions[i].n; this.down(0, sx, sy); }
  };

  // ================================================================ ANIMAL FACE CLICKERS + CLOTHING MAKER (shared art helpers)
  const PLAY2_LS = "saigesWorld";
  const CLK_KEY = PLAY2_LS + ".clickers.v1";
  const CLO_KEY = PLAY2_LS + ".customClothing.v1";
  const UIFONT = "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif";
  function ell(c, x, y, rx, ry, fill, rot) { c.beginPath(); c.ellipse(x, y, Math.max(0.001, rx), Math.max(0.001, ry), rot || 0, 0, TAU); if (fill) { c.fillStyle = fill; c.fill(); } }
  function poly(c, pts, fill) { c.beginPath(); for (let i = 0; i < pts.length; i++) { if (i) c.lineTo(pts[i][0], pts[i][1]); else c.moveTo(pts[i][0], pts[i][1]); } c.closePath(); c.fillStyle = fill; c.fill(); }
  function line(c, x1, y1, x2, y2, col, w) { c.beginPath(); c.moveTo(x1, y1); c.lineTo(x2, y2); c.strokeStyle = col; c.lineWidth = w; c.lineCap = "round"; c.stroke(); }
  function p2heart(c, x, y, s) { c.beginPath(); c.moveTo(x, y + 0.9 * s); c.bezierCurveTo(x - 1.3 * s, y - 0.1 * s, x - 0.6 * s, y - 1.1 * s, x, y - 0.35 * s); c.bezierCurveTo(x + 0.6 * s, y - 1.1 * s, x + 1.3 * s, y - 0.1 * s, x, y + 0.9 * s); c.closePath(); }
  function star5(c, x, y, r, rot) { c.beginPath(); for (let i = 0; i < 10; i++) { const rr = i % 2 ? r * 0.46 : r, a = (rot || -Math.PI / 2) + i * Math.PI / 5; c.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); } c.closePath(); }
  function p2shade(hex, amt) {
    const n = parseInt(hex.slice(1), 16); let r = n >> 16, g = (n >> 8) & 255, b = n & 255;
    const t = amt < 0 ? 0 : 255, p = Math.abs(amt);
    r = Math.round(r + (t - r) * p); g = Math.round(g + (t - g) * p); b = Math.round(b + (t - b) * p);
    return "#" + ((1 << 24) + (r << 16) + (g << 8) + b).toString(16).slice(1);
  }
  function lumOf(hex) { const n = parseInt(hex.slice(1), 16); return ((n >> 16) * 0.299 + ((n >> 8) & 255) * 0.587 + (n & 255) * 0.114); }
  function p2Eye(c, x, y, r, st) {
    if (st.h) { c.beginPath(); c.arc(x, y + r * 0.45, r * 1.05, Math.PI * 1.1, Math.PI * 1.9); c.strokeStyle = "#3b2440"; c.lineWidth = r * 0.5; c.lineCap = "round"; c.stroke(); return; }
    if (st.b) { line(c, x - r, y, x + r, y, "#3b2440", r * 0.45); return; }
    ell(c, x, y, r, r * 1.12, "#3b2440"); ell(c, x + r * 0.35, y - r * 0.38, r * 0.36, r * 0.36, "#fff");
  }
  function p2Blush(c, x, y, r) { ell(c, x, y, r, r * 0.62, "rgba(255,110,150,0.42)"); }
  function p2Smile(c, x, y, w, st, col) {
    if (st.h) { c.beginPath(); c.moveTo(x - w, y); c.quadraticCurveTo(x, y + w * 1.5, x + w, y); c.closePath(); c.fillStyle = "#c2475f"; c.fill(); ell(c, x, y + w * 0.78, w * 0.5, w * 0.3, "#ff8fa8"); return; }
    c.beginPath(); c.arc(x - w * 0.5, y, w * 0.5, 0.1, Math.PI * 0.95); c.arc(x + w * 0.5, y, w * 0.5, Math.PI * 0.05, Math.PI * 0.9); c.strokeStyle = col || "#7a4a3a"; c.lineWidth = 0.06; c.lineCap = "round"; c.stroke();
  }
  // Kawaii animal faces in unit space (head ~1 unit radius). st = { h: happy, b: blink }.
  function drawFace(c, id, x, y, u, st) {
    st = st || {};
    c.save(); c.translate(x, y); c.scale(u, u); c.lineCap = "round"; c.lineJoin = "round";
    const sx = [-1, 1];
    if (id === "cat" || id === "kitty") {
      for (const s of sx) { poly(c, [[s * 0.92, -0.1], [s * 0.8, -1.05], [s * 0.15, -0.78]], "#f29a3a"); poly(c, [[s * 0.78, -0.3], [s * 0.72, -0.84], [s * 0.36, -0.7]], "#ffb3c8"); }
      ell(c, 0, 0, 1.0, 0.86, "#ffb35c");
      line(c, 0, -0.86, 0, -0.58, "#e8832a", 0.07); line(c, -0.22, -0.84, -0.18, -0.62, "#e8832a", 0.07); line(c, 0.22, -0.84, 0.18, -0.62, "#e8832a", 0.07);
      ell(c, 0, 0.32, 0.46, 0.3, "#fff1dc");
      for (const s of sx) { p2Eye(c, s * 0.4, -0.05, 0.13, st); p2Blush(c, s * 0.7, 0.22, 0.15); line(c, s * 0.58, 0.2, s * 1.08, 0.12, "rgba(120,80,60,0.55)", 0.035); line(c, s * 0.58, 0.3, s * 1.08, 0.33, "rgba(120,80,60,0.55)", 0.035); }
      poly(c, [[-0.09, 0.14], [0.09, 0.14], [0, 0.24]], "#ff7ea6"); p2Smile(c, 0, 0.27, 0.1, st);
    } else if (id === "dog" || id === "puppy") {
      for (const s of sx) ell(c, s * 0.98, 0.06, 0.3, 0.62, "#a8693b", s * 0.28);
      ell(c, 0, 0, 0.98, 0.88, "#f3c892");
      ell(c, -0.42, -0.08, 0.3, 0.32, "#b9784a");
      ell(c, 0, 0.34, 0.5, 0.34, "#fff1dc");
      for (const s of sx) { p2Eye(c, s * 0.4, -0.08, 0.13, st); p2Blush(c, s * 0.74, 0.26, 0.14); }
      ell(c, 0, 0.17, 0.2, 0.14, "#3b2440"); ell(c, -0.06, 0.13, 0.05, 0.03, "#fff");
      c.beginPath(); c.moveTo(0, 0.3); c.lineTo(0, 0.38); c.strokeStyle = "#3b2440"; c.lineWidth = 0.05; c.stroke();
      if (st.h) { ell(c, 0, 0.55, 0.16, 0.2, "#ff7a96"); } else { c.beginPath(); c.arc(-0.11, 0.38, 0.11, 0, Math.PI * 0.9); c.arc(0.11, 0.38, 0.11, Math.PI * 0.1, Math.PI); c.strokeStyle = "#3b2440"; c.lineWidth = 0.05; c.stroke(); }
    } else if (id === "bunny") {
      for (const s of sx) { ell(c, s * 0.42, -1.05, 0.24, 0.72, "#fff", s * 0.1); ell(c, s * 0.42, -1.0, 0.12, 0.5, "#ffb3c8", s * 0.1); }
      ell(c, 0, 0, 1.0, 0.88, "#fff"); ell(c, 0, 0, 1.0, 0.88, "rgba(255,200,225,0.18)");
      for (const s of sx) { p2Eye(c, s * 0.4, -0.04, 0.13, st); p2Blush(c, s * 0.68, 0.22, 0.15); }
      poly(c, [[-0.08, 0.13], [0.08, 0.13], [0, 0.22]], "#ff7ea6");
      p2Smile(c, 0, 0.25, 0.1, st);
      if (!st.h) { c.fillStyle = "#fff"; c.strokeStyle = "#e6c8d6"; c.lineWidth = 0.03; c.beginPath(); c.rect(-0.07, 0.34, 0.07, 0.1); c.rect(0.0, 0.34, 0.07, 0.1); c.fill(); c.stroke(); }
    } else if (id === "frog") {
      ell(c, 0, 0.1, 1.06, 0.78, "#8fdc7a"); ell(c, 0, 0.32, 0.82, 0.4, "#c9f2a8");
      for (const s of sx) {
        ell(c, s * 0.56, -0.62, 0.38, 0.38, "#8fdc7a");
        if (st.h || st.b) { ell(c, s * 0.56, -0.62, 0.27, 0.27, "#fff"); c.beginPath(); c.arc(s * 0.56, -0.58, 0.2, Math.PI * 1.1, Math.PI * 1.9); c.strokeStyle = "#3b2440"; c.lineWidth = 0.09; c.stroke(); }
        else { ell(c, s * 0.56, -0.62, 0.27, 0.27, "#fff"); ell(c, s * 0.56, -0.6, 0.15, 0.17, "#3b2440"); ell(c, s * 0.6, -0.66, 0.05, 0.05, "#fff"); }
        p2Blush(c, s * 0.72, 0.3, 0.16); ell(c, s * 0.1, 0.12, 0.03, 0.03, "#4e9a44");
      }
      c.beginPath(); c.moveTo(-0.55, 0.28); c.quadraticCurveTo(0, st.h ? 0.92 : 0.7, 0.55, 0.28); c.strokeStyle = "#3d7a3a"; c.lineWidth = 0.07; c.stroke();
      if (st.h) { c.beginPath(); c.moveTo(-0.5, 0.31); c.quadraticCurveTo(0, 0.86, 0.5, 0.31); c.closePath(); c.fillStyle = "#c2475f"; c.fill(); ell(c, 0, 0.6, 0.2, 0.1, "#ff8fa8"); }
    } else if (id === "panda") {
      for (const s of sx) ell(c, s * 0.78, -0.72, 0.34, 0.34, "#3b2e3f");
      ell(c, 0, 0, 1.0, 0.88, "#fff");
      for (const s of sx) {
        ell(c, s * 0.4, -0.04, 0.24, 0.32, "#3b2e3f", s * 0.45);
        if (st.h) { c.beginPath(); c.arc(s * 0.4, 0.0, 0.11, Math.PI * 1.1, Math.PI * 1.9); c.strokeStyle = "#fff"; c.lineWidth = 0.06; c.stroke(); }
        else if (st.b) line(c, s * 0.3, -0.02, s * 0.5, -0.02, "#fff", 0.05);
        else { ell(c, s * 0.4, -0.05, 0.1, 0.11, "#fff"); ell(c, s * 0.41, -0.04, 0.055, 0.06, "#2a1f2e"); }
        p2Blush(c, s * 0.74, 0.3, 0.14);
      }
      ell(c, 0, 0.2, 0.13, 0.09, "#3b2e3f"); p2Smile(c, 0, 0.3, 0.1, st, "#3b2e3f");
    } else if (id === "bear") {
      for (const s of sx) { ell(c, s * 0.76, -0.7, 0.32, 0.32, "#a56a3f"); ell(c, s * 0.76, -0.68, 0.17, 0.17, "#e8b894"); }
      ell(c, 0, 0, 1.0, 0.88, "#bb7f50");
      ell(c, 0, 0.3, 0.46, 0.34, "#f0cfa8");
      for (const s of sx) { p2Eye(c, s * 0.42, -0.1, 0.13, st); p2Blush(c, s * 0.72, 0.2, 0.15); }
      ell(c, 0, 0.17, 0.15, 0.1, "#3b2440"); p2Smile(c, 0, 0.3, 0.1, st, "#3b2440");
    } else if (id === "duck") {
      c.beginPath(); c.moveTo(-0.08, -0.82); c.quadraticCurveTo(-0.3, -1.25, 0.05, -1.2); c.quadraticCurveTo(-0.05, -1.05, 0.08, -0.84); c.strokeStyle = "#ffcf2e"; c.lineWidth = 0.12; c.stroke();
      ell(c, 0, 0, 1.02, 0.9, "#ffe45e");
      for (const s of sx) { p2Eye(c, s * 0.46, -0.12, 0.13, st); p2Blush(c, s * 0.78, 0.2, 0.15); }
      ell(c, 0, 0.3, 0.46, 0.27, "#ff9f3a"); ell(c, 0, 0.36, 0.4, 0.17, "#ffb25c");
      line(c, -0.4, 0.3, 0.4, 0.3, "#d9741c", 0.04);
      ell(c, -0.12, 0.22, 0.04, 0.03, "#b3560f"); ell(c, 0.12, 0.22, 0.04, 0.03, "#b3560f");
    } else if (id === "axolotl") {
      for (const s of sx) for (let i = 0; i < 3; i++) {
        const a = -0.55 + i * 0.5, bx = s * 0.8, by = -0.12 + i * 0.3;
        const ex = bx + s * Math.cos(a) * 0.5, ey = by + Math.sin(a) * 0.5 - 0.02 + (i === 0 ? -0.18 : i === 2 ? 0.12 : 0);
        line(c, bx, by, ex, ey, "#ff7aa8", 0.09); ell(c, ex, ey, 0.13, 0.09, "#ff5f96", s * a);
      }
      ell(c, 0, 0.02, 1.02, 0.84, "#ffc9de");
      for (const s of sx) { p2Eye(c, s * 0.5, -0.04, 0.12, st); p2Blush(c, s * 0.76, 0.24, 0.15); ell(c, s * 0.3, 0.3, 0.03, 0.03, "#ff9fbf"); ell(c, s * 0.44, 0.38, 0.03, 0.03, "#ff9fbf"); }
      p2Smile(c, 0, 0.26, 0.15, st, "#b9566f");
    }
    c.restore();
  }

  // ================================================================ ANIMAL FACE CLICKERS
  const CLK_ANIMALS = [
    { id: "cat", name: "Cat", cap: "#ffe0b8", edge: "#e2a870", pitch: 1.0 },
    { id: "dog", name: "Puppy", cap: "#ffe7c9", edge: "#d9a877", pitch: 0.89 },
    { id: "bunny", name: "Bunny", cap: "#ffd6ea", edge: "#e49cc2", pitch: 1.12 },
    { id: "frog", name: "Frog", cap: "#d4f5bd", edge: "#8cc86f", pitch: 0.8 },
    { id: "panda", name: "Panda", cap: "#e4e6f4", edge: "#a7aac8", pitch: 0.94 },
    { id: "bear", name: "Bear", cap: "#f4d8bf", edge: "#c99a74", pitch: 0.7 },
    { id: "duck", name: "Duck", cap: "#fff2a8", edge: "#e6c453", pitch: 1.26 },
    { id: "axolotl", name: "Axolotl", cap: "#ffd3e4", edge: "#ee94b6", pitch: 1.06 }
  ];
  const CLK_STYLES = [
    { id: "clack", emoji: "⌨️", name: "Mech Clack" },
    { id: "bubble", emoji: "🫧", name: "Bubble Click" },
    { id: "thock", emoji: "🧸", name: "Soft Thock" },
    { id: "crystal", emoji: "💎", name: "Crystal Ping" }
  ];
  const CLK_MILES = [
    { n: 10, emoji: "🌟", name: "Star Clicker" }, { n: 50, emoji: "🎀", name: "Bow Master" }, { n: 100, emoji: "🏅", name: "Click Champ" },
    { n: 250, emoji: "👑", name: "Click Queen" }, { n: 500, emoji: "🦄", name: "Unicorn Legend" }
  ];
  let clkNoise = null;
  function clkSfx(style, pitch, combo, up) {
    if (!Sound.enabled || !Sound.ac) return;
    const ac = Sound.ac, t = ac.currentTime, out = Sound.master;
    const pm = pitch * Math.pow(2, Math.min(Math.max(combo - 1, 0), 10) * 0.5 / 12);
    if (!clkNoise) { clkNoise = ac.createBuffer(1, Math.floor(ac.sampleRate * 0.12), ac.sampleRate); const d = clkNoise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
    const noise = (type, f, q, dur, gain, at) => {
      const s = ac.createBufferSource(); s.buffer = clkNoise; const fl = ac.createBiquadFilter(); fl.type = type; fl.frequency.value = f; fl.Q.value = q;
      const g = ac.createGain(); g.gain.setValueAtTime(gain, at); g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
      s.connect(fl); fl.connect(g); g.connect(out); s.start(at); s.stop(at + dur + 0.02);
    };
    const tone = (type, f0, f1, dur, gain, at) => {
      const o = ac.createOscillator(); o.type = type; o.frequency.setValueAtTime(f0, at); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), at + dur * 0.85);
      const g = ac.createGain(); g.gain.setValueAtTime(0.0001, at); g.gain.exponentialRampToValueAtTime(gain, at + 0.003); g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
      o.connect(g); g.connect(out); o.start(at); o.stop(at + dur + 0.02);
    };
    if (style === "clack") {
      if (up) { noise("bandpass", 4300 * pm, 1.2, 0.012, 0.16, t); return; }
      noise("bandpass", 3300 * pm, 0.9, 0.022, 0.55, t); tone("sine", 190 * pm, 95 * pm, 0.06, 0.4, t); tone("square", 1700 * pm, 900 * pm, 0.012, 0.05, t);
    } else if (style === "bubble") {
      if (up) { tone("sine", 1300 * pm, 1500 * pm, 0.03, 0.07, t); return; }
      tone("sine", 360 * pm, 1000 * pm, 0.06, 0.42, t); tone("sine", 1000 * pm, 520 * pm, 0.07, 0.3, t + 0.055); noise("highpass", 5000, 0.7, 0.01, 0.08, t);
    } else if (style === "thock") {
      if (up) { noise("lowpass", 1200, 0.7, 0.02, 0.14, t); return; }
      noise("lowpass", 950 * pm, 0.7, 0.045, 0.6, t); tone("sine", 150 * pm, 70 * pm, 0.11, 0.55, t); tone("triangle", 280 * pm, 140 * pm, 0.05, 0.2, t);
    } else {
      if (up) return;
      tone("sine", 1320 * pm, 1300 * pm, 0.4, 0.26, t); tone("sine", 1320 * 2.76 * pm, 1320 * 2.7 * pm, 0.22, 0.09, t); tone("sine", 1980 * pm, 1960 * pm, 0.3, 0.1, t); noise("highpass", 6000, 0.7, 0.008, 0.14, t);
    }
  }
  function drawKeycap(c, a, x, y, s, press, st, fav, hot) {
    c.save();
    c.translate(x, y + s * 0.5);
    c.scale(1 + press * 0.045, 1 - press * 0.06);
    c.translate(0, -s * 0.5);
    const r = s * 0.2, dep = s * 0.1, drop = press * dep * 0.85;
    c.shadowColor = "rgba(150,90,150,0.3)"; c.shadowBlur = s * 0.12; c.shadowOffsetY = s * 0.05;
    c.fillStyle = a.edge; roundRect(c, -s / 2, -s / 2 + dep, s, s * 0.9, r); c.fill();
    c.shadowColor = "transparent";
    const top = -s / 2 + drop;
    const gr = c.createLinearGradient(0, top, 0, top + s * 0.9);
    gr.addColorStop(0, p2shade(a.cap, 0.35)); gr.addColorStop(1, a.cap);
    c.fillStyle = gr; roundRect(c, -s / 2, top, s, s * 0.9, r); c.fill();
    c.lineWidth = Math.max(2, s * 0.03); c.strokeStyle = fav ? "#ffd23f" : "rgba(255,255,255,0.9)"; roundRect(c, -s / 2 + 1.5, top + 1.5, s - 3, s * 0.9 - 3, r * 0.9); c.stroke();
    if (hot) { c.globalAlpha = hot * 0.35; c.fillStyle = "#fff"; roundRect(c, -s / 2, top, s, s * 0.9, r); c.fill(); c.globalAlpha = 1; }
    drawFace(c, a.id, 0, top + s * 0.49, s * 0.3, st);
    c.restore();
  }
  const clk = {
    total: 0, bestCombo: 0, combo: 0, lastT: -9, style: "clack", fav: {}, per: {}, unlocked: {},
    keys: [], pops: [], t: 0, banner: null, bannerT: 0, built: false, saveT: 0, hold: new Map(),
    L: { cols: 2, rows: 4, x: 0, y: 0, cw: 100, ch: 100, s: 80, hh: 64, bh: 50 },
    load() {
      try {
        const v = JSON.parse(localStorage.getItem(CLK_KEY) || "null");
        if (v && typeof v === "object") {
          this.total = Math.max(0, Math.floor(Number(v.total) || 0)); this.bestCombo = Math.max(0, Math.floor(Number(v.best) || 0));
          if (CLK_STYLES.some((s) => s.id === v.style)) this.style = v.style;
          for (const a of CLK_ANIMALS) { this.per[a.id] = Math.max(0, Math.floor(Number(v.per && v.per[a.id]) || 0)); if (v.fav && v.fav[a.id]) this.fav[a.id] = 1; }
          for (const m of CLK_MILES) if (this.total >= m.n) this.unlocked[m.n] = 1;
        }
      } catch (e) {}
    },
    save() { try { localStorage.setItem(CLK_KEY, JSON.stringify({ v: 1, total: this.total, best: this.bestCombo, style: this.style, per: this.per, fav: this.fav })); } catch (e) {} },
    init() {
      if (this.built) return; this.built = true;
      this.load();
      this.keys = CLK_ANIMALS.map((a, i) => ({ a, press: 0, pv: 0, holdUntil: 0, down: false, nextBlink: 1 + Math.random() * 3 + i * 0.3, blink: 0, glow: 0, x: 0, y: 0 }));
      const row = $("clkStyles");
      for (const s of CLK_STYLES) {
        const b = document.createElement("button"); b.type = "button"; b.className = "clk-style"; b.dataset.style = s.id; b.setAttribute("aria-label", s.name + " click sound");
        const e = document.createElement("span"); e.className = "clk-style-e"; e.textContent = s.emoji;
        const n = document.createElement("span"); n.textContent = s.name;
        b.appendChild(e); b.appendChild(n);
        b.addEventListener("click", () => { unlock(); this.style = s.id; this.refreshStyles(); this.save(); clkSfx(this.style, 1, 1, false); });
        row.appendChild(b);
      }
      this.refreshStyles();
    },
    refreshStyles() { for (const b of document.querySelectorAll(".clk-style")) { const on = b.dataset.style === this.style; b.classList.toggle("active", on); b.setAttribute("aria-pressed", on ? "true" : "false"); } },
    enter() { this.init(); this.resize(); },
    resize() {
      const L = this.L, P = W < 520;
      L.hh = P ? 64 : 70; L.bh = 52;
      const ax = 10, ay = L.hh, aw = W - 20, ah = H - L.hh - L.bh - 6;
      L.cols = aw / ah > 1.25 ? 4 : aw >= 560 ? 3 : 2; L.rows = Math.ceil(8 / L.cols);
      L.cw = aw / L.cols; L.ch = ah / L.rows; L.x = ax; L.y = ay;
      L.s = Math.max(40, Math.min(L.cw * 0.8, (L.ch - 26) / 1.06, 220));
      const lastN = 8 - (L.rows - 1) * L.cols;
      this.keys.forEach((k, i) => { const col = i % L.cols, rw = Math.floor(i / L.cols); const off = rw === L.rows - 1 ? (L.cols - lastN) * L.cw / 2 : 0; k.cx = ax + off + col * L.cw + L.cw / 2; k.cy = ay + rw * L.ch + (L.ch - 22) / 2 + 2; });
    },
    starPos(k) { return [k.cx + this.L.s / 2 - 4, k.cy - this.L.s / 2 + 8]; },
    hitKey(x, y) {
      const s = this.L.s;
      for (let i = 0; i < this.keys.length; i++) {
        const k = this.keys[i];
        const [sx, sy] = this.starPos(k);
        if (Math.hypot(x - sx, y - sy) < 19) return { i, star: true };
        if (x > k.cx - s / 2 - 6 && x < k.cx + s / 2 + 6 && y > k.cy - s / 2 - 8 && y < k.cy + s / 2 + 10) return { i, star: false };
      }
      return null;
    },
    down(pid, x, y) {
      const h = this.hitKey(x, y); if (!h) return;
      const k = this.keys[h.i];
      if (h.star) {
        const id = k.a.id; if (this.fav[id]) delete this.fav[id]; else this.fav[id] = 1;
        this.save(); clkSfx("crystal", k.a.pitch * 1.3, 1, false);
        if (this.fav[id]) this.popAt(k.cx, k.cy, "star", 8); return;
      }
      this.hold.set(pid, h.i);
      this.press(k);
    },
    move() {},
    up(pid) {
      const i = this.hold.get(pid); if (i == null) return; this.hold.delete(pid);
      const k = this.keys[i]; k.down = false; clkSfx(this.style, k.a.pitch, this.combo, true);
    },
    press(k) {
      const now = performance.now() / 1000;
      this.combo = now - this.lastT < 1.2 ? this.combo + 1 : 1; this.lastT = now;
      if (this.combo > this.bestCombo) this.bestCombo = this.combo;
      this.total++; this.per[k.a.id] = (this.per[k.a.id] || 0) + 1;
      k.down = true; k.press = 1; k.pv = 0; k.holdUntil = now + 0.1; k.glow = 1;
      clkSfx(this.style, k.a.pitch, this.combo, false);
      const fav = this.fav[k.a.id];
      this.popAt(k.cx, k.cy - this.L.s * 0.2, "heart", fav ? 9 : 4);
      this.popAt(k.cx, k.cy - this.L.s * 0.2, "star", fav ? 8 : 3);
      for (const m of CLK_MILES) if (this.total >= m.n && !this.unlocked[m.n]) {
        this.unlocked[m.n] = 1; this.banner = m.emoji + " Unlocked: " + m.name + "!"; this.bannerT = 3;
        burst(W / 2, H * 0.3, 40, CONFETTI, { sp0: 120, sp1: 360, max: 1.5, size: 10, up: 200, g: 380 });
        setTimeout(() => { if (Sound.ac) Sound.chime(Sound.ac.currentTime + 0.02); }, 120);
      }
      if (this.combo > 1 && this.combo % 10 === 0) { this.banner = "🔥 Combo x" + this.combo + "!"; this.bannerT = 1.6; }
      if (!this.saveT) this.saveT = setTimeout(() => { this.saveT = 0; this.save(); }, 350);
    },
    popAt(x, y, kind, n) {
      const cols = ["#ff7eb6", "#ff9fd0", "#ffd166", "#ffffff", "#c3a6ff", "#8fd8ff"];
      for (let i = 0; i < n; i++) this.pops.push({ kind, x: x + rand(-18, 18), y, vx: rand(-60, 60), vy: rand(-190, -70), life: 0, max: rand(0.7, 1.2), size: rand(6, 12), color: cols[(Math.random() * cols.length) | 0], rot: rand(-0.5, 0.5) });
      if (this.pops.length > 160) this.pops.splice(0, this.pops.length - 160);
    },
    update(dt) {
      this.t += dt;
      const now = performance.now() / 1000;
      for (const k of this.keys) {
        const hold = k.down || now < k.holdUntil;
        const tgt = hold ? 1 : 0;
        k.pv += ((tgt - k.press) * 420 - k.pv * 17) * dt; k.press += k.pv * dt;
        if (k.press < -0.25) k.press = -0.25;
        k.glow = Math.max(0, k.glow - dt * 2.5);
        k.nextBlink -= dt; if (k.nextBlink < 0) { k.blink = 0.13; k.nextBlink = 2 + Math.random() * 3.5; }
        if (k.blink > 0) k.blink -= dt;
      }
      for (let i = this.pops.length - 1; i >= 0; i--) { const p = this.pops[i]; p.life += dt; if (p.life > p.max) { this.pops.splice(i, 1); continue; } p.vy += 260 * dt; p.x += p.vx * dt; p.y += p.vy * dt; }
      if (this.bannerT > 0) this.bannerT -= dt;
      if (this.combo > 0 && performance.now() / 1000 - this.lastT > 1.6) this.combo = 0;
    },
    paint(c, share) {
      const L = this.L;
      c.save();
      c.textAlign = "center"; c.textBaseline = "middle";
      c.fillStyle = "#6e3d78"; c.font = "900 " + (W < 520 ? 26 : 32) + "px " + UIFONT;
      c.fillText("🐾 Clicks: " + this.total, W / 2, 26);
      c.font = "800 " + (W < 520 ? 15 : 18) + "px " + UIFONT;
      const comboLive = this.combo >= 2, ban = this.bannerT > 0 && this.banner && !share;
      c.fillStyle = ban ? "#d6428a" : comboLive ? "#ff4f93" : "#9a6a9f";
      if (ban) c.font = "900 " + (W < 520 ? 16 : 19) + "px " + UIFONT;
      c.fillText(ban ? this.banner : comboLive ? "🔥 Combo x" + this.combo + "!" : "Best combo: x" + this.bestCombo, W / 2, 52);
      const fvc = CLK_ANIMALS.filter((a) => this.fav[a.id]).length;
      for (let i = 0; i < this.keys.length; i++) {
        const k = this.keys[i], a = k.a, fav = this.fav[a.id];
        const st = { h: k.press > 0.35 || (k.down && k.press > 0.2), b: k.blink > 0 };
        if (fav) { c.save(); c.globalAlpha = 0.45; const g = c.createRadialGradient(k.cx, k.cy, 4, k.cx, k.cy, L.s * 0.85); g.addColorStop(0, "#fff3a8"); g.addColorStop(1, "rgba(255,243,168,0)"); c.fillStyle = g; c.fillRect(k.cx - L.s, k.cy - L.s, L.s * 2, L.s * 2); c.restore(); }
        drawKeycap(c, a, k.cx, k.cy, L.s, clamp(k.press, -0.2, 1.2), st, fav, k.glow);
        const sp = this.starPos(k);
        c.save(); star5(c, sp[0], sp[1], 13, -Math.PI / 2); c.fillStyle = fav ? "#ffc928" : "rgba(255,255,255,0.92)"; c.fill(); c.lineWidth = 2; c.strokeStyle = fav ? "#e59a00" : "#e3b8d8"; c.stroke(); c.restore();
        c.fillStyle = "#6e3d78"; c.font = "800 " + (L.s > 110 ? 15 : 13) + "px " + UIFONT;
        c.fillText(a.name + "  ×" + (this.per[a.id] || 0), k.cx, k.cy + L.s / 2 + 16);
      }
      // milestone badges
      const by = H - L.bh / 2 - 2, gap = Math.min(70, (W - 24) / CLK_MILES.length);
      CLK_MILES.forEach((m, i) => {
        const bx = W / 2 + (i - (CLK_MILES.length - 1) / 2) * gap, on = this.unlocked[m.n];
        c.save(); c.globalAlpha = on ? 1 : 0.45;
        ell(c, bx, by - 5, 17, 17, on ? "#fff7c2" : "#ffffffb0"); c.lineWidth = 2.5; c.strokeStyle = on ? "#ffc928" : "#d9c3df"; c.stroke();
        c.font = "20px " + UIFONT; c.fillStyle = "#000"; c.fillText(on ? m.emoji : "🔒", bx, by - 4);
        c.font = "800 11px " + UIFONT; c.fillStyle = "#6e3d78"; c.fillText(String(m.n), bx, by + 18);
        c.restore();
      });
      for (const p of this.pops) {
        const k2 = 1 - p.life / p.max; c.save(); c.globalAlpha = clamp(k2 * 1.4, 0, 1); c.translate(p.x, p.y); c.rotate(p.rot);
        c.fillStyle = p.color; if (p.kind === "heart") { p2heart(c, 0, 0, p.size * (0.6 + k2 * 0.5)); c.fill(); } else { drawStar(c, 0, 0, p.size * (0.5 + k2 * 0.6), p.life * 4); c.fill(); }
        c.restore();
      }
      c.restore();
    },
    draw(c) { this.paint(c, false); },
    snapshotCanvas() {
      const out = document.createElement("canvas"); out.width = canvas.width; out.height = canvas.height;
      const g = out.getContext("2d"); g.setTransform(DPR, 0, 0, DPR, 0, 0);
      const keepP = this.pops; this.pops = []; this.paint(g, true); this.pops = keepP; return out;
    },
    leave() { this.hold.clear(); for (const k of this.keys) k.down = false; },
    // test helper: tap a key like a real tap
    tapIndex(i) { const k = this.keys[i]; this.down(900 + i, k.cx, k.cy); this.up(900 + i); }
  };

  // ================================================================ CLOTHING MAKER (canvas-drawn art only)
  const CLO_ITEMS = ["hoodie", "tee", "dress", "skirt", "jacket", "sneakers", "hat", "sketch"];
  const CLO_COLORS = ["#ff9ecb", "#ff5fa8", "#ff6b6b", "#ffbf9b", "#ffe27a", "#b6e86a", "#9be8c4", "#52c7c0", "#8fd0ff", "#5a8bff", "#c6a8ff", "#9a6bff", "#ffffff", "#7a5560"];
  const CLO_PATS = [{ id: "solid", name: "Solid" }, { id: "stripes", name: "Stripes" }, { id: "dots", name: "Dots" }, { id: "hearts", name: "Hearts" }, { id: "stars", name: "Stars" }, { id: "tiedye", name: "Tie-Dye" }, { id: "plaid", name: "Plaid" }, { id: "colorblock", name: "Colorblock" }, { id: "checker", name: "Checker" }];
  const CLO_STICKERS = [{ id: "kitty", name: "Kitty" }, { id: "bunny", name: "Bunny" }, { id: "bear", name: "Bear" }, { id: "frog", name: "Frog" }, { id: "paw", name: "Paw" }, { id: "sparkle", name: "Sparkle" }, { id: "bow", name: "Bow" }, { id: "mochi", name: "Mochi" }, { id: "dumpling", name: "Dumpling" }, { id: "boba", name: "Boba" }, { id: "rainbow", name: "Rainbow" }];
  const CLO_ADJ = ["Cozy", "Sparkly", "Rainbow", "Sunny", "Dreamy", "Bubblegum", "Fluffy", "Starry", "Candy", "Cloudy", "Berry", "Minty"];
  const CLO_NAMES = { hoodie: "Hoodie", tee: "Tee", dress: "Dress", skirt: "Skirt", jacket: "Jacket", sneakers: "Sneakers", hat: "Beanie", sketch: "Sketch" };
  const CLO_MAXP = 14;
  // garment silhouettes in a 200x200 box
  const GARM = {
    hoodie: {
      main: "M58 42 Q62 12 100 10 Q138 12 142 42 L180 68 L176 154 L150 157 L148 84 L148 182 Q148 190 140 190 L60 190 Q52 190 52 182 L52 84 L50 157 L24 154 L20 68 Z",
      trims: ["M18 136 L52 140 L50 158 L23 155 Z", "M182 136 L148 140 L150 158 L177 155 Z", "M48 170 L152 170 L152 192 L48 192 Z"],
      hit: []
    },
    tee: {
      main: "M72 24 Q100 44 128 24 L176 46 L160 90 L138 80 L138 178 Q138 184 132 184 L68 184 Q62 184 62 178 L62 80 L40 90 L24 46 Z",
      trims: ["M176 46 L160 90 L146 83 L162 42 Z", "M24 46 L40 90 L54 83 L38 42 Z", "M62 168 L138 168 L138 186 L62 186 Z"],
      hit: []
    },
    dress: {
      main: "M72 12 L86 12 L90 38 Q100 50 110 38 L114 12 L128 12 L136 68 L186 186 Q100 200 14 186 L64 68 Z",
      trims: ["M64 62 L136 62 L138 76 L62 76 Z", "M10 172 L190 172 L192 200 L8 200 Z"],
      hit: []
    },
    skirt: {
      main: "M60 34 L140 34 L184 170 Q100 188 16 170 Z",
      trims: ["M60 34 L140 34 L143 58 L57 58 Z", "M14 154 L186 154 L190 190 L10 190 Z"],
      hit: []
    },
    jacket: {
      main: "M64 22 L100 34 L136 22 L178 50 L174 156 L150 159 L148 84 L148 180 Q148 186 142 186 L58 186 Q52 186 52 180 L52 84 L50 159 L26 156 L22 50 Z",
      trims: ["M22 138 L52 142 L50 160 L25 157 Z", "M178 138 L148 142 L150 160 L175 157 Z", "M52 168 L148 168 L148 188 L52 188 Z", "M64 22 L100 34 L100 58 L78 44 Z", "M136 22 L100 34 L100 58 L122 44 Z"],
      hit: []
    },
    sneakers: {
      main: "M26 58 Q26 50 34 50 L68 50 Q76 52 80 64 Q94 86 122 90 Q170 96 184 126 Q188 144 176 146 L22 146 Q18 146 18 134 Z",
      trims: ["M120 90 Q170 96 184 126 Q188 144 176 146 L128 146 Q132 118 100 100 Q112 90 120 90 Z", "M26 58 Q26 50 34 50 L68 50 L66 66 L26 66 Z"],
      hit: ["M12 140 L190 140 L190 162 L12 162 Z"]
    },
    hat: {
      main: "M34 108 Q34 36 100 36 Q166 36 166 108 Z",
      trims: [],
      hit: ["M24 104 L176 104 L176 154 L24 154 Z", "M100 8 m-22 0 a22 22 0 1 0 44 0 a22 22 0 1 0 -44 0"]
    }
  };
  GARM.sketch = { main: "M16 6 L184 6 Q194 6 194 16 L194 184 Q194 194 184 194 L16 194 Q6 194 6 184 L6 16 Q6 6 16 6 Z", trims: [], hit: [] };
  for (const k of Object.keys(GARM)) { GARM[k].p = new Path2D(GARM[k].main); GARM[k].tp = GARM[k].trims.map((t) => new Path2D(t)); GARM[k].hp = [GARM[k].p].concat(GARM[k].hit.map((t) => new Path2D(t))); GARM[k].cp = new Path2D(); for (const q of GARM[k].hp) GARM[k].cp.addPath(q); }
  const cloHit = document.createElement("canvas").getContext("2d");

  function drawPattern(c, pat, c1, c2) {
    c.save();
    if (pat === "stripes") { c.fillStyle = c2; for (let y = 4; y < 210; y += 26) c.fillRect(0, y, 200, 12); }
    else if (pat === "dots") { c.fillStyle = c2; let r = 0; for (let y = 8; y < 214; y += 24, r++) for (let x = (r % 2) * 12 + 6; x < 214; x += 24) { c.beginPath(); c.arc(x, y, 5.6, 0, TAU); c.fill(); } }
    else if (pat === "hearts") { c.fillStyle = c2; let r = 0; for (let y = 14; y < 214; y += 28, r++) for (let x = (r % 2) * 14 + 8; x < 214; x += 28) { p2heart(c, x, y, 7.5); c.fill(); } }
    else if (pat === "stars") { c.fillStyle = c2; let r = 0; for (let y = 14; y < 214; y += 28, r++) for (let x = (r % 2) * 14 + 8; x < 214; x += 28) { star5(c, x, y, 9, -Math.PI / 2); c.fill(); } }
    else if (pat === "tiedye") {
      const pts = [[48, 50, c2, 95], [152, 70, "#8fd0ff", 85], [100, 150, "#ff9ecb", 95], [40, 165, "#9be8c4", 80], [165, 165, "#ffe27a", 80], [100, 95, "#ffffff", 50], [175, 20, "#c6a8ff", 70]];
      for (const p of pts) { const g = c.createRadialGradient(p[0], p[1], 2, p[0], p[1], p[3]); g.addColorStop(0, p[2]); g.addColorStop(0.55, p[2] + "99"); g.addColorStop(1, p[2] + "00"); c.fillStyle = g; c.fillRect(0, 0, 200, 200); }
      c.strokeStyle = "rgba(255,255,255,0.35)"; c.lineWidth = 3; for (let r = 14; r < 60; r += 14) { c.beginPath(); c.arc(100, 100, r, 0.4 * r / 14, 0.4 * r / 14 + 4.2); c.stroke(); }
    }
    else if (pat === "plaid") { c.fillStyle = c2; c.globalAlpha = 0.45; for (let y = 10; y < 210; y += 34) c.fillRect(0, y, 200, 12); for (let x = 10; x < 210; x += 34) c.fillRect(x, 0, 12, 200); c.globalAlpha = 0.25; for (let y = 26; y < 210; y += 34) c.fillRect(0, y, 200, 4); for (let x = 26; x < 210; x += 34) c.fillRect(x, 0, 4, 200); }
    else if (pat === "colorblock") { c.fillStyle = c2; c.fillRect(0, 108, 200, 100); c.fillStyle = "rgba(255,255,255,0.38)"; c.fillRect(0, 96, 200, 14); }
    else if (pat === "checker") { c.fillStyle = c2; const s = 22; for (let y = 0; y < 210; y += s) for (let x = 0; x < 210; x += s) if (((x / s + y / s) | 0) % 2 === 0) c.fillRect(x, y, s, s); }
    c.restore();
  }

  function drawSticker(c, id, x, y, r) {
    c.save(); c.translate(x, y);
    c.shadowColor = "rgba(120,60,120,0.25)"; c.shadowBlur = r * 0.25; c.shadowOffsetY = r * 0.1;
    ell(c, 0, 0, r, r, "#ffffff"); c.shadowColor = "transparent";
    c.setLineDash([r * 0.22, r * 0.14]); c.lineWidth = Math.max(1, r * 0.09); c.strokeStyle = "#ff9ecb"; c.beginPath(); c.arc(0, 0, r * 0.88, 0, TAU); c.stroke(); c.setLineDash([]);
    const face = { kitty: "cat", bunny: "bunny", bear: "bear", frog: "frog" }[id];
    if (face) { drawFace(c, face, 0, r * (face === "bunny" ? 0.28 : 0.08), r * (face === "bunny" ? 0.36 : 0.5), { h: 1 }); }
    else if (id === "paw") { c.fillStyle = "#ff8fb8"; ell(c, 0, r * 0.2, r * 0.36, r * 0.3, "#ff8fb8"); for (const p of [[-0.46, -0.1], [-0.16, -0.46], [0.16, -0.46], [0.46, -0.1]]) ell(c, p[0] * r, p[1] * r, r * 0.17, r * 0.21, "#ff8fb8"); }
    else if (id === "sparkle") { c.fillStyle = "#ffc928"; drawStar(c, -r * 0.05, r * 0.05, r * 0.66, 0); c.fill(); c.fillStyle = "#ff9ecb"; drawStar(c, r * 0.42, -r * 0.42, r * 0.28, 0.2); c.fill(); drawStar(c, -r * 0.45, -r * 0.45, r * 0.2, 0.1); c.fill(); drawStar(c, r * 0.4, r * 0.48, r * 0.18, 0.3); c.fill(); }
    else if (id === "bow") { poly(c, [[0, 0], [-r * 0.66, -r * 0.4], [-r * 0.66, r * 0.4]], "#ff5fa8"); poly(c, [[0, 0], [r * 0.66, -r * 0.4], [r * 0.66, r * 0.4]], "#ff5fa8"); poly(c, [[-r * 0.1, r * 0.1], [-r * 0.3, r * 0.62], [-r * 0.1, r * 0.5]], "#e0408a"); poly(c, [[r * 0.1, r * 0.1], [r * 0.3, r * 0.62], [r * 0.1, r * 0.5]], "#e0408a"); ell(c, 0, 0, r * 0.17, r * 0.2, "#e0408a"); }
    else if (id === "mochi") { ell(c, 0, r * 0.12, r * 0.62, r * 0.5, "#ffd1e6"); ell(c, -r * 0.22, -r * 0.05, r * 0.2, r * 0.1, "rgba(255,255,255,0.7)", -0.4); ell(c, -r * 0.22, r * 0.14, r * 0.06, r * 0.07, "#3b2440"); ell(c, r * 0.22, r * 0.14, r * 0.06, r * 0.07, "#3b2440"); ell(c, -r * 0.4, r * 0.3, r * 0.1, r * 0.06, "rgba(255,110,150,0.5)"); ell(c, r * 0.4, r * 0.3, r * 0.1, r * 0.06, "rgba(255,110,150,0.5)"); }
    else if (id === "dumpling") { c.beginPath(); c.moveTo(-r * 0.66, r * 0.3); c.quadraticCurveTo(-r * 0.7, -r * 0.55, 0, -r * 0.5); c.quadraticCurveTo(r * 0.7, -r * 0.55, r * 0.66, r * 0.3); c.quadraticCurveTo(0, r * 0.62, -r * 0.66, r * 0.3); c.closePath(); c.fillStyle = "#fff0cf"; c.fill(); c.strokeStyle = "#e6b97c"; c.lineWidth = r * 0.07; c.stroke(); for (let i = -2; i <= 2; i++) line(c, i * r * 0.2, -r * 0.46 + Math.abs(i) * r * 0.05, i * r * 0.2 + r * 0.02, -r * 0.16 + Math.abs(i) * r * 0.05, "#e6b97c", r * 0.06); ell(c, -r * 0.16, r * 0.12, r * 0.05, r * 0.06, "#3b2440"); ell(c, r * 0.16, r * 0.12, r * 0.05, r * 0.06, "#3b2440"); }
    else if (id === "boba") { poly(c, [[-r * 0.42, -r * 0.3], [r * 0.42, -r * 0.3], [r * 0.3, r * 0.62], [-r * 0.3, r * 0.62]], "#e9c9a0"); poly(c, [[-r * 0.46, -r * 0.34], [r * 0.46, -r * 0.34], [r * 0.42, -r * 0.26], [-r * 0.42, -r * 0.26]], "#ffd6ea"); line(c, r * 0.1, -r * 0.3, r * 0.32, -r * 0.78, "#ff5fa8", r * 0.1); for (const p of [[-0.14, 0.5], [0.1, 0.52], [-0.02, 0.36], [0.18, 0.38], [-0.2, 0.34]]) ell(c, p[0] * r, p[1] * r, r * 0.07, r * 0.07, "#4a2c3a"); }
    else if (id === "rainbow") { const cols = ["#ff6b6b", "#ffbf5a", "#ffe27a", "#7ee0b8", "#7fc4ff"]; c.lineCap = "butt"; cols.forEach((col, i) => { c.beginPath(); c.arc(0, r * 0.38, r * (0.62 - i * 0.1), Math.PI, TAU); c.strokeStyle = col; c.lineWidth = r * 0.11; c.stroke(); }); ell(c, -r * 0.55, r * 0.42, r * 0.2, r * 0.13, "#e9f4ff"); ell(c, r * 0.55, r * 0.42, r * 0.2, r * 0.13, "#e9f4ff"); }
    c.restore();
  }

  function drawGarment(c, d, ox, oy, sz, opt) {
    opt = opt || {};
    const g = GARM[d.item] || GARM.hoodie, sc = sz / 200;
    c.save(); c.translate(ox, oy); c.scale(sc, sc);
    if (opt.rot) { c.translate(100, 190); c.rotate(opt.rot); c.translate(-100, -190); }
    const c1 = d.c1, c2 = d.c2, edge = p2shade(c1, -0.32);
    // ground shadow
    if (d.item !== "sketch") ell(c, 100, d.item === "sneakers" ? 168 : d.item === "hat" ? 162 : 197, 72, 7, "rgba(150,90,150,0.16)");
    // body fill + pattern + shine
    c.save(); c.clip(g.p);
    c.fillStyle = c1; c.fillRect(-10, -10, 220, 220);
    drawPattern(c, d.pat, c1, c2);
    c.fillStyle = c2;
    for (const t of g.tp) { c.fill(t); }
    // soft fold shading
    const sh = c.createLinearGradient(0, 0, 200, 0); sh.addColorStop(0, "rgba(255,255,255,0.26)"); sh.addColorStop(0.45, "rgba(255,255,255,0)"); sh.addColorStop(1, "rgba(60,20,80,0.13)");
    c.fillStyle = sh; c.fillRect(-10, -10, 220, 220);
    c.restore();
    c.lineJoin = "round"; c.lineCap = "round";
    // item-specific details
    const dk = p2shade(c1, -0.28), tr = c2;
    c.save(); c.clip(g.p);
    for (const t of g.tp) { c.strokeStyle = p2shade(c2, -0.25); c.lineWidth = 1.6; c.stroke(t); }
    c.restore();
    if (d.item === "hoodie") {
      ell(c, 100, 44, 25, 18, p2shade(c1, -0.3)); ell(c, 100, 41, 22, 14, p2shade(c1, -0.42));
      c.beginPath(); c.moveTo(75, 44); c.quadraticCurveTo(100, 66, 125, 44); c.strokeStyle = edge; c.lineWidth = 3; c.stroke();
      line(c, 90, 62, 88, 98, tr, 3.4); line(c, 110, 62, 112, 98, tr, 3.4); ell(c, 88, 100, 3.6, 3.6, p2shade(tr, -0.15)); ell(c, 112, 100, 3.6, 3.6, p2shade(tr, -0.15));
      c.beginPath(); c.moveTo(66, 128); c.lineTo(134, 128); c.lineTo(144, 166); c.lineTo(56, 166); c.closePath(); c.strokeStyle = dk; c.lineWidth = 2.6; c.stroke();
    } else if (d.item === "tee") {
      c.beginPath(); c.moveTo(72, 24); c.quadraticCurveTo(100, 44, 128, 24); c.strokeStyle = c2; c.lineWidth = 7; c.stroke();
      c.beginPath(); c.moveTo(72, 24); c.quadraticCurveTo(100, 44, 128, 24); c.strokeStyle = p2shade(c2, -0.25); c.lineWidth = 1.6; c.stroke();
    } else if (d.item === "dress") {
      ell(c, 100, 69, 8, 8, p2shade(c2, 0.2)); poly(c, [[100, 69], [80, 60], [80, 78]], p2shade(c2, 0.1)); poly(c, [[100, 69], [120, 60], [120, 78]], p2shade(c2, 0.1));
      c.beginPath(); c.moveTo(90, 38); c.quadraticCurveTo(100, 52, 110, 38); c.strokeStyle = edge; c.lineWidth = 2.6; c.stroke();
      for (const x of [86, 100, 114]) line(c, 100 + (x - 100) * 0.4, 80, 100 + (x - 100) * 2.1, 170, "rgba(255,255,255,0.35)", 1.8);
    } else if (d.item === "skirt") {
      for (const x of [-40, -20, 0, 20, 40]) line(c, 100 + x * 0.55, 60, 100 + x * 1.95, 152, "rgba(60,20,80,0.14)", 2);
    } else if (d.item === "jacket") {
      line(c, 100, 36, 100, 186, p2shade(c1, -0.3), 3); for (let y = 62; y < 180; y += 9) line(c, 98, y, 102, y, "#fff", 1.6);
      ell(c, 100, 70, 4, 6, "#ffd23f"); c.beginPath(); c.moveTo(66, 132); c.lineTo(84, 132); c.lineTo(86, 160); c.strokeStyle = dk; c.lineWidth = 2.4; c.stroke(); c.beginPath(); c.moveTo(134, 132); c.lineTo(116, 132); c.lineTo(114, 160); c.stroke();
      ell(c, 100, 28, 3, 3, p2shade(c2, -0.1));
    } else if (d.item === "sneakers") {
      // sole + laces
      c.beginPath(); c.moveTo(14, 140); c.lineTo(188, 140); c.quadraticCurveTo(194, 158, 178, 162); c.lineTo(24, 162); c.quadraticCurveTo(10, 160, 14, 140); c.closePath(); c.fillStyle = "#ffffff"; c.fill(); c.strokeStyle = p2shade(c1, -0.32); c.lineWidth = 3; c.stroke();
      line(c, 18, 152, 184, 152, p2shade(c2, 0.2), 4);
      for (let i = 0; i < 4; i++) { const x = 76 + i * 11, y = 74 + i * 4; line(c, x - 5, y + 4, x + 7, y - 4, "#fff", 3.2); }
      ell(c, 46, 58, 14, 5, p2shade(c1, -0.4));
      c.beginPath(); c.moveTo(26, 68); c.lineTo(66, 68); c.strokeStyle = edge; c.lineWidth = 2; c.stroke();
    } else if (d.item === "hat") {
      // folded cuff + pom-pom
      c.beginPath(); c.moveTo(34, 112); c.lineTo(34, 154); c.quadraticCurveTo(34, 158, 40, 158); c.lineTo(160, 158); c.quadraticCurveTo(166, 158, 166, 154); c.lineTo(166, 112); c.closePath(); c.fillStyle = c2; c.fill(); c.lineWidth = 3; c.strokeStyle = p2shade(c2, -0.3); c.stroke();
      c.beginPath(); c.moveTo(26, 108); c.quadraticCurveTo(26, 98, 36, 98); c.lineTo(164, 98); c.quadraticCurveTo(174, 98, 174, 108); c.lineTo(174, 150); c.quadraticCurveTo(174, 160, 164, 160); c.lineTo(36, 160); c.quadraticCurveTo(26, 160, 26, 150); c.closePath(); c.fillStyle = c2; c.fill(); c.strokeStyle = p2shade(c2, -0.3); c.lineWidth = 3; c.stroke();
      for (let x = 42; x < 166; x += 14) line(c, x, 106, x, 152, p2shade(c2, -0.18), 2.6);
      ell(c, 100, 30, 22, 20, p2shade(c2, 0.12)); c.strokeStyle = p2shade(c2, -0.3); c.lineWidth = 3; c.stroke();
      for (const p of [[-8, -6], [8, -8], [0, 6], [-12, 8], [12, 6]]) ell(c, 100 + p[0], 30 + p[1], 5, 4, "rgba(255,255,255,0.45)");
      // hat dome outline redrawn on top of cuff
      c.beginPath(); c.moveTo(34, 100); c.quadraticCurveTo(34, 36, 100, 36); c.quadraticCurveTo(166, 36, 166, 100); c.strokeStyle = edge; c.lineWidth = 3; c.stroke();
    }
    cloPaintLayer(c, d, g, sz, opt);
    if (d.item !== "hat") { c.strokeStyle = edge; c.lineWidth = 3; c.stroke(g.p); }
    // patches
    if (!opt.noPatches) {
      d.patches.forEach((p, i) => {
        const r = 15 * p.z;
        drawSticker(c, p.s, p.x, p.y, r);
        if (opt.sel === i) { c.save(); c.setLineDash([5, 4]); c.lineWidth = 2; c.strokeStyle = "#a77bff"; c.beginPath(); c.arc(p.x, p.y, r + 4, 0, TAU); c.stroke(); c.restore(); }
      });
    }
    c.restore();
  }


  // ---- Draw-on-garment engine: vector strokes in the 200x200 garment box, rendered to an offscreen layer, clipped to the silhouette (canvas art only)
  const CLO_BRUSHES = [["pencil", "✏️", "Pencil"], ["marker", "🖊️", "Marker"], ["glitter", "✨", "Glitter"], ["chalk", "🖍️", "Chalk"], ["trim", "🧵", "Trim"]];
  const CLO_TRIMS = [["stitch", "🪡", "Stitch"], ["zipper", "🤐", "Zipper"], ["buttons", "🔘", "Buttons"], ["ruffle", "🎀", "Ruffle"], ["sparkle", "💫", "Sparkle Seam"]];
  const CLO_DSIZES = [["S", 1.4, 7], ["M", 2.6, 11], ["L", 4.6, 17], ["XL", 8, 24]];
  const CLO_DRAW_COLORS = ["#3b2a4a", "#ffffff", "#ff9ecb", "#ff5fa8", "#ff6b6b", "#ffbf9b", "#ffe27a", "#ffc928", "#b6e86a", "#52c7c0", "#8fd0ff", "#5a8bff", "#9a6bff", "#7a5560"];
  const CLO_MAX_STROKES = 160, CLO_MAX_PTS = 4500;
  function cloRng(seed) { let t = seed >>> 0; return () => { t = (t + 0x6D2B79F5) >>> 0; let r = Math.imul(t ^ (t >>> 15), 1 | t); r ^= r + Math.imul(r ^ (r >>> 7), 61 | r); return ((r ^ (r >>> 14)) >>> 0) / 4294967296; }; }
  function cloPx(sz) { return Math.min(1400, Math.max(48, Math.ceil(sz * Math.min(DPR, 2)))); }
  function cloSpark(g, x, y, r, col) { g.fillStyle = col; g.beginPath(); g.moveTo(x, y - r); g.quadraticCurveTo(x, y, x + r, y); g.quadraticCurveTo(x, y, x, y + r); g.quadraticCurveTo(x, y, x - r, y); g.quadraticCurveTo(x, y, x, y - r); g.fill(); }
  // one freehand piece (a dot when first, else the segment x0,y0 -> x1,y1)
  function cloSeg(g, s, x0, y0, x1, y1, first, idx, salt) {
    const w = s.w, col = s.c, dist = Math.hypot(x1 - x0, y1 - y0);
    if (s.e) {
      g.save(); g.globalCompositeOperation = "destination-out"; g.fillStyle = g.strokeStyle = "#000"; g.lineWidth = w * 2.4; g.lineCap = "round";
      if (first) { g.beginPath(); g.arc(x1, y1, w * 1.2, 0, TAU); g.fill(); } else { g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke(); }
      g.restore(); return;
    }
    const rng = cloRng((s.seed * 7919 + idx * 104729 + salt * 31) | 0);
    if (s.b === "brush") { // xmas4 Brush: broad round paint stroke with soft bristle streaks
      const ww = w * 1.5; g.save(); g.fillStyle = g.strokeStyle = col; g.lineWidth = ww; g.lineCap = "round";
      if (first) { g.beginPath(); g.arc(x1, y1, ww / 2, 0, TAU); g.fill(); }
      else {
        g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke();
        const L = dist || 1, nx = -(y1 - y0) / L, ny = (x1 - x0) / L; g.lineWidth = Math.max(0.35, ww * 0.09); g.globalAlpha = 0.28;
        for (const [o, sh] of [[-0.3, -0.22], [0.26, 0.25]]) { g.strokeStyle = p2shade(col, sh); g.beginPath(); g.moveTo(x0 + nx * ww * o, y0 + ny * ww * o); g.lineTo(x1 + nx * ww * o, y1 + ny * ww * o); g.stroke(); }
      }
      g.restore(); return;
    }
    if (s.b === "marker") {
      g.fillStyle = g.strokeStyle = col; g.lineWidth = w; g.lineCap = "round";
      if (first) { g.beginPath(); g.arc(x1, y1, w / 2, 0, TAU); g.fill(); } else { g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke(); }
      return;
    }
    const n = first ? 1 : Math.max(1, Math.ceil(dist / (s.b === "pencil" ? 0.35 : s.b === "pastel" ? 0.9 : 0.6)));
    g.save();
    if (s.b === "pencil") {
      g.fillStyle = col;
      for (let k = 0; k < n; k++) {
        const t = first ? 0 : (k + 1) / n, x = x0 + (x1 - x0) * t, y = y0 + (y1 - y0) * t;
        g.globalAlpha = 0.14; g.beginPath(); g.arc(x, y, w * 0.4, 0, TAU); g.fill();
        for (let j = 0; j < 2; j++) { const a = rng() * TAU, r = rng() * w * 0.55; g.globalAlpha = 0.16 + rng() * 0.22; g.beginPath(); g.arc(x + Math.cos(a) * r, y + Math.sin(a) * r, 0.22 + rng() * 0.32, 0, TAU); g.fill(); }
      }
    } else if (s.b === "pastel") {
      g.fillStyle = col;
      for (let k = 0; k < n; k++) {
        const t = first ? 0 : (k + 1) / n, x = x0 + (x1 - x0) * t, y = y0 + (y1 - y0) * t;
        g.globalAlpha = 0.07; g.beginPath(); g.arc(x, y, w * 0.95, 0, TAU); g.fill();
        for (let j = 0; j < 3; j++) { const a = rng() * TAU, r = Math.sqrt(rng()) * w * 0.9; g.globalAlpha = 0.18 + rng() * 0.3; g.beginPath(); g.arc(x + Math.cos(a) * r, y + Math.sin(a) * r, 0.35 + rng() * 0.6, 0, TAU); g.fill(); }
      }
    } else if (s.b === "chalk") {
      g.fillStyle = col;
      for (let k = 0; k < n; k++) {
        const t = first ? 0 : (k + 1) / n, x = x0 + (x1 - x0) * t, y = y0 + (y1 - y0) * t;
        for (let j = 0; j < 5; j++) { const a = rng() * TAU, r = Math.sqrt(rng()) * w * 0.85; g.globalAlpha = 0.3 + rng() * 0.5; g.beginPath(); g.arc(x + Math.cos(a) * r, y + Math.sin(a) * r, 0.28 + rng() * 0.55, 0, TAU); g.fill(); }
      }
    } else { // glitter: pale base ribbon + multi-tone sparkles
      g.globalAlpha = 1; g.fillStyle = g.strokeStyle = p2shade(col, 0.3); g.lineWidth = w * 0.8; g.lineCap = "round";
      if (first) { g.beginPath(); g.arc(x1, y1, w * 0.4, 0, TAU); g.fill(); } else { g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke(); }
      const pal = ["#ffffff", "#ffe27a", "#ffc2e4", col, "#bfe9ff", "#ffffff"], m = first ? 2 : Math.max(1, Math.round(dist * 1.1));
      for (let k = 0; k < m; k++) {
        const t = first ? 0 : rng(), x = x0 + (x1 - x0) * t + (rng() - 0.5) * w * 1.5, y = y0 + (y1 - y0) * t + (rng() - 0.5) * w * 1.5;
        g.globalAlpha = 0.75 + rng() * 0.25; const c2 = pal[(rng() * pal.length) | 0];
        if (rng() < 0.55) cloSpark(g, x, y, 0.7 + rng() * w * 0.5, c2); else { g.fillStyle = c2; g.beginPath(); g.arc(x, y, 0.35 + rng() * 0.5, 0, TAU); g.fill(); }
      }
    }
    g.restore();
  }
  function cloResample(p, step) {
    const out = [p[0]]; let acc = 0, a = p[0];
    for (let i = 1; i < p.length; i++) {
      const b = p[i]; let d = Math.hypot(b[0] - a[0], b[1] - a[1]);
      while (d > 0 && acc + d >= step) { const t = (step - acc) / d; a = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]; out.push(a); d = Math.hypot(b[0] - a[0], b[1] - a[1]); acc = 0; }
      acc += d; a = b;
    }
    return out;
  }
  // trim strokes follow the dragged path (p is resampled every 1 unit)
  function cloTrim(g, s, p) {
    const k = clamp(s.w / 2.6, 0.6, 1.4), col = s.c, n = p.length;
    g.save(); g.lineCap = g.lineJoin = "round";
    const pathAll = () => { g.beginPath(); g.moveTo(p[0][0], p[0][1]); for (let i = 1; i < n; i++) g.lineTo(p[i][0], p[i][1]); };
    const nrm = (i) => { const a = p[Math.max(0, i - 2)], b = p[Math.min(n - 1, i + 2)], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1; return [-dy / l, dx / l]; };
    if (s.t === "zipper") {
      if (n > 1) { pathAll(); g.strokeStyle = "#7d7d8e"; g.lineWidth = 2.6 * k; g.stroke(); }
      const every = Math.max(2, Math.round(2.2 * k));
      for (let i = 0; i < n; i += every) { const [nx, ny] = nrm(i), side = (i / every) % 2 ? 1 : -1, x = p[i][0], y = p[i][1]; g.strokeStyle = side > 0 ? "#f1f1f8" : "#55556a"; g.lineWidth = 1.2 * k; g.beginPath(); g.moveTo(x + nx * side * 0.2 * k, y + ny * side * 0.2 * k); g.lineTo(x + nx * side * 2.4 * k, y + ny * side * 2.4 * k); g.stroke(); }
      const e = p[n - 1]; g.fillStyle = "#ffc928"; g.strokeStyle = "#b8860b"; g.lineWidth = 0.7 * k; g.beginPath(); g.arc(e[0], e[1], 3.1 * k, 0, TAU); g.fill(); g.stroke(); g.fillStyle = "#fff"; g.beginPath(); g.arc(e[0], e[1], 1.1 * k, 0, TAU); g.fill();
    } else if (s.t === "buttons") {
      const every = Math.max(4, Math.round(14 * k));
      for (let i = 0; i < n; i += every) {
        const x = p[i][0], y = p[i][1], r = 3.7 * k;
        g.fillStyle = col; g.strokeStyle = p2shade(col, -0.38); g.lineWidth = 0.9 * k; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); g.stroke();
        g.strokeStyle = p2shade(col, 0.45); g.lineWidth = 0.6 * k; g.beginPath(); g.arc(x, y, r * 0.68, 0, TAU); g.stroke();
        g.fillStyle = p2shade(col, -0.55); for (const [ox, oy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { g.beginPath(); g.arc(x + ox * 0.95 * k, y + oy * 0.95 * k, 0.5 * k, 0, TAU); g.fill(); }
      }
    } else if (s.t === "ruffle") {
      const every = Math.max(3, Math.round(6 * k)), anchors = [];
      for (let i = 0; i < n; i += every) anchors.push(i); if (anchors[anchors.length - 1] !== n - 1 && n > 1) anchors.push(n - 1);
      if (anchors.length > 1) {
        g.beginPath(); g.moveTo(p[0][0], p[0][1]);
        for (let j = 1; j < anchors.length; j++) { const a = p[anchors[j - 1]], b = p[anchors[j]], mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2, dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1, h = l * 0.95; g.quadraticCurveTo(mx - dy / l * h, my + dx / l * h, b[0], b[1]); }
        g.fillStyle = p2shade(col, 0.6); g.globalAlpha = 0.85; g.fill(); g.globalAlpha = 1; g.strokeStyle = col; g.lineWidth = 1 * k; g.stroke();
        pathAll(); g.strokeStyle = p2shade(col, -0.25); g.lineWidth = 0.8 * k; g.stroke();
        g.fillStyle = "#ffffff"; for (let j = 1; j < anchors.length; j++) { const a = p[anchors[j - 1]], b = p[anchors[j]]; g.beginPath(); g.arc((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, 0.7 * k, 0, TAU); g.fill(); }
      }
    } else if (s.t === "sparkle") {
      if (n > 1) { pathAll(); g.setLineDash([2.6 * k, 2.2 * k]); g.strokeStyle = "#ffc928"; g.lineWidth = 1.2 * k; g.stroke(); g.setLineDash([]); }
      const every = Math.max(4, Math.round(10 * k));
      for (let i = 0; i < n; i += every) { star5(g, p[i][0], p[i][1], 3 * k, -Math.PI / 2); g.fillStyle = "#fff"; g.strokeStyle = "#e0a800"; g.lineWidth = 0.7 * k; g.fill(); g.stroke(); }
    } else { // stitch
      if (n > 1) { pathAll(); g.setLineDash([3.2 * k, 2.4 * k]); g.strokeStyle = col; g.lineWidth = 1 * k + 0.4; g.stroke(); g.setLineDash([]); }
      else { g.fillStyle = col; g.beginPath(); g.arc(p[0][0], p[0][1], 0.9 * k, 0, TAU); g.fill(); }
    }
    g.restore();
  }
  function cloMirror(p) { return p.map((q) => [200 - q[0], q[1]]); }
  function cloRenderStroke(g, s) {
    const vs = s.m ? [s.p, cloMirror(s.p)] : [s.p];
    vs.forEach((p, vi) => {
      if (s.b === "trim" && !s.e) cloTrim(g, s, cloResample(p, 1));
      else for (let i = 0; i < p.length; i++) cloSeg(g, s, i ? p[i - 1][0] : p[0][0], i ? p[i - 1][1] : p[0][1], p[i][0], p[i][1], i === 0, i, vi);
    });
  }
  const cloLC = { key: null, rev: -1, px: 0, cv: null };
  function cloLayerCv(dr, px, nocache, force) {
    if (!dr || (!force && !dr.s.length)) return null;
    if (!nocache && cloLC.cv && cloLC.key === dr && cloLC.rev === dr.rev && cloLC.px === px) return cloLC.cv;
    const cv = !nocache && cloLC.cv && cloLC.px === px ? cloLC.cv : document.createElement("canvas");
    cv.width = cv.height = px;
    const g = cv.getContext("2d"); g.scale(px / 200, px / 200); g.lineCap = g.lineJoin = "round";
    for (const s of dr.s) cloRenderStroke(g, s);
    if (!nocache) { cloLC.key = dr; cloLC.rev = dr.rev; cloLC.px = px; cloLC.cv = cv; }
    return cv;
  }
  function cloCroquis(c) {
    c.save(); c.lineCap = c.lineJoin = "round"; c.strokeStyle = "rgba(150,110,170,0.42)"; c.lineWidth = 1.5; c.setLineDash([4, 3]);
    c.beginPath(); c.ellipse(100, 22, 10, 12.5, 0, 0, TAU);
    c.moveTo(96, 34); c.lineTo(96, 43); c.moveTo(104, 34); c.lineTo(104, 43);
    c.moveTo(62, 52); c.quadraticCurveTo(100, 38, 138, 52);
    c.moveTo(70, 54); c.quadraticCurveTo(80, 78, 88, 96); c.quadraticCurveTo(84, 112, 76, 128);
    c.moveTo(130, 54); c.quadraticCurveTo(120, 78, 112, 96); c.quadraticCurveTo(116, 112, 124, 128);
    c.moveTo(76, 128); c.quadraticCurveTo(100, 140, 124, 128);
    c.moveTo(64, 54); c.quadraticCurveTo(56, 90, 52, 122); c.moveTo(136, 54); c.quadraticCurveTo(144, 90, 148, 122);
    c.moveTo(84, 134); c.lineTo(82, 194); c.moveTo(98, 138); c.lineTo(96, 194); c.moveTo(102, 138); c.lineTo(104, 194); c.moveTo(116, 134); c.lineTo(118, 194);
    c.stroke(); c.restore();
  }
  function cloPaintLayer(c, d, g, sz, opt) {
    const has = d.draw && d.draw.s && d.draw.s.length, croq = d.item === "sketch" && d.croquis !== false && !opt.share && sz >= 120;
    if (!has && !croq) return;
    c.save(); c.clip(g.cp);
    if (croq) cloCroquis(c);
    if (has) { const cv = cloLayerCv(d.draw, cloPx(sz), sz < 150); if (cv) c.drawImage(cv, 0, 0, 200, 200); }
    c.restore();
  }
  function cloCleanDraw(v) {
    const out = { s: [], rev: 0 }; if (!v || !Array.isArray(v.s)) return out;
    const hex = (s, d) => (typeof s === "string" && /^#[0-9a-fA-F]{6}$/.test(s) ? s.toLowerCase() : d);
    let tot = 0;
    for (const s of v.s.slice(0, CLO_MAX_STROKES)) {
      if (!s || !Array.isArray(s.p) || !s.p.length || CLO_BRUSHES.every((b) => b[0] !== s.b)) continue;
      const p = []; for (const q of s.p.slice(0, 2000)) if (Array.isArray(q) && isFinite(q[0]) && isFinite(q[1])) p.push([clamp(Math.round(q[0] * 10) / 10, -20, 220), clamp(Math.round(q[1] * 10) / 10, -20, 220)]);
      if (!p.length || tot + p.length > CLO_MAX_PTS) continue; tot += p.length;
      out.s.push({ b: s.b, t: CLO_TRIMS.some((t) => t[0] === s.t) ? s.t : "stitch", c: hex(s.c, "#3b2a4a"), w: clamp(Number(s.w) || 2.6, 0.8, 12), e: s.e ? 1 : 0, m: s.m ? 1 : 0, seed: (Number(s.seed) | 0) || 1, p });
    }
    return out;
  }

  function cloNewDesign() {
    return { id: "", item: "hoodie", c1: "#ff9ecb", c2: "#ffffff", pat: "solid", patches: [], croquis: true, draw: { s: [], rev: 0 }, name: cloSuggest("hoodie") };
  }
  function cloSuggest(item) { return CLO_ADJ[(Math.random() * CLO_ADJ.length) | 0] + " " + (CLO_NAMES[item] || "Outfit"); }
  function cloClean(v) {
    if (!v || typeof v !== "object") return null;
    const hex = (s, d) => (typeof s === "string" && /^#[0-9a-fA-F]{6}$/.test(s) ? s.toLowerCase() : d);
    const out = {
      id: typeof v.id === "string" ? v.id.slice(0, 24) : "", item: CLO_ITEMS.indexOf(v.item) >= 0 ? v.item : "hoodie",
      c1: hex(v.c1, "#ff9ecb"), c2: hex(v.c2, "#ffffff"), pat: CLO_PATS.some((p) => p.id === v.pat) ? v.pat : "solid",
      name: typeof v.name === "string" && v.name.trim() ? v.name.trim().slice(0, 26) : "My Outfit", patches: [], croquis: v.croquis !== false, draw: cloCleanDraw(v.draw)
    };
    if (Array.isArray(v.patches)) for (const p of v.patches.slice(0, CLO_MAXP)) {
      if (p && CLO_STICKERS.some((s) => s.id === p.s) && isFinite(p.x) && isFinite(p.y)) out.patches.push({ s: p.s, x: clamp(Number(p.x), 4, 196), y: clamp(Number(p.y), 4, 196), z: [0.75, 1, 1.4].indexOf(Number(p.z)) >= 0 ? Number(p.z) : 1 });
    }
    return out;
  }
  const clo = {
    cur: null, closet: [], tab: "item", sel: "kitty", brush: "pencil", trim: "stitch", dcol: "#3b2a4a", dsz: 1, mirror: false, deraser: false, cs: null, dpid: null, lg: null, lpx: 0, dClearArm: false, t: 0, wig: 0, drag: null, msg: "", msgT: 0, built: false, dirty: false, delArm: null, delT: 0,
    G: { ox: 0, oy: 0, sz: 200 },
    load() {
      try {
        const v = JSON.parse(localStorage.getItem(CLO_KEY) || "null");
        if (v && typeof v === "object") {
          this.cur = cloClean(v.cur);
          if (Array.isArray(v.closet)) this.closet = v.closet.map(cloClean).filter(Boolean).slice(0, 48);
        }
      } catch (e) {}
      if (!this.cur) this.cur = cloNewDesign();
    },
    save() { try { localStorage.setItem(CLO_KEY, JSON.stringify({ v: 1, cur: this.cur, closet: this.closet })); return true; } catch (e) { return false; } },
    init() {
      if (this.built) return; this.built = true; this.load(); this.renderUI();
    },
    enter() { this.init(); this.resize(); this.wig = 0.6; },
    resize() {
      const top = 46, sz = Math.max(120, Math.min(W - 16, H - top - 8, 600));
      this.G.sz = sz; this.G.ox = (W - sz) / 2; this.G.oy = top + (H - top - sz) / 2;
    },
    toG(x, y) { const G = this.G; return [(x - G.ox) / (G.sz / 200), (y - G.oy) / (G.sz / 200)]; },
    patchAt(gx, gy) {
      const ps = this.cur.patches;
      for (let i = ps.length - 1; i >= 0; i--) if (Math.hypot(gx - ps[i].x, gy - ps[i].y) <= 15 * ps[i].z + 4) return i;
      return -1;
    },
    insideGarment(gx, gy) { const hp = GARM[this.cur.item].hp; cloHit.setTransform(1, 0, 0, 1, 0, 0); for (const p of hp) if (cloHit.isPointInPath(p, gx, gy)) return true; return false; },
    say(m) { this.msg = m; this.msgT = 2.2; },
    down(pid, x, y) {
      if (this.tab === "draw") { this.dStart(pid, x, y); return; }
      const [gx, gy] = this.toG(x, y);
      const hit = this.patchAt(gx, gy);
      if (hit >= 0) { const p = this.cur.patches[hit]; this.cur.patches.push(this.cur.patches.splice(hit, 1)[0]); this.drag = { i: this.cur.patches.length - 1, dx: p.x - gx, dy: p.y - gy, moved: false, fresh: false, sx: x, sy: y }; return; }
      if (this.tab === "patches" && this.sel && this.insideGarment(gx, gy)) {
        if (this.cur.patches.length >= CLO_MAXP) { this.say("That's a lot of patches! Tap ↩ Undo ✨"); return; }
        this.cur.patches.push({ s: this.sel, x: clamp(gx, 8, 192), y: clamp(gy, 8, 192), z: 1 });
        this.drag = { i: this.cur.patches.length - 1, dx: 0, dy: 0, moved: false, fresh: true, sx: x, sy: y };
        this.markDirty(); Sound.play("pop", { vol: 0.5, rate: rand(1.1, 1.5) }); sparkle(x, y); sparkle(x + 10, y - 8, "#ff9ecb"); this.renderUndo(); return;
      }
      if (this.insideGarment(gx, gy)) { this.wig = 1; Sound.play("mochi", { vol: 0.35, rate: 1.3 }); sparkle(x, y); }
    },
    move(pid, x, y) {
      if (this.cs) { if (pid === this.dpid) this.dMove(x, y); return; }
      const d = this.drag; if (!d) return;
      if (Math.hypot(x - d.sx, y - d.sy) > 6) d.moved = true;
      if (!d.moved) return;
      const [gx, gy] = this.toG(x, y); const p = this.cur.patches[d.i]; if (!p) return;
      p.x = clamp(gx + d.dx, 6, 194); p.y = clamp(gy + d.dy, 6, 194); this.dirty = true;
    },
    up(pid) {
      if (this.cs) { if (pid === this.dpid) this.dEnd(); return; }
      const d = this.drag; if (!d) return; this.drag = null;
      const p = this.cur.patches[d.i]; if (!p) return;
      if (d.moved) { this.markDirty(); }
      else if (!d.fresh) { p.z = p.z === 1 ? 1.4 : p.z === 1.4 ? 0.75 : 1; this.markDirty(); Sound.play("pop", { vol: 0.35, rate: 1.0 + p.z * 0.2 }); }
    },
    markDirty() { this.dirty = true; this.save(); },
    dTot() { let n = 0; const dr = this.cur.draw; if (dr) for (const s of dr.s) n += s.p.length; return n; },
    dStart(pid, x, y) {
      if (this.dpid !== null) return;
      const d = this.cur, dr = d.draw || (d.draw = { s: [], rev: 0 });
      if (dr.s.length >= CLO_MAX_STROKES || this.dTot() > CLO_MAX_PTS - 60) { this.say("Drawing is full — tap ↩ Undo or 🗑️ Clear 💭"); return; }
      const [gx, gy] = this.toG(x, y);
      if (gx < -6 || gy < -6 || gx > 206 || gy > 206) return;
      const s = { b: this.brush, t: this.trim, c: this.dcol, w: CLO_DSIZES[this.dsz][1], e: this.deraser ? 1 : 0, m: this.mirror ? 1 : 0, seed: 1 + ((Math.random() * 2147483000) | 0), p: [[Math.round(gx * 10) / 10, Math.round(gy * 10) / 10]], raw: [[gx, gy]] };
      this.cs = s; this.dpid = pid; this.lpx = cloPx(this.G.sz);
      this.lg = cloLayerCv(dr, this.lpx, false, true).getContext("2d");
      if (!(s.b === "trim" && !s.e)) this.dPaint(0);
    },
    dPaint(from) {
      const s = this.cs, g = this.lg, p = s.p;
      for (let i = from; i < p.length; i++) {
        const x0 = i ? p[i - 1][0] : p[0][0], y0 = i ? p[i - 1][1] : p[0][1], x1 = p[i][0], y1 = p[i][1];
        cloSeg(g, s, x0, y0, x1, y1, i === 0, i, 0);
        if (s.m) cloSeg(g, s, 200 - x0, y0, 200 - x1, y1, i === 0, i, 1);
      }
    },
    dMove(x, y) {
      const s = this.cs, q = s.raw, [gx, gy] = this.toG(x, y), last = q[q.length - 1];
      if (Math.hypot(gx - last[0], gy - last[1]) < 0.8 || s.p.length > 1900) return;
      q.push([gx, gy]); const n = q.length, from = s.p.length;
      const a = n === 2 ? q[0] : [(q[n - 3][0] + q[n - 2][0]) / 2, (q[n - 3][1] + q[n - 2][1]) / 2], c = q[n - 2], b = [(q[n - 2][0] + q[n - 1][0]) / 2, (q[n - 2][1] + q[n - 1][1]) / 2];
      const len = Math.hypot(c[0] - a[0], c[1] - a[1]) + Math.hypot(b[0] - c[0], b[1] - c[1]), m = Math.max(1, Math.ceil(len / 1.2));
      for (let k = 1; k <= m; k++) { const t = k / m, u = 1 - t; s.p.push([Math.round((u * u * a[0] + 2 * u * t * c[0] + t * t * b[0]) * 10) / 10, Math.round((u * u * a[1] + 2 * u * t * c[1] + t * t * b[1]) * 10) / 10]); }
      if (!(s.b === "trim" && !s.e)) this.dPaint(from);
    },
    dEnd() {
      const s = this.cs; this.cs = null; this.dpid = null; if (!s) return;
      const q = s.raw; delete s.raw; const dr = this.cur.draw;
      if (q.length > 1) {
        const e = q[q.length - 1], from = s.p.length, l = s.p[from - 1];
        const m = Math.max(1, Math.ceil(Math.hypot(e[0] - l[0], e[1] - l[1]) / 1.2));
        for (let k = 1; k <= m; k++) s.p.push([Math.round((l[0] + (e[0] - l[0]) * k / m) * 10) / 10, Math.round((l[1] + (e[1] - l[1]) * k / m) * 10) / 10]);
        if (!(s.b === "trim" && !s.e)) { this.cs = s; this.dPaint(from); this.cs = null; }
      }
      if (this.dTot() + s.p.length > CLO_MAX_PTS) { dr.rev++; this.say("Drawing is full — tap ↩ Undo or 🗑️ Clear 💭"); return; }
      if (s.b === "trim" && !s.e) cloRenderStroke(this.lg, s);
      dr.s.push(s); dr.rev++; if (cloLC.key === dr) cloLC.rev = dr.rev;
      this.markDirty(); Sound.play("pop", { vol: 0.2, rate: s.b === "glitter" ? 1.7 : s.b === "chalk" ? 0.8 : s.b === "trim" ? 1.3 : 1.05 });
    },
    dUndo() {
      const dr = this.cur.draw; if (!dr || !dr.s.length) { this.say("Nothing to undo yet ✏️"); return; }
      dr.s.pop(); dr.rev++; this.markDirty(); Sound.play("pop", { vol: 0.3, rate: 0.8 });
    },
    setItem(it) { const was = this.cur.item; this.cur.item = it; if (it === "sketch" && was !== "sketch") { this.cur.c1 = "#fffdf8"; this.tab = "draw"; this.say("Blank sketch — draw your own design! ✨"); } if (!this.cur.nameCustom) this.cur.name = cloSuggest(it); this.wig = 1; this.markDirty(); this.renderUI(); Sound.play("pop", { vol: 0.5, rate: 1.1 }); },
    update(dt) {
      this.t += dt; if (this.wig > 0) this.wig = Math.max(0, this.wig - dt * 0.9);
      if (this.msgT > 0) this.msgT -= dt;
      if (this.delT > 0) { this.delT -= dt; if (this.delT <= 0 && this.delArm) { this.delArm = null; if (this.tab === "closet") this.renderUI(); } }
    },
    paint(c, share) {
      c.save(); c.textAlign = "center"; c.textBaseline = "middle";
      c.fillStyle = "#6e3d78"; c.font = "900 " + (W < 520 ? 21 : 27) + "px " + UIFONT;
      c.fillText("✨ " + this.cur.name + " ✨", W / 2, 24);
      if (!share) this.canvasHint = false;
      const rot = share || this.tab === "draw" ? 0 : Math.sin(this.t * 1.3) * 0.014 + Math.sin(this.wig * 14) * this.wig * 0.07;
      const G = this.G;
      drawGarment(c, this.cur, G.ox, G.oy, G.sz, { rot, noPatches: false, share: !!share, sel: share || !this.drag ? -1 : this.drag.i });
      if (!share && this.tab === "draw") {
        c.save(); c.translate(G.ox, G.oy); c.scale(G.sz / 200, G.sz / 200);
        if (this.mirror) { c.save(); c.setLineDash([4, 4]); c.strokeStyle = "rgba(150,100,230,0.8)"; c.lineWidth = 1.3; c.beginPath(); c.moveTo(100, 3); c.lineTo(100, 197); c.stroke(); c.restore(); }
        if (this.cs && this.cs.b === "trim" && !this.cs.e) { c.save(); c.clip((GARM[this.cur.item] || GARM.hoodie).cp); c.lineCap = c.lineJoin = "round"; cloRenderStroke(c, this.cs); c.restore(); }
        c.restore();
        if (tipsOn() && !(this.cur.draw && this.cur.draw.s.length) && !this.cs && this.msgT <= 0) { this.canvasHint = true; c.font = "800 13px " + UIFONT; c.fillStyle = "#9a6aa0"; c.fillText(this.cur.item === "sketch" ? "Sketch your own design — pick a brush & draw!" : "Draw on your outfit — strokes stay inside the lines!", W / 2, H - 14); }
      }
      if (!share) {
        if (tipsOn() && this.tab === "patches" && !this.cur.patches.length && this.msgT <= 0) { this.canvasHint = true; c.font = "800 13px " + UIFONT; c.fillStyle = "#9a6aa0"; c.fillText("Pick a patch, then tap the outfit — drag to move, tap to resize", W / 2, H - 14); }
        if (this.msgT > 0) { c.globalAlpha = clamp(this.msgT / 0.4, 0, 1); const tw = Math.min(W - 24, 280); c.fillStyle = "#ffffffee"; roundRect(c, W / 2 - tw / 2, H - 46, tw, 34, 17); c.fill(); c.fillStyle = "#d6428a"; c.font = "900 15px " + UIFONT; c.fillText(this.msg, W / 2, H - 29); c.globalAlpha = 1; }
      }
      c.restore();
      if (!share && (this.canvasHint || this.msgT > 0)) { const h = $("hint"); if (!h.classList.contains("hide")) h.classList.add("hide"); }
    },
    draw(c) { this.paint(c, false); },
    snapshotCanvas() {
      const out = document.createElement("canvas"); out.width = canvas.width; out.height = canvas.height;
      const g = out.getContext("2d"); g.setTransform(DPR, 0, 0, DPR, 0, 0);
      g.fillStyle = "rgba(255,255,255,0.55)"; roundRect(g, 10, 8, W - 20, H - 16, 28); g.fill();
      this.paint(g, true); return out;
    },
    // ---------------- UI
    thumb(w, h, fn) { const cv = document.createElement("canvas"); const k = Math.min(DPR, 2); cv.width = w * k; cv.height = h * k; cv.style.width = w + "px"; cv.style.height = h + "px"; const g = cv.getContext("2d"); g.setTransform(k, 0, 0, k, 0, 0); fn(g, w, h); return cv; },
    renderUI() {
      const tabsEl = $("cloTabs"), optsEl = $("cloOpts"); if (!tabsEl || !optsEl) return;
      const TABS = [["item", "👚", "Item"], ["color", "🎨", "Color"], ["trim", "🎀", "Trim"], ["pattern", "🔶", "Pattern"], ["draw", "✏️", "Draw"], ["patches", "🏷️", "Patches"], ["closet", "👗", "Closet"]];
      tabsEl.textContent = "";
      for (const t of TABS) {
        const b = document.createElement("button"); b.type = "button"; b.className = "stab" + (this.tab === t[0] ? " active" : ""); b.dataset.tab = t[0];
        b.setAttribute("aria-label", t[2]); b.textContent = t[1] + (this.tab === t[0] ? " " + t[2] : "");
        b.addEventListener("click", () => { unlock(); this.tab = t[0]; this.renderUI(); });
        tabsEl.appendChild(b);
      }
      const rowSL = Array.prototype.map.call(optsEl.querySelectorAll(".clo-row"), (r) => r.scrollLeft); optsEl.textContent = ""; optsEl.classList.toggle("clo-draw", this.tab === "draw"); const d = this.cur;
      const chip = (cls, child, label, onclick, active) => { const b = document.createElement("button"); b.type = "button"; b.className = cls + (active ? " active" : ""); b.setAttribute("aria-label", label); if (child) b.appendChild(child); b.addEventListener("click", () => { unlock(); onclick(b); }); optsEl.appendChild(b); return b; };
      const lab = (txt) => { const s = document.createElement("span"); s.textContent = txt; return s; };
      if (this.tab === "item") {
        for (const it of CLO_ITEMS) {
          const wrap = document.createElement("span"); wrap.className = "clo-chipin";
          wrap.appendChild(this.thumb(34, 34, (g) => drawGarment(g, { item: it, c1: d.c1, c2: d.c2, pat: d.pat, patches: [] }, 0, 0, 34, { noPatches: true })));
          wrap.appendChild(lab((it === "sketch" ? "✨ " : "") + CLO_NAMES[it]));
          chip("opt-chip clo-chip", wrap, CLO_NAMES[it], () => this.setItem(it), d.item === it).dataset.item = it;
        }
      } else if (this.tab === "color" || this.tab === "trim") {
        const key = this.tab === "color" ? "c1" : "c2";
        for (const col of CLO_COLORS) { const b = chip("clo-dot", null, "Color " + col, () => { d[key] = col; this.wig = 0.5; this.markDirty(); Sound.play("pop", { vol: 0.4, rate: 1.2 }); this.renderUI(); }, d[key] === col); b.style.setProperty("--c", col); b.dataset.color = col; }
      } else if (this.tab === "pattern") {
        for (const p of CLO_PATS) {
          const wrap = document.createElement("span"); wrap.className = "clo-chipin";
          wrap.appendChild(this.thumb(34, 34, (g) => { g.save(); roundRect(g, 1, 1, 32, 32, 9); g.clip(); g.fillStyle = d.c1; g.fillRect(0, 0, 34, 34); g.scale(0.17, 0.17); drawPattern(g, p.id, d.c1, d.c2); g.restore(); g.lineWidth = 2; g.strokeStyle = p2shade(d.c1, -0.3); roundRect(g, 1, 1, 32, 32, 9); g.stroke(); }));
          wrap.appendChild(lab(p.name));
          chip("opt-chip clo-chip", wrap, p.name + " pattern", () => { d.pat = p.id; this.wig = 0.6; this.markDirty(); Sound.play("pop", { vol: 0.45, rate: 1.0 }); this.renderUI(); }, d.pat === p.id).dataset.pat = p.id;
        }
      } else if (this.tab === "draw") {
        const row = (cls) => { const r = document.createElement("div"); r.className = "clo-row " + cls; optsEl.appendChild(r); return r; };
        const r1 = row("clo-r-brush"), r2 = row("clo-r-col"), r3 = row("clo-r-tools"), r4 = this.brush === "trim" && !this.deraser ? row("clo-r-trim") : null;
        const mv = (r, b) => { r.appendChild(b); return b; };
        for (const [id, em, nm] of CLO_BRUSHES) {
          const b = chip("opt-chip clo-chip clo-brush", lab(em + " " + nm), nm + " brush", () => { this.brush = id; this.deraser = false; Sound.play("pop", { vol: 0.3, rate: 1.2 }); this.renderUI(); }, this.brush === id && !this.deraser);
          b.dataset.brush = id; mv(r1, b);
        }
        CLO_DSIZES.forEach(([n, w, px], i) => {
          const dot = document.createElement("i"); dot.style.width = dot.style.height = px + "px";
          const b = chip("drw-size", dot, "Brush size " + n, () => { this.dsz = i; Sound.play("pop", { vol: 0.2, rate: 1 + i * 0.1 }); this.renderUI(); }, this.dsz === i); b.dataset.i = String(i); mv(r2, b);
        });
        for (const col of CLO_DRAW_COLORS) { const b = chip("clo-dot", null, "Draw color " + col, () => { this.dcol = col; this.deraser = false; Sound.play("pop", { vol: 0.25, rate: 1.3 }); this.renderUI(); }, this.dcol === col && !this.deraser); b.style.setProperty("--c", col); b.dataset.c = col; mv(r2, b); }
        const mir = chip("mini-pill clo-mirror", lab("🪞 Mirror " + (this.mirror ? "On" : "Off")), "Mirror drawing", () => { this.mirror = !this.mirror; this.renderUI(); this.say(this.mirror ? "Mirror on — draw one side! 🪞" : "Mirror off"); }, this.mirror);
        mir.id = "cloMirror"; mir.setAttribute("aria-pressed", this.mirror ? "true" : "false"); mv(r3, mir);
        const er = chip("mini-pill drw-t", lab("🧽 Eraser"), "Eraser (drawing only)", () => { this.deraser = !this.deraser; this.renderUI(); this.say(this.deraser ? "Eraser — only erases your drawing 🧽" : "Drawing again ✏️"); }, this.deraser); er.id = "cloDEraser"; er.setAttribute("aria-pressed", this.deraser ? "true" : "false"); mv(r3, er);
        mv(r3, chip("mini-pill drw-t", lab("↩️ Undo"), "Undo last stroke", () => this.dUndo())).id = "cloDUndo";
        const clr = chip("mini-pill drw-t reset", lab("🗑️ Clear"), "Clear drawing", () => {
          const dr = d.draw; if (!dr || !dr.s.length) { this.say("Nothing to clear ✨"); return; }
          if (!this.dClearArm) { this.dClearArm = true; clr.textContent = "Tap again! 🗑️"; clearTimeout(this.dClearT); this.dClearT = setTimeout(() => { this.dClearArm = false; if (this.tab === "draw") this.renderUI(); }, 2500); return; }
          this.dClearArm = false; dr.s = []; dr.rev++; this.markDirty(); this.renderUI(); this.say("Fresh canvas! ✨");
        }); clr.id = "cloDClear"; mv(r3, clr);
        if (d.item === "sketch") { const cq = chip("mini-pill drw-t", lab("👤 Guide " + (d.croquis !== false ? "On" : "Off")), "Toggle fashion figure guide", () => { d.croquis = d.croquis === false; this.markDirty(); this.renderUI(); }, d.croquis !== false); cq.id = "cloCroq"; mv(r3, cq); }
        if (r4) for (const [id, em, nm] of CLO_TRIMS) { const b = chip("opt-chip clo-chip clo-trimchip", lab(em + " " + nm), nm + " trim", () => { this.trim = id; Sound.play("pop", { vol: 0.3, rate: 1.4 }); this.renderUI(); }, this.trim === id); b.dataset.trim = id; mv(r4, b); }
        Array.prototype.forEach.call(optsEl.querySelectorAll(".clo-row"), (r, i) => { if (rowSL[i]) r.scrollLeft = rowSL[i]; });
      } else if (this.tab === "patches") {
        for (const s of CLO_STICKERS) {
          const b = chip("clo-stk", this.thumb(40, 40, (g) => drawSticker(g, s.id, 20, 20, 17)), s.name + " patch", () => { this.sel = s.id; this.renderUI(); Sound.play("pop", { vol: 0.35, rate: 1.4 }); }, this.sel === s.id); b.dataset.sticker = s.id;
        }
        chip("mini-pill reset", lab("↩ Undo"), "Undo last patch", () => { if (d.patches.length) { d.patches.pop(); this.markDirty(); Sound.play("pop", { vol: 0.3, rate: 0.8 }); } }).id = "cloUndo";
        const clr = chip("mini-pill wobble", lab("🧹 Clear"), "Clear all patches", () => {
          if (!d.patches.length) return;
          if (!this.clearArm) { this.clearArm = true; clr.textContent = "Sure? 🧹"; clearTimeout(this.clearT); this.clearT = setTimeout(() => { this.clearArm = false; if (this.tab === "patches") this.renderUI(); }, 2500); return; }
          this.clearArm = false; d.patches.length = 0; this.markDirty(); this.renderUI(); this.say("All clean! ✨");
        }); clr.id = "cloClear";
      } else {
        chip("mini-pill sl-save", lab("💾 Save"), "Save to my closet", () => this.saveToCloset()).id = "cloSave";
        chip("mini-pill accent", lab("🎲 Name"), "Pick a new name", () => { d.name = cloSuggest(d.item); d.nameCustom = false; this.markDirty(); this.say("Name: " + d.name); }).id = "cloName";
        chip("mini-pill reset", lab("➕ New"), "Start a new design", () => { this.cur = cloNewDesign(); this.dirty = false; this.wig = 1; this.save(); this.say("Fresh design! 🌈"); this.renderUI(); }).id = "cloNew";
        if (!this.closet.length) { const e = document.createElement("span"); e.className = "clo-empty"; e.textContent = "Your closet is empty — save an outfit!"; optsEl.appendChild(e); }
        this.closet.forEach((cd, i) => {
          const wrap = document.createElement("span"); wrap.className = "clo-saved"; wrap.dataset.idx = String(i);
          const lb = document.createElement("button"); lb.type = "button"; lb.className = "clo-load"; lb.setAttribute("aria-label", "Wear " + cd.name);
          lb.appendChild(this.thumb(46, 46, (g) => drawGarment(g, cd, 0, 0, 46, { noPatches: false })));
          lb.addEventListener("click", () => { unlock(); this.cur = cloClean(JSON.parse(JSON.stringify(cd))); this.dirty = false; this.wig = 1; this.save(); Sound.play("pop", { vol: 0.5, rate: 1.3 }); sparkle(W / 2, H / 2); sparkle(W / 2 - 40, H / 2 - 20, "#ff9ecb"); this.say("Wearing " + cd.name + " 💖"); });
          const del = document.createElement("button"); del.type = "button"; del.className = "clo-del" + (this.delArm === cd.id ? " arm" : ""); del.setAttribute("aria-label", this.delArm === cd.id ? "Tap again to delete" : "Delete " + cd.name); del.textContent = this.delArm === cd.id ? "Sure?" : "✕";
          del.addEventListener("click", () => {
            unlock();
            if (this.delArm !== cd.id) { this.delArm = cd.id; this.delT = 2.5; this.renderUI(); return; }
            this.delArm = null; this.closet = this.closet.filter((x) => x.id !== cd.id); if (this.cur.id === cd.id) this.cur.id = ""; this.save(); this.renderUI(); this.say("Removed from closet");
          });
          wrap.appendChild(lb); wrap.appendChild(del); optsEl.appendChild(wrap);
        });
      }
    },
    renderUndo() { /* patches tab keeps its row; nothing to refresh */ },
    saveToCloset() {
      const d = this.cur;
      const snap = cloClean(JSON.parse(JSON.stringify(d)));
      const ex = d.id ? this.closet.findIndex((x) => x.id === d.id) : -1;
      if (ex >= 0) { snap.id = d.id; this.closet[ex] = snap; }
      else {
        if (this.closet.length >= 48) { this.say("Closet is full — remove one first 💭"); return; }
        snap.id = "c" + Date.now().toString(36) + Math.floor(Math.random() * 1296).toString(36); d.id = snap.id; this.closet.unshift(snap);
      }
      this.dirty = false; const okSave = this.save(); this.renderUI(); this.say(okSave ? "Saved to your closet! 👗" : "Closet is full — remove a design first 💭"); Sound.chime && Sound.ac && Sound.chime(Sound.ac.currentTime + 0.02);
      burst(W / 2, H * 0.4, 26, CONFETTI, { sp0: 100, sp1: 300, max: 1.3, size: 9, up: 160, g: 360 });
    },
    leave() { this.drag = null; if (this.cs) this.dEnd(); }
  };


  // ---- xmas2: 5 extra kid brushes for Learn to Draw (Free Draw + guided lessons). Whole-stroke renderers, deterministic from the stroke seed.
  const DRW_FANCY = { paint: 1, spray: 1, rainbow: 1, neon: 1, stars: 1, pen: 1, watercolor: 1, calligraphy: 1, oil: 1, charcoal: 1 };
  function drwRGB(hex) { let h = String(hex || "#ff5fa8").replace("#", ""); if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2]; const n = parseInt(h, 16) || 0; return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }
  function drwRGBA(hex, a) { const c = drwRGB(hex); return "rgba(" + c[0] + "," + c[1] + "," + c[2] + "," + a + ")"; }
  function drwTint(hex, t) { const c = drwRGB(hex); return "rgb(" + Math.round(c[0] + (255 - c[0]) * t) + "," + Math.round(c[1] + (255 - c[1]) * t) + "," + Math.round(c[2] + (255 - c[2]) * t) + ")"; }
  function drwHSL(h, sat, l) { h = ((h % 360) + 360) % 360; const c = (1 - Math.abs(2 * l - 1)) * sat, x = c * (1 - Math.abs((h / 60) % 2 - 1)), m = l - c / 2; let r = 0, g = 0, b = 0; if (h < 60) { r = c; g = x; } else if (h < 120) { r = x; g = c; } else if (h < 180) { g = c; b = x; } else if (h < 240) { g = x; b = c; } else if (h < 300) { r = x; b = c; } else { r = c; b = x; } return "rgb(" + Math.round((r + m) * 255) + "," + Math.round((g + m) * 255) + "," + Math.round((b + m) * 255) + ")"; }
  function drwTrace(g, p) { g.beginPath(); g.moveTo(p[0][0], p[0][1]); if (p.length === 1) g.lineTo(p[0][0] + 0.01, p[0][1]); for (let i = 1; i < p.length; i++) g.lineTo(p[i][0], p[i][1]); }
  function drwStarPath(g, x, y, r, rot) {
    g.beginPath();
    for (let i = 0; i < 10; i++) { const a = rot - Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? r * 0.45 : r, px = x + Math.cos(a) * rr, py = y + Math.sin(a) * rr; if (i) g.lineTo(px, py); else g.moveTo(px, py); }
    g.closePath();
  }
  function drwFancy(g, s) {
    const p = s.p; if (!p || !p.length) return;
    const w = s.w, col = s.c, rng = cloRng((s.seed * 7919 + 17) | 0);
    g.save(); g.lineCap = "round"; g.lineJoin = "round";
    if (s.b === "paint") {
      const rad = w * 1.25, step = Math.max(1.2, w * 0.32);
      const dab = (x, y) => {
        const grd = g.createRadialGradient(x, y, rad * 0.12, x, y, rad);
        grd.addColorStop(0, drwRGBA(col, 0.075)); grd.addColorStop(0.6, drwRGBA(col, 0.04)); grd.addColorStop(1, drwRGBA(col, 0));
        g.fillStyle = grd; g.beginPath(); g.arc(x, y, rad, 0, TAU); g.fill();
      };
      dab(p[0][0], p[0][1]);
      for (let i = 1; i < p.length; i++) {
        const a = p[i - 1], b = p[i], d = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.ceil(d / step));
        for (let k = 1; k <= n; k++) dab(a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n);
      }
      g.globalAlpha = 0.07; g.strokeStyle = col; g.lineWidth = w * 1.7; drwTrace(g, p); g.stroke();
    } else if (s.b === "spray") {
      const R = w * 1.7;
      const mist = (x, y, n) => {
        for (let k = 0; k < n; k++) {
          const a = rng() * TAU, r = Math.sqrt(rng()) * R, dx = x + Math.cos(a) * r, dy = y + Math.sin(a) * r;
          g.globalAlpha = 0.28 + rng() * 0.42; g.fillStyle = col;
          g.beginPath(); g.arc(dx, dy, 0.35 + rng() * Math.max(0.45, w * 0.075), 0, TAU); g.fill();
        }
      };
      mist(p[0][0], p[0][1], 14);
      for (let i = 1; i < p.length; i++) {
        const a = p[i - 1], b = p[i], d = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.ceil(d / 1.1));
        for (let k = 1; k <= n; k++) mist(a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n, Math.max(3, Math.round(w * 1.3)));
      }
    } else if (s.b === "rainbow") {
      const hue0 = rng() * 360, per = 3.4;
      g.lineWidth = w;
      if (p.length === 1) { g.fillStyle = drwHSL(hue0, 0.9, 0.55); g.beginPath(); g.arc(p[0][0], p[0][1], w / 2, 0, TAU); g.fill(); }
      let dist = 0;
      for (let i = 1; i < p.length; i++) {
        const a = p[i - 1], b = p[i];
        g.strokeStyle = drwHSL(hue0 + dist * per, 0.9, 0.55);
        g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); g.stroke();
        dist += Math.hypot(b[0] - a[0], b[1] - a[1]);
      }
    } else if (s.b === "neon") {
      g.shadowColor = col; g.shadowBlur = w * 2.2; g.strokeStyle = g.fillStyle = col; g.lineWidth = w;
      if (p.length === 1) { g.beginPath(); g.arc(p[0][0], p[0][1], w / 2, 0, TAU); g.fill(); g.fill(); }
      else { drwTrace(g, p); g.stroke(); g.stroke(); }
      g.shadowBlur = w * 0.8; g.strokeStyle = g.fillStyle = drwTint(col, 0.72); g.lineWidth = Math.max(1, w * 0.38);
      if (p.length === 1) { g.beginPath(); g.arc(p[0][0], p[0][1], w * 0.2, 0, TAU); g.fill(); }
      else { drwTrace(g, p); g.stroke(); }
    } else if (s.b === "stars") {
      const spacing = Math.max(9, w * 2.3), base = Math.max(3.2, w * 1.05);
      let idx = 0;
      const stamp = (x, y, ang) => {
        const big = idx % 2 === 0, r = base * (big ? 1.15 : 0.82), tilt = ang + (big ? -0.22 : 0.28) + (rng() - 0.5) * 0.2;
        g.globalAlpha = 0.22; g.fillStyle = col; drwStarPath(g, x, y, r * 1.28, tilt); g.fill();
        g.globalAlpha = 1; g.fillStyle = col; drwStarPath(g, x, y, r, tilt); g.fill();
        g.fillStyle = drwTint(col, 0.55); drwStarPath(g, x, y, r * 0.42, tilt); g.fill();
        const sa = rng() * TAU, sd = r * 1.45;
        g.globalAlpha = 0.9; cloSpark(g, x + Math.cos(sa) * sd, y + Math.sin(sa) * sd, r * 0.32, idx % 3 === 0 ? "#fff3b0" : drwTint(col, 0.35));
        g.globalAlpha = 1; idx++;
      };
      stamp(p[0][0], p[0][1], 0);
      let acc = 0;
      for (let i = 1; i < p.length; i++) {
        let a = p[i - 1]; const b = p[i]; let d = Math.hypot(b[0] - a[0], b[1] - a[1]);
        const ang = Math.atan2(b[1] - a[1], b[0] - a[0]);
        while (d > 0 && acc + d >= spacing) {
          const t = (spacing - acc) / d, nx = a[0] + (b[0] - a[0]) * t, ny = a[1] + (b[1] - a[1]) * t;
          stamp(nx, ny, ang * 0.15); d -= spacing - acc; a = [nx, ny]; acc = 0;
        }
        acc += d;
      }
    }
    else if (s.b === "pen") { // Fine Pen: thin crisp ink line
      g.strokeStyle = g.fillStyle = col; g.lineWidth = Math.max(1.2, w * 0.3);
      if (p.length === 1) { g.beginPath(); g.arc(p[0][0], p[0][1], g.lineWidth / 2, 0, TAU); g.fill(); }
      else { drwTrace(g, p); g.stroke(); }
    } else if (s.b === "watercolor") { // Watercolor Wash: soft translucent overlapping dabs
      const rad = w * 1.6, step = Math.max(1.2, w * 0.35);
      const dab = (x, y) => {
        const grd = g.createRadialGradient(x, y, rad * 0.2, x, y, rad);
        grd.addColorStop(0, drwRGBA(col, 0.10)); grd.addColorStop(0.75, drwRGBA(col, 0.06)); grd.addColorStop(1, drwRGBA(col, 0));
        g.fillStyle = grd; g.beginPath(); g.arc(x, y, rad, 0, TAU); g.fill();
      };
      dab(p[0][0], p[0][1]);
      for (let i = 1; i < p.length; i++) {
        const a = p[i - 1], b = p[i], d = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.ceil(d / step));
        for (let k = 1; k <= n; k++) dab(a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n);
      }
      g.globalAlpha = 0.05; g.strokeStyle = drwTint(col, -0.2); g.lineWidth = w * 2.6; drwTrace(g, p); g.stroke();
    } else if (s.b === "calligraphy") { // Calligraphy Nib: flat nib at a fixed angle, thick/thin contrast
      const ang = -Math.PI / 4, nx = Math.cos(ang) * w * 0.75, ny = Math.sin(ang) * w * 0.75;
      g.fillStyle = col;
      if (p.length === 1) { g.beginPath(); g.moveTo(p[0][0] - nx, p[0][1] - ny); g.lineTo(p[0][0] + nx, p[0][1] + ny); g.lineWidth = Math.max(1, w * 0.2); g.strokeStyle = col; g.stroke(); }
      for (let i = 1; i < p.length; i++) {
        const a = p[i - 1], b = p[i];
        g.beginPath(); g.moveTo(a[0] - nx, a[1] - ny); g.lineTo(a[0] + nx, a[1] + ny); g.lineTo(b[0] + nx, b[1] + ny); g.lineTo(b[0] - nx, b[1] - ny); g.closePath(); g.fill();
      }
    } else if (s.b === "oil") { // Oil Paint: thick opaque body with lighter and darker bristle ridges
      g.strokeStyle = col; g.lineWidth = w * 1.35;
      if (p.length === 1) { g.fillStyle = col; g.beginPath(); g.arc(p[0][0], p[0][1], w * 0.68, 0, TAU); g.fill(); }
      else {
        drwTrace(g, p); g.stroke();
        for (const [o, sh] of [[-0.32, 0.28], [0.05, -0.12], [0.34, -0.3]]) {
          g.strokeStyle = sh > 0 ? drwTint(col, sh) : drwTint(col, sh); g.lineWidth = Math.max(0.6, w * 0.2); g.globalAlpha = 0.55;
          g.beginPath();
          for (let i = 0; i < p.length; i++) {
            const q = p[i], q2 = p[Math.min(p.length - 1, i + 1)], q1 = p[Math.max(0, i - 1)];
            const L = Math.hypot(q2[0] - q1[0], q2[1] - q1[1]) || 1, ox = -(q2[1] - q1[1]) / L * w * 1.35 * o, oy = (q2[0] - q1[0]) / L * w * 1.35 * o;
            if (i) g.lineTo(q[0] + ox, q[1] + oy); else g.moveTo(q[0] + ox, q[1] + oy);
          }
          g.stroke();
        }
      }
    } else if (s.b === "charcoal") { // Charcoal Sketch: grainy, rough, slightly uneven dark strokes
      g.fillStyle = col;
      const grain = (x, y) => {
        g.globalAlpha = 0.16; g.beginPath(); g.arc(x, y, w * 0.55, 0, TAU); g.fill();
        for (let j = 0; j < 6; j++) { const an = rng() * TAU, r = Math.sqrt(rng()) * w * 0.8; g.globalAlpha = 0.25 + rng() * 0.45; g.fillRect(x + Math.cos(an) * r, y + Math.sin(an) * r, 0.5 + rng() * 0.9, 0.4 + rng() * 0.7); }
      };
      grain(p[0][0], p[0][1]);
      for (let i = 1; i < p.length; i++) {
        const a = p[i - 1], b = p[i], d = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.ceil(d / 0.6));
        for (let k = 1; k <= n; k++) grain(a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n);
      }
    }
    g.restore();
  }

  // ---------------------------------------------------------------- LEARN TO DRAW (step-by-step guided lessons, canvas artwork only)
  // Geometry lives in draw-lessons.js. Strokes are drawn to an offscreen white "paper" (the guide is a separate overlay, so the eraser never touches it).
  // 100% on-device: no camera, no photos, no network. Gallery = small canvas drawings in localStorage.
  // ---------------------------------------------------------------- xmas4 Coloring Studio: scanline flood fill (pure on-device pixel math)
  const STU_BRUSH_IDS = { brush: 1, pencil: 1, marker: 1, pastel: 1, glitter: 1, paint: 1, spray: 1, rainbow: 1, neon: 1, stars: 1, pen: 1, watercolor: 1, calligraphy: 1, oil: 1, charcoal: 1, chalk: 1, airbrush: 1, impasto: 1, foil: 1, smudge: 1, splatter: 1, stipple: 1 };
  // can(i): pixel i is fillable and not visited yet; set(i): mark it. Returns the filled box + pixel count.
  function stuScanFill(w, h, sx, sy, can, set) {
    if (!can(sy * w + sx)) return { x0: sx, y0: sy, x1: sx, y1: sy, n: 0 };
    let x0 = sx, x1 = sx, y0 = sy, y1 = sy, n = 0;
    const st = [sx, sy];
    while (st.length) {
      const y = st.pop(), x = st.pop(), row = y * w;
      if (!can(row + x)) continue;
      let l = x, r = x;
      while (l > 0 && can(row + l - 1)) l--;
      while (r < w - 1 && can(row + r + 1)) r++;
      for (let i = l; i <= r; i++) set(row + i);
      n += r - l + 1;
      if (l < x0) x0 = l; if (r > x1) x1 = r; if (y < y0) y0 = y; if (y > y1) y1 = y;
      if (y > 0) stuSpan(st, w, l, r, y - 1, can);
      if (y < h - 1) stuSpan(st, w, l, r, y + 1, can);
    }
    return { x0, y0, x1, y1, n };
  }
  function stuSpan(st, w, l, r, ny, can) { const row = ny * w; let inS = false; for (let i = l; i <= r; i++) { if (can(row + i)) { if (!inS) { st.push(i, ny); inS = true; } } else inS = false; } }
  // Learn to Draw paint bucket: fills the tapped area of the paper up to the drawn lines (color tolerance), then grows 1px
  // under the soft anti-aliased edge of the lines so no white halo is left. Returns the number of pixels filled.
  function stuFillPaper(g, lx, ly, hex, scale, op) {
    const cv = g.canvas, w = cv.width, h = cv.height, sx = clamp(Math.round(lx * scale), 0, w - 1), sy = clamp(Math.round(ly * scale), 0, h - 1);
    const id = g.getImageData(0, 0, w, h), d = id.data, o0 = (sy * w + sx) * 4, r0 = d[o0], g0 = d[o0 + 1], b0 = d[o0 + 2], c = drwRGB(hex);
    if (Math.abs(r0 - c[0]) + Math.abs(g0 - c[1]) + Math.abs(b0 - c[2]) < 8) return 0;
    const N = w * h, m = new Uint8Array(N), TOL = 96;
    const can = (i) => { if (m[i]) return false; const o = i * 4; return Math.abs(d[o] - r0) + Math.abs(d[o + 1] - g0) + Math.abs(d[o + 2] - b0) <= TOL; };
    const bx = stuScanFill(w, h, sx, sy, can, (i) => { m[i] = 1; });
    if (!bx.n) return 0;
    const x0 = Math.max(0, bx.x0 - 1), x1 = Math.min(w - 1, bx.x1 + 1), y0 = Math.max(0, bx.y0 - 1), y1 = Math.min(h - 1, bx.y1 + 1);
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const i = y * w + x; if (m[i]) continue;
      if ((x > 0 && m[i - 1] === 1) || (x < w - 1 && m[i + 1] === 1) || (y > 0 && m[i - w] === 1) || (y < h - 1 && m[i + w] === 1)) m[i] = 2;
    }
    const a = op > 0 && op < 1 ? op : 1, ia = 1 - a;
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { const i = y * w + x; if (!m[i]) continue; const o = i * 4; d[o] = d[o] * ia + c[0] * a; d[o + 1] = d[o + 1] * ia + c[1] * a; d[o + 2] = d[o + 2] * ia + c[2] * a; d[o + 3] = 255; }
    g.putImageData(id, 0, 0, x0, y0, x1 - x0 + 1, y1 - y0 + 1);
    return bx.n;
  }
  // ---------------------------------------------------------------- xmas5: opacity + Stay-Inside-the-Lines compositing, region masks, Art Replay movie
  const stuCanvas = (w, h) => { const c = document.createElement("canvas"); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c; };
  let stuScratch = null;
  function stuSame(a, b) { // sampled pixel compare (replay end state vs live art)
    if (a.width !== b.width || a.height !== b.height) return false;
    const da = a.getContext("2d").getImageData(0, 0, a.width, a.height).data, db = b.getContext("2d").getImageData(0, 0, b.width, b.height).data; let bad = 0, n = 0;
    for (let i = 0; i < da.length; i += 4 * 7) { n++; if (Math.abs(da[i] - db[i]) + Math.abs(da[i + 1] - db[i + 1]) + Math.abs(da[i + 2] - db[i + 2]) > 6) bad++; }
    return bad / n < 0.002;
  }
  // Renders one stroke onto a transparent scratch, clips it to its region mask (Stay-Inside-the-Lines), then lays it down at the stroke opacity.
  function stuComposite(g, s, render) {
    const cv = g.canvas, k = cv.width / 300, M = s.mk;
    let x0, y0, w, h;
    if (M) { x0 = M.x0; y0 = M.y0; w = M.w; h = M.h; }
    else {
      let a = 1e9, b = 1e9, c = -1e9, d = -1e9; for (const q of s.p) { if (q[0] < a) a = q[0]; if (q[0] > c) c = q[0]; if (q[1] < b) b = q[1]; if (q[1] > d) d = q[1]; }
      const pad = (s.w || 4) * 3 + 8; x0 = clamp(Math.floor((a - pad) * k), 0, cv.width - 1); y0 = clamp(Math.floor((b - pad) * k), 0, cv.height - 1);
      w = clamp(Math.ceil((c + pad) * k), 1, cv.width) - x0; h = clamp(Math.ceil((d + pad) * k), 1, cv.height) - y0; if (w < 1 || h < 1) return;
    }
    if (!stuScratch || stuScratch.width < w || stuScratch.height < h) stuScratch = stuCanvas(Math.max(w, stuScratch ? stuScratch.width : 0), Math.max(h, stuScratch ? stuScratch.height : 0));
    const sg = stuScratch.getContext("2d");
    sg.setTransform(1, 0, 0, 1, 0, 0); sg.globalCompositeOperation = "source-over"; sg.globalAlpha = 1; sg.clearRect(0, 0, w, h);
    sg.save(); sg.beginPath(); sg.rect(0, 0, w, h); sg.clip(); sg.setTransform(k, 0, 0, k, -x0, -y0); sg.lineCap = sg.lineJoin = "round";
    render(sg); sg.restore();
    if (M) { sg.setTransform(1, 0, 0, 1, 0, 0); sg.globalCompositeOperation = "destination-in"; sg.drawImage(M.cv, 0, 0); sg.globalCompositeOperation = "source-over"; }
    g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = "source-over"; g.globalAlpha = s.op > 0 && s.op < 1 ? s.op : 1;
    g.drawImage(stuScratch, 0, 0, w, h, x0, y0, w, h); g.restore();
  }
  // Turns a pixel mask (crop box) into an alpha canvas used to clip a locked stroke.
  // Pigment strokes (shared core/pigment.js): Lines-lock mask as a full-page region for the per-stroke coverage mask
  function stuMaskRegion(mk) {
    if (mk.reg) return mk.reg;
    const R = CP_RES, reg = new Uint8Array(R * R), d = mk.cv.getContext("2d").getImageData(0, 0, mk.w, mk.h).data;
    for (let y = 0; y < mk.h; y++) { const yy = y + mk.y0; if (yy < 0 || yy >= R) continue; for (let x = 0; x < mk.w; x++) { const xx = x + mk.x0; if (xx >= 0 && xx < R && d[(y * mk.w + x) * 4 + 3] > 127) reg[yy * R + xx] = 1; } }
    mk.reg = reg; return reg;
  }
  function stuRgb(hex) { const n = parseInt(String(hex).replace("#", ""), 16) || 0; return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }
  const PIG = () => (window.StudioCore && window.StudioCore.Pigment) || null;
  function stuMaskCanvas(m, bw, bh, x0, y0) {
    const cv = stuCanvas(bw, bh), g = cv.getContext("2d"), id = g.createImageData(bw, bh), d = id.data;
    for (let i = 0; i < bw * bh; i++) if (m[i]) { const o = i * 4; d[o] = d[o + 1] = d[o + 2] = 255; d[o + 3] = 255; }
    g.putImageData(id, 0, 0); return { x0, y0, w: bw, h: bh, cv };
  }
  // Art Replay movie: every finished fill / stroke / undo saves a small "after" patch of the art layer (live art is never touched).
  const STU_MV = {
    LIM: 48e6, MAXN: 240,
    reset(md, src) { md.mv = { base: null, steps: [], bytes: 0 }; if (src) { const c = stuCanvas(src.width, src.height); c.getContext("2d").drawImage(src, 0, 0); md.mv.base = c; } },
    rec(md, cv, x, y, w, h, s) {
      if (!cv) return; if (!md.mv) this.reset(md, null);
      x = clamp(Math.floor(x), 0, cv.width - 1); y = clamp(Math.floor(y), 0, cv.height - 1); w = clamp(Math.ceil(w), 1, cv.width - x); h = clamp(Math.ceil(h), 1, cv.height - y);
      const c = stuCanvas(w, h); c.getContext("2d").drawImage(cv, x, y, w, h, 0, 0, w, h);
      const mv = md.mv; mv.steps.push({ x, y, w, h, c, pts: s && s.p && s.p.length > 1 && !s.fill ? s.p.map((q) => [q[0], q[1]]) : null, pw: s && s.w ? s.w : 4 }); mv.bytes += w * h * 4;
      while (mv.steps.length > 1 && (mv.bytes > this.LIM || mv.steps.length > this.MAXN)) {
        const st = mv.steps.shift();
        if (!mv.base) { mv.base = stuCanvas(cv.width, cv.height); const g = mv.base.getContext("2d"); g.fillStyle = "#ffffff"; g.fillRect(0, 0, cv.width, cv.height); }
        mv.base.getContext("2d").drawImage(st.c, st.x, st.y); mv.bytes -= st.w * st.h * 4;
      }
    },
    recAll(md, cv) { if (cv) this.rec(md, cv, 0, 0, cv.width, cv.height, null); },
    recStroke(md, cv, s) {
      if (!cv || !s) return; const k = cv.width / 300;
      if (s.fill || s.sticker) { this.recAll(md, cv); return; }
      let a = 1e9, b = 1e9, c = -1e9, d = -1e9; for (const q of s.p) { if (q[0] < a) a = q[0]; if (q[0] > c) c = q[0]; if (q[1] < b) b = q[1]; if (q[1] > d) d = q[1]; }
      const pad = (s.w || 4) * 3 + 8; this.rec(md, cv, (a - pad) * k, (b - pad) * k, (c - a + pad * 2) * k, (d - b + pad * 2) * k, s);
    },
  };

  const DRW_KEY = "saigesWorld.drawings.v1";
  const DRW_MAX = 48, DRW_UNDO = 12, DRW_PX = 900, DRW_THUMB = 520;
  const DRW_SIZES = [["S", 2.5, 7], ["M", 5, 11], ["L", 9, 17], ["XL", 15, 24]];
  const DRW_BRUSHES = [["brush", "🖌️", "Brush"], ["pencil", "✏️", "Pencil"], ["marker", "🖊️", "Marker"], ["pastel", "🖍️", "Crayon"], ["glitter", "✨", "Glitter"], ["paint", "🎨", "Paint"], ["spray", "💨", "Spray"], ["rainbow", "🌈", "Rainbow"], ["neon", "⚡", "Neon"], ["stars", "⭐", "Stars"], ["pen", "✒️", "Fine Pen"], ["watercolor", "💧", "Watercolor"], ["calligraphy", "🪶", "Calligraphy"], ["oil", "🖌️", "Oil Paint"], ["charcoal", "🪨", "Charcoal"]];
  const DRW_TITLES = ["Sunny Masterpiece", "Star Sketch", "Cozy Creation", "Happy Doodle", "Rainbow Daydream", "Little Wonder", "Bright Idea", "Sweet Scribble"];
  const DRW_MEM_KEY = "saigesWorld.drawMemory.v1";
  const DRW_CLEAR_HTML = "🗑️<span class=\"drw-lbl\"> Clear</span>";
  const DRW_PROG_KEY = "saigesWorld.drawProgress.v1";
  const DRW_PACKS = (window.DrawLessons && window.DrawLessons.PACKS) || [];
  // ---- Wave 1 Phase 2: deterministic badges & stickers (earned only by drawing; stored as IDs/numbers only)
  const DRW_MILE_KEY = "saigesWorld.drawMilestones.v1";
  const DRW_TIERS = { animals: "Starter", treats: "Level Up", magic: "Pro" };
  const drwSvg = (inner) => '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" aria-hidden="true">' + inner + "</svg>";
  const DRW_BADGES = [
    { id: "first-drawing", name: "First Drawing", how: "Finish any lesson or save any drawing", svg: drwSvg('<circle cx="32" cy="32" r="29" fill="#fff4d6" stroke="#f0b429" stroke-width="3"/><path d="M20 44l2-8 18-18 6 6-18 18z" fill="#5b6fd6"/><path d="M40 18l6 6" stroke="#1f2340" stroke-width="2"/><path d="M22 36l6 6" stroke="#fff" stroke-width="2"/>') },
    { id: "free-draw-creator", name: "Free Draw Creator", how: "Save a Free Draw picture to your Art Book", svg: drwSvg('<circle cx="32" cy="32" r="29" fill="#e7f6ef" stroke="#3fae6a" stroke-width="3"/><rect x="16" y="16" width="32" height="32" rx="7" fill="#fff" stroke="#3fae6a" stroke-width="3"/><path d="M22 38c4-10 8 2 16-8" fill="none" stroke="#e5484d" stroke-width="3.5" stroke-linecap="round"/>') },
    { id: "starter-complete", name: "Starter Pack Complete", how: "Finish all 8 Starter lessons", svg: drwSvg('<circle cx="32" cy="32" r="29" fill="#ffe9d6" stroke="#f28c28" stroke-width="3"/><path d="M14 27l3-12 9 8h12l9-8 3 12" fill="#ffb27a"/><ellipse cx="32" cy="36" rx="19" ry="15" fill="#ffb27a"/><circle cx="25" cy="35" r="2.4" fill="#3b3550"/><circle cx="39" cy="35" r="2.4" fill="#3b3550"/><path d="M28 41q4 4 8 0" fill="none" stroke="#3b3550" stroke-width="2" stroke-linecap="round"/>') },
    { id: "levelup-complete", name: "Level Up Pack Complete", how: "Finish all 8 Level Up lessons", svg: drwSvg('<circle cx="32" cy="32" r="29" fill="#ffe6f1" stroke="#e27aa8" stroke-width="3"/><path d="M19 34h26l-4 17H23z" fill="#f2b46b"/><path d="M17 33q2-14 15-14t15 14q-4 5-8 1t-7 2-7-2-8 3z" fill="#ffb3d1"/><circle cx="32" cy="15" r="3.5" fill="#e5484d"/>') },
    { id: "pro-complete", name: "Pro Pack Complete", how: "Finish all 8 Pro lessons", svg: drwSvg('<circle cx="32" cy="32" r="29" fill="#e8edff" stroke="#5b6fd6" stroke-width="3"/><path d="M32 12l5 11 12 1.5-9 8 2.5 12L32 38.5 21.5 44.5 24 32.5l-9-8L27 23z" fill="#f5c518" stroke="#d9a400" stroke-width="2" stroke-linejoin="round"/><path d="M14 50h36" stroke="#5b6fd6" stroke-width="3" stroke-linecap="round"/>') },
    { id: "master-artist", name: "Master Artist", how: "Finish all 32 lessons", svg: drwSvg('<circle cx="32" cy="32" r="29" fill="#fff8dc" stroke="#d9a400" stroke-width="3"/><path d="M14 42l-2-20 11 8 9-14 9 14 11-8-2 20z" fill="#f5c518" stroke="#c9960a" stroke-width="2.5" stroke-linejoin="round"/><circle cx="32" cy="36" r="3" fill="#e5484d"/><circle cx="21" cy="37" r="2.2" fill="#3a86ff"/><circle cx="43" cy="37" r="2.2" fill="#4caf50"/>') },
    { id: "memory-artist", name: "Memory Artist", how: "Finish 3 or more lessons in Memory Mode", svg: drwSvg('<circle cx="32" cy="32" r="29" fill="#fff3cf" stroke="#e0a800" stroke-width="3"/><path d="M32 13a14 14 0 0 0-8 25.5c1.6 1.3 2.3 2.8 2.5 4.5h11c.2-1.7.9-3.2 2.5-4.5A14 14 0 0 0 32 13z" fill="#ffe07a" stroke="#b98a00" stroke-width="2.5" stroke-linejoin="round"/><path d="M27 48h10M29 53h6" stroke="#b98a00" stroke-width="2.5" stroke-linecap="round"/>') },
    { id: "gallery-collector", name: "Gallery Collector", how: "Save 5 or more drawings to your Art Book", svg: drwSvg('<circle cx="32" cy="32" r="29" fill="#eaf3ff" stroke="#3a86ff" stroke-width="3"/><rect x="14" y="20" width="22" height="26" rx="3" fill="#fff" stroke="#3a86ff" stroke-width="2.5" transform="rotate(-8 25 33)"/><rect x="28" y="18" width="22" height="26" rx="3" fill="#fff" stroke="#5b6fd6" stroke-width="2.5" transform="rotate(8 39 31)"/><path d="M34 32l4-4 5 5 3-3" fill="none" stroke="#4caf50" stroke-width="2.5" stroke-linecap="round"/>') }
  ];
  const DRW_BADGE_BY_ID = Object.fromEntries(DRW_BADGES.map((b) => [b.id, b]));

  function drwMk(cls, txt, label) { const b = document.createElement("button"); b.type = "button"; b.className = cls; b.textContent = txt; if (label) b.setAttribute("aria-label", label); return b; }
  const DRW_COLORS = [["Ink", "#1f2340"], ["Slate", "#6b7090"], ["White", "#ffffff"], ["Red", "#e5484d"], ["Orange", "#f28c28"], ["Yellow", "#f5c518"], ["Green", "#4caf50"], ["Teal", "#2e9e8f"],
    ["Blue", "#3a86ff"], ["Indigo", "#5b6fd6"], ["Purple", "#8e5bd6"], ["Pink", "#f2a7c3"], ["Brown", "#8d5a3b"], ["Peach", "#f6d7b0"], ["Sky Blue", "#9ad0f5"], ["Mint", "#b8e0a8"]];
  const drw = {
    L: (window.DrawLessons && window.DrawLessons.list) || [], lesson: null, step: 0, done: false, guide: true,
    color: DRW_COLORS[0][1], size: 1, eraser: false, lineTool: false, linePrev: null, brush: "pencil", pack: "animals", memory: false, memBadges: {}, artSeq: 0, prog: { v: 1, lessons: {} }, cov: [], demo: null, sugStage: -1, starAnim: null, lastStars: 0, fb: 0,
    paper: null, pg: null, base: null, strokes: [], cur: null, pid: null, cleared: null, dirty: false, fill: false, redoSt: [], cw: 0, fillT: 0, vz: 1, vx: 0, vy: 0,
    A: 280, ox: 0, oy: 0, S: 1, t: 0, built: false, armClear: 0, armDel: null, gallery: [], mile: { freeDraw: 0, ids: [] }, galFilter: "all", sticker: null, stickerImgs: {},
    // ---- setup
    initPaper() {
      if (this.paper) return;
      const mk = () => { const c = document.createElement("canvas"); c.width = c.height = DRW_PX; const g = c.getContext("2d"); g.fillStyle = "#fff"; g.fillRect(0, 0, DRW_PX, DRW_PX); return c; };
      this.paper = mk(); this.base = mk(); this.pg = this.paper.getContext("2d"); this.pg.setTransform(DRW_PX / 300, 0, 0, DRW_PX / 300, 0, 0);
      this.pg.lineCap = this.pg.lineJoin = "round";
    },
    buildUI() {
      if (this.built) return; this.built = true;
      const mkBtn = drwMk;
      this.renderLessons();
      const packs = $("drwPacks");
      for (const [id, label] of DRW_PACKS.map((p) => [p.id, p.name])) {
        const b = mkBtn("mini-pill drw-pack", "", label + " lessons"); b.dataset.pack = String(id); b.setAttribute("aria-pressed", "false");
        const nm = document.createElement("span"); nm.className = "drw-pack-name"; nm.textContent = label;
        const pg = document.createElement("span"); pg.className = "drw-pack-prog"; b.append(nm, pg);
        b.addEventListener("click", () => { unlock(); this.pack = id; this.renderLessons(); this.refreshSteps(); Sound.play("pop", { vol: 0.25, rate: 1.2 }); });
        packs.appendChild(b);
      }
      const bdg = document.createElement("span"); bdg.id = "drwBadge"; bdg.className = "drw-badge-total"; packs.appendChild(bdg);
      const cols = $("drwColors");
      for (const [name, hex] of DRW_COLORS) {
        const b = mkBtn("drw-sw", "", name); b.dataset.c = hex; b.style.setProperty("--c", hex); b.setAttribute("aria-pressed", "false");
        b.addEventListener("click", () => { unlock(); this.color = hex; this.eraser = false; this.refreshTools(); Sound.play("pop", { vol: 0.25, rate: 1.2 }); });
        cols.appendChild(b);
      }
      const br = $("drwBrushes");
      for (const [id, em, nm] of DRW_BRUSHES) {
        const b = mkBtn("mini-pill drw-brush", em + " " + nm, nm + " brush"); b.dataset.b = id; b.setAttribute("aria-pressed", "false");
        b.addEventListener("click", () => { unlock(); this.brush = id; this.eraser = false; this.lineTool = false; this.sticker = null; this.fill = false; this.refreshTools(); Sound.play("pop", { vol: 0.25, rate: 1.1 }); });
        br.appendChild(b);
      }
      br.appendChild($("drwEraser"));
      const sz = $("drwSizes");
      DRW_SIZES.forEach(([n, w, px], i) => {
        const b = mkBtn("drw-size", "", "Brush " + n); b.dataset.i = String(i); b.setAttribute("aria-pressed", "false");
        const d = document.createElement("i"); d.style.width = d.style.height = px + "px"; b.appendChild(d);
        b.addEventListener("click", () => { unlock(); this.size = i; this.refreshTools(); Sound.play("pop", { vol: 0.2, rate: 1 + i * 0.1 }); });
        sz.appendChild(b);
      });
      $("drwLine").addEventListener("click", () => { unlock(); this.lineTool = !this.lineTool; if (this.lineTool) { this.eraser = false; this.sticker = null; this.fill = false; this.say("Line tool! Drag to draw a straight line 📏"); } this.refreshTools(); Sound.play("pop", { vol: 0.25, rate: 1.15 }); });
      $("drwEraser").addEventListener("click", () => { unlock(); this.eraser = !this.eraser; if (this.eraser) { this.lineTool = false; this.fill = false; } this.refreshTools(); Sound.play("pop", { vol: 0.25, rate: 0.9 }); });
      $("drwUndo").addEventListener("click", () => { unlock(); this.undo(); });
      $("drwClear").addEventListener("click", () => { unlock(); this.tapClear(); });
      $("drwSave").addEventListener("click", () => { unlock(); this.saveToGallery(); });
      $("drwGalBtn").addEventListener("click", () => { unlock(); this.openGallery(!$("drwGallery").hidden ? false : true); });
      $("drwGalClose").addEventListener("click", () => this.openGallery(false));
      $("drwBadgeBtn").addEventListener("click", () => { unlock(); this.openBadges(true); });
      $("drwBadgesClose").addEventListener("click", () => this.openBadges(false));
      $("drwStickerBtn").addEventListener("click", () => { unlock(); if (this.sticker) { this.sticker = null; this.refreshTools(); this.say("Sticker put away ✏️"); } else this.openStickerTray(true); });
      $("drwStickerClose").addEventListener("click", () => this.openStickerTray(false));
      for (const f of document.querySelectorAll(".drw-galfilter")) f.addEventListener("click", () => { this.galFilter = f.dataset.filter; this.renderGallery(); });
      $("drwBack").addEventListener("click", () => { unlock(); this.go(-1); });
      $("drwNext").addEventListener("click", () => { unlock(); this.go(1); });
      $("drwGuide").addEventListener("click", () => { unlock(); this.guide = !this.guide; this.refreshSteps(); Sound.play("pop", { vol: 0.25, rate: 1 }); });
      $("drwDemo").addEventListener("click", () => { unlock(); this.startDemo(); Sound.play("pop", { vol: 0.25, rate: 1.3 }); });
      $("drwMemory").addEventListener("click", () => { unlock(); this.toggleMemory(); });
    },
    renderLessons() {
      const les = $("drwLessons"); if (!les) return; les.textContent = "";
      const list = this.L.filter((L) => this.pack === "all" || L.pack === this.pack).concat([{ id: "free", name: "Free Draw", emoji: "✏️", pack: 0 }]);
      for (const L of list) {
        const pr = L.id === "free" ? null : this.prog.lessons[L.id], pk = DRW_PACKS.find((p) => p.id === L.pack), mem = L.id !== "free" && !!this.memBadges[L.id];
        const b = drwMk("cbn-tab drw-tab", "", L.name); b.dataset.id = L.id; b.dataset.pack = String(L.pack);
        b.title = L.name + (pk ? " — " + pk.name : "") + (pr ? " · earned " + "⭐".repeat(pr.stars) : "") + (mem ? " · 🏅 Memory Artist" : "");
        const e = document.createElement("span"); e.className = "cbn-tab-emoji"; e.textContent = L.emoji;
        const n = document.createElement("span"); n.className = "cbn-tab-name"; n.textContent = L.name;
        const sub = document.createElement("span"); sub.className = "drw-sub"; sub.textContent = pr ? "★".repeat(pr.stars) : "";
        b.append(e, n); b.appendChild(sub);
        if (pk) { const lv = document.createElement("span"); lv.className = "drw-lv"; lv.textContent = (mem ? "🏅" : "") + (pr ? "★".repeat(pr.stars) : ""); b.appendChild(lv); }
        if (L.isNew) { b.classList.add("is-new"); const nw = document.createElement("span"); nw.className = "drw-new"; nw.textContent = "✨ NEW"; nw.setAttribute("aria-hidden", "true"); b.appendChild(nw); }
        b.addEventListener("click", () => { unlock(); this.pickLesson(L.id); }); les.appendChild(b);
      }
      this.updatePackUI();
    },
    updatePackUI() {
      for (const b of document.querySelectorAll(".drw-pack")) { const on = b.dataset.pack === String(this.pack); b.classList.toggle("active", on); b.setAttribute("aria-pressed", on ? "true" : "false"); }
      const done = this.L.filter((L) => this.prog.lessons[L.id]), stars = done.reduce((a, L) => a + this.prog.lessons[L.id].stars, 0), bd = $("drwBadge");
      if (bd) bd.textContent = "🏅 " + done.length + "/" + this.L.length + (stars ? " · ⭐ " + stars : "");
      for (const b of document.querySelectorAll(".drw-pack")) { const pg = b.querySelector(".drw-pack-prog"); if (pg) { const n = this.packDone(b.dataset.pack), t = this.packSize(b.dataset.pack); pg.textContent = n + " / " + t; b.setAttribute("aria-label", b.querySelector(".drw-pack-name").textContent + ", " + n + " of " + t + " lessons completed"); } }
      for (const p of DRW_PACKS) { const n = this.L.filter((L) => L.pack === p.id && this.prog.lessons[L.id]).length, t = this.L.filter((L) => L.pack === p.id).length, b = document.querySelector('.drw-pack[data-pack="' + p.id + '"]'); if (b) { const pg = b.querySelector(".drw-pack-prog"); if (pg) pg.textContent = n + " / " + t; else b.textContent = p.name + " " + n + "/" + t; } }
      const mb = $("drwMemBadge"); if (mb) mb.hidden = !(this.lesson && this.memBadges[this.lesson]);
    },
    loadProg() {
      let v = null; try { v = JSON.parse(localStorage.getItem(DRW_PROG_KEY) || "null"); } catch (e) {}
      const out = { v: 1, lessons: {} };
      if (v && v.lessons && typeof v.lessons === "object") for (const L of this.L) { const r = v.lessons[L.id]; if (r && isFinite(r.stars)) out.lessons[L.id] = { stars: clamp(Math.round(r.stars), 1, 3), done: 1, runs: Math.max(1, Number(r.runs) | 0), ts: typeof r.ts === "string" ? r.ts.slice(0, 30) : "" }; }
      this.prog = out;
    },
    saveProg() { try { localStorage.setItem(DRW_PROG_KEY, JSON.stringify(this.prog)); } catch (e) {} },
    // ---- lesson / steps
    cur_() { return this.lesson ? window.DrawLessons.byId[this.lesson] : null; },
    loadMem() {
      let v = null; try { v = JSON.parse(localStorage.getItem(DRW_MEM_KEY) || "null"); } catch (e) {}
      const out = {}; if (v && typeof v === "object") for (const L of this.L) if (v[L.id]) out[L.id] = 1;
      this.memBadges = out;
    },
    saveMem() { try { localStorage.setItem(DRW_MEM_KEY, JSON.stringify(this.memBadges)); } catch (e) {} },
    toggleMemory() {
      if (!this.cur_()) return;
      this.memory = !this.memory; this.demo = null;
      if (this.memory) { this.say("Memory Mode! Draw it from memory, no guide 🧠"); } else this.say("Guide is back! 👁️");
      this.refreshSteps(); this.renderLessons(); Sound.play("pop", { vol: 0.25, rate: this.memory ? 1.3 : 1 });
    },
    pickLesson(id) {
      const had = this.dirty && this.strokes.length;
      if (id === (this.lesson || "free") && !this.done) return;
      this.lesson = id === "free" ? null : id; this.step = 0; this.sticker = null; this.done = false; this.cov = []; this.sugStage = -1; this.starAnim = null;
      if (!this.lesson) this.memory = false;
      if (had) { this.clearPaper(); this.say("Fresh paper! Tap ↩ Undo to get your drawing back 💖"); }
      this.refreshSteps(); this.suggest(); this.refreshTools(); this.startDemo(); Sound.play("pop", { vol: 0.35, rate: 1.1 });
    },
    go(d) {
      const L = this.cur_(); if (!L) return;
      const n = L.steps.length;
      if (d > 0) {
        if (this.done) { this.celebrate(false); return; }
        if (this.step >= n - 1) { this.done = true; this.demo = null; this.celebrate(true); }
        else { this.step++; Sound.play("pop", { vol: 0.35, rate: 1.15 + this.step * 0.05 }); }
      } else {
        if (this.done) this.done = false; else if (this.step > 0) this.step--;
        Sound.play("pop", { vol: 0.3, rate: 0.85 });
      }
      this.refreshSteps(); if (!this.done) { this.suggest(); this.startDemo(); }
    },
    // Sketch -> Ink -> Color & Shade: each stage auto-suggests a brush (the learner can always pick another)
    suggest() {
      const L = this.cur_(); if (!L || this.done) return; const st = L.steps[this.step]; if (!st || this.sugStage === st.stage) return;
      this.sugStage = st.stage; this.brush = ["pencil", "marker", "pastel"][st.stage]; this.eraser = false; this.fill = false;
      if (st.stage === 2 && this.color === DRW_COLORS[0][1]) this.color = "#ff8fc7";
      this.refreshTools(); this.say(["Sketch time! Light pencil lines ✏️", "Ink time! Trace it with the marker 🖊️", "Color & Shade! Crayon + a little glitter 🖍️✨"][st.stage]);
    },
    startDemo() {
      const L = this.cur_(); if (!L || this.done) { this.demo = null; return; }
      if (this.memory) { this.demo = null; return; }
      const plan = window.DrawLessons.demoPlan(L, this.step); this.demo = plan.items.length ? { plan, t: -0.3 } : null;
    },
    refreshSteps() {
      const L = this.cur_(), free = !L, n = L ? L.steps.length : 0, st = L && !this.done ? L.steps[this.step] : null;
      for (const b of document.querySelectorAll(".drw-tab")) { const on = b.dataset.id === (this.lesson || "free"); b.classList.toggle("active", on); b.setAttribute("aria-pressed", on ? "true" : "false"); if (on && b.scrollIntoView) { const p = $("drwLessons"); if (p && p.scrollWidth > p.clientWidth) { const x = b.offsetLeft - (p.clientWidth - b.offsetWidth) / 2; p.scrollLeft = Math.max(0, x); } } }
      $("drwStep").textContent = free ? "Free Draw ✏️" : "Step " + (this.done ? n : this.step + 1) + "/" + n;
      $("drwTip").textContent = free ? "Draw anything you can imagine! 🌟" : this.memory && !this.done ? "🧠 Memory Mode: draw it from memory, no guide!" : this.done ? "Amazing! You drew a " + L.name + "! " + "⭐".repeat(this.lastStars || 2) + " Save it to your gallery! 💖" : L.steps[this.step].tip;
      $("drwBack").disabled = free || (!this.done && this.step === 0);
      $("drwNext").disabled = free;
      $("drwNext").textContent = !free && (this.step === n - 1 || this.done) ? "Finish! 🎉" : "Next Step ▶";
      $("drwGuide").disabled = free || this.memory; $("drwGuide").setAttribute("aria-pressed", this.guide && !this.memory ? "true" : "false");
      $("drwGuide").textContent = this.guide && !this.memory ? "👁️ Guide On" : "🙈 Guide Off";
      const mm = $("drwMemory"); mm.disabled = free; mm.setAttribute("aria-pressed", this.memory ? "true" : "false"); mm.classList.toggle("active", this.memory);
      mm.textContent = this.memory ? "🧠 Memory: On" : "🧠 Memory: Off";
      const sr = $("drwStageRow"); sr.hidden = free;
      const cur = free ? -1 : this.done ? 3 : st.stage;
      for (const li of document.querySelectorAll("#drwStages li")) { const k = Number(li.dataset.s); li.classList.toggle("on", k === cur); li.classList.toggle("past", k < cur); if (k === cur) li.setAttribute("aria-current", "step"); else li.removeAttribute("aria-current"); }
      $("drwDemo").disabled = free || this.done || this.memory;
      this.updatePackUI(); STU.refresh();
    },
    refreshTools() {
      const sb = $("drwStickerBtn"); if (sb) { sb.hidden = !!this.lesson; sb.classList.toggle("active", !!this.sticker); sb.textContent = this.sticker ? "🌟 Sticker On" : "🌟 Stickers"; }
      for (const b of document.querySelectorAll(".drw-sw")) { const on = !this.eraser && b.dataset.c === this.color; b.classList.toggle("active", on); b.setAttribute("aria-pressed", on ? "true" : "false"); }
      for (const b of document.querySelectorAll(".drw-size")) { const on = Number(b.dataset.i) === this.size; b.classList.toggle("active", on); b.setAttribute("aria-pressed", on ? "true" : "false"); }
      for (const b of document.querySelectorAll(".drw-brush")) { const on = !this.eraser && b.dataset.b === this.brush; b.classList.toggle("active", on); b.setAttribute("aria-pressed", on ? "true" : "false"); }
      const lb = $("drwLine"); if (lb) { lb.classList.toggle("active", this.lineTool); lb.setAttribute("aria-pressed", this.lineTool ? "true" : "false"); }
      const e = $("drwEraser"); e.classList.toggle("active", this.eraser); e.setAttribute("aria-pressed", this.eraser ? "true" : "false");
      $("drwUndo").disabled = !(this.strokes.length || this.cleared);
      $("drwGalBtn").querySelector(".drw-count").textContent = this.gallery.length ? String(this.gallery.length) : "";
      STU.refresh();
    },
    say(msg) { const h = $("hint"); h.textContent = msg; h.classList.remove("hide"); clearTimeout(this.sayT); this.sayT = setTimeout(() => h.classList.add("hide"), 2400); },
    // ---- paper / strokes
    repaint() {
      const g = this.pg; g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(this.base, 0, 0); g.restore();
      for (const s of this.strokes) this.renderStroke(g, s);
    },
    renderStroke(g, s, raw) {
      if (s.fill) { stuFillPaper(g, s.x, s.y, s.c, g.canvas.width / 300, s.op); return; }
      if (!raw && !s.e && !s.sticker && (s.mk || (s.op > 0 && s.op < 1))) { stuComposite(g, s, (sg) => this.renderStroke(sg, s, true)); return; }
      if (s.sticker) {
        const img = this.stickerImgs[s.sticker];
        if (img && img.complete && img.naturalWidth) g.drawImage(img, s.x - s.size / 2, s.y - s.size / 2, s.size, s.size);
        else this.stickerImg(s.sticker);
        return;
      }
      const p = s.p;
      if (s.ln && p.length && !DRW_FANCY[s.b]) {
        const a = p[0], b = p[p.length - 1];
        g.save(); g.strokeStyle = g.fillStyle = s.c; g.lineWidth = s.w; g.lineCap = "round"; g.lineJoin = "round";
        if (s.b === "pencil") g.globalAlpha = 0.92;
        g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); g.stroke();
        if (s.b === "glitter") { const len = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.round(len / 5)); const rng = cloRng(s.seed | 0); g.fillStyle = "#ffffff"; for (let k = 0; k <= n; k++) { const t = k / n; g.globalAlpha = 0.55 + rng() * 0.4; g.beginPath(); g.arc(a[0] + (b[0] - a[0]) * t + (rng() - 0.5) * s.w * 0.6, a[1] + (b[1] - a[1]) * t + (rng() - 0.5) * s.w * 0.6, 0.5 + rng() * 0.7, 0, TAU); g.fill(); } }
        g.restore();
        return;
      }
      if (s.e) {
        g.strokeStyle = g.fillStyle = "#ffffff"; g.lineWidth = s.w; g.lineCap = "round";
        if (p.length === 1) { g.beginPath(); g.arc(p[0][0], p[0][1], s.w / 2, 0, TAU); g.fill(); return; }
        g.beginPath(); g.moveTo(p[0][0], p[0][1]); for (let i = 1; i < p.length; i++) g.lineTo(p[i][0], p[i][1]); g.stroke(); return;
      }
      if (!s.e && DRW_FANCY[s.b]) { drwFancy(g, s); return; }
      for (let i = 0; i < p.length; i++) cloSeg(g, s, i ? p[i - 1][0] : p[0][0], i ? p[i - 1][1] : p[0][1], p[i][0], p[i][1], i === 0, i, 0);
    },
    clearPaper() {
      // keep one level of "undo clear"
      const keep = document.createElement("canvas"); keep.width = keep.height = DRW_PX; keep.getContext("2d").drawImage(this.paper, 0, 0);
      this.cleared = this.strokes.length ? keep : null;
      this.strokes = []; this.redoSt = []; this.cur = null; this.linePrev = null; this.dirty = false;
      const b = this.base.getContext("2d"); b.fillStyle = "#fff"; b.fillRect(0, 0, DRW_PX, DRW_PX); this.repaint(); this.refreshTools();
    },
    undo() {
      if (this.strokes.length) { this.redoSt.push(this.strokes.pop()); this.repaint(); this.dirty = this.strokes.length > 0; }
      else if (this.cleared) { const b = this.base.getContext("2d"); b.drawImage(this.cleared, 0, 0); this.cleared = null; this.repaint(); this.dirty = true; }
      else return;
      Sound.play("pop", { vol: 0.3, rate: 0.8 }); this.refreshTools();
    },
    // ---- xmas4 studio: Fill tool, redo, size slider, and the studio adapter
    bw() { return this.cw > 0 ? this.cw : DRW_SIZES[this.size][1]; },
    flatten() { if (this.strokes.length > DRW_UNDO) { const old = this.strokes.shift(); const b = this.base.getContext("2d"); b.save(); b.setTransform(DRW_PX / 300, 0, 0, DRW_PX / 300, 0, 0); b.lineCap = b.lineJoin = "round"; this.renderStroke(b, old); b.restore(); } },
    doFill(lx, ly) {
      const op = STU.opv(), n = stuFillPaper(this.pg, lx, ly, this.color, DRW_PX / 300, op);
      if (!n) { this.say("That spot is already this color! 🎨"); return; }
      this.strokes.push({ fill: 1, x: lx, y: ly, c: this.color, op, e: 0, st: this.lesson ? this.step : -1, p: [[lx, ly]] });
      this.redoSt = []; this.dirty = true; this.cleared = null; this.fillT = performance.now(); this.flatten();
      Sound.play("pop", { vol: 0.42, rate: 1.1 }); sparkle(this.ox + lx * this.S, this.oy + ly * this.S, this.color);
      this.refreshTools();
    },
    redo() {
      if (!this.redoSt.length) return;
      this.strokes.push(this.redoSt.pop()); this.dirty = true; this.cleared = null; this.flatten(); this.repaint();
      Sound.play("pop", { vol: 0.3, rate: 1.2 }); this.refreshTools();
    },
    canUndo() { return !!(this.strokes.length || this.cleared); },
    canRedo() { return this.redoSt.length > 0; },
    stuCancel() {
      if (this.linePrev) { this.linePrev = null; this.pid = null; this.fillT = 0; return; }
      if (this.cur) { this.cur = null; this.pid = null; this.repaint(); this.fillT = 0; return; }
      if (this.fillT && performance.now() - this.fillT < 450 && this.strokes.length && this.strokes[this.strokes.length - 1].fill) { this.strokes.pop(); this.repaint(); this.refreshTools(); }
      this.fillT = 0;
    },
    stuTool() { return this.fill ? "fill" : this.eraser ? "eraser" : this.lineTool ? "line" : this.brush; },
    stuSetTool(id) { this.sticker = null; this.fill = id === "fill"; this.eraser = id === "eraser"; this.lineTool = id === "line"; if (STU_BRUSH_IDS[id]) this.brush = id; this.refreshTools(); },
    stuColor() { return this.color; },
    stuSetColor(h) { this.color = String(h).toLowerCase(); if (this.eraser) this.eraser = false; },
    stuWidth() { return this.bw(); },
    stuSetWidth(w) { this.cw = w; },
    stuLabel() { const L = this.cur_(); return L ? L.emoji + " " + L.name : "✏️ Free Draw"; },
    tapClear() {
      const b = $("drwClear");
      if (this.armClear) {
        clearTimeout(this.armClear); this.armClear = 0; b.classList.remove("arm"); b.innerHTML = DRW_CLEAR_HTML;
        this.clearPaper(); Sound.play("pop", { vol: 0.4, rate: 0.7 }); this.say("Fresh paper! ✨"); return;
      }
      b.classList.add("arm"); b.textContent = "Tap again!"; Sound.play("pop", { vol: 0.2, rate: 0.9 });
      this.armClear = setTimeout(() => { this.armClear = 0; b.classList.remove("arm"); b.innerHTML = DRW_CLEAR_HTML; }, 2500);
    },
    toLocal(x, y) { return [(x - this.ox) / this.S, (y - this.oy) / this.S]; },
    down(id, x, y) {
      if (this.pid !== null) return;
      const [lx, ly] = this.toLocal(x, y);
      if (lx < 0 || ly < 0 || lx > 300 || ly > 300) return;
      this.pid = id; this.demo = null;
      if (!this.lesson && this.sticker && this.earnedIds().includes(this.sticker)) { this.stampSticker(lx, ly); this.pid = null; return; }
      if (this.fill && !this.eraser && !this.lineTool) { this.pid = null; this.doFill(lx, ly); return; }
      if (this.lineTool && !this.eraser) {
        this.pid = id; this.demo = null;
        const w = this.bw();
        this.linePrev = { x0: lx, y0: ly, x1: lx, y1: ly, c: this.color, w, b: this.brush, mk: STU.lockOn ? this.maskAt(lx, ly) : null, op: STU.opv() };
        return;
      }
      const w = this.bw() * (this.eraser ? 2 : 1);
      this.cur = { c: this.color, w, e: this.eraser ? 1 : 0, b: this.brush, seed: 1 + ((Math.random() * 2147483000) | 0), st: this.lesson ? this.step : -1, p: [[lx, ly]], raw: [[lx, ly]] };
      if (!this.eraser) { this.cur.op = STU.opv(); if (STU.lockOn) { this.cur.mk = this.maskAt(lx, ly); this.say(this.cur.mk ? "🔒 Staying inside the lines!" : "🔓 Open space: drawing freely"); } }
      this.segPaint(0);
    },
    segPaint(from) {
      const s = this.cur, p = s.p, g = this.pg;
      if (!s.e && (DRW_FANCY[s.b] || s.mk || s.op < 1)) { this.repaint(); this.renderStroke(g, s); return; }
      for (let i = from; i < p.length; i++) {
        const x0 = i ? p[i - 1][0] : p[0][0], y0 = i ? p[i - 1][1] : p[0][1], x1 = p[i][0], y1 = p[i][1];
        if (s.e) { g.strokeStyle = g.fillStyle = "#ffffff"; g.lineWidth = s.w; g.lineCap = "round"; if (i === 0) { g.beginPath(); g.arc(x1, y1, s.w / 2, 0, TAU); g.fill(); } else { g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke(); } }
        else cloSeg(g, s, x0, y0, x1, y1, i === 0, i, 0);
      }
    },
    // gentle snap: within ~5 degrees of flat or upright, the line straightens itself
    snapLine(x0, y0, x1, y1) {
      const dx = x1 - x0, dy = y1 - y0, len = Math.hypot(dx, dy);
      if (len < 4) return [x1, y1];
      const lim = Math.tan(5 * Math.PI / 180);
      if (Math.abs(dy) <= Math.abs(dx) * lim) return [x1, y0];
      if (Math.abs(dx) <= Math.abs(dy) * lim) return [x0, y1];
      return [x1, y1];
    },
    move(id, x, y) {
      if (id === this.pid && this.linePrev) {
        let [lx, ly] = this.toLocal(x, y); lx = clamp(lx, 0, 300); ly = clamp(ly, 0, 300);
        const lp = this.linePrev, [sx, sy] = this.snapLine(lp.x0, lp.y0, lx, ly); lp.x1 = sx; lp.y1 = sy; return;
      }
      if (id !== this.pid || !this.cur) return;
      const s = this.cur, q = s.raw; let [lx, ly] = this.toLocal(x, y);
      lx = clamp(lx, 0, 300); ly = clamp(ly, 0, 300);
      const last = q[q.length - 1]; if (Math.hypot(lx - last[0], ly - last[1]) < 0.7) return;
      q.push([lx, ly]); const n = q.length, from = s.p.length;
      const a = n === 2 ? q[0] : [(q[n - 3][0] + q[n - 2][0]) / 2, (q[n - 3][1] + q[n - 2][1]) / 2], c = q[n - 2], b = [(q[n - 2][0] + q[n - 1][0]) / 2, (q[n - 2][1] + q[n - 1][1]) / 2];
      const len = Math.hypot(c[0] - a[0], c[1] - a[1]) + Math.hypot(b[0] - c[0], b[1] - c[1]), m = Math.max(1, Math.ceil(len / 1.1));
      for (let k = 1; k <= m; k++) { const t = k / m, u = 1 - t; s.p.push([u * u * a[0] + 2 * u * t * c[0] + t * t * b[0], u * u * a[1] + 2 * u * t * c[1] + t * t * b[1]]); }
      this.segPaint(from);
    },
    up(id) {
      if (id !== this.pid) return;
      if (this.linePrev) {
        this.pid = null; const lp = this.linePrev; this.linePrev = null;
        const len = Math.hypot(lp.x1 - lp.x0, lp.y1 - lp.y0);
        const pts = [];
        if (len < 1.5) pts.push([lp.x0, lp.y0], [lp.x0 + 0.01, lp.y0]);
        else { const n = Math.max(2, Math.ceil(len / 1.1)); for (let k = 0; k <= n; k++) pts.push([lp.x0 + (lp.x1 - lp.x0) * k / n, lp.y0 + (lp.y1 - lp.y0) * k / n]); }
        const s = { c: lp.c, w: lp.w, e: 0, b: lp.b, ln: 1, seed: 1 + ((Math.random() * 2147483000) | 0), st: this.lesson ? this.step : -1, p: pts, mk: lp.mk || null, op: lp.op };
        this.strokes.push(s); this.redoSt = []; this.dirty = true; this.cleared = null;
        if (this.strokes.length > DRW_UNDO) { const old = this.strokes.shift(); const b = this.base.getContext("2d"); b.save(); b.setTransform(DRW_PX / 300, 0, 0, DRW_PX / 300, 0, 0); b.lineCap = b.lineJoin = "round"; this.renderStroke(b, old); b.restore(); }
        this.repaint();
        Sound.play("pop", { vol: 0.32, rate: 1.45 });
        this.refreshTools(); this.feedback(s);
        return;
      }
      this.pid = null; const s = this.cur; this.cur = null; if (!s) return;
      const q = s.raw; delete s.raw;
      if (q.length > 1) {
        const e = q[q.length - 1], from = s.p.length, l = s.p[from - 1], m = Math.max(1, Math.ceil(Math.hypot(e[0] - l[0], e[1] - l[1]) / 1.1));
        for (let k = 1; k <= m; k++) s.p.push([l[0] + (e[0] - l[0]) * k / m, l[1] + (e[1] - l[1]) * k / m]);
        this.cur = s; this.segPaint(from); this.cur = null;
      }
      this.strokes.push(s); this.redoSt = []; this.dirty = true; this.cleared = null;
      if (this.strokes.length > DRW_UNDO) { const old = this.strokes.shift(); const b = this.base.getContext("2d"); b.save(); b.setTransform(DRW_PX / 300, 0, 0, DRW_PX / 300, 0, 0); b.lineCap = b.lineJoin = "round"; this.renderStroke(b, old); b.restore(); }
      this.refreshTools(); this.feedback(s);
    },
    // gentle, never-punitive check: how much of this step's guide path is near the learner's strokes?
    cover(step) {
      const L = this.cur_(); if (!L) return 0;
      const tg = window.DrawLessons.stepTargets(L, step); if (!tg.length) return 0;
      const ss = this.strokes.filter((s) => s.st === step && !s.e), tol2 = 17 * 17; let hit = 0;
      for (const t of tg) { let ok = false; for (const s of ss) { for (const q of s.p) { const dx = q[0] - t[0], dy = q[1] - t[1]; if (dx * dx + dy * dy <= tol2) { ok = true; break; } } if (ok) break; } if (ok) hit++; }
      return hit / tg.length;
    },
    feedback(s) {
      const L = this.cur_(); if (!L || s.e || this.done || s.st !== this.step || s.p.length < 3) return;
      const st = L.steps[this.step]; if (!st) return;
      const at = (q) => [this.ox + q[0] * this.S, this.oy + q[1] * this.S], mid = at(s.p[(s.p.length / 2) | 0]);
      if (st.shade) { this.cov[this.step] = 1; this.say(["Beautiful colors! 🌈", "So pretty! 💖", "Ooh, so shiny! ✨"][(this.fb = (this.fb || 0) + 1) % 3]); sparkle(mid[0], mid[1], "#ffd84d"); return; }
      const cv = this.cover(this.step); this.cov[this.step] = Math.max(this.cov[this.step] || 0, cv);
      if (cv >= 0.6) { this.say("Great shape! 💖"); sparkle(mid[0], mid[1], "#ff8fc7"); sparkle(mid[0] + 12, mid[1] - 10, "#ffd84d"); Sound.play("pop", { vol: 0.3, rate: 1.6 }); }
      else if (cv >= 0.3) { this.say("Smooth lines! ✨"); sparkle(mid[0], mid[1], "#c3a6ff"); }
      else this.say("Nice try — you're doing great! 🌈");
    },
    finish() {
      const L = this.cur_(); if (!L) return;
      const n = L.steps.length - 1; let sum = 0; for (let i = 0; i < n; i++) sum += this.cov[i] || 0;
      const stars = n && sum / n >= 0.4 ? 3 : 2; this.lastStars = stars;
      const prev = this.prog.lessons[L.id];
      this.prog.lessons[L.id] = { stars: Math.max(prev ? prev.stars : 0, stars), done: 1, runs: (prev ? prev.runs : 0) + 1, ts: new Date().toISOString() };
      this.saveProg();
      if (this.memory && !this.memBadges[L.id]) { this.memBadges[L.id] = 1; this.saveMem(); this.say("🏅 Memory Artist badge earned!"); }
      this.renderLessons(); this.starAnim = { t: 0, n: stars };
      this.checkMilestones(true);
    },
    // ---- celebration
    celebrate(fresh) {
      if (fresh !== false) this.finish();
      this.refreshSteps();
      for (let k = 0; k < 6; k++) setTimeout(() => { if (mode === "draw") { burst(rand(W * 0.12, W * 0.88), rand(H * 0.08, H * 0.5), 26, CONFETTI, { sp0: 120, sp1: 380, max: 1.6, size: 10, up: 220, g: 380 }); for (let j = 0; j < 5; j++) sparkle(rand(W * 0.1, W * 0.9), rand(H * 0.1, H * 0.7), j % 2 ? "#fff7c2" : "#ff8fc7"); } }, k * 400);
      this.say("You did it! 🎉✨");
      if (!Sound.ac || !Sound.enabled) return;
      const ac = Sound.ac, t0 = ac.currentTime + 0.03;
      [[523.25, 0, 0.16], [659.25, 0.13, 0.16], [783.99, 0.26, 0.16], [1046.5, 0.4, 0.3], [783.99, 0.64, 0.14], [1046.5, 0.76, 0.14], [1318.5, 0.9, 0.55]].forEach(([f, dt, len]) => {
        const o = ac.createOscillator(), gn = ac.createGain(); o.type = "triangle"; o.frequency.value = f;
        gn.gain.setValueAtTime(0.0001, t0 + dt); gn.gain.exponentialRampToValueAtTime(0.32, t0 + dt + 0.02); gn.gain.exponentialRampToValueAtTime(0.0001, t0 + dt + len + 0.25);
        o.connect(gn); gn.connect(Sound.master); o.start(t0 + dt); o.stop(t0 + dt + len + 0.3);
      });
      Sound.chime(t0 + 0.9); Sound.chime(t0 + 1.05);
    },
    // ---- gallery (localStorage, canvas artwork only)
    loadGallery() {
      try { const v = JSON.parse(localStorage.getItem(DRW_KEY) || "null"); this.gallery = v && Array.isArray(v.items) ? v.items.filter((i) => i && typeof i.img === "string" && i.img.startsWith("data:image/")).slice(-DRW_MAX) : []; } catch (e) { this.gallery = []; }
    },
    persistGallery() {
      for (let tries = 0; tries < DRW_MAX + 1; tries++) {
        try { localStorage.setItem(DRW_KEY, JSON.stringify({ v: 1, items: this.gallery })); return true; } catch (e) { if (this.gallery.length <= 1) return false; this.gallery.shift(); }
      }
      return false;
    },
    thumbURL() {
      const c = document.createElement("canvas"); c.width = c.height = DRW_THUMB; const g = c.getContext("2d");
      g.fillStyle = "#fff"; g.fillRect(0, 0, DRW_THUMB, DRW_THUMB); g.drawImage(this.paper, 0, 0, DRW_THUMB, DRW_THUMB);
      const u = c.toDataURL("image/jpeg", 0.86); c.width = c.height = 0; return u;
    },
    saveToGallery() {
      if (!this.strokes.length && !this.dirty) { this.say("Draw something first! ✏️"); return; }
      const L = this.cur_();
      const title = DRW_TITLES[(this.gallery.length + (this.artSeq++)) % DRW_TITLES.length];
      if (!L) { this.mile.freeDraw = 1; this.saveMile(); }
      this.gallery.push({ id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6), title, lesson: L ? L.name : "Free Draw", emoji: L ? L.emoji : "✏️", ts: new Date().toISOString(), img: this.thumbURL() });
      while (this.gallery.length > DRW_MAX) this.gallery.shift();
      const ok = this.persistGallery(); this.dirty = false; this.refreshTools(); this.renderGallery();
      this.say(ok ? "Saved to your Art Book! 📖💖" : "Oops, no room to save 💭");
      if (ok) this.checkMilestones(true);
      if (ok) { burst(W / 2, H * 0.4, 22, CONFETTI, { sp0: 100, sp1: 300, max: 1.2, size: 9, up: 160, g: 360 }); if (Sound.ac && Sound.enabled) Sound.chime(Sound.ac.currentTime + 0.02); }
    },
    openGallery(open) { $("drwGallery").hidden = !open; if (open) this.renderGallery(); },
    isFreeItem(it) { return !it.lesson || it.lesson === "Free Draw"; },
    renderGallery() {
      const grid = $("drwGrid"); grid.textContent = ""; this.armDel = null;
      $("drwGalTitle").textContent = "📖 My Art Book (" + this.gallery.length + "/" + DRW_MAX + ")";
      for (const f of document.querySelectorAll(".drw-galfilter")) { const on = f.dataset.filter === this.galFilter; f.classList.toggle("active", on); f.setAttribute("aria-pressed", on ? "true" : "false"); }
      const nFree = this.gallery.filter((it) => this.isFreeItem(it)).length, nb = this.earnedIds().length;
      $("drwGalSummary").textContent = (this.gallery.length - nFree) + " lesson · " + nFree + " Free Draw · 🏅 " + nb + "/" + DRW_BADGES.length + " badges";
      const shown = this.gallery.filter((it) => this.galFilter === "all" || (this.galFilter === "free" ? this.isFreeItem(it) : !this.isFreeItem(it)));
      if (!this.gallery.length) { const p = document.createElement("p"); p.className = "drw-empty"; p.textContent = "No drawings yet. Tap 💾 Save to keep one in your Art Book! ✨"; grid.appendChild(p); return; }
      if (!shown.length) { const p = document.createElement("p"); p.className = "drw-empty"; p.textContent = this.galFilter === "free" ? "No Free Draw pictures here yet ✏️" : "No lesson drawings here yet ✏️"; grid.appendChild(p); return; }
      for (const it of shown.slice().reverse()) {
        const w = document.createElement("div"); w.className = "drw-item";
        const b = document.createElement("button"); b.type = "button"; b.className = "drw-open"; b.setAttribute("aria-label", "Open " + it.lesson + " drawing");
        const im = document.createElement("img"); im.alt = it.lesson; im.src = it.img; im.width = 120; im.height = 120;
        const cap = document.createElement("span"); const d = new Date(it.ts); cap.textContent = (it.title ? it.title + " · " : "") + (it.emoji || "") + " " + it.lesson;
        b.append(im, cap); b.addEventListener("click", () => { unlock(); this.loadItem(it); });
        const x = document.createElement("button"); x.type = "button"; x.className = "drw-del"; x.textContent = "✕"; x.setAttribute("aria-label", "Delete drawing");
        x.addEventListener("click", (e) => {
          e.stopPropagation();
          if (this.armDel !== it.id) { if (this.armDel) { const o = grid.querySelector(".drw-del.arm"); if (o) { o.classList.remove("arm"); o.textContent = "✕"; } } this.armDel = it.id; x.classList.add("arm"); x.textContent = "Delete?"; return; }
          this.gallery = this.gallery.filter((g) => g.id !== it.id); this.persistGallery(); this.refreshTools(); this.renderGallery();
        });
        w.append(b, x); grid.appendChild(w);
      }
    },
    loadItem(it) {
      const img = new Image();
      img.onload = () => {
        this.clearPaper(); const b = this.base.getContext("2d"); b.drawImage(img, 0, 0, DRW_PX, DRW_PX); this.repaint(); this.cleared = null; this.dirty = false; STU_MV.reset(this, this.paper);
        this.openGallery(false); this.refreshTools(); this.say("Loaded " + it.lesson + "! 🎨");
      };
      img.src = it.img;
    },
    // ---- lifecycle
    enter() {
      this.initPaper(); this.loadProg(); this.loadMem(); this.loadMile(); this.buildUI(); this.renderLessons(); this.loadGallery(); this.layout(); this.refreshSteps(); this.refreshTools(); this.checkMilestones(false);
      if (!this.lesson && !this.entered) { this.entered = true; this.lesson = "cat"; this.refreshSteps(); this.suggest(); }
      this.startDemo();
    },
    leave() { this.pid = null; this.cur = null; this.linePrev = null; this.demo = null; this.openGallery(false); },
    layout() { STU.fit(this); },
    resize() { this.layout(); },
    update(dt) { this.t += dt; STU.rtick(this, dt); if (this.demo) { this.demo.t += dt; if (this.demo.t > this.demo.plan.total + 0.7) this.demo = null; } if (this.starAnim) { this.starAnim.t += dt; if (this.starAnim.t > 4) this.starAnim = null; } },
    draw(c) {
      c.fillStyle = "#1a1d26"; c.fillRect(0, 0, W, H);
      if (!this.paper) return;
      const r = 14, x = this.ox, y = this.oy, A = this.A;
      c.save();
      c.shadowColor = "rgba(0,0,0,0.5)"; c.shadowBlur = 14; c.shadowOffsetY = 4; c.fillStyle = "#fff";
      c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + A, y, x + A, y + A, r); c.arcTo(x + A, y + A, x, y + A, r); c.arcTo(x, y + A, x, y, r); c.arcTo(x, y, x + A, y, r); c.closePath(); c.fill();
      c.shadowColor = "transparent"; c.clip();
      c.drawImage(this.rpl || this.paper, x, y, A, A);
      if (this.linePrev) this.paintLinePreview(c);
      const L = this.cur_();
      if (L) { c.save(); c.translate(x, y); c.scale(this.S, this.S); if (this.guide && !this.memory) window.DrawLessons.paintGuide(c, L, this.done ? L.steps.length : this.step, this.t); if (this.demo && !this.done && !this.memory) window.DrawLessons.demoPaint(c, this.demo.plan, Math.max(0, this.demo.t)); c.restore(); }
      if (this.starAnim) this.paintStars(c);
      c.restore();
    },
    paintLinePreview(c) {
      const lp = this.linePrev;
      c.save(); c.translate(this.ox, this.oy); c.scale(this.S, this.S);
      c.lineCap = "round"; c.globalAlpha = 0.9; c.strokeStyle = lp.c; c.lineWidth = lp.w;
      c.beginPath(); c.moveTo(lp.x0, lp.y0); c.lineTo(lp.x1, lp.y1); c.stroke();
      const r = Math.max(lp.w * 0.9, 4.5) / Math.max(this.S, 0.3);
      for (const [ax, ay] of [[lp.x0, lp.y0], [lp.x1, lp.y1]]) {
        c.globalAlpha = 0.95; c.fillStyle = "#ffffff"; c.beginPath(); c.arc(ax, ay, r, 0, TAU); c.fill();
        c.strokeStyle = lp.c; c.lineWidth = 1.8 / Math.max(this.S, 0.3); c.beginPath(); c.arc(ax, ay, r, 0, TAU); c.stroke();
        c.fillStyle = lp.c; c.beginPath(); c.arc(ax, ay, r * 0.38, 0, TAU); c.fill();
      }
      c.restore();
    },
    paintStars(c) {
      const a = this.starAnim, A = this.A, r = A * 0.085, fade = clamp((4 - a.t) / 0.6, 0, 1);
      c.save(); c.lineJoin = "round";
      for (let i = 0; i < 3; i++) {
        const k = clamp(a.t * 2.2 - i * 0.35, 0, 1); if (k <= 0) continue;
        const sc = 1 + 2.7 * Math.pow(k - 1, 3) + 1.7 * Math.pow(k - 1, 2), x = this.ox + A * (0.5 + (i - 1) * 0.24), y = this.oy + A * (i === 1 ? 0.13 : 0.16);
        c.globalAlpha = fade; star5(c, x, y, r * sc, -Math.PI / 2 + Math.sin(a.t * 3 + i) * 0.08);
        if (i < a.n) { c.fillStyle = "#ffd23f"; c.strokeStyle = "#e0a000"; c.lineWidth = 3.5; c.fill(); c.stroke(); } else { c.fillStyle = "rgba(255,255,255,0.7)"; c.strokeStyle = "#d9c8e8"; c.lineWidth = 2.5; c.setLineDash([5, 4]); c.fill(); c.stroke(); c.setLineDash([]); }
      }
      c.restore();
    },
    // ---- Wave 1 Phase 2 badges & stickers
    packSize(pid) { return this.L.filter((L) => L.pack === pid).length; },
    packDone(pid) { return this.L.filter((L) => L.pack === pid && this.prog.lessons[L.id] && this.prog.lessons[L.id].done).length; },
    loadMile() {
      try { const v = JSON.parse(localStorage.getItem(DRW_MILE_KEY) || "null"); this.mile = { freeDraw: v && v.freeDraw ? 1 : 0, ids: v && Array.isArray(v.ids) ? v.ids.filter((x) => DRW_BADGE_BY_ID[x]) : [] }; } catch (e) { this.mile = { freeDraw: 0, ids: [] }; }
    },
    saveMile() { try { localStorage.setItem(DRW_MILE_KEY, JSON.stringify({ v: 1, freeDraw: this.mile.freeDraw ? 1 : 0, ids: this.mile.ids })); } catch (e) {} },
    qualifies(id) {
      const doneIds = this.L.filter((L) => this.prog.lessons[L.id] && this.prog.lessons[L.id].done);
      const memN = this.L.filter((L) => this.memBadges[L.id]).length;
      if (id === "first-drawing") return doneIds.length >= 1 || this.gallery.length >= 1;
      if (id === "free-draw-creator") return !!this.mile.freeDraw || this.gallery.some((it) => this.isFreeItem(it));
      if (id === "starter-complete") return this.packDone("animals") >= this.packSize("animals");
      if (id === "levelup-complete") return this.packDone("treats") >= this.packSize("treats");
      if (id === "pro-complete") return this.packDone("magic") >= this.packSize("magic");
      if (id === "master-artist") return doneIds.length >= this.L.length;
      if (id === "memory-artist") return memN >= 3;
      if (id === "gallery-collector") return this.gallery.length >= 5;
      return false;
    },
    earnedIds() {
      let changed = false;
      for (const b of DRW_BADGES) if (!this.mile.ids.includes(b.id) && this.qualifies(b.id)) { this.mile.ids.push(b.id); changed = true; }
      if (changed) this.saveMile();
      return this.mile.ids.slice();
    },
    checkMilestones(announce) {
      const before = this.mile.ids.length, now = this.earnedIds();
      const btn = $("drwBadgeBtn"); if (btn) btn.textContent = "🏅 Badges " + now.length + "/" + DRW_BADGES.length;
      if (announce && now.length > before) { const b = DRW_BADGE_BY_ID[now[now.length - 1]]; setTimeout(() => { if (mode === "draw") this.say("🏅 New badge: " + b.name + "! Sticker unlocked 🌟"); }, 1200); }
    },
    openBadges(open) {
      $("drwBadges").hidden = !open; if (!open) return;
      const got = this.earnedIds(), grid = $("drwBadgeGrid"); grid.textContent = "";
      $("drwBadgeSummary").textContent = "🏅 " + got.length + " of " + DRW_BADGES.length + " badges earned · 🌟 " + got.length + " of " + DRW_BADGES.length + " stickers unlocked";
      for (const b of DRW_BADGES) {
        const on = got.includes(b.id);
        const c = document.createElement("div"); c.className = "drw-badgecard " + (on ? "earned" : "locked"); c.dataset.badge = b.id; c.dataset.earned = on ? "1" : "0";
        const ic = document.createElement("div"); ic.className = "drw-badgeic"; ic.innerHTML = b.svg;
        const nm = document.createElement("div"); nm.className = "drw-badgename"; nm.textContent = b.name;
        const how = document.createElement("div"); how.className = "drw-badgehow"; how.textContent = b.how;
        const st = document.createElement("div"); st.className = "drw-badgestate"; st.textContent = on ? "⭐ Earned" : "🔒 Locked";
        c.append(ic, nm, how, st); grid.appendChild(c);
      }
    },
    openStickerTray(open) {
      $("drwStickerTray").hidden = !open; if (!open) return;
      const got = this.earnedIds(), grid = $("drwStickerGrid"); grid.textContent = "";
      $("drwStickerNote").textContent = got.length ? "Tap a sticker, then tap your picture to place it. ↩️ Undo removes the last sticker." : "Earn badges by drawing to unlock stickers! 🌟";
      for (const b of DRW_BADGES) {
        const on = got.includes(b.id);
        const btn = drwMk("drw-stickerbtn" + (on ? "" : " locked"), "", on ? b.name + " sticker" : b.name + " (locked)"); btn.dataset.sticker = b.id; btn.disabled = !on;
        const ic = document.createElement("span"); ic.className = "drw-badgeic"; ic.innerHTML = b.svg;
        const nm = document.createElement("span"); nm.className = "drw-badgehow"; nm.textContent = on ? b.name : "🔒 Locked";
        btn.append(ic, nm);
        btn.addEventListener("click", () => { this.sticker = b.id; this.openStickerTray(false); this.refreshTools(); this.say("🌟 Tap your picture to place the " + b.name + " sticker!"); });
        grid.appendChild(btn);
      }
    },
    stickerImg(id) {
      if (this.stickerImgs[id]) return this.stickerImgs[id];
      const img = new Image(); this.stickerImgs[id] = img;
      img.onload = () => { if (this.paper) this.repaint(); };
      img.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(DRW_BADGE_BY_ID[id].svg);
      return img;
    },
    // xmas5 Stay-Inside-the-Lines: the closed shape under the finger (same detector as the paint bucket). Open/unbounded area -> null (draw freely).
    maskAt(lx, ly) {
      const w = DRW_PX, sx = clamp(Math.round(lx * w / 300), 0, w - 1), sy = clamp(Math.round(ly * w / 300), 0, w - 1);
      const d = this.pg.getImageData(0, 0, w, w).data, o0 = (sy * w + sx) * 4, r0 = d[o0], g0 = d[o0 + 1], b0 = d[o0 + 2], m = new Uint8Array(w * w), TOL = 96;
      const can = (i) => { if (m[i]) return false; const o = i * 4; return Math.abs(d[o] - r0) + Math.abs(d[o + 1] - g0) + Math.abs(d[o + 2] - b0) <= TOL; };
      const bx = stuScanFill(w, w, sx, sy, can, (i) => { m[i] = 1; });
      if (bx.n < 30 || bx.x0 <= 0 || bx.y0 <= 0 || bx.x1 >= w - 1 || bx.y1 >= w - 1) return null;
      const x0 = Math.max(0, bx.x0 - 2), y0 = Math.max(0, bx.y0 - 2), x1 = Math.min(w - 1, bx.x1 + 2), y1 = Math.min(w - 1, bx.y1 + 2), bw = x1 - x0 + 1, bh = y1 - y0 + 1, mm = new Uint8Array(bw * bh);
      for (let y = 0; y < bh; y++) for (let x = 0; x < bw; x++) if (m[(y + y0) * w + x + x0]) mm[y * bw + x] = 1;
      for (let y = 0; y < bh; y++) for (let x = 0; x < bw; x++) { const k = y * bw + x; if (mm[k]) continue; if ((x > 0 && mm[k - 1] === 1) || (x < bw - 1 && mm[k + 1] === 1) || (y > 0 && mm[k - bw] === 1) || (y < bh - 1 && mm[k + bw] === 1)) mm[k] = 2; }
      return stuMaskCanvas(mm, bw, bh, x0, y0);
    },
    stampSticker(lx, ly) {
      const id = this.sticker; if (!id) return;
      this.strokes.push({ sticker: id, x: lx, y: ly, size: 75, p: [[lx, ly]], e: 0 });
      this.redoSt = []; if (this.strokes.length > 400) this.strokes.shift();
      this.dirty = true; this.stickerImg(id); this.repaint(); this.refreshTools();
      Sound.play("pop", { vol: 0.3, rate: 1.4 });
    },
    // clean artwork on a framed card for the 📸 Share picture (no guide, no camera)
    snapshotCanvas() {
      const out = document.createElement("canvas"); out.width = 1000; out.height = 1140; const g = out.getContext("2d");
      const L = this.cur_(), title = (L ? L.emoji + " " + L.name + (this.memory ? " · 🏅 Memory" : "") : "✏️ My Drawing");
      g.shadowColor = "rgba(160,100,160,0.3)"; g.shadowBlur = 24; g.shadowOffsetY = 6; g.fillStyle = "#fffafd";
      g.beginPath(); g.moveTo(60, 30); g.arcTo(970, 30, 970, 1110, 44); g.arcTo(970, 1110, 30, 1110, 44); g.arcTo(30, 1110, 30, 30, 44); g.arcTo(30, 30, 970, 30, 44); g.closePath(); g.fill();
      g.shadowColor = "transparent"; g.fillStyle = "#6a3d78"; g.font = "800 56px -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Arial, sans-serif"; g.textAlign = "center"; g.textBaseline = "middle";
      g.fillText(title, 500, 100);
      g.fillStyle = "#fff"; g.strokeStyle = "#e3b8d8"; g.lineWidth = 6; g.fillRect(80, 156, 840, 840); g.drawImage(this.paper, 80, 156, 840, 840); g.strokeRect(80, 156, 840, 840);
      out.__shareScale = out.width / 420;
      return out;
    }
  };

  // ---------------------------------------------------------------- mode manager

  // ---------------------------------------------------------------- visual tutorials (arrow + ring + short callout; Tips On/Off in localStorage)
  (function () {
    const Tut = window.Tutorials; if (!Tut) return;
    const cr = (lx, ly, lw, lh) => { const r = canvas.getBoundingClientRect(); return { x: r.left + lx, y: r.top + ly, w: lw, h: lh }; };
    Tut.register("draw", {
      steps: () => [
        { before() { const L = drw.cur_(); if (((!L && !drw.entered) || drw.done) && !(drw.dirty && drw.strokes.length) && drw.L[0]) drw.pickLesson(drw.L[0].id); else if (!drw.done && (L || drw.entered)) drw.startDemo(); },
          target() { const L = drw.cur_(), pl = L && !drw.done && window.DrawLessons.demoPlan(L, drw.step), p = pl && pl.items[0] && pl.items[0].p[0];
            if (!p) return cr(drw.ox + drw.A * 0.4, drw.oy + drw.A * 0.4, 56, 56);
            return cr(drw.ox + p[0] * drw.S - 28, drw.oy + p[1] * drw.S - 28, 56, 56); }, round: true, text: "Watch the pencil start!" },
        { target: () => cr(drw.ox, drw.oy, drw.A, drw.A), text: "Trace the dotted line!" },
        { target: () => (document.body.classList.contains("stu") ? $("drwStep") : $("drwStages")), text: "Sketch, Ink, then Color!" },
        { target: () => $("drwDemo"), text: "Replay the pencil demo!" },
      ],
    });
    Tut.register("color", {
      steps: () => [
        { before() { if (cbn.style !== "paint") cbn.setStyle("paint"); }, target: () => $("cbnLines"), text: "Auto-stays inside the lines!" },
        { target: () => $("cbnFree"), text: "Pick any bright color!" },
        { target: () => $("cbnBrushes"), text: "Paint or tap-fill!" },
        { target: () => cr(cbn.ox, cbn.oy, 300 * cbn.S, 300 * cbn.S), text: "Swipe freely — no mess!" },
      ],
    });
    Tut.register("clothing", {
      begin(ctx) { ctx.tab = clo.tab; },
      end(ctx) { if (ctx.tab && clo.tab !== ctx.tab) { clo.tab = ctx.tab; clo.renderUI(); } },
      steps: () => [
        { before() { if (clo.tab !== "draw") { clo.tab = "draw"; clo.renderUI(); } }, target: () => document.querySelector('#cloTabs [data-tab="draw"]'), text: "Draw on your outfit!" },
        { before() { if (clo.tab !== "draw") { clo.tab = "draw"; clo.renderUI(); } }, target: () => $("cloMirror"), text: "Mirror draws both sides!" },
        { before() { if (clo.tab !== "draw") { clo.tab = "draw"; clo.renderUI(); } }, target: () => document.querySelector("#cloOpts .clo-r-brush"), text: "Try Glitter & Trim!" },
        { before() { if (clo.tab !== "closet") { clo.tab = "closet"; clo.renderUI(); } }, target: () => $("cloSave"), text: "Save to your closet!" },
      ],
    });
  })();


  // ---------------------------------------------------------------- Squishy Touch toys: Jelly Cubes + Calm Sand & Pebbles (w1p4)
  // New sensory toys for play-testing. All sounds route through Sound.master -> limiter -> destination.
  const STW = (() => {
    const calmMQ = window.matchMedia ? window.matchMedia("(prefers-reduced-motion: reduce)") : null;
    const motion = () => (calmMQ && calmMQ.matches ? 0.45 : 1);
    const calm = () => !!(calmMQ && calmMQ.matches);
    const hx = (h) => { h = h.replace("#", ""); return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)]; };
    const rgba = (h, a) => { const c = hx(h); return "rgba(" + c[0] + "," + c[1] + "," + c[2] + "," + a + ")"; };
    const mix = (h1, h2, t) => { const a = hx(h1), b = hx(h2); let o = "#"; for (let i = 0; i < 3; i++) { const v = Math.round(a[i] + (b[i] - a[i]) * t).toString(16); o += v.length < 2 ? "0" + v : v; } return o; };
    const rrect = (c, x, y, w, h, r) => { c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath(); };
    const rng = (seed) => { let t = seed >>> 0; return () => { t = (t + 0x6D2B79F5) >>> 0; let r = Math.imul(t ^ (t >>> 15), 1 | t); r ^= r + Math.imul(r ^ (r >>> 7), 61 | r); return ((r ^ (r >>> 14)) >>> 0) / 4294967296; }; };

    // synthesized ASMR, always connected into the existing master gain (which feeds the limiter)
    let noiseBuf = null;
    const lastAt = {};
    function noise(ac) {
      if (noiseBuf) return noiseBuf;
      const len = Math.floor(ac.sampleRate);
      noiseBuf = ac.createBuffer(1, len, ac.sampleRate);
      const d = noiseBuf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      return noiseBuf;
    }
    function tone(ac, t, f0, f1, dur, peak) {
      const o = ac.createOscillator(), g = ac.createGain();
      o.type = "sine"; o.frequency.setValueAtTime(f0, t); if (f1) o.frequency.exponentialRampToValueAtTime(f1, t + dur);
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g); g.connect(Sound.master); o.start(t); o.stop(t + dur + 0.05);
    }
    function brush(ac, t, f0, f1, dur, peak) {
      const s = ac.createBufferSource(); s.buffer = noise(ac);
      const flt = ac.createBiquadFilter(); flt.type = "bandpass"; flt.frequency.setValueAtTime(f0, t); flt.frequency.exponentialRampToValueAtTime(f1, t + dur); flt.Q.value = 0.8;
      const g = ac.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + 0.05); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      s.connect(flt); flt.connect(g); g.connect(Sound.master); s.start(t, Math.random() * 0.4); s.stop(t + dur + 0.02);
    }
    function sfx(kind, rate) {
      if (!Sound.enabled) return;
      Sound.init();
      const ac = Sound.ac; if (!ac || !Sound.master) return;
      const now = ac.currentTime, gap = kind === "sand" ? 0.16 : 0.07;
      if (lastAt[kind] && now - lastAt[kind] < gap) return;
      lastAt[kind] = now;
      const t = now + 0.01, k = rate || 1;
      if (kind === "jelly") { tone(ac, t, 620 * k, 520 * k, 0.42, 0.2); tone(ac, t, 1240 * k, 1180 * k, 0.3, 0.07); }
      else if (kind === "chime") { tone(ac, t, 1046 * k, 0, 0.5, 0.16); tone(ac, t + 0.09, 1568 * k, 0, 0.5, 0.11); }
      else if (kind === "sand") brush(ac, t, 1400 * k, 2600 * k, 0.22, 0.12);
      else if (kind === "pebble") { tone(ac, t, 780 * k, 420 * k, 0.07, 0.26); }
      sfx.plays = (sfx.plays || 0) + 1; sfx.last = kind;
    }

    // ---------------- Jelly Cubes
    const THEMES = [
      { id: "berry", name: "Berry", emoji: "🍓", cols: ["#f58fb8", "#e57aa8", "#f7a8c8"], bg0: "#fff5fa", bg1: "#fde6f1" },
      { id: "citrus", name: "Citrus", emoji: "🍊", cols: ["#ffc861", "#ffa94d", "#ffe08a"], bg0: "#fffbef", bg1: "#fff1d6" },
      { id: "mint", name: "Mint", emoji: "🌿", cols: ["#8fdcc0", "#6fc9ad", "#b4ecd8"], bg0: "#f4fdf9", bg1: "#e0f6ec" },
      { id: "sunset", name: "Sunset", emoji: "🌅", cols: ["#ff9f8a", "#f58fb8", "#ffbf7a"], bg0: "#fff7f3", bg1: "#ffe6dc" },
    ];
    const jelly = {
      theme: "berry", cubes: [], S: 80, ox: 0, oy: 0, gap: 10, ptr: null, jiggles: 0, built: false,
      init() {
        if (this.built) return; this.built = true;
        for (let i = 0; i < 9; i++) this.cubes.push({ sx: 1, sy: 1, vx: 0, vy: 0, sk: 0, skv: 0, press: false });
        try { const t = localStorage.getItem("saigeWorld.jellyTheme"); if (THEMES.some((x) => x.id === t)) this.theme = t; } catch (e) {}
        this.renderUI();
      },
      renderUI() {
        const row = $("jellyThemes"); if (!row) return; row.textContent = "";
        for (const t of THEMES) {
          const b = document.createElement("button"); b.type = "button"; b.className = "stw-chip"; b.dataset.theme = t.id;
          b.textContent = t.emoji + " " + t.name;
          b.addEventListener("click", () => { unlock(); this.theme = t.id; try { localStorage.setItem("saigeWorld.jellyTheme", t.id); } catch (e) {} sfx("chime"); this.refreshUI(); });
          row.appendChild(b);
        }
        this.refreshUI();
      },
      refreshUI() { for (const b of document.querySelectorAll("#jellyThemes .stw-chip")) { const on = b.dataset.theme === this.theme; b.classList.toggle("active", on); b.setAttribute("aria-pressed", on ? "true" : "false"); } },
      enter() { this.init(); this.resize(); this.ptr = null; },
      leave() { this.ptr = null; for (const q of this.cubes) q.press = false; },
      resize() {
        const side = Math.min(W - 24, H - 24, 600);
        this.gap = side * 0.05; this.S = (side - this.gap * 2) / 3 * 0.8;
        const total = this.S * 3 + this.gap * 2;
        this.ox = (W - total) / 2; this.oy = (H - total) / 2 + side * 0.02;
      },
      center(i) { const col = i % 3, row = Math.floor(i / 3); return [this.ox + col * (this.S + this.gap) + this.S / 2, this.oy + row * (this.S + this.gap) + this.S / 2]; },
      hit(x, y) { for (let i = 0; i < 9; i++) { const c = this.center(i); if (Math.abs(x - c[0]) <= this.S * 0.62 && Math.abs(y - c[1]) <= this.S * 0.62) return i; } return -1; },
      jiggle(i, strength, dir) { const q = this.cubes[i], mo = motion(); q.vy -= 3.2 * strength * mo; q.vx += 2.2 * strength * mo; q.skv += dir * 3.5 * mo; this.jiggles++; },
      down(pid, x, y) {
        const i = this.hit(x, y); if (i < 0 || this.ptr) return;
        this.ptr = { pid, i, lx: x, ly: y };
        this.cubes[i].press = true; this.jiggle(i, 1, x < this.center(i)[0] ? -1 : 1);
        sfx("jelly", 0.9 + (i % 3) * 0.1);
      },
      move(pid, x, y) {
        const p = this.ptr; if (!p || p.pid !== pid) return;
        const dx = x - p.lx;
        if (Math.hypot(dx, y - p.ly) > 6) {
          const i = this.hit(x, y);
          if (i >= 0 && i !== p.i) { this.cubes[p.i].press = false; p.i = i; this.cubes[i].press = true; this.jiggle(i, 0.9, dx < 0 ? -1 : 1); sfx("jelly", 0.9 + (i % 3) * 0.1); }
          else this.cubes[p.i].skv += dx * 0.08 * motion();
          p.lx = x; p.ly = y;
        }
      },
      up(pid) { const p = this.ptr; if (!p || p.pid !== pid) return; this.cubes[p.i].press = false; this.cubes[p.i].vy += 1.4 * motion(); this.ptr = null; },
      update(dt) {
        const damp = calm() ? 7 : 3.2;
        for (const q of this.cubes) {
          const ty = q.press ? 0.9 : 1, tx = q.press ? 1.08 : 1;
          q.vy += ((ty - q.sy) * 170 - q.vy * damp) * dt; q.sy += q.vy * dt;
          q.vx += ((tx - q.sx) * 170 - q.vx * damp) * dt; q.sx += q.vx * dt;
          q.skv += (-q.sk * 120 - q.skv * damp) * dt; q.sk += q.skv * dt;
          q.sx = clamp(q.sx, 0.75, 1.3); q.sy = clamp(q.sy, 0.7, 1.3); q.sk = clamp(q.sk, -0.35, 0.35);
        }
      },
      cubePath(c, x, y, s, q) {
        c.save(); c.translate(x, y + s * 0.5); c.transform(q.sx, 0, q.sk, q.sy, 0, 0); c.translate(0, -s * 0.5);
        rrect(c, -s / 2, -s / 2, s, s, s * 0.22); c.restore();
      },
      drawCube(c, x, y, s, col, q) {
        ell(c, x, y + s * 0.56, s * 0.5 * q.sx, s * 0.1, "rgba(80,50,100,0.13)");
        this.cubePath(c, x, y, s, q);
        const g = c.createLinearGradient(x - s / 2, y - s / 2, x + s / 2, y + s / 2);
        g.addColorStop(0, rgba(mix(col, "#ffffff", 0.45), 0.92)); g.addColorStop(0.5, rgba(col, 0.82)); g.addColorStop(1, rgba(mix(col, "#6a3f78", 0.25), 0.9));
        c.fillStyle = g; c.fill();
        c.lineWidth = Math.max(1.5, s * 0.035); c.strokeStyle = rgba(mix(col, "#ffffff", 0.35), 0.9); c.stroke();
        c.save(); this.cubePath(c, x, y, s, q); c.clip();
        const ig = c.createRadialGradient(x, y + s * 0.1, s * 0.05, x, y, s * 0.6);
        ig.addColorStop(0, "rgba(255,255,255,0.28)"); ig.addColorStop(1, "rgba(255,255,255,0)");
        c.fillStyle = ig; c.fillRect(x - s, y - s, s * 2, s * 2);
        c.beginPath(); c.moveTo(x - s * 0.36, y - s * 0.3); c.quadraticCurveTo(x - s * 0.1, y - s * 0.42, x + s * 0.2, y - s * 0.32);
        c.strokeStyle = "rgba(255,255,255,0.75)"; c.lineWidth = Math.max(2, s * 0.07); c.lineCap = "round"; c.stroke();
        ell(c, x + s * 0.28, y - s * 0.24, s * 0.05, s * 0.035, "rgba(255,255,255,0.8)");
        const fy = y + s * 0.06;
        ell(c, x - s * 0.14, fy, s * 0.035, s * 0.045, "rgba(74,51,88,0.75)");
        ell(c, x + s * 0.14, fy, s * 0.035, s * 0.045, "rgba(74,51,88,0.75)");
        c.beginPath(); c.arc(x, fy + s * 0.05, s * 0.06, 0.15 * Math.PI, 0.85 * Math.PI); c.strokeStyle = "rgba(74,51,88,0.7)"; c.lineWidth = Math.max(1.2, s * 0.025); c.stroke();
        c.restore();
      },
      draw(c) {
        const th = THEMES.find((t) => t.id === this.theme) || THEMES[0];
        const bg = c.createLinearGradient(0, 0, 0, H); bg.addColorStop(0, th.bg0); bg.addColorStop(1, th.bg1);
        c.fillStyle = bg; c.fillRect(0, 0, W, H);
        const pad = this.gap * 1.4, total = this.S * 3 + this.gap * 2;
        c.save(); c.shadowColor = "rgba(90,50,110,0.12)"; c.shadowBlur = 16; c.shadowOffsetY = 6;
        rrect(c, this.ox - pad, this.oy - pad, total + pad * 2, total + pad * 2, this.S * 0.3); c.fillStyle = "rgba(255,255,255,0.7)"; c.fill(); c.restore();
        for (let i = 0; i < 9; i++) { const ct = this.center(i); this.drawCube(c, ct[0], ct[1], this.S, th.cols[(i + Math.floor(i / 3)) % th.cols.length], this.cubes[i]); }
      },
      debug() {
        return { theme: this.theme, S: this.S, centers: this.cubes.map((_, i) => this.center(i)), jiggles: this.jiggles,
          motion: this.cubes.map((q) => Math.abs(q.sy - 1) + Math.abs(q.vy) * 0.05 + Math.abs(q.sk)) };
      },
    };

    // ---------------- Calm Sand & Pebbles
    const PEBBLE_COLS = [["#cfc6d8", "#9f94ad"], ["#d9cbb8", "#a8967f"], ["#c3d3d6", "#8aa4aa"], ["#e2cfc9", "#b3958c"], ["#cfd6bf", "#97a284"]];
    const sand = {
      tx: 0, ty: 0, tw: 0, th: 0, layer: null, lg: null, pebbles: [], ptr: null, carved: 0, built: false,
      init() {
        if (this.built) return; this.built = true;
        const b = $("sandSmoothBtn"); if (b) b.addEventListener("click", () => { unlock(); this.smooth(); });
      },
      enter() { this.init(); this.resize(); this.ptr = null; },
      leave() { this.ptr = null; },
      resize() {
        const pw = this.tw, ph = this.th;
        this.tx = 12; this.ty = 12; this.tw = Math.max(50, W - 24); this.th = Math.max(50, H - 24);
        const L = document.createElement("canvas");
        L.width = Math.round(this.tw * DPR); L.height = Math.round(this.th * DPR);
        const g = L.getContext("2d"); g.setTransform(DPR, 0, 0, DPR, 0, 0);
        if (this.layer && this.layer.width && this.layer.height) g.drawImage(this.layer, 0, 0, this.layer.width, this.layer.height, 0, 0, this.tw, this.th);
        this.layer = L; this.lg = g;
        this.placePebbles(false, pw, ph);
      },
      placePebbles(reset, pw, ph) {
        const spots = [[0.2, 0.24], [0.76, 0.2], [0.5, 0.5], [0.24, 0.78], [0.78, 0.76]];
        const base = Math.min(this.tw, this.th);
        if (this.pebbles.length !== 5 || reset) {
          this.pebbles = spots.map((s, i) => ({ x: this.tx + s[0] * this.tw, y: this.ty + s[1] * this.th, rx: base * (0.075 + (i % 3) * 0.012), ry: base * (0.055 + (i % 2) * 0.01), rot: i * 0.7 - 0.8, vx: 0, vy: 0, wob: 0, wv: 0 }));
        } else {
          const fx = pw > 0 ? this.tw / pw : 1, fy = ph > 0 ? this.th / ph : 1, fs = Math.min(fx, fy);
          for (const p of this.pebbles) { p.x = this.tx + (p.x - this.tx) * fx; p.y = this.ty + (p.y - this.ty) * fy; p.rx *= fs; p.ry *= fs; p.x = clamp(p.x, this.tx + p.rx, this.tx + this.tw - p.rx); p.y = clamp(p.y, this.ty + p.ry, this.ty + this.th - p.ry); }
        }
      },
      pebbleAt(x, y) { for (let i = 4; i >= 0; i--) { const p = this.pebbles[i]; const dx = (x - p.x) / (p.rx * 1.15), dy = (y - p.y) / (p.ry * 1.25); if (dx * dx + dy * dy <= 1) return i; } return -1; },
      inTray(x, y) { return x >= this.tx && y >= this.ty && x <= this.tx + this.tw && y <= this.ty + this.th; },
      groove(x0, y0, x1, y1) {
        const g = this.lg; if (!g) return;
        const w = Math.min(this.tw, this.th) * 0.07;
        x0 -= this.tx; y0 -= this.ty; x1 -= this.tx; y1 -= this.ty;
        g.lineCap = "round"; g.lineJoin = "round";
        g.strokeStyle = "rgba(150,112,62,0.22)"; g.lineWidth = w; g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke();
        g.strokeStyle = "rgba(128,92,46,0.2)"; g.lineWidth = w * 0.55; g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke();
        const dx = x1 - x0, dy = y1 - y0, l = Math.hypot(dx, dy) || 1, nx = -dy / l * w * 0.62, ny = dx / l * w * 0.62;
        g.strokeStyle = "rgba(255,248,230,0.45)"; g.lineWidth = w * 0.28;
        g.beginPath(); g.moveTo(x0 + nx, y0 + ny); g.lineTo(x1 + nx, y1 + ny); g.stroke();
        g.beginPath(); g.moveTo(x0 - nx, y0 - ny); g.lineTo(x1 - nx, y1 - ny); g.stroke();
      },
      down(pid, x, y) {
        if (this.ptr || !this.inTray(x, y)) return;
        const pi = this.pebbleAt(x, y);
        if (pi >= 0) { this.ptr = { pid, kind: "pebble", i: pi, dx: this.pebbles[pi].x - x, dy: this.pebbles[pi].y - y, moved: 0 }; this.pebbles[pi].wv += 2.5 * motion(); sfx("pebble", 0.9 + pi * 0.06); }
        else { this.ptr = { pid, kind: "sand", lx: x, ly: y, moved: 0 }; this.groove(x - 0.5, y, x + 0.5, y); }
      },
      move(pid, x, y) {
        const p = this.ptr; if (!p || p.pid !== pid) return;
        if (p.kind === "pebble") {
          const pb = this.pebbles[p.i];
          const nx = clamp(x + p.dx, this.tx + pb.rx, this.tx + this.tw - pb.rx), ny = clamp(y + p.dy, this.ty + pb.ry, this.ty + this.th - pb.ry);
          p.moved += Math.hypot(nx - pb.x, ny - pb.y);
          pb.vx = (nx - pb.x) * 8; pb.vy = (ny - pb.y) * 8; pb.x = nx; pb.y = ny;
          if (p.moved > 4) { this.groove(nx - pb.vx * 0.01, ny + pb.ry * 0.2, nx, ny + pb.ry * 0.2); sfx("sand", 0.9); }
        } else {
          const cx = clamp(x, this.tx, this.tx + this.tw), cy = clamp(y, this.ty, this.ty + this.th);
          const d = Math.hypot(cx - p.lx, cy - p.ly);
          if (d > 1.5) { this.groove(p.lx, p.ly, cx, cy); p.moved += d; this.carved += d; p.lx = cx; p.ly = cy; sfx("sand"); }
        }
      },
      up(pid) { const p = this.ptr; if (!p || p.pid !== pid) return; if (p.kind === "pebble" && p.moved > 3) sfx("pebble", 1.1); this.ptr = null; },
      smooth() { if (this.lg) this.lg.clearRect(0, 0, this.tw, this.th); this.placePebbles(true); sfx("sand", 1.2); },
      update(dt) {
        this.pebbles.forEach((p, i) => {
          const held = this.ptr && this.ptr.kind === "pebble" && this.ptr.i === i;
          if (!held) { p.x += p.vx * dt; p.y += p.vy * dt; p.vx *= Math.pow(0.02, dt); p.vy *= Math.pow(0.02, dt); }
          p.x = clamp(p.x, this.tx + p.rx, this.tx + this.tw - p.rx); p.y = clamp(p.y, this.ty + p.ry, this.ty + this.th - p.ry);
          p.wv += (-p.wob * 60 - p.wv * (calm() ? 10 : 5)) * dt; p.wob += p.wv * dt;
        });
      },
      drawPebble(c, p, i) {
        const cols = PEBBLE_COLS[i % PEBBLE_COLS.length];
        c.save(); c.translate(p.x, p.y); c.rotate(p.rot + p.wob);
        ell(c, p.rx * 0.12, p.ry * 0.35, p.rx * 1.05, p.ry * 1.02, "rgba(110,80,40,0.2)");
        const g = c.createRadialGradient(-p.rx * 0.35, -p.ry * 0.45, p.rx * 0.1, 0, 0, p.rx * 1.1);
        g.addColorStop(0, mix(cols[0], "#ffffff", 0.35)); g.addColorStop(0.6, cols[0]); g.addColorStop(1, cols[1]);
        ell(c, 0, 0, p.rx, p.ry, g);
        c.lineWidth = 1.5; c.strokeStyle = rgba(cols[1], 0.6); c.stroke();
        ell(c, -p.rx * 0.32, -p.ry * 0.38, p.rx * 0.28, p.ry * 0.16, "rgba(255,255,255,0.55)");
        c.restore();
      },
      draw(c) {
        c.fillStyle = "#fbf5ea"; c.fillRect(0, 0, W, H);
        const x = this.tx, y = this.ty, w = this.tw, h = this.th;
        rrect(c, x - 8, y - 8, w + 16, h + 16, 26); c.fillStyle = "#c79a62"; c.fill();
        rrect(c, x - 4, y - 4, w + 8, h + 8, 22); c.fillStyle = "#e2bd86"; c.fill();
        c.save(); rrect(c, x, y, w, h, 18); c.clip();
        const g = c.createLinearGradient(x, y, x + w, y + h); g.addColorStop(0, "#f6e6c6"); g.addColorStop(1, "#ecd5ab");
        c.fillStyle = g; c.fillRect(x, y, w, h);
        const r = rng(1234), n = Math.floor(w * h / 90);
        for (let i = 0; i < n; i++) { const px = x + r() * w, py = y + r() * h, t = r(); c.fillStyle = t < 0.5 ? "rgba(190,150,90,0.22)" : "rgba(255,250,235,0.5)"; c.fillRect(px, py, 1.6, 1.6); }
        if (this.layer) c.drawImage(this.layer, x, y, w, h);
        this.pebbles.forEach((p, i) => this.drawPebble(c, p, i));
        c.restore();
      },
      debug() {
        let ink = 0;
        if (this.layer) { const d = this.layer.getContext("2d").getImageData(0, 0, this.layer.width, this.layer.height).data; for (let i = 3; i < d.length; i += 16) if (d[i] > 8) ink++; }
        return { tray: [this.tx, this.ty, this.tw, this.th], ink, carved: this.carved, pebbles: this.pebbles.map((p) => [p.x, p.y, p.rx, p.ry]) };
      },
    };
    return { jelly, sand, sfx };
  })();
  const jelly = STW.jelly, sand = STW.sand;

  // ---------------------------------------------------------------- COLOR POP (Christmas 2026): tap-to-fill coloring pages
  // Original vector pages in colorpop-pages.js. Tap a region to fill it with the picked color. 100% on-device:
  // no camera, no photos, no uploads, no network. All sounds go through Sound.master -> limiter.
  const CP_PALS = {
    neon: [["Electric Pink", "#ff2fa0"], ["Cyber Cyan", "#00d8ff"], ["Laser Lime", "#9dff00"], ["Vivid Violet", "#9b3dff"], ["Neon Yellow", "#fff200"], ["Tangerine Pop", "#ff7a00"], ["Berry Glow", "#ff3d7f"], ["Electric Mint", "#00f5b8"], ["Hot Magenta", "#ff00d4"], ["Sky Pop", "#3d8bff"]],
    pastel: [["Pink", "#ffc2dd"], ["Mint", "#bdf0d8"], ["Lavender", "#d8c8ff"], ["Butter", "#fff1a8"], ["Peach", "#ffd3b0"], ["Sky", "#bfe4ff"], ["Lilac", "#ecc8f5"], ["Sage", "#d3e8b0"], ["Coral", "#ffb8b0"], ["Cream", "#fff6dc"]],
    rainbow: [["Red", "#f0444c"], ["Orange", "#ff8f2e"], ["Yellow", "#ffd633"], ["Green", "#3fbf5a"], ["Teal", "#22b3a6"], ["Blue", "#3a86ff"], ["Purple", "#8e5bd6"], ["Pink", "#ff7fbf"], ["Brown", "#9a6440"], ["White", "#ffffff"]],
  };
  CP_PALS.classic = [["Red", "#e53935"], ["Orange", "#fb8c00"], ["Yellow", "#fdd835"], ["Green", "#43a047"], ["Blue", "#1e88e5"], ["Purple", "#8e24aa"], ["Pink", "#f06292"], ["Brown", "#795548"], ["Black", "#212121"], ["White", "#ffffff"]];
  const CP_PAL_NAMES = [["neon", "🌈 Neon Pop"], ["pastel", "🍡 Pastel Pop"], ["rainbow", "🎨 Rainbow"], ["classic", "🖍️ Classic"]];

  // Kid-friendly coloring packs from the shared core (Cozy Kawaii, Cats & Animals, Fantasy & Dragons)
  (function addKidPacks() {
    if (!window.StudioPacks || !window.ColorPopPages) return;
    const storyIds = ["kid-cozy-kawaii", "kid-kitties-animals", "kid-magical-fashion", "kid-gymnastics-sports", "kid-ocean-mermaids", "kid-kawaii-bakery", "kid-fashion-fairies", "kid-sweet-treats", "kid-safari-babies", "kid-space-rainbows", "kid-cozy-seasons"];
    const storyPages = [];
    for (const pack of window.StudioPacks.list(storyIds)) {
      for (const pg of pack.pages) {
        storyPages.push({
          id: "pack-" + pack.id + "-" + pg.id, name: pg.title, emoji: pack.emoji || "🎨", packId: pack.id, packTitle: pack.title,
          img: pg.img, thumb: pg.thumb, isNew: true,
          regs: [{ p: (() => { const q = new Path2D(); q.rect(0, 0, 300, 300); return q; })(), n: "background", bg: true }], ink: []
        });
      }
    }
    if (storyPages.length) window.ColorPopPages.pages.unshift(...storyPages);
    const ids = ["cozy-kawaii", "cats-animals", "fantasy-dragons"];
    for (const pack of window.StudioPacks.list(ids)) {
      for (const pg of pack.pages) {
        window.ColorPopPages.pages.push({
          id: "pack-" + pack.id + "-" + pg.id, name: pg.title, emoji: pack.emoji || "🎨", packId: pack.id, packTitle: pack.title,
          regs: [{ p: (() => { const q = new Path2D(); q.rect(0, 0, 300, 300); return q; })(), n: "background", bg: true }], ink: [],
          isNew: true,
          paintLines(g, size) { window.StudioCore.Ink.drawPage(g, pg, size || CP_RES); }
        });
      }
    }
  })();
  const CP_KEY = "saigesWorld.colorPop.v1";
  // xmas4: Color Pop is now a pixel studio. A high-res color layer sits UNDER a crisp black line-art layer.
  // Tap-to-fill = scanline flood fill over the line-art boundary mask (labels precomputed per page), grown 2px under
  // the black lines so there is never a white halo and never a bleed. Free-draw brushes paint the same color layer.
  const CP_RES = 1024, CP_K = CP_RES / 300, CP_IMG = "saigesWorld.colorPop.v2.img.", CP_UNDO = 24, CP_UNDO_BYTES = 6e7;
  const cpop = {
    pages: (window.ColorPopPages && window.ColorPopPages.pages) || [], idx: 0, pal: "neon", color: CP_PALS.neon[0][1], magic: false,
    glow: false, fills: {}, undoSt: [], redoSt: [], pops: [], built: false, pid: null, A: 280, S: 1, ox: 0, oy: 0, t: 0, armClear: 0,
    tool: "fill", prevTool: "fill", brush: "marker", cw: 6, cur: null, linePrev: null, snap: null, fillT: 0, vz: 1, vx: 0, vy: 0,
    layer: null, lg: null, art: null, glowArt: null, wall: null, lab: null, labBox: null, labRep: null, labN: 0, pageId: null,
    loadTok: 0, saveT: 0, dirtyImg: false, progDirty: true, prog: [0, 0], loaded: false,
    page() { return this.pages[this.idx]; },
    load() {
      let v = null; try { v = JSON.parse(localStorage.getItem(CP_KEY) || "null"); } catch (e) {}
      if (!v || typeof v !== "object") return;
      if (CP_PALS[v.pal]) this.pal = v.pal;
      if (typeof v.color === "string" && /^#[0-9a-f]{6}$/i.test(v.color)) this.color = v.color.toLowerCase();
      this.glow = !!v.glow; this.magic = !!v.magic;
      if (typeof v.tool === "string" && (v.tool === "fill" || v.tool === "eraser" || v.tool === "line" || STU_BRUSH_IDS[v.tool])) this.tool = v.tool;
      if (typeof v.brush === "string" && STU_BRUSH_IDS[v.brush]) this.brush = v.brush;
      if (isFinite(v.cw) && v.cw >= 1.5 && v.cw <= 30) this.cw = Number(v.cw);
      const i = this.pages.findIndex((p) => p.id === v.page); if (i >= 0) this.idx = i;
      if (v.fills && typeof v.fills === "object") for (const p of this.pages) { const f = v.fills[p.id]; if (Array.isArray(f) && f.length === p.regs.length) this.fills[p.id] = f.map((x) => (typeof x === "string" && (/^#[0-9a-f]{6}$/i.test(x) || /^m#[0-9a-f]{6}$/i.test(x))) ? x : null); }
    },
    save() { try { const p = this.page(); localStorage.setItem(CP_KEY, JSON.stringify({ v: 2, page: p ? p.id : "", pal: this.pal, color: this.color, glow: this.glow ? 1 : 0, magic: this.magic ? 1 : 0, tool: this.tool, brush: this.brush, cw: Math.round(this.cw * 10) / 10, fills: this.fills })); } catch (e) {} },
    setPal(id) { if (!CP_PALS[id]) return; this.pal = id; if (!CP_PALS[id].some((c) => c[1] === this.color)) this.color = CP_PALS[id][0][1]; this.renderSwatches(); this.refreshUI(); this.save(); },
    paintThumb(cv, p) {
      const g = cv.getContext("2d");
      const S = cv.width;
      g.fillStyle = "#ffffff"; g.fillRect(0, 0, S, S);
      if (typeof p.paintLines === "function") {
        g.save(); p.paintLines(g, S); g.restore();
        return;
      }
      const k = S / 300;
      g.setTransform(k, 0, 0, k, 0, 0); g.lineJoin = g.lineCap = "round";
      const lw = p.lw || 2.6, ln = p.line || "#2b2340";
      for (const rg of (p.regs || [])) { g.fillStyle = "#ffffff"; g.fill(rg.p); g.strokeStyle = ln; g.lineWidth = lw; g.stroke(rg.p); }
      for (const ink of (p.ink || [])) { if (ink.f && ink.f !== "none") { g.fillStyle = ink.f; g.fill(ink.d); } if (ink.s) { g.strokeStyle = ink.s; g.lineWidth = ink.w || 2; g.stroke(ink.d); } }
    },
    makePageBtn(p, i) {
      const b = drwMk("cp-page cp-page-pic" + (p.isNew ? " is-new" : ""), "", p.name + (p.isNew ? " (new page)" : ""));
      b.dataset.i = String(i); b.dataset.id = p.id; b.setAttribute("aria-pressed", "false");
      if (p.packId) b.dataset.pack = p.packId;
      const pic = document.createElement("span"); pic.className = "cp-page-thumb"; pic.setAttribute("aria-hidden", "true");
      if (p.thumb || p.img) {
        const im = document.createElement("img");
        im.src = p.thumb || p.img; im.alt = ""; im.decoding = "async"; im.loading = "lazy";
        pic.appendChild(im);
      } else {
        const cv = document.createElement("canvas"); cv.width = cv.height = 160;
        try { this.paintThumb(cv, p); } catch (e) {}
        pic.appendChild(cv);
      }
      const n = document.createElement("span"); n.className = "cp-page-name"; n.textContent = p.name;
      b.append(pic, n);
      if (p.isNew) { const nw = document.createElement("span"); nw.className = "cp-page-new"; nw.textContent = "✨ NEW"; nw.setAttribute("aria-hidden", "true"); b.appendChild(nw); }
      b.addEventListener("click", () => { unlock(); this.pick(i); });
      return b;
    },
    buildUI() {
      if (this.built) return; this.built = true;
      const pg = $("cpPages");
      pg.textContent = "";
      const indexed = this.pages.map((p, i) => ({ p, i }));
      const news = indexed.filter((x) => x.p.isNew);
      const rest = indexed.filter((x) => !x.p.isNew);
      const head = (text, cls) => { const h = document.createElement("div"); h.className = "cp-page-sec " + cls; h.textContent = text; pg.appendChild(h); };
      if (news.length) head("✨ NEW", "cp-page-sec-new");
      for (const x of news) pg.appendChild(this.makePageBtn(x.p, x.i));
      if (rest.length) head("More pages", "cp-page-sec-more");
      for (const x of rest) pg.appendChild(this.makePageBtn(x.p, x.i));
      const pals = $("cpPals");
      for (const [id, label] of CP_PAL_NAMES) {
        const b = drwMk("mini-pill cp-pal", label, label.replace(/^\S+\s/, "") + " palette"); b.dataset.pal = id; b.setAttribute("aria-pressed", "false");
        b.addEventListener("click", () => { unlock(); this.setPal(id); Sound.play("pop", { vol: 0.25, rate: 1.2 }); });
        pals.appendChild(b);
      }
      $("cpGlow").addEventListener("click", () => { unlock(); this.glow = !this.glow; this.refreshUI(); this.save(); this.say(this.glow ? "Glow Pop! Your colors shine bright ✨" : "Glow Pop off 🖍️"); Sound.play("pop", { vol: 0.3, rate: this.glow ? 1.4 : 0.9 }); });
      $("cpMagic").addEventListener("click", () => { unlock(); this.magic = !this.magic; this.refreshUI(); this.save(); this.say(this.magic ? "Magic Shimmer on! Tap to fill with sparkly color ✨" : "Magic Shimmer off"); Sound.play("pop", { vol: 0.3, rate: this.magic ? 1.5 : 0.9 }); });
      $("cpUndo").addEventListener("click", () => { unlock(); this.undo(); });
      $("cpClear").addEventListener("click", () => { unlock(); this.tapClear(); });
      this.renderSwatches();
    },
    renderSwatches() {
      const box = $("cpSwatches"); box.textContent = "";
      for (const [name, hex] of CP_PALS[this.pal]) {
        const b = drwMk("cp-sw", "", name); b.dataset.c = hex; b.style.setProperty("--c", hex); b.setAttribute("aria-pressed", "false");
        b.addEventListener("click", () => { unlock(); this.stuSetColor(hex); this.refreshUI(); this.save(); Sound.play("pop", { vol: 0.25, rate: 1.25 }); });
        box.appendChild(b);
      }
    },
    refreshUI() {
      for (const b of document.querySelectorAll(".cp-page")) { const on = Number(b.dataset.i) === this.idx; b.classList.toggle("active", on); b.setAttribute("aria-pressed", on ? "true" : "false"); }
      for (const b of document.querySelectorAll(".cp-pal")) { const on = b.dataset.pal === this.pal; b.classList.toggle("active", on); b.setAttribute("aria-pressed", on ? "true" : "false"); }
      for (const b of document.querySelectorAll(".cp-sw")) { const on = b.dataset.c === this.color; b.classList.toggle("active", on); b.setAttribute("aria-pressed", on ? "true" : "false"); }
      const g = $("cpGlow"); g.classList.toggle("active", this.glow); g.setAttribute("aria-pressed", this.glow ? "true" : "false"); g.textContent = this.glow ? "✨ Glow Pop: On" : "✨ Glow Pop";
      const m = $("cpMagic"); m.classList.toggle("active", this.magic); m.setAttribute("aria-pressed", this.magic ? "true" : "false");
      $("cpUndo").disabled = !this.undoSt.length;
      if (this.progDirty && this.layer && this.pageId) this.computeProg();
      $("cpProgress").textContent = this.labN ? "🎨 " + this.prog[0] + "/" + this.prog[1] + " filled" : "";
      STU.refresh();
    },
    pick(i) {
      if (i === this.idx && this.pageId === (this.page() || {}).id) return;
      this.flushSave();
      this.idx = i; this.pops = []; this.disarm(); this.abortStroke();
      this.ensurePage(); STU.resetView(this);
      this.refreshUI(); this.save(); Sound.play("pop", { vol: 0.35, rate: 1.1 });
      const p = this.page(); if (p) this.say(p.emoji + " " + p.name + "! Tap a space to fill it ✨");
    },
    pickId(id) { const i = this.pages.findIndex((p) => p.id === id); if (i >= 0) this.pick(i); },
    say(msg) { drw.say(msg); },
    // ---- color layer + crisp line-art layer
    ensurePage() {
      const p = this.page(); if (!p) return false;
      if (this.pageId === p.id && this.layer) return true;
      if (!this.layer) { this.layer = document.createElement("canvas"); this.layer.width = this.layer.height = CP_RES; this.lg = this.layer.getContext("2d"); }
      this.pageId = p.id; this.buildArt(p);
      const g = this.lg; g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.globalCompositeOperation = "source-over"; g.fillStyle = "#ffffff"; g.fillRect(0, 0, CP_RES, CP_RES);
      g.setTransform(CP_K, 0, 0, CP_K, 0, 0); g.lineCap = g.lineJoin = "round";
      this.undoSt = []; this.redoSt = []; this.progDirty = true; this.loadTok++; this.loading = false; STU_MV.reset(this, null);
      let url = null; try { url = localStorage.getItem(CP_IMG + p.id); } catch (e) {}
      if (url && url.startsWith("data:image/")) {
        const tok = this.loadTok, img = new Image(); this.loading = true;
        img.onerror = () => { if (tok === this.loadTok) this.loading = false; };
        img.onload = () => { if (tok !== this.loadTok || this.pageId !== p.id) return; this.loading = false; g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(img, 0, 0, CP_RES, CP_RES); g.restore(); STU_MV.reset(this, this.layer); this.progDirty = true; this.refreshUI(); };
        img.src = url;
      } else if (this.fills[p.id] && this.fills[p.id].some((x) => x)) { // migrate saved v1 region colors into the new color layer
        const f = this.fills[p.id];
        p.regs.forEach((rg, i) => { g.fillStyle = this.shade(g, f[i], cpBox(rg)) || "#ffffff"; g.fill(rg.p); });
        delete this.fills[p.id]; this.dirtyImg = true; this.scheduleSave(); STU_MV.reset(this, this.layer);
      }
      return true;
    },
    finishArtMask(c, wall) {
      const N = CP_RES * CP_RES;
      this.art = c; this.glowArt = null; this.wall = wall; this.mkCache = null;
      { const R = CP_RES, add = []; // seal 1px pinholes / diagonal gaps in thin anti-aliased lines so no region leaks into its neighbour
        for (let y = 1; y < R - 1; y++) for (let x = 1, k = y * R + 1; x < R - 1; x++, k++) { if (wall[k]) continue; if ((wall[k - 1] && wall[k + 1]) || (wall[k - R] && wall[k + R]) || (wall[k - R - 1] && wall[k + R + 1]) || (wall[k - R + 1] && wall[k + R - 1])) add.push(k); }
        for (const k of add) wall[k] = 1; }
      const lab = new Int32Array(N), boxes = [null], reps = [0]; let L = 0, big = 0;
      const can = (j) => wall[j] === 0 && lab[j] === 0, set = (j) => { lab[j] = L; };
      for (let i = 0; i < N; i++) {
        if (wall[i] || lab[i]) continue;
        L++; const bx = stuScanFill(CP_RES, CP_RES, i % CP_RES, (i / CP_RES) | 0, can, set);
        boxes.push(bx); reps.push(i); if (bx.n >= 40) big++;
      }
      this.lab = lab; this.labBox = boxes; this.labRep = reps; this.labN = big;
      this.progDirty = true;
    },
    buildArtFromImg(img) {
      const N = CP_RES * CP_RES, c = document.createElement("canvas"); c.width = c.height = CP_RES;
      const g = c.getContext("2d", { willReadFrequently: true });
      g.clearRect(0, 0, CP_RES, CP_RES);
      g.imageSmoothingEnabled = true; g.imageSmoothingQuality = "high";
      g.drawImage(img, 0, 0, CP_RES, CP_RES);
      const id = g.getImageData(0, 0, CP_RES, CP_RES), d = id.data, wall = new Uint8Array(N);
      for (let i = 0, o = 0; i < N; i++, o += 4) {
        if (d[o + 3] > 48) wall[i] = 1;
      }
      this.finishArtMask(c, wall);
      const nw = img.naturalWidth || CP_RES, nh = img.naturalHeight || CP_RES;
      if (nw > CP_RES || nh > CP_RES) {
        const hi = document.createElement("canvas"); hi.width = nw; hi.height = nh;
        const hg = hi.getContext("2d"); hg.imageSmoothingEnabled = true; hg.imageSmoothingQuality = "high";
        hg.drawImage(img, 0, 0);
        this.art = hi;
      }
      this.artKind = "raster"; this.artHi = null; this.artHiSide = 0;
      this.loadInkVector(this.page());
    },
    buildArt(p) {
      this.hideInkVector();
      const N = CP_RES * CP_RES, c = document.createElement("canvas"); c.width = c.height = CP_RES;
      const g = c.getContext("2d", { willReadFrequently: true });
      if (p.img) {
        this.imgCache = this.imgCache || new Map();
        const cached = this.imgCache.get(p.img);
        if (cached && cached.complete && cached.naturalWidth) {
          this.buildArtFromImg(cached);
          return;
        }
        this.finishArtMask(c, new Uint8Array(N));
        const im = cached || new Image();
        im.decoding = "async";
        this.imgCache.set(p.img, im);
        const targetId = p.id;
        im.addEventListener("load", () => {
          if (this.pageId !== targetId) return;
          this.buildArtFromImg(im);
          this.refreshUI();
        }, { once: true });
        if (!im.src) im.src = p.img;
        return;
      }
      g.fillStyle = "#ffffff"; g.fillRect(0, 0, CP_RES, CP_RES);
      g.setTransform(CP_K, 0, 0, CP_K, 0, 0); g.lineJoin = g.lineCap = "round";
      const lw = p.lw || 2.6, ln = p.line || "#2b2340";
      for (const rg of p.regs) { g.fillStyle = "#ffffff"; g.fill(rg.p); g.strokeStyle = ln; g.lineWidth = lw; g.stroke(rg.p); }
      for (const k of p.ink) { if (k.f && k.f !== "none") { g.fillStyle = k.f; g.fill(k.d); } if (k.s) { g.strokeStyle = k.s; g.lineWidth = k.w || 2; g.stroke(k.d); } }
      if (typeof p.paintLines === "function") { g.save(); p.paintLines(g); g.restore(); g.setTransform(CP_K, 0, 0, CP_K, 0, 0); }
      g.setTransform(1, 0, 0, 1, 0, 0);
      const id = g.getImageData(0, 0, CP_RES, CP_RES), d = id.data, wall = new Uint8Array(N);
      for (let i = 0, o = 0; i < N; i++, o += 4) { // color-to-alpha from white: crisp line art with transparent holes
        const r = d[o], gg = d[o + 1], b = d[o + 2], mn = r < gg ? (r < b ? r : b) : (gg < b ? gg : b), a = 255 - mn;
        if (a < 4) { d[o + 3] = 0; continue; }
        const af = a / 255; d[o] = (r - mn) / af; d[o + 1] = (gg - mn) / af; d[o + 2] = (b - mn) / af; d[o + 3] = a;
        if (a > 48) wall[i] = 1;
      }
      g.putImageData(id, 0, 0);
      this.finishArtMask(c, wall);
      this.artKind = "vector"; this.artPage = p; this.artHi = null; this.artHiSide = 0;
      this.hideInkVector();
    },

    ensureInkVector() {
      if (this.inkVec) return;
      const canvas = document.getElementById("game");
      if (!canvas || !canvas.parentNode) return;
      const img = document.createElement("img");
      img.id = "inkVector";
      img.alt = "";
      img.setAttribute("aria-hidden", "true");
      img.draggable = false;
      img.style.cssText = "position:absolute;pointer-events:none;display:none;z-index:1;max-width:none;border-radius:12px;";
      canvas.parentNode.insertBefore(img, canvas.nextSibling);
      this.inkVec = img;
      this.inkVecReady = false;
      this.inkVecToken = 0;
    },
    hideInkVector() {
      this.inkVecReady = false;
      if (this.inkVec) { this.inkVec.style.display = "none"; this.inkVec.removeAttribute("src"); }
    },
    loadInkVector(p) {
      this.ensureInkVector();
      this.inkVecToken = (this.inkVecToken || 0) + 1;
      const token = this.inkVecToken;
      this.hideInkVector();
      if (!p || !p.img || !/\.png$/i.test(p.img)) return;
      const src = p.img.replace(/\.png$/i, ".svg");
      const img = this.inkVec;
      if (!img) return;
      const self = this;
      img.onload = () => {
        if (token !== self.inkVecToken) return;
        self.inkVecReady = true;
        img.style.display = "block";
        self.refreshUI();
      };
      img.onerror = () => {
        if (token !== self.inkVecToken) return;
        self.hideInkVector();
        self.refreshUI();
      };
      img.src = src;
    },
    placeInkVector() {
      const img = this.inkVec;
      if (!img) return;
      const active = document.body.classList.contains("stu-cp");
      if (!active || !this.inkVecReady || this.artKind !== "raster") { img.style.display = "none"; return; }
      img.style.display = "block";
      img.style.left = this.ox + "px";
      img.style.top = this.oy + "px";
      img.style.width = this.A + "px";
      img.style.height = this.A + "px";
    },

    displayArt() {
      if (this.artKind !== "vector" || !this.artPage) return this.art;
      const side = Math.max(CP_RES, Math.min(4096, Math.round(this.A * DPR)));
      if (this.artHi && this.artHiSide === side && this.artHiPage === this.pageId) return this.artHi;
      const p = this.artPage;
      const c = document.createElement("canvas"); c.width = c.height = side;
      const g = c.getContext("2d", { willReadFrequently: true });
      const k = side / 300;
      g.fillStyle = "#ffffff"; g.fillRect(0, 0, side, side);
      g.setTransform(k, 0, 0, k, 0, 0); g.lineJoin = g.lineCap = "round";
      const lw = p.lw || 2.6, ln = p.line || "#2b2340";
      for (const rg of p.regs) { g.fillStyle = "#ffffff"; g.fill(rg.p); g.strokeStyle = ln; g.lineWidth = lw; g.stroke(rg.p); }
      for (const ink of (p.ink || [])) { if (ink.f && ink.f !== "none") { g.fillStyle = ink.f; g.fill(ink.d); } if (ink.s) { g.strokeStyle = ink.s; g.lineWidth = ink.w || 2; g.stroke(ink.d); } }
      if (typeof p.paintLines === "function") { g.save(); p.paintLines(g, side); g.restore(); g.setTransform(k, 0, 0, k, 0, 0); }
      g.setTransform(1, 0, 0, 1, 0, 0);
      const id = g.getImageData(0, 0, side, side), d = id.data;
      for (let o = 0; o < d.length; o += 4) {
        const r = d[o], gg = d[o + 1], b = d[o + 2], mn = r < gg ? (r < b ? r : b) : (gg < b ? gg : b), a = 255 - mn;
        if (a < 4) { d[o + 3] = 0; continue; }
        const af = a / 255; d[o] = (r - mn) / af; d[o + 1] = (gg - mn) / af; d[o + 2] = (b - mn) / af; d[o + 3] = a;
      }
      g.putImageData(id, 0, 0);
      this.artHi = c; this.artHiSide = side; this.artHiPage = this.pageId;
      return c;
    },
    glowLayer() {
      if (this.glowArt) return this.glowArt;
      const c = document.createElement("canvas"); c.width = c.height = CP_RES; const g = c.getContext("2d");
      g.shadowColor = "rgba(255,95,200,0.85)"; g.shadowBlur = 14; g.drawImage(this.art, 0, 0);
      g.shadowColor = "rgba(120,200,255,0.6)"; g.shadowBlur = 6; g.drawImage(this.art, 0, 0);
      return (this.glowArt = c);
    },
    labelAt(lx, ly) {
      const R = CP_RES, px = clamp(Math.round(lx * CP_K), 0, R - 1), py = clamp(Math.round(ly * CP_K), 0, R - 1);
      const ok = (k) => k && this.labBox[k].n >= 12;
      let L = this.lab[py * R + px]; if (ok(L)) return L;
      for (let r = 1; r <= 10; r++) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
        const x = px + dx, y = py + dy; if (x < 0 || y < 0 || x >= R || y >= R) continue;
        L = this.lab[y * R + x]; if (ok(L)) return L;
      }
      return 0;
    },
    fillAt(lx, ly) {
      const L = this.labelAt(lx, ly); if (!L) return 0;
      const R = CP_RES, b = this.labBox[L], x0 = Math.max(0, b.x0 - 2), y0 = Math.max(0, b.y0 - 2), x1 = Math.min(R - 1, b.x1 + 2), y1 = Math.min(R - 1, b.y1 + 2), bw = x1 - x0 + 1, bh = y1 - y0 + 1;
      const m = new Uint8Array(bw * bh), lab = this.lab, wall = this.wall;
      for (let y = 0; y < bh; y++) { const row = (y + y0) * R + x0; for (let x = 0; x < bw; x++) if (lab[row + x] === L) m[y * bw + x] = 1; }
      for (let y = 0; y < bh; y++) for (let x = 0; x < bw; x++) { // grow max 1px UNDER the line art, never into a line pixel that touches another region's paper
        const k = y * bw + x, gi = (y + y0) * R + x + x0; if (m[k] || !wall[gi]) continue;
        if (!((x > 0 && m[k - 1] === 1) || (x < bw - 1 && m[k + 1] === 1) || (y > 0 && m[k - bw] === 1) || (y < bh - 1 && m[k + bw] === 1))) continue;
        let out = false; for (let dy = -1; dy <= 1 && !out; dy++) for (let dx = -1; dx <= 1; dx++) { const gx = x + x0 + dx, gy = y + y0 + dy; if (gx < 0 || gy < 0 || gx >= R || gy >= R) continue; const j = gy * R + gx; if (!wall[j] && lab[j] !== L) { out = true; break; } }
        if (!out) m[k] = 2;
      }
      const id = this.lg.getImageData(x0, y0, bw, bh), d = id.data, c0 = drwRGB(this.color);
      this.pushUndo({ x: x0, y: y0, w: bw, h: bh, before: new ImageData(new Uint8ClampedArray(d), bw, bh), after: null });
      const magic = this.magic, lt = magic ? drwRGB(p2shade(this.color, 0.45)) : null, dk = magic ? drwRGB(p2shade(this.color, -0.18)) : null, span = Math.max(1, bw + bh);
      const op = STU.opv(), ia = 1 - op;
      for (let y = 0; y < bh; y++) for (let x = 0; x < bw; x++) {
        if (!m[y * bw + x]) continue;
        const o = (y * bw + x) * 4;
        let r, gg, bb;
        if (magic) {
          const t = (x + y) / span, u = t < 0.5 ? t * 2 : (t - 0.5) * 2, a = t < 0.5 ? lt : c0, z = t < 0.5 ? c0 : dk;
          r = a[0] + (z[0] - a[0]) * u; gg = a[1] + (z[1] - a[1]) * u; bb = a[2] + (z[2] - a[2]) * u;
        } else { r = c0[0]; gg = c0[1]; bb = c0[2]; }
        d[o] = d[o] * ia + r * op; d[o + 1] = d[o + 1] * ia + gg * op; d[o + 2] = d[o + 2] * ia + bb * op;
        d[o + 3] = 255;
      }
      this.lg.putImageData(id, x0, y0);
      return L;
    },
    // xmas5 Stay-Inside-the-Lines: the exact line-art region mask (label L), grown max 1px under the lines, never toward a neighbour. Cached per page.
    maskFor(L) {
      if (!L || !this.labBox || !this.labBox[L]) return null;
      if (!this.mkCache || this.mkCache.page !== this.pageId) this.mkCache = { page: this.pageId, m: new Map() };
      if (this.mkCache.m.has(L)) return this.mkCache.m.get(L);
      const R = CP_RES, b = this.labBox[L], x0 = Math.max(0, b.x0 - 3), y0 = Math.max(0, b.y0 - 3), x1 = Math.min(R - 1, b.x1 + 3), y1 = Math.min(R - 1, b.y1 + 3), bw = x1 - x0 + 1, bh = y1 - y0 + 1;
      const m = new Uint8Array(bw * bh), lab = this.lab, wall = this.wall;
      for (let y = 0; y < bh; y++) { const row = (y + y0) * R + x0; for (let x = 0; x < bw; x++) if (lab[row + x] === L) m[y * bw + x] = 1; }
      for (let y = 0; y < bh; y++) for (let x = 0; x < bw; x++) { // grow max 1px UNDER the line art, never into a line pixel that touches another region's paper
        const k = y * bw + x, gi = (y + y0) * R + x + x0; if (m[k] || !wall[gi]) continue;
        if (!((x > 0 && m[k - 1] === 1) || (x < bw - 1 && m[k + 1] === 1) || (y > 0 && m[k - bw] === 1) || (y < bh - 1 && m[k + bw] === 1))) continue;
        let out = false; for (let dy = -1; dy <= 1 && !out; dy++) for (let dx = -1; dx <= 1; dx++) { const gx = x + x0 + dx, gy = y + y0 + dy; if (gx < 0 || gy < 0 || gx >= R || gy >= R) continue; const j = gy * R + gx; if (!wall[j] && lab[j] !== L) { out = true; break; } }
        if (!out) m[k] = 2;
      }
      const mk = stuMaskCanvas(m, bw, bh, x0, y0); mk.label = L; this.mkCache.m.set(L, mk); if (this.mkCache.m.size > 40) this.mkCache.m.delete(this.mkCache.m.keys().next().value);
      return mk;
    },
    // ---- undo / redo (pixel patches of only the changed box)
    bytes() { let n = 0; for (const e of this.undoSt) n += e.w * e.h * 4 * (e.after ? 2 : 1); for (const e of this.redoSt) n += e.w * e.h * 8; return n; },
    pushUndo(e) { this.undoSt.push(e); this.redoSt = []; while (this.undoSt.length > CP_UNDO || (this.undoSt.length > 1 && this.bytes() > CP_UNDO_BYTES)) this.undoSt.shift(); },
    undo() {
      const e = this.undoSt.pop(); if (!e) return;
      e.after = this.lg.getImageData(e.x, e.y, e.w, e.h); this.lg.putImageData(e.before, e.x, e.y); this.redoSt.push(e); this.pops = [];
      Sound.play("pop", { vol: 0.3, rate: 0.8 }); this.changed();
    },
    redo() {
      const e = this.redoSt.pop(); if (!e || !e.after) return;
      this.lg.putImageData(e.after, e.x, e.y); this.undoSt.push(e);
      Sound.play("pop", { vol: 0.3, rate: 1.2 }); this.changed();
    },
    canUndo() { return this.undoSt.length > 0; },
    canRedo() { return this.redoSt.length > 0; },
    changed() { this.progDirty = true; this.dirtyImg = true; this.refreshUI(); this.scheduleSave(); },
    computeProg() {
      this.progDirty = false; const d = this.lg.getImageData(0, 0, CP_RES, CP_RES).data; let n = 0, t = 0;
      for (let L = 1; L < this.labBox.length; L++) { if (this.labBox[L].n < 40) continue; t++; const o = this.labRep[L] * 4; if (d[o] < 246 || d[o + 1] < 246 || d[o + 2] < 246) n++; }
      this.prog = [n, t];
      if (this.pageId && n > 0) USAGE.pageStarted(this.pageId);
      if (this.pageId && t > 0 && n === t) USAGE.pageCompleted(this.pageId);
    },
    scheduleSave() { clearTimeout(this.saveT); this.saveT = setTimeout(() => this.flushSave(), 700); },
    flushSave() {
      clearTimeout(this.saveT); this.saveT = 0; this.save();
      if (!this.layer || !this.pageId || !this.dirtyImg) return; this.dirtyImg = false;
      const key = CP_IMG + this.pageId;
      try {
        let url = this.layer.toDataURL("image/png"); if (url.length > 9e5) url = this.layer.toDataURL("image/jpeg", 0.92);
        try { localStorage.setItem(key, url); } catch (e) { localStorage.setItem(key, this.layer.toDataURL("image/jpeg", 0.85)); }
      } catch (e) {}
    },
    disarm() { const b = $("cpClear"); if (this.armClear) { clearTimeout(this.armClear); this.armClear = 0; } if (b) { b.classList.remove("arm"); b.innerHTML = "🧽<span class=\"cp-lbl\"> Clear</span>"; } },
    isBlank() { if (!this.layer) return true; const d = this.lg.getImageData(0, 0, CP_RES, CP_RES).data; for (let i = 0; i < d.length; i += 16) if (d[i] < 250 || d[i + 1] < 250 || d[i + 2] < 250) return false; return true; },
    tapClear() {
      const b = $("cpClear");
      if (!this.ensurePage() || this.isBlank()) { this.say("This page is already clean! ✨"); return; }
      if (this.armClear) {
        // Reset: the WHOLE page goes back to clean paper (full CP_RES layer, never clipped to the zoomed view or a shape),
        // stroke scratch / region masks / undo-redo are dropped and the saved image is overwritten right away (reload stays clean)
        this.disarm(); this.abortStroke();
        this.layer.width = CP_RES; this.layer.height = CP_RES;
        const g = this.lg; g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = "source-over"; g.globalAlpha = 1; g.fillStyle = "#ffffff"; g.fillRect(0, 0, CP_RES, CP_RES); this.pops = [];
        this.undoSt = []; this.redoSt = []; this.mkCache = null; this.snap = null; if (this.fills && this.pageId) delete this.fills[this.pageId]; STU_MV.reset(this, this.layer);
        Sound.play("pop", { vol: 0.4, rate: 0.7 }); this.say("Fresh page! ✨"); this.changed(); this.flushSave(); return;
      }
      b.classList.add("arm"); b.textContent = "Tap again!"; Sound.play("pop", { vol: 0.2, rate: 0.9 });
      this.armClear = setTimeout(() => this.disarm(), 2500);
    },
    toLocal(x, y) { return [(x - this.ox) / this.S, (y - this.oy) / this.S]; },
    hit(lx, ly) {
      const p = this.page(); if (!p) return -1;
      if (!this.hc) { const c = document.createElement("canvas"); c.width = c.height = 4; this.hc = c.getContext("2d"); }
      for (let i = p.regs.length - 1; i >= 1; i--) if (this.hc.isPointInPath(p.regs[i].p, lx, ly)) return i;
      return 0;
    },
    // ---- pointer (routed through the studio gesture manager: 1 finger = fill/draw, 2 fingers = pinch-zoom/pan)
    down(id, x, y) {
      if (this.pid !== null || !this.ensurePage() || this.loading) return;
      const [lx, ly] = this.toLocal(x, y);
      if (lx < 0 || ly < 0 || lx > 300 || ly > 300) return;
      if (this.tool === "fill") {
        const L = this.fillAt(lx, ly); if (!L) return;
        this.fillT = performance.now();
        this.pops.push({ x: lx, y: ly, t: 0, c: this.color }); if (this.pops.length > 6) this.pops.shift();
        Sound.play("pop", { vol: 0.45, rate: 1.05 + (L % 5) * 0.08 });
        this.changed(); return;
      }
      this.pid = id;
      this.snap = this.lg.getImageData(0, 0, CP_RES, CP_RES);
      const er = this.tool === "eraser", w = this.cw * (er ? 1.6 : 1);
      const mk = !er && STU.lockOn ? this.maskFor(this.labelAt(lx, ly)) : null, op = er ? 1 : STU.opv();
      if (!er && STU.lockOn && !mk) { this.pid = null; this.snap = null; this.say("🔒 Start inside a shape to stay in the lines"); return; } // Stay-in-Lines never switches itself off
      if (this.tool === "line") { this.linePrev = { x0: lx, y0: ly, x1: lx, y1: ly, c: this.color, w, b: this.brush, mk, op }; return; }
      this.cur = { c: this.color, w, e: er ? 1 : 0, b: er ? "marker" : this.tool, seed: 1 + ((Math.random() * 2147483000) | 0), p: [[lx, ly]], raw: [[lx, ly]], mk, op };
      const ut = !er && PIG() ? PIG().utensilFor(this.cur.b) : null;
      if (ut) this.cur.pig = PIG().begin({ w: CP_RES, h: CP_RES, base: this.snap, rgb: stuRgb(this.color), opacity: op, utensil: ut, mode: STU.pmode, size: w * CP_K, seed: this.cur.seed, region: mk ? stuMaskRegion(mk) : null, nib: null });
      this.segPaint(0);
    },
    segPaint(from) {
      const s = this.cur, p = s.p, g = this.lg;
      if (s.pig) { const P = PIG(); for (let i = from; i < p.length; i++) P.point(s.pig, p[i][0] * CP_K, p[i][1] * CP_K, 1); P.flush(s.pig, g); return; }
      if (!s.e && (DRW_FANCY[s.b] || s.mk || s.op < 1)) {
        let a = 1e9, b = 1e9, c = -1e9, d = -1e9; for (const q of p) { if (q[0] < a) a = q[0]; if (q[0] > c) c = q[0]; if (q[1] < b) b = q[1]; if (q[1] > d) d = q[1]; }
        const pad = s.w * 3 + 6, X0 = clamp(Math.floor((a - pad) * CP_K), 0, CP_RES), Y0 = clamp(Math.floor((b - pad) * CP_K), 0, CP_RES), X1 = clamp(Math.ceil((c + pad) * CP_K), 0, CP_RES), Y1 = clamp(Math.ceil((d + pad) * CP_K), 0, CP_RES);
        g.putImageData(this.snap, 0, 0, X0, Y0, Math.max(1, X1 - X0), Math.max(1, Y1 - Y0)); if (s.mk || s.op < 1) drw.renderStroke(g, s); else drwFancy(g, s); return;
      }
      for (let i = from; i < p.length; i++) {
        const x0 = i ? p[i - 1][0] : p[0][0], y0 = i ? p[i - 1][1] : p[0][1], x1 = p[i][0], y1 = p[i][1];
        if (s.e) { g.strokeStyle = g.fillStyle = "#ffffff"; g.lineWidth = s.w; g.lineCap = "round"; if (i === 0) { g.beginPath(); g.arc(x1, y1, s.w / 2, 0, TAU); g.fill(); } else { g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke(); } }
        else cloSeg(g, s, x0, y0, x1, y1, i === 0, i, 0);
      }
    },
    move(id, x, y) {
      if (id === this.pid && this.linePrev) {
        let [lx, ly] = this.toLocal(x, y); lx = clamp(lx, 0, 300); ly = clamp(ly, 0, 300);
        const lp = this.linePrev, [sx, sy] = drw.snapLine(lp.x0, lp.y0, lx, ly); lp.x1 = sx; lp.y1 = sy; return;
      }
      if (id !== this.pid || !this.cur) return;
      const s = this.cur, q = s.raw; let [lx, ly] = this.toLocal(x, y);
      lx = clamp(lx, 0, 300); ly = clamp(ly, 0, 300);
      const last = q[q.length - 1]; if (Math.hypot(lx - last[0], ly - last[1]) < 0.5) return;
      q.push([lx, ly]); const n = q.length, from = s.p.length;
      const a = n === 2 ? q[0] : [(q[n - 3][0] + q[n - 2][0]) / 2, (q[n - 3][1] + q[n - 2][1]) / 2], c = q[n - 2], b = [(q[n - 2][0] + q[n - 1][0]) / 2, (q[n - 2][1] + q[n - 1][1]) / 2];
      const len = Math.hypot(c[0] - a[0], c[1] - a[1]) + Math.hypot(b[0] - c[0], b[1] - c[1]), m = Math.max(1, Math.ceil(len / 0.9));
      for (let k = 1; k <= m; k++) { const t = k / m, u = 1 - t; s.p.push([u * u * a[0] + 2 * u * t * c[0] + t * t * b[0], u * u * a[1] + 2 * u * t * c[1] + t * t * b[1]]); }
      this.segPaint(from);
    },
    up(id) {
      if (id !== this.pid) return;
      this.pid = null;
      let s = null;
      if (this.linePrev) {
        const lp = this.linePrev; this.linePrev = null;
        const len = Math.hypot(lp.x1 - lp.x0, lp.y1 - lp.y0), pts = [];
        if (len < 1.5) pts.push([lp.x0, lp.y0], [lp.x0 + 0.01, lp.y0]);
        else { const n = Math.max(2, Math.ceil(len / 1.1)); for (let k = 0; k <= n; k++) pts.push([lp.x0 + (lp.x1 - lp.x0) * k / n, lp.y0 + (lp.y1 - lp.y0) * k / n]); }
        s = { c: lp.c, w: lp.w, e: 0, b: lp.b, ln: 1, seed: 1 + ((Math.random() * 2147483000) | 0), p: pts, mk: lp.mk || null, op: lp.op };
        drw.renderStroke(this.lg, s);
      } else if (this.cur) {
        s = this.cur; this.cur = null; const q = s.raw; delete s.raw;
        if (q.length > 1) {
          const e = q[q.length - 1], from = s.p.length, l = s.p[from - 1], m = Math.max(1, Math.ceil(Math.hypot(e[0] - l[0], e[1] - l[1]) / 1.1));
          for (let k = 1; k <= m; k++) s.p.push([l[0] + (e[0] - l[0]) * k / m, l[1] + (e[1] - l[1]) * k / m]);
          this.cur = s; this.segPaint(from); this.cur = null;
        }
        if (s.pig) { PIG().end(s.pig, this.lg); delete s.pig; }
      }
      const snap = this.snap; this.snap = null;
      if (!s || !snap) return;
      let a = 1e9, b = 1e9, c = -1e9, d = -1e9; for (const q of s.p) { if (q[0] < a) a = q[0]; if (q[0] > c) c = q[0]; if (q[1] < b) b = q[1]; if (q[1] > d) d = q[1]; }
      const R = CP_RES, pad = s.w * 3 + 6, X0 = clamp(Math.floor((a - pad) * CP_K), 0, R - 1), Y0 = clamp(Math.floor((b - pad) * CP_K), 0, R - 1), X1 = clamp(Math.ceil((c + pad) * CP_K), 0, R - 1), Y1 = clamp(Math.ceil((d + pad) * CP_K), 0, R - 1);
      const bw = X1 - X0 + 1, bh = Y1 - Y0 + 1, before = new ImageData(bw, bh), sd = snap.data, bd = before.data;
      for (let y = 0; y < bh; y++) { const o = ((y + Y0) * R + X0) * 4; bd.set(sd.subarray(o, o + bw * 4), y * bw * 4); }
      this.pushUndo({ x: X0, y: Y0, w: bw, h: bh, before, after: null });
      Sound.play("pop", { vol: 0.25, rate: 1.35 }); this.changed();
    },
    abortStroke() {
      if (this.cur && this.cur.pig) { PIG().cancel(this.cur.pig, null); delete this.cur.pig; }
      if (this.cur || this.linePrev) { if (this.snap) this.lg.putImageData(this.snap, 0, 0); }
      this.cur = null; this.linePrev = null; this.snap = null; this.pid = null;
    },
    stuCancel() {
      if (this.cur || this.linePrev) { this.abortStroke(); return; }
      if (this.fillT && performance.now() - this.fillT < 450 && this.undoSt.length) { const e = this.undoSt.pop(); this.lg.putImageData(e.before, e.x, e.y); this.pops = []; this.changed(); }
      this.fillT = 0;
    },
    // ---- studio adapter
    stuTool() { return this.tool; },
    stuSetTool(id) { this.tool = id; if (id !== "eraser") this.prevTool = id; if (id !== "fill" && id !== "eraser" && id !== "line") this.brush = id; this.save(); },
    stuColor() { return this.color; },
    stuSetColor(h) { this.color = String(h).toLowerCase(); if (this.tool === "eraser") this.tool = this.prevTool || "fill"; },
    stuWidth() { return this.cw; },
    stuSetWidth(w) { this.cw = w; this.save(); },
    stuLabel() { const p = this.page(); return p ? p.emoji + " " + p.name : "🌈 Color Pop"; },
    enter() { this.buildUI(); if (!this.loaded) { this.loaded = true; this.load(); this.renderSwatches(); } this.ensurePage(); this.layout(); this.refreshUI(); },
    leave() { this.abortStroke(); this.pops = []; this.disarm(); this.flushSave(); this.hideInkVector(); },
    layout() { STU.fit(this); },
    resize() { this.layout(); },
    update(dt) { this.t += dt; STU.rtick(this, dt); for (const q of this.pops) q.t += dt; this.pops = this.pops.filter((q) => q.t < 0.6); },
    shade(g, v, r) {
      if (!v) return null;
      const magic = v[0] === "m", c = magic ? v.slice(1) : v;
      if (!magic) return c;
      const gr = g.createLinearGradient(r[0], r[1], r[2], r[3]);
      gr.addColorStop(0, cpLight(c, 0.45)); gr.addColorStop(0.5, c); gr.addColorStop(1, cpLight(c, -0.18));
      return gr;
    },
    // gentle single ripple: one soft ring that grows and fades (never flashes, well under 3 flashes/sec)
    paintPop(g, q) {
      const k = clamp(q.t / 0.6, 0, 1), e = 1 - Math.pow(1 - k, 2);
      g.save();
      g.globalAlpha = (1 - k) * 0.55; g.strokeStyle = q.c; g.lineWidth = 3.2 * (1 - k) + 0.8;
      g.beginPath(); g.arc(q.x, q.y, 4 + e * (q.small ? 12 : 24), 0, TAU); g.stroke();
      if (!q.small) { g.globalAlpha = (1 - k) * 0.35; g.fillStyle = "#ffffff"; g.beginPath(); g.arc(q.x, q.y, 3 + e * 9, 0, TAU); g.fill(); }
      g.restore();
    },
    draw(c) {
      c.fillStyle = "#1a1d26"; c.fillRect(0, 0, W, H);
      if (!this.ensurePage()) return;
      const r = 12, x = this.ox, y = this.oy, A = this.A;
      c.save();
      c.shadowColor = "rgba(0,0,0,0.5)"; c.shadowBlur = 18; c.shadowOffsetY = 5; c.fillStyle = "#ffffff";
      c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + A, y, x + A, y + A, r); c.arcTo(x + A, y + A, x, y + A, r); c.arcTo(x, y + A, x, y, r); c.arcTo(x, y, x + A, y, r); c.closePath(); c.fill();
      c.shadowColor = "transparent"; c.shadowBlur = 0; c.shadowOffsetY = 0; c.clip();
      c.imageSmoothingEnabled = true; c.imageSmoothingQuality = "high";
      c.drawImage(this.rpl || this.layer, x, y, A, A);
      if (this.glow) { c.globalCompositeOperation = "soft-light"; c.globalAlpha = 0.6; c.drawImage(this.rpl || this.layer, x, y, A, A); c.globalCompositeOperation = "source-over"; c.globalAlpha = 1; }
      if (!(this.inkVecReady && this.artKind === "raster" && document.body.classList.contains("stu-cp"))) c.drawImage(this.glow ? this.glowLayer() : this.displayArt(), x, y, A, A);
      this.placeInkVector();
      if (this.linePrev) drw.paintLinePreview.call(this, c);
      c.translate(x, y); c.scale(this.S, this.S);
      for (const q of this.pops) this.paintPop(c, q);
      c.restore();
    },
    snapshotCanvas() {
      this.ensurePage();
      const pad = 56, out = document.createElement("canvas"); out.width = out.height = CP_RES + pad * 2;
      const g = out.getContext("2d");
      g.fillStyle = "#ffffff"; g.fillRect(0, 0, out.width, out.height);
      g.drawImage(this.layer, pad, pad);
      if (this.glow) { g.globalCompositeOperation = "soft-light"; g.globalAlpha = 0.6; g.drawImage(this.layer, pad, pad); g.globalCompositeOperation = "source-over"; g.globalAlpha = 1; }
      if (this.inkVecReady && this.artKind === "raster" && this.inkVec && this.inkVec.naturalWidth) g.drawImage(this.inkVec, pad, pad, CP_RES, CP_RES);
      else g.drawImage(this.glow ? this.glowLayer() : this.art, pad, pad);
      out.__shareScale = out.width / 420;
      return out;
    },
    // ---- read-only test helpers (no data leaves the device)
    debug() { const p = this.page(); return { page: p ? p.id : null, pages: this.pages.map((q) => q.id), newPages: this.pages.filter((q) => q.isNew).map((q) => q.id), idx: this.idx, pal: this.pal, color: this.color, glow: this.glow, magic: this.magic, tool: this.tool, brush: this.brush, cw: this.cw, undo: this.undoSt.length, redo: this.redoSt.length, S: this.S, ox: this.ox, oy: this.oy, A: this.A, z: this.vz || 1, regions: this.labN, prog: this.prog.slice(), res: CP_RES }; },
    px(lx, ly) { const x = clamp(Math.round(lx * CP_K), 0, CP_RES - 1), y = clamp(Math.round(ly * CP_K), 0, CP_RES - 1), d = this.lg.getImageData(x, y, 1, 1).data; return [d[0], d[1], d[2]]; },
    labelOf(lx, ly) { return this.lab ? this.lab[clamp(Math.round(ly * CP_K), 0, CP_RES - 1) * CP_RES + clamp(Math.round(lx * CP_K), 0, CP_RES - 1)] : 0; },
    interior(L) {
      const b = this.labBox[L], R = CP_RES, lab = this.lab; if (!b) return null;
      const same = (x, y) => x >= 0 && y >= 0 && x < R && y < R && lab[y * R + x] === L;
      let best = null, bestR = -1;
      for (let y = b.y0; y <= b.y1; y += 3) for (let x = b.x0; x <= b.x1; x += 3) {
        if (lab[y * R + x] !== L) continue;
        let r = 1; while (r < 30 && same(x + r, y) && same(x - r, y) && same(x, y + r) && same(x, y - r) && same(x + r * 0.7 | 0, y + r * 0.7 | 0) && same(x - r * 0.7 | 0, y - r * 0.7 | 0)) r += 2;
        if (r > bestR) { bestR = r; best = [x, y]; }
      }
      return best ? { lx: best[0] / CP_K, ly: best[1] / CP_K, r: bestR } : null;
    },
    regPoint(i) {
      const p = this.page(); if (!p || !p.regs[i] || !this.ensurePage()) return null;
      const cnt = new Map();
      for (let y = 1; y < 300; y += 2) for (let x = 1; x < 300; x += 2) { if (this.hit(x, y) !== i) continue; const L = this.labelOf(x, y); if (L && this.labBox[L].n >= 40) cnt.set(L, (cnt.get(L) || 0) + 1); }
      let L = 0, mx = 0; for (const [a, n] of cnt) if (n > mx) { mx = n; L = a; }
      if (!L) return null;
      const ip = this.interior(L); return ip ? { label: L, lx: ip.lx, ly: ip.ly, r: ip.r, x: this.ox + ip.lx * this.S, y: this.oy + ip.ly * this.S } : null;
    },
    namedPoint(name, nth) { const p = this.page(); if (!p) return null; let k = 0; for (let i = 0; i < p.regs.length; i++) if (p.regs[i].n === name && k++ === (nth || 0)) return this.regPoint(i); return null; },
    regionPoint(i) { return this.regPoint(i); },
  };
  function cpLight(hex, amt) {
    const n = parseInt(hex.slice(1), 16); let r = n >> 16, g = (n >> 8) & 255, b = n & 255;
    const t = amt > 0 ? 255 : 0, a = Math.abs(amt);
    r = Math.round(r + (t - r) * a); g = Math.round(g + (t - g) * a); b = Math.round(b + (t - b) * a);
    return "rgb(" + r + "," + g + "," + b + ")";
  }
  const cpBoxes = new WeakMap();
  function cpBox(rg) {
    if (cpBoxes.has(rg)) return cpBoxes.get(rg);
    let box = [0, 0, 300, 300];
    try { // sample bounds via hit context
      const c = document.createElement("canvas").getContext("2d");
      let x0 = 300, y0 = 300, x1 = 0, y1 = 0;
      for (let y = 1; y < 300; y += 4) for (let x = 1; x < 300; x += 4) if (c.isPointInPath(rg.p, x, y)) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
      if (x1 > x0 && y1 > y0) box = [x0, y0, x1, y1];
    } catch (e) {}
    cpBoxes.set(rg, box); return box;
  }

  // ---------------------------------------------------------------- xmas4 Coloring Studio: shared full-canvas studio for Color Pop + Learn to Draw
  // Top bar (Menu, picker, full screen, undo, share, more), left rail (size slider + tools + tray), bottom color bar
  // (shade slider, swatches with < >, rainbow wheel), and a two-finger pinch-zoom / pan viewport on a dark workspace.
  // 100% on-device: no camera, no photos, no uploads, no network.
  const STU_EXTRA = [["Black", "#141418"], ["Charcoal", "#4a4a55"], ["Gray", "#9a9aa6"], ["White", "#ffffff"], ["Chocolate", "#6b3e26"], ["Caramel", "#c68642"], ["Tan", "#e0ac69"], ["Peach", "#f6d7b0"],
    ["Forest", "#2e7d32"], ["Leaf", "#7cb342"], ["Navy", "#1f3a93"], ["Ocean", "#0288d1"], ["Plum", "#6a1b9a"], ["Ruby", "#c2185b"], ["Pumpkin", "#ef6c00"], ["Gold", "#f9a825"]];
  const STU_KEY = "saigesWorld.studio.v1", STU_ZMIN = 0.75, STU_ZMAX = 4.5;
  function stuHex(r, g, b) { return "#" + ((1 << 24) + (clamp(Math.round(r), 0, 255) << 16) + (clamp(Math.round(g), 0, 255) << 8) + clamp(Math.round(b), 0, 255)).toString(16).slice(1); }
  function stuHue(h) {
    h = ((h % 360) + 360) % 360; const x = 1 - Math.abs((h / 60) % 2 - 1); let r = 0, g = 0, b = 0;
    if (h < 60) { r = 1; g = x; } else if (h < 120) { r = x; g = 1; } else if (h < 180) { g = 1; b = x; } else if (h < 240) { g = x; b = 1; } else if (h < 300) { r = x; b = 1; } else { r = 1; b = x; }
    return [r * 255, g * 255, b * 255];
  }
  function stuShadeHex(hex, a) { return a ? p2shade(hex, a < 0 ? a * 0.85 : a * 0.88) : hex; }
  const STU = {
    built: false, on: false, m: null, full: false, base: "#ff2fa0", shade: 0, dpal: "draw", swKey: "",
    pts: new Map(), drawId: null, t0: 0, pinch: null, ignore: false, szDrag: null, whDrag: null, lockOn: false, op: 1, replay: null, lastReplay: null, pmode: "even", hid: null, hidView: null,
    MAIN: [["fill", "🪣", "Fill"], ["brush", "🖌️", "Brush"], ["pencil", "✏️", "Pencil"], ["marker", "🖊️", "Marker"], ["eraser", "🧽", "Eraser"], ["pan", "✋", "Pan"]],
    MORE: [["pastel", "🖍️", "Crayon"], ["glitter", "✨", "Glitter"], ["paint", "🎨", "Paint"], ["spray", "💨", "Spray"], ["rainbow", "🌈", "Rainbow"], ["neon", "⚡", "Neon"], ["stars", "⭐", "Stars"], ["pen", "✒️", "Fine Pen"], ["watercolor", "💧", "Watercolor"], ["calligraphy", "🪶", "Calligraphy"], ["oil", "🖌️", "Oil Paint"], ["charcoal", "🪨", "Charcoal"], ["line", "📏", "Line"]],
    // Color Pop: the full unified real-media toolset (the same collection as every other world), one scrollable rail
    CP_MAIN: [["fill", "🪣", "Fill", "Tap to Fill"], ["marker", "🖊️", "Marker", "Chisel Marker"], ["pencil", "✏️", "Pencil", "Colored Pencil"], ["brush", "🖌️", "Brush", "Paintbrush"], ["pastel", "🖍️", "Crayon", "Waxy Crayon"],
      ["watercolor", "💧", "Water", "Watercolor Wash"], ["chalk", "🩰", "Chalk", "Pastel Chalk"], ["charcoal", "🪨", "Charcoal", "Charcoal Sketch"], ["calligraphy", "🪶", "Nib", "Calligraphy Nib"],
      ["glitter", "✨", "Gel Pen", "Glitter Gel Pen"], ["airbrush", "🌫️", "Airbrush", "Soft Airbrush"], ["rainbow", "🌈", "Rainbow", "Rainbow Brush"], ["impasto", "🎨", "Oil Paint", "Oil Paint (Impasto)"],
      ["foil", "🪙", "Foil", "Metallic Foil Pen"], ["smudge", "🫳", "Blend", "Color Blender"], ["neon", "⚡", "Neon", "Neon Highlighter"], ["splatter", "💦", "Splatter", "Fine Splatter Mist"],
      ["pen", "✒️", "Fine Pen", "Fine Pen"], ["stipple", "⚫", "Stipple", "Dotted Stipple"], ["eraser", "🧽", "Eraser", "Eraser"], ["pan", "✋", "Pan", "Pan"]],
    CP_MORE: [["paint", "🎨", "Paint"], ["spray", "💨", "Spray"], ["stars", "⭐", "Stars"], ["line", "📏", "Line"]],
    railMain(m) { return m === "colorpop" ? this.CP_MAIN : this.MAIN; },
    railMore(m) { return m === "colorpop" ? this.CP_MORE : this.MORE; },
    buildRail(m) {
      if (!this.built || this.railM === m) return; this.railM = m;
      const tools = $("stuTools"), tray = $("stuTray"), plus = $("stuPlus");
      for (const b of [...tools.querySelectorAll(".stu-tool[data-t]")]) b.remove();
      tray.textContent = "";
      for (const t of this.railMain(m)) tools.insertBefore(this.mkTool(t), plus);
      for (const t of this.railMore(m)) tray.appendChild(this.mkTool(t));
      plus.title = m === "colorpop" ? "More fun brushes" : "More brushes"; plus.setAttribute("aria-label", plus.title);
    },
    PALS: { draw: ["draw", "neon", "pastel", "rainbow", "classic"], colorpop: ["neon", "pastel", "rainbow", "classic"] },
    PAL_LABEL: { draw: "✏️ Draw", neon: "🌈 Neon Pop", pastel: "🍡 Pastel Pop", rainbow: "🎨 Rainbow", classic: "🖍️ Classic" },
    md() { return this.m === "draw" ? drw : this.m === "colorpop" ? cpop : null; },
    build() {
      if (this.built) return; this.built = true;
      try { const v = JSON.parse(localStorage.getItem(STU_KEY) || "null"); if (v && this.PALS.draw.includes(v.dpal)) this.dpal = v.dpal; if (v) { this.lockOn = !!v.lock; if (isFinite(v.op)) this.op = clamp(Number(v.op), 0.1, 1); this.pmode = v.pm === "layer" ? "layer" : "even"; } } catch (e) {}
      const mkTool = (t) => {
        const [id, em, nm] = t, full = t[3] || nm, b = drwMk("stu-btn stu-tool", "", full); b.dataset.t = id; b.title = full; b.setAttribute("aria-pressed", "false");
        const i = document.createElement("span"); i.className = "stu-ti"; i.textContent = em; i.setAttribute("aria-hidden", "true");
        const l = document.createElement("span"); l.className = "stu-tl"; l.textContent = nm; l.setAttribute("aria-hidden", "true");
        b.append(i, l);
        b.addEventListener("click", () => {
          unlock(); const md = this.md(); if (!md) return;
          this.panMode = id === "pan";
          if (id !== "pan") md.stuSetTool(id); USAGE.tool(id); this.closeTray(); this.refresh(); Sound.play("pop", { vol: 0.25, rate: 1.15 });
          if (id === "pan") md.say("✋ Pan! Drag with one finger to move the page");
          else if (id === "fill") md.say("🪣 Fill! Tap any space to fill it with color");
          else if (id === "line") md.say("📏 Line! Drag to draw a straight line");
          else if (id === "eraser") md.say("🧽 Eraser");
        });
        return b;
      };
      this.mkTool = mkTool; const tools = $("stuTools");
      const plus = drwMk("stu-btn stu-tool stu-plus", "", "More brushes"); plus.id = "stuPlus"; plus.setAttribute("aria-expanded", "false"); plus.setAttribute("aria-controls", "stuTray");
      plus.innerHTML = '<span class="stu-ti" aria-hidden="true">＋</span><span class="stu-tl" aria-hidden="true">More</span>';
      plus.addEventListener("click", () => { unlock(); this.toggleTray(); Sound.play("pop", { vol: 0.2, rate: 1.2 }); });
      tools.appendChild(plus);
      this.railM = null; this.buildRail("draw");
      // vertical brush-size slider (custom, touch friendly)
      const sz = $("stuSize");
      const setFromY = (cy) => { const r = sz.getBoundingClientRect(), t = clamp((cy - r.top - 8) / Math.max(1, r.height - 16), 0, 1); this.setWidth(30 - t * 28.5); };
      sz.addEventListener("pointerdown", (e) => { e.preventDefault(); unlock(); try { sz.setPointerCapture(e.pointerId); } catch (_) {} this.szDrag = e.pointerId; setFromY(e.clientY); });
      sz.addEventListener("pointermove", (e) => { if (this.szDrag === e.pointerId) setFromY(e.clientY); });
      const szEnd = (e) => { if (this.szDrag === e.pointerId) this.szDrag = null; };
      sz.addEventListener("pointerup", szEnd); sz.addEventListener("pointercancel", szEnd);
      sz.addEventListener("keydown", (e) => { const md = this.md(); if (!md) return; const w = md.stuWidth(); if (e.key === "ArrowUp" || e.key === "ArrowRight") { this.setWidth(w + 1); e.preventDefault(); } else if (e.key === "ArrowDown" || e.key === "ArrowLeft") { this.setWidth(w - 1); e.preventDefault(); } });
      // rail utilities
      $("stuPal").addEventListener("click", () => { unlock(); this.cyclePal(); });
      $("stuRedo").addEventListener("click", () => { unlock(); const md = this.md(); if (md) { md.redo(); this.refresh(); } });
      $("stuReset").addEventListener("click", () => { unlock(); this.resetView(); Sound.play("pop", { vol: 0.2, rate: 1 }); });
      // top bar
      $("stuClose").addEventListener("click", () => { unlock(); this.setFull(false); showHub(); Sound.play("pop", { vol: 0.35, rate: 0.9 }); });
      $("stuPicker").addEventListener("click", () => { unlock(); this.openMore(true); Sound.play("pop", { vol: 0.3, rate: 1.2 }); });
      $("stuFull").addEventListener("click", () => { unlock(); this.setFull(!this.full); Sound.play("pop", { vol: 0.3, rate: this.full ? 1.3 : 0.9 }); });
      $("stuUndo").addEventListener("click", () => { unlock(); const md = this.md(); if (md) { md.undo(); this.refresh(); } });
      $("stuShare").addEventListener("click", () => { unlock(); $("shareBtn").click(); });
      $("stuMore").addEventListener("click", () => { unlock(); this.openMore(false); Sound.play("pop", { vol: 0.3, rate: 1.2 }); });
      // xmas5: Art Replay movie, Stay-Inside-the-Lines lock, opacity slider
      $("stuReplay").addEventListener("click", () => { unlock(); this.startReplay(); });
      $("stuReplayBadge").addEventListener("click", () => { unlock(); this.stopReplay(false); });
      $("stuLock").addEventListener("click", () => { unlock(); this.toggleLock(); });
      $("stuPMode").addEventListener("click", () => { unlock(); this.setPMode(this.pmode === "layer" ? "even" : "layer"); });
      if (window.StudioCore && window.StudioCore.HideTools) {
        this.hid = window.StudioCore.HideTools({ root: document.body, cls: "stu-hidetools", button: $("stuHide"), host: stage, pillText: "🎨 Show Tools", pillClass: "stu-showpill",
          onChange: (h) => {
            const md = this.md(); this.closeTray(); this.closeWheel(); this.closeMore();
            if (h && md) this.hidView = { md, vz: md.vz, vx: md.vx, vy: md.vy };
            resize();
            const hv = this.hidView; if (!h && hv && hv.md === md) { md.vz = hv.vz; md.vx = hv.vx; md.vy = hv.vy; this.apply(md); this.hidView = null; }
            if (!h) this.refresh();
            Sound.play("pop", { vol: 0.28, rate: h ? 1.25 : 0.95 });
          } });
      }
      $("stuOpacity").addEventListener("input", (e) => { this.setOp(Number(e.target.value) / 100); });
      for (const id of ["stuRail", "stuBottom"]) $(id).addEventListener("pointerdown", () => this.stopReplay(false), true);
      for (const id of ["stuUndo", "stuPicker", "stuMore", "stuFull"]) $(id).addEventListener("pointerdown", () => this.stopReplay(false), true);
      // bottom color bar
      $("stuShade").addEventListener("input", (e) => { this.setShade(Number(e.target.value) / 100); });
      $("stuSwL").addEventListener("click", () => { unlock(); this.scrollSw(-1); });
      $("stuSwR").addEventListener("click", () => { unlock(); this.scrollSw(1); });
      $("stuWheelBtn").addEventListener("click", () => { unlock(); this.closeWheel(); if (X6.cs.isOpen()) X6.cs.close(); else X6.cs.open(); });
      $("stuWheelClose").addEventListener("click", () => this.closeWheel());
      const wh = $("stuWheel");
      const pickW = (e) => {
        const r = wh.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2, R = r.width / 2 - 4;
        let dx = e.clientX - cx, dy = e.clientY - cy; const d0 = Math.hypot(dx, dy); if (d0 > R) { dx *= R / d0; dy *= R / d0; }
        const s = Math.min(1, Math.hypot(dx, dy) / R), hue = (Math.atan2(dx, -dy) * 180 / Math.PI + 360) % 360, c = stuHue(hue);
        const hex = stuHex(255 + (c[0] - 255) * s, 255 + (c[1] - 255) * s, 255 + (c[2] - 255) * s);
        const dot = $("stuWheelDot"); dot.style.left = (r.width / 2 + dx) + "px"; dot.style.top = (r.height / 2 + dy) + "px"; dot.style.background = hex;
        this.setBase(hex);
      };
      wh.addEventListener("pointerdown", (e) => { e.preventDefault(); unlock(); try { wh.setPointerCapture(e.pointerId); } catch (_) {} this.whDrag = e.pointerId; pickW(e); });
      wh.addEventListener("pointermove", (e) => { if (this.whDrag === e.pointerId) pickW(e); });
      const whEnd = (e) => { if (this.whDrag === e.pointerId) { this.whDrag = null; Sound.play("pop", { vol: 0.25, rate: 1.3 }); } };
      wh.addEventListener("pointerup", whEnd); wh.addEventListener("pointercancel", whEnd);
      $("stuZOut").addEventListener("click", () => { unlock(); this.zoomBy(1 / 1.25); });
      $("stuZIn").addEventListener("click", () => { unlock(); this.zoomBy(1.25); });
      $("stuZPct").addEventListener("click", () => { unlock(); this.resetView(); });
      // More sheet
      $("stuMoreClose").addEventListener("click", () => this.closeMore());
      $("stuBackdrop").addEventListener("click", () => this.closeMore());
      $("stuMoreSheet").addEventListener("click", (e) => {
        if (e.target.closest(".drw-tab, .cp-page")) setTimeout(() => this.closeMore(), 140);
        const qs = e.target.closest(".stu-qs"); if (!qs) return;
        unlock(); const go = qs.dataset.qs; this.closeMore();
        if (go === "menu") { this.setFull(false); showHub(); } else if (go !== mode) enterGame(go);
        Sound.play("pop", { vol: 0.35, rate: 1.1 });
      });
      const px = (txt, label, fn) => { const b = drwMk("mini-pill stu-proxy", txt, label); b.addEventListener("click", () => { unlock(); fn(); }); return b; };
      const mv = (host, ...ids) => { const h = $(host); for (const id of ids) { const e = typeof id === "string" ? $(id) : id; if (e && h) h.appendChild(e); } };
      // Learn to Draw: lesson strip near the canvas + full controls in More
      mv("stuStepRow", "drwBack", "drwStep", "drwNext", "drwDemo"); mv("stuTipRow", "drwTip");
      mv("stuDRWLessons", "drwPacks", "drwLessons");
      mv("stuDRWSteps", "drwStageRow",
        px("◀ Back", "Previous step", () => $("drwBack").click()), px("Next Step ▶", "Next step", () => $("drwNext").click()),
        px("▶ Demo", "Replay the ghost pencil demo", () => { this.closeMore(); $("drwDemo").click(); }),
        "drwGuide", "drwMemory", "drwMemBadge", document.querySelector('.tut-ctl[data-tut="draw"]'));
      mv("stuDRWArt", "drwSave", "drwGalBtn", "drwBadgeBtn", "drwStickerBtn", "drwClear");
      for (const id of ["drwGalBtn", "drwBadgeBtn", "drwStickerBtn"]) $(id).addEventListener("click", () => this.closeMore());
      // Color Pop: pages, palettes and effects in More
      mv("stuCPPages", "cpPages"); mv("stuCPPals", "cpPals"); mv("stuCPFx", "cpGlow", "cpMagic", "cpClear", "cpProgress");
      // desktop zoom (ctrl/trackpad pinch or mouse wheel) + keep iOS page-zoom gestures off the studio
      canvas.addEventListener("wheel", (e) => {
        if (!this.on) return; e.preventDefault();
        const [x, y] = pos(e), md = this.md(); if (!md) return;
        this.zoomTo(md, (md.vz || 1) * Math.exp(-e.deltaY * (e.ctrlKey ? 0.012 : 0.0018)), x, y);
      }, { passive: false });
      document.addEventListener("gesturestart", (e) => { if (this.on) e.preventDefault(); });
      document.addEventListener("keydown", (e) => { if (e.key === "Escape" && this.on) { this.closeMore(); this.closeWheel(); this.closeTray(); } });
      document.addEventListener("visibilitychange", () => { if (document.hidden) cpop.flushSave(); });
    },
    savePrefs() { try { localStorage.setItem(STU_KEY, JSON.stringify({ v: 1, dpal: this.dpal, lock: this.lockOn ? 1 : 0, op: this.op, pm: this.pmode })); } catch (e) {} },
    opv() { return this.op >= 0.1 && this.op <= 1 ? this.op : 1; },
    setOp(v) { this.op = clamp(Math.round(v * 20) / 20, 0.1, 1); this.savePrefs(); this.refresh(); },
    setPMode(m) {
      this.pmode = m === "layer" ? "layer" : "even"; this.savePrefs(); this.refresh(); Sound.play("pop", { vol: 0.3, rate: this.pmode === "layer" ? 1.1 : 1.3 });
      const md = this.md(); if (md) md.say(this.pmode === "layer" ? "🖍️ Layer: color over a spot again to shade it deeper" : "🎯 Even: fix missed spots and they match, no dark edges");
    },
    toggleLock() {
      this.lockOn = !this.lockOn; this.savePrefs(); this.refresh(); Sound.play("pop", { vol: 0.3, rate: this.lockOn ? 1.35 : 0.9 });
      const md = this.md(); if (md) md.say(this.lockOn ? "🔒 Stay-Inside-the-Lines is ON! Brushes stay in the space you start in" : "🔓 Lines lock off: brushes go anywhere");
    },
    syncX5(md) {
      const lk = $("stuLock"); lk.classList.toggle("active", this.lockOn); lk.setAttribute("aria-pressed", this.lockOn ? "true" : "false");
      lk.querySelector(".stu-ti").textContent = this.lockOn ? "🔒" : "🔓";
      const pct = Math.round(this.opv() * 100), op = $("stuOpacity"); if (Number(op.value) !== pct) op.value = String(pct);
      $("stuOpVal").textContent = pct + "%"; op.setAttribute("aria-valuetext", pct + "% solid");
      const pm = $("stuPMode"), lay = this.pmode === "layer"; pm.classList.toggle("active", lay); pm.setAttribute("aria-pressed", lay ? "true" : "false");
      pm.querySelector(".stu-ti").textContent = lay ? "🖍️" : "🎯"; pm.querySelector(".stu-tl").textContent = lay ? "Layer" : "Even";
      pm.setAttribute("aria-label", lay ? "Color mode: Layer, passes shade deeper. Tap for Even" : "Color mode: Even, touch-ups match. Tap for Layer");
      const er = md && md.stuTool() === "eraser"; $("stuSizeDot").style.opacity = er ? "1" : String(Math.max(0.15, this.opv()));
    },
    // ---- xmas5 Art Replay movie: plays the saved steps fast on a separate canvas, then hands the exact live art back
    startReplay() {
      const md = this.md(); if (!md) return; this.closeTray(); this.closeWheel();
      if (this.replay) { this.stopReplay(false); return; }
      const live = md === cpop ? (cpop.ensurePage() ? cpop.layer : null) : drw.paper, mv = md.mv;
      if (!live || !mv || !mv.steps.length) { md.say("Color something first, then tap ▶ to watch your art movie! 🎬"); Sound.play("pop", { vol: 0.25, rate: 0.9 }); return; }
      const w = live.width, h = live.height, C = stuCanvas(w, h), F = stuCanvas(w, h), cg = C.getContext("2d");
      cg.fillStyle = "#ffffff"; cg.fillRect(0, 0, w, h);
      const n = mv.steps.length;
      this.replay = { md, live, C, F, steps: mv.steps.slice(), base: mv.base, i: mv.base ? -1 : 0, t: 0, per: clamp(7 / n, 0.06, 0.6), k: w / 300, frames: 0, tmp: null, exact: null };
      md.rpl = F; this.rframe();
      $("stuReplayBadge").hidden = false; const b = $("stuReplay"); b.classList.add("active"); b.setAttribute("aria-pressed", "true");
      md.say("🎬 Your art movie! Tap the picture to stop"); Sound.play("pop", { vol: 0.35, rate: 1.3 });
    },
    rdur(r) { return r.i < 0 ? 0.45 : r.i >= r.steps.length ? 0.8 : r.per; },
    rtick(md, dt) {
      const r = this.replay; if (!r || r.md !== md) return;
      r.t += dt;
      if (r.t >= this.rdur(r)) {
        const cg = r.C.getContext("2d");
        if (r.i < 0) cg.drawImage(r.base, 0, 0);
        else if (r.i < r.steps.length) { const st = r.steps[r.i]; cg.drawImage(st.c, st.x, st.y); }
        else { this.stopReplay(true); return; }
        r.i++; r.t = 0;
        if (r.i === r.steps.length) { r.exact = stuSame(r.C, r.live); cg.drawImage(r.live, 0, 0); }
      }
      this.rframe();
    },
    rframe() {
      const r = this.replay; if (!r) return; r.frames++;
      const fg = r.F.getContext("2d"); fg.globalAlpha = 1; fg.globalCompositeOperation = "source-over"; fg.drawImage(r.C, 0, 0);
      const u = clamp(r.t / this.rdur(r), 0, 1), e = u * u * (3 - 2 * u);
      if (r.i < 0) { fg.globalAlpha = e; fg.drawImage(r.base, 0, 0); fg.globalAlpha = 1; }
      else if (r.i < r.steps.length) {
        const st = r.steps[r.i];
        if (st.pts) {
          if (!r.tmp || r.tmp.width < st.w || r.tmp.height < st.h) r.tmp = stuCanvas(Math.max(st.w, r.tmp ? r.tmp.width : 0), Math.max(st.h, r.tmp ? r.tmp.height : 0));
          const tg = r.tmp.getContext("2d"), k = r.k, n = Math.max(1, Math.ceil(st.pts.length * e));
          tg.setTransform(1, 0, 0, 1, 0, 0); tg.globalCompositeOperation = "source-over"; tg.clearRect(0, 0, st.w, st.h);
          tg.strokeStyle = "#000"; tg.lineCap = tg.lineJoin = "round"; tg.lineWidth = (st.pw * 3 + 8) * k * 2;
          tg.beginPath(); tg.moveTo(st.pts[0][0] * k - st.x, st.pts[0][1] * k - st.y); for (let i = 1; i < n; i++) tg.lineTo(st.pts[i][0] * k - st.x, st.pts[i][1] * k - st.y); if (n === 1) tg.lineTo(st.pts[0][0] * k - st.x + 0.5, st.pts[0][1] * k - st.y); tg.stroke();
          tg.globalCompositeOperation = "source-in"; tg.drawImage(st.c, 0, 0); tg.globalCompositeOperation = "source-over";
          fg.drawImage(r.tmp, 0, 0, st.w, st.h, st.x, st.y, st.w, st.h);
          const hp = st.pts[n - 1]; fg.fillStyle = "rgba(255,255,255,0.92)"; fg.beginPath(); fg.arc(hp[0] * k, hp[1] * k, Math.max(7, st.pw * k * 0.7), 0, TAU); fg.fill(); fg.strokeStyle = "rgba(255,95,168,0.85)"; fg.lineWidth = 3; fg.stroke();
        } else { fg.globalAlpha = e; fg.drawImage(st.c, st.x, st.y); fg.globalAlpha = 1; }
      }
      const pr = $("stuReplayProg"); if (pr) pr.textContent = clamp(r.i + 1, 0, r.steps.length) + "/" + r.steps.length;
    },
    stopReplay(done) {
      const r = this.replay; if (!r) return; this.replay = null; r.md.rpl = null;
      this.lastReplay = { steps: r.steps.length, frames: r.frames, exact: r.exact === true, done: !!done };
      if (this.built) { $("stuReplayBadge").hidden = true; const b = $("stuReplay"); b.classList.remove("active"); b.setAttribute("aria-pressed", "false"); }
      if (done) { r.md.say("🎬 The end! Your masterpiece ✨"); Sound.play("pop", { vol: 0.3, rate: 1.5 }); }
    },
    setMode(m) {
      this.stopReplay(false);
      const on = m === "draw" || m === "colorpop";
      if (on) this.build();
      this.pts.clear(); this.drawId = null; this.pinch = null; this.ignore = false;
      this.on = on; this.m = on ? m : null;
      document.body.classList.toggle("stu", on);
      document.body.classList.toggle("stu-cp", m === "colorpop");
      document.body.classList.toggle("stu-drw", m === "draw");
      if (!on && this.full) { this.full = false; document.body.classList.remove("stu-full"); }
      if (!on && this.hid && this.hid.hidden) { this.hidView = null; this.hid.set(false); }
      if (!this.built) return;
      for (const id of ["stuTop", "stuRail", "stuBottom"]) $(id).hidden = !on;
      this.closeTray(); this.closeWheel(); this.closeMore();
      if (on) this.buildRail(m);
      $("stuSteps").hidden = true;
      $("stuMoreCP").hidden = m !== "colorpop"; $("stuMoreDRW").hidden = m !== "draw";
      if (on) { const md = this.md(); this.base = String(md.stuColor()).toLowerCase(); this.shade = 0; $("stuShade").value = "0"; this.renderSwatches(); }
    },
    palId() { return this.m === "colorpop" ? cpop.pal : this.dpal; },
    palColors() {
      const id = this.palId(), base = id === "draw" ? DRW_COLORS : (CP_PALS[id] || CP_PALS.neon), seen = new Set(), out = [];
      for (const [n, h] of base.concat(STU_EXTRA)) { const k = h.toLowerCase(); if (seen.has(k)) continue; seen.add(k); out.push([n, k]); }
      return out;
    },
    renderSwatches() {
      const box = $("stuSwatches"); box.textContent = ""; this.swKey = this.m + ":" + this.palId();
      for (const [name, hex] of this.palColors()) {
        const b = drwMk("stu-sw", "", name); b.dataset.c = hex; b.style.setProperty("--c", hex); b.setAttribute("aria-pressed", "false");
        b.addEventListener("click", () => { unlock(); this.setBase(hex); Sound.play("pop", { vol: 0.25, rate: 1.25 }); });
        box.appendChild(b);
      }
      box.scrollLeft = 0;
    },
    cyclePal() {
      const md = this.md(); if (!md) return;
      const list = this.PALS[this.m], nx = list[(list.indexOf(this.palId()) + 1) % list.length];
      if (this.m === "colorpop") cpop.setPal(nx); else { this.dpal = nx; this.savePrefs(); }
      this.renderSwatches(); const first = this.palColors()[0]; if (first && this.m === "draw") this.setBase(first[1]); else this.refresh();
      md.say(this.PAL_LABEL[nx] + " colors! 🎨"); Sound.play("pop", { vol: 0.3, rate: 1.2 });
    },
    setBase(hex) { this.base = String(hex).toLowerCase(); this.shade = 0; $("stuShade").value = "0"; this.applyColor(); },
    setShade(a) { this.shade = clamp(a, -1, 1); this.applyColor(); },
    applyColor() { const md = this.md(); if (!md) return; md.stuSetColor(stuShadeHex(this.base, this.shade)); if (md === drw) drw.refreshTools(); else cpop.refreshUI(); this.refresh(); },
    scrollSw(d) { const b = $("stuSwatches"); b.scrollBy({ left: d * Math.max(90, b.clientWidth * 0.7), behavior: "smooth" }); },
    setWidth(w) { const md = this.md(); if (!md) return; md.stuSetWidth(clamp(Math.round(w * 2) / 2, 1.5, 30)); this.refresh(); },
    toggleTray() { const t = $("stuTray"), open = t.hidden; this.closeWheel(); t.hidden = !open; $("stuPlus").setAttribute("aria-expanded", open ? "true" : "false"); $("stuPlus").classList.toggle("open", open); },
    closeTray() { if (!this.built) return; $("stuTray").hidden = true; const p = $("stuPlus"); if (p) { p.setAttribute("aria-expanded", "false"); p.classList.remove("open"); } },
    openWheel() { this.closeTray(); $("stuWheelPop").hidden = false; $("stuWheelBtn").setAttribute("aria-expanded", "true"); },
    closeWheel() { if (!this.built) return; $("stuWheelPop").hidden = true; $("stuWheelBtn").setAttribute("aria-expanded", "false"); },
    openMore(pick) {
      this.closeWheel(); this.closeTray();
      const sh = $("stuMoreSheet"); $("stuMoreTitle").textContent = this.m === "colorpop" ? "🌈 Color Pop · More" : "✏️ Learn to Draw · More";
      $("stuBackdrop").hidden = false; sh.hidden = false; sh.scrollTop = 0;
      const act = sh.querySelector(this.m === "colorpop" ? ".cp-page.active" : ".drw-tab.active");
      if (pick && act && act.scrollIntoView) { try { act.scrollIntoView({ block: "nearest" }); } catch (e) {} }
      try { $("stuMoreClose").focus({ preventScroll: true }); } catch (e) {}
    },
    closeMore() { if (!this.built) return; $("stuMoreSheet").hidden = true; $("stuBackdrop").hidden = true; },
    setFull(on) {
      this.full = !!on && this.on; document.body.classList.toggle("stu-full", this.full);
      if (this.built) { const b = $("stuFull"); b.classList.toggle("active", this.full); b.setAttribute("aria-pressed", this.full ? "true" : "false"); b.setAttribute("aria-label", this.full ? "Exit full screen" : "Full screen canvas"); }
      resize();
    },
    // ---- viewport: fit the page into the free space between the bars, then zoom/pan around it
    fit(md) {
      const act = this.on && this.built && md === this.md() && !(this.hid && this.hid.hidden);
      let x = 8, y = 8, w = W - 16, h = H - 16;
      if (act) {
        const sr = stage.getBoundingClientRect(), top = $("stuTop").getBoundingClientRect(), st = $("stuSteps"), rail = $("stuRail"), bot = $("stuBottom").getBoundingClientRect();
        let yTop = top.bottom - sr.top + 6;
        if (!st.hidden) yTop = st.getBoundingClientRect().bottom - sr.top + 6;
        const botGap = Math.max(0, sr.bottom - bot.top) + 6;
        rail.style.top = yTop + "px"; rail.style.bottom = botGap + "px"; $("stuTray").style.top = yTop + "px";
        rail.classList.remove("compact", "tight");
        if (rail.scrollHeight > rail.clientHeight + 1) rail.classList.add("compact");
        if (rail.scrollHeight > rail.clientHeight + 1) rail.classList.add("tight");
        stage.style.setProperty("--stu-bot", botGap + "px");
        const rr = rail.getBoundingClientRect();
        x = rr.right - sr.left + 6; y = yTop; w = W - x - 6; h = H - botGap - y;
      }
      const A = Math.max(80, Math.min(w, h));
      md.fitA = A; md.fcx = x + w / 2; md.fcy = y + h / 2;
      if (md.vz == null) { md.vz = 1; md.vx = 0; md.vy = 0; }
      this.clampView(md); this.apply(md);
    },
    apply(md) { const A = md.fitA * (md.vz || 1); md.A = A; md.S = A / 300; md.ox = md.fcx - A / 2 + (md.vx || 0); md.oy = md.fcy - A / 2 + (md.vy || 0); },
    clampView(md) {
      const z = md.vz || 1;
      if (z <= 1.001) { md.vx = 0; md.vy = 0; return; }
      const A = md.fitA * z;
      const bx = md.fcx - A / 2, by = md.fcy - A / 2;
      if (A <= W + 0.5) md.vx = 0;
      else {
        const lo = W - md.fcx - A / 2, hi = A / 2 - md.fcx;
        md.vx = clamp(md.vx || 0, Math.min(lo, hi), Math.max(lo, hi));
      }
      if (A <= H + 0.5) md.vy = 0;
      else {
        const lo = H - md.fcy - A / 2, hi = A / 2 - md.fcy;
        md.vy = clamp(md.vy || 0, Math.min(lo, hi), Math.max(lo, hi));
      }
    },
    zoomTo(md, z, sx, sy) {
      z = clamp(z, STU_ZMIN, STU_ZMAX);
      const lx = (sx - md.ox) / md.S, ly = (sy - md.oy) / md.S, A = md.fitA * z;
      md.vz = z; md.vx = sx - lx * (A / 300) - (md.fcx - A / 2); md.vy = sy - ly * (A / 300) - (md.fcy - A / 2);
      this.clampView(md); this.apply(md); this.syncZoom();
    },
    zoomBy(f) { const md = this.md(); if (!md) return; this.zoomTo(md, (md.vz || 1) * f, md.fcx, md.fcy); Sound.play("pop", { vol: 0.2, rate: f > 1 ? 1.25 : 0.9 }); },
    resetView(md) { md = md || this.md(); if (!md) return; md.vz = 1; md.vx = 0; md.vy = 0; if (md.fitA) this.apply(md); this.syncZoom(); },
    syncZoom() { if (!this.built || !this.on) return; const md = this.md(), z = md ? md.vz || 1 : 1; $("stuZPct").textContent = Math.round(z * 100) + "%"; $("stuReset").classList.toggle("active", Math.abs(z - 1) > 0.01 || !!(md && (md.vx || md.vy))); },
    // ---- gestures: 1 finger = fill/draw, 2 fingers = pinch-zoom + pan (a stroke that just started is cancelled)
    pdown(id, x, y) {
      const md = this.md(); if (!md) return;
      if (this.replay) { this.stopReplay(false); return; }
      this.pts.set(id, [x, y]); this.closeTray(); this.closeWheel();
      if (this.pts.size === 1) {
        this.ignore = false; this.multi = false; this.drawId = id; this.t0 = performance.now();
        this.g0 = { x, y, moved: 0 };
        this.pendingFill = null; this.pan1 = null;
        const tool = this.panMode ? "pan" : md.stuTool();
        if (tool === "pan") { this.pan1 = { x, y, vx: md.vx || 0, vy: md.vy || 0 }; this.refresh(); return; }
        if (tool === "fill") { this.pendingFill = { id, x, y }; this.refresh(); return; }
        md.down(id, x, y); this.refresh(); return;
      }
      if (this.pts.size >= 2) {
        this.multi = true;
        this.pendingFill = null;
        this.pan1 = null;
        if (this.drawId != null) { md.stuCancel(); if (md.abortStroke) md.abortStroke(); this.drawId = null; }
        const [a, b] = [...this.pts.values()], mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2;
        this.pinch = { d0: Math.max(12, Math.hypot(a[0] - b[0], a[1] - b[1])), z0: md.vz || 1, lx: (mx - md.ox) / md.S, ly: (my - md.oy) / md.S, engaged: false };
        this.refresh();
      }
    },
    pmove(id, x, y) {
      if (!this.pts.has(id)) return; this.pts.set(id, [x, y]);
      const md = this.md(); if (!md) return;
      if (this.g0 && id === this.drawId) this.g0.moved = Math.max(this.g0.moved, Math.hypot(x - this.g0.x, y - this.g0.y));
      if (this.pinch && this.pts.size >= 2) {
        const [a, b] = [...this.pts.values()], mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2, p = this.pinch;
        // anti-auto-zoom: a resting palm / accidental second finger must not zoom; require a deliberate pinch (> 28px span change)
        if (!p.engaged) {
          if (Math.abs(Math.hypot(a[0] - b[0], a[1] - b[1]) - p.d0) <= 28) return;
          p.engaged = true; p.d0 = Math.max(12, Math.hypot(a[0] - b[0], a[1] - b[1])); p.z0 = md.vz || 1;
          p.lx = (mx - md.ox) / md.S; p.ly = (my - md.oy) / md.S;
        }
        const z = clamp(p.z0 * Math.hypot(a[0] - b[0], a[1] - b[1]) / p.d0, STU_ZMIN, STU_ZMAX), A = md.fitA * z;
        md.vz = z; md.vx = mx - p.lx * (A / 300) - (md.fcx - A / 2); md.vy = my - p.ly * (A / 300) - (md.fcy - A / 2);
        this.clampView(md); this.apply(md); this.syncZoom(); return;
      }
      if (this.multi) return;
      if (this.pan1 && id === this.drawId) {
        md.vx = this.pan1.vx + (x - this.pan1.x); md.vy = this.pan1.vy + (y - this.pan1.y);
        this.clampView(md); this.apply(md); this.syncZoom(); return;
      }
      if (this.pendingFill) return;
      if (id === this.drawId && !this.ignore) md.move(id, x, y);
    },
    _isDouble(x, y) {
      const prev = this.lastTap; if (!prev) return false;
      if (performance.now() - prev.t > 520) return false;
      if (Math.hypot(x - prev.x, y - prev.y) > 36) return false;
      return true;
    },
    _toggleDouble(md, x, y) {
      const prev = this.lastTap;
      if (prev && prev.painted && md.canUndo && md.canUndo()) md.undo();
      this.lastTap = null;
      // anti-auto-zoom: double-tap no longer zooms the canvas on its own (use + / - / Reset Zoom buttons or a deliberate pinch)
    },
    pup(id) {
      if (!this.pts.has(id)) return; this.pts.delete(id);
      const md = this.md();
      const moved = this.g0 ? this.g0.moved : 0;
      const clean = moved <= 10;
      if (this.multi) {
        this.pendingFill = null;
        if (md && this.drawId != null) { md.stuCancel(); this.drawId = null; }
        if (this.pinch && this.pts.size < 2) { this.pinch = null; this.ignore = true; }
        if (!this.pts.size) { this.multi = false; this.ignore = false; this.pan1 = null; this.g0 = null; }
        this.refresh(); return;
      }
      if (this.pan1) {
        this.pan1 = null; this.drawId = null; this.g0 = null;
        this.refresh(); return;
      }
      if (this.pendingFill && id === this.pendingFill.id) {
        const pf = this.pendingFill; this.pendingFill = null; this.drawId = null;
        if (md && clean) {
          if (this._isDouble(pf.x, pf.y)) this._toggleDouble(md, pf.x, pf.y);
          else {
            const before = md.undoSt ? md.undoSt.length : (md.strokes ? md.strokes.length : 0);
            md.down(id, pf.x, pf.y);
            const after = md.undoSt ? md.undoSt.length : (md.strokes ? md.strokes.length : 0);
            this.lastTap = { t: performance.now(), x: pf.x, y: pf.y, painted: after > before };
          }
        }
        this.g0 = null; this.refresh(); return;
      }
      if (id === this.drawId) {
        this.drawId = null;
        if (md && clean && this.g0 && this._isDouble(this.g0.x, this.g0.y)) {
          if (md.abortStroke) md.abortStroke();
          else md.stuCancel();
          this._toggleDouble(md, this.g0.x, this.g0.y);
        } else if (md) {
          const before = md.undoSt ? md.undoSt.length : (md.strokes ? md.strokes.length : 0);
          md.up(id);
          const after = md.undoSt ? md.undoSt.length : (md.strokes ? md.strokes.length : 0);
          if (clean && this.g0) this.lastTap = { t: performance.now(), x: this.g0.x, y: this.g0.y, painted: after > before };
          else this.lastTap = null;
        }
      }
      if (this.pinch && this.pts.size < 2) { this.pinch = null; this.ignore = true; }
      if (!this.pts.size) { this.ignore = false; this.g0 = null; }
      this.refresh();
    },
    // ---- keep every studio control in sync with the active mode
    refresh() {
      if (!this.on || !this.built) return;
      const md = this.md(); if (!md) return;
      if (this.swKey !== this.m + ":" + this.palId()) this.renderSwatches();
      const tool = this.panMode ? "pan" : md.stuTool();
      for (const b of document.querySelectorAll(".stu-tool[data-t]")) { const on = b.dataset.t === tool; b.classList.toggle("active", on); b.setAttribute("aria-pressed", on ? "true" : "false"); }
      if (this.railTool !== tool) { this.railTool = tool; const ab = $("stuTools").querySelector('.stu-tool[data-t="' + tool + '"]'); if (ab) { const box = $("stuTools"), r1 = ab.offsetTop - box.offsetTop, r2 = r1 + ab.offsetHeight; if (r1 < box.scrollTop) box.scrollTop = r1 - 4; else if (r2 > box.scrollTop + box.clientHeight) box.scrollTop = r2 - box.clientHeight + 4; } }
      const inTray = this.railMore(this.m).find((t) => t[0] === tool), plus = $("stuPlus");
      plus.classList.toggle("active", !!inTray); plus.querySelector(".stu-ti").textContent = inTray ? inTray[1] : "＋"; plus.querySelector(".stu-tl").textContent = inTray ? inTray[2] : "More";
      $("stuUndo").disabled = !md.canUndo(); $("stuRedo").disabled = !md.canRedo();
      $("stuPickTxt").textContent = md.stuLabel();
      const col = String(md.stuColor()).toLowerCase();
      if (col !== stuShadeHex(this.base, this.shade)) { this.base = col; this.shade = 0; $("stuShade").value = "0"; }
      const sty = $("app").style;
      sty.setProperty("--stu-cur", col);
      sty.setProperty("--stu-shade", "linear-gradient(90deg," + p2shade(this.base, -0.85) + "," + this.base + "," + p2shade(this.base, 0.88) + ")");
      for (const b of document.querySelectorAll(".stu-sw")) { const on = b.dataset.c === this.base; b.classList.toggle("active", on); b.setAttribute("aria-pressed", on ? "true" : "false"); }
      const w = md.stuWidth(), t = (30 - w) / 28.5, sz = $("stuSize");
      $("stuSizeThumb").style.top = "calc(8px + " + (t * 100).toFixed(2) + "% - " + (t * 16).toFixed(2) + "px)";
      sz.setAttribute("aria-valuenow", String(w)); sz.setAttribute("aria-valuetext", "Size " + w);
      const dot = $("stuSizeDot"), dd = clamp(w * 1.15, 4, 32); dot.style.width = dot.style.height = dd + "px"; dot.style.background = tool === "eraser" ? "#ffffff" : col;
      $("stuPal").title = "Palette: " + (this.PAL_LABEL[this.palId()] || "");
      this.syncZoom(); this.syncX5(md);
      const showSteps = this.m === "draw" && !!drw.lesson, st = $("stuSteps");
      if (st.hidden === showSteps) { st.hidden = !showSteps; this.fit(md); }
    },
  };

  // ---------------------------------------------------------------- xmas5: Wax & Crunch Studio + Sticker Book (xmas5.js), Art Replay movie hooks
  const X5 = window.SaigeX5({ Sound, $, clamp, TAU, unlock: () => unlock(), dims: () => ({ W, H }), relayout: () => resize() });
  const waxcrack = X5.waxcrack, stickers = X5.stickers;
  // ---------------------------------------------------------------- xmas6: 5-World Hub, Dream Room, Shop + Mystery Box, Make Your Own Clicky, Turn Into, 16.7M-Color Studio (xmas6.js)
  const X6 = window.SaigeX6({
    Sound, $, clamp, TAU, unlock: () => unlock(), dims: () => ({ W, H }), relayout: () => resize(), drawCustomSquishy, loadCustomSquishies, drw, STU,
    nav: { goTo: (g) => goTo(g), enterGame: (m, o) => enterGame(m, o), showHub: (w) => showHub(w) },
    outfit: () => { try { const v = JSON.parse(localStorage.getItem(CLO_KEY) || "null"); return v && v.cur && v.cur.c1 ? { c1: v.cur.c1, c2: v.cur.c2, item: v.cur.item } : null; } catch (e) { return null; } },
  });
  {
    const sd = slime.draw, su = slime.update, sdn = slime.down, smv = slime.move;
    slime.draw = function (c) { const r = sd.apply(this, arguments); X6.charms.draw(c, this, performance.now() / 1000); return r; };
    slime.update = function (dt) { const r = su.apply(this, arguments); X6.charms.update(dt, this); return r; };
    slime.down = function (id, x, y) { X6.charms.poke(x, y, this); return sdn.apply(this, arguments); };
    slime.move = function (id, x, y) { X6.charms.poke(x, y, this); return smv.apply(this, arguments); };
  }
  const WORLDS = {
    art: { name: "Art Studio", short: "Art Studio", em: "🎨" },
    squish: { name: "Squishy & Slime", short: "Squishy", em: "🍡" },
    fidget: { name: "Fidgets & Clickies", short: "Fidgets", em: "🫧" },
    style: { name: "Style & Room", short: "Style", em: "👗" },
    mine: { name: "My Stuff & Ideas", short: "My Stuff", em: "✨" },
  };
  const WORLD_OF = { freedraw: "art", draw: "art", colorpop: "art", color: "art", stickers: "art", maker: "squish", slime: "squish", waxcrack: "squish", shop: "squish", mochi: "squish", plush: "squish", jelly: "squish", dumplings: "squish", unbox: "squish", noodles: "squish", tower: "squish", drawsquish: "squish",
    clicky: "fidget", popit: "fidget", clickers: "fidget", sand: "fidget", dreamroom: "style", clothing: "style", avatar: "style", mystery: "mine", ideas: "mine", whatsnew: "mine" };
  function worldOf(go) { return WORLD_OF[go] || "squish"; }
  let hubWorld = "";
  (function () {
    const wrap = (o, fn, pre, post) => { const f = o[fn]; o[fn] = function () { const st = pre ? pre.call(this) : null; const r = f.apply(this, arguments); if (post) post.call(this, st); return r; }; };
    const drwSig = function () { return [this.strokes.length, this.strokes[this.strokes.length - 1], this.cleared]; };
    const drwChanged = function (a) { const b = drwSig.call(this); if (a[0] !== b[0] || a[1] !== b[1] || a[2] !== b[2]) STU_MV.recAll(this, this.paper); };
    wrap(drw, "up", function () { return this.strokes[this.strokes.length - 1] || null; }, function (prev) { const s = this.strokes[this.strokes.length - 1]; if (s && s !== prev) STU_MV.recStroke(this, this.paper, s); });
    for (const fn of ["undo", "redo", "doFill", "stampSticker", "stuCancel"]) wrap(drw, fn, drwSig, drwChanged);
    wrap(drw, "clearPaper", null, function () { STU_MV.reset(this, null); });
    wrap(cpop, "pushUndo", null, function () { this._mvBox = this.undoSt[this.undoSt.length - 1] || null; });
    wrap(cpop, "undo", function () { this._mvBox = this.undoSt[this.undoSt.length - 1] || null; this._mvS = null; });
    wrap(cpop, "redo", function () { this._mvBox = this.redoSt[this.redoSt.length - 1] || null; this._mvS = null; });
    wrap(cpop, "stuCancel", function () { this._mvBox = this.undoSt[this.undoSt.length - 1] || null; this._mvS = null; });
    wrap(cpop, "up", function () { const lp = this.linePrev; this._mvS = this.cur || (lp ? { w: lp.w, p: Array.from({ length: 16 }, (_, i) => [lp.x0 + (lp.x1 - lp.x0) * i / 15, lp.y0 + (lp.y1 - lp.y0) * i / 15]) } : null); });
    wrap(cpop, "changed", function () { const e = this._mvBox; this._mvBox = null; if (e && this.layer) STU_MV.rec(this, this.layer, e.x, e.y, e.w, e.h, this._mvS || null); this._mvS = null; });
  })();

  const modes = { mochi, popit, slime, plush: plush3dMode, dumplings, noodles, tower, avatar: avatarMode, maker, color: cbn, clickers: clk, clothing: clo, draw: drw, jelly, sand, colorpop: cpop, waxcrack, stickers,
    dreamroom: X6.dream, shop: X6.shop, mystery: X6.mystery, clicky: X6.clicky, drawsquish: X6.dsq };
  let mode = "mochi";
  const hints = {
    mochi: "Poke, squish & stretch me!",
    popit: "Pop the bubbles!",
    slime: "Swirl & squish the slime!",
    plush: "Press the 3D kitty — watch the fingertip dimple slowly rise!",
    dumplings: "Poke dumplings or tap 🎁 to unbox!",
    noodles: "Swirl & stretch the bouncy noodles!",
    tower: "Tap any layer to wobble the squishy tower!",
    avatar: "Tap your doll to wave & sparkle! ✨",
    maker: "Design your squishy & tap to squish it!",
    color: "Swipe to paint — it stays inside the lines!",
    clickers: "Tap the animal faces — click, clack & pop!",
    clothing: "Design your outfit — pick, color & add patches!",
    draw: "Trace the dotted guide, step by step!",
    jelly: "Tap or drag the jelly cubes to make them jiggle!",
    sand: "Drag to rake calm grooves. Tap or nudge the pebbles!",
    colorpop: "Tap a space to fill it! Pinch to zoom 🔍✨",
    waxcrack: "Dip in wax, then tap, rub or pinch to crunch! 🕯️",
    stickers: "Drag each sticker onto its matching spot! 🌟",
    dreamroom: "Drag furniture, pets & friends! Tap them to bounce ✨",
    shop: "Make the order, knead it, then tap ✅ Serve! 🛍️",
    mystery: "Tap the Mystery Box to open it! 🎁",
    clicky: "Design your clicky, then click it! 🐾",
    drawsquish: "Squeeze & stretch your drawing! 🍡",
  };

  function setMode(m) {
    if (!modes[m]) return;
    if (modes[mode] && modes[mode].leave) modes[mode].leave();
    mode = m;
    for (const b of document.querySelectorAll(".toy")) {
      const on = b.dataset.mode === m;
      b.classList.toggle("active", on); b.setAttribute("aria-pressed", on ? "true" : "false");
    }
    const isPlush3D = m === "plush";
    const isAvatar3D = m === "avatar";
    canvas.hidden = isPlush3D || isAvatar3D;
    $("plush3dHost").hidden = !isPlush3D;
    $("avatar3dHost").hidden = !isAvatar3D;

    $("colorPicker").hidden = m !== "mochi";
    $("popitTools").hidden = m !== "popit";
    $("towerTools").hidden = m !== "tower";
    $("avatarTools").hidden = m !== "avatar";
    $("makerTools").hidden = m !== "maker";
    $("dumplingTools").hidden = m !== "dumplings";
    $("slimeTools").hidden = m !== "slime";
    $("colorTools").hidden = m !== "color";
    $("clickerTools").hidden = m !== "clickers";
    $("clothingTools").hidden = m !== "clothing";
    $("drawTools").hidden = m !== "draw";
    $("jellyTools").hidden = m !== "jelly";
    $("sandTools").hidden = m !== "sand";
    $("colorPopTools").hidden = m !== "colorpop";
    $("waxTools").hidden = m !== "waxcrack";
    $("stkTools").hidden = m !== "stickers";
    $("x6Tools").hidden = !X6.owns(m);
    STU.setMode(m);
    const ml = $("modeLabel");
    const labelMap = {
      slime: "🌌 Galaxy Slime",
      plush: "🐱 3D Slow-Rise Kitty",
      dumplings: "🥟 Steamed Squishy Dumplings",
      noodles: "🍜 Bouncy Ramen Noodles",
    };
    ml.hidden = !labelMap[m] || m === "dumplings" || m === "slime";
    ml.textContent = labelMap[m] || "";

    particles.length = 0;
    if (window.Tutorials) window.Tutorials.stop();
    resize();
    modes[m].enter();
    if (window.Tutorials) window.Tutorials.maybeAuto(m);
    syncNav(m);
    const h = $("hint"); h.textContent = hints[m] || ""; h.classList.remove("hide");
    clearTimeout(setMode.t); setMode.t = setTimeout(() => h.classList.add("hide"), 2800);
  }

  // ---------------------------------------------------------------- pointer input (2D canvas)
  const active = new Map();
  function pos(e) { const r = canvas.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; }
  function unlock() { Sound.init(); }
  canvas.addEventListener("pointerdown", (e) => {
    if (X6.cs.dropAt(e)) { e.preventDefault(); return; }
    e.preventDefault(); unlock();
    try { canvas.setPointerCapture(e.pointerId); } catch (err) {}
    const [x, y] = pos(e);
    active.set(e.pointerId, true);
    X6.pen.down(e);
    if (STU.on) STU.pdown(e.pointerId, x, y); else modes[mode].down(e.pointerId, x, y);
    $("hint").classList.add("hide");
  });
  canvas.addEventListener("pointermove", (e) => {
    if (!active.has(e.pointerId)) return;
    e.preventDefault();
    const [x, y] = pos(e);
    if (STU.on) STU.pmove(e.pointerId, x, y); else modes[mode].move(e.pointerId, x, y);
  });
  const end = (e) => {
    X6.pen.up(e);
    if (!active.has(e.pointerId)) return;
    active.delete(e.pointerId);
    if (STU.on) STU.pup(e.pointerId); else modes[mode].up(e.pointerId);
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
  $("unboxBtn").addEventListener("click", () => { unlock(); if (mode !== "dumplings") setMode("dumplings"); dumplings.startUnbox(); });
  Sound.setEnabled(Sound.enabled);

  // ---------------------------------------------------------------- Main Menu hub
  const hubEl = $("hub");
  function showHub(w) {
    unlock();
    if (mode !== "mochi") setMode("mochi");
    document.body.classList.add("on-hub");
    hubEl.hidden = false; showWorld(typeof w === "string" ? w : ""); hubEl.scrollTop = 0;
    $("hint").classList.add("hide");
  }
  function enterGame(m, opts) {
    unlock(); USAGE.open(m);
    document.body.classList.remove("on-hub");
    hubEl.hidden = true;
    setMode(m);
    if (opts && opts.unbox) dumplings.startUnbox();
  }
  for (const c of document.querySelectorAll(".hubcard")) c.addEventListener("click", () => {
    const go = c.dataset.go;
    goTo(go);
    Sound.play("pop", { vol: 0.45, rate: 1.1 });
  });
  $("menuBtn").addEventListener("click", () => { showHub(worldOf(curGo())); Sound.play("pop", { vol: 0.35, rate: 0.9 }); });

  // ---------------------------------------------------------------- xmas3: grouped Menu categories, category quick-switch, What's New
  const NAV_CATS = {
    draw: ["draw", "colorpop", "color", "stickers"],
    create: ["clothing", "avatar", "maker", "slime"],
    squish: ["waxcrack", "mochi", "popit", "plush", "dumplings", "noodles", "tower", "clickers", "jelly", "sand"],
  };
  const MODE_PILL = {
    mochi: "🍡 Mochi Blob", popit: "🌈 Bubble Popper", slime: "🌌 Slime Studio", plush: "🐱 3D Slow-Rise Kitty", dumplings: "🥟 Squishy Dumplings",
    noodles: "🍜 Squishy Noodles", tower: "🗼 Squishy Tower", avatar: "🎀 Dress-Up Avatar", maker: "🎨 Make Your Own Squishy", color: "🖍️ Color by Number",
    clickers: "🐾 Animal Clickers", draw: "✏️ Learn to Draw", clothing: "👗 Clothing Maker", jelly: "🍮 Jelly Cubes", colorpop: "🌈 Color Pop", sand: "🏖️ Calm Sand & Pebbles",
    waxcrack: "🕯️ Wax & Crunch Studio", stickers: "🌟 Sticker Book",
    dreamroom: "🏡 Dream Room Designer", shop: "🛍️ Slime & Squishy Shop", mystery: "🎁 Mystery Box & Collection Book", clicky: "🐾 Make Your Own Clicky", drawsquish: "🖍️ My Drawn Squishies",
  };
  // xmas5 one-header navigation: tap the current-game pill to open the grouped Quick Switch sheet (every game by its full name)
  const QS_GROUPS = [
    ["🎨 Art Studio", [["freedraw", "🖌️", "Free Draw"], ["colorpop", "🌈", "Color Pop"], ["color", "🖍️", "Color by Number"], ["draw", "✏️", "Learn to Draw"], ["stickers", "🌟", "Sticker Book"]]],
    ["🍡 Squishy & Slime", [["maker", "🎨", "Make Your Own Squishy"], ["slime", "🌌", "Slime Studio"], ["waxcrack", "🕯️", "Wax & Crunch Studio"], ["shop", "🛍️", "Slime & Squishy Shop"], ["mochi", "🍡", "Mochi Blob"], ["plush", "🐱", "3D Slow-Rise Kitty"], ["jelly", "🍮", "Jelly Cubes"], ["dumplings", "🥟", "Squishy Dumplings"], ["unbox", "🎁", "Unbox Dumplings"], ["noodles", "🍜", "Squishy Noodles"], ["tower", "🗼", "Squishy Tower"], ["drawsquish", "🖍️", "My Drawn Squishies"]]],
    ["🫧 Fidgets & Clickies", [["clicky", "🐾", "Make Your Own Clicky"], ["popit", "🌈", "Bubble Popper"], ["clickers", "🐾", "Animal Clickers"], ["sand", "🏖️", "Calm Sand & Pebbles"]]],
    ["👗 Style & Room", [["dreamroom", "🏡", "Dream Room Designer"], ["clothing", "👗", "Clothing Maker"], ["avatar", "🎀", "Dress-Up Avatar"]]],
    ["✨ My Stuff & Ideas", [["mystery", "🎁", "Mystery Box & Collection Book"], ["ideas", "💡", "Ideas Box"], ["whatsnew", "✨", "What's New"]]],
  ];
  const QS_NEW = ["dreamroom", "shop", "mystery", "clicky"];
  function curGo() { return mode === "draw" && !drw.lesson ? "freedraw" : mode; }
  function enterFreeDraw() {
    enterGame("draw");
    if (window.Tutorials) window.Tutorials.stop();
    const free = document.querySelector('#drwLessons [data-id="free"]');
    if (drw.lesson) { if (free) free.click(); else drw.pickLesson("free"); }
    STU.resetView(drw); syncNav("draw");
    drw.say("🖌️ Free Draw! A blank page just for you ✨");
  }
  function goTo(go) {
    if (go === "freedraw") enterFreeDraw();
    else if (go === "ideas") $("ideasBtn").click();
    else if (go === "whatsnew") $("wnOpenMenu").click();
    else if (go === "unbox") enterGame("dumplings", { unbox: true });
    else if (go === "draw") { enterGame("draw"); if (!drw.lesson && drw.L[0]) drw.pickLesson(drw.L[0].id); syncNav("draw"); }
    else if (modes[go]) enterGame(go);
  }
  const qsSheet = $("qsSheet"), qsBackdrop = $("qsBackdrop");
  (function buildQS() {
    const box = $("qsGroups");
    for (const [title, items] of QS_GROUPS) {
      const h = document.createElement("h3"); h.className = "qs-h"; h.textContent = title; box.appendChild(h);
      const grid = document.createElement("div"); grid.className = "qs-grid"; box.appendChild(grid);
      for (const [go, em, nm] of items) {
        const b = document.createElement("button"); b.type = "button"; b.className = "qs-go" + (QS_NEW.includes(go) ? " is-new" : ""); b.dataset.go = go;
        b.innerHTML = '<span class="qs-em" aria-hidden="true"></span><span class="qs-nm"></span>'; b.firstChild.textContent = em; b.lastChild.textContent = nm;
        if (b.classList.contains("is-new")) { const n = document.createElement("span"); n.className = "qs-new"; n.textContent = "NEW"; n.setAttribute("aria-hidden", "true"); b.appendChild(n); }
        b.addEventListener("click", () => { unlock(); closeQS(); if (go !== curGo()) goTo(go); Sound.play("pop", { vol: 0.4, rate: 1.1 }); });
        grid.appendChild(b);
      }
    }
  })();
  function openQS() {
    for (const b of document.querySelectorAll(".qs-go")) { const on = b.dataset.go === curGo(); b.classList.toggle("active", on); b.setAttribute("aria-current", on ? "true" : "false"); }
    STU.closeMore(); qsBackdrop.hidden = false; qsSheet.hidden = false; qsSheet.scrollTop = 0;
    try { $("qsClose").focus({ preventScroll: true }); } catch (e) {}
  }
  function closeQS() { qsSheet.hidden = true; qsBackdrop.hidden = true; }
  $("modePill").addEventListener("click", () => { unlock(); openQS(); Sound.play("pop", { vol: 0.35, rate: 1.2 }); });
  $("qsClose").addEventListener("click", () => closeQS());
  qsBackdrop.addEventListener("click", () => closeQS());
  $("qsMenu").addEventListener("click", () => { closeQS(); STU.setFull(false); showHub(); Sound.play("pop", { vol: 0.35, rate: 0.9 }); });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && !qsSheet.hidden) closeQS(); });
  function navCatOf(m) { for (const k in NAV_CATS) if (NAV_CATS[k].indexOf(m) >= 0) return k; return "squish"; }
  function syncNav(m) {
    const cat = navCatOf(m);
    for (const b of document.querySelectorAll(".toy")) b.hidden = navCatOf(b.dataset.mode) !== cat;
    for (const c of document.querySelectorAll(".catpill[data-cat]")) {
      const on = c.dataset.cat === cat;
      c.classList.toggle("active", on); c.setAttribute("aria-pressed", on ? "true" : "false");
    }
    const mp = $("modePill");
    if (mp) { const nm = m === "draw" && !drw.lesson ? "🖌️ Free Draw" : (MODE_PILL[m] || m); const sp = nm.indexOf(" "), t = mp.querySelector(".mp-txt"); t.textContent = ""; const em = document.createElement("span"); em.className = "mp-em"; em.setAttribute("aria-hidden", "true"); em.textContent = nm.slice(0, sp + 1); t.append(em, nm.slice(sp + 1)); mp.setAttribute("aria-label", nm + ": tap to switch games"); }
    const row = $("toyRow"); if (row) row.dataset.cat = cat;
    const w = worldOf(m === "draw" && !drw.lesson ? "freedraw" : m), mb = $("menuBtn");
    if (mp) mp.classList.toggle("long", mp.textContent.length > 22);
    if (mb && WORLDS[w]) { mb.querySelector(".menu-lbl").textContent = WORLDS[w].short; mb.querySelector(".menu-wem").textContent = WORLDS[w].em; mb.setAttribute("aria-label", "Back to the " + WORLDS[w].name + " world"); mb.dataset.world = w; }
    const tb = $("stuTurn"); if (tb) tb.hidden = !(m === "draw" && !drw.lesson);
  }
  for (const c of document.querySelectorAll(".catpill[data-cat]")) c.addEventListener("click", () => {
    unlock();
    const cat = c.dataset.cat;
    if (navCatOf(mode) !== cat && NAV_CATS[cat]) setMode(NAV_CATS[cat][0]);
    Sound.play("pop", { vol: 0.35, rate: 1.15 });
  });
  $("allGamesBtn").addEventListener("click", () => { showHub(); Sound.play("pop", { vol: 0.35, rate: 0.9 }); });
  { const pl = drw.pickLesson; drw.pickLesson = function (id) { const r = pl.call(this, id); if (mode === "draw") syncNav("draw"); return r; }; }
  $("ideasMenuBtn").addEventListener("click", () => { $("ideasBtn").click(); });
  // xmas5: Menu filter pills + live search (full-name cards, matched by title, subtitle and keywords)
  const HUB_TAGS = { freedraw: "draw", draw: "draw", colorpop: "draw", color: "draw", stickers: "draw", mochi: "squish", plush: "squish", dumplings: "squish", unbox: "squish", noodles: "squish", tower: "squish fidget", slime: "squish", maker: "squish", waxcrack: "squish fidget", jelly: "squish fidget", popit: "fidget", clickers: "fidget", sand: "fidget", clothing: "dress", avatar: "dress", ideas: "more", whatsnew: "more" };
  const HUB_KW = { freedraw: "blank paper doodle paint sketch brush", draw: "lessons step by step how to draw", colorpop: "coloring fill paint replay movie stay in lines lock opacity pumpkin", color: "number paint coloring", stickers: "sticker book scenes bakery fairy garden reef bedroom", mochi: "squishy blob squeeze", plush: "kitty cat slow rise squishy 3d", dumplings: "squishy food unbox surprise", unbox: "surprise box squishy", noodles: "ramen food squishy", tower: "stack squishy", slime: "slime studio goo", maker: "make your own squishy create design", waxcrack: "wax dip crack crunch nano tape balloon iceberg slime asmr", jelly: "jelly cubes asmr", popit: "bubble popper fidget", clickers: "animal clickers fidget", sand: "calm sand pebbles zen", clothing: "clothes fashion design dress", avatar: "dress up 3d me doll", ideas: "ideas suggest wish", whatsnew: "new update features" };
  let hubF = "all";
  // xmas6 5-World Hub: Level 1 shows only the 5 World cards; Level 2 world pages; 🔍 search jumps across every world
  function syncWorld() {
    const q = hubEl.classList.contains("searching");
    $("hubWorlds").hidden = q || !!hubWorld;
    for (const pg of document.querySelectorAll("#hub .worldpage")) pg.hidden = q ? !pg.querySelector(".hubcard:not([hidden])") : pg.dataset.world !== hubWorld;
    hubEl.dataset.world = q ? "search" : hubWorld;
    $("hubHead").hidden = !!hubWorld && !q; $("hubTop").hidden = !!hubWorld && !q;
  }
  function showWorld(w) { hubWorld = WORLDS[w] ? w : ""; syncWorld(); hubEl.scrollTop = 0; }
  function filterHub() {
    const q = ($("hubSearch").value || "").trim().toLowerCase(); let shown = 0;
    $("hubSearchClear").hidden = !q;
    hubEl.classList.toggle("searching", !!q);
    for (const card of document.querySelectorAll("#hub .hubcard")) {
      const go = card.dataset.go, tags = HUB_TAGS[go] || "more", hay = (card.textContent + " " + (HUB_KW[go] || "") + " " + (WORLDS[worldOf(go)] || {}).name).toLowerCase();
      const ok = (hubF === "all" || tags.split(" ").includes(hubF)) && (!q || q.split(/\s+/).every((w) => hay.includes(w)));
      card.hidden = !ok; if (ok) shown++;
    }
    for (const sec of document.querySelectorAll("#hub .hubcat")) sec.hidden = !sec.querySelector(".hubcard:not([hidden])");
    syncWorld();
    $("hubEmpty").hidden = !q || shown > 0;
  }
  for (const c of document.querySelectorAll("#hubWorlds .worldcard")) c.addEventListener("click", () => { unlock(); showWorld(c.dataset.world); Sound.play("pop", { vol: 0.45, rate: 1.05 }); });
  for (const b of document.querySelectorAll("#hub .wp-back")) b.addEventListener("click", () => { unlock(); showWorld(""); Sound.play("pop", { vol: 0.35, rate: 0.9 }); });
  $("hubSearchToggle").addEventListener("click", () => {
    unlock(); const f = $("hubFind"), open = f.hidden; f.hidden = !open; $("hubSearchToggle").setAttribute("aria-expanded", open ? "true" : "false");
    if (open) { try { $("hubSearch").focus({ preventScroll: true }); } catch (e) {} } else { $("hubSearch").value = ""; filterHub(); }
  });
  Object.assign(HUB_KW, { dreamroom: "dollhouse bedroom bakery cafe room furniture pets decorate house", shop: "store customers orders coins slime squishy serve", mystery: "surprise gift collect collectibles book rare", clicky: "clicker keycap fidget click make design", drawsquish: "drawing squishy turn into" });
  for (const b of document.querySelectorAll("#hubFilters .hubf")) b.addEventListener("click", () => {
    hubF = b.dataset.f;
    for (const o of document.querySelectorAll("#hubFilters .hubf")) { o.classList.toggle("active", o === b); o.setAttribute("aria-pressed", o === b ? "true" : "false"); }
    filterHub(); Sound.play("pop", { vol: 0.3, rate: 1.2 });
  });
  $("hubSearch").addEventListener("input", filterHub);
  $("hubSearch").addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); $("hubSearch").blur(); } });
  $("hubSearchClear").addEventListener("click", () => { $("hubSearch").value = ""; filterHub(); $("hubSearch").focus(); });

  const WN_SEEN_KEY = "saiges_world_seen_whats_new_v";
  const wnSheet = $("wnSheet"), wnBackdrop = $("wnBackdrop");
  let wnOpener = null;
  function openWhatsNew(from) {
    wnOpener = from || null;
    wnBackdrop.hidden = false; wnSheet.hidden = false;
    wnSheet.scrollTop = 0;
    try { $("wnPlay").focus({ preventScroll: true }); } catch (e) {}
  }
  function closeWhatsNew() {
    if (wnSheet.hidden) return;
    wnSheet.hidden = true; wnBackdrop.hidden = true;
    try { localStorage.setItem(WN_SEEN_KEY, APP_BUILD_VERSION); } catch (e) {}
    if (wnOpener && wnOpener.focus && !wnOpener.hidden) { try { wnOpener.focus({ preventScroll: true }); } catch (e) {} }
    wnOpener = null;
  }
  function whatsNewSeen() { try { return localStorage.getItem(WN_SEEN_KEY) === APP_BUILD_VERSION; } catch (e) { return false; } }
  $("wnBtn").addEventListener("click", () => { unlock(); openWhatsNew($("wnBtn")); Sound.play("pop", { vol: 0.35, rate: 1.2 }); });
  $("wnOpenMenu").addEventListener("click", () => { unlock(); openWhatsNew($("wnOpenMenu")); Sound.play("pop", { vol: 0.35, rate: 1.2 }); });
  $("wnBanner").addEventListener("click", (e) => { if (e.target.closest("button")) return; unlock(); openWhatsNew($("wnOpenMenu")); });
  $("wnClose").addEventListener("click", () => closeWhatsNew());
  $("wnPlay").addEventListener("click", () => { closeWhatsNew(); Sound.play("pop", { vol: 0.4, rate: 1.1 }); });
  wnBackdrop.addEventListener("click", () => closeWhatsNew());
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && !wnSheet.hidden) closeWhatsNew(); });
  function wnTryDrawBrushes() {
    const free = document.querySelector('#drwLessons [data-id="free"]');
    if (free) free.click();
    const rb = document.querySelector('#drwBrushes [data-b="rainbow"]');
    if (rb) rb.click();
  }
  for (const t of document.querySelectorAll(".wn-try")) t.addEventListener("click", () => {
    unlock();
    const go = t.dataset.try;
    closeWhatsNew();
    if (go === "draw") { enterGame("draw"); wnTryDrawBrushes(); }
    else if (go === "cp-pumpkin" || go === "cp-scenes") { enterGame("colorpop"); cpop.pickId("pumpkin"); STU.resetView(cpop); if (go === "cp-pumpkin") { cpop.stuSetTool("fill"); STU.refresh(); } }
    else if (go === "jelly") { enterGame("jelly"); }
    else if (go === "cp-replay") { enterGame("colorpop"); cpop.pickId("pumpkin"); STU.resetView(cpop); cpop.stuSetTool("marker"); STU.lockOn = true; STU.savePrefs(); STU.refresh(); cpop.say("🔒 Lines lock is on! Color, then tap ▶ for your art movie 🎬"); }
    else if (go === "freedraw" || go === "waxcrack" || go === "stickers") goTo(go);
    else if (go === "hub") showHub("");
    else if (go === "turninto") { goTo("freedraw"); drw.say("🖌️ Draw anything, then tap ✨ Turn Into…!"); }
    else if (go === "colorstudio") { enterGame("colorpop"); STU.resetView(cpop); setTimeout(() => X6.cs.open(), 60); }
    else if (go) enterGame(go);
    Sound.play("pop", { vol: 0.45, rate: 1.1 });
  });


  // Tower buttons
  for (const tb of document.querySelectorAll("[data-stack]")) {
    tb.addEventListener("click", () => { unlock(); tower.add(tb.dataset.stack, false); });
  }
  $("towerCustomBtn").addEventListener("click", () => {
    unlock();
    const list = loadCustomSquishies();
    if (!list.length) return;
    const cfg = list[tower.customIdx % list.length];
    tower.customIdx++;
    tower.add("custom", false, cfg);
  });
  $("towerWobbleBtn").addEventListener("click", () => { unlock(); tower.wobbleAll(1.1); });
  $("towerResetBtn").addEventListener("click", () => { unlock(); tower.reset(); });

  // ---------------------------------------------------------------- update check + iOS Home Screen reopen auto-reload
  const APP_BUILD_VERSION = "2027-01-01-saiges-world-xmas15";
  window.APP_BUILD_VERSION = APP_BUILD_VERSION;
  const RELOAD_GUARD_KEY = "__reloadedBuild";
  let pendingVersion = null;
  let lastResumeCheckAt = 0;
  let reloadingNow = false;

  function showUpdateIndicator(ver) {
    const btn = $("refreshBtn");
    if (!btn) return;
    const hasUpdate = Boolean(ver && ver !== APP_BUILD_VERSION);
    pendingVersion = hasUpdate ? ver : null;
    btn.classList.toggle("has-update", hasUpdate); btn.dataset.update = hasUpdate ? "1" : "0";
    btn.title = hasUpdate ? "New update ready — tap to refresh!" : "Refresh to get the newest version";
    const ub = $("updBanner"); if (ub) { ub.hidden = !hasUpdate; ub.dataset.version = hasUpdate ? ver : ""; }
  }
  async function clearStaleCaches() {
    // Only Cache Storage + service workers. localStorage (custom squishies, avatar, ideas, sound) is never touched.
    try {
      // Only this world's caches (names starting with squishy-asmr / saigesWorld / saigeWorld / saige). Other apps on this site keep theirs.
      const OWN_CACHE_PREFIXES = ["squishy-asmr", "saigesWorld", "saigeWorld", "saige"];
      const purgedCaches = [];
      if (window.caches && caches.keys) {
        const keys = await caches.keys();
        for (const k of keys) { if (OWN_CACHE_PREFIXES.some((p) => String(k).indexOf(p) === 0)) { await caches.delete(k); purgedCaches.push(k); } }
      }
      if (navigator.serviceWorker && navigator.serviceWorker.getRegistrations) {
        const regs = await navigator.serviceWorker.getRegistrations();
        await Promise.all(regs.filter((r) => { try { return new URL(r.scope).pathname.indexOf("/squishy-asmr/") === 0; } catch (e) { return false; } }).map((r) => r.unregister()));
      }
      window.__saigePurgedCaches = purgedCaches;
    } catch (_) {}
  }
  function guardGet() { try { return sessionStorage.getItem(RELOAD_GUARD_KEY); } catch (_) { return null; } }
  function guardSet(v) { try { sessionStorage.setItem(RELOAD_GUARD_KEY, v); } catch (_) {} }

  // autoReload=true  -> reopen/resume (cold start, pageshow incl. bfcache, visible, focus): reload straight into the new build
  // autoReload=false -> mid-session periodic check: show the glowing green down-arrow instead of interrupting play
  async function checkForUpdate(fakeVersion, opts) {
    if (typeof fakeVersion === "string") {
      showUpdateIndicator(fakeVersion);
      return pendingVersion !== null;
    }
    const autoReload = Boolean(opts && opts.autoReload);
    let remote = null;
    try {
      const res = await fetch("./build.json?t=" + Date.now(), { cache: "no-store" });
      if (!res.ok) return false;
      const data = await res.json();
      remote = data && typeof data.version === "string" ? data.version : null;
    } catch (_) {
      return false; // offline / network error: keep playing the current build
    }
    if (!remote) return false;
    if (remote === APP_BUILD_VERSION) {
      showUpdateIndicator(null);
      return false;
    }
    if (!autoReload || reloadingNow) {
      showUpdateIndicator(remote);
      return true;
    }
    let urlV = null;
    try { urlV = new URLSearchParams(location.search).get("v"); } catch (_) {}
    if (guardGet() === remote || urlV === remote) {
      // Already auto-reloaded once for this version but still got the old build: never loop; offer the button.
      showUpdateIndicator(remote);
      return true;
    }
    guardSet(remote);
    reloadingNow = true;
    await clearStaleCaches();
    location.replace(location.pathname + "?v=" + encodeURIComponent(remote));
    return true;
  }
  function resumeCheck(force) {
    const now = Date.now();
    if (!force && now - lastResumeCheckAt < 2000) return; // visibilitychange + focus + pageshow fire together: one fetch
    lastResumeCheckAt = now;
    checkForUpdate(null, { autoReload: true });
  }
  // Always-visible ↻ Refresh: spin, ask the server for the newest build.json (no-store), wipe Cache Storage / service workers, then reload with cache-busting params
  let refreshing = false;
  $("refreshBtn").addEventListener("click", async () => {
    if (refreshing) return; refreshing = true;
    const btn = $("refreshBtn"); btn.classList.add("spin");
    let remote = null;
    try {
      const res = await fetch("./build.json?t=" + Date.now(), { cache: "no-store" });
      if (res.ok) { const d = await res.json(); remote = d && typeof d.version === "string" ? d.version : null; }
    } catch (_) {}
    if (!remote) { // offline: stay on the page that works
      await new Promise((r) => setTimeout(r, 700)); btn.classList.remove("spin"); refreshing = false;
      const h = $("hint"); h.textContent = "Can't reach the internet right now 💭"; h.classList.remove("hide"); setTimeout(() => h.classList.add("hide"), 2600); return;
    }
    reloadingNow = true;
    await clearStaleCaches();
    await new Promise((r) => setTimeout(r, 500)); // let the spin be seen
    const q = new URLSearchParams(); q.set("v", remote); q.set("_v", String(Date.now()));
    location.replace(location.pathname + "?" + q.toString());
  });
  // xmas5: the cheerful "✨ Update Ready! Tap to Refresh" banner does the same clean cache-busted reload (localStorage untouched)
  $("updBanner").addEventListener("click", () => { unlock(); $("refreshBtn").click(); });
  // Cold start
  resumeCheck(true);
  // iOS Home Screen reopen / bfcache restore
  window.addEventListener("pageshow", (e) => { resumeCheck(Boolean(e && e.persisted)); });
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") resumeCheck(false);
  });
  window.addEventListener("focus", () => { resumeCheck(false); });
  // Mid-session: show the green down-arrow only
  setInterval(() => checkForUpdate(null, { autoReload: false }), 150 * 1000);

  // ---------------------------------------------------------------- ideas box (untouched MantleDB)
  const IDEAS_KEY = "squishyAsmr.ideas.v1";
  const IDEAS_BASE = "https://mantledb.sh/v2/saige-squishy-ideas/ideas/";
  function loadIdeas() { try { const v = JSON.parse(localStorage.getItem(IDEAS_KEY) || "[]"); return Array.isArray(v) ? v : []; } catch (e) { return []; } }
  function saveIdeas(list) { try { localStorage.setItem(IDEAS_KEY, JSON.stringify(list.slice(-60))); } catch (e) {} }
  // Status badges next to the heart: Completed / Denied / Pending (+ optional short note).
  // Live values come from MantleDB (key "statuses/map" = { "<ideaId>": { status, note } }, or status/note fields on an idea entry),
  // so they can change any time without a redeploy. The table below is only a fallback if MantleDB can't be reached.
  const IDEAS_EXPORT = "https://mantledb.sh/v2/export/saige-squishy-ideas";
  const IDEA_STATUS_FALLBACK = {
    "mxtwb94l-p1w6zb": { status: "Completed" },
    "mxtwn1i7-nfx25r": { status: "Completed" },
    "mxtxdmsi-gws2kt": { status: "Completed" },
    "mxupujox-fxe50k": { status: "Completed" },
    "mxw7249g-gis09u": { status: "Completed" },
    "mxunlrhj-2ycriw": { status: "Completed" },
    "mxupc285-dkdlnm": { status: "Denied", note: "Added Share button" },
    "mxwif8et-cvmo31": { status: "Completed" },
    "mxwqw29t-vhwu4k": { status: "Completed" },
    "mxxphuqt-dpp257": { status: "Completed" }
  };
  let remoteIdeas = null; // { items: {id:{text,ts,status,note}}, map: {id:{status,note}} }
  function normStatus(v) {
    const s = String(v == null ? "" : v).trim().toLowerCase();
    if (s === "completed" || s === "complete" || s === "done") return "Completed";
    if (s === "denied" || s === "declined") return "Denied";
    return "Pending";
  }
  function cleanNote(v) { return typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, 80) : ""; }
  function statusFor(id, sent) {
    if (!sent) return { status: "Pending", note: "" };
    const rm = remoteIdeas && remoteIdeas.map ? (remoteIdeas.map[id] || remoteIdeas.map["ideas/" + id]) : null;
    if (rm != null) {
      if (typeof rm === "object") return { status: normStatus(rm.status), note: cleanNote(rm.note) };
      return { status: normStatus(rm), note: "" };
    }
    const re = remoteIdeas && remoteIdeas.items ? remoteIdeas.items[id] : null;
    if (re && re.status != null) return { status: normStatus(re.status), note: cleanNote(re.note) };
    const fb = IDEA_STATUS_FALLBACK[id];
    if (fb) return { status: fb.status, note: cleanNote(fb.note) };
    return { status: "Pending", note: "" };
  }
  let editingIdeaId = null;
  function startIdeaEdit(li, it) {
    editingIdeaId = it.id;
    li.textContent = "";
    const ta = document.createElement("textarea"); ta.className = "idea-edit"; ta.maxLength = 280; ta.rows = 2; ta.value = it.text; ta.setAttribute("aria-label", "Edit your idea");
    const row = document.createElement("div"); row.className = "idea-editrow";
    const sv = document.createElement("button"); sv.type = "button"; sv.className = "pill send idea-save"; sv.textContent = "Save Edit ✨";
    const cn = document.createElement("button"); cn.type = "button"; cn.className = "mini-pill idea-cancel"; cn.textContent = "Cancel";
    sv.addEventListener("click", async () => {
      const text = ta.value.replace(/\s+/g, " ").trim().slice(0, 280);
      if (!text) { $("ideaStatus").textContent = "Write something first! 💭"; return; }
      sv.disabled = true;
      const list = loadIdeas(); let rec = list.find((x) => x.id === it.id);
      if (!rec) { rec = { id: it.id, text, ts: it.ts || new Date().toISOString(), sent: false }; list.push(rec); }
      rec.text = text; rec.editedTs = new Date().toISOString(); rec.sent = false; saveIdeas(list);
      if (remoteIdeas && remoteIdeas.items[it.id]) remoteIdeas.items[it.id].text = text;
      editingIdeaId = null;
      const ok = await postIdea(rec);
      if (ok) { const l2 = loadIdeas(); const f = l2.find((x) => x.id === it.id); if (f) f.sent = true; saveIdeas(l2); }
      $("ideaStatus").textContent = ok ? "Edit saved! 💖" : "Edit saved on this iPad 💖 We'll send it when you're online!";
      renderIdeas();
    });
    cn.addEventListener("click", () => { editingIdeaId = null; renderIdeas(); });
    row.append(sv, cn); li.append(ta, row);
    try { ta.focus({ preventScroll: true }); } catch (e) {}
  }
  function renderIdeas() {
    const ul = $("ideaList"); ul.textContent = "";
    const byId = new Map();
    for (const it of loadIdeas()) byId.set(it.id, { id: it.id, text: it.text, ts: it.ts || "", sent: Boolean(it.sent) });
    if (remoteIdeas) for (const id of Object.keys(remoteIdeas.items)) if (!byId.has(id)) { const e = remoteIdeas.items[id]; byId.set(id, { id, text: e.text, ts: e.ts || "", sent: true }); }
    const list = Array.from(byId.values()).sort((a, b) => (a.ts < b.ts ? 1 : a.ts > b.ts ? -1 : 0));
    if (!list.length) { const li = document.createElement("li"); li.className = "empty"; li.textContent = "No ideas yet — send your first one! 🌟"; ul.appendChild(li); return; }
    for (const it of list) {
      const st = statusFor(it.id, it.sent);
      const li = document.createElement("li");
      li.dataset.id = it.id; li.dataset.status = st.status.toLowerCase();
      const t = document.createElement("span"); t.className = "idea-text"; t.textContent = it.text;
      const s = document.createElement("span"); s.className = "st";
      const h = document.createElement("span"); h.className = "heart"; h.textContent = it.sent ? "💖" : "⏳"; h.setAttribute("aria-hidden", "true");
      const b = document.createElement("span"); b.className = "stbadge " + st.status.toLowerCase(); b.textContent = st.status;
      s.appendChild(h); s.appendChild(b);
      li.appendChild(t); li.appendChild(s);
      const eb = document.createElement("button"); eb.type = "button"; eb.className = "mini-pill idea-editbtn"; eb.textContent = "✏️ Edit"; eb.setAttribute("aria-label", "Edit idea: " + it.text);
      eb.addEventListener("click", () => startIdeaEdit(li, it));
      li.appendChild(eb);
      if (st.note) { const n = document.createElement("span"); n.className = "idea-note " + st.status.toLowerCase(); n.textContent = "📝 " + st.note; li.appendChild(n); }
      ul.appendChild(li);
    }
  }
  async function loadRemoteIdeas() {
    const ctrl = typeof AbortController !== "undefined" ? new AbortController() : null;
    const timer = ctrl ? setTimeout(() => ctrl.abort(), 9000) : null;
    try {
      const res = await fetch(IDEAS_EXPORT, { cache: "no-store", signal: ctrl ? ctrl.signal : undefined });
      if (!res.ok) return;
      const data = await res.json();
      const entries = data && data.entries && typeof data.entries === "object" ? data.entries : {};
      const items = {}; let map = {};
      for (const k of Object.keys(entries)) {
        const v = entries[k];
        if (k.indexOf("ideas/") === 0 && v && typeof v.text === "string") items[k.slice(6)] = { text: v.text.slice(0, 280), ts: typeof v.ts === "string" ? v.ts : "", status: v.status, note: v.note };
        else if (k === "statuses/map" && v && typeof v === "object") map = v;
      }
      remoteIdeas = { items, map };
      renderIdeas();
    } catch (e) { /* offline: keep local list + fallback statuses */ }
    finally { if (timer) clearTimeout(timer); }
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
    loadRemoteIdeas();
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
    if (!modes[mode].is3D) {
      modes[mode].update(dt);
      updateParticles(dt);
      ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
      ctx.clearRect(0, 0, W, H);
      modes[mode].draw(ctx);
      drawParticles(ctx);
    }
    frames++;
    requestAnimationFrame(frame);
  }

  window.addEventListener("resize", resize);
  window.addEventListener("orientationchange", () => setTimeout(resize, 150));
  if (window.ResizeObserver) new ResizeObserver(() => resize()).observe(stage);
  resize();
  setMode("mochi");

  function markTileNew(sel) {
    const el = document.querySelector(sel);
    if (!el || el.querySelector(".tile-new")) return;
    el.classList.add("has-new");
    const b = document.createElement("span");
    b.className = "tile-new";
    b.textContent = "✨ NEW";
    b.setAttribute("aria-hidden", "true");
    el.appendChild(b);
  }
  markTileNew('.worldcard[data-world="art"]');
  markTileNew('.hubcard[data-go="colorpop"]');
  markTileNew('.hubcard[data-go="draw"]');

  function jumpNewColorPop(id) {
    closeWhatsNew();
    enterGame("colorpop");
    cpop.pickId(id);
    STU.resetView(cpop);
  }
  function jumpNewLesson(id) {
    closeWhatsNew();
    enterGame("draw");
    drw.pickLesson(id);
  }
  function previewNodeForPage(p) {
    const pic = document.createElement("span");
    pic.className = "wn-spot-pic";
    if (p && (p.thumb || p.img)) {
      const im = document.createElement("img");
      im.src = p.thumb || p.img; im.alt = "";
      pic.appendChild(im);
    } else if (p) {
      const cv = document.createElement("canvas");
      cv.width = cv.height = 160;
      try { cpop.paintThumb(cv, p); } catch (err) {}
      pic.appendChild(cv);
    }
    return pic;
  }
  function buildWhatsNewSpotlight() {
    const list = document.querySelector("#wnSheet .wn-list");
    if (!list || document.getElementById("wnSpotlight")) return;
    const card = document.createElement("li");
    card.id = "wnSpotlight";
    card.className = "wn-spot";
    const title = document.createElement("strong");
    title.className = "wn-spot-title";
    title.textContent = "✨ New coloring pages & drawing lessons";
    card.appendChild(title);
    const cpHead = document.createElement("div");
    cpHead.className = "wn-spot-h";
    cpHead.textContent = "🌈 New Color Pop packs";
    card.appendChild(cpHead);
    const cpRow = document.createElement("div");
    cpRow.className = "wn-spot-row";
    const packOrder = [
      ["kid-cozy-kawaii", "Storybook Cozy Kawaii"],
      ["kid-kitties-animals", "Storybook Cats & Animals"],
      ["kid-magical-fashion", "Kid Storybook"],
      ["cats-animals", "Cats & Animals"],
      ["cozy-kawaii", "Cozy Kawaii"],
      ["fantasy-dragons", "Fantasy & Dragons"]
    ];
    const pages = (cpop && cpop.pages) || [];
    for (const [packId, label] of packOrder) {
      const p = pages.find((q) => q.packId === packId);
      if (!p) continue;
      const cell = document.createElement("div");
      cell.className = "wn-spot-cell";
      const hit = document.createElement("button");
      hit.type = "button";
      hit.className = "wn-spot-hit";
      hit.dataset.jump = "cp";
      hit.dataset.id = p.id;
      hit.setAttribute("aria-label", "Open " + label + ": " + p.name);
      hit.appendChild(previewNodeForPage(p));
      const nm = document.createElement("span");
      nm.className = "wn-spot-name";
      nm.textContent = label;
      hit.appendChild(nm);
      hit.addEventListener("click", () => { unlock(); jumpNewColorPop(p.id); Sound.play("pop", { vol: 0.4, rate: 1.15 }); });
      const tryb = document.createElement("button");
      tryb.type = "button";
      tryb.className = "pill wn-try-now";
      tryb.dataset.jump = "cp";
      tryb.dataset.id = p.id;
      tryb.textContent = "Try Now";
      tryb.addEventListener("click", () => { unlock(); jumpNewColorPop(p.id); Sound.play("pop", { vol: 0.4, rate: 1.15 }); });
      cell.append(hit, tryb);
      cpRow.appendChild(cell);
    }
    card.appendChild(cpRow);
    const drHead = document.createElement("div");
    drHead.className = "wn-spot-h";
    drHead.textContent = "✏️ New Learn to Draw lessons";
    card.appendChild(drHead);
    const drRow = document.createElement("div");
    drRow.className = "wn-spot-row";
    const lessons = ((window.DrawLessons && window.DrawLessons.list) || []).filter((L) => L.isNew);
    for (const L of lessons) {
      const cell = document.createElement("div");
      cell.className = "wn-spot-cell";
      const hit = document.createElement("button");
      hit.type = "button";
      hit.className = "wn-spot-hit";
      hit.dataset.jump = "lesson";
      hit.dataset.id = L.id;
      hit.setAttribute("aria-label", "Open lesson " + L.name);
      const pic = document.createElement("span");
      pic.className = "wn-spot-pic";
      const cv = document.createElement("canvas");
      cv.width = cv.height = 300;
      const g = cv.getContext("2d");
      g.fillStyle = "#ffffff"; g.fillRect(0, 0, 300, 300);
      try { if (window.DrawLessons && window.DrawLessons.paintPreview) window.DrawLessons.paintPreview(g, L); } catch (err) {}
      pic.appendChild(cv);
      const nm = document.createElement("span");
      nm.className = "wn-spot-name";
      nm.textContent = L.name;
      hit.append(pic, nm);
      hit.addEventListener("click", () => { unlock(); jumpNewLesson(L.id); Sound.play("pop", { vol: 0.4, rate: 1.15 }); });
      const tryb = document.createElement("button");
      tryb.type = "button";
      tryb.className = "pill wn-try-now";
      tryb.dataset.jump = "lesson";
      tryb.dataset.id = L.id;
      tryb.textContent = "Try Now";
      tryb.addEventListener("click", () => { unlock(); jumpNewLesson(L.id); Sound.play("pop", { vol: 0.4, rate: 1.15 }); });
      cell.append(hit, tryb);
      drRow.appendChild(cell);
    }
    card.appendChild(drRow);
    list.insertBefore(card, list.firstChild);
  }
  buildWhatsNewSpotlight();

  if (!whatsNewSeen()) setTimeout(() => openWhatsNew(null), 350);
  requestAnimationFrame(frame);

  // Debug/test hook (read-only state + local test helpers; no data leaves the device)
  window.__cbn = cbn;
  window.__clk = clk;
  window.__clo = clo;
  // read-only audio safety debug hook (no playback needed)
  window.__audioSafety = () => { const L = Sound.limiter; return { limited: !!(L && L instanceof DynamicsCompressorNode), initialized: !!Sound.ac, thresholdDb: L ? L.threshold.value : null, knee: L ? L.knee.value : null, ratio: L ? L.ratio.value : null, attack: L ? L.attack.value : null, release: L ? L.release.value : null, masterGain: Sound.master ? Sound.master.gain.value : null, sampleRate: Sound.ac ? Sound.ac.sampleRate : null }; };
  window.__drw = drw;
  window.__jelly = jelly;
  window.__sand = sand;
  window.__cpop = cpop;
  window.__stu = STU;
  window.__x5 = X5;
  window.__x6 = X6;
  window.__wax = waxcrack;
  window.__stk = stickers;
  window.__mv = STU_MV;
  window.__stwSfx = STW.sfx;
  window.__squishy = {
    get mode() { return mode; },
    get frames() { return frames; },
    buildVersion: APP_BUILD_VERSION,
    checkUpdate: checkForUpdate,
    setMode, showHub, enterGame, goTo, openQS, closeQS,
    sound: Sound,
    popit, mochi, slime, slimeStudio: { open: openSlimeStudio, load: loadCustomSlimes }, plush: plush3dMode, dumplings, noodles, tower, maker,
    ideasBase: IDEAS_BASE
  };
})();

/* anti-auto-zoom: block iOS Safari pinch/gesture page zoom everywhere (single taps and scrolling unaffected) */
(function () {
  var stop = function (e) { if (e.cancelable !== false) e.preventDefault(); };
  ["gesturestart", "gesturechange", "gestureend"].forEach(function (t) { document.addEventListener(t, stop, { passive: false }); });
})();
