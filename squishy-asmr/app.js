[... earlier output omitted: 3929 lines, 197952 characters dropped from the start ...]
  const CLO_COLORS = ["#ff9ecb", "#ff5fa8", "#ff6b6b", "#ffbf9b", "#ffe27a", "#b6e86a", "#9be8c4", "#52c7c0", "#8fd0ff", "#5a8bff", "#c6a8ff", "#9a6bff", "#ffffff", "#7a5560"];
  const CLO_PATS = [{ id: "solid", name: "Solid" }, { id: "stripes", name: "Stripes" }, { id: "dots", name: "Dots" }, { id: "hearts", name: "Hearts" }, { id: "stars", name: "Stars" }, { id: "tiedye", name: "Tie-Dye" }];
  const CLO_STICKERS = [{ id: "kitty", name: "Kitty" }, { id: "bunny", name: "Bunny" }, { id: "bear", name: "Bear" }, { id: "frog", name: "Frog" }, { id: "paw", name: "Paw" }, { id: "sparkle", name: "Sparkle" }, { id: "bow", name: "Bow" }, { id: "mochi", name: "Mochi" }, { id: "dumpling", name: "Dumpling" }, { id: "boba", name: "Boba" }, { id: "rainbow", name: "Rainbow" }];
  const CLO_ADJ = ["Cozy", "Sparkly", "Rainbow", "Sunny", "Dreamy", "Bubblegum", "Fluffy", "Starry", "Candy", "Cloudy", "Berry", "Minty"];
  const CLO_NAMES = { hoodie: "Hoodie", tee: "Tee", dress: "Dress", skirt: "Skirt", jacket: "Jacket", sneakers: "Sneakers", hat: "Beanie" };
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
  for (const k of Object.keys(GARM)) { GARM[k].p = new Path2D(GARM[k].main); GARM[k].tp = GARM[k].trims.map((t) => new Path2D(t)); GARM[k].hp = [GARM[k].p].concat(GARM[k].hit.map((t) => new Path2D(t))); }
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
    ell(c, 100, d.item === "sneakers" ? 168 : d.item === "hat" ? 162 : 197, 72, 7, "rgba(150,90,150,0.16)");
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

  function cloNewDesign() {
    return { id: "", item: "hoodie", c1: "#ff9ecb", c2: "#ffffff", pat: "solid", patches: [], name: cloSuggest("hoodie") };
  }
  function cloSuggest(item) { return CLO_ADJ[(Math.random() * CLO_ADJ.length) | 0] + " " + (CLO_NAMES[item] || "Outfit"); }
  function cloClean(v) {
    if (!v || typeof v !== "object") return null;
    const hex = (s, d) => (typeof s === "string" && /^#[0-9a-fA-F]{6}$/.test(s) ? s.toLowerCase() : d);
    const out = {
      id: typeof v.id === "string" ? v.id.slice(0, 24) : "", item: CLO_ITEMS.indexOf(v.item) >= 0 ? v.item : "hoodie",
      c1: hex(v.c1, "#ff9ecb"), c2: hex(v.c2, "#ffffff"), pat: CLO_PATS.some((p) => p.id === v.pat) ? v.pat : "solid",
      name: typeof v.name === "string" && v.name.trim() ? v.name.trim().slice(0, 26) : "My Outfit", patches: []
    };
    if (Array.isArray(v.patches)) for (const p of v.patches.slice(0, CLO_MAXP)) {
      if (p && CLO_STICKERS.some((s) => s.id === p.s) && isFinite(p.x) && isFinite(p.y)) out.patches.push({ s: p.s, x: clamp(Number(p.x), 4, 196), y: clamp(Number(p.y), 4, 196), z: [0.75, 1, 1.4].indexOf(Number(p.z)) >= 0 ? Number(p.z) : 1 });
    }
    return out;
  }
  const clo = {
    cur: null, closet: [], tab: "item", sel: "kitty", t: 0, wig: 0, drag: null, msg: "", msgT: 0, built: false, dirty: false, delArm: null, delT: 0,
    G: { ox: 0, oy: 0, sz: 200 },
    load() {
      try {
        const v = JSON.parse(localStorage.getItem(CLO_KEY) || "null");
        if (v && typeof v === "object") {
          this.cur = cloClean(v.cur);
          if (Array.isArray(v.closet)) this.closet = v.closet.map(cloClean).filter(Boolean).slice(0, 24);
        }
      } catch (e) {}
      if (!this.cur) this.cur = cloNewDesign();
    },
    save() { try { localStorage.setItem(CLO_KEY, JSON.stringify({ v: 1, cur: this.cur, closet: this.closet })); } catch (e) {} },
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
      const d = this.drag; if (!d) return;
      if (Math.hypot(x - d.sx, y - d.sy) > 6) d.moved = true;
      if (!d.moved) return;
      const [gx, gy] = this.toG(x, y); const p = this.cur.patches[d.i]; if (!p) return;
      p.x = clamp(gx + d.dx, 6, 194); p.y = clamp(gy + d.dy, 6, 194); this.dirty = true;
    },
    up() {
      const d = this.drag; if (!d) return; this.drag = null;
      const p = this.cur.patches[d.i]; if (!p) return;
      if (d.moved) { this.markDirty(); }
      else if (!d.fresh) { p.z = p.z === 1 ? 1.4 : p.z === 1.4 ? 0.75 : 1; this.markDirty(); Sound.play("pop", { vol: 0.35, rate: 1.0 + p.z * 0.2 }); }
    },
    markDirty() { this.dirty = true; this.save(); },
    setItem(it) { this.cur.item = it; if (!this.cur.nameCustom) this.cur.name = cloSuggest(it); this.wig = 1; this.markDirty(); this.renderUI(); Sound.play("pop", { vol: 0.5, rate: 1.1 }); },
    update(dt) {
      this.t += dt; if (this.wig > 0) this.wig = Math.max(0, this.wig - dt * 0.9);
      if (this.msgT > 0) this.msgT -= dt;
      if (this.delT > 0) { this.delT -= dt; if (this.delT <= 0 && this.delArm) { this.delArm = null; if (this.tab === "closet") this.renderUI(); } }
    },
    paint(c, share) {
      c.save(); c.textAlign = "center"; c.textBaseline = "middle";
      c.fillStyle = "#6e3d78"; c.font = "900 " + (W < 520 ? 21 : 27) + "px " + UIFONT;
      c.fillText("✨ " + this.cur.name + " ✨", W / 2, 24);
      const rot = share ? 0 : Math.sin(this.t * 1.3) * 0.014 + Math.sin(this.wig * 14) * this.wig * 0.07;
      const G = this.G;
      drawGarment(c, this.cur, G.ox, G.oy, G.sz, { rot, noPatches: false, sel: share || !this.drag ? -1 : this.drag.i });
      if (!share) {
        if (this.tab === "patches" && !this.cur.patches.length && this.msgT <= 0) { c.font = "800 13px " + UIFONT; c.fillStyle = "#9a6aa0"; c.fillText("Pick a patch, then tap the outfit — drag to move, tap to resize", W / 2, H - 14); }
        if (this.msgT > 0) { c.globalAlpha = clamp(this.msgT / 0.4, 0, 1); const tw = Math.min(W - 24, 280); c.fillStyle = "#ffffffee"; roundRect(c, W / 2 - tw / 2, H - 46, tw, 34, 17); c.fill(); c.fillStyle = "#d6428a"; c.font = "900 15px " + UIFONT; c.fillText(this.msg, W / 2, H - 29); c.globalAlpha = 1; }
      }
      c.restore();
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
      const TABS = [["item", "👚", "Item"], ["color", "🎨", "Color"], ["trim", "🎀", "Trim"], ["pattern", "🔶", "Pattern"], ["patches", "🏷️", "Patches"], ["closet", "👗", "Closet"]];
      tabsEl.textContent = "";
      for (const t of TABS) {
        const b = document.createElement("button"); b.type = "button"; b.className = "stab" + (this.tab === t[0] ? " active" : ""); b.dataset.tab = t[0];
        b.setAttribute("aria-label", t[2]); b.textContent = t[1] + (this.tab === t[0] ? " " + t[2] : "");
        b.addEventListener("click", () => { unlock(); this.tab = t[0]; this.renderUI(); });
        tabsEl.appendChild(b);
      }
      optsEl.textContent = ""; const d = this.cur;
      const chip = (cls, child, label, onclick, active) => { const b = document.createElement("button"); b.type = "button"; b.className = cls + (active ? " active" : ""); b.setAttribute("aria-label", label); if (child) b.appendChild(child); b.addEventListener("click", () => { unlock(); onclick(b); }); optsEl.appendChild(b); return b; };
      const lab = (txt) => { const s = document.createElement("span"); s.textContent = txt; return s; };
      if (this.tab === "item") {
        for (const it of CLO_ITEMS) {
          const wrap = document.createElement("span"); wrap.className = "clo-chipin";
          wrap.appendChild(this.thumb(34, 34, (g) => drawGarment(g, { item: it, c1: d.c1, c2: d.c2, pat: d.pat, patches: [] }, 0, 0, 34, { noPatches: true })));
          wrap.appendChild(lab(CLO_NAMES[it]));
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
        if (this.closet.length >= 24) { this.say("Closet is full — remove one first 💭"); return; }
        snap.id = "c" + Date.now().toString(36) + Math.floor(Math.random() * 1296).toString(36); d.id = snap.id; this.closet.unshift(snap);
      }
      this.dirty = false; this.save(); this.renderUI(); this.say("Saved to your closet! 👗"); Sound.chime && Sound.ac && Sound.chime(Sound.ac.currentTime + 0.02);
      burst(W / 2, H * 0.4, 26, CONFETTI, { sp0: 100, sp1: 300, max: 1.3, size: 9, up: 160, g: 360 });
    },
    leave() { this.drag = null; }
  };


  // ---------------------------------------------------------------- LEARN TO DRAW (step-by-step guided lessons, canvas artwork only)
  // Geometry lives in draw-lessons.js. Strokes are drawn to an offscreen white "paper" (the guide is a separate overlay, so the eraser never touches it).
  // 100% on-device: no camera, no photos, no network. Gallery = small canvas drawings in localStorage.
  const DRW_KEY = "saigesWorld.drawings.v1";
  const DRW_MAX = 16, DRW_UNDO = 30, DRW_PX = 900, DRW_THUMB = 520;
  const DRW_SIZES = [["S", 2.5, 7], ["M", 5, 11], ["L", 9, 17], ["XL", 15, 24]];
  const DRW_COLORS = [["Ink", "#3b2a4a"], ["Pink", "#ff8fc7"], ["Hot Pink", "#ff4fa3"], ["Red", "#ff5a5f"], ["Coral", "#ff8f6b"], ["Peach", "#ffd0a8"], ["Yellow", "#ffd84d"],
    ["Mint", "#8fe6c0"], ["Green", "#4cc26a"], ["Sky Blue", "#8fc9ff"], ["Blue", "#4f7cff"], ["Purple", "#b58cff"], ["Brown", "#9a6a45"], ["White", "#ffffff"]];
  const drw = {
    L: (window.DrawLessons && window.DrawLessons.list) || [], lesson: null, step: 0, done: false, guide: true,
    color: DRW_COLORS[0][1], size: 1, eraser: false,
    paper: null, pg: null, base: null, strokes: [], cur: null, pid: null, cleared: null, dirty: false,
    A: 280, ox: 0, oy: 0, S: 1, t: 0, built: false, armClear: 0, armDel: null, gallery: [],
    // ---- setup
    initPaper() {
      if (this.paper) return;
      const mk = () => { const c = document.createElement("canvas"); c.width = c.height = DRW_PX; const g = c.getContext("2d"); g.fillStyle = "#fff"; g.fillRect(0, 0, DRW_PX, DRW_PX); return c; };
      this.paper = mk(); this.base = mk(); this.pg = this.paper.getContext("2d"); this.pg.setTransform(DRW_PX / 300, 0, 0, DRW_PX / 300, 0, 0);
      this.pg.lineCap = this.pg.lineJoin = "round";
    },
    buildUI() {
      if (this.built) return; this.built = true;
      const mkBtn = (cls, txt, label) => { const b = document.createElement("button"); b.type = "button"; b.className = cls; b.textContent = txt; if (label) b.setAttribute("aria-label", label); return b; };
      const les = $("drwLessons");
      for (const L of this.L.concat([{ id: "free", name: "Free Draw", emoji: "✏️" }])) {
        const b = mkBtn("cbn-tab drw-tab", "", L.name); b.dataset.id = L.id; b.title = L.name;
        const e = document.createElement("span"); e.className = "cbn-tab-emoji"; e.textContent = L.emoji;
        const n = document.createElement("span"); n.className = "cbn-tab-name"; n.textContent = L.name;
        b.append(e, n); b.addEventListener("click", () => { unlock(); this.pickLesson(L.id); }); les.appendChild(b);
      }
      const cols = $("drwColors");
      for (const [name, hex] of DRW_COLORS) {
        const b = mkBtn("drw-sw", "", name); b.dataset.c = hex; b.style.setProperty("--c", hex); b.setAttribute("aria-pressed", "false");
        b.addEventListener("click", () => { unlock(); this.color = hex; this.eraser = false; this.refreshTools(); Sound.play("pop", { vol: 0.25, rate: 1.2 }); });
        cols.appendChild(b);
      }
      const sz = $("drwSizes");
      DRW_SIZES.forEach(([n, w, px], i) => {
        const b = mkBtn("drw-size", "", "Brush " + n); b.dataset.i = String(i); b.setAttribute("aria-pressed", "false");
        const d = document.createElement("i"); d.style.width = d.style.height = px + "px"; b.appendChild(d);
        b.addEventListener("click", () => { unlock(); this.size = i; this.refreshTools(); Sound.play("pop", { vol: 0.2, rate: 1 + i * 0.1 }); });
        sz.appendChild(b);
      });
      $("drwEraser").addEventListener("click", () => { unlock(); this.eraser = !this.eraser; this.refreshTools(); Sound.play("pop", { vol: 0.25, rate: 0.9 }); });
      $("drwUndo").addEventListener("click", () => { unlock(); this.undo(); });
      $("drwClear").addEventListener("click", () => { unlock(); this.tapClear(); });
      $("drwSave").addEventListener("click", () => { unlock(); this.saveToGallery(); });
      $("drwGalBtn").addEventListener("click", () => { unlock(); this.openGallery(!$("drwGallery").hidden ? false : true); });
      $("drwGalClose").addEventListener("click", () => this.openGallery(false));
      $("drwBack").addEventListener("click", () => { unlock(); this.go(-1); });
      $("drwNext").addEventListener("click", () => { unlock(); this.go(1); });
      $("drwGuide").addEventListener("click", () => { unlock(); this.guide = !this.guide; this.refreshSteps(); Sound.play("pop", { vol: 0.25, rate: 1 }); });
    },
    // ---- lesson / steps
    cur_() { return this.lesson ? window.DrawLessons.byId[this.lesson] : null; },
    pickLesson(id) {
      const had = this.dirty && this.strokes.length;
      if (id === (this.lesson || "free") && !this.done) return;
      this.lesson = id === "free" ? null : id; this.step = 0; this.done = false;
      if (had) { this.clearPaper(); this.say("Fresh paper! Tap ↩ Undo to get your drawing back 💖"); }
      this.refreshSteps(); Sound.play("pop", { vol: 0.35, rate: 1.1 });
    },
    go(d) {
      const L = this.cur_(); if (!L) return;
      const n = L.steps.length;
      if (d > 0) {
        if (this.done) { this.celebrate(); return; }
        if (this.step >= n - 1) { this.done = true; this.celebrate(); }
        else { this.step++; Sound.play("pop", { vol: 0.35, rate: 1.15 + this.step * 0.05 }); }
      } else {
        if (this.done) this.done = false; else if (this.step > 0) this.step--;
        Sound.play("pop", { vol: 0.3, rate: 0.85 });
      }
      this.refreshSteps();
    },
    refreshSteps() {
      const L = this.cur_(), free = !L, n = L ? L.steps.length : 0;
      for (const b of document.querySelectorAll(".drw-tab")) { const on = b.dataset.id === (this.lesson || "free"); b.classList.toggle("active", on); b.setAttribute("aria-pressed", on ? "true" : "false"); if (on && b.scrollIntoView) { const p = $("drwLessons"); p.scrollLeft = Math.max(0, b.offsetLeft - (p.clientWidth - b.offsetWidth) / 2); } }
      $("drwStep").textContent = free ? "Free Draw ✏️" : "Step " + (this.done ? n : this.step + 1) + "/" + n;
      $("drwTip").textContent = free ? "Draw anything you can imagine! 🌟" : this.done ? "Amazing! You drew a " + L.name + "! 🎉 Color it in, then save it!" : L.steps[this.step].tip;
      $("drwBack").disabled = free || (!this.done && this.step === 0);
      $("drwNext").disabled = free;
      $("drwNext").textContent = !free && (this.step === n - 1 || this.done) ? "Finish! 🎉" : "Next Step ▶";
      $("drwGuide").disabled = free; $("drwGuide").setAttribute("aria-pressed", this.guide ? "true" : "false");
      $("drwGuide").textContent = this.guide ? "👁️ Guide On" : "🙈 Guide Off";
    },
    refreshTools() {
      for (const b of document.querySelectorAll(".drw-sw")) { const on = !this.eraser && b.dataset.c === this.color; b.classList.toggle("active", on); b.setAttribute("aria-pressed", on ? "true" : "false"); }
      for (const b of document.querySelectorAll(".drw-size")) { const on = Number(b.dataset.i) === this.size; b.classList.toggle("active", on); b.setAttribute("aria-pressed", on ? "true" : "false"); }
      const e = $("drwEraser"); e.classList.toggle("active", this.eraser); e.setAttribute("aria-pressed", this.eraser ? "true" : "false");
      $("drwUndo").disabled = !(this.strokes.length || this.cleared);
      $("drwGalBtn").querySelector(".drw-count").textContent = this.gallery.length ? String(this.gallery.length) : "";
    },
    say(msg) { const h = $("hint"); h.textContent = msg; h.classList.remove("hide"); clearTimeout(this.sayT); this.sayT = setTimeout(() => h.classList.add("hide"), 2400); },
    // ---- paper / strokes
    repaint() {
      const g = this.pg; g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(this.base, 0, 0); g.restore();
      for (const s of this.strokes) this.renderStroke(g, s);
    },
    renderStroke(g, s) {
      const p = s.p; g.strokeStyle = g.fillStyle = s.e ? "#ffffff" : s.c; g.lineWidth = s.w;
      if (p.length === 1) { g.beginPath(); g.arc(p[0][0], p[0][1], s.w / 2, 0, TAU); g.fill(); return; }
      g.beginPath(); g.moveTo(p[0][0], p[0][1]);
      for (let i = 1; i < p.length - 1; i++) g.quadraticCurveTo(p[i][0], p[i][1], (p[i][0] + p[i + 1][0]) / 2, (p[i][1] + p[i + 1][1]) / 2);
      g.lineTo(p[p.length - 1][0], p[p.length - 1][1]); g.stroke();
    },
    clearPaper() {
      // keep one level of "undo clear"
      const keep = document.createElement("canvas"); keep.width = keep.height = DRW_PX; keep.getContext("2d").drawImage(this.paper, 0, 0);
      this.cleared = this.strokes.length ? keep : null;
      this.strokes = []; this.cur = null; this.dirty = false;
      const b = this.base.getContext("2d"); b.fillStyle = "#fff"; b.fillRect(0, 0, DRW_PX, DRW_PX); this.repaint(); this.refreshTools();
    },
    undo() {
      if (this.strokes.length) { this.strokes.pop(); this.repaint(); this.dirty = this.strokes.length > 0; }
      else if (this.cleared) { const b = this.base.getContext("2d"); b.drawImage(this.cleared, 0, 0); this.cleared = null; this.repaint(); this.dirty = true; }
      else return;
      Sound.play("pop", { vol: 0.3, rate: 0.8 }); this.refreshTools();
    },
    tapClear() {
      const b = $("drwClear");
      if (this.armClear) {
        clearTimeout(this.armClear); this.armClear = 0; b.classList.remove("arm"); b.textContent = "🗑️ Clear";
        this.clearPaper(); Sound.play("pop", { vol: 0.4, rate: 0.7 }); this.say("Fresh paper! ✨"); return;
      }
      b.classList.add("arm"); b.textContent = "Tap again!"; Sound.play("pop", { vol: 0.2, rate: 0.9 });
      this.armClear = setTimeout(() => { this.armClear = 0; b.classList.remove("arm"); b.textContent = "🗑️ Clear"; }, 2500);
    },
    toLocal(x, y) { return [(x - this.ox) / this.S, (y - this.oy) / this.S]; },
    down(id, x, y) {
      if (this.pid !== null) return;
      const [lx, ly] = this.toLocal(x, y);
      if (lx < 0 || ly < 0 || lx > 300 || ly > 300) return;
      this.pid = id;
      const w = DRW_SIZES[this.size][1] * (this.eraser ? 2 : 1);
      this.cur = { c: this.color, w, e: this.eraser, p: [[lx, ly]] };
      const g = this.pg; g.strokeStyle = g.fillStyle = this.eraser ? "#ffffff" : this.color; g.lineWidth = w;
      g.beginPath(); g.arc(lx, ly, w / 2, 0, TAU); g.fill();
    },
    move(id, x, y) {
      if (id !== this.pid || !this.cur) return;
      const s = this.cur, p = s.p; let [lx, ly] = this.toLocal(x, y);
      lx = clamp(lx, 0, 300); ly = clamp(ly, 0, 300);
      const q = p[p.length - 1]; if (Math.hypot(lx - q[0], ly - q[1]) < 0.7) return;
      p.push([lx, ly]); const n = p.length, g = this.pg;
      g.strokeStyle = g.fillStyle = s.e ? "#ffffff" : s.c; g.lineWidth = s.w; g.beginPath();
      if (n === 2) { g.moveTo(p[0][0], p[0][1]); g.lineTo((p[0][0] + p[1][0]) / 2, (p[0][1] + p[1][1]) / 2); }
      else { g.moveTo((p[n - 3][0] + p[n - 2][0]) / 2, (p[n - 3][1] + p[n - 2][1]) / 2); g.quadraticCurveTo(p[n - 2][0], p[n - 2][1], (p[n - 2][0] + p[n - 1][0]) / 2, (p[n - 2][1] + p[n - 1][1]) / 2); }
      g.stroke();
    },
    up(id) {
      if (id !== this.pid) return;
      this.pid = null; const s = this.cur; this.cur = null; if (!s) return;
      if (s.p.length > 1) { const n = s.p.length, g = this.pg; g.strokeStyle = s.e ? "#ffffff" : s.c; g.lineWidth = s.w; g.beginPath(); g.moveTo((s.p[n - 2][0] + s.p[n - 1][0]) / 2, (s.p[n - 2][1] + s.p[n - 1][1]) / 2); g.lineTo(s.p[n - 1][0], s.p[n - 1][1]); g.stroke(); }
      this.strokes.push(s); this.dirty = true; this.cleared = null;
      if (this.strokes.length > DRW_UNDO) { const old = this.strokes.shift(); const b = this.base.getContext("2d"); b.save(); b.setTransform(DRW_PX / 300, 0, 0, DRW_PX / 300, 0, 0); b.lineCap = b.lineJoin = "round"; this.renderStroke(b, old); b.restore(); }
      this.refreshTools();
    },
    // ---- celebration
    celebrate() {
      this.refreshSteps();
      for (let k = 0; k < 6; k++) setTimeout(() => { if (mode === "draw") { burst(rand(W * 0.12, W * 0.88), rand(H * 0.08, H * 0.5), 26, CONFETTI, { sp0: 120, sp1: 380, max: 1.6, size: 10, up: 220, g: 380 }); for (let j = 0; j < 5; j++) sparkle(rand(W * 0.1, W * 0.9), rand(H * 0.1, H * 0.7), j % 2 ? "#fff7c2" : "#ff8fc7"); } }, k * 200);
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
      this.gallery.push({ id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6), lesson: L ? L.name : "Free Draw", emoji: L ? L.emoji : "✏️", ts: new Date().toISOString(), img: this.thumbURL() });
      while (this.gallery.length > DRW_MAX) this.gallery.shift();
      const ok = this.persistGallery(); this.dirty = false; this.refreshTools(); this.renderGallery();
      this.say(ok ? "Saved to your Art Gallery! 🖼️💖" : "Oops, no room to save 💭");
      if (ok) { burst(W / 2, H * 0.4, 22, CONFETTI, { sp0: 100, sp1: 300, max: 1.2, size: 9, up: 160, g: 360 }); if (Sound.ac && Sound.enabled) Sound.chime(Sound.ac.currentTime + 0.02); }
    },
    openGallery(open) { $("drwGallery").hidden = !open; if (open) this.renderGallery(); },
    renderGallery() {
      const grid = $("drwGrid"); grid.textContent = ""; this.armDel = null;
      $("drwGalTitle").textContent = "🖼️ My Art Gallery (" + this.gallery.length + "/" + DRW_MAX + ")";
      if (!this.gallery.length) { const p = document.createElement("p"); p.className = "drw-empty"; p.textContent = "No drawings yet. Tap 💾 Save to keep one! ✨"; grid.appendChild(p); return; }
      for (const it of this.gallery.slice().reverse()) {
        const w = document.createElement("div"); w.className = "drw-item";
        const b = document.createElement("button"); b.type = "button"; b.className = "drw-open"; b.setAttribute("aria-label", "Open " + it.lesson + " drawing");
        const im = document.createElement("img"); im.alt = it.lesson; im.src = it.img; im.width = 120; im.height = 120;
        const cap = document.createElement("span"); const d = new Date(it.ts); cap.textContent = (it.emoji || "") + " " + it.lesson + " · " + (isNaN(d) ? "" : (d.getMonth() + 1) + "/" + d.getDate());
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
        this.clearPaper(); const b = this.base.getContext("2d"); b.drawImage(img, 0, 0, DRW_PX, DRW_PX); this.repaint(); this.cleared = null; this.dirty = false;
        this.openGallery(false); this.refreshTools(); this.say("Loaded " + it.lesson + "! 🎨");
      };
      img.src = it.img;
    },
    // ---- lifecycle
    enter() {
      this.initPaper(); this.buildUI(); this.loadGallery(); this.layout(); this.refreshSteps(); this.refreshTools();
      if (!this.lesson && !this.entered) { this.entered = true; this.lesson = "cat"; this.refreshSteps(); }
    },
    leave() { this.pid = null; this.cur = null; this.openGallery(false); },
    layout() { const m = 8; this.A = Math.max(120, Math.min(W, H) - m * 2); this.S = this.A / 300; this.ox = (W - this.A) / 2; this.oy = (H - this.A) / 2; },
    resize() { this.layout(); },
    update(dt) { this.t += dt; },
    draw(c) {
      if (!this.paper) return;
      const r = 14, x = this.ox, y = this.oy, A = this.A;
      c.save();
      c.shadowColor = "rgba(160,100,160,0.28)"; c.shadowBlur = 14; c.shadowOffsetY = 4; c.fillStyle = "#fff";
      c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + A, y, x + A, y + A, r); c.arcTo(x + A, y + A, x, y + A, r); c.arcTo(x, y + A, x, y, r); c.arcTo(x, y, x + A, y, r); c.closePath(); c.fill();
      c.shadowColor = "transparent"; c.clip();
      c.drawImage(this.paper, x, y, A, A);
      const L = this.cur_();
      if (L && this.guide) { c.translate(x, y); c.scale(this.S, this.S); window.DrawLessons.paintGuide(c, L, this.done ? L.steps.length : this.step, this.t); }
      c.restore();
    },
    // clean artwork on a framed card for the 📸 Share picture (no guide, no camera)
    snapshotCanvas() {
      const out = document.createElement("canvas"); out.width = 1000; out.height = 1140; const g = out.getContext("2d");
      const L = this.cur_(), title = (L ? L.emoji + " " + L.name : "✏️ My Drawing");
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
  const modes = { mochi, popit, slime, plush: plush3dMode, dumplings, noodles, tower, avatar: avatarMode, maker, color: cbn, clickers: clk, clothing: clo, draw: drw };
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
    color: "Pick a color, then tap its numbers!",
    clickers: "Tap the animal faces — click, clack & pop!",
    clothing: "Design your outfit — pick, color & add patches!",
    draw: "Trace the dotted guide, step by step!",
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
    resize();
    modes[m].enter();
    const h = $("hint"); h.textContent = hints[m] || ""; h.classList.remove("hide");
    clearTimeout(setMode.t); setMode.t = setTimeout(() => h.classList.add("hide"), 2800);
  }

  // ---------------------------------------------------------------- pointer input (2D canvas)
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
  $("unboxBtn").addEventListener("click", () => { unlock(); if (mode !== "dumplings") setMode("dumplings"); dumplings.startUnbox(); });
  Sound.setEnabled(Sound.enabled);

  // ---------------------------------------------------------------- Main Menu hub
  const hubEl = $("hub");
  function showHub() {
    unlock();
    if (mode !== "mochi") setMode("mochi");
    document.body.classList.add("on-hub");
    hubEl.hidden = false; hubEl.scrollTop = 0;
    $("hint").classList.add("hide");
  }
  function enterGame(m, opts) {
    unlock();
    document.body.classList.remove("on-hub");
    hubEl.hidden = true;
    setMode(m);
    if (opts && opts.unbox) dumplings.startUnbox();
  }
  for (const c of document.querySelectorAll(".hubcard")) c.addEventListener("click", () => {
    const go = c.dataset.go;
    if (go === "unbox") enterGame("dumplings", { unbox: true }); else enterGame(go);
    Sound.play("pop", { vol: 0.45, rate: 1.1 });
  });
  $("menuBtn").addEventListener("click", () => { showHub(); Sound.play("pop", { vol: 0.35, rate: 0.9 }); });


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
  const APP_BUILD_VERSION = "2026-12-21-saiges-world-1";
  window.APP_BUILD_VERSION = APP_BUILD_VERSION;
  const RELOAD_GUARD_KEY = "__reloadedBuild";
  let pendingVersion = null;
  let lastResumeCheckAt = 0;
  let reloadingNow = false;

  function showUpdateIndicator(ver) {
    const btn = $("updateBtn");
    if (!btn) return;
    const hasUpdate = Boolean(ver && ver !== APP_BUILD_VERSION);
    pendingVersion = hasUpdate ? ver : null;
    btn.hidden = !hasUpdate;
  }
  async function clearStaleCaches() {
    // Only Cache Storage + service workers. localStorage (custom squishies, avatar, ideas, sound) is never touched.
    try {
      if (window.caches && caches.keys) {
        const keys = await caches.keys();
        await Promise.all(keys.map((k) => caches.delete(k)));
      }
      if (navigator.serviceWorker && navigator.serviceWorker.getRegistrations) {
        const regs = await navigator.serviceWorker.getRegistrations();
        await Promise.all(regs.map((r) => r.unregister()));
      }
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
  $("updateBtn").addEventListener("click", async () => {
    await clearStaleCaches();
    const v = pendingVersion || String(Date.now());
    location.replace(location.pathname + "?v=" + encodeURIComponent(v));
  });
  // Cold start
  resumeCheck(true);
  // iOS Home Screen reopen / bfcache restore
  window.addEventListener("pageshow", (e) => { resumeCheck(Boolean(e && e.persisted)); });
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") resumeCheck(false);
  });
  window.addEventListener("focus", () => { resumeCheck(false); });
  // Mid-session: show the green down-arrow only
  setInterval(() => checkForUpdate(null, { autoReload: false }), 30 * 1000);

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
    "mxwqw29t-vhwu4k": { status: "Completed" }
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
  requestAnimationFrame(frame);

  // Debug/test hook (read-only state + local test helpers; no data leaves the device)
  window.__cbn = cbn;
  window.__clk = clk;
  window.__clo = clo;
  window.__drw = drw;
  window.__squishy = {
    get mode() { return mode; },
    get frames() { return frames; },
    buildVersion: APP_BUILD_VERSION,
    checkUpdate: checkForUpdate,
    setMode, showHub, enterGame,
    sound: Sound,
    popit, mochi, slime, slimeStudio: { open: openSlimeStudio, load: loadCustomSlimes }, plush: plush3dMode, dumplings, noodles, tower, maker,
    ideasBase: IDEAS_BASE
  };
})();
