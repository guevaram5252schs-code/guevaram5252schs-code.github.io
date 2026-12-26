/* Melody's World xmas5: Wax & Crunch Studio (Wax-Dip & Crack, Nano-Tape Balloon, Iceberg Slime) + Sticker Book Scenes.
   100% on-device canvas toys: no camera, no photos, no network, no speech. Every sound is synthesized with Web Audio and
   routed through a per-toy gain into Sound.master, which feeds the H.870 master limiter. Animations never flash (<=3/sec). */
(function () {
  "use strict";
  window.MelodyX5 = function (api) {
    const { Sound, $, clamp, TAU, unlock, dims } = api;
    const say = (msg) => { const h = $("hint"); if (!h) return; h.textContent = msg; h.classList.remove("hide"); clearTimeout(say.t); say.t = setTimeout(() => h.classList.add("hide"), 2600); };
    const calmMQ = window.matchMedia ? window.matchMedia("(prefers-reduced-motion: reduce)") : null;
    const calm = () => !!(calmMQ && calmMQ.matches);
    const lerp = (a, b, t) => a + (b - a) * t;
    const hx = (h) => { h = h.replace("#", ""); return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)]; };
    const rgba = (h, a) => { const c = hx(h); return "rgba(" + c[0] + "," + c[1] + "," + c[2] + "," + a + ")"; };
    const mix = (h1, h2, t) => { const a = hx(h1), b = hx(h2); let o = "#"; for (let i = 0; i < 3; i++) { const v = Math.round(a[i] + (b[i] - a[i]) * t).toString(16); o += v.length < 2 ? "0" + v : v; } return o; };
    const rng = (seed) => { let t = seed >>> 0; return () => { t = (t + 0x6D2B79F5) >>> 0; let r = Math.imul(t ^ (t >>> 15), 1 | t); r ^= r + Math.imul(r ^ (r >>> 7), 61 | r); return ((r ^ (r >>> 14)) >>> 0) / 4294967296; }; };
    const mkCanvas = (w, h) => { const c = document.createElement("canvas"); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c; };
    const btn = (cls, txt, label) => { const b = document.createElement("button"); b.type = "button"; b.className = cls; b.textContent = txt; if (label) b.setAttribute("aria-label", label); return b; };
    const DPR = () => Math.min(window.devicePixelRatio || 1, 3);

    // ================================================================ ASMR synth (always -> bus -> Sound.master -> limiter)
    const FEEL_KEY = "squishyWorld.waxFeel.v1";
    const feel = { firm: 50, rebound: 50, stretch: 50, vol: 80 };
    try { const v = JSON.parse(localStorage.getItem(FEEL_KEY) || "null"); if (v) for (const k in feel) if (isFinite(v[k])) feel[k] = clamp(Number(v[k]), 0, 100); } catch (e) {}
    const AU = {
      bus: null, nb: null, plays: 0, last: "", lastAt: {},
      ac() {
        if (!Sound.enabled) return null;
        Sound.init(); const ac = Sound.ac; if (!ac || !Sound.master) return null;
        if (!this.bus || this.bus.context !== ac) { this.bus = ac.createGain(); this.bus.connect(Sound.master); }
        this.bus.gain.setTargetAtTime(feel.vol / 100, ac.currentTime, 0.02);
        return ac;
      },
      noise(ac) {
        if (this.nb && this.nb.sampleRate === ac.sampleRate) return this.nb;
        const len = Math.floor(ac.sampleRate * 1.2); this.nb = ac.createBuffer(1, len, ac.sampleRate);
        const d = this.nb.getChannelData(0); for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1; return this.nb;
      },
      grain(ac, t, type, f, q, dur, peak) {
        const s = ac.createBufferSource(); s.buffer = this.noise(ac);
        const fl = ac.createBiquadFilter(); fl.type = type; fl.frequency.setValueAtTime(f, t); fl.Q.value = q;
        const g = ac.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t + 0.003); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
        s.connect(fl); fl.connect(g); g.connect(this.bus); s.start(t, Math.random() * 0.9); s.stop(t + dur + 0.03);
      },
      sweep(ac, t, f0, f1, q, dur, peak) {
        const s = ac.createBufferSource(); s.buffer = this.noise(ac);
        const fl = ac.createBiquadFilter(); fl.type = "bandpass"; fl.frequency.setValueAtTime(f0, t); fl.frequency.exponentialRampToValueAtTime(f1, t + dur); fl.Q.value = q;
        const g = ac.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + dur * 0.25); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
        s.connect(fl); fl.connect(g); g.connect(this.bus); s.start(t, Math.random() * 0.5); s.stop(t + dur + 0.03);
      },
      tone(ac, t, type, f0, f1, dur, peak) {
        const o = ac.createOscillator(), g = ac.createGain(); o.type = type; o.frequency.setValueAtTime(f0, t); if (f1) o.frequency.exponentialRampToValueAtTime(f1, t + dur);
        g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
        o.connect(g); g.connect(this.bus); o.start(t); o.stop(t + dur + 0.05);
      },
      play(kind, k, gap) {
        const ac = this.ac(); if (!ac) return;
        const now = ac.currentTime; if (this.lastAt[kind] && now - this.lastAt[kind] < (gap || 0.05)) return; this.lastAt[kind] = now;
        const t = now + 0.008; k = k || 1;
        if (kind === "crunch") { // layered wax crunch: dense bright grains + a soft low thump
          const n = Math.round(7 + 7 * Math.min(2, k));
          for (let i = 0; i < n; i++) this.grain(ac, t + Math.random() * 0.13 * Math.min(1.6, k), i % 3 ? "highpass" : "bandpass", 2200 + Math.random() * 5200, 0.9 + Math.random() * 2, 0.012 + Math.random() * 0.03, 0.16 + Math.random() * 0.2);
          this.tone(ac, t, "sine", 170, 90, 0.09, 0.12); this.grain(ac, t, "lowpass", 600, 0.7, 0.07, 0.12);
        } else if (kind === "crackle") {
          for (let i = 0; i < 6; i++) this.grain(ac, t + i * 0.018 + Math.random() * 0.02, "highpass", 3000 + Math.random() * 4000, 1.2, 0.01 + Math.random() * 0.02, 0.12 + Math.random() * 0.14);
        } else if (kind === "crinkle") { // nano-tape plastic crinkle
          for (let i = 0; i < 14; i++) this.grain(ac, t + Math.random() * 0.22, "bandpass", 3500 + Math.random() * 5000, 3 + Math.random() * 4, 0.006 + Math.random() * 0.014, 0.1 + Math.random() * 0.14);
          this.grain(ac, t, "bandpass", 900, 1, 0.06, 0.06);
        } else if (kind === "peel") { // sticky tape peel-back
          this.sweep(ac, t, 700, 3200, 2.4, 0.32, 0.2);
          for (let i = 0; i < 9; i++) this.grain(ac, t + 0.02 + i * 0.03 + Math.random() * 0.01, "bandpass", 1800 + i * 300, 5, 0.008, 0.1);
          this.tone(ac, t + 0.3, "sine", 420, 620, 0.12, 0.08);
        } else if (kind === "squish") {
          this.grain(ac, t, "lowpass", 420 * k, 1.2, 0.22, 0.2); this.tone(ac, t, "sine", 190 * k, 95 * k, 0.24, 0.12);
          this.grain(ac, t + 0.05, "bandpass", 900 * k, 3, 0.1, 0.06);
        } else if (kind === "ooze") {
          this.tone(ac, t, "sine", 240 * k, 120 * k, 0.32, 0.1); this.grain(ac, t, "lowpass", 520, 2, 0.3, 0.14); this.tone(ac, t + 0.12, "sine", 330 * k, 210 * k, 0.18, 0.05);
        } else if (kind === "dip") {
          this.tone(ac, t, "sine", 320, 140, 0.3, 0.16); this.grain(ac, t, "lowpass", 500, 2, 0.4, 0.12); this.tone(ac, t + 0.18, "sine", 520, 300, 0.12, 0.07);
        } else if (kind === "pop") {
          this.tone(ac, t, "sine", 560 * k, 1180 * k, 0.12, 0.2); this.grain(ac, t, "highpass", 3000, 1, 0.02, 0.1);
        } else if (kind === "chime") {
          this.tone(ac, t, "sine", 1046, 0, 0.6, 0.14); this.tone(ac, t + 0.11, "sine", 1318, 0, 0.6, 0.11); this.tone(ac, t + 0.22, "sine", 1568, 0, 0.7, 0.1);
        } else if (kind === "boop") { this.tone(ac, t, "sine", 400, 300, 0.12, 0.1); }
        this.plays++; this.last = kind;
      },
    };

    // ================================================================ Wax & Crunch Studio
    const WAX = [["pink", "Strawberry Pink", "#ff8fc0"], ["mint", "Matcha Mint", "#94dcac"], ["lav", "Lavender", "#c4a6ff"], ["butter", "Butter Yellow", "#ffe07a"], ["sky", "Sky Blue", "#8fd0ff"], ["galaxy", "Galaxy Purple", "#7d52d8"]];
    const WAXC = Object.fromEntries(WAX.map((w) => [w[0], w[2]]));
    const SHAPES = [["bear", "🐻", "Bear", "#f3c08f"], ["cat", "🐱", "Cat", "#ffcfe4"], ["heart", "💖", "Heart", "#ff86b4"], ["star", "⭐", "Star", "#ffe07a"], ["donut", "🍩", "Donut", "#f2b27c"]];
    const TAPE = [["pink", "💗 Sparkle Pink", ["#ffd1ea", "#ff9fd2", "#ffe9f6"], ["#ffffff", "#ff7fc0", "#ffd36b"]], ["ocean", "🌊 Ocean Blue", ["#c9ecff", "#8fd0ff", "#d8fff4"], ["#ffffff", "#4fb6ff", "#7ff0d8"]],
      ["rainbow", "🌈 Rainbow Glitter", ["#ffd1ea", "#fff2a8", "#c9f2ff", "#e0ccff"], ["#ff6fa8", "#ffd23f", "#4fd1ff", "#9b6bff", "#5fe08a"]], ["peach", "🍑 Peach Beads", ["#ffe0cc", "#ffc3a0", "#fff1e6"], ["#ffffff", "#ff9f7a", "#ffd9a8"]]];
    const ICE = [["blue", "💙 Blue Raspberry", "#4fc3ff", "#8f7bff"], ["berry", "🍓 Strawberry", "#ff6fa8", "#ffb36b"], ["galaxy", "🌌 Galaxy", "#7b5cff", "#ff6fd8"], ["mint", "🍃 Mint", "#4fe0b5", "#6fb8ff"], ["lemon", "🍋 Lemon", "#ffd84d", "#ff9f5a"]];
    const WAXSUBS = [["wax", "🕯️", "Wax Dip"], ["tape", "🫧", "Nano-Tape"], ["ice", "🧊", "Iceberg"]];
    const WAX_KEY = "squishyWorld.waxCrunch.v1";

    function shapePath(id, R) {
      const p = new Path2D();
      if (id === "bear") { p.arc(0, R * 0.1, R * 0.8, 0, TAU); p.moveTo(-R * 0.55 + R * 0.3, -R * 0.58); p.arc(-R * 0.55, -R * 0.58, R * 0.3, 0, TAU); p.moveTo(R * 0.55 + R * 0.3, -R * 0.58); p.arc(R * 0.55, -R * 0.58, R * 0.3, 0, TAU); }
      else if (id === "cat") { p.arc(0, R * 0.12, R * 0.82, 0, TAU); p.moveTo(-R * 0.78, -R * 0.2); p.lineTo(-R * 0.62, -R * 0.95); p.lineTo(-R * 0.16, -R * 0.62); p.closePath(); p.moveTo(R * 0.78, -R * 0.2); p.lineTo(R * 0.62, -R * 0.95); p.lineTo(R * 0.16, -R * 0.62); p.closePath(); }
      else if (id === "heart") { p.moveTo(0, R * 0.92); p.bezierCurveTo(-R * 1.35, R * 0.05, -R * 0.75, -R * 1.05, 0, -R * 0.42); p.bezierCurveTo(R * 0.75, -R * 1.05, R * 1.35, R * 0.05, 0, R * 0.92); p.closePath(); }
      else if (id === "star") { for (let i = 0; i <= 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? R * 0.5 : R * 0.98; const x = Math.cos(a) * r, y = Math.sin(a) * r + R * 0.06; if (!i) p.moveTo(x, y); else { const pa = -Math.PI / 2 + (i - 0.5) * Math.PI / 5, pr = (i % 2 ? R * 0.98 : R * 0.5) * 0.78 + R * 0.12; p.quadraticCurveTo(Math.cos(pa) * pr, Math.sin(pa) * pr + R * 0.06, x, y); } } p.closePath(); }
      else { p.arc(0, 0, R * 0.9, 0, TAU); p.moveTo(R * 0.32, 0); p.arc(0, 0, R * 0.32, 0, TAU, true); }
      return p;
    }
    const ruleOf = (id) => (id === "donut" ? "evenodd" : "nonzero");

    const wax = {
      built: false, sub: "wax", shape: "bear", wcol: "pink", layers: [], pieces: [], shards: [], cx: 0, cy: 0, R: 100, t: 0,
      sq: { sx: 1, sy: 1, vx: 0, vy: 0, ox: 0, oy: 0, vox: 0, voy: 0, dent: 0, dv: 0, dx: 0, dy: 0 }, ptr: null, ptrs: new Map(), dip: null, drips: [], cracks: 0, revealed: false,
      tape: { fill: "pink", parts: [], dent: 0, dv: 0, px: 0, py: 0, sx: 1, sy: 1, vx: 0, vy: 0, ox: 0, oy: 0, vox: 0, voy: 0, creases: [], squishes: 0, peels: 0 },
      ice: { col: "blue", shimmer: true, crust: null, cw: 0, ch: 0, k: 1, flakes: [], ripples: [], holes: 0, broken: 0, bx: 0, by: 0, rx: 0, ry: 0, oozes: 0 },
      hc: null,
      load() { try { const v = JSON.parse(localStorage.getItem(WAX_KEY) || "null"); if (!v) return; if (WAXSUBS.some((s) => s[0] === v.sub)) this.sub = v.sub; if (SHAPES.some((s) => s[0] === v.shape)) this.shape = v.shape; if (WAXC[v.wcol]) this.wcol = v.wcol; if (TAPE.some((s) => s[0] === v.tape)) this.tape.fill = v.tape; if (ICE.some((s) => s[0] === v.ice)) this.ice.col = v.ice; if (typeof v.shimmer === "boolean") this.ice.shimmer = v.shimmer; } catch (e) {} },
      save() { try { localStorage.setItem(WAX_KEY, JSON.stringify({ v: 1, sub: this.sub, shape: this.shape, wcol: this.wcol, tape: this.tape.fill, ice: this.ice.col, shimmer: this.ice.shimmer })); } catch (e) {} },
      saveFeel() { try { localStorage.setItem(FEEL_KEY, JSON.stringify(feel)); } catch (e) {} },
      init() {
        if (this.built) return; this.built = true; this.load();
        const subs = $("waxSubs");
        for (const [id, em, nm] of WAXSUBS) { const b = btn("wx-sub", "", nm); b.dataset.sub = id; b.innerHTML = '<span class="wx-subem" aria-hidden="true">' + em + '</span><span class="wx-sublbl">' + nm + "</span>"; b.addEventListener("click", () => { unlock(); this.setSub(id); AU.play("boop"); }); subs.appendChild(b); }
        $("waxFeelBtn").addEventListener("click", () => { unlock(); const d = $("waxFeel"), open = d.hidden; d.hidden = !open; $("waxFeelBtn").setAttribute("aria-expanded", open ? "true" : "false"); $("waxFeelBtn").classList.toggle("active", open); AU.play("boop"); api.relayout(); });
        for (const k of ["firm", "rebound", "stretch", "vol"]) {
          const inp = $("wxF_" + k); inp.value = String(feel[k]);
          const upd = () => { feel[k] = clamp(Number(inp.value), 0, 100); $("wxV_" + k).textContent = k === "vol" ? feel[k] + "%" : String(feel[k]); if (k === "vol" && AU.bus && Sound.ac) AU.bus.gain.setTargetAtTime(feel.vol / 100, Sound.ac.currentTime, 0.02); this.saveFeel(); };
          inp.addEventListener("input", upd); inp.addEventListener("change", () => { unlock(); if (k === "vol") AU.play("crackle"); }); upd();
        }
        this.renderOpts();
      },
      renderOpts() {
        const box = $("waxOpts"); if (!box) return; box.textContent = "";
        const add = (el) => { box.appendChild(el); return el; };
        if (this.sub === "wax") {
          for (const [id, em, nm] of SHAPES) { const b = add(btn("wx-chip wx-shape", em, nm + " squishy")); b.dataset.shape = id; b.title = nm; b.addEventListener("click", () => { unlock(); this.setShape(id); }); }
          add(Object.assign(document.createElement("span"), { className: "wx-sep" }));
          for (const [id, nm, hex] of WAX) { const b = add(btn("wx-sw", "", nm + " wax")); b.dataset.wcol = id; b.style.setProperty("--c", hex); b.title = nm; b.addEventListener("click", () => { unlock(); this.wcol = id; this.save(); this.refreshUI(); AU.play("boop"); }); }
          const d = add(btn("wx-chip wx-dip", "🕯️ Dip!", "Dip into wax")); d.id = "waxDipBtn"; d.addEventListener("click", () => { unlock(); this.startDip(); });
          const c = add(Object.assign(document.createElement("span"), { className: "wx-count", id: "waxCount" })); c.setAttribute("aria-live", "polite");
          const n = add(btn("wx-chip wx-new", "🔄 New", "New squishy")); n.addEventListener("click", () => { unlock(); this.resetWax(); AU.play("boop"); });
        } else if (this.sub === "tape") {
          for (const [id, nm] of TAPE) { const b = add(btn("wx-chip wx-tape", nm, nm + " fill")); b.dataset.tape = id; b.addEventListener("click", () => { unlock(); this.tape.fill = id; this.seedTape(); this.save(); this.refreshUI(); AU.play("crinkle"); }); }
        } else {
          for (const [id, nm, a] of ICE) { const b = add(btn("wx-chip wx-ice", nm, nm + " slime")); b.dataset.ice = id; b.style.setProperty("--c", a); b.addEventListener("click", () => { unlock(); this.ice.col = id; this.save(); this.refreshUI(); AU.play("ooze"); }); }
          const s = add(btn("wx-chip wx-shim", "✨ Shimmer", "Shimmer on or off")); s.id = "waxShimBtn"; s.addEventListener("click", () => { unlock(); this.ice.shimmer = !this.ice.shimmer; this.save(); this.refreshUI(); AU.play("boop"); });
          const r = add(btn("wx-chip wx-new", "🧊 New Crust", "New crust")); r.id = "waxNewCrust"; r.addEventListener("click", () => { unlock(); this.newCrust(); AU.play("crackle"); say("Fresh puffy crust! Poke through it 🧊"); });
        }
        this.refreshUI();
      },
      refreshUI() {
        for (const b of document.querySelectorAll(".wx-sub")) { const on = b.dataset.sub === this.sub; b.classList.toggle("active", on); b.setAttribute("aria-pressed", on ? "true" : "false"); }
        const tog = (sel, key, val) => { for (const b of document.querySelectorAll(sel)) { const on = b.dataset[key] === val; b.classList.toggle("active", on); b.setAttribute("aria-pressed", on ? "true" : "false"); } };
        tog(".wx-shape", "shape", this.shape); tog(".wx-sw", "wcol", this.wcol); tog(".wx-tape", "tape", this.tape.fill); tog(".wx-ice", "ice", this.ice.col);
        const c = $("waxCount"); if (c) c.textContent = "Wax " + this.layers.length + "/5";
        const d = $("waxDipBtn"); if (d) d.disabled = this.layers.length >= 5 || !!this.dip;
        const s = $("waxShimBtn"); if (s) { s.classList.toggle("active", this.ice.shimmer); s.setAttribute("aria-pressed", this.ice.shimmer ? "true" : "false"); }
      },
      setSub(id) { if (!WAXSUBS.some((s) => s[0] === id)) return; this.sub = id; this.ptr = null; this.ptrs.clear(); this.save(); this.renderOpts(); this.resize(); const m = { wax: "Pick a squishy, dip it in wax, then crunch the shell! 🕯️", tape: "Press & squish the nano-tape balloon! 🫧", ice: "Poke through the crunchy crust! 🧊" }; say(m[id]); },
      setShape(id) { this.shape = id; this.save(); this.resetWax(); AU.play("squish", 1.1); },
      resetWax() { this.layers = []; this.pieces = []; this.shards = []; this.drips = []; this.dip = null; this.revealed = false; this.refreshUI(); },
      // ---- geometry
      resize() {
        const { W, H } = dims();
        if (this.sub === "wax") { this.R = clamp(Math.min(W * 0.27, H * 0.24), 54, 190); this.cx = W / 2; this.cy = H * 0.4; this.potW = Math.min(W * 0.78, this.R * 3.2); this.potH = this.R * 0.62; this.potY = H - this.potH * 0.55 - 10; if (this.layers.length && !this.pieces.length) this.buildPieces(); else if (this.pieces.length) this.buildPieces(true); }
        else if (this.sub === "tape") { this.R = clamp(Math.min(W * 0.34, H * 0.3), 70, 240); this.cx = W / 2; this.cy = H * 0.48; if (!this.tape.parts.length) this.seedTape(); }
        else { const ic = this.ice; ic.rx = clamp(Math.min(W * 0.42, H * 0.4), 90, 300); ic.ry = ic.rx * 0.72; ic.bx = W / 2; ic.by = H * 0.5; this.ensureCrust(); }
      },
      buildPieces(keep) {
        const R = this.R, cell = R * 0.3, r = rng(7 + this.layers.length * 13 + SHAPES.findIndex((s) => s[0] === this.shape) * 101), pts = [];
        const N = Math.ceil(2.9 * R / cell) + 1, x0 = -1.45 * R, y0 = -1.45 * R;
        for (let j = 0; j <= N; j++) { pts.push([]); for (let i = 0; i <= N; i++) { const edge = i === 0 || j === 0 || i === N || j === N; pts[j].push([x0 + i * cell + (edge ? 0 : (r() - 0.5) * cell * 0.7), y0 + j * cell + (edge ? 0 : (r() - 0.5) * cell * 0.7)]); } }
        const old = keep ? this.pieces : null, out = [];
        if (!this.hc) this.hc = mkCanvas(4, 4).getContext("2d");
        const sp = shapePath(this.shape, R * (1 + this.thick() / R)), rule = ruleOf(this.shape);
        for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
          const a = pts[j][i], b = pts[j][i + 1], c = pts[j + 1][i + 1], d = pts[j + 1][i];
          for (const tri of (((i + j) & 1) ? [[a, b, c], [a, c, d]] : [[a, b, d], [b, c, d]])) {
            const mx = (tri[0][0] + tri[1][0] + tri[2][0]) / 3, my = (tri[0][1] + tri[1][1] + tri[2][1]) / 3;
            let inside = this.hc.isPointInPath(sp, mx, my, rule);
            if (!inside) for (const q of tri) if (this.hc.isPointInPath(sp, q[0] * 0.92 + mx * 0.08, q[1] * 0.92 + my * 0.08, rule)) { inside = true; break; }
            if (inside) out.push({ v: tri, mx, my, hp: 2, cracked: 0, gone: false, seed: (r() * 1e6) | 0 });
          }
        }
        if (old && old.length === out.length) out.forEach((p, k) => { p.hp = old[k].hp; p.cracked = old[k].cracked; p.gone = old[k].gone; });
        this.pieces = out;
      },
      thick() { return this.R * 0.028 * this.layers.length; },
      // ---- dipping
      startDip() {
        if (this.dip) return;
        if (this.layers.length >= 5) { say("5/5 wax layers! Now crunch the shell! 💥"); AU.play("boop"); return; }
        this.dip = { t: 0, col: this.wcol, added: false }; this.revealed = false; this.refreshUI();
      },
      addLayer(col) {
        this.layers.push(col); this.shards = []; this.buildPieces(false);
        AU.play("dip"); this.refreshUI();
        const r = Math.random; for (let i = 0; i < 6; i++) this.drips.push({ x: (r() - 0.5) * this.R * 1.2, y: this.R * 0.6, vy: 20 + r() * 40, r: 3 + r() * 4, c: WAXC[col], life: 1.4 + r() * 0.6 });
        say("Wax layer " + this.layers.length + "/5! " + (this.layers.length >= 2 ? "Tap, rub or pinch to crunch! 💥" : "Dip again for a thicker shell ✨"));
      },
      // ---- deformation transform shared by core + shell
      xf(c) { const q = this.sq, dy = this.dip ? this.dipY() : 0; c.translate(this.cx + q.ox, this.cy + q.oy + dy); c.scale(q.sx, q.sy); },
      dipY() { const t = this.dip.t, D = 1.5, u = clamp(t / D, 0, 1), down = u < 0.45 ? u / 0.45 : u < 0.6 ? 1 : 1 - (u - 0.6) / 0.4, e = down * down * (3 - 2 * down); return e * (this.potY - this.cy - this.R * 0.25); },
      toLocal(x, y) { const q = this.sq, dy = this.dip ? this.dipY() : 0; return [(x - this.cx - q.ox) / q.sx, (y - this.cy - q.oy - dy) / q.sy]; },
      onShape(lx, ly, pad) { if (!this.hc) this.hc = mkCanvas(4, 4).getContext("2d"); return this.hc.isPointInPath(shapePath(this.shape, this.R * (1 + this.thick() / this.R) + (pad || 0)), lx, ly, ruleOf(this.shape)); },
      crackAt(lx, ly, force) {
        const R = this.R, rad = R * (0.16 + 0.14 * feel.firm / 100) * (force > 1.6 ? 1.6 : 1), f = (1 + feel.firm / 100) * (force || 1);
        let hit = 0, broke = 0;
        for (const p of this.pieces) {
          if (p.gone) continue; const d = Math.hypot(p.mx - lx, p.my - ly); if (d > rad) continue;
          hit++; p.hp -= f * (d < rad * 0.5 ? 1 : 0.6); p.cracked = Math.min(3, p.cracked + 1);
          if (p.hp <= 0) { p.gone = true; broke++; this.spawnShard(p, lx, ly); }
        }
        if (hit) { this.cracks++; AU.play(broke ? "crunch" : "crackle", clamp(broke / 3, 0.5, 2), broke ? 0.06 : 0.04); this.kick(0.05 + 0.02 * broke); }
        const left = this.pieces.filter((p) => !p.gone).length;
        if (this.pieces.length && !this.revealed && left / this.pieces.length < 0.12) {
          this.revealed = true; for (const p of this.pieces) if (!p.gone) { p.gone = true; this.spawnShard(p, lx, ly); }
          AU.play("crunch", 2, 0.01); setTimeout(() => AU.play("chime"), 260); say("Glossy squishy revealed! ✨ Dip it again or squish it!");
          this.layers = []; this.refreshUI();
        }
        return hit;
      },
      spawnShard(p, lx, ly) {
        if (this.shards.length > 160) this.shards.shift();
        const r = rng(p.seed), dx = p.mx - lx, dy = p.my - ly, d = Math.max(6, Math.hypot(dx, dy)), sp = 90 + r() * 160;
        this.shards.push({ v: p.v.map((q) => [q[0] - p.mx, q[1] - p.my]), x: p.mx, y: p.my, vx: dx / d * sp + (r() - 0.5) * 60, vy: dy / d * sp * 0.6 - 120 - r() * 120, rot: 0, vr: (r() - 0.5) * 9, life: 1.6 + r() * 0.6, cols: this.layers.map((k) => WAXC[k]) });
      },
      kick(a) { const q = this.sq, m = calm() ? 0.4 : 1; q.vy -= a * 30 * m; q.vx += a * 18 * m; },
      // ---- pointers
      down(id, x, y) {
        this.ptrs.set(id, [x, y]);
        if (this.sub === "tape") return this.tapeDown(id, x, y);
        if (this.sub === "ice") return this.iceDown(id, x, y);
        if (this.dip) return;
        if (Math.abs(y - this.potY) < this.potH * 0.7 && Math.abs(x - this.cx) < this.potW / 2 && y > this.cy + this.R) { this.startDip(); return; }
        const [lx, ly] = this.toLocal(x, y);
        if (this.ptrs.size >= 2 && this.layers.length) { const pts = [...this.ptrs.values()], mx = (pts[0][0] + pts[1][0]) / 2, my = (pts[0][1] + pts[1][1]) / 2, l = this.toLocal(mx, my); this.crackAt(l[0], l[1], 2); this.pinchSq(); return; }
        if (!this.onShape(lx, ly, 8)) return;
        this.ptr = { id, sx: x, sy: y, lx, ly, last: [x, y], moved: 0 };
        const shellHere = this.layers.length && this.pieces.some((p) => !p.gone && Math.hypot(p.mx - lx, p.my - ly) < this.R * 0.2);
        if (shellHere) this.crackAt(lx, ly, 1);
        else { this.pressCore(lx, ly); }
      },
      pinchSq() { const q = this.sq; q.vx -= 2.2; q.vy += 1.2; },
      pressCore(lx, ly) { const q = this.sq; q.dx = lx; q.dy = ly; q.dv += 6 + 6 * (1 - feel.firm / 100); q.vy -= 1.2 + 2.2 * (1 - feel.firm / 100); q.vx += 0.8 + 1.4 * (1 - feel.firm / 100); AU.play("squish", 0.9 + feel.firm / 250, 0.12); },
      move(id, x, y) {
        if (this.ptrs.has(id)) this.ptrs.set(id, [x, y]);
        if (this.sub === "tape") return this.tapeMove(id, x, y);
        if (this.sub === "ice") return this.iceMove(id, x, y);
        const p = this.ptr; if (!p || p.id !== id || this.dip) return;
        const d = Math.hypot(x - p.last[0], y - p.last[1]); if (d < 9) return;
        p.moved += d; p.last = [x, y];
        const [lx, ly] = this.toLocal(x, y);
        if (this.layers.length && this.pieces.some((q) => !q.gone)) { if (this.onShape(lx, ly, 6)) this.crackAt(lx, ly, 0.75); }
        else { const s = feel.stretch / 100, q = this.sq; q.vox += (x - p.sx) * s * 0.9; q.voy += (y - p.sy) * s * 0.9; }
      },
      up(id) {
        this.ptrs.delete(id);
        if (this.sub === "tape") return this.tapeUp(id);
        if (this.sub === "ice") return this.iceUp(id);
        if (this.ptr && this.ptr.id === id) this.ptr = null;
      },
      leave() { this.ptr = null; this.ptrs.clear(); this.tape.press = null; this.ice.press = null; },
      enter() { this.init(); this.resize(); this.refreshUI(); },
      // ---- physics
      spring(o, kx, ky, kv, dt) { // generic damped spring toward 1 / 0
        const k = 40 + 260 * (feel.rebound / 100), damp = 2 * Math.sqrt(k) * (calm() ? 0.95 : 0.32);
        o[kv[0]] += ((1 - o[kx]) * k - o[kv[0]] * damp) * dt; o[kx] += o[kv[0]] * dt;
        o[kv[1]] += ((1 - o[ky]) * k - o[kv[1]] * damp) * dt; o[ky] += o[kv[1]] * dt;
      },
      update(dt) {
        this.t += dt; const q = this.sq;
        this.spring(q, "sx", "sy", ["vx", "vy"], dt); q.sx = clamp(q.sx, 0.7, 1.35); q.sy = clamp(q.sy, 0.65, 1.35);
        const k = 40 + 260 * (feel.rebound / 100), dmp = 2 * Math.sqrt(k) * 0.4;
        q.vox += (-q.ox * k - q.vox * dmp) * dt; q.ox += q.vox * dt; q.voy += (-q.oy * k - q.voy * dmp) * dt; q.oy += q.voy * dt;
        const lim = this.R * 0.45 * (0.3 + feel.stretch / 100); q.ox = clamp(q.ox, -lim, lim); q.oy = clamp(q.oy, -lim, lim);
        q.dv += (-q.dent * k * 0.6 - q.dv * dmp) * dt; q.dent = clamp(q.dent + q.dv * dt, 0, 1.4);
        if (this.dip) { this.dip.t += dt; if (!this.dip.added && this.dip.t > 0.7) { this.dip.added = true; this.addLayer(this.dip.col); } if (this.dip.t > 1.5) { this.dip = null; this.refreshUI(); } }
        const { H } = dims();
        for (const s of this.shards) { s.vy += 620 * dt; s.x += s.vx * dt; s.y += s.vy * dt; s.rot += s.vr * dt; s.life -= dt; }
        this.shards = this.shards.filter((s) => s.life > 0 && this.cy + s.y < H + 60);
        for (const d of this.drips) { d.vy += 300 * dt; d.y += d.vy * dt; d.life -= dt; } this.drips = this.drips.filter((d) => d.life > 0);
        this.tapeUpdate(dt); this.iceUpdate(dt);
      },
      // ---- drawing
      draw(c) {
        const { W, H } = dims();
        if (this.sub === "tape") return this.tapeDraw(c, W, H);
        if (this.sub === "ice") return this.iceDraw(c, W, H);
        const bg = c.createLinearGradient(0, 0, 0, H); bg.addColorStop(0, "#fff4fb"); bg.addColorStop(1, "#f3e8ff"); c.fillStyle = bg; c.fillRect(0, 0, W, H);
        this.drawPotBack(c);
        const shape = SHAPES.find((s) => s[0] === this.shape) || SHAPES[0], R = this.R, rule = ruleOf(this.shape), q = this.sq;
        c.save(); c.globalAlpha = 0.18; c.fillStyle = "#6a3f78"; c.beginPath(); c.ellipse(this.cx, this.cy + R * 1.0, R * 0.9 * q.sx, R * 0.12, 0, 0, TAU); c.fill(); c.restore();
        c.save(); this.xf(c);
        const core = shapePath(this.shape, R);
        const g = c.createRadialGradient(-R * 0.35, -R * 0.4, R * 0.1, 0, 0, R * 1.1); g.addColorStop(0, mix(shape[3], "#ffffff", 0.55)); g.addColorStop(0.55, shape[3]); g.addColorStop(1, mix(shape[3], "#7a3f6e", 0.25));
        c.fillStyle = g; c.fill(core, rule);
        if (q.dent > 0.01) { c.save(); c.clip(core, rule); const dg = c.createRadialGradient(q.dx, q.dy, 0, q.dx, q.dy, R * 0.45); dg.addColorStop(0, "rgba(120,60,110," + (0.28 * Math.min(1, q.dent)).toFixed(3) + ")"); dg.addColorStop(1, "rgba(120,60,110,0)"); c.fillStyle = dg; c.fillRect(-R * 2, -R * 2, R * 4, R * 4); c.restore(); }
        this.face(c, R);
        c.save(); c.clip(core, rule); c.globalAlpha = 0.6; c.fillStyle = "#fff"; c.beginPath(); c.ellipse(-R * 0.32, -R * 0.42, R * 0.26, R * 0.12, -0.5, 0, TAU); c.fill(); c.restore();
        if (this.layers.length && this.pieces.length) this.drawShell(c, R, rule);
        c.restore();
        for (const s of this.shards) this.drawShard(c, s);
        for (const d of this.drips) { c.fillStyle = d.c; c.globalAlpha = clamp(d.life, 0, 1); c.beginPath(); c.ellipse(this.cx + d.x, this.cy + (this.dip ? this.dipY() : 0) + d.y, d.r * 0.8, d.r * 1.3, 0, 0, TAU); c.fill(); c.globalAlpha = 1; }
        this.drawPotFront(c);
      },
      face(c, R) {
        if (this.shape === "donut") { const r = rng(5); for (let i = 0; i < 22; i++) { const a = r() * TAU, rr = R * (0.45 + r() * 0.38); c.save(); c.translate(Math.cos(a) * rr, Math.sin(a) * rr); c.rotate(r() * 3); c.fillStyle = ["#ff6fa8", "#7fd3ff", "#ffe066", "#b38bff", "#fff"][i % 5]; c.fillRect(-R * 0.05, -R * 0.015, R * 0.1, R * 0.03); c.restore(); } return; }
        const ey = this.shape === "heart" ? -R * 0.05 : R * 0.05, ex = R * 0.26;
        c.fillStyle = "#4a2f55"; for (const s of [-1, 1]) { c.beginPath(); c.ellipse(s * ex, ey, R * 0.07, R * 0.09, 0, 0, TAU); c.fill(); }
        c.fillStyle = "#fff"; for (const s of [-1, 1]) { c.beginPath(); c.arc(s * ex - R * 0.02, ey - R * 0.03, R * 0.025, 0, TAU); c.fill(); }
        c.fillStyle = "rgba(255,120,160,0.45)"; for (const s of [-1, 1]) { c.beginPath(); c.ellipse(s * R * 0.42, ey + R * 0.16, R * 0.1, R * 0.06, 0, 0, TAU); c.fill(); }
        c.strokeStyle = "#4a2f55"; c.lineWidth = Math.max(2, R * 0.035); c.lineCap = "round"; c.beginPath(); c.arc(-R * 0.06, ey + R * 0.14, R * 0.06, 0.1 * Math.PI, 0.9 * Math.PI); c.arc(R * 0.06, ey + R * 0.14, R * 0.06, 0.1 * Math.PI, 0.9 * Math.PI); c.stroke();
      },
      drawShell(c, R, rule) {
        const th = this.thick(), outer = shapePath(this.shape, R + th), L = this.layers, top = WAXC[L[L.length - 1]];
        c.save(); c.clip(outer, rule);
        // cross-section bands (only visible where a neighbour piece has broken away)
        c.lineJoin = "round";
        for (let i = 0; i < L.length; i++) {
          c.strokeStyle = mix(WAXC[L[i]], "#ffffff", 0.12); c.lineWidth = (L.length - i) * Math.max(2.4, R * 0.022) * 2;
          for (const p of this.pieces) { if (p.gone) continue; c.beginPath(); c.moveTo(p.v[0][0], p.v[0][1]); c.lineTo(p.v[1][0], p.v[1][1]); c.lineTo(p.v[2][0], p.v[2][1]); c.closePath(); c.stroke(); }
        }
        const g = c.createLinearGradient(-R, -R, R, R); g.addColorStop(0, mix(top, "#ffffff", 0.45)); g.addColorStop(0.5, top); g.addColorStop(1, mix(top, "#4a2f55", 0.18));
        c.fillStyle = g;
        c.beginPath(); for (const p of this.pieces) { if (p.gone) continue; c.moveTo(p.v[0][0], p.v[0][1]); c.lineTo(p.v[1][0], p.v[1][1]); c.lineTo(p.v[2][0], p.v[2][1]); c.closePath(); } c.fill();
        c.lineWidth = 0.6; c.strokeStyle = "rgba(255,255,255,0.18)"; c.stroke();
        c.strokeStyle = "rgba(255,255,255,0.85)"; c.lineCap = "round";
        for (const p of this.pieces) {
          if (p.gone || !p.cracked) continue; const r = rng(p.seed); c.lineWidth = Math.max(1.2, R * 0.012) * (0.8 + p.cracked * 0.3);
          c.beginPath(); for (const v of p.v) { c.moveTo(p.mx, p.my); const mx = (p.mx + v[0]) / 2 + (r() - 0.5) * R * 0.05, my = (p.my + v[1]) / 2 + (r() - 0.5) * R * 0.05; c.lineTo(mx, my); c.lineTo(v[0], v[1]); } c.stroke();
        }
        c.globalAlpha = 0.55; c.fillStyle = "#ffffff"; c.beginPath(); c.ellipse(-R * 0.3, -R * 0.5, R * 0.3, R * 0.1, -0.5, 0, TAU); c.fill(); c.globalAlpha = 1;
        c.restore();
      },
      drawShard(c, s) {
        const k = this.sq, a = clamp(s.life, 0, 1);
        c.save(); c.globalAlpha = a; c.translate(this.cx + k.ox + s.x, this.cy + k.oy + s.y); c.rotate(s.rot);
        c.beginPath(); c.moveTo(s.v[0][0], s.v[0][1]); c.lineTo(s.v[1][0], s.v[1][1]); c.lineTo(s.v[2][0], s.v[2][1]); c.closePath();
        c.lineJoin = "round"; for (let i = 0; i < s.cols.length; i++) { c.strokeStyle = s.cols[i]; c.lineWidth = (s.cols.length - i) * 2.4; c.stroke(); }
        c.fillStyle = s.cols.length ? s.cols[s.cols.length - 1] : "#fff"; c.fill(); c.strokeStyle = "rgba(255,255,255,0.7)"; c.lineWidth = 1; c.stroke(); c.restore();
      },
      drawPotBack(c) {
        const x = this.cx, y = this.potY, w = this.potW, h = this.potH, col = WAXC[this.dip ? this.dip.col : this.wcol];
        c.fillStyle = "#e9dcf5"; c.beginPath(); c.ellipse(x, y - h * 0.32, w / 2, h * 0.3, 0, 0, TAU); c.fill();
        const g = c.createRadialGradient(x - w * 0.15, y - h * 0.38, 4, x, y - h * 0.32, w / 2); g.addColorStop(0, mix(col, "#ffffff", 0.5)); g.addColorStop(1, col);
        c.fillStyle = g; c.beginPath(); c.ellipse(x, y - h * 0.3, w / 2 - 8, h * 0.24, 0, 0, TAU); c.fill();
      },
      drawPotFront(c) {
        const x = this.cx, y = this.potY, w = this.potW, h = this.potH;
        c.save(); c.beginPath(); c.moveTo(x - w / 2, y - h * 0.3); c.ellipse(x, y - h * 0.3, w / 2, h * 0.3, 0, Math.PI, 0, true); c.lineTo(x + w / 2 - 6, y + h * 0.35); c.quadraticCurveTo(x, y + h * 0.6, x - w / 2 + 6, y + h * 0.35); c.closePath();
        const g = c.createLinearGradient(x - w / 2, 0, x + w / 2, 0); g.addColorStop(0, "#c8b2e8"); g.addColorStop(0.35, "#f3eaff"); g.addColorStop(1, "#b79bdf"); c.fillStyle = g; c.fill();
        c.fillStyle = "#7a5aa6"; c.font = "800 " + Math.round(clamp(h * 0.3, 11, 18)) + "px -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif"; c.textAlign = "center"; c.textBaseline = "middle";
        c.fillText(this.layers.length >= 5 ? "Crunch time! 💥" : "🕯️ Tap to dip", x, y + h * 0.12); c.restore();
      },
      // ================= Nano-Tape Balloon
      seedTape() { const T = TAPE.find((t) => t[0] === this.tape.fill) || TAPE[0], r = rng(42 + this.tape.fill.length); this.tape.parts = []; for (let i = 0; i < 46; i++) { const a = r() * TAU, d = Math.sqrt(r()) * 0.78; this.tape.parts.push({ x: Math.cos(a) * d, y: Math.sin(a) * d, vx: 0, vy: 0, k: i % 3, s: 0.025 + r() * 0.035, c: T[3][i % T[3].length], ph: r() * TAU }); } },
      tapeDown(id, x, y) {
        const tp = this.tape, R = this.R; if (Math.hypot(x - this.cx, (y - this.cy) / 0.9) > R * 1.1 || tp.press) return;
        tp.press = { id, x, y, sx: x, sy: y, last: [x, y] }; tp.px = (x - this.cx) / R; tp.py = (y - this.cy) / R;
        const soft = 1 - feel.firm / 100; tp.dv += 5 + 7 * soft; tp.vy -= 1.5 + 2.5 * soft; tp.vx += 1 + 1.5 * soft; tp.squishes++;
        this.addCrease(x, y, 3); AU.play("crinkle", 1, 0.05);
        for (const p of tp.parts) { const dx = p.x - tp.px, dy = p.y - tp.py, d = Math.max(0.08, Math.hypot(dx, dy)); p.vx += dx / d * 0.6 / d * 0.2; p.vy += dy / d * 0.6 / d * 0.2; }
      },
      tapeMove(id, x, y) {
        const tp = this.tape, p = tp.press; if (!p || p.id !== id) return;
        tp.px = (x - this.cx) / this.R; tp.py = (y - this.cy) / this.R;
        const s = feel.stretch / 100; tp.vox += (x - p.sx) * s * 0.5; tp.voy += (y - p.sy) * s * 0.5;
        if (Math.hypot(x - p.last[0], y - p.last[1]) > 14) { p.last = [x, y]; this.addCrease(x, y, 1); AU.play("crinkle", 1, 0.09); tp.dv += 1.2; }
      },
      tapeUp(id) { const tp = this.tape; if (!tp.press || tp.press.id !== id) return; tp.press = null; tp.vy += 3.2 * (0.5 + feel.rebound / 100); tp.vx -= 2; tp.peels++; AU.play("peel"); },
      addCrease(x, y, n) { const tp = this.tape, R = this.R; for (let k = 0; k < n; k++) { const a = Math.random() * TAU, l = R * (0.12 + Math.random() * 0.2), pts = []; let px = (x - this.cx) / R + (Math.random() - 0.5) * 0.25, py = (y - this.cy) / R + (Math.random() - 0.5) * 0.25; for (let i = 0; i < 4; i++) { pts.push([px, py]); px += Math.cos(a + (Math.random() - 0.5) * 1.4) * l / R / 3; py += Math.sin(a + (Math.random() - 0.5) * 1.4) * l / R / 3; } tp.creases.push({ pts, a: 1 }); } if (tp.creases.length > 40) tp.creases.splice(0, tp.creases.length - 40); },
      tapeUpdate(dt) {
        const tp = this.tape; this.spring(tp, "sx", "sy", ["vx", "vy"], dt); tp.sx = clamp(tp.sx, 0.7, 1.35); tp.sy = clamp(tp.sy, 0.65, 1.35);
        const k = 40 + 260 * (feel.rebound / 100), dmp = 2 * Math.sqrt(k) * 0.4, lim = this.R * 0.35 * (0.3 + feel.stretch / 100);
        tp.vox = (tp.vox || 0) + (-(tp.ox || 0) * k - (tp.vox || 0) * dmp) * dt; tp.ox = clamp((tp.ox || 0) + tp.vox * dt, -lim, lim);
        tp.voy = (tp.voy || 0) + (-(tp.oy || 0) * k - (tp.voy || 0) * dmp) * dt; tp.oy = clamp((tp.oy || 0) + tp.voy * dt, -lim, lim);
        const target = tp.press ? 0.55 + 0.6 * (1 - feel.firm / 100) : 0; tp.dv += ((target - tp.dent) * k * 0.5 - tp.dv * dmp) * dt; tp.dent = clamp(tp.dent + tp.dv * dt, 0, 1.3);
        for (const c of tp.creases) c.a -= dt * (tp.press ? 0.05 : 0.35); tp.creases = tp.creases.filter((c) => c.a > 0);
        for (const p of tp.parts) { p.ph += dt; p.vx += Math.sin(p.ph * 0.7) * 0.004; p.vy += Math.cos(p.ph * 0.6) * 0.004 + 0.002; p.vx *= 0.96; p.vy *= 0.96; p.x += p.vx * dt * 2; p.y += p.vy * dt * 2; const d = Math.hypot(p.x, p.y); if (d > 0.8) { p.x *= 0.8 / d; p.y *= 0.8 / d; p.vx *= -0.4; p.vy *= -0.4; } }
      },
      tapeShape(R) {
        const tp = this.tape, pts = [], N = 64;
        for (let i = 0; i < N; i++) {
          const a = i / N * TAU; let r = R * (1 + 0.025 * Math.sin(a * 5 + this.t * 0.8));
          const vx = Math.cos(a), vy = Math.sin(a) * 0.92;
          if (tp.dent > 0.01) { const dd = Math.hypot(vx - tp.px, vy - tp.py); r -= R * 0.22 * tp.dent * Math.exp(-dd * dd * 3); }
          pts.push([vx * r, vy * r]);
        }
        return pts;
      },
      tapeDraw(c, W, H) {
        const T = TAPE.find((t) => t[0] === this.tape.fill) || TAPE[0], tp = this.tape, R = this.R;
        const bg = c.createLinearGradient(0, 0, W, H); bg.addColorStop(0, "#f2f7ff"); bg.addColorStop(1, "#ffeef8"); c.fillStyle = bg; c.fillRect(0, 0, W, H);
        c.save(); c.globalAlpha = 0.16; c.fillStyle = "#5a3f78"; c.beginPath(); c.ellipse(this.cx, this.cy + R * 1.05, R * 0.95 * tp.sx, R * 0.13, 0, 0, TAU); c.fill(); c.restore();
        c.save(); c.translate(this.cx + (tp.ox || 0), this.cy + (tp.oy || 0)); c.scale(tp.sx, tp.sy);
        const pts = this.tapeShape(R), path = new Path2D(); path.moveTo(pts[0][0], pts[0][1]);
        for (let i = 0; i < pts.length; i++) { const a = pts[i], b = pts[(i + 1) % pts.length]; path.quadraticCurveTo(a[0], a[1], (a[0] + b[0]) / 2, (a[1] + b[1]) / 2); } path.closePath();
        const g = c.createLinearGradient(-R, -R, R, R); T[2].forEach((col, i) => g.addColorStop(i / (T[2].length - 1), rgba(col, 0.82))); c.fillStyle = g; c.fill(path);
        c.save(); c.clip(path);
        const hg = c.createLinearGradient(-R, 0, R, 0); const sh = (this.t * 0.08) % 1; hg.addColorStop(0, "rgba(255,255,255,0)"); hg.addColorStop(clamp(sh, 0.01, 0.98), "rgba(255,255,255,0.3)"); hg.addColorStop(1, "rgba(255,255,255,0)"); c.fillStyle = hg; c.fillRect(-R * 1.4, -R * 1.4, R * 2.8, R * 2.8);
        for (const p of tp.parts) {
          const x = p.x * R, y = p.y * R, s = p.s * R; c.fillStyle = p.c;
          if (p.k === 0) { c.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? s * 0.45 : s; c.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); } c.closePath(); c.fill(); }
          else if (p.k === 1) { c.beginPath(); c.arc(x, y, s * 0.7, 0, TAU); c.fill(); c.fillStyle = "rgba(255,255,255,0.8)"; c.beginPath(); c.arc(x - s * 0.25, y - s * 0.25, s * 0.22, 0, TAU); c.fill(); }
          else { c.save(); c.translate(x, y); c.rotate(p.ph); c.fillRect(-s * 0.5, -s * 0.18, s, s * 0.36); c.restore(); }
        }
        c.strokeStyle = "rgba(255,255,255,0.25)"; c.lineWidth = Math.max(1, R * 0.008); for (let i = -8; i <= 8; i++) { c.beginPath(); c.moveTo(i * R * 0.18 - R, -R * 1.2); c.lineTo(i * R * 0.18 + R, R * 1.2); c.stroke(); }
        c.lineCap = "round"; c.lineJoin = "round";
        for (const cr of tp.creases) { c.strokeStyle = "rgba(255,255,255," + (0.75 * cr.a).toFixed(3) + ")"; c.lineWidth = Math.max(1.2, R * 0.012); c.beginPath(); cr.pts.forEach((q, i) => (i ? c.lineTo(q[0] * R, q[1] * R) : c.moveTo(q[0] * R, q[1] * R))); c.stroke(); c.strokeStyle = "rgba(90,60,120," + (0.18 * cr.a).toFixed(3) + ")"; c.beginPath(); cr.pts.forEach((q, i) => (i ? c.lineTo(q[0] * R + 1.5, q[1] * R + 1.5) : c.moveTo(q[0] * R + 1.5, q[1] * R + 1.5))); c.stroke(); }
        if (tp.dent > 0.02) { const dg = c.createRadialGradient(tp.px * R, tp.py * R, 0, tp.px * R, tp.py * R, R * 0.5); dg.addColorStop(0, "rgba(90,50,120," + (0.22 * tp.dent).toFixed(3) + ")"); dg.addColorStop(1, "rgba(90,50,120,0)"); c.fillStyle = dg; c.fillRect(-R * 1.5, -R * 1.5, R * 3, R * 3); }
        c.restore();
        c.lineWidth = Math.max(2, R * 0.02); c.strokeStyle = "rgba(255,255,255,0.9)"; c.stroke(path);
        c.fillStyle = "rgba(255,255,255,0.75)"; c.beginPath(); c.ellipse(-R * 0.38, -R * 0.48, R * 0.22, R * 0.09, -0.6, 0, TAU); c.fill();
        c.beginPath(); c.arc(R * 0.42, -R * 0.36, R * 0.04, 0, TAU); c.fill();
        c.fillStyle = "rgba(255,255,255,0.85)"; c.beginPath(); c.moveTo(-R * 0.08, -R * 0.93); c.lineTo(R * 0.08, -R * 0.93); c.lineTo(R * 0.04, -R * 1.04); c.lineTo(-R * 0.04, -R * 1.04); c.closePath(); c.fill();
        c.restore();
      },
      // ================= Iceberg Slime
      ensureCrust() {
        const ic = this.ice, dpr = DPR(), w = Math.ceil(ic.rx * 2 * dpr), h = Math.ceil(ic.ry * 2 * dpr);
        if (ic.crust && ic.cw === w && ic.ch === h) return;
        const old = ic.crust; ic.crust = mkCanvas(w, h); ic.cw = w; ic.ch = h; ic.k = dpr;
        if (old && old.width > 4) { ic.crust.getContext("2d").drawImage(old, 0, 0, w, h); return; }
        this.paintCrust();
      },
      paintCrust() {
        const ic = this.ice, c = ic.crust.getContext("2d"), w = ic.cw, h = ic.ch, r = rng(99);
        c.globalCompositeOperation = "source-over"; c.clearRect(0, 0, w, h);
        const g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, "#ffffff"); g.addColorStop(1, mix(ICE.find((x) => x[0] === ic.col)[2], "#ffffff", 0.82)); c.fillStyle = g; c.fillRect(0, 0, w, h);
        for (let i = 0; i < w * h / 70; i++) { c.fillStyle = r() < 0.5 ? "rgba(200,190,220,0.25)" : "rgba(255,255,255,0.7)"; c.fillRect(r() * w, r() * h, 2 * ic.k, 2 * ic.k); }
        for (let i = 0; i < 30; i++) { c.fillStyle = "rgba(255,255,255,0.5)"; c.beginPath(); c.arc(r() * w, r() * h, (6 + r() * 16) * ic.k, 0, TAU); c.fill(); }
        ic.holes = 0; ic.broken = 0; ic.flakes = [];
      },
      newCrust() { this.ensureCrust(); this.paintCrust(); this.ice.ripples = []; },
      inTub(x, y) { const ic = this.ice; return ((x - ic.bx) / ic.rx) ** 2 + ((y - ic.by) / ic.ry) ** 2 <= 1; },
      crustAlpha(x, y) { const ic = this.ice, px = clamp(Math.round((x - ic.bx + ic.rx) * ic.k), 0, ic.cw - 1), py = clamp(Math.round((y - ic.by + ic.ry) * ic.k), 0, ic.ch - 1); return ic.crust.getContext("2d").getImageData(px, py, 1, 1).data[3]; },
      breakCrust(x, y, f) {
        const ic = this.ice, c = ic.crust.getContext("2d"), k = ic.k, cx = (x - ic.bx + ic.rx) * k, cy = (y - ic.by + ic.ry) * k, rr = (14 + 16 * feel.firm / 100) * k * (f || 1), r = Math.random;
        c.save(); c.globalCompositeOperation = "destination-out"; c.globalAlpha = 1; c.fillStyle = "#fff"; c.beginPath();
        const n = 9; for (let i = 0; i < n; i++) { const a = i / n * TAU + r() * 0.3, d = rr * (0.6 + r() * 0.55); if (!i) c.moveTo(cx + Math.cos(a) * d, cy + Math.sin(a) * d); else c.lineTo(cx + Math.cos(a) * d, cy + Math.sin(a) * d); } c.closePath(); c.fill(); c.restore();
        c.save(); c.globalCompositeOperation = "source-atop"; c.strokeStyle = "rgba(150,140,175,0.55)"; c.lineWidth = 1.4 * k; c.lineCap = "round";
        for (let i = 0; i < 6; i++) { let a = r() * TAU, px = cx + Math.cos(a) * rr, py = cy + Math.sin(a) * rr; c.beginPath(); c.moveTo(px, py); for (let j = 0; j < 4; j++) { a += (r() - 0.5) * 0.9; px += Math.cos(a) * rr * 0.4; py += Math.sin(a) * rr * 0.4; c.lineTo(px, py); } c.stroke(); }
        c.restore();
        for (let i = 0; i < 7; i++) ic.flakes.push({ x, y, vx: (r() - 0.5) * 260, vy: -80 - r() * 200, s: 3 + r() * 7, rot: r() * 6, vr: (r() - 0.5) * 10, life: 1 + r() * 0.6 });
        if (ic.flakes.length > 120) ic.flakes.splice(0, ic.flakes.length - 120);
        ic.holes++; AU.play("crackle", 1, 0.03); AU.play("crunch", 0.6, 0.12); this.measureCrust();
      },
      measureCrust() { const ic = this.ice, d = ic.crust.getContext("2d").getImageData(0, 0, ic.cw, ic.ch).data; let tot = 0, gone = 0; const st = Math.max(4, Math.floor(ic.cw / 40)); for (let y = 0; y < ic.ch; y += st) for (let x = 0; x < ic.cw; x += st) { const ex = (x / ic.cw * 2 - 1), ey = (y / ic.ch * 2 - 1); if (ex * ex + ey * ey > 1) continue; tot++; if (d[(y * ic.cw + x) * 4 + 3] < 40) gone++; } ic.broken = tot ? gone / tot : 0; },
      iceDown(id, x, y) {
        const ic = this.ice; if (!this.inTub(x, y) || ic.press) return;
        ic.press = { id, last: [x, y], sx: x, sy: y };
        if (this.crustAlpha(x, y) > 60) this.breakCrust(x, y, 1); else this.oozeAt(x, y);
      },
      iceMove(id, x, y) {
        const ic = this.ice, p = ic.press; if (!p || p.id !== id) return;
        const d = Math.hypot(x - p.last[0], y - p.last[1]); if (d < 12 || !this.inTub(x, y)) return; p.last = [x, y];
        if (this.crustAlpha(x, y) > 60) this.breakCrust(x, y, 0.7); else this.oozeAt(x, y, 0.6);
      },
      iceUp(id) { const ic = this.ice; if (ic.press && ic.press.id === id) ic.press = null; },
      oozeAt(x, y, k) { const ic = this.ice; ic.ripples.push({ x, y, t: 0, a: (0.6 + feel.stretch / 100) * (k || 1) }); if (ic.ripples.length > 12) ic.ripples.shift(); ic.oozes++; AU.play("ooze", 0.85 + Math.random() * 0.3, 0.14); },
      iceUpdate(dt) { const ic = this.ice; for (const f of ic.flakes) { f.vy += 600 * dt; f.x += f.vx * dt; f.y += f.vy * dt; f.rot += f.vr * dt; f.life -= dt; } ic.flakes = ic.flakes.filter((f) => f.life > 0); const sp = 0.6 + 1.2 * feel.rebound / 100; for (const r of ic.ripples) r.t += dt * sp; ic.ripples = ic.ripples.filter((r) => r.t < 1.6); },
      iceDraw(c, W, H) {
        const ic = this.ice, col = ICE.find((x) => x[0] === ic.col) || ICE[0];
        const bg = c.createLinearGradient(0, 0, 0, H); bg.addColorStop(0, "#eef8ff"); bg.addColorStop(1, "#f6efff"); c.fillStyle = bg; c.fillRect(0, 0, W, H);
        const { bx, by, rx, ry } = ic;
        c.save(); c.fillStyle = "rgba(70,60,110,0.14)"; c.beginPath(); c.ellipse(bx, by + ry * 0.2, rx * 1.12, ry * 1.12, 0, 0, TAU); c.fill(); c.restore();
        const tub = c.createLinearGradient(bx - rx, 0, bx + rx, 0); tub.addColorStop(0, "#d9e6f7"); tub.addColorStop(0.4, "#ffffff"); tub.addColorStop(1, "#c9d6ee");
        c.fillStyle = tub; c.beginPath(); c.ellipse(bx, by, rx * 1.08, ry * 1.08, 0, 0, TAU); c.fill();
        c.save(); c.beginPath(); c.ellipse(bx, by, rx, ry, 0, 0, TAU); c.clip();
        const sg = c.createLinearGradient(bx - rx, by - ry, bx + rx, by + ry); sg.addColorStop(0, mix(col[2], "#ffffff", 0.25)); sg.addColorStop(0.5, col[2]); sg.addColorStop(1, col[3]); c.fillStyle = sg; c.fillRect(bx - rx, by - ry, rx * 2, ry * 2);
        const t = this.t; c.lineCap = "round";
        for (let i = 0; i < 7; i++) { c.strokeStyle = rgba(i % 2 ? "#ffffff" : col[3], 0.22); c.lineWidth = rx * 0.07; c.beginPath(); const yy = by - ry + (i + 0.5) * ry * 2 / 7; c.moveTo(bx - rx, yy); c.bezierCurveTo(bx - rx * 0.3, yy + Math.sin(t * 0.6 + i) * ry * 0.25, bx + rx * 0.3, yy - Math.cos(t * 0.5 + i) * ry * 0.25, bx + rx, yy); c.stroke(); }
        if (ic.shimmer) { const r = rng(3); for (let i = 0; i < 60; i++) { const a = 0.25 + 0.45 * (0.5 + 0.5 * Math.sin(t * 1.2 + i)); c.fillStyle = "rgba(255,255,255," + a.toFixed(3) + ")"; c.beginPath(); c.arc(bx - rx + r() * rx * 2, by - ry + r() * ry * 2, 1 + r() * 1.8, 0, TAU); c.fill(); } }
        for (const rp of ic.ripples) { const k = rp.t / 1.6; c.strokeStyle = "rgba(255,255,255," + ((1 - k) * 0.55).toFixed(3) + ")"; c.lineWidth = 3 * (1 - k) + 1; c.beginPath(); c.ellipse(rp.x, rp.y, 8 + k * 60 * rp.a, (8 + k * 60 * rp.a) * 0.7, 0, 0, TAU); c.stroke();
          const dg = c.createRadialGradient(rp.x, rp.y, 0, rp.x, rp.y, 40 * rp.a); dg.addColorStop(0, "rgba(40,20,80," + ((1 - k) * 0.18).toFixed(3) + ")"); dg.addColorStop(1, "rgba(40,20,80,0)"); c.fillStyle = dg; c.fillRect(rp.x - 60, rp.y - 60, 120, 120); }
        c.fillStyle = "rgba(255,255,255,0.4)"; c.beginPath(); c.ellipse(bx - rx * 0.35, by - ry * 0.5, rx * 0.35, ry * 0.12, -0.2, 0, TAU); c.fill();
        c.save(); c.shadowColor = "rgba(60,40,90,0.35)"; c.shadowBlur = 8; c.shadowOffsetY = 3; c.drawImage(ic.crust, bx - rx, by - ry, rx * 2, ry * 2); c.restore();
        c.restore();
        c.lineWidth = 3; c.strokeStyle = "rgba(255,255,255,0.9)"; c.beginPath(); c.ellipse(bx, by, rx, ry, 0, 0, TAU); c.stroke();
        for (const f of ic.flakes) { c.save(); c.globalAlpha = clamp(f.life, 0, 1); c.translate(f.x, f.y); c.rotate(f.rot); c.fillStyle = "#ffffff"; c.strokeStyle = "rgba(150,140,180,0.6)"; c.lineWidth = 1; c.beginPath(); c.moveTo(-f.s, -f.s * 0.5); c.lineTo(f.s * 0.8, -f.s * 0.7); c.lineTo(f.s, f.s * 0.6); c.lineTo(-f.s * 0.5, f.s * 0.7); c.closePath(); c.fill(); c.stroke(); c.restore(); }
        c.fillStyle = "#6a5a8e"; c.font = "800 13px -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif"; c.textAlign = "center"; c.textBaseline = "middle"; c.fillText("🧊 Crust broken: " + Math.round(ic.broken * 100) + "%", bx, by + ry * 1.08 + 20);
      },
      // ---- tests (read-only state + coordinates; no data leaves the device)
      debug() { return { sub: this.sub, shape: this.shape, layers: this.layers.slice(), pieces: this.pieces.length, gone: this.pieces.filter((p) => p.gone).length, cracked: this.pieces.filter((p) => p.cracked).length, shards: this.shards.length, dipping: !!this.dip, revealed: this.revealed, cracks: this.cracks, feel: Object.assign({}, feel), core: [this.cx, this.cy, this.R], sq: [this.sq.sx, this.sq.sy], tape: { squishes: this.tape.squishes, peels: this.tape.peels, dent: this.tape.dent, creases: this.tape.creases.length, fill: this.tape.fill }, ice: { holes: this.ice.holes, broken: this.ice.broken, oozes: this.ice.oozes, col: this.ice.col, box: [this.ice.bx, this.ice.by, this.ice.rx, this.ice.ry] }, audio: { plays: AU.plays, last: AU.last, bus: AU.bus ? AU.bus.gain.value : null } }; },
      shellPoint() { const p = this.pieces.find((q) => !q.gone && Math.hypot(q.mx, q.my) < this.R * 0.5); if (!p) return null; return [this.cx + this.sq.ox + p.mx * this.sq.sx, this.cy + this.sq.oy + p.my * this.sq.sy]; },
    };

    // ================================================================ Sticker Book Scenes
    const STK_KEY = "squishyWorld.stickerBook.v1";
    const EMOJI_FONT = '"Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif';
    const rr = (g, x, y, w, h, r) => { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); };
    const circ = (g, x, y, r, f) => { g.beginPath(); g.arc(x, y, r, 0, TAU); g.fillStyle = f; g.fill(); };
    // hand-drawn vector stickers (box s x s centred on 0,0)
    const ART = {
      macarons(g, s) { const cols = [["#ff9ec7", "#fff3f8"], ["#9fe3c0", "#f4fff9"], ["#c9a9ff", "#fbf7ff"]]; cols.forEach((c, i) => { const y = s * 0.28 - i * s * 0.25; g.fillStyle = c[0]; g.beginPath(); g.ellipse(0, y - s * 0.05, s * 0.36, s * 0.09, 0, 0, TAU); g.fill(); g.beginPath(); g.ellipse(0, y + s * 0.06, s * 0.36, s * 0.09, 0, 0, TAU); g.fill(); g.fillStyle = c[1]; g.fillRect(-s * 0.33, y - s * 0.02, s * 0.66, s * 0.05); g.fillStyle = "rgba(255,255,255,0.55)"; g.beginPath(); g.ellipse(-s * 0.12, y - s * 0.09, s * 0.1, s * 0.025, 0, 0, TAU); g.fill(); }); },
      whisk(g, s) { g.lineCap = "round"; g.strokeStyle = "#b9c3d6"; g.lineWidth = s * 0.03; for (let i = -2; i <= 2; i++) { g.beginPath(); g.ellipse(0, -s * 0.12, s * (0.06 + Math.abs(i) * 0.05), s * 0.3, 0, 0, TAU); g.stroke(); } g.fillStyle = "#ff8fbf"; rr(g, -s * 0.06, s * 0.12, s * 0.12, s * 0.34, s * 0.05); g.fill(); g.fillStyle = "#c9d2e3"; g.fillRect(-s * 0.08, s * 0.1, s * 0.16, s * 0.05); },
      chefhat(g, s) { g.fillStyle = "#ffffff"; g.strokeStyle = "#c9c2dd"; g.lineWidth = s * 0.025; g.beginPath(); g.arc(-s * 0.2, -s * 0.08, s * 0.18, 0, TAU); g.arc(0, -s * 0.2, s * 0.22, 0, TAU); g.arc(s * 0.2, -s * 0.08, s * 0.18, 0, TAU); g.fill(); g.stroke(); g.fillStyle = "#fff"; g.beginPath(); g.ellipse(0, -s * 0.05, s * 0.33, s * 0.14, 0, 0, TAU); g.fill(); rr(g, -s * 0.27, s * 0.0, s * 0.54, s * 0.3, s * 0.05); g.fill(); g.stroke(); g.strokeStyle = "#ff9ec7"; g.lineWidth = s * 0.04; g.beginPath(); g.moveTo(-s * 0.27, s * 0.2); g.lineTo(s * 0.27, s * 0.2); g.stroke(); },
      cookiejar(g, s) { g.fillStyle = "rgba(200,235,255,0.75)"; rr(g, -s * 0.3, -s * 0.22, s * 0.6, s * 0.62, s * 0.12); g.fill(); g.strokeStyle = "#8fbfe0"; g.lineWidth = s * 0.025; g.stroke(); for (const [x, y] of [[-0.12, 0.25], [0.12, 0.22], [0, 0.06], [-0.1, -0.06], [0.13, -0.05]]) { circ(g, x * s, y * s, s * 0.11, "#d9a066"); for (let k = 0; k < 3; k++) circ(g, x * s + (k - 1) * s * 0.04, y * s + (k % 2 ? 1 : -1) * s * 0.03, s * 0.017, "#6b3e26"); } g.fillStyle = "#ff8fbf"; rr(g, -s * 0.24, -s * 0.36, s * 0.48, s * 0.14, s * 0.05); g.fill(); circ(g, 0, -s * 0.4, s * 0.06, "#ff6fa8"); g.fillStyle = "rgba(255,255,255,0.6)"; rr(g, -s * 0.24, -s * 0.16, s * 0.06, s * 0.4, s * 0.03); g.fill(); },
      flowercrown(g, s) { g.strokeStyle = "#5fbf6a"; g.lineWidth = s * 0.05; g.beginPath(); g.ellipse(0, s * 0.05, s * 0.36, s * 0.24, 0, 0, TAU); g.stroke(); const cols = ["#ff8fbf", "#ffd84d", "#c9a9ff", "#7fd3ff", "#ff9f7a", "#ff8fbf", "#ffd84d"]; for (let i = 0; i < 7; i++) { const a = Math.PI + i / 6 * Math.PI, x = Math.cos(a) * s * 0.36, y = s * 0.05 + Math.sin(a) * s * 0.24; for (let p = 0; p < 5; p++) { const b = p / 5 * TAU; circ(g, x + Math.cos(b) * s * 0.055, y + Math.sin(b) * s * 0.055, s * 0.05, cols[i]); } circ(g, x, y, s * 0.035, "#fff3a8"); } },
      wateringcan(g, s) { g.fillStyle = "#6fd3c9"; rr(g, -s * 0.3, -s * 0.12, s * 0.42, s * 0.4, s * 0.08); g.fill(); g.strokeStyle = "#6fd3c9"; g.lineWidth = s * 0.07; g.lineCap = "round"; g.beginPath(); g.moveTo(s * 0.1, s * 0.15); g.lineTo(s * 0.36, -s * 0.12); g.stroke(); g.beginPath(); g.arc(-s * 0.09, -s * 0.12, s * 0.16, Math.PI, 0); g.stroke(); g.fillStyle = "#4fb8ad"; g.beginPath(); g.ellipse(s * 0.38, -s * 0.15, s * 0.07, s * 0.04, -0.7, 0, TAU); g.fill(); circ(g, -s * 0.1, s * 0.08, s * 0.07, "#ffd84d"); g.fillStyle = "rgba(255,255,255,0.5)"; rr(g, -s * 0.25, -s * 0.07, s * 0.06, s * 0.28, s * 0.03); g.fill(); for (let i = 0; i < 3; i++) circ(g, s * (0.43 + i * 0.03), -s * (0.05 - i * 0.07), s * 0.018, "#7fd3ff"); },
      starfish(g, s) { g.fillStyle = "#ff9f5a"; g.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? s * 0.18 : s * 0.42; g.lineTo(Math.cos(a) * r, Math.sin(a) * r); } g.closePath(); g.lineJoin = "round"; g.strokeStyle = "#ff9f5a"; g.lineWidth = s * 0.08; g.stroke(); g.fill(); for (let i = 0; i < 5; i++) { const a = -Math.PI / 2 + i * TAU / 5; for (let k = 1; k <= 3; k++) circ(g, Math.cos(a) * s * 0.09 * k, Math.sin(a) * s * 0.09 * k, s * 0.018, "#ffe0b0"); } circ(g, -s * 0.05, -s * 0.02, s * 0.025, "#4a2f55"); circ(g, s * 0.05, -s * 0.02, s * 0.025, "#4a2f55"); },
      shell(g, s) { g.fillStyle = "#ffc9de"; g.beginPath(); g.moveTo(0, s * 0.3); for (let i = 0; i <= 8; i++) { const a = Math.PI + i / 8 * Math.PI, r = s * 0.4; g.lineTo(Math.cos(a) * r, s * 0.1 + Math.sin(a) * r * 0.9); } g.closePath(); g.fill(); g.strokeStyle = "#ff9ec7"; g.lineWidth = s * 0.02; for (let i = 1; i < 8; i++) { const a = Math.PI + i / 8 * Math.PI; g.beginPath(); g.moveTo(0, s * 0.3); g.lineTo(Math.cos(a) * s * 0.38, s * 0.1 + Math.sin(a) * s * 0.34); g.stroke(); } const pg = g.createRadialGradient(-s * 0.03, s * 0.2, 1, 0, s * 0.24, s * 0.12); pg.addColorStop(0, "#ffffff"); pg.addColorStop(1, "#d9d2f0"); g.fillStyle = pg; g.beginPath(); g.arc(0, s * 0.25, s * 0.1, 0, TAU); g.fill(); },
      jellyfish(g, s) { g.strokeStyle = "#d9a8ff"; g.lineWidth = s * 0.035; g.lineCap = "round"; for (let i = -2; i <= 2; i++) { g.beginPath(); g.moveTo(i * s * 0.08, 0); g.bezierCurveTo(i * s * 0.08 + s * 0.06, s * 0.15, i * s * 0.08 - s * 0.06, s * 0.28, i * s * 0.08, s * 0.42); g.stroke(); } const jg = g.createLinearGradient(0, -s * 0.35, 0, 0); jg.addColorStop(0, "#ffb3e6"); jg.addColorStop(1, "#c9a9ff"); g.fillStyle = jg; g.beginPath(); g.arc(0, 0, s * 0.3, Math.PI, 0); g.quadraticCurveTo(s * 0.15, s * 0.08, 0, s * 0.02); g.quadraticCurveTo(-s * 0.15, s * 0.08, -s * 0.3, 0); g.fill(); circ(g, -s * 0.1, -s * 0.1, s * 0.03, "#4a2f55"); circ(g, s * 0.1, -s * 0.1, s * 0.03, "#4a2f55"); g.fillStyle = "rgba(255,255,255,0.6)"; g.beginPath(); g.ellipse(-s * 0.13, -s * 0.2, s * 0.07, s * 0.035, -0.5, 0, TAU); g.fill(); },
      chest(g, s) { g.fillStyle = "#b07a45"; rr(g, -s * 0.36, -s * 0.05, s * 0.72, s * 0.36, s * 0.05); g.fill(); g.fillStyle = "#c98f55"; g.beginPath(); g.moveTo(-s * 0.36, -s * 0.05); g.quadraticCurveTo(0, -s * 0.42, s * 0.36, -s * 0.05); g.closePath(); g.fill(); g.fillStyle = "#ffd84d"; for (const x of [-0.26, 0.22]) g.fillRect(x * s, -s * 0.2, s * 0.06, s * 0.5); circ(g, 0, s * 0.06, s * 0.07, "#ffd84d"); g.fillStyle = "#6b3e26"; g.fillRect(-s * 0.015, s * 0.05, s * 0.03, s * 0.06); for (const [x, c] of [[-0.12, "#ff6fa8"], [0.02, "#7fd3ff"], [0.14, "#9fe3c0"]]) circ(g, x * s, -s * 0.12, s * 0.05, c); },
      coral(g, s) { g.strokeStyle = "#ff7fa8"; g.lineCap = "round"; const br = (x, y, a, l, w, d) => { if (d > 3) return; const x2 = x + Math.cos(a) * l, y2 = y + Math.sin(a) * l; g.lineWidth = w; g.beginPath(); g.moveTo(x, y); g.lineTo(x2, y2); g.stroke(); circ(g, x2, y2, w * 0.6, "#ffb3cc"); br(x2, y2, a - 0.5, l * 0.72, w * 0.75, d + 1); br(x2, y2, a + 0.45, l * 0.7, w * 0.75, d + 1); }; br(0, s * 0.42, -Math.PI / 2, s * 0.24, s * 0.09, 0); },
      starlamp(g, s) { g.fillStyle = "#c9a9ff"; rr(g, -s * 0.18, s * 0.3, s * 0.36, s * 0.1, s * 0.04); g.fill(); g.fillStyle = "#e3d4ff"; g.fillRect(-s * 0.03, -s * 0.02, s * 0.06, s * 0.33); const gg = g.createRadialGradient(0, -s * 0.18, 2, 0, -s * 0.18, s * 0.4); gg.addColorStop(0, "rgba(255,240,150,0.8)"); gg.addColorStop(1, "rgba(255,240,150,0)"); g.fillStyle = gg; g.beginPath(); g.arc(0, -s * 0.18, s * 0.4, 0, TAU); g.fill(); g.fillStyle = "#ffd84d"; g.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? s * 0.11 : s * 0.25; g.lineTo(Math.cos(a) * r, -s * 0.18 + Math.sin(a) * r); } g.closePath(); g.fill(); g.strokeStyle = "#ffb92e"; g.lineWidth = s * 0.02; g.stroke(); },
      rainbowpillow(g, s) { g.fillStyle = "#fff6fb"; rr(g, -s * 0.38, -s * 0.3, s * 0.76, s * 0.6, s * 0.16); g.fill(); g.strokeStyle = "#ffc9de"; g.lineWidth = s * 0.025; g.stroke(); const cols = ["#ff6f8f", "#ffb34d", "#ffe066", "#7fe0a0", "#7fc8ff", "#b38bff"]; g.lineCap = "round"; cols.forEach((c, i) => { g.strokeStyle = c; g.lineWidth = s * 0.04; g.beginPath(); g.arc(0, s * 0.16, s * (0.28 - i * 0.04), Math.PI, 0); g.stroke(); }); circ(g, -s * 0.26, s * 0.17, s * 0.07, "#ffffff"); circ(g, s * 0.26, s * 0.17, s * 0.07, "#ffffff"); },
      sketchbook(g, s) { g.fillStyle = "#ff9ec7"; rr(g, -s * 0.3, -s * 0.36, s * 0.6, s * 0.72, s * 0.05); g.fill(); g.fillStyle = "#ffffff"; rr(g, -s * 0.24, -s * 0.28, s * 0.5, s * 0.6, s * 0.03); g.fill(); g.strokeStyle = "#8a6aa8"; g.lineWidth = s * 0.02; for (let i = 0; i < 6; i++) { g.beginPath(); g.arc(-s * 0.3, -s * 0.28 + i * s * 0.11, s * 0.035, 0, TAU); g.stroke(); } g.strokeStyle = "#7fc8ff"; g.lineWidth = s * 0.03; g.beginPath(); g.arc(0, -s * 0.05, s * 0.1, 0, TAU); g.stroke(); g.strokeStyle = "#ffb34d"; g.beginPath(); g.moveTo(-s * 0.12, s * 0.18); g.quadraticCurveTo(0, s * 0.08, s * 0.14, s * 0.2); g.stroke(); g.save(); g.translate(s * 0.22, s * 0.05); g.rotate(0.5); g.fillStyle = "#ffd84d"; g.fillRect(-s * 0.03, -s * 0.22, s * 0.06, s * 0.34); g.fillStyle = "#ffb3cc"; g.fillRect(-s * 0.03, -s * 0.26, s * 0.06, s * 0.05); g.restore(); },
      fairylights(g, s) { g.strokeStyle = "#7a6a8e"; g.lineWidth = s * 0.02; g.beginPath(); g.moveTo(-s * 0.45, -s * 0.15); g.quadraticCurveTo(0, s * 0.25, s * 0.45, -s * 0.15); g.stroke(); const cols = ["#ffd84d", "#ff8fbf", "#7fd3ff", "#9fe3a0", "#c9a9ff", "#ffb34d", "#ffd84d"]; for (let i = 0; i < 7; i++) { const t = (i + 0.5) / 7, x = -s * 0.45 + t * s * 0.9, y = (1 - t) * (1 - t) * -s * 0.15 + 2 * (1 - t) * t * s * 0.25 + t * t * -s * 0.15; const gg = g.createRadialGradient(x, y + s * 0.07, 1, x, y + s * 0.07, s * 0.11); gg.addColorStop(0, rgba(cols[i], 0.6)); gg.addColorStop(1, rgba(cols[i], 0)); g.fillStyle = gg; g.beginPath(); g.arc(x, y + s * 0.07, s * 0.11, 0, TAU); g.fill(); g.fillStyle = cols[i]; g.beginPath(); g.ellipse(x, y + s * 0.07, s * 0.035, s * 0.055, 0, 0, TAU); g.fill(); g.fillStyle = "#7a6a8e"; g.fillRect(x - s * 0.02, y, s * 0.04, s * 0.03); } },
    };
    const SCENES = [
      { id: "bakery", emoji: "🧁", name: "Bakery", items: [
        { id: "cupcake", n: "Cupcake", e: "🧁", x: 170, y: 285, s: 150 }, { id: "croissant", n: "Croissant", e: "🥐", x: 400, y: 290, s: 150 }, { id: "cake", n: "Strawberry Cake", e: "🍰", x: 630, y: 285, s: 150 },
        { id: "macarons", n: "Macarons", d: "macarons", x: 850, y: 285, s: 150 }, { id: "teapot", n: "Teapot", e: "🫖", x: 200, y: 560, s: 150 }, { id: "whisk", n: "Whisk", d: "whisk", x: 430, y: 555, s: 140 },
        { id: "jar", n: "Cookie Jar", d: "cookiejar", x: 680, y: 545, s: 160 }, { id: "chef", n: "Chef Hat", d: "chefhat", x: 300, y: 820, s: 160 }, { id: "donut", n: "Donut", e: "🍩", x: 700, y: 830, s: 150 } ] },
      { id: "garden", emoji: "🧚", name: "Fairy Garden", items: [
        { id: "butterfly", n: "Butterfly", e: "🦋", x: 220, y: 170, s: 140 }, { id: "bee", n: "Bumblebee", e: "🐝", x: 780, y: 200, s: 120 }, { id: "lantern", n: "Fairy Lantern", e: "🏮", x: 520, y: 330, s: 140 },
        { id: "crown", n: "Flower Crown", d: "flowercrown", x: 210, y: 480, s: 160 }, { id: "mushroom", n: "Mushroom", e: "🍄", x: 790, y: 500, s: 160 }, { id: "ladybug", n: "Ladybug", e: "🐞", x: 470, y: 600, s: 120 },
        { id: "can", n: "Watering Can", d: "wateringcan", x: 190, y: 790, s: 160 }, { id: "teacup", n: "Teacup", e: "☕", x: 520, y: 830, s: 140 }, { id: "snail", n: "Snail", e: "🐌", x: 820, y: 800, s: 140 } ] },
      { id: "reef", emoji: "🐠", name: "Underwater Reef", items: [
        { id: "clownfish", n: "Clownfish", e: "🐠", x: 220, y: 200, s: 140 }, { id: "jelly", n: "Jellyfish", d: "jellyfish", x: 760, y: 180, s: 150 }, { id: "turtle", n: "Sea Turtle", e: "🐢", x: 490, y: 340, s: 160 },
        { id: "octopus", n: "Octopus", e: "🐙", x: 190, y: 520, s: 150 }, { id: "crab", n: "Crab", e: "🦀", x: 800, y: 520, s: 140 }, { id: "starfish", n: "Starfish", d: "starfish", x: 470, y: 620, s: 140 },
        { id: "shell", n: "Pearl Shell", d: "shell", x: 200, y: 840, s: 150 }, { id: "coral", n: "Coral", d: "coral", x: 500, y: 830, s: 160 }, { id: "chest", n: "Treasure Chest", d: "chest", x: 800, y: 840, s: 160 } ] },
      { id: "bedroom", emoji: "🛏️", name: "Cozy Bedroom", items: [
        { id: "lights", n: "Fairy Lights", d: "fairylights", x: 500, y: 110, s: 200 }, { id: "clock", n: "Alarm Clock", e: "⏰", x: 800, y: 330, s: 120 }, { id: "lamp", n: "Star Lamp", d: "starlamp", x: 120, y: 470, s: 150 },
        { id: "plant", n: "Succulent", e: "🪴", x: 820, y: 560, s: 140 }, { id: "pillow", n: "Rainbow Pillow", d: "rainbowpillow", x: 360, y: 520, s: 150 }, { id: "bunny", n: "Plush Bunny", e: "🐰", x: 560, y: 530, s: 140 },
        { id: "book", n: "Sketchbook", d: "sketchbook", x: 230, y: 820, s: 140 }, { id: "tea", n: "Tea", e: "🍵", x: 500, y: 860, s: 120 }, { id: "teddy", n: "Teddy Bear", e: "🧸", x: 790, y: 830, s: 150 } ] },
    ];
    const BG = {
      bakery(g) {
        g.fillStyle = "#ffe6f0"; g.fillRect(0, 0, 1000, 1000); for (let x = 0; x < 1000; x += 80) { g.fillStyle = "#ffd6e7"; g.fillRect(x, 0, 40, 700); }
        g.fillStyle = "#bfe6ff"; rr(g, 380, 30, 240, 150, 20); g.fill(); g.fillStyle = "#fff"; g.fillRect(495, 30, 10, 150); g.fillStyle = "#ff9ec7"; g.beginPath(); g.moveTo(370, 25); g.quadraticCurveTo(420, 120, 380, 190); g.lineTo(370, 190); g.closePath(); g.fill(); g.beginPath(); g.moveTo(630, 25); g.quadraticCurveTo(580, 120, 620, 190); g.lineTo(630, 190); g.closePath(); g.fill();
        for (const y of [370, 640]) { g.fillStyle = "#c98f55"; g.fillRect(40, y, 920, 26); g.fillStyle = "#a8743f"; g.fillRect(40, y + 26, 920, 8); }
        g.fillStyle = "#c98f55"; g.fillRect(0, 900, 1000, 100); g.fillStyle = "#f2d2b0"; g.fillRect(0, 900, 1000, 18);
        g.fillStyle = "#fff6e8"; rr(g, 60, 40, 220, 80, 18); g.fill(); g.fillStyle = "#c0628f"; g.font = "800 46px -apple-system, Segoe UI, Roboto, sans-serif"; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText("Bakery", 170, 82);
        for (let i = 0; i < 7; i++) { g.fillStyle = i % 2 ? "#ff9ec7" : "#ffffff"; g.beginPath(); g.moveTo(i * 150, 690); g.lineTo(i * 150 + 75, 720); g.lineTo(i * 150 + 150, 690); g.fill(); }
      },
      garden(g) {
        const sky = g.createLinearGradient(0, 0, 0, 600); sky.addColorStop(0, "#cfeeff"); sky.addColorStop(1, "#fff1fa"); g.fillStyle = sky; g.fillRect(0, 0, 1000, 1000);
        circ(g, 880, 90, 60, "#fff2a8"); for (const [x, y] of [[150, 80], [600, 60]]) { circ(g, x, y, 34, "#fff"); circ(g, x + 40, y + 8, 40, "#fff"); circ(g, x + 85, y, 30, "#fff"); }
        g.fillStyle = "#b8eab0"; g.beginPath(); g.moveTo(0, 430); g.quadraticCurveTo(300, 330, 600, 430); g.quadraticCurveTo(820, 360, 1000, 420); g.lineTo(1000, 1000); g.lineTo(0, 1000); g.fill();
        g.fillStyle = "#93dc8e"; g.beginPath(); g.moveTo(0, 650); g.quadraticCurveTo(500, 560, 1000, 660); g.lineTo(1000, 1000); g.lineTo(0, 1000); g.fill();
        g.fillStyle = "#f6e2c4"; g.beginPath(); g.moveTo(430, 1000); g.quadraticCurveTo(470, 760, 520, 640); g.lineTo(560, 640); g.quadraticCurveTo(560, 800, 640, 1000); g.fill();
        const r = rng(8); for (let i = 0; i < 40; i++) { const x = r() * 1000, y = 460 + r() * 520; circ(g, x, y, 7, ["#ff9ec7", "#fff", "#ffd84d", "#c9a9ff"][i % 4]); circ(g, x, y, 3, "#ffe680"); }
      },
      reef(g) {
        const w = g.createLinearGradient(0, 0, 0, 1000); w.addColorStop(0, "#8fe0ff"); w.addColorStop(1, "#2f7fd6"); g.fillStyle = w; g.fillRect(0, 0, 1000, 1000);
        g.fillStyle = "rgba(255,255,255,0.12)"; for (const x of [120, 400, 700]) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x + 90, 0); g.lineTo(x + 260, 1000); g.lineTo(x + 140, 1000); g.fill(); }
        g.fillStyle = "#f6dca8"; g.beginPath(); g.moveTo(0, 760); g.quadraticCurveTo(500, 700, 1000, 770); g.lineTo(1000, 1000); g.lineTo(0, 1000); g.fill();
        g.strokeStyle = "#3fbf7a"; g.lineWidth = 16; g.lineCap = "round"; for (const x of [60, 340, 640, 940]) { g.beginPath(); g.moveTo(x, 800); g.bezierCurveTo(x + 40, 700, x - 40, 640, x + 10, 560); g.stroke(); }
        circ(g, 650, 760, 60, "#9a8fb8"); circ(g, 100, 740, 50, "#8a7fa8");
        const r = rng(11); for (let i = 0; i < 24; i++) { g.strokeStyle = "rgba(255,255,255,0.6)"; g.lineWidth = 3; g.beginPath(); g.arc(r() * 1000, r() * 700, 6 + r() * 12, 0, TAU); g.stroke(); }
      },
      bedroom(g) {
        g.fillStyle = "#efe4ff"; g.fillRect(0, 0, 1000, 1000); const r = rng(4); for (let i = 0; i < 80; i++) circ(g, r() * 1000, r() * 640, 5, "#e2d2ff");
        g.fillStyle = "#2f3a78"; rr(g, 620, 60, 280, 200, 18); g.fill(); circ(g, 800, 130, 34, "#fff6c0"); circ(g, 815, 120, 30, "#2f3a78"); for (let i = 0; i < 8; i++) circ(g, 640 + r() * 240, 80 + r() * 160, 3, "#fff");
        g.strokeStyle = "#fff"; g.lineWidth = 10; rr(g, 620, 60, 280, 200, 18); g.stroke();
        g.fillStyle = "#d8b48a"; g.fillRect(0, 680, 1000, 320); g.fillStyle = "#ffc9de"; g.beginPath(); g.ellipse(500, 880, 360, 90, 0, 0, TAU); g.fill();
        g.fillStyle = "#b98ad8"; rr(g, 250, 420, 420, 220, 30); g.fill(); g.fillStyle = "#ffd6ea"; rr(g, 230, 520, 460, 170, 30); g.fill(); g.fillStyle = "#fff"; rr(g, 290, 470, 140, 70, 30); g.fill();
        g.fillStyle = "#c98f55"; g.fillRect(40, 560, 170, 130); g.fillRect(720, 410, 240, 24); g.fillRect(720, 640, 240, 24);
      },
    };
    const stk = {
      built: false, scene: "bakery", placed: {}, placedAt: {}, sel: null, drag: null, sparks: [], back: [], wig: {}, t: 0, side: 300, sx: 0, sy: 0, trayY: 0, cell: 70, bgc: null, bgKey: "", cache: {}, armReset: 0, doneAt: 0, hearts: [],
      sc() { return SCENES.find((s) => s.id === this.scene) || SCENES[0]; },
      load() { try { const v = JSON.parse(localStorage.getItem(STK_KEY) || "null"); if (!v) return; if (SCENES.some((s) => s.id === v.scene)) this.scene = v.scene; if (v.placed && typeof v.placed === "object") for (const s of SCENES) { const a = v.placed[s.id]; if (Array.isArray(a)) this.placed[s.id] = a.filter((id) => s.items.some((it) => it.id === id)); } } catch (e) {} },
      save() { try { localStorage.setItem(STK_KEY, JSON.stringify({ v: 1, scene: this.scene, placed: this.placed })); } catch (e) {} },
      pl() { return this.placed[this.scene] || (this.placed[this.scene] = []); },
      init() {
        if (this.built) return; this.built = true; this.load();
        const row = $("stkScenes");
        for (const s of SCENES) { const b = btn("stk-scene", "", s.name); b.dataset.scene = s.id; b.innerHTML = '<span aria-hidden="true">' + s.emoji + '</span><span class="stk-sclbl">' + s.name + "</span>"; b.addEventListener("click", () => { unlock(); this.pick(s.id); }); row.appendChild(b); }
        $("stkReset").addEventListener("click", () => { unlock(); this.tapReset(); });
        this.refreshUI();
      },
      pick(id) { if (!SCENES.some((s) => s.id === id)) return; this.scene = id; this.sel = null; this.drag = null; this.sparks = []; this.back = []; this.hearts = []; this.disarm(); this.save(); this.layout(); this.refreshUI(); AU.play("pop", 0.9); const s = this.sc(); say(s.emoji + " " + s.name + "! Drag each sticker to its spot ✨"); },
      refreshUI() {
        for (const b of document.querySelectorAll(".stk-scene")) { const on = b.dataset.scene === this.scene; b.classList.toggle("active", on); b.setAttribute("aria-pressed", on ? "true" : "false"); const s = SCENES.find((q) => q.id === b.dataset.scene), n = (this.placed[s.id] || []).length; b.classList.toggle("done", n === s.items.length); }
        const n = this.pl().length, tot = this.sc().items.length, p = $("stkProgress"); if (p) { p.textContent = n + " / " + tot + (n === tot ? " ✨ Complete!" : ""); p.classList.toggle("done", n === tot); }
      },
      disarm() { const b = $("stkReset"); if (this.armReset) { clearTimeout(this.armReset); this.armReset = 0; } if (b) { b.classList.remove("arm"); b.textContent = "🔄 Reset"; } },
      tapReset() {
        const b = $("stkReset");
        if (!this.pl().length) { say("This page is ready to decorate! ✨"); return; }
        if (this.armReset) { this.disarm(); this.placed[this.scene] = []; this.placedAt = {}; this.sparks = []; this.hearts = []; this.save(); this.refreshUI(); AU.play("boop"); say("Fresh page! Place your stickers again 🌟"); return; }
        b.classList.add("arm"); b.textContent = "Tap again!"; AU.play("boop"); this.armReset = setTimeout(() => this.disarm(), 2500);
      },
      layout() {
        const { W, H } = dims(), n = this.sc().items.length;
        this.cell = clamp(Math.min((W - 16) / 5.2, 100), 56, 100);
        const per = Math.max(1, Math.floor((W - 16) / this.cell)), rows = Math.ceil(n / per); this.per = per;
        const trayH = rows * this.cell + 16;
        this.side = Math.max(120, Math.min(W - 16, H - trayH - 20)); this.sx = (W - this.side) / 2;
        const free = H - trayH - this.side - 14; this.sy = 6 + Math.max(0, free / 2); this.trayY = this.sy + this.side + 8; this.trayH = trayH;
        this.bgKey = "";
      },
      resize() { this.layout(); },
      enter() { this.init(); this.layout(); this.refreshUI(); },
      leave() { this.drag = null; this.flushBack(); this.disarm(); },
      flushBack() { this.back = []; },
      // ---- sticker art (die-cut white border + gloss), cached per pixel size
      art(it, px) {
        const key = it.id + ":" + px; if (this.cache[key]) return this.cache[key];
        const a = mkCanvas(px, px), g = a.getContext("2d"), s = px * 0.72;
        g.translate(px / 2, px / 2);
        if (it.e) { g.font = Math.round(s * 0.86) + "px " + EMOJI_FONT; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText(it.e, 0, s * 0.04); }
        else ART[it.d](g, s);
        const sil = mkCanvas(px, px), sg = sil.getContext("2d"), b = Math.max(2, px * 0.05);
        for (let i = 0; i < 16; i++) { const an = i / 16 * TAU; sg.drawImage(a, Math.cos(an) * b, Math.sin(an) * b); }
        sg.globalCompositeOperation = "source-in"; sg.fillStyle = "#ffffff"; sg.fillRect(0, 0, px, px);
        const out = mkCanvas(px, px), o = out.getContext("2d");
        o.save(); o.shadowColor = "rgba(80,40,90,0.3)"; o.shadowBlur = px * 0.05; o.shadowOffsetY = px * 0.025; o.drawImage(sil, 0, 0); o.restore();
        o.drawImage(a, 0, 0);
        o.save(); o.globalCompositeOperation = "source-atop"; const gl = o.createLinearGradient(0, 0, px, px); gl.addColorStop(0, "rgba(255,255,255,0.5)"); gl.addColorStop(0.32, "rgba(255,255,255,0.1)"); gl.addColorStop(0.34, "rgba(255,255,255,0)"); gl.addColorStop(1, "rgba(255,255,255,0)"); o.fillStyle = gl; o.fillRect(0, 0, px, px); o.restore();
        const sh = mkCanvas(px, px), shg = sh.getContext("2d"); shg.drawImage(a, 0, 0); shg.globalCompositeOperation = "source-in"; shg.fillStyle = "rgba(70,50,100,0.3)"; shg.fillRect(0, 0, px, px);
        return (this.cache[key] = { img: out, sil: sh });
      },
      spotXY(it) { return [this.sx + it.x / 1000 * this.side, this.sy + it.y / 1000 * this.side, it.s / 1000 * this.side * 1.18]; },
      trayItems() { const pl = this.pl(), dragId = this.drag ? this.drag.it.id : null, list = this.sc().items.filter((it) => !pl.includes(it.id) && it.id !== dragId && !this.back.some((b) => b.it.id === it.id)); return list; },
      trayXY() {
        const { W } = dims(), pl = this.pl(), all = this.sc().items.filter((it) => !pl.includes(it.id)), per = this.per, out = [];
        all.forEach((it, i) => { const r = Math.floor(i / per), inRow = Math.min(per, all.length - r * per), x0 = (W - inRow * this.cell) / 2; out.push({ it, x: x0 + (i % per + 0.5) * this.cell, y: this.trayY + 8 + (r + 0.5) * this.cell }); });
        return out;
      },
      // ---- input: drag & drop + tap-sticker-then-tap-spot
      down(id, x, y) {
        if (this.drag) return;
        const hitT = this.trayXY().find((q) => Math.abs(q.x - x) < this.cell / 2 && Math.abs(q.y - y) < this.cell / 2);
        if (hitT) { this.drag = { pid: id, it: hitT.it, x, y, sx: x, sy: y, moved: 0 }; AU.play("boop"); return; }
        if (this.sel) { const it = this.sc().items.find((q) => q.id === this.sel); if (it && x > this.sx && x < this.sx + this.side && y > this.sy && y < this.sy + this.side) { this.tryPlace(it, x, y, true); return; } }
        const spot = this.sc().items.find((it) => { if (this.pl().includes(it.id)) return false; const [sx, sy, sz] = this.spotXY(it); return Math.hypot(x - sx, y - sy) < sz / 2; });
        if (spot) { say("Find the " + spot.n + " sticker in the tray! 🌟"); this.wig[spot.id] = 0.5; }
      },
      move(id, x, y) { const d = this.drag; if (!d || d.pid !== id) return; d.moved = Math.max(d.moved, Math.hypot(x - d.sx, y - d.sy)); d.x = x; d.y = y; },
      up(id) {
        const d = this.drag; if (!d || d.pid !== id) return; this.drag = null;
        if (d.moved < 10) { this.sel = this.sel === d.it.id ? null : d.it.id; if (this.sel) say("Now tap the " + d.it.n + " spot! ✨"); return; }
        this.tryPlace(d.it, d.x, d.y, false);
      },
      tryPlace(it, x, y, tap) {
        const [sx, sy, sz] = this.spotXY(it);
        if (Math.hypot(x - sx, y - sy) < Math.max(sz * 0.62, 36)) { this.place(it); return true; }
        if (!tap) this.back.push({ it, x, y, t: 0 });
        this.wig[it.id] = 0.5; AU.play("boop"); say("Almost! Look for the " + it.n + " shape 👀");
        return false;
      },
      place(it) {
        const pl = this.pl(); if (pl.includes(it.id)) return;
        pl.push(it.id); this.placedAt[it.id] = this.t; this.sel = null; this.save(); this.refreshUI();
        const [sx, sy] = this.spotXY(it); AU.play("pop", 0.9 + Math.random() * 0.3);
        const cols = ["#ffd84d", "#ff8fbf", "#7fd3ff", "#c9a9ff", "#9fe3a0"]; for (let i = 0; i < 12; i++) { const a = i / 12 * TAU; this.sparks.push({ x: sx, y: sy, vx: Math.cos(a) * (70 + Math.random() * 60), vy: Math.sin(a) * (70 + Math.random() * 60), t: 0, c: cols[i % 5] }); }
        if (pl.length === this.sc().items.length) { this.doneAt = this.t; setTimeout(() => AU.play("chime"), 180); say("🎉 " + this.sc().name + " complete! Amazing! ✨"); for (let i = 0; i < 16; i++) this.hearts.push({ x: this.sx + Math.random() * this.side, y: this.sy + this.side, vy: -(40 + Math.random() * 50), t: 0, c: cols[i % 5] }); }
      },
      update(dt) {
        this.t += dt;
        for (const s of this.sparks) { s.t += dt; s.x += s.vx * dt; s.y += s.vy * dt; s.vx *= 0.92; s.vy *= 0.92; } this.sparks = this.sparks.filter((s) => s.t < 0.9);
        for (const h of this.hearts) { h.t += dt; h.y += h.vy * dt; h.x += Math.sin(h.t * 2 + h.vy) * 0.4; } this.hearts = this.hearts.filter((h) => h.t < 3);
        for (const b of this.back) b.t += dt * 3.5; this.back = this.back.filter((b) => b.t < 1);
        for (const k in this.wig) { this.wig[k] -= dt; if (this.wig[k] <= 0) delete this.wig[k]; }
      },
      bg() {
        const dpr = DPR(), px = Math.round(this.side * dpr), key = this.scene + ":" + px; if (this.bgc && this.bgKey === key) return this.bgc;
        const c = mkCanvas(px, px), g = c.getContext("2d"); g.scale(px / 1000, px / 1000); BG[this.scene](g); this.bgc = c; this.bgKey = key; return c;
      },
      draw(c) {
        const { W, H } = dims(), dpr = DPR(), sc = this.sc(), pl = this.pl();
        const bgr = c.createLinearGradient(0, 0, 0, H); bgr.addColorStop(0, "#fff7fc"); bgr.addColorStop(1, "#f1e8ff"); c.fillStyle = bgr; c.fillRect(0, 0, W, H);
        c.save(); c.shadowColor = "rgba(90,50,110,0.22)"; c.shadowBlur = 16; c.shadowOffsetY = 5; rr(c, this.sx, this.sy, this.side, this.side, 22); c.fillStyle = "#fff"; c.fill(); c.restore();
        c.save(); rr(c, this.sx, this.sy, this.side, this.side, 22); c.clip(); c.drawImage(this.bg(), this.sx, this.sy, this.side, this.side);
        sc.items.forEach((it, i) => {
          const [x, y, sz] = this.spotXY(it), px = Math.round(sz * dpr), a = this.art(it, px);
          if (pl.includes(it.id)) {
            const age = this.t - (this.placedAt[it.id] != null ? this.placedAt[it.id] : -9), k = age < 0.7 ? 1 + 0.22 * Math.exp(-age * 6) * Math.sin(age * 18) : 1, s = sz * k;
            c.drawImage(a.img, x - s / 2, y - s / 2, s, s);
          } else {
            const wg = this.wig[it.id] ? Math.sin(this.wig[it.id] * 40) * 4 : 0, hl = this.sel === it.id || (this.drag && this.drag.it.id === it.id);
            c.drawImage(a.sil, x - sz / 2 + wg, y - sz / 2, sz, sz);
            if (hl) { const p = 0.5 + 0.5 * Math.sin(this.t * 4); c.strokeStyle = "rgba(255,95,168," + (0.45 + 0.35 * p).toFixed(3) + ")"; c.lineWidth = 3; c.setLineDash([7, 6]); c.beginPath(); c.arc(x, y, sz * 0.5, 0, TAU); c.stroke(); c.setLineDash([]); }
            const br = Math.max(9, sz * 0.13); c.fillStyle = "#ffffff"; c.beginPath(); c.arc(x - sz * 0.38, y - sz * 0.38, br, 0, TAU); c.fill(); c.strokeStyle = "#c9a9ff"; c.lineWidth = 2; c.stroke();
            c.fillStyle = "#7a4a9a"; c.font = "900 " + Math.round(br * 1.15) + "px -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif"; c.textAlign = "center"; c.textBaseline = "middle"; c.fillText(String(i + 1), x - sz * 0.38, y - sz * 0.38 + 1);
          }
        });
        for (const s of this.sparks) { const k = s.t / 0.9; c.globalAlpha = 1 - k; c.fillStyle = s.c; c.beginPath(); for (let i = 0; i < 10; i++) { const an = -Math.PI / 2 + i * Math.PI / 5, r = (i % 2 ? 2.5 : 6) * (1 - k * 0.4); c.lineTo(s.x + Math.cos(an) * r, s.y + Math.sin(an) * r); } c.closePath(); c.fill(); c.globalAlpha = 1; }
        if (pl.length === sc.items.length) {
          for (const h of this.hearts) { c.globalAlpha = clamp(1 - h.t / 3, 0, 1); c.font = "22px " + EMOJI_FONT; c.textAlign = "center"; c.fillText("💖", h.x, h.y); c.globalAlpha = 1; }
          const bw = Math.min(this.side * 0.7, 300), bx = this.sx + (this.side - bw) / 2, by = this.sy + 12; c.fillStyle = "rgba(255,255,255,0.92)"; rr(c, bx, by, bw, 40, 20); c.fill(); c.fillStyle = "#c0428f"; c.font = "900 18px -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif"; c.textAlign = "center"; c.textBaseline = "middle"; c.fillText("✨ Complete! ✨", bx + bw / 2, by + 21);
        }
        c.restore();
        // tray
        c.save(); rr(c, 8, this.trayY, W - 16, this.trayH - 6, 18); c.fillStyle = "rgba(255,255,255,0.8)"; c.fill(); c.strokeStyle = "#ecd3f2"; c.lineWidth = 2; c.stroke(); c.restore();
        const showIds = new Set(this.trayItems().map((it) => it.id));
        for (const q of this.trayXY()) { if (!showIds.has(q.it.id)) continue; const sz = this.cell * 0.86, a = this.art(q.it, Math.round(sz * dpr)), wg = this.wig[q.it.id] ? Math.sin(this.wig[q.it.id] * 40) * 3 : 0;
          if (this.sel === q.it.id) { c.fillStyle = "rgba(255,95,168,0.16)"; c.beginPath(); c.arc(q.x, q.y, sz * 0.52, 0, TAU); c.fill(); c.strokeStyle = "#ff5fa8"; c.lineWidth = 3; c.stroke(); }
          c.drawImage(a.img, q.x - sz / 2 + wg, q.y - sz / 2, sz, sz); }
        if (!this.trayXY().length) { c.fillStyle = "#9a6ab0"; c.font = "800 15px -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif"; c.textAlign = "center"; c.textBaseline = "middle"; c.fillText("All stickers placed! Pick another scene 🌈", W / 2, this.trayY + this.trayH / 2); }
        for (const b of this.back) { const tq = this.trayXY().find((q) => q.it.id === b.it.id); if (!tq) continue; const e = 1 - Math.pow(1 - b.t, 3), x = lerp(b.x, tq.x, e), y = lerp(b.y, tq.y, e), sz = this.cell * 0.86; c.drawImage(this.art(b.it, Math.round(sz * dpr)).img, x - sz / 2, y - sz / 2, sz, sz); }
        if (this.drag) { const d = this.drag, [, , spz] = this.spotXY(d.it), sz = Math.max(this.cell * 0.95, spz), a = this.art(d.it, Math.round(sz * dpr)); c.save(); c.shadowColor = "rgba(60,30,80,0.35)"; c.shadowBlur = 14; c.shadowOffsetY = 8; c.drawImage(a.img, d.x - sz / 2, d.y - sz / 2 - 6, sz, sz); c.restore(); }
      },
      snapshotCanvas() {
        const px = 1000, out = mkCanvas(px, px + 120), g = out.getContext("2d"), sc = this.sc();
        g.fillStyle = "#fff7fc"; g.fillRect(0, 0, px, px + 120); g.drawImage(this.bg(), 0, 120, px, px);
        g.fillStyle = "#7a3f8a"; g.font = "800 52px -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif"; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText(sc.emoji + " " + sc.name, px / 2, 62);
        for (const it of sc.items) { const sz = it.s * 1.18, a = this.art(it, 240); g.drawImage(this.pl().includes(it.id) ? a.img : a.sil, it.x - sz / 2, 120 + it.y - sz / 2, sz, sz); }
        out.__shareScale = out.width / 420; return out;
      },
      debug() { const sc = this.sc(); return { scene: this.scene, scenes: SCENES.map((s) => s.id), counts: SCENES.map((s) => s.items.length), placed: this.pl().slice(), total: sc.items.length, complete: this.pl().length === sc.items.length, progress: ($("stkProgress") || {}).textContent, spots: sc.items.map((it) => { const [x, y, s] = this.spotXY(it); return { id: it.id, x, y, s }; }), tray: this.trayXY().map((q) => ({ id: q.it.id, x: q.x, y: q.y })), box: [this.sx, this.sy, this.side, this.trayY, this.trayH] }; },
    };

    return { waxcrack: wax, stickers: stk, feel, audio: AU };
  };
})();
