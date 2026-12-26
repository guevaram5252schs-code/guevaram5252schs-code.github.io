/* Melody's World xmas6: 5-World Hub helpers, Dream Room Designer, Slime & Squishy Shop, Mystery Box & Collection Book,
   Make Your Own Clicky, "Turn Your Drawing Into..." (Free Draw), 16.7M-Color Studio and Apple Pencil pressure.
   100% on-device: no camera, no photos leave the device, no network, no speech, no real money (play coins live in localStorage).
   Every sound is synthesized with Web Audio into a gain that feeds Sound.master -> the H.870 master limiter.
   Animations are smooth and slow (no strobing, <=3 flashes/sec). */
(function () {
  "use strict";
  window.MelodyX6 = function (api) {
    const { Sound, $, clamp, TAU, unlock, dims, drawCustomSquishy, loadCustomSquishies, drw, STU, nav } = api;
    const LS = {
      get(k, d) { try { const v = JSON.parse(localStorage.getItem(k) || "null"); return v == null ? d : v; } catch (e) { return d; } },
      set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } },
    };
    const say = (msg) => { const h = $("hint"); if (!h) return; h.textContent = msg; h.classList.remove("hide"); clearTimeout(say.t); say.t = setTimeout(() => h.classList.add("hide"), 2600); };
    const calmMQ = window.matchMedia ? window.matchMedia("(prefers-reduced-motion: reduce)") : null;
    const calm = () => !!(calmMQ && calmMQ.matches);
    const lerp = (a, b, t) => a + (b - a) * t;
    const hx = (h) => { h = String(h || "#ffffff").replace("#", ""); return [parseInt(h.slice(0, 2), 16) || 0, parseInt(h.slice(2, 4), 16) || 0, parseInt(h.slice(4, 6), 16) || 0]; };
    const toHex = (r, g, b) => "#" + [r, g, b].map((v) => { const s = Math.round(clamp(v, 0, 255)).toString(16); return s.length < 2 ? "0" + s : s; }).join("");
    const rgba = (h, a) => { const c = hx(h); return "rgba(" + c[0] + "," + c[1] + "," + c[2] + "," + a + ")"; };
    const mix = (h1, h2, t) => { const a = hx(h1), b = hx(h2); return toHex(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t); };
    const shade = (h, a) => (a < 0 ? mix(h, "#2a1830", -a) : mix(h, "#ffffff", a));
    const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
    const el = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; };
    const btn = (cls, txt, label) => { const b = el("button", cls, txt); b.type = "button"; if (label) b.setAttribute("aria-label", label); return b; };
    const EMOJI_FONT = '"Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif';
    const emoji = (g, ch, x, y, px) => { g.save(); g.fillStyle = "#111111"; g.font = Math.max(6, px) + "px " + EMOJI_FONT; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText(ch, x, y); g.restore(); };
    const rr = (g, x, y, w, h, r) => { r = Math.min(r, w / 2, h / 2); g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); };
    const imgs = {};
    const imgOf = (url) => { if (!url) return null; let im = imgs[url]; if (!im) { im = new Image(); im.src = url; imgs[url] = im; } return im.complete && im.naturalWidth ? im : null; };

    // ================================================================ synth (gain -> Sound.master -> H.870 limiter)
    const AU = {
      bus: null, plays: 0, last: "", lastAt: {},
      ac() {
        if (!Sound.enabled) return null;
        Sound.init(); const ac = Sound.ac; if (!ac || !Sound.master) return null;
        if (!this.bus || this.bus.context !== ac) { this.bus = ac.createGain(); this.bus.gain.value = 0.9; this.bus.connect(Sound.master); }
        return ac;
      },
      nb: null,
      noise(ac) { if (this.nb && this.nb.sampleRate === ac.sampleRate) return this.nb; const n = Math.floor(ac.sampleRate * 0.8); this.nb = ac.createBuffer(1, n, ac.sampleRate); const d = this.nb.getChannelData(0); for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1; return this.nb; },
      env(ac, t, peak, dur) { const g = ac.createGain(); g.gain.setValueAtTime(0.001, t); g.gain.exponentialRampToValueAtTime(Math.max(0.002, peak), t + 0.006); g.gain.exponentialRampToValueAtTime(0.001, t + dur); g.connect(this.bus); return g; },
      tone(ac, t, type, f0, f1, dur, peak) { const o = ac.createOscillator(); o.type = type; o.frequency.setValueAtTime(f0, t); if (f1) o.frequency.exponentialRampToValueAtTime(f1, t + dur); o.connect(this.env(ac, t, peak, dur)); o.start(t); o.stop(t + dur + 0.05); },
      grain(ac, t, type, f, q, dur, peak) { const s = ac.createBufferSource(); s.buffer = this.noise(ac); const fl = ac.createBiquadFilter(); fl.type = type; fl.frequency.value = f; fl.Q.value = q; s.connect(fl); fl.connect(this.env(ac, t, peak, dur)); s.start(t, Math.random() * 0.5); s.stop(t + dur + 0.05); },
      play(kind, vol, gap) {
        const ac = this.ac(); if (!ac) return;
        const now = ac.currentTime; if (this.lastAt[kind] && now - this.lastAt[kind] < (gap || 0.04)) return; this.lastAt[kind] = now;
        const t = now + 0.006, v = clamp(vol == null ? 0.8 : vol, 0, 1); if (v <= 0.01) return;
        const P = (x) => x * v;
        if (kind === "chime") { this.tone(ac, t, "sine", 1046, 0, 0.5, P(0.12)); this.tone(ac, t + 0.07, "sine", 1318, 0, 0.45, P(0.1)); this.tone(ac, t + 0.14, "sine", 1568, 0, 0.5, P(0.08)); }
        else if (kind === "coin") { this.tone(ac, t, "triangle", 988, 0, 0.12, P(0.16)); this.tone(ac, t + 0.09, "triangle", 1319, 0, 0.32, P(0.16)); }
        else if (kind === "thock") { this.tone(ac, t, "sine", 150, 90, 0.09, P(0.3)); this.grain(ac, t, "lowpass", 900, 0.8, 0.05, P(0.22)); this.grain(ac, t, "bandpass", 2400, 3, 0.015, P(0.08)); }
        else if (kind === "thockup") { this.tone(ac, t, "sine", 210, 140, 0.05, P(0.12)); this.grain(ac, t, "lowpass", 1400, 0.8, 0.03, P(0.1)); }
        else if (kind === "clicky") { this.grain(ac, t, "highpass", 3200, 1.4, 0.018, P(0.3)); this.tone(ac, t, "square", 2600, 1800, 0.02, P(0.05)); this.tone(ac, t, "sine", 420, 260, 0.04, P(0.12)); }
        else if (kind === "clickyup") { this.grain(ac, t, "highpass", 4200, 1.4, 0.012, P(0.18)); }
        else if (kind === "softpop") { this.tone(ac, t, "sine", 480, 980, 0.1, P(0.24)); this.grain(ac, t, "bandpass", 1600, 2, 0.03, P(0.06)); }
        else if (kind === "squeak") { this.tone(ac, t, "triangle", 900, 1500, 0.08, P(0.14)); this.tone(ac, t + 0.08, "triangle", 1500, 1150, 0.1, P(0.1)); }
        else if (kind === "squish") { this.grain(ac, t, "lowpass", 480, 1.1, 0.24, P(0.26)); this.tone(ac, t, "sine", 200, 100, 0.22, P(0.12)); this.grain(ac, t + 0.05, "bandpass", 900, 3, 0.1, P(0.06)); }
        else if (kind === "stretch") { const s = ac.createBufferSource(); s.buffer = this.noise(ac); const fl = ac.createBiquadFilter(); fl.type = "bandpass"; fl.Q.value = 2; fl.frequency.setValueAtTime(400, t); fl.frequency.exponentialRampToValueAtTime(1300, t + 0.3); s.connect(fl); fl.connect(this.env(ac, t, P(0.14), 0.32)); s.start(t); s.stop(t + 0.4); }
        else if (kind === "crunch") { for (let i = 0; i < 9; i++) this.grain(ac, t + Math.random() * 0.1, "highpass", 2500 + Math.random() * 4000, 1.2, 0.012 + Math.random() * 0.02, P(0.14 + Math.random() * 0.1)); }
        else if (kind === "whoosh") { const s = ac.createBufferSource(); s.buffer = this.noise(ac); const fl = ac.createBiquadFilter(); fl.type = "bandpass"; fl.Q.value = 1.2; fl.frequency.setValueAtTime(300, t); fl.frequency.exponentialRampToValueAtTime(2600, t + 0.5); s.connect(fl); fl.connect(this.env(ac, t, P(0.14), 0.55)); s.start(t); s.stop(t + 0.6); }
        else if (kind === "open") { this.play("whoosh", v, 0); this.tone(ac, t + 0.35, "sine", 784, 0, 0.4, P(0.12)); this.tone(ac, t + 0.45, "sine", 1046, 0, 0.5, P(0.12)); this.tone(ac, t + 0.55, "sine", 1568, 0, 0.7, P(0.1)); }
        this.plays++; this.last = kind;
      },
    };

    // ================================================================ shared: play coins, art cutouts, feel sliders
    const ECON_KEY = "squishyWorld.playCoins.v1", COLL_KEY = "squishyWorld.collection.v1", ART_KEY = "squishyWorld.drawnArt.v1", FEEL_KEY = "squishyWorld.x6Feel.v1";
    const econ = Object.assign({ v: 1, coins: 0, served: 0, gift: 0, earned: 0 }, LS.get(ECON_KEY, {}));
    const saveEcon = () => LS.set(ECON_KEY, econ);
    const feel = Object.assign({ firm: 50, rebound: 45, stretch: 55, vol: 80 }, LS.get(FEEL_KEY, {}));
    for (const k of ["firm", "rebound", "stretch", "vol"]) feel[k] = clamp(Number(feel[k]) || 0, 0, 100);
    const saveFeel = () => LS.set(FEEL_KEY, feel);
    let art = LS.get(ART_KEY, []); if (!Array.isArray(art)) art = [];
    art = art.filter((a) => a && typeof a.url === "string" && a.url.indexOf("data:image/png") === 0);
    const saveArt = () => { while (art.length > 12) art.shift(); while (art.length && !LS.set(ART_KEY, art)) art.shift(); };
    const artById = (id) => art.find((a) => a.id === id) || null;

    // ---- panel helpers (reuse the Wax & Crunch tool look)
    const host = () => $("x6Tools");
    const P = {
      clear() { const h = host(); h.textContent = ""; return h; },
      row(cls) { const r = el("div", cls); host().appendChild(r); return r; },
      sub(row, em, label, on, fn, data) { const b = btn("wx-sub" + (on ? " active" : ""), "", label); const s = el("span", "wx-subem", em); s.setAttribute("aria-hidden", "true"); b.append(s, el("span", "", label)); b.setAttribute("aria-pressed", on ? "true" : "false"); if (data) for (const k in data) b.dataset[k] = data[k]; b.addEventListener("click", () => { unlock(); fn(b); }); row.appendChild(b); return b; },
      chip(row, txt, label, on, fn, data) { const b = btn("wx-chip" + (on ? " active" : ""), txt, label); b.setAttribute("aria-pressed", on ? "true" : "false"); if (data) for (const k in data) b.dataset[k] = data[k]; b.addEventListener("click", () => { unlock(); fn(b); }); row.appendChild(b); return b; },
      sw(row, hex, name, on, fn) { const b = btn("wx-sw" + (on ? " active" : ""), "", name); b.style.setProperty("--c", hex); b.dataset.c = hex; b.setAttribute("aria-pressed", on ? "true" : "false"); b.addEventListener("click", () => { unlock(); fn(b); }); row.appendChild(b); return b; },
      slider(grid, id, label, val, fmt, fn, min, max) {
        const l = el("label", "wx-f"); const n = el("span", "wx-fl", label); const v = el("span", "wx-fv", fmt(val)); v.id = id + "V";
        const i = el("input"); i.type = "range"; i.min = String(min == null ? 0 : min); i.max = String(max == null ? 100 : max); i.step = "1"; i.value = String(val); i.id = id; i.setAttribute("aria-label", label);
        i.addEventListener("input", () => { const x = Number(i.value); v.textContent = fmt(x); fn(x); });
        l.append(n, v, i); grid.appendChild(l); return i;
      },
      activate(row, b) { for (const o of row.children) { const on = o === b; o.classList.toggle("active", on); if (o.hasAttribute("aria-pressed")) o.setAttribute("aria-pressed", on ? "true" : "false"); } },
      feelGrid(onChange, labels) {
        const g = P.row("wx-feel x6-feel");
        const L = Object.assign({ firm: "💪 Firmness", rebound: "🐢 Slow-Rise Rebound", stretch: "🫠 Stretchiness", vol: "🔊 ASMR Volume" }, labels || {});
        for (const k of ["firm", "rebound", "stretch", "vol"]) P.slider(g, "x6F_" + k, L[k], feel[k], (x) => (k === "vol" ? x + "%" : String(x)), (x) => { feel[k] = x; saveFeel(); if (onChange) onChange(k, x); });
        return g;
      },
    };
    const sparks = [];
    const sparkle = (x, y, n, cols) => { if (calm()) n = Math.min(n, 4); cols = cols || ["#ffd84d", "#ff8fc7", "#9fd7ff", "#c7a6ff"]; for (let i = 0; i < n; i++) { const a = Math.random() * TAU, sp = 40 + Math.random() * 110; sparks.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 40, life: 0.7 + Math.random() * 0.5, age: 0, s: 3 + Math.random() * 4, c: cols[i % cols.length] }); } while (sparks.length > 160) sparks.shift(); };
    const stepSparks = (dt) => { for (let i = sparks.length - 1; i >= 0; i--) { const p = sparks[i]; p.age += dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 120 * dt; p.vx *= 0.98; if (p.age >= p.life) sparks.splice(i, 1); } };
    const star4 = (g, x, y, s) => { g.beginPath(); for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4, r = i % 2 ? s * 0.38 : s; g.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r); } g.closePath(); g.fill(); };
    const drawSparks = (g) => { for (const p of sparks) { g.globalAlpha = clamp(1 - p.age / p.life, 0, 1); g.fillStyle = p.c; star4(g, p.x, p.y, p.s); } g.globalAlpha = 1; };
    const floaters = [];
    const floatText = (x, y, txt, col) => floaters.push({ x, y, txt, col: col || "#a0569a", age: 0 });
    const drawFloaters = (g, dt) => { for (let i = floaters.length - 1; i >= 0; i--) { const f = floaters[i]; f.age += dt; if (f.age > 1.4) { floaters.splice(i, 1); continue; } g.globalAlpha = clamp(1.4 - f.age, 0, 1); g.font = "900 22px -apple-system,BlinkMacSystemFont,sans-serif"; g.textAlign = "center"; g.lineWidth = 5; g.strokeStyle = "#ffffff"; g.strokeText(f.txt, f.x, f.y - f.age * 50); g.fillStyle = f.col; g.fillText(f.txt, f.x, f.y - f.age * 50); } g.globalAlpha = 1; };

    // ---- cute face + soft blob helpers
    const face = (g, x, y, r, kind, t) => {
      g.save(); g.fillStyle = "#3b2440"; g.strokeStyle = "#3b2440"; g.lineCap = "round"; g.lineWidth = Math.max(1.5, r * 0.07);
      const ex = r * 0.34, ey = y - r * 0.05, er = r * 0.09;
      const blink = !calm() && (t % 4.2) > 4.05;
      if (kind === "sleepy" || blink) { for (const s of [-1, 1]) { g.beginPath(); g.arc(x + s * ex, ey, er * 1.2, 0.15 * Math.PI, 0.85 * Math.PI); g.stroke(); } }
      else if (kind === "wink") { g.beginPath(); g.arc(x - ex, ey, er, 0, TAU); g.fill(); g.beginPath(); g.arc(x + ex, ey, er * 1.2, 1.15 * Math.PI, 1.85 * Math.PI); g.stroke(); }
      else if (kind === "stars") { g.fillStyle = "#3b2440"; star4(g, x - ex, ey, er * 1.8); star4(g, x + ex, ey, er * 1.8); }
      else if (kind !== "none") { for (const s of [-1, 1]) { g.beginPath(); g.arc(x + s * ex, ey, er, 0, TAU); g.fill(); g.fillStyle = "#ffffff"; g.beginPath(); g.arc(x + s * ex - er * 0.3, ey - er * 0.35, er * 0.38, 0, TAU); g.fill(); g.fillStyle = "#3b2440"; } }
      if (kind !== "none") {
        g.fillStyle = "rgba(255,120,160,.45)"; for (const s of [-1, 1]) { g.beginPath(); g.ellipse(x + s * r * 0.55, y + r * 0.14, r * 0.13, r * 0.08, 0, 0, TAU); g.fill(); }
        g.beginPath(); g.arc(x - r * 0.07, y + r * 0.12, r * 0.07, 0.1 * Math.PI, 0.9 * Math.PI); g.arc(x + r * 0.07, y + r * 0.12, r * 0.07, 0.1 * Math.PI, 0.9 * Math.PI); g.stroke();
      }
      g.restore();
    };
    const gloss = (g, x, y, rx, ry) => { g.save(); g.fillStyle = "rgba(255,255,255,.55)"; g.beginPath(); g.ellipse(x - rx * 0.32, y - ry * 0.42, rx * 0.26, ry * 0.14, -0.5, 0, TAU); g.fill(); g.restore(); };

    // ================================================================ Collectibles (Mystery Box)
    const COLL = [
      { id: "strawberry", name: "Strawberry Cream", a: "#ffb3cf", b: "#fff1f6", shape: "round", r: 1, top: "🍓" },
      { id: "matcha", name: "Matcha Mochi", a: "#a8d98a", b: "#eef9e3", shape: "mochi", r: 1 },
      { id: "galaxy", name: "Galaxy Swirl", a: "#3b2c86", b: "#b06cff", shape: "round", r: 2, galaxy: 1 },
      { id: "holo", name: "Holo Star", a: "#ffd1f3", b: "#b9f3ff", shape: "star", r: 3, holo: 1 },
      { id: "honeycomb", name: "Honeycomb", a: "#ffc94d", b: "#fff1b8", shape: "hex", r: 2, top: "🐝" },
      { id: "cotton", name: "Cotton Candy", a: "#ffc6ec", b: "#c6e3ff", shape: "cloud", r: 1 },
      { id: "sakura", name: "Sakura Bear", a: "#ffc2d6", b: "#fff0f5", shape: "bear", r: 2, top: "🌸" },
      { id: "peach", name: "Peach Jelly", a: "#ffb58a", b: "#ffe6d3", shape: "jelly", r: 1 },
      { id: "blueberry", name: "Blueberry Bun", a: "#8fa8ff", b: "#e3e9ff", shape: "bun", r: 1 },
      { id: "lemon", name: "Lemon Drop", a: "#ffe873", b: "#fffbe0", shape: "drop", r: 1 },
      { id: "minty", name: "Minty Cloud", a: "#9df0d2", b: "#effff8", shape: "cloud", r: 2 },
      { id: "unicorn", name: "Rainbow Unicorn", a: "#ffb3e6", b: "#b3f0ff", shape: "bear", r: 3, holo: 1, top: "🦄" },
    ];
    const collById = (id) => COLL.find((c) => c.id === id) || null;
    const coll = Object.assign({ v: 1, have: {} }, LS.get(COLL_KEY, {})); if (!coll.have || typeof coll.have !== "object") coll.have = {};
    const saveColl = () => LS.set(COLL_KEY, coll);
    const blobPath = (g, shape, r, sq) => {
      const sx = 1 + sq * 0.18, sy = 1 - sq * 0.2; g.beginPath();
      if (shape === "star") { for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, q = i % 2 ? r * 0.55 : r; g.lineTo(Math.cos(a) * q * sx, Math.sin(a) * q * sy); } g.closePath(); }
      else if (shape === "hex") { for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3; g.lineTo(Math.cos(a) * r * sx, Math.sin(a) * r * 0.92 * sy); } g.closePath(); }
      else if (shape === "cloud") { g.ellipse(0, r * 0.12, r * sx, r * 0.62 * sy, 0, 0, TAU); g.moveTo(-r * 0.2 + r * 0.42, -r * 0.25); g.arc(-r * 0.2, -r * 0.25 * sy, r * 0.42, 0, TAU); g.moveTo(r * 0.3 + r * 0.36, -r * 0.18); g.arc(r * 0.3, -r * 0.18 * sy, r * 0.36, 0, TAU); }
      else if (shape === "bun" || shape === "mochi") { g.ellipse(0, r * 0.1, r * 1.05 * sx, r * 0.78 * sy, 0, 0, TAU); }
      else if (shape === "drop") { g.moveTo(0, -r * sy); g.bezierCurveTo(r * 0.7 * sx, -r * 0.3, r * 0.9 * sx, r * 0.8 * sy, 0, r * 0.85 * sy); g.bezierCurveTo(-r * 0.9 * sx, r * 0.8 * sy, -r * 0.7 * sx, -r * 0.3, 0, -r * sy); }
      else if (shape === "jelly") { rr(g, -r * 0.85 * sx, -r * 0.8 * sy, r * 1.7 * sx, r * 1.6 * sy, r * 0.45); }
      else { g.ellipse(0, 0, r * sx, r * 0.95 * sy, 0, 0, TAU); }
    };
    const drawColl = (g, c, x, y, r, t, sq, locked) => {
      g.save(); g.translate(x, y + r * sq * 0.18);
      if (c.shape === "bear") { g.fillStyle = locked ? "#d9cfe3" : c.a; for (const s of [-1, 1]) { g.beginPath(); g.arc(s * r * 0.62, -r * 0.7, r * 0.3, 0, TAU); g.fill(); } }
      blobPath(g, c.shape, r, sq);
      if (locked) { g.fillStyle = "#e6dcef"; g.fill(); g.restore(); g.save(); g.fillStyle = "#b9a7c9"; g.font = "900 " + Math.round(r * 0.9) + "px -apple-system,sans-serif"; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText("?", x, y + r * 0.05); g.restore(); return; }
      let fill;
      if (c.holo) { fill = g.createLinearGradient(-r, -r, r, r); const o = (t * 0.15) % 1; ["#ffd1f3", "#fff4b8", "#c6ffe0", "#b9f3ff", "#e3c6ff"].forEach((h, i) => fill.addColorStop((i / 4 + o) % 1, h)); }
      else { fill = g.createRadialGradient(-r * 0.3, -r * 0.4, r * 0.1, 0, 0, r * 1.2); fill.addColorStop(0, c.b); fill.addColorStop(1, c.a); }
      g.fillStyle = fill; g.fill(); g.lineWidth = Math.max(1.5, r * 0.05); g.strokeStyle = shade(c.a, -0.25); g.stroke();
      if (c.galaxy) { g.save(); g.clip(); for (let i = 0; i < 14; i++) { const a = i * 2.4 + t * 0.2, d = (i % 5) / 5 * r * 0.8; g.fillStyle = i % 3 ? "#ffffff" : "#ffd84d"; g.globalAlpha = 0.5 + 0.4 * Math.sin(t * 1.2 + i); star4(g, Math.cos(a) * d, Math.sin(a) * d, r * 0.06); } g.restore(); }
      gloss(g, 0, 0, r, r);
      face(g, 0, r * 0.08, r * 0.8, c.galaxy ? "stars" : "happy", t + c.id.length);
      if (c.top) emoji(g, c.top, r * 0.55, -r * 0.72, r * 0.5);
      g.restore();
    };

    // ================================================================ Dream Room Designer
    const ROOM_KEY = "squishyWorld.dreamRoom.v1";
    const WALLS = [["hearts", "💗", "Pink Hearts", "#ffe3f1", "#ffc2df"], ["stripes", "🌿", "Mint Stripes", "#e6fff5", "#c6f0de"], ["stars", "⭐", "Lavender Stars", "#efe7ff", "#d6c8ff"], ["dots", "🍑", "Peach Dots", "#fff1e5", "#ffd3b5"], ["clouds", "☁️", "Sky Clouds", "#e3f3ff", "#ffffff"], ["plain", "🍦", "Vanilla Cream", "#fff8ec", "#f3e6cf"]];
    const FLOORS = [["wood", "🪵", "Honey Wood", "#e7b98a", "#d29d6c"], ["tiles", "🌸", "Pink Tiles", "#ffd6e7", "#ffbcd8"], ["checker", "🍒", "Café Checker", "#fff6ea", "#efa7a7"], ["carpet", "💜", "Soft Carpet", "#d9cdff", "#cbbcff"], ["boards", "🍃", "Mint Boards", "#d2f0e1", "#b9e4cf"]];
    const FURN = [["bed", "🛏️", "Bed"], ["desk", "🗂️", "Desk"], ["bookshelf", "📚", "Bookshelf"], ["chair", "🛋️", "Plush Chair"], ["rug", "🟣", "Rug"], ["lights", "✨", "Fairy Lights"], ["counter", "🧁", "Bakery Counter"], ["easel", "🖼️", "Easel"], ["plant", "🪴", "Plant"], ["lamp", "💡", "Lamp"], ["window", "🪟", "Window"], ["table", "🍰", "Café Table"]];
    const PETS = [["🐱", "Kitty"], ["🐶", "Puppy"], ["🐰", "Bunny"], ["🐹", "Hamster"], ["🦄", "Unicorn"], ["🐼", "Panda"], ["🐥", "Chick"], ["🦊", "Fox"]];
    const ROOMS = [
      { id: "bedroom", em: "🛏️", name: "Cozy Bedroom", wall: "hearts", floor: "wood", items: [["furn", "window", 0.22, 0.36, 1], ["furn", "lights", 0.62, 0.16, 1.2], ["furn", "rug", 0.52, 0.9, 1.2], ["furn", "bed", 0.3, 0.84, 1.15], ["furn", "bookshelf", 0.86, 0.72, 1], ["pet", "🐱", 0.6, 0.9, 0.7]] },
      { id: "bakery", em: "🧁", name: "Bakery Café", wall: "stripes", floor: "checker", items: [["furn", "window", 0.78, 0.34, 1], ["furn", "lights", 0.36, 0.15, 1.2], ["furn", "counter", 0.34, 0.8, 1.2], ["furn", "table", 0.76, 0.9, 0.95], ["furn", "plant", 0.08, 0.76, 0.9]] },
      { id: "studio", em: "🎨", name: "Art Studio", wall: "dots", floor: "boards", items: [["furn", "window", 0.5, 0.33, 1], ["furn", "easel", 0.25, 0.82, 1.1], ["furn", "desk", 0.74, 0.8, 1], ["furn", "lamp", 0.92, 0.74, 0.9], ["furn", "rug", 0.48, 0.92, 1]] },
    ];
    const FURN_BOX = { bed: [1.45, 0.95], desk: [1.25, 0.95], bookshelf: [0.85, 1.4], chair: [1, 0.95], rug: [1.8, 0.4], lights: [1.9, 0.5], counter: [1.7, 1.05], easel: [0.9, 1.35], plant: [0.8, 1], lamp: [0.6, 1.35], window: [1.1, 1.1], table: [1.1, 0.9] };
    const WALL_ITEMS = { lights: 1, window: 1 };
    const AV_SKIN = { fair: "#ffe0cc", ivory: "#f8d3ae", honey: "#e6b388", caramel: "#c98f60", warm: "#9c6640", deep: "#6e432b" };
    const AV_HAIR = { chestnut: "#7a4a2c", black: "#2b2430", blonde: "#f0c968", auburn: "#b04a2c", pink: "#ff9ccc", lavender: "#bda0ff", mint: "#7fe0c4", sky: "#7cc8ff", brown: "#8a5230" };
    const AV_COL = { lavender: "#bda0ff", pink: "#ff9ccc", mint: "#7fe0c4", sky: "#7cc8ff", peach: "#ffb58a", lemon: "#ffe27a", white: "#ffffff", red: "#ff6b7a", denim: "#5d7fc4" };
    const avatarLook = () => {
      const st = LS.get("squishyWorld.avatar.v1", {}) || {}; const out = api.outfit ? api.outfit() : null;
      return { skin: AV_SKIN[st.skin] || "#f8d3ae", hair: AV_HAIR[st.hairColor] || "#7a4a2c", top: (out && out.c1) || AV_COL[st.outfitColor] || "#bda0ff", top2: (out && out.c2) || "#ffffff", dress: !!(out && /dress|gown/.test(String(out.item || ""))), bottom: AV_COL[st.bottomsColor] || "#5d7fc4", fromCloset: !!out };
    };
    const drawAvatar = (g, sz, t, look) => {
      const L = look || avatarLook(); g.save(); g.scale(sz, sz); g.lineJoin = g.lineCap = "round"; g.lineWidth = 0.025; g.strokeStyle = "rgba(60,30,60,.35)";
      g.fillStyle = L.hair; g.beginPath(); g.ellipse(0, -1.12, 0.36, 0.38, 0, 0, TAU); g.fill(); g.beginPath(); rr(g, -0.36, -1.15, 0.72, 0.62, 0.2); g.fill();
      g.fillStyle = L.dress ? L.top : L.bottom; g.beginPath(); rr(g, -0.2, -0.38, 0.17, 0.36, 0.06); g.fill(); g.beginPath(); rr(g, 0.03, -0.38, 0.17, 0.36, 0.06); g.fill();
      g.fillStyle = "#ffffff"; g.beginPath(); g.ellipse(-0.12, -0.02, 0.13, 0.06, 0, 0, TAU); g.ellipse(0.12, -0.02, 0.13, 0.06, 0, 0, TAU); g.fill();
      g.fillStyle = L.top; g.beginPath();
      if (L.dress) { g.moveTo(-0.2, -0.78); g.lineTo(0.2, -0.78); g.lineTo(0.38, -0.3); g.quadraticCurveTo(0, -0.22, -0.38, -0.3); g.closePath(); }
      else rr(g, -0.24, -0.8, 0.48, 0.46, 0.14);
      g.fill(); g.stroke();
      g.fillStyle = L.top2; g.beginPath(); g.ellipse(0, -0.56, 0.08, 0.08, 0, 0, TAU); g.fill();
      g.fillStyle = L.skin; for (const s of [-1, 1]) { g.save(); g.translate(s * 0.26, -0.74); g.rotate(s * (0.35 + 0.08 * Math.sin(t * 2))); g.beginPath(); rr(g, -0.06, 0, 0.12, 0.34, 0.06); g.fill(); g.restore(); }
      g.beginPath(); g.ellipse(0, -1.06, 0.31, 0.3, 0, 0, TAU); g.fill(); g.stroke();
      g.fillStyle = L.hair; g.beginPath(); g.ellipse(0, -1.26, 0.33, 0.16, 0, Math.PI, TAU); g.fill(); g.beginPath(); g.ellipse(-0.18, -1.22, 0.16, 0.1, 0.5, 0, TAU); g.fill();
      g.restore(); face(g, 0, -1.03 * sz, 0.3 * sz, "happy", t);
      g.save(); g.fillStyle = "#ff7fb7"; star4(g, 0.24 * sz, -1.3 * sz, 0.07 * sz); g.restore();
    };
    const drawFurn = (g, k, sz, t, glow) => {
      g.save(); g.scale(sz, sz); g.lineJoin = g.lineCap = "round"; g.lineWidth = 0.03; g.strokeStyle = "rgba(90,50,70,.35)";
      const box = (x, y, w, h, r, c) => { g.fillStyle = c; rr(g, x, y, w, h, r); g.fill(); g.stroke(); };
      if (k === "bed") { box(-0.72, -0.95, 0.22, 0.95, 0.08, "#c98f6a"); box(-0.7, -0.5, 1.42, 0.42, 0.1, "#e8b48c"); box(-0.66, -0.66, 1.34, 0.26, 0.12, "#ffffff"); box(-0.2, -0.64, 0.9, 0.36, 0.14, "#ffb3d1"); box(-0.6, -0.78, 0.36, 0.2, 0.1, "#fff4fa"); g.fillStyle = "#ff8fc0"; for (let i = 0; i < 4; i++) { g.beginPath(); g.arc(-0.08 + i * 0.22, -0.48, 0.035, 0, TAU); g.fill(); } box(-0.68, -0.1, 0.1, 0.1, 0.03, "#b07a58"); box(0.6, -0.1, 0.1, 0.1, 0.03, "#b07a58"); }
      else if (k === "desk") { box(-0.62, -0.62, 1.24, 0.1, 0.04, "#f3d2b0"); box(-0.58, -0.52, 0.08, 0.52, 0.03, "#d9a77d"); box(0.5, -0.52, 0.08, 0.52, 0.03, "#d9a77d"); box(0.12, -0.52, 0.4, 0.3, 0.05, "#ffe7cf"); g.fillStyle = "#c98f6a"; g.beginPath(); g.arc(0.32, -0.37, 0.03, 0, TAU); g.fill(); box(-0.45, -0.82, 0.26, 0.2, 0.04, "#bfe6ff"); box(-0.12, -0.75, 0.14, 0.13, 0.03, "#ffb3d1"); }
      else if (k === "bookshelf") { box(-0.42, -1.38, 0.84, 1.38, 0.06, "#d9a77d"); const cols = ["#ff8fb8", "#9fd7ff", "#ffe27a", "#b9a2ff", "#8fe3c0", "#ffb58a"]; for (let s = 0; s < 3; s++) { const y = -1.3 + s * 0.44; box(-0.34, y, 0.68, 0.38, 0.03, "#f6dcc2"); for (let b = 0; b < 5; b++) { const h = 0.24 + ((b * 7 + s * 3) % 4) * 0.03; box(-0.3 + b * 0.12, y + 0.36 - h, 0.1, h, 0.02, cols[(b + s * 2) % cols.length]); } } }
      else if (k === "chair") { box(-0.5, -0.95, 1, 0.62, 0.3, "#c9b2ff"); box(-0.55, -0.55, 0.26, 0.5, 0.12, "#b79cff"); box(0.29, -0.55, 0.26, 0.5, 0.12, "#b79cff"); box(-0.32, -0.48, 0.64, 0.3, 0.12, "#dcccff"); box(-0.4, -0.12, 0.08, 0.12, 0.03, "#a07fd6"); box(0.32, -0.12, 0.08, 0.12, 0.03, "#a07fd6"); }
      else if (k === "rug") { g.fillStyle = "#cdb6ff"; g.beginPath(); g.ellipse(0, -0.16, 0.9, 0.2, 0, 0, TAU); g.fill(); g.stroke(); g.strokeStyle = "#ffffff"; g.lineWidth = 0.04; g.beginPath(); g.ellipse(0, -0.16, 0.68, 0.13, 0, 0, TAU); g.stroke(); }
      else if (k === "lights") { g.strokeStyle = "#6b5a70"; g.lineWidth = 0.02; g.beginPath(); g.moveTo(-0.95, -0.4); g.quadraticCurveTo(0, 0.05, 0.95, -0.4); g.stroke(); const cols = ["#ffd84d", "#ff8fc7", "#9fd7ff", "#b6ffb0", "#c7a6ff"]; for (let i = 0; i < 9; i++) { const u = i / 8, x = -0.95 + u * 1.9, y = -0.4 + 2 * u * (1 - u) * 0.45 + 0.04; const tw = 0.75 + 0.25 * Math.sin(t * 1.6 + i * 1.3); g.save(); g.globalAlpha = clamp(0.25 + glow * 0.75, 0, 1) * tw; const rg = g.createRadialGradient(x, y, 0, x, y, 0.2); rg.addColorStop(0, rgba(cols[i % 5], 0.9)); rg.addColorStop(1, rgba(cols[i % 5], 0)); g.fillStyle = rg; g.beginPath(); g.arc(x, y, 0.2, 0, TAU); g.fill(); g.restore(); g.fillStyle = cols[i % 5]; g.beginPath(); g.ellipse(x, y, 0.045, 0.06, 0, 0, TAU); g.fill(); } }
      else if (k === "counter") { box(-0.85, -0.78, 1.7, 0.78, 0.06, "#ffd1e4"); g.fillStyle = "#ffffff"; for (let i = 0; i < 6; i++) { g.fillRect(-0.8 + i * 0.28, -0.7, 0.12, 0.66); } box(-0.9, -0.86, 1.8, 0.1, 0.04, "#f3d2b0"); g.restore(); g.save(); for (const [ch, x] of [["🧁", -0.55], ["🍰", -0.05], ["🍩", 0.45]]) emoji(g, ch, x * sz, -1.02 * sz, sz * 0.34); }
      else if (k === "easel") { g.strokeStyle = "#b07a58"; g.lineWidth = 0.06; g.beginPath(); g.moveTo(-0.32, 0); g.lineTo(0, -1.3); g.lineTo(0.32, 0); g.moveTo(0, -1.3); g.lineTo(0, 0); g.stroke(); box(-0.4, -1.2, 0.8, 0.66, 0.04, "#ffffff"); for (const [c, x, y, r] of [["#ff8fb8", -0.15, -0.95, 0.12], ["#9fd7ff", 0.12, -0.82, 0.14], ["#ffe27a", -0.05, -0.72, 0.09]]) { g.fillStyle = c; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); } }
      else if (k === "plant") { box(-0.22, -0.36, 0.44, 0.36, 0.08, "#ffb58a"); g.fillStyle = "#6cc58a"; for (let i = 0; i < 5; i++) { g.save(); g.translate(0, -0.36); g.rotate(-0.9 + i * 0.45 + 0.04 * Math.sin(t + i)); g.beginPath(); g.ellipse(0, -0.3, 0.1, 0.3, 0, 0, TAU); g.fill(); g.restore(); } }
      else if (k === "lamp") { box(-0.03, -1.05, 0.06, 1.0, 0.02, "#a8899c"); box(-0.2, -0.06, 0.4, 0.06, 0.03, "#a8899c"); g.save(); g.globalAlpha = clamp(0.2 + glow * 0.8, 0, 1); const rg = g.createRadialGradient(0, -1.05, 0, 0, -1.05, 0.7); rg.addColorStop(0, "rgba(255,226,140,.8)"); rg.addColorStop(1, "rgba(255,226,140,0)"); g.fillStyle = rg; g.beginPath(); g.arc(0, -1.05, 0.7, 0, TAU); g.fill(); g.restore(); g.fillStyle = "#ffe7a8"; g.beginPath(); g.moveTo(-0.24, -1.0); g.lineTo(0.24, -1.0); g.lineTo(0.14, -1.32); g.lineTo(-0.14, -1.32); g.closePath(); g.fill(); g.stroke(); }
      else if (k === "window") { box(-0.55, -1.05, 1.1, 0.95, 0.08, "#ffffff"); const sky = g.createLinearGradient(0, -1, 0, -0.15); sky.addColorStop(0, glow > 0.55 ? "#6f6bd6" : "#9fd7ff"); sky.addColorStop(1, glow > 0.55 ? "#c7a6ff" : "#e3f6ff"); g.fillStyle = sky; rr(g, -0.47, -0.97, 0.94, 0.79, 0.05); g.fill(); g.fillStyle = "#ffffff"; g.fillRect(-0.02, -0.97, 0.04, 0.79); g.fillRect(-0.47, -0.6, 0.94, 0.04); if (glow > 0.55) { g.fillStyle = "#fff4b8"; g.beginPath(); g.arc(0.25, -0.8, 0.08, 0, TAU); g.fill(); } g.fillStyle = "#ffb3d1"; rr(g, -0.66, -1.1, 0.2, 1.06, 0.08); g.fill(); rr(g, 0.46, -1.1, 0.2, 1.06, 0.08); g.fill(); }
      else if (k === "table") { box(-0.5, -0.62, 1, 0.1, 0.05, "#fff1e5"); box(-0.06, -0.52, 0.12, 0.5, 0.03, "#d9a77d"); box(-0.3, -0.06, 0.6, 0.06, 0.03, "#d9a77d"); g.restore(); g.save(); emoji(g, "☕", -0.18 * sz, -0.78 * sz, sz * 0.28); emoji(g, "🍰", 0.2 * sz, -0.78 * sz, sz * 0.3); }
      g.restore();
    };
    const roomDefault = (R) => ({ wall: R.wall, floor: R.floor, glow: 35, items: R.items.map(([k, ref, nx, ny, s]) => ({ id: uid(), k, ref, nx, ny, s })) });
    const dreamState = (() => { const v = LS.get(ROOM_KEY, null); const st = { v: 1, room: "bedroom", rooms: {} }; if (v && v.rooms) { st.room = ROOMS.some((r) => r.id === v.room) ? v.room : "bedroom"; for (const R of ROOMS) { const r = v.rooms[R.id]; if (r && Array.isArray(r.items)) st.rooms[R.id] = { wall: r.wall || R.wall, floor: r.floor || R.floor, glow: clamp(Number(r.glow) || 0, 0, 100), items: r.items.filter((it) => it && it.k).slice(0, 60) }; } } for (const R of ROOMS) if (!st.rooms[R.id]) st.rooms[R.id] = roomDefault(R); return st; })();
    const dream = {
      st: dreamState, tab: "furn", sel: null, drag: null, t: 0, bx: 0, by: 0, bw: 0, bh: 0, U: 60, bounce: {}, last: "",
      cur() { return this.st.rooms[this.st.room]; },
      save() { LS.set(ROOM_KEY, this.st); },
      resize() { const { W, H } = dims(); this.bx = 8; this.by = 8; this.bw = W - 16; this.bh = H - 16; this.U = Math.min(this.bw * 0.2, this.bh * 0.2); },
      enter() { this.resize(); this.panel(); },
      leave() { this.drag = null; },
      setRoom(id) { this.st.room = id; this.sel = null; this.save(); this.panel(); AU.play("chime", 0.5); },
      add(k, ref, extra) {
        const r = this.cur(); const it = Object.assign({ id: uid(), k, ref, nx: 0.35 + Math.random() * 0.3, ny: WALL_ITEMS[ref] ? 0.3 : 0.86 + Math.random() * 0.06, s: k === "pet" ? 0.75 : k === "avatar" || k === "art" ? 1.15 : k === "sq" || k === "coll" ? 0.75 : 1 }, extra || {});
        r.items.push(it); if (r.items.length > 60) r.items.shift(); this.sel = it.id; this.save(); this.syncScale();
        const p = this.xy(it); sparkle(p[0], p[1] - this.U * 0.5, 12); AU.play("chime", 0.6); this.bounce[it.id] = 1; return it;
      },
      addOutside(k, ref, extra, room) { if (room) this.st.room = room; const r = this.cur(); if (k === "art" && !r.items.some((i) => i.k === "avatar")) this.add("avatar", "me", { nx: 0.38, ny: 0.92 }); return this.add(k, ref, extra); },
      xy(it) { return [this.bx + it.nx * this.bw, this.by + it.ny * this.bh]; },
      size(it) { return this.U * it.s; },
      boxOf(it) { const [x, y] = this.xy(it), s = this.size(it); let w = 0.9, h = 1; if (it.k === "furn") [w, h] = FURN_BOX[it.ref] || [1, 1]; else if (it.k === "avatar") { w = 0.8; h = 1.45; } else if (it.k === "art") { const a = artById(it.ref); const ar = a ? a.w / a.h : 1; h = 1.2; w = clamp(1.2 * ar, 0.5, 1.8); } else if (it.k === "pet") { w = 0.9; h = 0.9; } else { w = 0.9; h = 0.9; } return [x - w * s / 2, y - h * s, w * s, h * s + s * 0.08]; },
      order() { return this.cur().items.slice().sort((a, b) => ((WALL_ITEMS[a.ref] ? 0 : a.ref === "rug" ? 1 : 2) - (WALL_ITEMS[b.ref] ? 0 : b.ref === "rug" ? 1 : 2)) || a.ny - b.ny); },
      hit(x, y) { const o = this.order(); for (let i = o.length - 1; i >= 0; i--) { const [bx, by, bw, bh] = this.boxOf(o[i]); if (x >= bx && x <= bx + bw && y >= by && y <= by + bh) return o[i]; } return null; },
      down(id, x, y) { const it = this.hit(x, y); if (!it) { this.sel = null; this.syncScale(); return; } const [ix, iy] = this.xy(it); this.drag = { id, it, dx: x - ix, dy: y - iy, x0: x, y0: y, moved: 0 }; this.sel = it.id; this.syncScale(); },
      move(id, x, y) { const d = this.drag; if (!d || d.id !== id) return; d.moved = Math.max(d.moved, Math.hypot(x - d.x0, y - d.y0)); if (d.moved < 4) return; const it = d.it; it.nx = clamp((x - d.dx - this.bx) / this.bw, 0.03, 0.97); it.ny = clamp((y - d.dy - this.by) / this.bh, WALL_ITEMS[it.ref] ? 0.12 : 0.3, WALL_ITEMS[it.ref] ? 0.66 : 1); },
      up(id) { const d = this.drag; if (!d || d.id !== id) return; this.drag = null; if (d.moved < 6) { this.bounce[d.it.id] = 1; const [x, y] = this.xy(d.it); sparkle(x, y - this.size(d.it) * 0.6, 10); AU.play(d.it.k === "pet" ? "squeak" : d.it.k === "sq" || d.it.k === "coll" ? "squish" : "chime", 0.6, 0.08); } else { AU.play("softpop", 0.35, 0.05); } this.save(); },
      update(dt) { this.t += dt; for (const k in this.bounce) { this.bounce[k] -= dt * 1.4; if (this.bounce[k] <= 0) delete this.bounce[k]; } stepSparks(dt); this.dt = dt; },
      drawBg(g) {
        const r = this.cur(), w = WALLS.find((x) => x[0] === r.wall) || WALLS[0], f = FLOORS.find((x) => x[0] === r.floor) || FLOORS[0];
        const { bx, by, bw, bh } = this, wy = by + bh * 0.62;
        g.save(); rr(g, bx, by, bw, bh, 22); g.clip();
        g.fillStyle = w[3]; g.fillRect(bx, by, bw, wy - by);
        g.fillStyle = w[4]; const s = Math.max(26, bw / 11);
        for (let yy = by + s * 0.5, row = 0; yy < wy; yy += s, row++) for (let xx = bx + (row % 2 ? s / 2 : 0), c = 0; xx < bx + bw + s; xx += s, c++) {
          if (w[0] === "stripes") { if (row === 0) g.fillRect(bx + c * s, by, s * 0.45, wy - by); continue; }
          if (w[0] === "hearts") { g.beginPath(); const hs = s * 0.16; g.moveTo(xx, yy + hs); g.bezierCurveTo(xx - hs * 2, yy - hs * 0.5, xx - hs * 0.6, yy - hs * 1.8, xx, yy - hs * 0.6); g.bezierCurveTo(xx + hs * 0.6, yy - hs * 1.8, xx + hs * 2, yy - hs * 0.5, xx, yy + hs); g.fill(); }
          else if (w[0] === "stars") star4(g, xx, yy, s * 0.14);
          else if (w[0] === "dots") { g.beginPath(); g.arc(xx, yy, s * 0.1, 0, TAU); g.fill(); }
          else if (w[0] === "clouds" && (row + c) % 3 === 0) { g.beginPath(); g.ellipse(xx, yy, s * 0.32, s * 0.14, 0, 0, TAU); g.ellipse(xx - s * 0.12, yy - s * 0.08, s * 0.16, s * 0.12, 0, 0, TAU); g.fill(); }
        }
        g.fillStyle = "rgba(255,255,255,.65)"; g.fillRect(bx, wy - 10, bw, 10); g.fillStyle = "rgba(120,80,100,.12)"; g.fillRect(bx, wy - 2, bw, 3);
        g.fillStyle = f[3]; g.fillRect(bx, wy, bw, by + bh - wy); g.fillStyle = f[4];
        const fh = by + bh - wy;
        if (f[0] === "wood" || f[0] === "boards") { for (let i = 1; i < 6; i++) g.fillRect(bx, wy + fh * i / 6, bw, 2); for (let i = 0; i < 12; i++) g.fillRect(bx + ((i * 97) % bw), wy + fh * ((i % 6) / 6), 2, fh / 6); }
        else if (f[0] === "tiles" || f[0] === "checker") { const ts = fh / 4; for (let yy = 0; yy < 4; yy++) for (let xx = 0; xx * ts < bw; xx++) if ((xx + yy) % 2) g.fillRect(bx + xx * ts, wy + yy * ts, ts, ts); }
        else { for (let i = 0; i < 60; i++) { g.beginPath(); g.arc(bx + ((i * 53) % bw), wy + ((i * 31) % fh), 2, 0, TAU); g.fill(); } }
        g.restore();
      },
      drawItem(g, it, t) {
        const [x, y] = this.xy(it), s = this.size(it), b = this.bounce[it.id] || 0, glow = this.cur().glow / 100;
        const bs = b > 0 ? Math.sin(b * Math.PI * 3) * b * 0.12 : 0;
        g.save(); g.translate(x, y);
        if (!WALL_ITEMS[it.ref] && it.ref !== "rug") { g.fillStyle = "rgba(80,40,70,.13)"; g.beginPath(); g.ellipse(0, 0, s * 0.42, s * 0.08, 0, 0, TAU); g.fill(); }
        g.scale(1 - bs * 0.5, 1 + bs);
        if (it.k === "furn") drawFurn(g, it.ref, s, t, glow);
        else if (it.k === "pet") { const hop = Math.abs(Math.sin(t * 1.3 + it.nx * 9)) * s * 0.04; emoji(g, it.ref, 0, -s * 0.45 - hop, s * 0.85); }
        else if (it.k === "avatar") drawAvatar(g, s, t);
        else if (it.k === "art") { const a = artById(it.ref), im = a ? imgOf(a.url) : null; if (im) { const h = s * 1.2, w = h * a.w / a.h; const sq = Math.sin(t * 2.4 + it.nx * 7) * 0.04; g.save(); g.scale(1 + sq, 1 - sq); g.drawImage(im, -w / 2, -h, w, h); g.restore(); } }
        else if (it.k === "sq") { g.translate(0, -s * 0.42); if (drawCustomSquishy && it.cfg) drawCustomSquishy(g, it.cfg, s * 0.4, b, null); }
        else if (it.k === "coll") { const c = collById(it.ref); if (c) drawColl(g, c, 0, -s * 0.42, s * 0.4, t, b * 0.6, false); }
        g.restore();
        if (it.id === this.sel) { const [qx, qy, qw, qh] = this.boxOf(it); g.save(); g.setLineDash([6, 5]); g.lineWidth = 2.5; g.strokeStyle = "#ff5fa8"; rr(g, qx - 3, qy - 3, qw + 6, qh + 6, 10); g.stroke(); g.restore(); }
      },
      draw(g) {
        const t = this.t; this.drawBg(g);
        g.save(); rr(g, this.bx, this.by, this.bw, this.bh, 22); g.clip();
        for (const it of this.order()) this.drawItem(g, it, t);
        const glow = this.cur().glow / 100;
        if (glow > 0.02) { g.fillStyle = "rgba(60,30,90," + (glow * 0.26).toFixed(3) + ")"; g.fillRect(this.bx, this.by, this.bw, this.bh); for (const it of this.cur().items) if (it.ref === "lights" || it.ref === "lamp") { const [x, y] = this.xy(it), s = this.size(it), cy = it.ref === "lamp" ? y - s * 1.05 : y - s * 0.25; const rg = g.createRadialGradient(x, cy, 0, x, cy, s * 1.8); rg.addColorStop(0, "rgba(255,214,140," + (glow * 0.32).toFixed(3) + ")"); rg.addColorStop(1, "rgba(255,214,140,0)"); g.fillStyle = rg; g.beginPath(); g.arc(x, cy, s * 1.8, 0, TAU); g.fill(); } }
        g.restore(); drawSparks(g);
        const R = ROOMS.find((r) => r.id === this.st.room); g.save(); g.font = "900 15px -apple-system,BlinkMacSystemFont,sans-serif"; const txt = R.em + " " + R.name; const tw = g.measureText(txt).width + 24; g.fillStyle = "rgba(255,255,255,.82)"; rr(g, this.bx + 10, this.by + 10, tw, 30, 15); g.fill(); g.fillStyle = "#6a3d72"; g.textBaseline = "middle"; g.fillText(txt, this.bx + 22, this.by + 25); g.restore();
      },
      selItem() { return this.cur().items.find((i) => i.id === this.sel) || null; },
      syncScale() { const s = $("x6DrScale"), it = this.selItem(); if (!s) return; s.disabled = !it; if (it) { s.value = String(Math.round(it.s * 100)); const v = $("x6DrScaleV"); if (v) v.textContent = Math.round(it.s * 100) + "%"; } const d = $("x6DrDel"); if (d) d.disabled = !it; },
      panel() {
        if (mode6 !== "dreamroom") return;
        P.clear(); const r1 = P.row("wx-row1"); const subs = el("div", "wx-subs"); r1.appendChild(subs);
        for (const R of ROOMS) P.sub(subs, R.em, R.name, R.id === this.st.room, () => this.setRoom(R.id), { room: R.id });
        const tabs = P.row("wx-opts x6-tabs");
        const TABS = [["furn", "🪑 Furniture"], ["pets", "🐾 Pets"], ["friends", "🧸 Me & Friends"], ["squish", "🍡 Squishies"], ["walls", "🖼️ Wallpaper"], ["floors", "🪵 Floors"]];
        for (const [id, txt] of TABS) P.chip(tabs, txt, txt, this.tab === id, () => { this.tab = id; this.panel(); }, { tab: id });
        const row = P.row("wx-opts x6-items"); row.id = "x6DrItems";
        if (this.tab === "furn") for (const [k, em, nm] of FURN) P.chip(row, em + " " + nm, "Add " + nm, false, () => this.add("furn", k), { add: k });
        else if (this.tab === "pets") for (const [em, nm] of PETS) P.chip(row, em + " " + nm, "Add " + nm, false, () => this.add("pet", em), { add: em });
        else if (this.tab === "friends") {
          P.chip(row, "🎀 My Avatar", "Add my Dress-Up Avatar", false, () => this.add("avatar", "me"), { add: "avatar" });
          const chars = art.filter((a) => a.ch); if (!chars.length) P.chip(row, "🖌️ Draw a Character", "Draw a character in Free Draw", false, () => nav.goTo("freedraw"));
          for (const a of chars.slice().reverse()) { const b = P.chip(row, "", "Add my drawn character", false, () => this.add("art", a.id), { add: "art" }); b.classList.add("x6-thumbchip"); const im = el("img"); im.src = a.url; im.alt = ""; b.appendChild(im); }
        } else if (this.tab === "squish") {
          const cs = loadCustomSquishies ? loadCustomSquishies() : [];
          for (const c of COLL) if (coll.have[c.id]) P.chip(row, "✨ " + c.name, "Add " + c.name, false, () => this.add("coll", c.id), { add: c.id });
          cs.slice(-8).forEach((cfg, i) => P.chip(row, "🎨 My Squishy " + (i + 1), "Add my custom squishy", false, () => this.add("sq", "custom", { cfg: JSON.parse(JSON.stringify(cfg)) }), { add: "sq" }));
          if (!row.children.length) P.chip(row, "🎁 Open a Mystery Box", "Open a Mystery Box to collect squishies", false, () => nav.enterGame("mystery"));
        } else if (this.tab === "walls") for (const w of WALLS) P.chip(row, w[1] + " " + w[2], w[2] + " wallpaper", this.cur().wall === w[0], (b) => { this.cur().wall = w[0]; this.save(); P.activate(row, b); AU.play("softpop", 0.4); }, { wall: w[0] });
        else if (this.tab === "floors") for (const f of FLOORS) P.chip(row, f[1] + " " + f[2], f[2] + " floor", this.cur().floor === f[0], (b) => { this.cur().floor = f[0]; this.save(); P.activate(row, b); AU.play("softpop", 0.4); }, { floor: f[0] });
        const g = P.row("wx-feel x6-feel");
        const sc = P.slider(g, "x6DrScale", "📏 Item Size", 100, (x) => x + "%", (x) => { const it = this.selItem(); if (it) { it.s = clamp(x / 100, 0.4, 2.2); this.save(); } }, 40, 220);
        P.slider(g, "x6DrGlow", "💡 Cozy Lighting / Glow", this.cur().glow, (x) => x + "%", (x) => { this.cur().glow = x; this.save(); });
        const act = P.row("wx-opts x6-acts");
        const del = P.chip(act, "🗑️ Delete Item", "Delete the selected item", false, () => { const r = this.cur(), i = r.items.findIndex((q) => q.id === this.sel); if (i >= 0) { r.items.splice(i, 1); this.sel = null; this.save(); this.syncScale(); AU.play("softpop", 0.4); } }); del.id = "x6DrDel";
        P.chip(act, "🧹 Clear Room", "Clear this room", false, (b) => { if (!b.dataset.arm) { b.dataset.arm = "1"; b.textContent = "Tap again to clear"; setTimeout(() => { if (b.isConnected) { delete b.dataset.arm; b.textContent = "🧹 Clear Room"; } }, 2500); return; } this.cur().items = []; this.sel = null; this.save(); this.panel(); AU.play("whoosh", 0.4); }, { act: "clear" });
        P.chip(act, "↺ Reset Room", "Reset this room to its starter layout", false, () => { const R = ROOMS.find((q) => q.id === this.st.room); this.st.rooms[R.id] = roomDefault(R); this.sel = null; this.save(); this.panel(); AU.play("chime", 0.4); }, { act: "reset" });
        void sc; this.syncScale(); api.relayout();
      },
      debug() { const r = this.cur(); return { room: this.st.room, wall: r.wall, floor: r.floor, glow: r.glow, sel: this.sel, items: r.items.map((i) => ({ id: i.id, k: i.k, ref: i.ref, nx: +i.nx.toFixed(3), ny: +i.ny.toFixed(3), s: i.s })), box: [this.bx, this.by, this.bw, this.bh], U: this.U }; },
      screenXY(id) { const it = this.cur().items.find((i) => i.id === id); if (!it) return null; const [bx, by, bw, bh] = this.boxOf(it); return [bx + bw / 2, by + bh * 0.55]; },
    };

    // ================================================================ soft-body blob (Shop + drawn squishies)
    const SB_N = 40;
    const softBody = () => ({
      off: new Float32Array(SB_N), vel: new Float32Array(SB_N), cx: 0, cy: 0, R: 80, press: null, kneads: 0, lastSnd: 0,
      step(dt) { const k = lerp(10, 70, feel.rebound / 100) * lerp(0.6, 1.5, feel.firm / 100), c = 2 * Math.sqrt(k) * lerp(0.35, 0.8, feel.rebound / 100); const n = SB_N; const tmp = new Float32Array(n); for (let i = 0; i < n; i++) tmp[i] = (this.off[(i + n - 1) % n] + this.off[(i + 1) % n]) * 0.5 - this.off[i]; for (let i = 0; i < n; i++) { this.vel[i] += (-k * this.off[i] - c * this.vel[i] + tmp[i] * 40) * dt; this.off[i] += this.vel[i] * dt; this.off[i] = clamp(this.off[i], -this.R * 0.7, this.R * 1.2); } },
      poke(x, y, moving) {
        const dx = x - this.cx, dy = y - this.cy, d = Math.hypot(dx, dy), a = Math.atan2(dy, dx), n = SB_N;
        const depth = lerp(0.55, 0.18, feel.firm / 100) * this.R, reach = lerp(0.15, 0.6, feel.stretch / 100) * this.R;
        for (let i = 0; i < n; i++) { const ai = i / n * TAU; let da = Math.abs(((ai - a + Math.PI * 3) % TAU) - Math.PI); const w = Math.exp(-da * da * 6); if (d < this.R) this.off[i] = lerp(this.off[i], -depth * w * (1 - d / this.R * 0.6), 0.35); else this.off[i] = lerp(this.off[i], Math.min(d - this.R, reach) * w, 0.4); }
        const now = performance.now(); if (now - this.lastSnd > (moving ? 260 : 60)) { this.lastSnd = now; AU.play(d > this.R ? "stretch" : "squish", feel.vol / 100 * 0.9, 0.05); }
      },
      path(g) { g.beginPath(); for (let i = 0; i <= SB_N; i++) { const j = i % SB_N, a = j / SB_N * TAU, r = this.R + this.off[j]; const x = this.cx + Math.cos(a) * r, y = this.cy + Math.sin(a) * r * 0.86; if (i === 0) g.moveTo(x, y); else { const pj = (j + SB_N - 1) % SB_N, pa = pj / SB_N * TAU, pr = this.R + this.off[pj]; const px = this.cx + Math.cos(pa) * pr, py = this.cy + Math.sin(pa) * pr * 0.86; g.quadraticCurveTo(px, py, (px + x) / 2, (py + y) / 2); } } g.closePath(); },
    });

    // ================================================================ Slime & Squishy Shop
    const SHOP_COLORS = [["Strawberry", "#ff8fb8"], ["Lavender", "#b9a2ff"], ["Mint", "#8fe3c0"], ["Sky Blue", "#8cc8ff"], ["Lemon", "#ffe27a"], ["Peach", "#ffb58a"], ["Galaxy", "#5b4bb0"], ["Snow White", "#f4f1ff"]];
    const TEXTURES = [["glossy", "✨", "Glossy"], ["fluffy", "☁️", "Fluffy"], ["crunchy", "🧊", "Crunchy"], ["jelly", "🍮", "Jelly"], ["glitter", "🌟", "Glitter"]];
    const ADDINS = [["honey", "🍯", "Honey"], ["stars", "⭐", "Stars"], ["pearls", "🫧", "Pearls"], ["sprinkles", "🌈", "Sprinkles"], ["berries", "🍓", "Berries"], ["snow", "❄️", "Snow"]];
    const CUSTOMERS = [["🐰", "Bunny"], ["🐻", "Bear"], ["🐱", "Kitty"], ["🐼", "Panda"], ["🦊", "Fox"], ["🐸", "Froggy"], ["🐨", "Koala"], ["🐷", "Piggy"]];
    const pick = (a) => a[(Math.random() * a.length) | 0];
    const newOrder = (prev) => { let c; do c = pick(CUSTOMERS); while (prev && c[0] === prev.cust[0]); const adds = []; const n = 1 + (Math.random() < 0.45 ? 1 : 0); while (adds.length < n) { const a = pick(ADDINS)[0]; if (!adds.includes(a)) adds.push(a); } return { cust: c, base: Math.random() < 0.55 ? "slime" : "squishy", color: pick(SHOP_COLORS)[1], tex: pick(TEXTURES)[0], adds }; };
    const shop = {
      order: newOrder(null), cur: { base: "slime", color: SHOP_COLORS[0][1], tex: "glossy", adds: [] }, sb: softBody(), t: 0, served: null, feelOpen: null, pid: null, lastServe: null,
      resize() { const { W, H } = dims(); this.sb.R = Math.min(W * 0.27, H * 0.2); this.sb.cx = W / 2; this.sb.cy = H * 0.66; this.W = W; this.H = H; },
      enter() { this.resize(); if (this.feelOpen == null) this.feelOpen = window.innerHeight > 900; this.panel(); },
      leave() { this.pid = null; },
      down(id, x, y) { this.pid = id; this.sb.poke(x, y, false); this.sb.kneads++; },
      move(id, x, y) { if (this.pid !== id) return; this.sb.poke(x, y, true); },
      up(id) { if (this.pid === id) this.pid = null; },
      update(dt) { this.t += dt; this.sb.step(dt); stepSparks(dt); if (this.served) { this.served.t += dt; if (this.served.t > 1.6) { this.served = null; this.order = newOrder(this.order); this.sb.kneads = 0; } } this.dt = dt; },
      score() { const o = this.order, c = this.cur; let pts = 0, max = 4; if (o.base === c.base) pts++; if (o.color === c.color) pts++; if (o.tex === c.tex) pts++; const hit = o.adds.filter((a) => c.adds.includes(a)).length; pts += hit / o.adds.length - Math.max(0, c.adds.length - o.adds.length) * 0.25; return clamp(pts / max, 0, 1); },
      serve() {
        if (this.served) return null;
        if (this.sb.kneads < 1) { say("Give it a squish & knead first! 👐"); AU.play("softpop", 0.3); return null; }
        const sc = this.score(), stars = sc >= 0.95 ? 3 : sc >= 0.6 ? 2 : 1, coins = 2 + stars * 2 + (stars === 3 ? 1 : 0);
        econ.coins += coins; econ.earned += coins; econ.served++; saveEcon();
        this.served = { t: 0, stars, coins }; this.lastServe = { stars, coins, score: +sc.toFixed(2) };
        floatText(this.sb.cx, this.sb.cy - this.sb.R * 0.35, "+" + coins + " 🪙", "#c98a00"); sparkle(this.sb.cx, this.sb.cy, 22); AU.play("coin", 0.8, 0); setTimeout(() => AU.play("chime", 0.5, 0), 180);
        say(stars === 3 ? "⭐⭐⭐ Perfect order! " + this.order.cust[1] + " loves it!" : stars === 2 ? "⭐⭐ Yummy! Thank you!" : "⭐ Thanks! Next time match the order!");
        this.syncCoins(); return this.lastServe;
      },
      syncCoins() { const c = $("x6ShopCoins"); if (c) c.textContent = "🪙 " + econ.coins; },
      drawBlob(g) {
        const sb = this.sb, c = this.cur, col = c.color, t = this.t;
        g.save(); g.fillStyle = "rgba(80,40,70,.14)"; g.beginPath(); g.ellipse(sb.cx, sb.cy + sb.R * 0.92, sb.R * 1.1, sb.R * 0.18, 0, 0, TAU); g.fill();
        if (c.base === "squishy") { g.translate(sb.cx, sb.cy); g.scale(0.92, 0.92); g.translate(-sb.cx, -sb.cy); }
        sb.path(g); const gr = g.createRadialGradient(sb.cx - sb.R * 0.3, sb.cy - sb.R * 0.4, sb.R * 0.1, sb.cx, sb.cy, sb.R * 1.3);
        gr.addColorStop(0, shade(col, 0.45)); gr.addColorStop(1, col); g.globalAlpha = c.tex === "jelly" ? 0.82 : 1; g.fillStyle = gr; g.fill(); g.globalAlpha = 1; g.lineWidth = 3; g.strokeStyle = shade(col, -0.22); g.stroke();
        g.save(); sb.path(g); g.clip();
        if (c.tex === "glossy" || c.tex === "jelly") gloss(g, sb.cx, sb.cy, sb.R, sb.R);
        if (c.tex === "fluffy") { g.fillStyle = "rgba(255,255,255,.35)"; for (let i = 0; i < 26; i++) { g.beginPath(); g.arc(sb.cx + Math.cos(i * 2.4) * sb.R * ((i % 7) / 7), sb.cy + Math.sin(i * 2.4) * sb.R * ((i % 5) / 5) * 0.8, sb.R * 0.14, 0, TAU); g.fill(); } }
        if (c.tex === "crunchy") { g.fillStyle = "rgba(255,255,255,.75)"; for (let i = 0; i < 22; i++) { const x = sb.cx + Math.cos(i * 2.1) * sb.R * ((i % 6) / 6.5), y = sb.cy + Math.sin(i * 2.1) * sb.R * ((i % 4) / 4.5) * 0.8; g.beginPath(); g.moveTo(x, y - 5); g.lineTo(x + 5, y); g.lineTo(x, y + 4); g.lineTo(x - 4, y); g.closePath(); g.fill(); } }
        if (c.tex === "glitter") for (let i = 0; i < 30; i++) { g.globalAlpha = 0.45 + 0.4 * Math.sin(t * 1.1 + i * 1.7); g.fillStyle = ["#ffffff", "#fff4a8", "#ffd1f3"][i % 3]; star4(g, sb.cx + Math.cos(i * 2.39) * sb.R * ((i % 9) / 9), sb.cy + Math.sin(i * 2.39) * sb.R * ((i % 8) / 8) * 0.8, 3.5); }
        g.globalAlpha = 1; c.adds.forEach((a, j) => { const ch = (ADDINS.find((q) => q[0] === a) || [])[1]; for (let i = 0; i < 4; i++) { const ang = j * 1.7 + i * 1.57 + Math.sin(t * 0.6) * 0.1, d = sb.R * (0.3 + 0.12 * ((i + j) % 3)); emoji(g, ch, sb.cx + Math.cos(ang) * d, sb.cy + Math.sin(ang) * d * 0.8 + sb.off[((((ang / TAU * SB_N) | 0) % SB_N) + SB_N) % SB_N] * 0.2, sb.R * 0.22); } });
        g.restore();
        if (c.base === "squishy") face(g, sb.cx, sb.cy - sb.R * 0.05, sb.R * 0.55, this.served ? "wink" : "happy", t);
        g.restore();
      },
      draw(g) {
        const W = this.W, H = this.H, t = this.t, o = this.order;
        const bg = g.createLinearGradient(0, 0, 0, H); bg.addColorStop(0, "#fff1f8"); bg.addColorStop(1, "#ece3ff"); g.fillStyle = bg; g.fillRect(0, 0, W, H);
        g.fillStyle = "#ffd1e4"; for (let i = 0; i < 9; i++) { g.beginPath(); g.moveTo(i * W / 8 - W / 16, 0); g.lineTo(i * W / 8 + W / 16, 0); g.lineTo(i * W / 8, 26); g.closePath(); g.fill(); }
        g.fillStyle = "#f3d2b0"; rr(g, 10, H * 0.5, W - 20, 14, 7); g.fill();
        const cs = Math.min(W * 0.2, H * 0.12), cx = W * 0.2, cy = H * 0.2 + Math.sin(t * 1.6) * 3;
        emoji(g, this.served ? "😍" : o.cust[0], cx, cy, cs);
        const bx = cx + cs * 0.62, by = H * 0.08, bw = W - bx - 14, bh = H * 0.27;
        g.save(); g.fillStyle = "rgba(255,255,255,.95)"; g.strokeStyle = "#f1c1dc"; g.lineWidth = 2.5; rr(g, bx, by, bw, bh, 18); g.fill(); g.stroke(); g.beginPath(); g.moveTo(bx + 2, by + bh * 0.55); g.lineTo(bx - 12, by + bh * 0.62); g.lineTo(bx + 2, by + bh * 0.72); g.fill(); g.restore();
        g.save(); g.fillStyle = "#6a3d72"; const fs = clamp(bw / 16, 12, 18); g.font = "900 " + fs + "px -apple-system,BlinkMacSystemFont,sans-serif"; g.textBaseline = "middle"; g.textAlign = "left";
        g.fillText(o.cust[1] + " wants:", bx + 12, by + bh * 0.2);
        const iy = by + bh * 0.58, isz = clamp(bh * 0.32, 22, 46); let ix = bx + 12 + isz * 0.5;
        emoji(g, o.base === "slime" ? "🌌" : "🍡", ix, iy, isz * 0.9); ix += isz * 1.05;
        g.fillStyle = o.color; g.beginPath(); g.arc(ix, iy, isz * 0.38, 0, TAU); g.fill(); g.strokeStyle = shade(o.color, -0.3); g.lineWidth = 2; g.stroke(); ix += isz * 1.0;
        emoji(g, (TEXTURES.find((q) => q[0] === o.tex) || [])[1], ix, iy, isz * 0.85); ix += isz * 1.0;
        for (const a of o.adds) { emoji(g, (ADDINS.find((q) => q[0] === a) || [])[1], ix, iy, isz * 0.85); ix += isz * 0.95; }
        g.fillStyle = "#a0569a"; g.font = "800 " + (fs * 0.78) + "px -apple-system,BlinkMacSystemFont,sans-serif";
        const nm = (SHOP_COLORS.find((q) => q[1] === o.color) || ["?"])[0] + " " + (o.base === "slime" ? "Slime" : "Squishy") + " · " + (TEXTURES.find((q) => q[0] === o.tex) || ["", "", ""])[2];
        g.fillText(nm, bx + 12, by + bh * 0.88, bw - 24); g.restore();
        this.drawBlob(g);
        if (this.served) { g.save(); g.globalAlpha = clamp(1.6 - this.served.t, 0, 1); emoji(g, "⭐".repeat(this.served.stars), W / 2, H * 0.42, 30); g.restore(); }
        g.save(); g.font = "900 15px -apple-system,BlinkMacSystemFont,sans-serif"; const ct = "🪙 " + econ.coins + " play coins · " + econ.served + " served"; const tw = g.measureText(ct).width + 22; g.fillStyle = "rgba(255,255,255,.88)"; rr(g, W - tw - 10, H - 40, tw, 30, 15); g.fill(); g.fillStyle = "#8a5a00"; g.textBaseline = "middle"; g.fillText(ct, W - tw + 1, H - 25); g.restore();
        if (this.sb.kneads < 1 && !this.served) { g.save(); g.globalAlpha = 0.6 + 0.3 * Math.sin(t * 2); g.fillStyle = "#a0569a"; g.font = "800 14px -apple-system,sans-serif"; g.textAlign = "center"; g.fillText("👐 Knead & stretch it!", W / 2, this.sb.cy + this.sb.R + 30 > H - 46 ? this.sb.cy - this.sb.R - 14 : this.sb.cy + this.sb.R + 30); g.restore(); }
        drawSparks(g); drawFloaters(g, this.dt || 0.016);
      },
      panel() {
        if (mode6 !== "shop") return;
        P.clear(); const r1 = P.row("wx-row1"); const subs = el("div", "wx-subs"); r1.appendChild(subs);
        for (const [id, em, nm] of [["slime", "🌌", "Slime"], ["squishy", "🍡", "Squishy"]]) P.sub(subs, em, nm, this.cur.base === id, (b) => { this.cur.base = id; P.activate(subs, b); AU.play("softpop", 0.4); }, { base: id });
        const fb = btn("wx-feelbtn" + (this.feelOpen ? " active" : ""), "🎚️", "Feel and sound sliders"); fb.appendChild(el("span", "wx-feellbl", " Feel & Sound")); fb.setAttribute("aria-expanded", this.feelOpen ? "true" : "false"); fb.id = "x6ShopFeelBtn";
        fb.addEventListener("click", () => { unlock(); this.feelOpen = !this.feelOpen; this.panel(); }); r1.appendChild(fb);
        const cr = P.row("wx-opts"); cr.id = "x6ShopColors";
        for (const [nm, hex] of SHOP_COLORS) P.sw(cr, hex, nm, this.cur.color === hex, (b) => { this.cur.color = hex; P.activate(cr, b); AU.play("softpop", 0.35); });
        const tr = P.row("wx-opts"); tr.id = "x6ShopTex";
        for (const [id, em, nm] of TEXTURES) P.chip(tr, em + " " + nm, nm + " texture", this.cur.tex === id, (b) => { this.cur.tex = id; for (const o of tr.querySelectorAll("[data-tex]")) { const on = o === b; o.classList.toggle("active", on); o.setAttribute("aria-pressed", on ? "true" : "false"); } AU.play(id === "crunchy" ? "crunch" : "softpop", 0.4); }, { tex: id });
        const ar = P.row("wx-opts"); ar.id = "x6ShopAdds";
        for (const [id, em, nm] of ADDINS) P.chip(ar, em + " " + nm, "Add-in: " + nm, this.cur.adds.includes(id), (b) => { const i = this.cur.adds.indexOf(id); if (i >= 0) this.cur.adds.splice(i, 1); else { this.cur.adds.push(id); if (this.cur.adds.length > 3) this.cur.adds.shift(); } for (const o of ar.querySelectorAll("[data-add]")) { const on = this.cur.adds.includes(o.dataset.add); o.classList.toggle("active", on); o.setAttribute("aria-pressed", on ? "true" : "false"); } AU.play("softpop", 0.35); }, { add: id });
        if (this.feelOpen) P.feelGrid();
        const act = P.row("wx-opts x6-acts");
        const sv = P.chip(act, "✅ Serve!", "Serve the order", false, () => this.serve()); sv.id = "x6ShopServe"; sv.classList.add("x6-serve");
        const coins = el("span", "wx-count", "🪙 " + econ.coins); coins.id = "x6ShopCoins"; act.appendChild(coins);
        P.chip(act, "🎁 Mystery Box", "Open the Mystery Box", false, () => nav.enterGame("mystery"));
        P.chip(act, "🔁 New Customer", "New customer", false, () => { this.order = newOrder(this.order); this.sb.kneads = 0; AU.play("chime", 0.4); });
        api.relayout();
      },
      matchOrder() { const o = this.order; this.cur = { base: o.base, color: o.color, tex: o.tex, adds: o.adds.slice() }; this.panel(); },
      debug() { return { order: JSON.parse(JSON.stringify(this.order)), cur: JSON.parse(JSON.stringify(this.cur)), kneads: this.sb.kneads, coins: econ.coins, served: econ.served, last: this.lastServe, feel: Object.assign({}, feel), blob: [this.sb.cx, this.sb.cy, this.sb.R], maxOff: Math.max.apply(null, Array.from(this.sb.off).map(Math.abs)) }; },
    };

    // ================================================================ Mystery Box & Collection Book
    const BOX_COST = 5;
    const mystery = {
      t: 0, phase: "idle", pt: 0, prize: null, sel: null, squish: {}, slots: [], box: [0, 0, 0], last: null,
      resize() { const { W, H } = dims(); this.W = W; this.H = H; const cols = W > 600 ? 6 : 4, rows = Math.ceil(COLL.length / cols), cw = (W - 24) / cols; let top = H * 0.36; const ch = Math.min((H - top - 44) / rows, cw * 1.05); top = clamp(H - rows * ch - 46, H * 0.36, H * 0.55); this.box = [W / 2, top * 0.6, Math.min(W * 0.2, top * 0.3)]; const gy = top + 34; this.slots = COLL.map((c, i) => [12 + (i % cols) * cw + cw / 2, gy + Math.floor(i / cols) * ch + ch * 0.45, Math.min(cw, ch) * 0.3]); this.shelfY = gy; this.cellH = ch; this.cols = cols; },
      enter() { this.resize(); this.panel(); },
      leave() {},
      canOpen() { return !econ.gift || econ.coins >= BOX_COST; },
      open() {
        if (this.phase === "shake" || (this.phase === "reveal" && this.pt < 0.6)) return null;
        const free = !econ.gift;
        if (!free && econ.coins < BOX_COST) { say("Serve customers in the Shop to earn 🪙 play coins!"); AU.play("softpop", 0.3); return null; }
        if (free) econ.gift = 1; else econ.coins -= BOX_COST; saveEcon();
        const wt = { 1: 6, 2: 3, 3: 1 }; const roll = () => { let tot = 0; for (const c of COLL) tot += wt[c.r]; let x = Math.random() * tot; for (const c of COLL) { x -= wt[c.r]; if (x <= 0) return c; } return COLL[0]; };
        let c = roll(); if (coll.have[c.id] && Math.random() < 0.7) c = roll();
        coll.have[c.id] = (coll.have[c.id] || 0) + 1; saveColl();
        this.prize = c; this.phase = "shake"; this.pt = 0; this.sel = c.id; this.last = { id: c.id, name: c.name, free };
        AU.play("open", 0.7, 0); this.panel(); return this.last;
      },
      down(id, x, y) {
        const [bx, by, br] = this.box; if (Math.hypot(x - bx, y - by) < br * 1.3) { this.open(); return; }
        COLL.forEach((c, i) => { const [sx, sy, sr] = this.slots[i]; if (Math.hypot(x - sx, y - sy) < sr * 1.5) { if (coll.have[c.id]) { this.sel = c.id; this.squish[c.id] = 1; AU.play("squish", 0.7, 0.05); sparkle(sx, sy, 8); say("✨ " + c.name + (coll.have[c.id] > 1 ? " ×" + coll.have[c.id] : "")); this.syncSel(); } else { say("🔒 Keep opening Mystery Boxes to find it!"); AU.play("softpop", 0.3); } } });
      },
      move() {}, up() {},
      update(dt) { this.t += dt; this.pt += dt; for (const k in this.squish) { this.squish[k] -= dt * 1.6; if (this.squish[k] <= 0) delete this.squish[k]; } if (this.phase === "shake" && this.pt > 0.9) { this.phase = "reveal"; this.pt = 0; const [bx, by] = this.box; sparkle(bx, by, 26); } else if (this.phase === "reveal" && this.pt > 2.2) { this.phase = "shown"; } stepSparks(dt); },
      draw(g) {
        const W = this.W, H = this.H, t = this.t; const bg = g.createLinearGradient(0, 0, 0, H); bg.addColorStop(0, "#f4ecff"); bg.addColorStop(1, "#ffeef7"); g.fillStyle = bg; g.fillRect(0, 0, W, H);
        const [bx, by, br] = this.box; g.save(); g.translate(bx, by);
        if (this.phase === "shake") g.rotate(Math.sin(this.pt * 22) * 0.08 * (1 - this.pt));
        const open = this.phase === "reveal" || this.phase === "shown";
        const glowA = open ? 0.55 : 0.25 + 0.1 * Math.sin(t * 1.5); const rg = g.createRadialGradient(0, 0, 0, 0, 0, br * 2); rg.addColorStop(0, "rgba(255,230,140," + glowA.toFixed(3) + ")"); rg.addColorStop(1, "rgba(255,230,140,0)"); g.fillStyle = rg; g.beginPath(); g.arc(0, 0, br * 2, 0, TAU); g.fill();
        g.fillStyle = "#c7a6ff"; rr(g, -br, -br * 0.2, br * 2, br * 1.2, br * 0.18); g.fill(); g.fillStyle = "#ff8fc7"; g.fillRect(-br * 0.16, -br * 0.2, br * 0.32, br * 1.2);
        g.save(); if (open) { g.translate(-br * 0.1, -br * 0.9); g.rotate(-0.5); }
        g.fillStyle = "#b48cff"; rr(g, -br * 1.1, -br * 0.5, br * 2.2, br * 0.36, br * 0.12); g.fill(); g.fillStyle = "#ff8fc7"; g.fillRect(-br * 0.16, -br * 0.5, br * 0.32, br * 0.36);
        g.beginPath(); g.ellipse(-br * 0.3, -br * 0.62, br * 0.3, br * 0.16, -0.4, 0, TAU); g.ellipse(br * 0.3, -br * 0.62, br * 0.3, br * 0.16, 0.4, 0, TAU); g.fill(); g.restore();
        if (!open) { g.fillStyle = "#ffffff"; g.font = "900 " + Math.round(br * 0.55) + "px -apple-system,sans-serif"; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText("?", 0, br * 0.42); }
        g.restore();
        if (open && this.prize) { const k = this.phase === "reveal" ? clamp(this.pt / 0.6, 0, 1) : 1; const e = 1 - Math.pow(1 - k, 3); drawColl(g, this.prize, bx, by - br * 0.6 - e * br * 0.5, br * 0.55 * (0.4 + 0.6 * e), t, 0, false); g.save(); g.font = "900 16px -apple-system,sans-serif"; g.textAlign = "center"; g.fillStyle = "#6a3d72"; const rare = this.prize.r === 3 ? " 🌈 Super Rare!" : this.prize.r === 2 ? " 💎 Rare!" : ""; g.fillText("You got " + this.prize.name + "!" + rare, W / 2, by + br * 1.25); g.restore(); }
        else { g.save(); g.font = "800 14px -apple-system,sans-serif"; g.textAlign = "center"; g.fillStyle = "#8a5a92"; g.fillText(!econ.gift ? "🎁 Tap for your free starter gift!" : "Tap the box to open it · " + BOX_COST + " 🪙", W / 2, by + br * 1.25); g.restore(); }
        const n = COLL.filter((c) => coll.have[c.id]).length; g.save(); g.font = "900 16px -apple-system,sans-serif"; g.fillStyle = "#6a3d72"; g.textBaseline = "middle"; g.fillText("📖 Collection Book · " + n + "/" + COLL.length, 14, this.shelfY - 14); g.restore();
        for (let r = 0; r * this.cols < COLL.length; r++) { const y = this.slots[r * this.cols][1] + this.slots[r * this.cols][2] * 1.12; g.fillStyle = "#e7c9a8"; rr(g, 8, y, W - 16, 8, 4); g.fill(); }
        COLL.forEach((c, i) => { const [sx, sy, sr] = this.slots[i]; const have = !!coll.have[c.id]; if (c.id === this.sel && have) { g.save(); g.fillStyle = "rgba(255,143,199,.25)"; g.beginPath(); g.arc(sx, sy, sr * 1.45, 0, TAU); g.fill(); g.restore(); } drawColl(g, c, sx, sy, sr, t, this.squish[c.id] ? Math.sin(this.squish[c.id] * Math.PI) * 0.8 : 0, !have); g.save(); g.font = "800 " + clamp(sr * 0.42, 9, 13) + "px -apple-system,sans-serif"; g.textAlign = "center"; g.fillStyle = have ? "#6a3d72" : "#b9a7c9"; g.textBaseline = "top"; g.fillText(have ? c.name : "???", sx, sy + sr * 1.12 + 11, W / this.cols - 6); g.restore(); });
        drawSparks(g);
      },
      syncSel() { const b = $("x6MbPlace"); if (b) b.disabled = !this.sel || !coll.have[this.sel]; },
      panel() {
        if (mode6 !== "mystery") return;
        P.clear(); const act = P.row("wx-opts x6-acts");
        const ob = P.chip(act, !econ.gift ? "🎁 Open Free Starter Gift" : "🎁 Open Box · " + BOX_COST + " 🪙", "Open a Mystery Box", false, () => this.open()); ob.id = "x6MbOpen"; ob.classList.add("x6-serve");
        const cn = el("span", "wx-count", "🪙 " + econ.coins); cn.id = "x6MbCoins"; act.appendChild(cn);
        const n = COLL.filter((c) => coll.have[c.id]).length; act.appendChild(el("span", "wx-count", "📖 " + n + "/" + COLL.length));
        const r2 = P.row("wx-opts x6-acts");
        const pl = P.chip(r2, "🏡 Put in Dream Room", "Put the selected collectible in my Dream Room", false, () => { if (!this.sel || !coll.have[this.sel]) return; dream.addOutside("coll", this.sel); nav.enterGame("dreamroom"); say("✨ Placed in your Dream Room!"); }); pl.id = "x6MbPlace";
        P.chip(r2, "🛍️ Slime & Squishy Shop", "Go earn play coins in the Shop", false, () => nav.enterGame("shop"));
        if (art.some((a) => a.sq)) P.chip(r2, "🖍️ My Drawn Squishies", "My drawn squishies", false, () => nav.enterGame("drawsquish"));
        this.syncSel(); api.relayout();
      },
      debug() { return { phase: this.phase, coins: econ.coins, gift: econ.gift, have: Object.assign({}, coll.have), count: COLL.filter((c) => coll.have[c.id]).length, total: COLL.length, last: this.last, sel: this.sel, box: this.box.slice(), slots: this.slots.map((s) => s.slice()), names: COLL.map((c) => c.name) }; },
    };

    // ================================================================ Make Your Own Clicky
    const CLICKY_KEY = "squishyWorld.clickies.v1";
    const CK_SHAPES = [["keycap", "⬜", "Square Keycap"], ["paw", "🐾", "Cat Paw"], ["bear", "🐻", "Bear Head"], ["heart", "💗", "Heart"], ["star", "⭐", "Star"], ["bunny", "🐰", "Bunny"], ["boba", "🧋", "Boba Cup"]];
    const CK_COLORS = ["#ff8fb8", "#ffb3d1", "#c7a6ff", "#9fd7ff", "#8fe3c0", "#ffe27a", "#ffb58a", "#ff6b7a", "#ffffff", "#5b4bb0", "#2e9e8f", "#f6d7b0"];
    const CK_GRADS = [["solid", "Solid"], ["#fff1a8", "🍋 Lemon Fizz"], ["#b9f3ff", "🧊 Ice Blue"], ["#ffd1f3", "🌸 Sakura"], ["#c6ffe0", "🍃 Mint"], ["#7b5cff", "🌌 Galaxy"]];
    const CK_FACES = [["happy", "😊 Happy"], ["wink", "😉 Wink"], ["sleepy", "😴 Sleepy"], ["stars", "🤩 Star Eyes"], ["none", "⬜ No Face"]];
    const CK_EARS = [["none", "No Ears"], ["cat", "🐱 Cat Ears"], ["bear", "🐻 Bear Ears"], ["bunny", "🐰 Bunny Ears"]];
    const CK_CHARMS = [["none", "No Charm"], ["⭐", "⭐"], ["🎀", "🎀"], ["🌸", "🌸"], ["🍓", "🍓"], ["💖", "💖"], ["🦋", "🦋"], ["🌈", "🌈"]];
    const CK_SOUNDS = [["thock", "🎹 Mechanical Thock"], ["clicky", "⌨️ Crisp Clicky"], ["softpop", "🫧 Soft Pop"], ["squeak", "🐭 Kawaii Squeak"]];
    const ckDefault = () => ({ shape: "paw", c1: "#ffb3d1", c2: "solid", face: "happy", ears: "none", charm: "🎀", sound: "thock", spring: 60, vol: 80, art: null, name: "" });
    const ckClean = (v) => { const d = ckDefault(); if (!v || typeof v !== "object") return d; for (const k in d) if (v[k] != null) d[k] = v[k]; d.spring = clamp(Number(d.spring) || 0, 0, 100); d.vol = clamp(Number(d.vol) || 0, 0, 100); if (!CK_SHAPES.some((s) => s[0] === d.shape)) d.shape = "paw"; if (!CK_SOUNDS.some((s) => s[0] === d.sound)) d.sound = "thock"; return d; };
    const ckStore = (() => { const v = LS.get(CLICKY_KEY, {}) || {}; return { v: 1, cur: ckClean(v.cur), saved: Array.isArray(v.saved) ? v.saved.map(ckClean).slice(-24) : [], clicks: Number(v.clicks) || 0 }; })();
    const ckShapePath = (g, shape, r) => {
      g.beginPath();
      if (shape === "keycap") rr(g, -r, -r, r * 2, r * 2, r * 0.32);
      else if (shape === "heart") { g.moveTo(0, r * 0.95); g.bezierCurveTo(-r * 1.5, -r * 0.1, -r * 0.75, -r * 1.25, 0, -r * 0.45); g.bezierCurveTo(r * 0.75, -r * 1.25, r * 1.5, -r * 0.1, 0, r * 0.95); }
      else if (shape === "star") { for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, q = i % 2 ? r * 0.58 : r * 1.08; g.lineTo(Math.cos(a) * q, Math.sin(a) * q + r * 0.08); } g.closePath(); }
      else if (shape === "boba") { g.moveTo(-r * 0.8, -r * 0.7); g.lineTo(r * 0.8, -r * 0.7); g.lineTo(r * 0.62, r); g.quadraticCurveTo(0, r * 1.12, -r * 0.62, r); g.closePath(); }
      else g.ellipse(0, r * 0.05, r, r * 0.9, 0, 0, TAU);
    };
    const drawClicky = (g, cfg, x, y, r, depth, t) => {
      const c1 = cfg.c1, c2 = cfg.c2 === "solid" ? shade(c1, 0.35) : cfg.c2, dk = shade(c1, -0.3), lift = r * 0.2 * (1 - clamp(depth, -0.3, 1));
      g.save(); g.translate(x, y);
      g.fillStyle = "rgba(80,40,70,.16)"; g.beginPath(); g.ellipse(0, r * 1.18, r * 1.1, r * 0.2, 0, 0, TAU); g.fill();
      g.save(); g.translate(0, r * 0.2); ckShapePath(g, cfg.shape, r); g.fillStyle = dk; g.fill(); g.restore();
      g.translate(0, r * 0.2 - lift);
      const ear = (ex, ey, er, kind) => { g.beginPath(); if (kind === "cat") { g.moveTo(ex - er, ey + er * 0.4); g.lineTo(ex, ey - er * 1.1); g.lineTo(ex + er, ey + er * 0.4); g.closePath(); } else if (kind === "bunny") g.ellipse(ex, ey - er * 0.8, er * 0.45, er * 1.3, ex < 0 ? -0.15 : 0.15, 0, TAU); else g.arc(ex, ey, er * 0.75, 0, TAU); g.fill(); };
      const ears = cfg.shape === "bear" ? "bear" : cfg.shape === "bunny" ? "bunny" : cfg.shape === "paw" ? "none" : cfg.ears;
      if (ears && ears !== "none") { g.fillStyle = c1; ear(-r * 0.62, -r * 0.78, r * 0.38, ears); ear(r * 0.62, -r * 0.78, r * 0.38, ears); g.fillStyle = "rgba(255,170,200,.8)"; ear(-r * 0.62, -r * 0.74, r * 0.2, ears); ear(r * 0.62, -r * 0.74, r * 0.2, ears); }
      ckShapePath(g, cfg.shape, r); const gr = g.createLinearGradient(-r, -r, r, r); gr.addColorStop(0, c2); gr.addColorStop(1, c1); g.fillStyle = gr; g.fill(); g.lineWidth = Math.max(2, r * 0.05); g.strokeStyle = dk; g.stroke();
      const a = cfg.art ? artById(cfg.art) : null, im = a ? imgOf(a.url) : null;
      if (im) { g.save(); ckShapePath(g, cfg.shape, r * 0.86); g.clip(); const s = r * 1.6, w = a.w >= a.h ? s : s * a.w / a.h, h = a.w >= a.h ? s * a.h / a.w : s; g.drawImage(im, -w / 2, -h / 2, w, h); g.restore(); }
      if (cfg.shape === "paw") { g.fillStyle = "rgba(255,150,190,.85)"; g.beginPath(); g.ellipse(0, r * 0.28, r * 0.36, r * 0.28, 0, 0, TAU); g.fill(); for (const [px, py] of [[-0.48, -0.22], [-0.17, -0.48], [0.17, -0.48], [0.48, -0.22]]) { g.beginPath(); g.ellipse(px * r, py * r, r * 0.13, r * 0.16, 0, 0, TAU); g.fill(); } }
      else if (cfg.shape === "boba") { g.fillStyle = "#5a3a4a"; for (let i = 0; i < 7; i++) { g.beginPath(); g.arc(-r * 0.45 + (i % 4) * r * 0.3, r * 0.6 + Math.floor(i / 4) * r * 0.2, r * 0.1, 0, TAU); g.fill(); } g.fillStyle = "#ff8fb8"; g.fillRect(r * 0.15, -r * 1.25, r * 0.12, r * 0.6); }
      gloss(g, 0, 0, r, r);
      if (!im && cfg.face !== "none" && cfg.shape !== "paw") face(g, 0, cfg.shape === "boba" ? -r * 0.1 : r * 0.05, r * 0.62, cfg.face, t);
      if (cfg.charm && cfg.charm !== "none") emoji(g, cfg.charm, r * 0.72, -r * 0.72, r * 0.42);
      g.restore();
    };
    const clicky = {
      st: ckStore, tab: "shape", d: 0, v: 0, pressed: false, pid: null, t: 0, session: 0, bounce: 0,
      get cur() { return this.st.cur; },
      save() { LS.set(CLICKY_KEY, this.st); },
      resize() { const { W, H } = dims(); this.W = W; this.H = H; this.R = Math.min(W * 0.26, H * 0.24); this.cx = W / 2; this.cy = H * 0.48; },
      enter() { this.resize(); this.panel(); },
      leave() { this.pressed = false; this.pid = null; },
      hit(x, y) { return Math.hypot(x - this.cx, y - this.cy) < this.R * 1.35; },
      press() { this.pressed = true; this.session++; this.st.clicks++; AU.play(this.cur.sound, this.cur.vol / 100, 0.02); sparkle(this.cx + (Math.random() - 0.5) * this.R, this.cy - this.R * 0.8, 6); this.syncCount(); },
      release() { if (!this.pressed) return; this.pressed = false; if (this.cur.sound === "thock") AU.play("thockup", this.cur.vol / 100, 0.02); else if (this.cur.sound === "clicky") AU.play("clickyup", this.cur.vol / 100, 0.02); if (this.st.clicks % 10 === 0) this.save(); },
      down(id, x, y) { if (!this.hit(x, y)) return; this.pid = id; this.press(); },
      move() {},
      up(id) { if (this.pid !== id) return; this.pid = null; this.release(); },
      update(dt) {
        this.t += dt; const sp = this.cur.spring / 100, k = lerp(90, 420, sp), c = lerp(18, 7, sp) * 1.0, target = this.pressed ? 1 : 0;
        const steps = 3; for (let i = 0; i < steps; i++) { const h = dt / steps; this.v += (k * (target - this.d) - c * this.v) * h; this.d += this.v * h; }
        this.d = clamp(this.d, -0.35, 1.15); stepSparks(dt);
      },
      draw(g) {
        const W = this.W, H = this.H; const bg = g.createLinearGradient(0, 0, 0, H); bg.addColorStop(0, "#eef7ff"); bg.addColorStop(1, "#fdeeff"); g.fillStyle = bg; g.fillRect(0, 0, W, H);
        g.fillStyle = "rgba(255,255,255,.7)"; rr(g, this.cx - this.R * 1.6, this.cy + this.R * 0.95, this.R * 3.2, this.R * 0.5, this.R * 0.2); g.fill();
        drawClicky(g, this.cur, this.cx, this.cy, this.R, this.d, this.t);
        g.save(); g.font = "900 17px -apple-system,BlinkMacSystemFont,sans-serif"; g.textAlign = "center"; g.fillStyle = "#6a3d72"; g.fillText("🖱️ " + this.session + " clicks", W / 2, 30); g.font = "800 13px -apple-system,sans-serif"; g.fillStyle = "#a0569a"; g.fillText((CK_SHAPES.find((s) => s[0] === this.cur.shape) || ["", "", ""])[2] + " · " + (CK_SOUNDS.find((s) => s[0] === this.cur.sound) || ["", ""])[1].replace(/^\S+\s/, "") + " · " + this.st.saved.length + " saved", W / 2, 50); g.restore();
        drawSparks(g);
      },
      syncCount() {},
      set(k, v) { this.cur[k] = v; this.save(); },
      saveCur() { const c = JSON.parse(JSON.stringify(this.cur)); c.id = uid(); c.name = c.name || ((CK_SHAPES.find((s) => s[0] === c.shape) || ["", "⭐"])[1] + " Clicky #" + (this.st.saved.length + 1)); this.st.saved.push(c); while (this.st.saved.length > 24) this.st.saved.shift(); this.cur.name = ""; this.save(); sparkle(this.cx, this.cy - this.R, 18); AU.play("chime", 0.6); say("💾 Saved to My Clickies!"); return c; },
      load(c) { this.st.cur = ckClean(JSON.parse(JSON.stringify(c))); this.st.cur.name = ""; this.save(); this.panel(); AU.play(this.cur.sound, this.cur.vol / 100); },
      panel() {
        if (mode6 !== "clicky") return;
        P.clear(); const tabs = P.row("wx-opts x6-tabs");
        for (const [id, txt] of [["shape", "🔷 Shape"], ["color", "🎨 Colors"], ["face", "😊 Face & Charms"], ["sound", "🔊 Sound"], ["mine", "⭐ My Clickies (" + this.st.saved.length + ")"]]) P.chip(tabs, txt, txt, this.tab === id, () => { this.tab = id; this.panel(); }, { tab: id });
        const row = P.row("wx-opts x6-items"); row.id = "x6CkItems"; const c = this.cur;
        if (this.tab === "shape") for (const [id, em, nm] of CK_SHAPES) P.chip(row, em + " " + nm, nm, c.shape === id, (b) => { this.cur.art = null; this.set("shape", id); P.activate(row, b); AU.play(c.sound, c.vol / 100 * 0.6); }, { shape: id });
        else if (this.tab === "color") { for (const h of CK_COLORS) P.sw(row, h, "Color " + h, c.c1 === h, (b) => { this.set("c1", h); for (const o of row.querySelectorAll(".wx-sw")) { const on = o === b; o.classList.toggle("active", on); o.setAttribute("aria-pressed", on ? "true" : "false"); } }); row.appendChild(el("span", "wx-sep")); for (const [v, nm] of CK_GRADS) P.chip(row, nm, v === "solid" ? "Solid color" : "Gradient " + nm, c.c2 === v, (b) => { this.set("c2", v); for (const o of row.querySelectorAll("[data-grad]")) { const on = o === b; o.classList.toggle("active", on); o.setAttribute("aria-pressed", on ? "true" : "false"); } }, { grad: v }); }
        else if (this.tab === "face") { for (const [id, nm] of CK_FACES) P.chip(row, nm, nm, c.face === id, () => { this.set("face", id); this.panel(); }, { face: id }); row.appendChild(el("span", "wx-sep")); for (const [id, nm] of CK_EARS) P.chip(row, nm, nm, c.ears === id, () => { this.set("ears", id); this.panel(); }, { ears: id }); row.appendChild(el("span", "wx-sep")); for (const [id, nm] of CK_CHARMS) P.chip(row, nm, id === "none" ? "No charm" : "Charm " + nm, c.charm === id, () => { this.set("charm", id); this.panel(); }, { charm: id }); }
        else if (this.tab === "sound") for (const [id, nm] of CK_SOUNDS) P.chip(row, nm, nm, c.sound === id, (b) => { this.set("sound", id); P.activate(row, b); AU.play(id, c.vol / 100, 0); }, { sound: id });
        else if (this.tab === "mine") { const sv = P.chip(row, "💾 Save This Clicky", "Save this clicky to My Clickies", false, () => { this.saveCur(); this.panel(); }); sv.id = "x6CkSave2"; P.chip(row, "✨ New Clicky", "Start a new clicky", false, () => { this.st.cur = ckDefault(); this.save(); this.panel(); }); this.st.saved.slice().reverse().forEach((s) => { const b = P.chip(row, (CK_SHAPES.find((q) => q[0] === s.shape) || ["", "⭐"])[1] + " " + (s.name || "Clicky"), "Play " + (s.name || "Clicky"), false, () => this.load(s), { saved: s.id || "" }); b.style.setProperty("--c", s.c1); b.classList.add("x6-savedchip"); }); }
        const g = P.row("wx-feel x6-feel");
        P.slider(g, "x6CkSpring", "🌀 Springiness", c.spring, (x) => String(x), (x) => { this.set("spring", x); });
        P.slider(g, "x6CkVol", "🔊 Click Volume", c.vol, (x) => x + "%", (x) => { this.set("vol", x); });
        const act = P.row("wx-opts x6-acts"); const sb = P.chip(act, "💾 Save to My Clickies", "Save this clicky", false, () => { this.saveCur(); if (this.tab === "mine") this.panel(); else { const m = tabs.querySelector('[data-tab="mine"]'); if (m) m.textContent = "⭐ My Clickies (" + this.st.saved.length + ")"; } }); sb.id = "x6CkSave"; sb.classList.add("x6-serve");
        P.chip(act, "🎲 Surprise Me", "Random clicky", false, () => { const r = (a) => a[(Math.random() * a.length) | 0]; Object.assign(this.st.cur, { shape: r(CK_SHAPES)[0], c1: r(CK_COLORS), c2: r(CK_GRADS)[0], face: r(CK_FACES)[0], charm: r(CK_CHARMS)[0], sound: r(CK_SOUNDS)[0], art: null }); this.save(); this.panel(); AU.play("chime", 0.5); });
        api.relayout();
      },
      debug() { return { cur: JSON.parse(JSON.stringify(this.cur)), saved: this.st.saved.length, savedNames: this.st.saved.map((s) => s.name), clicks: this.st.clicks, session: this.session, depth: +this.d.toFixed(3), center: [this.cx, this.cy, this.R] }; },
    };

    // ================================================================ My Drawn Squishies (from Turn Into)
    const dsq = {
      cur: null, t: 0, p: 0, pv: 0, tgt: 0, px: 0, py: 0, sx: 0, sy: 0, pid: null, x0: 0, y0: 0, lastSnd: 0,
      list() { return art.filter((a) => a.sq); },
      resize() { const { W, H } = dims(); this.W = W; this.H = H; this.S = Math.min(W * 0.7, H * 0.62); this.cx = W / 2; this.cy = H * 0.52; },
      enter() { this.resize(); const L = this.list(); if (!this.cur || !artById(this.cur)) this.cur = L.length ? L[L.length - 1].id : null; this.panel(); },
      leave() { this.pid = null; this.tgt = 0; },
      down(id, x, y) { if (!this.cur) return; this.pid = id; this.x0 = x; this.y0 = y; this.px = x; this.py = y; this.tgt = lerp(1, 0.35, feel.firm / 100); AU.play("squish", feel.vol / 100, 0.06); },
      move(id, x, y) { if (this.pid !== id) return; this.px = x; this.py = y; const k = lerp(0.1, 0.6, feel.stretch / 100); this.sx = clamp((x - this.x0) / this.S, -1, 1) * k; this.sy = clamp((y - this.y0) / this.S, -1, 1) * k; const now = performance.now(); if (Math.hypot(x - this.x0, y - this.y0) > 30 && now - this.lastSnd > 300) { this.lastSnd = now; AU.play("stretch", feel.vol / 100, 0.1); } },
      up(id) { if (this.pid !== id) return; this.pid = null; this.tgt = 0; },
      update(dt) { this.t += dt; const k = this.pid != null ? 60 : lerp(2.5, 40, feel.rebound / 100), c = 2 * Math.sqrt(k) * (this.pid != null ? 0.9 : 0.55); this.pv += (k * (this.tgt - this.p) - c * this.pv) * dt; this.p += this.pv * dt; if (this.pid == null) { const rk = lerp(2, 12, feel.rebound / 100); this.sx -= this.sx * Math.min(1, rk * dt); this.sy -= this.sy * Math.min(1, rk * dt); } stepSparks(dt); },
      draw(g) {
        const W = this.W, H = this.H, t = this.t; const bg = g.createLinearGradient(0, 0, 0, H); bg.addColorStop(0, "#fff4fb"); bg.addColorStop(1, "#eaf6ff"); g.fillStyle = bg; g.fillRect(0, 0, W, H);
        const a = this.cur ? artById(this.cur) : null, im = a ? imgOf(a.url) : null;
        if (!a) { g.save(); g.font = "900 18px -apple-system,sans-serif"; g.textAlign = "center"; g.fillStyle = "#8a5a92"; g.fillText("🖌️ Draw something in Free Draw,", W / 2, H * 0.45); g.fillText("then tap ✨ Turn Into… → A Squishy Toy!", W / 2, H * 0.45 + 26); g.restore(); return; }
        const s = this.S, ar = a.w / a.h, w = ar >= 1 ? s : s * ar, h = ar >= 1 ? s / ar : s, p = clamp(this.p, -0.3, 1.2), breathe = calm() ? 0 : Math.sin(t * 1.8) * 0.012;
        const scx = 1 + p * 0.18 + Math.abs(this.sx) * 0.6 + breathe, scy = 1 - p * 0.22 + Math.abs(this.sy) * 0.6 - breathe;
        g.save(); g.fillStyle = "rgba(80,40,70,.15)"; g.beginPath(); g.ellipse(this.cx, this.cy + h * 0.5 * scy + 6, w * 0.45 * scx, 12, 0, 0, TAU); g.fill();
        g.translate(this.cx + this.sx * w * 0.3, this.cy + h * 0.5); g.scale(scx, scy); if (im) g.drawImage(im, -w / 2, -h, w, h);
        g.restore(); drawSparks(g);
      },
      panel() {
        if (mode6 !== "drawsquish") return;
        P.clear(); const row = P.row("wx-opts x6-items"); row.id = "x6DsList";
        for (const a of this.list().slice().reverse()) { const b = P.chip(row, "", "Play this drawn squishy", a.id === this.cur, () => { this.cur = a.id; P.activate(row, b); AU.play("squish", feel.vol / 100); }, { art: a.id }); b.classList.add("x6-thumbchip"); const im = el("img"); im.src = a.url; im.alt = ""; b.appendChild(im); }
        P.chip(row, "🖌️ Draw a New One", "Draw a new squishy in Free Draw", false, () => nav.goTo("freedraw"));
        P.feelGrid(); api.relayout();
      },
      debug() { return { cur: this.cur, count: this.list().length, p: +this.p.toFixed(3), feel: Object.assign({}, feel) }; },
    };

    // ================================================================ Slime charms (drawn art floating in Slime Studio)
    const CHARM_KEY = "squishyWorld.slimeCharms.v1";
    let charmIds = LS.get(CHARM_KEY, []); if (!Array.isArray(charmIds)) charmIds = [];
    const charmSt = {};
    const charms = {
      ids() { return charmIds.filter((id) => artById(id)); },
      add(id) { charmIds = charmIds.filter((x) => x !== id); charmIds.push(id); while (charmIds.length > 6) charmIds.shift(); LS.set(CHARM_KEY, charmIds); },
      clear() { charmIds = []; LS.set(CHARM_KEY, charmIds); },
      st(id, i) { let s = charmSt[id]; if (!s) { const a = i * 2.2 + 0.6; s = charmSt[id] = { hx: Math.cos(a) * 0.45, hy: Math.sin(a) * 0.4, x: Math.cos(a) * 0.45, y: Math.sin(a) * 0.4, vx: 0, vy: 0, rot: 0, vr: 0 }; } return s; },
      update(dt, sl) { const L = this.ids(); L.forEach((id, i) => { const s = this.st(id, i); const sw = sl && sl.swirl ? sl.swirl * 0.02 : 0; s.vx += (-(s.x - s.hx) * 3 - s.y * sw) * dt; s.vy += (-(s.y - s.hy) * 3 + s.x * sw) * dt; s.vx *= 0.96; s.vy *= 0.96; s.x += s.vx * dt; s.y += s.vy * dt; const d = Math.hypot(s.x, s.y); if (d > 0.8) { s.x *= 0.8 / d; s.y *= 0.8 / d; } s.vr += -s.rot * 8 * dt; s.vr *= 0.94; s.rot += s.vr * dt; }); },
      poke(x, y, sl) { if (!sl) return 0; let n = 0; this.ids().forEach((id, i) => { const s = this.st(id, i); const cx = sl.cx + s.x * sl.R, cy = sl.cy + s.y * sl.R, d = Math.hypot(x - cx, y - cy); if (d < sl.R * 0.35) { const k = 1 - d / (sl.R * 0.35); s.vx += (cx - x) / sl.R * 6 * k + (Math.random() - 0.5); s.vy += (cy - y) / sl.R * 6 * k + (Math.random() - 0.5); s.vr += (Math.random() - 0.5) * 6; n++; } }); return n; },
      draw(g, sl, t) { if (!sl) return; this.ids().forEach((id, i) => { const a = artById(id), im = imgOf(a.url); if (!im) return; const s = this.st(id, i), sz = sl.R * 0.42, bob = calm() ? 0 : Math.sin(t * 1.3 + i) * sl.R * 0.02; const w = a.w >= a.h ? sz : sz * a.w / a.h, h = a.w >= a.h ? sz * a.h / a.w : sz; g.save(); g.translate(sl.cx + s.x * sl.R, sl.cy + s.y * sl.R + bob); g.rotate(s.rot * 0.3 + Math.sin(t * 0.7 + i) * 0.06); g.shadowColor = "rgba(255,255,255,.8)"; g.shadowBlur = 8; g.drawImage(im, -w / 2, -h / 2, w, h); g.restore(); }); },
      debug() { return { ids: this.ids(), st: this.ids().map((id) => { const s = charmSt[id]; return s ? [+s.x.toFixed(3), +s.y.toFixed(3)] : null; }) }; },
    };

    // ================================================================ "✨ Turn Your Drawing Into..." (Free Draw)
    const turn = {
      cut: null, last: null,
      extract() {
        const paper = drw && drw.paper; if (!paper) return null;
        const W0 = paper.width, H0 = paper.height, d = paper.getContext("2d").getImageData(0, 0, W0, H0), px = d.data;
        let x0 = W0, y0 = H0, x1 = -1, y1 = -1;
        for (let y = 0; y < H0; y++) for (let x = 0; x < W0; x++) { const i = (y * W0 + x) * 4; const dist = 255 - Math.min(px[i], px[i + 1], px[i + 2]); const a = clamp((dist - 10) / 38, 0, 1); px[i + 3] = Math.round(a * px[i + 3]); if (px[i + 3] > 24) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; } }
        if (x1 < 0) return null;
        const pad = 8; x0 = Math.max(0, x0 - pad); y0 = Math.max(0, y0 - pad); x1 = Math.min(W0 - 1, x1 + pad); y1 = Math.min(H0 - 1, y1 + pad);
        const full = document.createElement("canvas"); full.width = W0; full.height = H0; full.getContext("2d").putImageData(d, 0, 0);
        const cw = x1 - x0 + 1, ch = y1 - y0 + 1, k = Math.min(1, 280 / Math.max(cw, ch)), ow = Math.max(8, Math.round(cw * k)), oh = Math.max(8, Math.round(ch * k));
        const out = document.createElement("canvas"); out.width = ow; out.height = oh; const og = out.getContext("2d"); og.imageSmoothingQuality = "high"; og.drawImage(full, x0, y0, cw, ch, 0, 0, ow, oh);
        return { url: out.toDataURL("image/png"), w: ow, h: oh };
      },
      open() {
        unlock(); const c = this.extract();
        if (!c) { say("🖍️ Draw something first, then tap ✨ Turn Into…"); AU.play("softpop", 0.3); return false; }
        this.cut = c; $("x6TurnImg").src = c.url; $("x6TurnBackdrop").hidden = false; $("x6TurnSheet").hidden = false; AU.play("chime", 0.5);
        try { $("x6TurnClose").focus({ preventScroll: true }); } catch (e) {}
        return true;
      },
      close() { $("x6TurnBackdrop").hidden = true; $("x6TurnSheet").hidden = true; },
      store(flag) { const c = this.cut; if (!c) return null; let a = art.find((x) => x.url === c.url); if (!a) { a = { id: uid(), url: c.url, w: c.w, h: c.h, ts: Date.now() }; art.push(a); } a[flag] = 1; saveArt(); return artById(a.id) ? a : null; },
      go(kind) {
        const flag = { squishy: "sq", clicky: "ck", charms: "cm", character: "ch" }[kind]; if (!flag) return null;
        const a = this.store(flag); this.close();
        if (!a) { say("Oops, storage is full. Try deleting old art! 💭"); return null; }
        if (kind === "squishy") { dsq.cur = a.id; nav.enterGame("drawsquish"); sparkle(dims().W / 2, dims().H / 2, 20); say("🍡 Your drawing is a squishy! Squeeze it!"); }
        else if (kind === "clicky") { clicky.st.cur = Object.assign(ckDefault(), { shape: "keycap", c1: "#ffffff", c2: "#ffd1f3", face: "none", charm: "none", art: a.id }); clicky.tab = "mine"; clicky.save(); nav.enterGame("clicky"); clicky.saveCur(); clicky.panel(); say("🐾 Your drawing is a Clicky! Saved to My Clickies!"); }
        else if (kind === "charms") { charms.add(a.id); nav.enterGame("slime"); say("🌌 Your drawing is floating in the slime! Poke it!"); }
        else if (kind === "character") { dream.addOutside("art", a.id); nav.enterGame("dreamroom"); say("🧸 Your character moved into the Dream Room!"); }
        AU.play("open", 0.6, 0); this.last = { kind, id: a.id }; return this.last;
      },
    };
    $("x6TurnClose").addEventListener("click", () => turn.close());
    $("x6TurnBackdrop").addEventListener("click", () => turn.close());
    for (const b of document.querySelectorAll(".x6-turngo")) b.addEventListener("click", () => { unlock(); turn.go(b.dataset.turn); });
    $("stuTurn").addEventListener("click", () => turn.open());
    { const sec = $("stuMoreDRW"); if (sec) { const h = el("h3", "stu-h", "✨ Turn Your Drawing Into…"); const w = el("div", "stu-wrap"); const b = btn("pill x6-turnmore", "✨ Turn Into… Squishy, Clicky, Slime Charms or Character", "Turn your drawing into a toy"); b.id = "stuTurnMore"; b.addEventListener("click", () => { STU.closeMore(); turn.open(); }); w.appendChild(b); sec.insertBefore(w, sec.firstChild); sec.insertBefore(h, w); } }

    // ================================================================ 16.7M-Color Studio
    const FAV_KEY = "squishyWorld.colorFavs.v1";
    const FAMILIES = [
      ["Reds & Corals", [["Cherry", "#d2042d"], ["Candy Apple", "#ff0800"], ["Scarlet", "#ff2400"], ["Ruby", "#c41e3a"], ["Coral", "#ff7f50"], ["Salmon", "#fa8072"], ["Watermelon", "#fc6c85"], ["Brick", "#b5483a"], ["Raspberry", "#e30b5c"]]],
      ["Pinks & Rose", [["Bubblegum", "#ffc1cc"], ["Cotton Candy", "#ffbcd9"], ["Hot Pink", "#ff69b4"], ["Flamingo", "#fc8eac"], ["Rose", "#e8799a"], ["Fuchsia", "#ff33cc"], ["Blush", "#de5d83"], ["Ballet Slipper", "#f8d6dd"], ["Raspberry Rose", "#b3446c"]]],
      ["Oranges & Peach", [["Tangerine", "#ff9408"], ["Pumpkin", "#ff7518"], ["Apricot", "#fbceb1"], ["Peach", "#ffcba4"], ["Mango", "#ffc324"], ["Cantaloupe", "#ffa62f"], ["Burnt Orange", "#cc5500"], ["Papaya Whip", "#ffefd5"], ["Persimmon", "#ec5800"]]],
      ["Yellows & Gold", [["Lemon", "#fff44f"], ["Sunshine", "#fffd37"], ["Butter", "#fff3a0"], ["Dandelion", "#f0e130"], ["Goldenrod", "#daa520"], ["Gold", "#ffd700"], ["Honey", "#f0b33b"], ["Banana", "#ffe135"], ["Mustard", "#e1ad01"]]],
      ["Greens & Sage", [["Lime", "#a7f432"], ["Grass", "#5cb85c"], ["Clover", "#3aa655"], ["Sage", "#9caf88"], ["Fern", "#4f7942"], ["Pistachio", "#93c572"], ["Avocado", "#568203"], ["Jungle", "#29ab87"], ["Emerald", "#50c878"]]],
      ["Teals & Mint", [["Mint", "#98ff98"], ["Seafoam", "#93e9be"], ["Aqua", "#00ffff"], ["Turquoise", "#40e0d0"], ["Teal", "#008080"], ["Lagoon", "#4cbcb7"], ["Tiffany", "#81d8d0"], ["Jade", "#00a86b"], ["Pool", "#6fe7dd"]]],
      ["Blues & Sky", [["Sky", "#87ceeb"], ["Baby Blue", "#a1caf1"], ["Cornflower", "#6495ed"], ["Denim", "#1560bd"], ["Royal Blue", "#4169e1"], ["Midnight Navy", "#1f2a6b"], ["Ocean", "#0077be"], ["Periwinkle", "#ccccff"], ["Ice", "#d6f1ff"]]],
      ["Purples & Lavender", [["Lavender", "#b57edc"], ["Lilac", "#c8a2c8"], ["Grape", "#6f2da8"], ["Violet", "#8f00ff"], ["Orchid", "#da70d6"], ["Plum", "#8e4585"], ["Amethyst", "#9966cc"], ["Mauve", "#e0b0ff"], ["Wisteria", "#c9a0dc"]]],
      ["Browns & Warm Neutrals", [["Chocolate", "#7b3f00"], ["Caramel", "#c68e17"], ["Cinnamon", "#d2691e"], ["Toffee", "#a0522d"], ["Sand", "#c2b280"], ["Latte", "#c8a27c"], ["Cream", "#fffdd0"], ["Mocha", "#8b5a2b"], ["Charcoal", "#36454f"], ["Snow", "#fffafa"], ["Ink Black", "#111111"]]],
      ["Pastels & Neons", [["Pastel Pink", "#ffd1dc"], ["Pastel Mint", "#c1f0d6"], ["Pastel Sky", "#c7e6ff"], ["Pastel Lilac", "#dcd0ff"], ["Pastel Lemon", "#fdfd96"], ["Neon Pink", "#ff10f0"], ["Neon Green", "#39ff14"], ["Neon Yellow", "#ffff33"], ["Neon Blue", "#1f51ff"], ["Neon Orange", "#ff5f1f"]]],
    ];
    const hsv2rgb = (h, s, v) => { const f = (n) => { const k = (n + h / 60) % 6; return v - v * s * Math.max(0, Math.min(k, 4 - k, 1)); }; return [f(5) * 255, f(3) * 255, f(1) * 255]; };
    const rgb2hsv = (r, g, b) => { r /= 255; g /= 255; b /= 255; const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn; let h = 0; if (d) { if (mx === r) h = ((g - b) / d) % 6; else if (mx === g) h = (b - r) / d + 2; else h = (r - g) / d + 4; h *= 60; if (h < 0) h += 360; } return [h, mx ? d / mx : 0, mx]; };
    const cs = {
      h: 330, s: 0.6, v: 1, fam: 0, dropping: false, favs: (() => { const v = LS.get(FAV_KEY, []); return Array.isArray(v) ? v.filter((x) => /^#[0-9a-f]{6}$/i.test(x)).slice(-24) : []; })(), lastDrop: null, built: false,
      hex() { const [r, g, b] = hsv2rgb(this.h, this.s, this.v); return toHex(r, g, b); },
      setHex(hex, from) { if (!/^#?[0-9a-fA-F]{6}$/.test(hex)) return false; hex = "#" + hex.replace("#", "").toLowerCase(); const [r, g, b] = hx(hex); const [h, s, v] = rgb2hsv(r, g, b); if (s > 0.01 && v > 0.01) this.h = h; this.s = s; this.v = v; this.apply(hex, from); return true; },
      apply(hex, from) { hex = hex || this.hex(); this.cur = hex; if (STU && STU.md && STU.md()) STU.setBase(hex); this.sync(from); },
      build() {
        if (this.built) return; this.built = true;
        const sv = $("x6CsSV"), hu = $("x6CsHue");
        const drag = (cv, fn) => { let pid = null; cv.addEventListener("pointerdown", (e) => { e.preventDefault(); unlock(); pid = e.pointerId; try { cv.setPointerCapture(pid); } catch (_) {} fn(e); }); cv.addEventListener("pointermove", (e) => { if (pid === e.pointerId) fn(e); }); const end = (e) => { if (pid === e.pointerId) { pid = null; AU.play("softpop", 0.25, 0.05); } }; cv.addEventListener("pointerup", end); cv.addEventListener("pointercancel", end); };
        drag(sv, (e) => { const r = sv.getBoundingClientRect(); this.s = clamp((e.clientX - r.left) / r.width, 0, 1); this.v = clamp(1 - (e.clientY - r.top) / r.height, 0, 1); this.apply(null, "sv"); });
        drag(hu, (e) => { const r = hu.getBoundingClientRect(); this.h = clamp((e.clientX - r.left) / r.width, 0, 0.9999) * 360; this.apply(null, "hue"); });
        $("x6CsHex").addEventListener("input", (e) => { const v = e.target.value.trim(); if (/^#?[0-9a-fA-F]{6}$/.test(v)) this.setHex(v, "hex"); });
        $("x6CsHex").addEventListener("change", (e) => { if (!this.setHex(e.target.value.trim(), "hex")) this.sync(); });
        for (const k of ["R", "G", "B"]) $("x6Cs" + k).addEventListener("input", () => { this.setHex(toHex(Number($("x6CsR").value), Number($("x6CsG").value), Number($("x6CsB").value)), "rgb"); });
        $("x6CsDrop").addEventListener("click", () => this.startDrop());
        $("x6CsFav").addEventListener("click", () => this.saveFav());
        $("x6CsClose").addEventListener("click", () => this.close());
        $("x6CsUse").addEventListener("click", () => { this.close(); AU.play("chime", 0.4); });
        $("x6CsBackdrop").addEventListener("click", () => this.close());
        const fams = $("x6CsFams");
        FAMILIES.forEach(([nm, list], i) => { const b = btn("wx-chip x6-cs-fam" + (i === this.fam ? " active" : ""), nm, nm + " shade family"); b.dataset.fam = String(i); b.style.setProperty("--c", list[Math.floor(list.length / 2)][1]); b.addEventListener("click", () => { this.fam = i; for (const o of fams.children) o.classList.toggle("active", o === b); this.renderShades(); AU.play("softpop", 0.25); }); fams.appendChild(b); });
        this.renderShades(); this.renderFavs();
      },
      renderShades() { const box = $("x6CsShades"); box.textContent = ""; for (const [nm, hex] of FAMILIES[this.fam][1]) { const b = btn("x6-cs-shade", "", nm + " " + hex); b.style.setProperty("--c", hex); b.dataset.c = hex; b.appendChild(el("span", "x6-cs-sw")); b.appendChild(el("span", "x6-cs-nm", nm)); b.addEventListener("click", () => { unlock(); this.setHex(hex, "named"); this.named = nm; AU.play("softpop", 0.3); }); box.appendChild(b); } },
      renderFavs() { const box = $("x6CsFavs"); box.textContent = ""; if (!this.favs.length) box.appendChild(el("span", "x6-cs-empty", "Tap ⭐ Save to keep your favorite colors here!")); for (const hex of this.favs.slice().reverse()) { const b = btn("wx-sw x6-cs-favsw", "", "Favorite " + hex); b.style.setProperty("--c", hex); b.dataset.c = hex; b.addEventListener("click", () => { unlock(); this.setHex(hex, "fav"); }); box.appendChild(b); } },
      saveFav() { const hex = this.hex(); this.favs = this.favs.filter((x) => x !== hex); this.favs.push(hex); while (this.favs.length > 24) this.favs.shift(); LS.set(FAV_KEY, this.favs); this.renderFavs(); AU.play("chime", 0.45); say("⭐ Saved " + hex + " to My Favorite Colors!"); },
      paint() {
        const sv = $("x6CsSV"), hu = $("x6CsHue"), d = Math.min(window.devicePixelRatio || 1, 2);
        for (const c of [sv, hu]) { const r = c.getBoundingClientRect(); const w = Math.max(10, Math.round(r.width * d)), h = Math.max(10, Math.round(r.height * d)); if (c.width !== w || c.height !== h) { c.width = w; c.height = h; } }
        let g = sv.getContext("2d"); const W = sv.width, H = sv.height; const [hr, hg, hb] = hsv2rgb(this.h, 1, 1);
        g.fillStyle = toHex(hr, hg, hb); g.fillRect(0, 0, W, H);
        let gr = g.createLinearGradient(0, 0, W, 0); gr.addColorStop(0, "rgba(255,255,255,1)"); gr.addColorStop(1, "rgba(255,255,255,0)"); g.fillStyle = gr; g.fillRect(0, 0, W, H);
        gr = g.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, "rgba(0,0,0,0)"); gr.addColorStop(1, "rgba(0,0,0,1)"); g.fillStyle = gr; g.fillRect(0, 0, W, H);
        const x = this.s * W, y = (1 - this.v) * H; g.lineWidth = 3 * d; g.strokeStyle = "#ffffff"; g.beginPath(); g.arc(x, y, 9 * d, 0, TAU); g.stroke(); g.lineWidth = 1.5 * d; g.strokeStyle = "rgba(0,0,0,.45)"; g.beginPath(); g.arc(x, y, 11 * d, 0, TAU); g.stroke();
        g = hu.getContext("2d"); const HW = hu.width, HH = hu.height; gr = g.createLinearGradient(0, 0, HW, 0); for (let i = 0; i <= 12; i++) { const [r, gg, b] = hsv2rgb(i * 30 % 360, 1, 1); gr.addColorStop(i / 12, toHex(r, gg, b)); } g.fillStyle = gr; rr(g, 0, 0, HW, HH, HH / 2); g.fill();
        const hx0 = this.h / 360 * HW; g.lineWidth = 3 * d; g.strokeStyle = "#ffffff"; g.beginPath(); g.arc(clamp(hx0, HH / 2, HW - HH / 2), HH / 2, HH / 2 - 2 * d, 0, TAU); g.stroke();
      },
      sync(from) {
        if (!this.built || $("x6ColorStudio").hidden) return; const hex = this.cur || this.hex(), [r, g, b] = hx(hex);
        $("x6CsPrev").style.background = hex; if (from !== "hex") $("x6CsHex").value = hex;
        for (const [k, v] of [["R", r], ["G", g], ["B", b]]) { if (from !== "rgb") $("x6Cs" + k).value = String(v); $("x6Cs" + k + "V").textContent = String(v); }
        for (const o of document.querySelectorAll(".x6-cs-shade")) o.classList.toggle("active", o.dataset.c === hex);
        this.paint();
      },
      open() { unlock(); this.build(); if (STU.closeWheel) STU.closeWheel(); const md = STU.md && STU.md(); const c = md ? String(md.stuColor()) : "#ff5fa8"; $("x6CsBackdrop").hidden = false; $("x6ColorStudio").hidden = false; $("stuWheelBtn").setAttribute("aria-expanded", "true"); if (!this.setHex(c, "open")) this.apply(); AU.play("softpop", 0.3); return true; },
      close() { $("x6CsBackdrop").hidden = true; $("x6ColorStudio").hidden = true; $("stuWheelBtn").setAttribute("aria-expanded", "false"); },
      isOpen() { return !$("x6ColorStudio").hidden; },
      startDrop() { this.close(); this.dropping = true; document.body.classList.add("x6-dropping"); say("🧪 Tap any color on your art to pick it!"); AU.play("softpop", 0.3); },
      dropAt(e) {
        if (!this.dropping) return false; this.dropping = false; document.body.classList.remove("x6-dropping");
        const c = $("game"), r = c.getBoundingClientRect(); const x = Math.round((e.clientX - r.left) * c.width / r.width), y = Math.round((e.clientY - r.top) * c.height / r.height);
        let hex = null; try { const d = c.getContext("2d").getImageData(clamp(x, 0, c.width - 1), clamp(y, 0, c.height - 1), 1, 1).data; hex = toHex(d[0], d[1], d[2]); } catch (err) {}
        this.lastDrop = hex; this.open(); if (hex) { this.setHex(hex, "drop"); say("🧪 Picked " + hex + "!"); AU.play("chime", 0.4); } return true;
      },
      debug() { return { open: this.isOpen(), hex: this.hex(), cur: this.cur, h: +this.h.toFixed(1), s: +this.s.toFixed(3), v: +this.v.toFixed(3), favs: this.favs.slice(), families: FAMILIES.length, named: FAMILIES.reduce((n, f) => n + f[1].length, 0), dropping: this.dropping, lastDrop: this.lastDrop, studio: STU.md && STU.md() ? String(STU.md().stuColor()) : null }; },
    };
    document.addEventListener("keydown", (e) => { if (e.key !== "Escape") return; if (cs.isOpen()) cs.close(); if (!$("x6TurnSheet").hidden) turn.close(); });

    // ================================================================ Apple Pencil pressure (pointerType === 'pen')
    const pen = {
      saved: null, last: null,
      down(e) {
        const isPen = e.pointerType === "pen"; // Apple Pencil: pressure drives brush width + opacity
        if (!isPen || !STU || !STU.on) return;
        const md = STU.md && STU.md(); if (!md) return;
        const p = clamp(e.pressure || 0.5, 0.05, 1), w0 = md.stuWidth(), op0 = STU.op;
        this.saved = { md, cw: md.cw, op: op0, pid: e.pointerId };
        md.cw = clamp(w0 * (0.35 + 1.3 * p), 1, 40); STU.op = clamp((STU.opv ? STU.opv() : 1) * (0.45 + 0.55 * p), 0.1, 1);
        this.last = { pressure: +p.toFixed(3), width: +md.cw.toFixed(2), baseWidth: w0, opacity: +STU.op.toFixed(3) };
      },
      up(e) { const s = this.saved; if (!s || (e && e.pointerId !== s.pid)) return; s.md.cw = s.cw; STU.op = s.op; this.saved = null; },
    };

    // ================================================================ mode router helpers
    let mode6 = "";
    const MODES = { dreamroom: dream, shop, mystery, clicky, drawsquish: dsq };
    for (const k in MODES) { const m = MODES[k], en = m.enter, lv = m.leave; m.enter = function () { mode6 = k; return en.call(this); }; m.leave = function () { if (mode6 === k) mode6 = ""; sparks.length = 0; floaters.length = 0; return lv.call(this); }; }
    return { modes: MODES, owns: (m) => !!MODES[m], dream, shop, mystery, clicky, dsq, charms, turn, cs, pen, econ, coll, feel, audio: AU, art: () => art.slice(), COLL, FAMILIES };
  };
})();
