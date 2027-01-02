/* Spin Art: shared, world-agnostic kaleidoscope / spin-art drawing game.
   The SAME file ships unchanged in each kids' world. Identity comes only from this script tag's data-* attributes:
     data-save-prefix, data-gallery-key, data-launcher
   Everything stays on this device: no network requests, no camera, no photo picker, no uploads, no sharing,
   no analytics, no third-party code, no streaks, no reward nags, no prompts.
   Motion is smooth (rotation + slowly breathing glow, well under 3 changes a second, no flashing).
   Sounds are soft synthesized tones routed through the app's existing master gain and peak limiter. */
(function () {
  "use strict";
  if (window.SpinArt) return;
  const TAU = Math.PI * 2;
  const SCRIPT = document.currentScript;
  const DS = (SCRIPT && SCRIPT.dataset) || {};
  const CFG = {
    savePrefix: /^[A-Za-z0-9_]{1,40}$/.test(DS.savePrefix || "") ? DS.savePrefix : "app",
    galleryKey: /^[A-Za-z0-9_.]{1,60}$/.test(DS.galleryKey || "") ? DS.galleryKey : "",
    launcher: DS.launcher || ""
  };
  const STATE_KEY = CFG.savePrefix + ".spinArt.v1";
  const GALLERY_KEY = CFG.galleryKey || (CFG.savePrefix + ".drawings.v1");
  const GALLERY_MAX = 48;
  const BG = "#070b24";
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const calm = () => !!(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);

  const BRUSHES = [
    { id: "wave", name: "Pink wave", color: "#ff5fd2" },
    { id: "doublewave", name: "Teal double wave", color: "#3ff0e0" },
    { id: "glow", name: "Orange glow", color: "#ff9a3c" },
    { id: "dotted", name: "Dotted pink", color: "#ff7ad9" },
    { id: "sparkle", name: "Purple sparkle", color: "#b98cff" },
    { id: "thin", name: "Thin blue", color: "#5aa8ff" },
    { id: "thick", name: "Thick pink", color: "#ff4fae" },
    { id: "greendouble", name: "Green double line", color: "#7dff6a" },
    { id: "rainbow", name: "Rainbow", color: "#ffd166" },
    { id: "neon", name: "Neon tube", color: "#8ffcff" }
  ];
  const PRESETS = [
    ["Orange", "#ff9a3c"], ["Yellow", "#ffe14d"], ["Green", "#6dff7a"], ["Cyan", "#4de8ff"],
    ["Blue", "#4d7dff"], ["Purple", "#b06dff"], ["Pink", "#ff5fc8"], ["White", "#ffffff"]
  ];
  const TEMPLATES = [["none", "Free draw"], ["flower", "Flower"], ["star", "Star"], ["swirl", "Swirl"], ["heart", "Heart"]];

  // ------------------------------------------------------------------ state
  const S = {
    open: false, slices: 6, brush: "thick", size: 5, color: "#ff5fc8", rainbow: true, tool: "brush",
    template: "flower", strokes: [], redoless: null, pan: { x: 0, y: 0 }, speed: 4, spinning: false,
    angle: 0, built: false, drawing: null, moving: null, stars: [], hueT: 0
  };
  let root, canvas, ctx, fxBtn, sizeOut, speedOut, toastEl, W = 0, H = 0, DPR = 1, R = 100, CX = 0, CY = 0;
  let raf = 0, lastT = 0, trail = null, tctx = null;

  function loadState() {
    try {
      const v = JSON.parse(localStorage.getItem(STATE_KEY) || "null");
      if (!v || typeof v !== "object") return;
      if (v.slices === 6 || v.slices === 8) S.slices = v.slices;
      if (BRUSHES.some((b) => b.id === v.brush)) S.brush = v.brush;
      if (typeof v.size === "number") S.size = clamp(Math.round(v.size), 1, 20);
      if (typeof v.color === "string" && /^#[0-9a-f]{6}$/i.test(v.color)) S.color = v.color;
      if (typeof v.rainbow === "boolean") S.rainbow = v.rainbow;
      if (TEMPLATES.some((t) => t[0] === v.template)) S.template = v.template;
      if (typeof v.speed === "number") S.speed = clamp(v.speed, 1, 10);
      if (Array.isArray(v.strokes)) S.strokes = v.strokes.filter(validStroke).slice(-400);
      if (v.pan && typeof v.pan.x === "number" && typeof v.pan.y === "number") S.pan = { x: clamp(v.pan.x, -1, 1), y: clamp(v.pan.y, -1, 1) };
    } catch (e) {}
  }
  function validStroke(s) {
    return s && (s.k === "s" || s.k === "t") && Array.isArray(s.p) && s.p.every((q) => Array.isArray(q) && q.length === 2 && isFinite(q[0]) && isFinite(q[1]));
  }
  function saveState() {
    try {
      localStorage.setItem(STATE_KEY, JSON.stringify({ v: 1, slices: S.slices, brush: S.brush, size: S.size, color: S.color, rainbow: S.rainbow, template: S.template, speed: S.speed, strokes: S.strokes.slice(-400), pan: S.pan }));
    } catch (e) {}
  }

  // ------------------------------------------------------------------ sound (through the app's limiter)
  function snd() { const q = window.__squishy; return q && q.sound ? q.sound : null; }
  function tone(freq, dur, vol, type) {
    const So = snd();
    if (!So || !So.enabled) return;
    try {
      if (!So.ac && typeof So.init === "function") So.init();
      if (!So.ac || !So.master) return;
      const t = So.ac.currentTime;
      const o = So.ac.createOscillator(); o.type = type || "sine"; o.frequency.value = freq;
      const g = So.ac.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(vol || 0.035, t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g); g.connect(So.master); o.start(t); o.stop(t + dur + 0.05);
    } catch (e) {}
  }
  const sfx = {
    tap: () => tone(880, 0.12, 0.025),
    draw: () => tone(660, 0.18, 0.018),
    stamp: () => { tone(1174, 0.25, 0.03); tone(1568, 0.3, 0.02); },
    undo: () => tone(440, 0.16, 0.025, "triangle"),
    spin: () => { tone(523, 0.4, 0.025); setTimeout(() => tone(784, 0.45, 0.022), 160); },
    save: () => { tone(659, 0.3, 0.03); setTimeout(() => tone(988, 0.4, 0.025), 140); }
  };

  // ------------------------------------------------------------------ DOM helpers
  const el = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; };
  function btn(cls, txt, label, attrs) {
    const b = el("button", cls, txt); b.type = "button"; if (label) b.setAttribute("aria-label", label);
    if (attrs) for (const k in attrs) b.setAttribute(k, attrs[k]);
    return b;
  }
  let toastTimer = 0;
  function toast(msg) {
    if (!toastEl) return;
    toastEl.textContent = msg; toastEl.hidden = false;
    clearTimeout(toastTimer); toastTimer = setTimeout(() => { toastEl.hidden = true; }, 2200);
  }

  // ------------------------------------------------------------------ templates (unit coords, radius 1)
  function templatePath(kind, n) {
    const pts = [];
    const push = (x, y) => pts.push([x, y]);
    if (kind === "flower") {
      for (let i = 0; i <= 240; i++) { const t = (i / 240) * TAU; const r = 0.5 + 0.34 * Math.cos(n * t); push(Math.cos(t) * r, Math.sin(t) * r); }
    } else if (kind === "star") {
      const m = n * 2;
      for (let i = 0; i <= m; i++) { const t = (i / m) * TAU - Math.PI / 2; const r = i % 2 === 0 ? 0.86 : 0.42; push(Math.cos(t) * r, Math.sin(t) * r); }
    } else if (kind === "swirl") {
      for (let i = 0; i <= 160; i++) { const t = i / 160; const a = t * Math.PI * 1.6 - Math.PI / 2; const r = 0.08 + t * 0.8; push(Math.cos(a) * r, Math.sin(a) * r); }
    } else if (kind === "heart") {
      for (let i = 0; i <= 200; i++) { const t = (i / 200) * TAU; const x = 16 * Math.pow(Math.sin(t), 3); const y = -(13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)); push(x / 19, y / 19 + 0.05); }
    }
    return pts;
  }

  // ------------------------------------------------------------------ geometry
  function artCenter() { return [CX + S.pan.x * R, CY + S.pan.y * R]; }
  function toArt(px, py) { const [ax, ay] = artCenter(); return [(px - ax) / R, (py - ay) / R]; }
  // symmetry copies: n rotations, each also mirrored (kaleidoscope / dihedral)
  function copies() {
    const n = S.slices, out = [];
    for (let k = 0; k < n; k++) { const a = (k * TAU) / n; out.push({ a, m: 1 }); out.push({ a, m: -1 }); }
    return out;
  }
  function applyCopy(g, c, spin) {
    const [ax, ay] = artCenter();
    g.translate(CX, CY);
    if (spin) g.rotate(spin);
    g.translate(ax - CX, ay - CY);
    g.rotate(c.a);
    g.scale(1, c.m);
  }

  // ------------------------------------------------------------------ brushes
  function strokeColor(st, i, total) {
    if (st.b === "rainbow") { const h = ((i / Math.max(1, total - 1)) * 300 + (st.h || 0)) % 360; return "hsl(" + h.toFixed(0) + ",100%,65%)"; }
    return st.c;
  }
  function drawPolyline(g, pts, width, color, opts) {
    if (!pts.length) return;
    g.save();
    g.lineCap = "round"; g.lineJoin = "round";
    g.strokeStyle = color; g.fillStyle = color; g.lineWidth = width;
    if (opts && opts.glow) { g.shadowColor = color; g.shadowBlur = opts.glow; }
    if (opts && opts.dash) g.setLineDash(opts.dash);
    if (pts.length === 1) { g.beginPath(); g.arc(pts[0][0], pts[0][1], width / 2, 0, TAU); g.fill(); }
    else { g.beginPath(); g.moveTo(pts[0][0], pts[0][1]); for (let i = 1; i < pts.length; i++) g.lineTo(pts[i][0], pts[i][1]); g.stroke(); }
    g.restore();
  }
  function offsetPts(pts, d) {
    return pts.map((p, i) => {
      const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)];
      let tx = b[0] - a[0], ty = b[1] - a[1]; const L = Math.hypot(tx, ty) || 1; tx /= L; ty /= L;
      return [p[0] - ty * d, p[1] + tx * d];
    });
  }
  function wavePts(pts, amp, freq) {
    return pts.map((p, i) => {
      const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)];
      let tx = b[0] - a[0], ty = b[1] - a[1]; const L = Math.hypot(tx, ty) || 1; tx /= L; ty /= L;
      const o = Math.sin(i * freq) * amp;
      return [p[0] - ty * o, p[1] + tx * o];
    });
  }
  function star(g, x, y, r, color, glow) {
    g.save(); g.fillStyle = color; if (glow) { g.shadowColor = color; g.shadowBlur = glow; }
    g.beginPath();
    for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU; const rr = i % 2 ? r * 0.38 : r; g.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); }
    g.closePath(); g.fill(); g.restore();
  }
  function renderStroke(g, st, unit) {
    const pts = st.p.map((q) => [q[0] * unit, q[1] * unit]);
    const sz = st.z || 5;
    const base = Math.max(1, sz * unit * 0.006);
    const col = st.c;
    switch (st.b) {
      case "wave": drawPolyline(g, wavePts(pts, base * 1.6, 0.55), base * 0.9, col, { glow: base * 2.2 }); break;
      case "doublewave": { const w = wavePts(pts, base * 1.5, 0.5); drawPolyline(g, offsetPts(w, base * 1.3), base * 0.7, col, { glow: base * 2 }); drawPolyline(g, offsetPts(w, -base * 1.3), base * 0.7, col, { glow: base * 2 }); break; }
      case "glow": drawPolyline(g, pts, base * 1.2, col, { glow: base * 5 }); drawPolyline(g, pts, base * 0.5, "#ffffff", {}); break;
      case "dotted": {
        g.save(); g.fillStyle = col; g.shadowColor = col; g.shadowBlur = base * 2;
        let acc = 0; const gap = base * 3.2;
        if (pts.length === 1) { g.beginPath(); g.arc(pts[0][0], pts[0][1], base, 0, TAU); g.fill(); }
        for (let i = 1; i < pts.length; i++) {
          const d = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
          acc += d;
          if (acc >= gap || i === 1) { acc = 0; g.beginPath(); g.arc(pts[i][0], pts[i][1], base * 0.95, 0, TAU); g.fill(); }
        }
        g.restore(); break;
      }
      case "sparkle": {
        drawPolyline(g, pts, base * 0.6, col, { glow: base * 2 });
        for (let i = 0; i < pts.length; i += 4) { const j = ((i * 7) % 5) - 2; star(g, pts[i][0] + j * base * 0.8, pts[i][1] - j * base * 0.6, base * (1.2 + ((i * 3) % 3) * 0.3), i % 8 === 0 ? "#ffffff" : col, base * 2); }
        break;
      }
      case "thin": drawPolyline(g, pts, Math.max(1, base * 0.45), col, { glow: base * 1.6 }); break;
      case "thick": drawPolyline(g, pts, base * 2.1, col, { glow: base * 2.4 }); break;
      case "greendouble": drawPolyline(g, offsetPts(pts, base * 1.1), base * 0.7, col, { glow: base * 2 }); drawPolyline(g, offsetPts(pts, -base * 1.1), base * 0.7, col, { glow: base * 2 }); break;
      case "rainbow": {
        for (let i = 1; i < pts.length; i++) drawPolyline(g, [pts[i - 1], pts[i]], base * 1.3, strokeColor(st, i, pts.length), { glow: base * 2.2 });
        if (pts.length === 1) drawPolyline(g, pts, base * 1.3, strokeColor(st, 0, 1), { glow: base * 2 });
        break;
      }
      case "neon": drawPolyline(g, pts, base * 2.4, col, { glow: base * 4 }); drawPolyline(g, pts, base * 0.9, "#ffffff", { glow: base }); break;
      default: drawPolyline(g, pts, base, col, { glow: base * 2 });
    }
  }
  function renderStamp(g, st, unit) {
    const [x, y] = [st.p[0][0] * unit, st.p[0][1] * unit];
    const r = Math.max(3, (st.z || 5) * unit * 0.012);
    star(g, x, y, r * 1.6, st.c, r * 1.5);
    for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU + 0.3; star(g, x + Math.cos(a) * r * 2.6, y + Math.sin(a) * r * 2.6, r * 0.55, i % 2 ? "#ffffff" : st.c, r); }
  }
  function renderArt(g, unit, spin, list) {
    const cs = copies();
    for (const st of list) {
      for (const c of cs) {
        g.save(); applyCopy(g, c, spin);
        if (st.k === "t") renderStamp(g, st, unit); else renderStroke(g, st, unit);
        g.restore();
      }
    }
  }

  // ------------------------------------------------------------------ background + guides
  function makeStars() {
    S.stars = [];
    let seed = 12345;
    const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
    for (let i = 0; i < 140; i++) S.stars.push([rnd(), rnd(), 0.4 + rnd() * 1.4, 0.35 + rnd() * 0.6]);
  }
  function drawBackground(g) {
    g.save();
    const grd = g.createRadialGradient(CX, CY, R * 0.2, CX, CY, Math.max(W, H) * 0.8);
    grd.addColorStop(0, "#0d1440"); grd.addColorStop(1, BG);
    g.fillStyle = grd; g.fillRect(0, 0, W, H);
    for (const s of S.stars) { g.globalAlpha = s[3]; g.fillStyle = "#dfe6ff"; g.beginPath(); g.arc(s[0] * W, s[1] * H, s[2], 0, TAU); g.fill(); }
    g.restore();
  }
  function drawGuides(g) {
    const [ax, ay] = artCenter();
    g.save();
    g.translate(ax, ay);
    g.strokeStyle = "rgba(190,200,255,0.55)"; g.lineWidth = 1.5;
    g.beginPath(); g.arc(0, 0, R, 0, TAU); g.stroke();
    g.strokeStyle = "rgba(190,200,255,0.28)"; g.lineWidth = 1;
    g.beginPath(); g.arc(0, 0, R * 0.5, 0, TAU); g.stroke();
    g.strokeStyle = "rgba(190,200,255,0.22)";
    for (let k = 0; k < S.slices; k++) { const a = (k * TAU) / S.slices - Math.PI / 2; g.beginPath(); g.moveTo(0, 0); g.lineTo(Math.cos(a) * R, Math.sin(a) * R); g.stroke(); }
    if (S.template !== "none") {
      const tp = templatePath(S.template, S.slices);
      g.save(); g.setLineDash([6, 7]); g.lineWidth = 2.2; g.strokeStyle = "rgba(214,190,255,0.85)"; g.lineCap = "round";
      g.beginPath(); tp.forEach((p, i) => (i ? g.lineTo(p[0] * R, p[1] * R) : g.moveTo(p[0] * R, p[1] * R))); g.stroke();
      g.restore();
    }
    g.fillStyle = "#ffffff"; g.beginPath(); g.arc(0, 0, 4, 0, TAU); g.fill();
    g.restore();
  }

  function draw(t) {
    if (!ctx) return;
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    if (S.spinning) {
      // trail: fade the previous frame gently toward the background (smooth, never flashing)
      if (!trail) { trail = document.createElement("canvas"); }
      if (trail.width !== canvas.width || trail.height !== canvas.height) { trail.width = canvas.width; trail.height = canvas.height; tctx = trail.getContext("2d"); tctx.setTransform(DPR, 0, 0, DPR, 0, 0); drawBackground(tctx); }
      ctx.drawImage(trail, 0, 0, W, H);
      ctx.save(); ctx.globalAlpha = calm() ? 0.5 : 0.22; drawBackground(ctx); ctx.restore();
      const breathe = 0.5 + 0.5 * Math.sin(t / 1400); // ~0.1 Hz glow breathing
      ctx.save();
      ctx.shadowColor = "rgba(160,140,255," + (0.35 + 0.25 * breathe).toFixed(3) + ")"; ctx.shadowBlur = 18 + 10 * breathe;
      renderArt(ctx, R, S.angle, S.strokes);
      ctx.restore();
      tctx.setTransform(1, 0, 0, 1, 0, 0); tctx.clearRect(0, 0, trail.width, trail.height); tctx.drawImage(canvas, 0, 0);
    } else {
      drawBackground(ctx);
      renderArt(ctx, R, 0, S.strokes);
      drawGuides(ctx);
    }
  }

  function loop(t) {
    if (!S.open) { raf = 0; return; }
    const dt = Math.min(0.05, (t - lastT) / 1000 || 0); lastT = t;
    if (S.spinning) {
      const rps = 0.02 + (S.speed / 10) * 0.23; // 0.04 .. 0.25 turns per second
      S.angle = (S.angle + dt * rps * TAU) % TAU;
      draw(t);
    }
    raf = requestAnimationFrame(loop);
  }

  // ------------------------------------------------------------------ layout
  function layout() {
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    W = Math.max(1, Math.round(rect.width)); H = Math.max(1, Math.round(rect.height));
    DPR = clamp(window.devicePixelRatio || 1, 1, 3);
    canvas.width = Math.round(W * DPR); canvas.height = Math.round(H * DPR);
    CX = W / 2; CY = H / 2; R = Math.max(40, Math.min(W, H) * 0.46);
    trail = null;
    draw(performance.now());
  }

  // ------------------------------------------------------------------ pointer input
  function pos(e) { const r = canvas.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; }
  function onDown(e) {
    if (e.pointerType === "touch" && e.isPrimary === false) return;
    e.preventDefault();
    try { canvas.setPointerCapture(e.pointerId); } catch (x) {}
    if (S.spinning) return;
    const [px, py] = pos(e);
    if (S.tool === "move") { S.moving = { id: e.pointerId, x: px, y: py, ox: S.pan.x, oy: S.pan.y }; return; }
    const a = toArt(px, py);
    if (S.tool === "stamp") {
      S.strokes.push({ k: "t", b: "stamp", c: S.color, z: S.size, p: [[a[0], a[1]]] });
      sfx.stamp(); saveState(); draw(performance.now()); syncUndo(); return;
    }
    S.drawing = { id: e.pointerId, st: { k: "s", b: S.brush, c: S.color, z: S.size, h: Math.round(S.hueT) % 360, p: [a] } };
    S.hueT += 40;
    S.strokes.push(S.drawing.st);
    draw(performance.now());
  }
  function onMove(e) {
    if (S.moving && e.pointerId === S.moving.id) {
      const [px, py] = pos(e);
      S.pan.x = clamp(S.moving.ox + (px - S.moving.x) / R, -0.9, 0.9);
      S.pan.y = clamp(S.moving.oy + (py - S.moving.y) / R, -0.9, 0.9);
      draw(performance.now()); return;
    }
    if (!S.drawing || e.pointerId !== S.drawing.id) return;
    e.preventDefault();
    const [px, py] = pos(e);
    const a = toArt(px, py);
    const p = S.drawing.st.p, last = p[p.length - 1];
    if (Math.hypot(a[0] - last[0], a[1] - last[1]) * R >= 1.5) { p.push(a); draw(performance.now()); }
  }
  function onUp(e) {
    if (S.moving && e.pointerId === S.moving.id) { S.moving = null; saveState(); return; }
    if (!S.drawing || e.pointerId !== S.drawing.id) return;
    S.drawing = null; sfx.draw(); saveState(); syncUndo(); draw(performance.now());
  }

  // ------------------------------------------------------------------ gallery (existing Art Book, local only)
  function saveToGallery() {
    if (!S.strokes.length) { toast("Draw something first ✨"); return false; }
    const size = 520;
    const c = document.createElement("canvas"); c.width = c.height = size;
    const g = c.getContext("2d");
    const grd = g.createRadialGradient(size / 2, size / 2, size * 0.1, size / 2, size / 2, size * 0.75);
    grd.addColorStop(0, "#0d1440"); grd.addColorStop(1, BG);
    g.fillStyle = grd; g.fillRect(0, 0, size, size);
    for (const s of S.stars) { g.globalAlpha = s[3]; g.fillStyle = "#dfe6ff"; g.beginPath(); g.arc(s[0] * size, s[1] * size, s[2], 0, TAU); g.fill(); }
    g.globalAlpha = 1;
    const keep = { CX, CY, R };
    CX = size / 2; CY = size / 2; R = size * 0.46;
    renderArt(g, R, S.spinning ? S.angle : 0, S.strokes);
    CX = keep.CX; CY = keep.CY; R = keep.R;
    const img = c.toDataURL("image/jpeg", 0.88); c.width = c.height = 0;
    let data = { v: 1, items: [] };
    try { const v = JSON.parse(localStorage.getItem(GALLERY_KEY) || "null"); if (v && Array.isArray(v.items)) data = v; } catch (e) {}
    data.items = data.items.filter((i) => i && typeof i.img === "string");
    data.items.push({ id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6), title: "Spin Art", lesson: "Spin Art", emoji: "🌀", ts: new Date().toISOString(), img });
    let ok = false;
    for (let tries = 0; tries < GALLERY_MAX + 1; tries++) {
      while (data.items.length > GALLERY_MAX) data.items.shift();
      try { localStorage.setItem(GALLERY_KEY, JSON.stringify(data)); ok = true; break; } catch (e) { if (data.items.length <= 1) break; data.items.shift(); }
    }
    if (ok) { sfx.save(); toast("Saved to your Art Book! 📖💖"); } else toast("Oops, no room to save 💭");
    return ok;
  }

  // ------------------------------------------------------------------ UI
  function syncUndo() { const u = root.querySelector(".sa-undo"); if (u) u.disabled = !S.strokes.length; }
  function syncSound() {
    const So = snd(); const on = !So || So.enabled !== false;
    for (const b of root.querySelectorAll(".sa-sound")) { b.textContent = on ? "🔊" : "🔇"; b.setAttribute("aria-pressed", on ? "true" : "false"); b.setAttribute("aria-label", on ? "Sound on. Tap to turn sound off" : "Sound off. Tap to turn sound on"); }
  }
  function syncChoices() {
    for (const b of root.querySelectorAll(".sa-brush")) { const on = b.dataset.brush === S.brush; b.classList.toggle("sel", on); b.setAttribute("aria-pressed", on ? "true" : "false"); }
    for (const b of root.querySelectorAll(".sa-swatch")) { const on = !S.rainbow && b.dataset.color.toLowerCase() === S.color.toLowerCase(); b.classList.toggle("sel", on); b.setAttribute("aria-pressed", on ? "true" : "false"); }
    const w = root.querySelector(".sa-wheel"); w.classList.toggle("sel", S.rainbow); w.setAttribute("aria-pressed", S.rainbow ? "true" : "false");
    for (const b of root.querySelectorAll(".sa-tool")) { const on = b.dataset.tool === S.tool; b.classList.toggle("sel", on); b.setAttribute("aria-pressed", on ? "true" : "false"); }
    for (const b of root.querySelectorAll(".sa-slices")) { const on = Number(b.dataset.n) === S.slices; b.classList.toggle("sel", on); b.setAttribute("aria-pressed", on ? "true" : "false"); }
    for (const b of root.querySelectorAll(".sa-tpl")) { const on = b.dataset.tpl === S.template; b.classList.toggle("sel", on); b.setAttribute("aria-pressed", on ? "true" : "false"); }
    root.querySelector(".sa-size").value = String(S.size); sizeOut.textContent = String(S.size);
    root.querySelector(".sa-speed").value = String(S.speed); speedOut.textContent = String(S.speed);
    root.dataset.template = S.template; root.dataset.slices = String(S.slices); root.dataset.tool = S.tool; root.dataset.brush = S.brush;
    syncUndo(); syncSound();
  }
  function brushPreview(b) {
    const c = el("canvas", "sa-bprev"); c.width = 88; c.height = 56;
    const g = c.getContext("2d"); g.fillStyle = "#0b1030"; g.fillRect(0, 0, 88, 56);
    const pts = []; for (let i = 0; i <= 30; i++) pts.push([(8 + i * 2.4) / 28, (28 + Math.sin(i * 0.35) * 6) / 28]);
    renderStroke(g, { k: "s", b: b.id, c: b.color, z: 6, h: 0, p: pts }, 28);
    return c;
  }

  function build() {
    if (S.built) return;
    S.built = true;
    root = el("div", "sa-root"); root.id = "spinArt"; root.hidden = true; root.setAttribute("role", "dialog"); root.setAttribute("aria-label", "Spin Art");
    const top = el("div", "sa-top");
    const back = btn("sa-round sa-back", "←", "Back to the world");
    const sound = btn("sa-round sa-sound", "🔊", "Sound on or off");
    const stamp = btn("sa-round sa-tool sa-stampbtn", "✦", "Sparkle stamp tool", { "data-tool": "stamp" });
    const left = el("div", "sa-topleft"); left.append(back, sound, stamp);
    const right = el("div", "sa-topright");
    const done = btn("sa-done", "Done", "Done: save my Spin Art to my Art Book");
    const skip = btn("sa-round sa-skip", "»", "Skip to the next trace template");
    right.append(done, skip);
    top.append(left, right);

    const stage = el("div", "sa-stage");
    canvas = el("canvas", "sa-canvas"); canvas.setAttribute("aria-label", "Spin Art drawing canvas"); ctx = canvas.getContext("2d");
    stage.appendChild(canvas);
    toastEl = el("div", "sa-toast"); toastEl.hidden = true; toastEl.setAttribute("role", "status"); stage.appendChild(toastEl);

    const opts = el("div", "sa-opts");
    const sl = el("div", "sa-group"); sl.appendChild(el("span", "sa-lbl", "Slices"));
    for (const n of [6, 8]) { const b = btn("sa-chip sa-slices", String(n), n + " slices"); b.dataset.n = String(n); sl.appendChild(b); }
    const tp = el("div", "sa-group sa-tpls"); tp.appendChild(el("span", "sa-lbl", "Trace"));
    for (const [id, name] of TEMPLATES) { const b = btn("sa-chip sa-tpl", name, "Trace template: " + name); b.dataset.tpl = id; tp.appendChild(b); }
    opts.append(sl, tp);

    const bottom = el("div", "sa-bottom");
    const sizeRow = el("label", "sa-sizerow"); sizeRow.appendChild(el("span", "sa-lbl", "Size"));
    const size = el("input", "sa-size"); size.type = "range"; size.min = "1"; size.max = "20"; size.step = "1"; size.setAttribute("aria-label", "Brush size");
    sizeOut = el("output", "sa-sizeout", "5"); sizeRow.append(size, sizeOut);

    const brushes = el("div", "sa-brushes"); brushes.setAttribute("role", "group"); brushes.setAttribute("aria-label", "Neon brushes");
    for (const b of BRUSHES) { const t = btn("sa-brush", null, b.name + " brush"); t.dataset.brush = b.id; t.appendChild(brushPreview(b)); t.appendChild(el("span", "sa-check", "✓")); brushes.appendChild(t); }

    const tools = el("div", "sa-tools");
    const undo = btn("sa-tool sa-undo", "↶", "Undo");
    const brush = btn("sa-tool sa-tool", "🖌", "Brush tool", { "data-tool": "brush" }); brush.classList.add("sa-brushbtn");
    const newTag = el("span", "sa-newtag", "New"); brush.appendChild(newTag);
    const move = btn("sa-tool sa-movebtn", "✥", "Move tool: drag to move the art", { "data-tool": "move" });
    const stamp2 = btn("sa-tool sa-stampbtn2", "✦", "Sparkle stamp tool", { "data-tool": "stamp" });
    undo.classList.add("sa-tool"); brush.classList.add("sa-tool");
    fxBtn = btn("sa-fx", "▶ Effects & Spin", "Effects and Spin");
    tools.append(undo, brush, move, stamp2, fxBtn);

    const colors = el("div", "sa-colors"); colors.setAttribute("role", "group"); colors.setAttribute("aria-label", "Colors");
    const wheelWrap = el("label", "sa-wheelwrap");
    const wheel = btn("sa-wheel", "", "Rainbow color picker");
    const picker = el("input", "sa-picker"); picker.type = "color"; picker.value = S.color; picker.setAttribute("aria-label", "Pick any color"); picker.tabIndex = -1;
    wheelWrap.append(wheel, picker);
    colors.appendChild(wheelWrap);
    for (const [nm, hex] of PRESETS) { const s = btn("sa-swatch", "", nm); s.dataset.color = hex; s.style.background = hex; colors.appendChild(s); }

    const fx = el("div", "sa-fxbar"); fx.hidden = true;
    const spRow = el("label", "sa-sizerow"); spRow.appendChild(el("span", "sa-lbl", "Speed"));
    const speed = el("input", "sa-speed"); speed.type = "range"; speed.min = "1"; speed.max = "10"; speed.step = "1"; speed.setAttribute("aria-label", "Spin speed");
    speedOut = el("output", "sa-speedout", "4"); spRow.append(speed, speedOut);
    const stop = btn("sa-chip sa-stop", "■ Stop spin", "Stop spinning and keep drawing");
    fx.append(spRow, stop);

    bottom.append(sizeRow, brushes, tools, colors);
    root.append(top, opts, stage, fx, bottom);
    document.body.appendChild(root);

    // events
    back.addEventListener("click", () => { sfx.tap(); close(); });
    sound.addEventListener("click", () => { const sb = document.getElementById("soundBtn"); if (sb) sb.click(); syncSound(); sfx.tap(); });
    stamp.addEventListener("click", () => { S.tool = "stamp"; sfx.tap(); syncChoices(); });
    stamp2.addEventListener("click", () => { S.tool = "stamp"; sfx.tap(); syncChoices(); });
    brush.addEventListener("click", () => { S.tool = "brush"; sfx.tap(); syncChoices(); });
    move.addEventListener("click", () => { S.tool = "move"; sfx.tap(); syncChoices(); toast("Drag to move your art ✥"); });
    undo.addEventListener("click", () => { if (S.strokes.length) { S.strokes.pop(); sfx.undo(); saveState(); draw(performance.now()); } syncUndo(); });
    done.addEventListener("click", () => { saveToGallery(); });
    skip.addEventListener("click", () => { const i = TEMPLATES.findIndex((t) => t[0] === S.template); S.template = TEMPLATES[(i + 1) % TEMPLATES.length][0]; sfx.tap(); saveState(); syncChoices(); draw(performance.now()); });
    for (const b of root.querySelectorAll(".sa-slices")) b.addEventListener("click", () => { S.slices = Number(b.dataset.n); sfx.tap(); saveState(); syncChoices(); draw(performance.now()); });
    for (const b of root.querySelectorAll(".sa-tpl")) b.addEventListener("click", () => { S.template = b.dataset.tpl; sfx.tap(); saveState(); syncChoices(); draw(performance.now()); });
    for (const b of root.querySelectorAll(".sa-brush")) b.addEventListener("click", () => { S.brush = b.dataset.brush; S.tool = "brush"; sfx.tap(); saveState(); syncChoices(); });
    for (const s of root.querySelectorAll(".sa-swatch")) s.addEventListener("click", () => { S.color = s.dataset.color; S.rainbow = false; sfx.tap(); saveState(); syncChoices(); });
    wheel.addEventListener("click", () => { S.rainbow = true; picker.value = S.color; try { picker.click(); } catch (e) {} syncChoices(); });
    picker.addEventListener("input", () => { if (/^#[0-9a-f]{6}$/i.test(picker.value)) { S.color = picker.value; S.rainbow = false; saveState(); syncChoices(); } });
    size.addEventListener("input", () => { S.size = clamp(Number(size.value) || 5, 1, 20); sizeOut.textContent = String(S.size); saveState(); });
    speed.addEventListener("input", () => { S.speed = clamp(Number(speed.value) || 4, 1, 10); speedOut.textContent = String(S.speed); saveState(); });
    fxBtn.addEventListener("click", () => {
      if (!S.strokes.length) { toast("Draw something first ✨"); return; }
      S.spinning = !S.spinning; trail = null; fx.hidden = !S.spinning;
      fxBtn.textContent = S.spinning ? "⏸ Stop Spin" : "▶ Effects & Spin";
      root.classList.toggle("spinning", S.spinning);
      if (S.spinning) sfx.spin(); else { S.angle = 0; sfx.tap(); }
      draw(performance.now());
    });
    stop.addEventListener("click", () => { if (S.spinning) fxBtn.click(); });
    canvas.addEventListener("pointerdown", onDown);
    canvas.addEventListener("pointermove", onMove);
    canvas.addEventListener("pointerup", onUp);
    canvas.addEventListener("pointercancel", onUp);
    canvas.addEventListener("dblclick", (e) => e.preventDefault());
    window.addEventListener("resize", () => { if (S.open) layout(); });
    window.addEventListener("orientationchange", () => { if (S.open) setTimeout(layout, 150); });
    document.addEventListener("keydown", (e) => { if (S.open && e.key === "Escape") close(); });
  }

  function open() {
    build(); loadState();
    S.open = true; S.spinning = false; S.angle = 0; trail = null;
    root.hidden = false; root.classList.remove("spinning");
    root.querySelector(".sa-fxbar").hidden = true; fxBtn.textContent = "▶ Effects & Spin";
    document.body.classList.add("sa-open");
    makeStars(); syncChoices();
    requestAnimationFrame(() => { layout(); if (!raf) { lastT = performance.now(); raf = requestAnimationFrame(loop); } });
  }
  function close() {
    if (!S.open) return;
    S.open = false; S.spinning = false; saveState();
    root.hidden = true; document.body.classList.remove("sa-open");
    if (raf) { cancelAnimationFrame(raf); raf = 0; }
  }

  function mountLauncher() {
    if (!CFG.launcher) return;
    const host = document.querySelector(CFG.launcher); if (!host) return;
    const placed = host.querySelector(".sa-launch");
    if (placed) { placed.addEventListener("click", (e) => { e.stopPropagation(); open(); }); return; }
    const b = btn("hubcard new sa-launch", null, "Open Spin Art");
    b.append(el("span", "hub-emoji", "🌀"), el("span", "hub-name", "Spin Art"), el("span", "hub-sub", "Draw a mandala, then spin it with glow!"), el("span", "hub-new", "✨ NEW"));
    b.querySelector(".hub-emoji").setAttribute("aria-hidden", "true");
    b.addEventListener("click", (e) => { e.stopPropagation(); open(); });
    host.appendChild(b);
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", mountLauncher); else mountLauncher();

  window.SpinArt = {
    open, close,
    debug() {
      return { open: S.open, slices: S.slices, brush: S.brush, size: S.size, color: S.color, tool: S.tool, template: S.template, strokes: S.strokes.length, pan: { x: S.pan.x, y: S.pan.y }, spinning: S.spinning, angle: S.angle, speed: S.speed, copies: S.slices * 2, brushes: BRUSHES.map((b) => b.id), stateKey: STATE_KEY, galleryKey: GALLERY_KEY, center: [CX, CY], artCenter: artCenter(), R, W, H };
    },
    // test helper: art-space point -> screen point
    toScreen(x, y) { const [ax, ay] = artCenter(); return [ax + x * R, ay + y * R]; }
  };
})();
