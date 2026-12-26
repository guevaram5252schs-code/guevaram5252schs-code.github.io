/* xmas7: shared, world-agnostic "Play First, Learn by Accident" learning module.
   1) Color by Number "Brain Spark" math clues (Classic / Sprout 4-6 / Explorer 7-8 / Creator 9-10)
   2) Art Studio Color Mixing Bowl + Warm/Cool mood presets
   3) Slime & Squishy Shop Recipe Lab (fraction scoops) + Play-Coin Register (making change)
   No names, no network, no speech, no timers, no grades. Sounds are soft Web Audio chimes routed
   through the app's existing master gain and H.870 peak limiter. Settings are stored under a key
   derived from this app's own folder, so each app keeps its own settings. */
(function () {
  "use strict";
  if (window.Xmas7Learn) return;
  const $ = (id) => document.getElementById(id);
  const SQ = () => window.__squishy || null;
  const mode = () => { const s = SQ(); return s ? s.mode : ""; };
  const SEG = (location.pathname.split("/").filter(Boolean)[0] || "app");
  const PREF_KEY = SEG + ".learn.v1";
  const el = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; };
  const btn = (cls, txt, label) => { const b = el("button", cls, txt); b.type = "button"; if (label) b.setAttribute("aria-label", label); return b; };
  const calm = () => !!(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);

  // ---------------- prefs (per app folder)
  let prefs = { brain: "classic", mix: null };
  try { const v = JSON.parse(localStorage.getItem(PREF_KEY) || "null"); if (v && typeof v === "object") prefs = Object.assign(prefs, v); } catch (e) {}
  const savePrefs = () => { try { localStorage.setItem(PREF_KEY, JSON.stringify(prefs)); } catch (e) {} };

  // ---------------- soft chimes through the existing limiter
  function chime(notes, vol) {
    try {
      const s = SQ(), S = s && s.sound; if (!S || !S.enabled) return;
      S.init(); const ac = S.ac; if (!ac || !S.master) return;
      const t0 = ac.currentTime;
      notes.forEach((f, i) => {
        const o = ac.createOscillator(), g = ac.createGain(), t = t0 + i * 0.09;
        o.type = "sine"; o.frequency.setValueAtTime(f, t);
        g.gain.setValueAtTime(0.001, t); g.gain.exponentialRampToValueAtTime(vol || 0.16, t + 0.012); g.gain.exponentialRampToValueAtTime(0.001, t + 0.28);
        o.connect(g); g.connect(S.master); o.start(t); o.stop(t + 0.3);
      });
    } catch (e) {}
  }
  const coinChime = () => chime([1568, 2093], 0.12);
  const happyChime = () => chime([784, 988, 1175, 1568], 0.14);
  const softChime = () => chime([523], 0.08);

  // ---------------- play coins (existing shop economy; key discovered, never hard-coded per person)
  function coinKey() { try { for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k && /\.playCoins\.v1$/.test(k)) return k; } } catch (e) {} return null; }
  function addCoins(n) {
    const x6 = window.__x6, k = coinKey();
    if (x6 && x6.econ) {
      x6.econ.coins = (Number(x6.econ.coins) || 0) + n; x6.econ.earned = (Number(x6.econ.earned) || 0) + n;
      if (k) { try { localStorage.setItem(k, JSON.stringify(x6.econ)); } catch (e) {} }
      const c = $("x6ShopCoins"); if (c) c.textContent = "🪙 " + x6.econ.coins;
      return x6.econ.coins;
    }
    return null;
  }

  function wobble(node) { if (!node || calm()) return; node.classList.remove("x7-wobble"); void node.offsetWidth; node.classList.add("x7-wobble"); setTimeout(() => node.classList.remove("x7-wobble"), 600); }
  function sparkleBurst(host) {
    if (!host || calm()) return;
    for (let i = 0; i < 8; i++) { const s = el("span", "x7-spark", "✨"); s.style.left = (10 + Math.random() * 80) + "%"; s.style.top = (20 + Math.random() * 50) + "%"; s.style.animationDelay = (i * 0.05) + "s"; host.appendChild(s); setTimeout(() => s.remove(), 1100); }
  }

  // ====================================================================== 1) BRAIN SPARK
  const LEVELS = [["classic", "🔢 Classic"], ["sprout", "🌱 Sprout (4–6)"], ["explorer", "🧭 Explorer (7–8)"], ["creator", "🚀 Creator (9–10)"]];
  if (!LEVELS.some((l) => l[0] === prefs.brain)) prefs.brain = "classic";
  const dots = (n) => { let s = ""; for (let i = 0; i < n; i++) s += "•"; return s || "0"; };
  function clueFor(level, n, salt) {
    n = Number(n) || 0;
    const pick = (salt + n) % 2;
    if (level === "sprout") {
      if (n <= 1) return pick ? "•" : "1";
      const a = 1 + ((salt * 3 + n) % (n - 1));
      return pick && n <= 6 ? dots(a) + " + " + dots(n - a) : a + " + " + (n - a);
    }
    if (level === "explorer") {
      if (pick && n >= 2) { for (let f = 2; f <= 5; f++) if (n % f === 0 && n / f >= 2) return f + " × " + (n / f); }
      if ((salt + n) % 3 === 0) { const k = 10 + ((salt * 7) % 30); return (n + k) + " − " + k; }
      const k = 4 + ((salt * 5) % 9); return (n + k) + " + " + (6 + (salt % 5)) + " − " + (k + 6 + (salt % 5));
    }
    if (level === "creator") {
      const kind = (salt + n) % 3;
      if (kind === 0 && n >= 1) { const d = 2 + ((salt * 3) % 6); return (n * d) + " ÷ " + d; }
      if (kind === 1 && n >= 2) { for (let f = 2; f <= 6; f++) if (n % f === 0 && n / f >= 2) return f + " × " + (n / f); return "2 × " + n + " ÷ 2"; }
      const k = 6 + ((salt * 5) % 9); return (n + k) + " − " + k; // regrouping subtraction
    }
    return String(n);
  }
  const brain = { misses: {}, scaffold: null, solved: 0, clueSalt: {} };
  let brainBar = null, scaffoldBox = null;

  function buildBrainUI() {
    const tools = $("colorTools"); if (!tools || $("x7BrainBar")) return;
    brainBar = el("div", "x7-brainbar"); brainBar.id = "x7BrainBar";
    const lab = el("span", "x7-brainlbl", "✨ Brain Spark"); brainBar.appendChild(lab);
    const grp = el("div", "x7-pills"); grp.setAttribute("role", "group"); grp.setAttribute("aria-label", "Brain Spark math clues level");
    for (const [id, txt] of LEVELS) {
      const b = btn("x7-pill", txt, "Brain Spark: " + txt.replace(/^\S+\s/, "")); b.dataset.level = id;
      b.addEventListener("click", () => setLevel(id));
      grp.appendChild(b);
    }
    brainBar.appendChild(grp);
    const bar = tools.querySelector(".cbn-bar");
    if (bar && bar.nextSibling) tools.insertBefore(brainBar, bar.nextSibling); else tools.appendChild(brainBar);
    scaffoldBox = el("div", "x7-scaffold"); scaffoldBox.id = "x7Scaffold"; scaffoldBox.hidden = true; scaffoldBox.setAttribute("role", "status");
    brainBar.appendChild(scaffoldBox);
    refreshBrainUI();
  }
  function refreshBrainUI() {
    if (!brainBar) return;
    for (const b of brainBar.querySelectorAll(".x7-pill")) { const on = b.dataset.level === prefs.brain; b.classList.toggle("on", on); b.setAttribute("aria-pressed", on ? "true" : "false"); }
    if (prefs.brain === "classic" && scaffoldBox) scaffoldBox.hidden = true;
  }
  function setLevel(id) {
    prefs.brain = id; savePrefs(); brain.scaffold = null;
    const cbn = window.__cbn;
    if (id !== "classic" && cbn && cbn.style !== "numbers") { const nb = $("cbnModeNum"); if (nb) nb.click(); }
    refreshBrainUI(); refreshCluePalette(); softChime();
  }
  const active = () => prefs.brain !== "classic" && window.__cbn && window.__cbn.style === "numbers";

  function saltOf(cbn, i) { return (cbn.tpl ? cbn.tpl.id.length : 1) + i; }
  function refreshCluePalette() {
    const cbn = window.__cbn; if (!cbn) return;
    for (const b of document.querySelectorAll("#cbnPalette .cbn-sw")) {
      const n = Number(b.dataset.n), bb = b.querySelector("b"); if (!bb) continue;
      bb.textContent = String(n);
      b.classList.remove("x7-clue");
    }
    if (scaffoldBox && (!active() || !brain.scaffold)) scaffoldBox.hidden = true;
  }

  function showScaffold(cbn, i) {
    if (!scaffoldBox) return;
    const r = cbn.regions[i], n = r.n, clue = clueFor(prefs.brain, n, saltOf(cbn, i));
    scaffoldBox.textContent = "";
    scaffoldBox.appendChild(el("span", "x7-scf-clue", clue + " ="));
    const arr = el("span", "x7-scf-dots");
    const m = clue.match(/^(\d+) × (\d+)$/);
    if (m) { const rows = Number(m[1]), cols = Number(m[2]); arr.style.gridTemplateColumns = "repeat(" + cols + ", 12px)"; for (let k = 0; k < rows * cols; k++) arr.appendChild(el("i")); }
    else { arr.style.gridTemplateColumns = "repeat(" + Math.min(5, Math.max(1, n)) + ", 12px)"; for (let k = 0; k < n; k++) arr.appendChild(el("i")); }
    scaffoldBox.appendChild(arr);
    scaffoldBox.appendChild(el("span", "x7-scf-ans", "color " + n + " 🎨"));
    scaffoldBox.hidden = false;
  }

  function hookCbn() {
    const cbn = window.__cbn; if (!cbn || cbn.__x7) return; cbn.__x7 = true;
    const origPaint = cbn.paint;
    cbn.paint = function (c, clean) {
      if (clean || !active()) return origPaint.call(this, c, clean);
      const self = this, ft = c.fillText, st = c.strokeText;
      const labels = new Map();
      for (let i = 0; i < self.regions.length; i++) { const r = self.regions[i]; for (const l of r.ls || []) labels.set(l[0] + "," + l[1], i); }
      const swap = function (orig) {
        return function (txt, x, y, mw) {
          const i = labels.get(x + "," + (y - 0.5));
          if (i != null && String(txt) === String(self.regions[i].n)) {
            const clue = clueFor(prefs.brain, self.regions[i].n, saltOf(self, i));
            const f = c.font, size = parseFloat((f.match(/(\d+(?:\.\d+)?)px/) || [0, 12])[1]);
            const scale = clue.length > 9 ? 0.42 : clue.length > 7 ? 0.48 : clue.length > 5 ? 0.56 : clue.length > 3 ? 0.68 : clue.length > 2 ? 0.8 : 1;
            if (scale < 1) c.font = f.replace(/(\d+(?:\.\d+)?)px/, (Math.max(6, size * scale)).toFixed(1) + "px");
            const out = orig.call(c, clue, x, y, mw); c.font = f; return out;
          }
          return orig.call(c, txt, x, y, mw);
        };
      };
      c.fillText = swap(ft); c.strokeText = swap(st);
      try { origPaint.call(this, c, clean); } finally { c.fillText = ft; c.strokeText = st; }
      // scaffold glow on the hinted region
      if (brain.scaffold && brain.scaffold.tpl === (self.tpl && self.tpl.id) && !self.filled[brain.scaffold.i]) {
        const r = self.regions[brain.scaffold.i]; if (!r) return;
        c.save(); c.translate(self.ox, self.oy); c.scale(self.S, self.S);
        c.lineWidth = 4; c.strokeStyle = "#ffb703"; c.setLineDash([3, 5]); c.stroke(self.paths[brain.scaffold.i]); c.setLineDash([]);
        c.restore();
      }
    };
    const origDown = cbn.downNum;
    cbn.downNum = function (id, x, y) {
      if (!active() || !this.tpl) return origDown.call(this, id, x, y);
      const [tx, ty] = this.toLocal(x, y);
      let i = (tx < 0 || ty < 0 || tx > 300 || ty > 300) ? -1 : this.hit(tx, ty);
      if (i >= 0 && !(this.regions[i].n === this.sel && !this.filled[i])) { const near = this.findNear(tx, ty); if (near >= 0) i = near; }
      if (i >= 0 && !this.filled[i]) {
        const r = this.regions[i], key = this.tpl.id + ":" + i;
        if (r.n !== this.sel) {
          brain.misses[key] = (brain.misses[key] || 0) + 1;
          if (brain.misses[key] >= 2) { brain.scaffold = { tpl: this.tpl.id, i }; showScaffold(this, i); }
          wobble($("stage") || document.querySelector("canvas"));
        } else {
          const helped = brain.misses[key] >= 2;
          delete brain.misses[key];
          if (brain.scaffold && brain.scaffold.i === i) { brain.scaffold = null; if (scaffoldBox) scaffoldBox.hidden = true; }
          brain.solved++;
          setTimeout(() => { addCoins(helped ? 1 : 2); happyChime(); const c = $("x7BrainBar"); sparkleBurst(c); }, 0);
        }
      }
      return origDown.call(this, id, x, y);
    };
    const origPal = cbn.buildPalette;
    cbn.buildPalette = function () { const out = origPal.call(this); refreshCluePalette(); return out; };
    const origStyle = cbn.refreshStyleUI;
    cbn.refreshStyleUI = function () { const out = origStyle.call(this); if (brainBar) brainBar.classList.toggle("x7-paintmode", this.style !== "numbers"); refreshCluePalette(); return out; };
  }

  // ====================================================================== 2) COLOR MIXING BOWL
  const BASES = [["Red", "#e53935"], ["Yellow", "#fdd835"], ["Blue", "#1e6fe0"], ["White", "#ffffff"], ["Black", "#2b2340"], ["Orange", "#fb8c00"], ["Green", "#43a047"], ["Purple", "#8e44ad"]];
  const NAMED = { "blue+red": ["Purple", "#8e44ad"], "red+yellow": ["Orange", "#fb8c00"], "blue+yellow": ["Green", "#43a047"], "red+white": ["Pink", "#f48fb1"], "blue+white": ["Light Blue", "#90caf9"], "white+yellow": ["Light Yellow", "#fff59d"], "black+red": ["Dark Red", "#8e1b18"], "black+blue": ["Navy", "#123a7a"], "black+yellow": ["Olive", "#8a8a1f"] };
  function hex2rgb(h) { h = h.replace("#", ""); return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)]; }
  function rgb2hex(c) { return "#" + c.map((v) => { const s = Math.round(Math.max(0, Math.min(255, v))).toString(16); return s.length < 2 ? "0" + s : s; }).join(""); }
  function mixColors(a, b) {
    if (!a) return b; if (!b) return a;
    const na = a[0].toLowerCase(), nb = b[0].toLowerCase(), key = [na, nb].sort().join("+");
    if (NAMED[key]) return { name: NAMED[key][0], hex: NAMED[key][1] };
    if (na === nb) return { name: a[0], hex: a[1] };
    const ca = hex2rgb(a[1]), cb = hex2rgb(b[1]);
    if (nb === "white" || na === "white") { const c = nb === "white" ? ca : cb; return { name: "Light " + (nb === "white" ? a[0] : b[0]), hex: rgb2hex(c.map((v) => v + (255 - v) * 0.5)) }; }
    if (nb === "black" || na === "black") { const c = nb === "black" ? ca : cb; return { name: "Dark " + (nb === "black" ? a[0] : b[0]), hex: rgb2hex(c.map((v) => v * 0.55)) }; }
    return { name: a[0] + " + " + b[0], hex: rgb2hex(ca.map((v, i) => (v + cb[i]) / 2)) };
  }
  const WARM = [["Red", "#e53935"], ["Orange", "#fb8c00"], ["Sunny Yellow", "#fdd835"], ["Coral", "#ff7043"], ["Peach", "#ffab91"], ["Warm Pink", "#f06292"]];
  const COOL = [["Blue", "#1e6fe0"], ["Green", "#43a047"], ["Purple", "#8e44ad"], ["Teal", "#009688"], ["Sky", "#4fc3f7"], ["Lavender", "#b39ddb"]];
  const mix = { slots: [null, null], open: false };
  let mixPanel = null, mixBtn = null;

  function studioOn() { return document.body.classList.contains("stu") && (mode() === "draw" || mode() === "colorpop"); }
  function buildMixUI() {
    const bottom = $("stuBottom"); if (!bottom || $("x7MixBtn")) return;
    mixBtn = btn("stu-btn x7-mixbtn", "🥣", "Color Mixing Bowl"); mixBtn.id = "x7MixBtn"; mixBtn.setAttribute("aria-expanded", "false");
    const row = bottom.querySelector(".stu-row2") || bottom; row.appendChild(mixBtn);
    mixBtn.addEventListener("click", () => { mix.open = !mix.open; renderMix(); softChime(); });
    mixPanel = el("div", "x7-mix"); mixPanel.id = "x7MixPanel"; mixPanel.hidden = true; mixPanel.setAttribute("role", "dialog"); mixPanel.setAttribute("aria-label", "Color Mixing Bowl");
    document.body.appendChild(mixPanel);
    renderMix();
  }
  function loadBrush(hex) {
    const stu = window.__stu; if (!stu) return;
    try { stu.setBase(hex); } catch (e) {}
  }
  function renderMix() {
    if (!mixPanel) return;
    mixPanel.hidden = !mix.open; mixBtn.setAttribute("aria-expanded", mix.open ? "true" : "false"); mixBtn.classList.toggle("on", mix.open);
    if (!mix.open) return;
    mixPanel.textContent = "";
    const head = el("div", "x7-mix-head");
    head.appendChild(el("strong", "", "🥣 Color Mixing Bowl"));
    const close = btn("x7-x", "✓", "Close the mixing bowl"); close.addEventListener("click", () => { mix.open = false; renderMix(); });
    head.appendChild(close); mixPanel.appendChild(head);
    const bowl = el("div", "x7-bowlrow");
    const slotEl = (k) => { const s = el("span", "x7-slot"); const v = mix.slots[k]; if (v) { s.style.background = v[1]; s.title = v[0]; } else s.classList.add("empty"); s.setAttribute("aria-label", v ? "Slot " + (k + 1) + ": " + v[0] : "Slot " + (k + 1) + " empty"); return s; };
    bowl.appendChild(slotEl(0)); bowl.appendChild(el("span", "x7-op", "+")); bowl.appendChild(slotEl(1)); bowl.appendChild(el("span", "x7-op", "="));
    const res = mix.slots[0] && mix.slots[1] ? mixColors(mix.slots[0], mix.slots[1]) : null;
    const out = el("span", "x7-slot x7-result"); if (res) out.style.background = res.hex; else out.classList.add("empty");
    bowl.appendChild(out);
    const use = btn("x7-use", res ? "Use " + res.name + " 🖌️" : "Pick 2 colors", "Load the mixed color onto my brush"); use.id = "x7MixUse"; use.disabled = !res;
    use.addEventListener("click", () => { if (!res) return; loadBrush(res.hex); happyChime(); sparkleBurst(mixPanel); });
    bowl.appendChild(use);
    mixPanel.appendChild(bowl);
    const blobs = el("div", "x7-blobs"); blobs.setAttribute("role", "group"); blobs.setAttribute("aria-label", "Base colors to mix");
    for (const b of BASES) {
      const bb = btn("x7-blob", "", b[0]); bb.style.background = b[1]; bb.dataset.name = b[0];
      bb.addEventListener("click", () => { if (!mix.slots[0] || (mix.slots[0] && mix.slots[1])) mix.slots = [b, null]; else mix.slots[1] = b; coinChime(); renderMix(); });
      blobs.appendChild(bb);
    }
    const clr = btn("x7-clear", "↺", "Empty the bowl"); clr.addEventListener("click", () => { mix.slots = [null, null]; renderMix(); });
    blobs.appendChild(clr);
    mixPanel.appendChild(blobs);
    const moods = el("div", "x7-moods");
    for (const [id, label, list] of [["warm", "🔥 Warm", WARM], ["cool", "❄️ Cool", COOL]]) {
      const wrap = el("div", "x7-mood");
      const mb = btn("x7-moodbtn", label, label.replace(/^\S+\s/, "") + " colors"); mb.dataset.mood = id;
      const sw = el("span", "x7-moodsw");
      for (const [nm, hex] of list) { const s = btn("x7-msw", "", nm); s.style.background = hex; s.dataset.c = hex; s.addEventListener("click", () => { loadBrush(hex); coinChime(); }); sw.appendChild(s); }
      mb.addEventListener("click", () => { loadBrush(list[0][1]); softChime(); tip.textContent = id === "warm" ? "Warm colors pop forward; cool colors feel calm 🔥" : "Cool colors feel calm; warm colors pop forward ❄️"; });
      wrap.append(mb, sw); moods.appendChild(wrap);
    }
    mixPanel.appendChild(moods);
    var tip = el("p", "x7-tip", "Warm colors pop forward; cool colors feel calm"); tip.id = "x7MoodTip";
    mixPanel.appendChild(tip);
  }

  // ====================================================================== 3) SHOP: RECIPE LAB + PLAY-COIN REGISTER
  const FR = { 1: "1/4", 2: "1/2", 3: "3/4", 4: "1 cup" };
  const SCOOPS = [[1, "1/4"], [2, "1/2"], [3, "3/4"], [4, "1 cup"]];
  const INGR = [["galaxy glitter", "🌌"], ["snow", "❄️"], ["foam beads", "🫧"], ["star sprinkles", "⭐"]];
  const lab = { open: false, step: "recipe", target: 2, got: 0, ing: INGR[0], price: 325, paid: 500, change: 0, done: false, orders: 0 };
  let labPanel = null;

  function money(c) { return c >= 100 || c % 100 === 0 && c >= 100 ? "$" + (c / 100).toFixed(2) : c < 100 ? c + "¢" : "$" + (c / 100).toFixed(2); }
  function newRecipe() {
    const targets = [2, 3, 4, 1]; lab.target = targets[lab.orders % targets.length]; lab.got = 0; lab.ing = INGR[lab.orders % INGR.length];
    const bills = [[325, 500], [7, 10], [150, 200], [60, 100], [275, 300], [40, 50]];
    const b = bills[lab.orders % bills.length]; lab.price = b[0]; lab.paid = b[1]; lab.change = 0; lab.done = false; lab.step = "recipe";
  }
  function buildShopUI() {
    const host = $("x6Tools"); if (!host) return;
    if (mode() !== "shop") { if (labPanel) labPanel.hidden = true; return; }
    if (!$("x7LabBtn")) {
      const row = el("div", "x7-shoprow"); row.id = "x7ShopRow";
      const b1 = btn("x7-shopbtn", "🧪 Recipe Lab", "Recipe Lab: fraction scoops"); b1.id = "x7LabBtn";
      const b2 = btn("x7-shopbtn", "🪙 Play-Coin Register", "Play-Coin Register: make change"); b2.id = "x7RegBtn";
      b1.addEventListener("click", () => { newRecipe(); lab.open = true; renderLab(); softChime(); });
      b2.addEventListener("click", () => { newRecipe(); lab.step = "register"; lab.open = true; renderLab(); softChime(); });
      row.append(b1, b2); host.appendChild(row);
    }
    if (!labPanel) {
      labPanel = el("div", "x7-lab"); labPanel.id = "x7Lab"; labPanel.hidden = true; labPanel.setAttribute("role", "dialog"); labPanel.setAttribute("aria-label", "Recipe Lab and Play-Coin Register");
      document.body.appendChild(labPanel);
    }
    labPanel.hidden = !lab.open;
  }
  function renderLab() {
    buildShopUI(); if (!labPanel) return;
    labPanel.hidden = !lab.open; if (!lab.open) return;
    labPanel.textContent = "";
    const card = el("div", "x7-card"); labPanel.appendChild(card);
    const head = el("div", "x7-mix-head");
    head.appendChild(el("strong", "", lab.step === "recipe" ? "🧪 Recipe Lab" : "🪙 Play-Coin Register"));
    const x = btn("x7-x", "✕", "Close"); x.addEventListener("click", () => { lab.open = false; labPanel.hidden = true; });
    head.appendChild(x); card.appendChild(head);
    if (lab.step === "recipe") renderRecipe(card); else renderRegister(card);
  }
  function renderRecipe(card) {
    card.appendChild(el("p", "x7-order", "Customer order: " + FR[lab.target] + " cup of " + lab.ing[0] + " " + lab.ing[1]));
    const wrap = el("div", "x7-cupwrap");
    const cup = el("div", "x7-cup"); cup.id = "x7Cup"; cup.setAttribute("aria-label", "Measuring cup filled to " + (lab.got ? FR[Math.min(4, lab.got)] : "0"));
    const fill = el("div", "x7-cupfill"); fill.style.height = Math.min(100, lab.got * 25) + "%"; cup.appendChild(fill);
    for (const q of [1, 2, 3, 4]) { const ln = el("span", "x7-cupline" + (q === lab.target ? " target" : ""), FR[q]); ln.style.bottom = q * 25 + "%"; cup.appendChild(ln); }
    wrap.appendChild(cup);
    const side = el("div", "x7-scoops");
    side.appendChild(el("span", "x7-scooplbl", "Tap scoops to pour:"));
    for (const [q, txt] of SCOOPS) {
      const s = btn("x7-scoop", "🥄 " + txt, "Scoop " + txt + " cup"); s.dataset.q = String(q);
      s.addEventListener("click", () => {
        if (lab.got + q > 4) { wobble(cup); softChime(); msg.textContent = "That's more than a full cup! Tap ↺ to pour back and try again."; return; }
        lab.got += q; coinChime(); renderLab();
      });
      side.appendChild(s);
    }
    const reset = btn("x7-scoop x7-pour", "↺ Pour back", "Pour back and start again"); reset.addEventListener("click", () => { lab.got = 0; renderLab(); });
    side.appendChild(reset);
    wrap.appendChild(side); card.appendChild(wrap);
    const eq = el("p", "x7-eq"); eq.id = "x7Eq";
    eq.textContent = lab.got ? "In the cup: " + FR[Math.min(4, lab.got)] + (lab.got === 2 ? "  (1/4 + 1/4 fills the 1/2 line!)" : "") : "Empty cup";
    card.appendChild(eq);
    const msg = el("p", "x7-msg"); msg.id = "x7LabMsg"; card.appendChild(msg);
    if (lab.got === lab.target) {
      msg.textContent = "Perfect! Exactly " + FR[lab.target] + " cup ✨";
      const nx = btn("x7-next", "🪙 Next: Play-Coin Register", "Go to the Play-Coin Register"); nx.id = "x7ToRegister";
      nx.addEventListener("click", () => { lab.step = "register"; happyChime(); renderLab(); });
      card.appendChild(nx);
    } else if (lab.got > lab.target) { msg.textContent = "A little too much! Tap ↺ Pour back and try again."; wobble(cup); }
    else if (lab.got > 0) msg.textContent = "Keep going! Fill up to the " + FR[lab.target] + " line.";
  }
  function renderRegister(card) {
    const due = lab.paid - lab.price;
    card.appendChild(el("p", "x7-order", "Price: " + money(lab.price) + "  ·  Customer pays with " + money(lab.paid)));
    const disp = el("div", "x7-display"); disp.id = "x7RegDisplay";
    disp.textContent = money(lab.price + lab.change);
    card.appendChild(disp);
    card.appendChild(el("p", "x7-eq", "Change so far: " + money(lab.change) + " of " + money(due)));
    const tray = el("div", "x7-given"); tray.id = "x7Given"; card.appendChild(tray);
    const coins = el("div", "x7-coins");
    for (const [v, txt, cls] of [[1, "1¢", "penny"], [5, "5¢", "nickel"], [10, "10¢", "dime"], [25, "25¢", "quarter"], [100, "$1", "dollar"]]) {
      const c = btn("x7-coin " + cls, txt, "Play coin " + txt); c.dataset.v = String(v);
      c.addEventListener("click", () => {
        if (lab.done) return;
        if (lab.change + v > due) { wobble(disp); softChime(); msg.textContent = "That's a bit too much change. Try a smaller coin!"; return; }
        lab.change += v; if (!Array.isArray(lab.given)) lab.given = []; lab.given.push(txt);
        coinChime();
        if (lab.change === due) { lab.done = true; }
        renderLab();
      });
      coins.appendChild(c);
    }
    card.appendChild(coins);
    for (const t of lab.given || []) tray.appendChild(el("span", "x7-givencoin", t));
    const msg = el("p", "x7-msg"); msg.id = "x7RegMsg"; card.appendChild(msg);
    const back = btn("x7-scoop x7-pour", "↺ Start change over", "Start the change over"); back.addEventListener("click", () => { lab.change = 0; lab.given = []; lab.done = false; renderLab(); });
    card.appendChild(back);
    if (lab.done) {
      disp.classList.add("x7-done");
      msg.textContent = money(lab.price) + " → " + money(lab.paid) + "! Perfect change ✨ +3 🪙";
      if (!lab.awarded) { lab.awarded = true; addCoins(3); happyChime(); sparkleBurst(card); }
      const nx = btn("x7-next", "🐰 Next customer", "Next customer order"); nx.id = "x7NextOrder";
      nx.addEventListener("click", () => { lab.orders++; lab.awarded = false; lab.given = []; newRecipe(); renderLab(); });
      card.appendChild(nx);
    } else lab.awarded = false;
  }

  // ====================================================================== boot + keep UI in sync
  function sync() {
    buildBrainUI(); hookCbn(); buildMixUI(); buildShopUI();
    const m = mode();
    if (brainBar) brainBar.hidden = m !== "color";
    if (mixBtn) { const on = studioOn(); mixBtn.hidden = !on; if (!on && mix.open) { mix.open = false; renderMix(); } }
    if (labPanel && m !== "shop") { labPanel.hidden = true; lab.open = false; }
  }
  function boot() {
    sync();
    const host = $("x6Tools");
    if (host && window.MutationObserver) new MutationObserver(() => { if (mode() === "shop") buildShopUI(); }).observe(host, { childList: true });
    setInterval(sync, 500);
    window.Xmas7Learn = {
      prefs, setLevel, clueFor, mixColors, addCoins,
      state: () => ({ brain: prefs.brain, misses: Object.assign({}, brain.misses), scaffold: brain.scaffold, solved: brain.solved, mixOpen: mix.open, slots: mix.slots.map((s) => s && s[0]), lab: Object.assign({}, lab), prefKey: PREF_KEY }),
      openMix: () => { mix.open = true; renderMix(); },
      setSlots: (a, b) => { mix.slots = [BASES.find((x) => x[0] === a) || null, BASES.find((x) => x[0] === b) || null]; renderMix(); },
    };
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot); else boot();
})();
