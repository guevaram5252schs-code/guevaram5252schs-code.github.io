/* Melody's World - Fashion Doll Dress-Up Studio (layered SVG art, same-origin, no external assets)
   The design reference: polished illustrated fashion dolls + visual icon picker.
   Kid-safe HARD RULE: the doll ALWAYS wears a modest pastel tee + leggings base under every outfit. */
(function () {
  "use strict";
  const host = document.getElementById("avatar3dHost");
  const tabsEl = document.getElementById("avatarTabs");
  const optsEl = document.getElementById("avatarOpts");
  if (!host || !tabsEl || !optsEl) return;

  const SAVE_KEY = "squishyWorld.avatar.v1";
  const CLOSET_KEY = "squishyWorld.closet.v1";
  const NS = "http://www.w3.org/2000/svg";
  const CX = 200;

  // ------------------------------------------------------------------ catalogs
  const SKINS = [
    { id: "fair", name: "Peach", hex: "#ffe0cc" },
    { id: "ivory", name: "Ivory", hex: "#f8d3ae" },
    { id: "honey", name: "Honey", hex: "#e6b388" },
    { id: "caramel", name: "Caramel", hex: "#c98f60" },
    { id: "warm", name: "Warm Brown", hex: "#9c6640" },
    { id: "deep", name: "Espresso", hex: "#6e432b" },
  ];
  const HAIR_STYLES = [
    { id: "waves", name: "Long Waves" },
    { id: "ponytail", name: "High Ponytail" },
    { id: "braids", name: "Twin Braids" },
    { id: "bob", name: "Layered Bob" },
    { id: "curly", name: "Curly Volume" },
    { id: "buns", name: "Space Buns" },
  ];
  const HAIR_COLORS = [
    { id: "chestnut", name: "Warm Brown", hex: "#7a4a2c" },
    { id: "black", name: "Espresso Black", hex: "#2b2430" },
    { id: "blonde", name: "Golden Blonde", hex: "#f0c968" },
    { id: "auburn", name: "Auburn Red", hex: "#b04a2c" },
    { id: "pink", name: "Soft Pink", hex: "#ff9ccc" },
    { id: "lavender", name: "Lavender", hex: "#bda0ff" },
    { id: "mint", name: "Mint", hex: "#7fe0c4" },
    { id: "sky", name: "Sky Blue", hex: "#7cc8ff" },
  ];
  const EYE_COLORS = [
    { id: "brown", name: "Brown", hex: "#8a5230" },
    { id: "hazel", name: "Hazel", hex: "#a67c3a" },
    { id: "blue", name: "Blue", hex: "#4f9be8" },
    { id: "green", name: "Green", hex: "#4fae7a" },
    { id: "violet", name: "Violet", hex: "#9a6fe0" },
    { id: "gray", name: "Gray", hex: "#7f8fa6" },
  ];
  const FACES = [
    { id: "happy", name: "Happy Smile" },
    { id: "grin", name: "Warm Grin" },
    { id: "wink", name: "Sweet Wink" },
    { id: "starry", name: "Starry-Eyed" },
  ];
  const TOPS = [
    { id: "tee", name: "Crewneck Tee" },
    { id: "hoodie", name: "Cozy Hoodie" },
    { id: "jacket", name: "Varsity Jacket" },
    { id: "dress", name: "Skater Dress" },
    { id: "cardigan", name: "Cardigan + Tee" },
    { id: "sporty", name: "Sporty Track Set" },
  ];
  const BOTTOMS = [
    { id: "jeans", name: "Classic Jeans" },
    { id: "leggings", name: "Cozy Leggings" },
    { id: "skirt", name: "Pleated Skirt" },
    { id: "joggers", name: "Tapered Joggers" },
  ];
  const SHOES = [
    { id: "sneakers", name: "Sneakers" },
    { id: "hightops", name: "High-Tops" },
    { id: "maryjanes", name: "Mary Janes" },
    { id: "boots", name: "Ankle Boots" },
  ];
  const EXTRAS = [
    { id: "none", name: "None" },
    { id: "bow", name: "Hair Bow" },
    { id: "headphones", name: "Headphones" },
    { id: "glasses", name: "Round Glasses" },
    { id: "backpack", name: "Mini Backpack" },
    { id: "clips", name: "Hair Clips" },
    { id: "necklace", name: "Star Necklace" },
  ];
  const BUDDIES = [
    { id: "none", name: "None" },
    { id: "mochi", name: "Mochi" },
    { id: "kitty", name: "Kitty" },
    { id: "dumpling", name: "Dumpling" },
    { id: "noodle", name: "Noodle Cup" },
  ];
  const PATTERNS = [
    { id: "solid", name: "Solid" },
    { id: "dots", name: "Polka Dots" },
    { id: "stripes", name: "Stripes" },
    { id: "plaid", name: "Plaid" },
    { id: "stars", name: "Stars" },
    { id: "hearts", name: "Hearts" },
    { id: "ombre", name: "Pastel Ombre" },
  ];
  const COLORS = [
    { id: "pink", name: "Pink", hex: "#ff94c8" },
    { id: "lavender", name: "Lavender", hex: "#bda0ff" },
    { id: "mint", name: "Mint", hex: "#7de6c4" },
    { id: "sky", name: "Sky", hex: "#7ecaff" },
    { id: "butter", name: "Yellow", hex: "#ffe07d" },
    { id: "coral", name: "Peach", hex: "#ffa68a" },
    { id: "berry", name: "Berry", hex: "#d973b5" },
    { id: "cream", name: "Cream", hex: "#fff3e0" },
    { id: "denim", name: "Denim", hex: "#5b86c4" },
    { id: "navy", name: "Navy", hex: "#3d4a78" },
    { id: "red", name: "Cherry", hex: "#ef5d6e" },
    { id: "white", name: "White", hex: "#ffffff" },
  ];
  const SHOE_COLORS = COLORS.filter((c) => c.id !== "denim");

  const CATS = [
    { id: "skin", label: "Skin", icon: "skin", steps: [] },
    { id: "hair", label: "Hair", icon: "hair", steps: ["style", "color"] },
    { id: "face", label: "Face", icon: "face", steps: ["style", "color"] },
    { id: "top", label: "Tops", icon: "top", steps: ["style", "pattern", "color"] },
    { id: "bottom", label: "Bottoms", icon: "bottom", steps: ["style", "pattern", "color"] },
    { id: "shoes", label: "Shoes", icon: "shoes", steps: ["style", "color"] },
    { id: "extra", label: "Extras", icon: "extra", steps: ["style", "color"] },
    { id: "buddy", label: "Buddy", icon: "buddy", steps: [] },
    { id: "closet", label: "Closet", icon: "closet", steps: [] },
  ];

  const DEFAULT_STATE = {
    skin: "ivory", hair: "waves", hairColor: "chestnut", eyeColor: "brown", face: "happy",
    outfit: "hoodie", outfitColor: "lavender", outfitPattern: "solid",
    bottoms: "jeans", bottomsColor: "denim", bottomsPattern: "solid",
    shoes: "sneakers", shoesColor: "white", extra: "bow", extraColor: "pink", buddy: "mochi",
  };

  const LISTS = {
    skin: SKINS, hair: HAIR_STYLES, hairColor: HAIR_COLORS, eyeColor: EYE_COLORS, face: FACES,
    outfit: TOPS, outfitColor: COLORS, outfitPattern: PATTERNS,
    bottoms: BOTTOMS, bottomsColor: COLORS, bottomsPattern: PATTERNS,
    shoes: SHOES, shoesColor: SHOE_COLORS, extra: EXTRAS, extraColor: COLORS, buddy: BUDDIES,
  };
  // Older saved keys -> new keys (never throw, always fall back to defaults)
  const MIGRATE = {
    hair: { long: "waves", pigtails: "braids" },
    outfit: { sweater: "cardigan", overalls: "jacket" },
    bottoms: { skirtLeggings: "skirt", shortsLeggings: "leggings" },
    shoes: { flats: "maryjanes" },
    extra: { beanie: "bow", sunhat: "clips" },
    face: { giggles: "grin" },
  };

  function normalize(raw) {
    const s = { ...DEFAULT_STATE };
    if (raw && typeof raw === "object") {
      for (const k of Object.keys(DEFAULT_STATE)) {
        let v = raw[k];
        if (typeof v !== "string") continue;
        if (MIGRATE[k] && MIGRATE[k][v]) v = MIGRATE[k][v];
        if (LISTS[k].some((x) => x.id === v)) s[k] = v;
      }
    }
    return s;
  }
  function loadState() {
    try { return normalize(JSON.parse(localStorage.getItem(SAVE_KEY) || "null")); } catch (_) { return { ...DEFAULT_STATE }; }
  }
  function saveState() { try { localStorage.setItem(SAVE_KEY, JSON.stringify(state)); } catch (_) {} }
  function loadCloset() {
    try {
      const v = JSON.parse(localStorage.getItem(CLOSET_KEY) || "[]");
      if (!Array.isArray(v)) return [];
      return v.filter((x) => x && typeof x === "object").map((x, i) => ({ name: String(x.name || "Look " + (i + 1)).slice(0, 24), state: normalize(x.state) })).slice(-12);
    } catch (_) { return []; }
  }
  function saveCloset() { try { localStorage.setItem(CLOSET_KEY, JSON.stringify(closet)); } catch (_) {} }

  let state = loadState();
  let closet = loadCloset();
  let undoStack = [], redoStack = [];
  let activeCat = "top";
  let activeStep = "style";

  const findBy = (arr, id) => arr.find((x) => x.id === id) || arr[0];
  const clone = (o) => JSON.parse(JSON.stringify(o));

  function playTapSound(kind, rate) {
    const sq = window.__squishy;
    if (sq && sq.sound) { try { sq.sound.init(); sq.sound.play(kind, { vol: 0.6, rate }); } catch (_) {} }
  }

  // ------------------------------------------------------------------ color helpers
  function hexRgb(h) { h = h.replace("#", ""); return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)]; }
  function rgbHex(r, g, b) { const f = (v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, "0"); return "#" + f(r) + f(g) + f(b); }
  function shade(h, amt) { // amt<0 darker, >0 lighter
    const [r, g, b] = hexRgb(h);
    if (amt < 0) return rgbHex(r * (1 + amt), g * (1 + amt), b * (1 + amt));
    return rgbHex(r + (255 - r) * amt, g + (255 - g) * amt, b + (255 - b) * amt);
  }
  function mix(a, b, t) { const A = hexRgb(a), B = hexRgb(b); return rgbHex(A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t, A[2] + (B[2] - A[2]) * t); }

  // ------------------------------------------------------------------ svg helpers
  let uid = 0;
  function E(tag, attrs, parent) {
    const n = document.createElementNS(NS, tag);
    if (attrs) for (const k in attrs) if (attrs[k] !== undefined && attrs[k] !== null) n.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(n);
    return n;
  }
  const LINE = "#5b3a52";
  function P(parent, d, fill, o) {
    o = o || {};
    return E("path", { d, fill: fill === undefined ? "none" : fill, stroke: o.stroke === undefined ? LINE : o.stroke, "stroke-width": o.sw === undefined ? 2.2 : o.sw, "stroke-linejoin": "round", "stroke-linecap": "round", opacity: o.op, transform: o.tf, "clip-path": o.clip }, parent);
  }
  function C(parent, cx, cy, r, fill, o) { o = o || {}; return E("circle", { cx, cy, r, fill, stroke: o.stroke, "stroke-width": o.sw, opacity: o.op }, parent); }
  function EL(parent, cx, cy, rx, ry, fill, o) { o = o || {}; return E("ellipse", { cx, cy, rx, ry, fill, stroke: o.stroke, "stroke-width": o.sw, opacity: o.op, transform: o.tf }, parent); }

  // mirror a left-side path (x<200) to the right side
  function mirrorD(d) {
    // supports M/L/C/Q/Z with absolute coords
    const toks = d.match(/[MLCQZ]|-?\d*\.?\d+/g) || [];
    let out = "", i = 0, cmd = "";
    while (i < toks.length) {
      const t = toks[i];
      if (/[MLCQZ]/.test(t)) { cmd = t; out += t + " "; i++; continue; }
      const n = cmd === "C" ? 3 : cmd === "Q" ? 2 : 1;
      for (let k = 0; k < n; k++) {
        const x = parseFloat(toks[i++]), y = parseFloat(toks[i++]);
        out += (2 * CX - x) + " " + y + " ";
      }
    }
    return out.trim();
  }

  // ------------------------------------------------------------------ pattern fills
  function patternFill(defs, base, pattern) {
    if (!pattern || pattern === "solid") return base;
    const id = "fp" + (++uid);
    if (pattern === "ombre") {
      const g = E("linearGradient", { id, x1: 0, y1: 0, x2: 0, y2: 1 }, defs);
      E("stop", { offset: "0", "stop-color": shade(base, 0.45) }, g);
      E("stop", { offset: "0.55", "stop-color": base }, g);
      E("stop", { offset: "1", "stop-color": mix(base, "#c9b6ff", 0.45) }, g);
      return "url(#" + id + ")";
    }
    const light = shade(base, 0.55), dark = shade(base, -0.22), accent = mix(base, "#ffffff", 0.75);
    const p = E("pattern", { id, patternUnits: "userSpaceOnUse", width: 18, height: 18 }, defs);
    E("rect", { width: 18, height: 18, fill: base }, p);
    if (pattern === "dots") {
      C(p, 5, 5, 2.6, accent); C(p, 14, 14, 2.6, accent);
    } else if (pattern === "stripes") {
      E("rect", { x: 0, y: 0, width: 18, height: 5, fill: accent }, p);
      E("rect", { x: 0, y: 9, width: 18, height: 2, fill: dark, opacity: 0.5 }, p);
    } else if (pattern === "plaid") {
      E("rect", { x: 0, y: 0, width: 6, height: 18, fill: dark, opacity: 0.35 }, p);
      E("rect", { x: 0, y: 0, width: 18, height: 6, fill: dark, opacity: 0.35 }, p);
      E("rect", { x: 8, y: 0, width: 1.6, height: 18, fill: accent, opacity: 0.9 }, p);
      E("rect", { x: 0, y: 8, width: 18, height: 1.6, fill: accent, opacity: 0.9 }, p);
    } else if (pattern === "stars") {
      star(p, 5, 5, 3.6, accent); star(p, 14, 14, 3.6, accent);
    } else if (pattern === "hearts") {
      heart(p, 5, 5.5, 3.4, accent); heart(p, 14, 14.5, 3.4, accent);
    }
    void light;
    return "url(#" + id + ")";
  }
  function star(parent, cx, cy, r, fill, o) {
    let d = "";
    for (let i = 0; i < 10; i++) {
      const rr = i % 2 ? r * 0.45 : r, a = -Math.PI / 2 + (i * Math.PI) / 5;
      d += (i ? "L" : "M") + (cx + Math.cos(a) * rr).toFixed(2) + " " + (cy + Math.sin(a) * rr).toFixed(2) + " ";
    }
    return P(parent, d + "Z", fill, o || { stroke: "none", sw: 0 });
  }
  function heart(parent, cx, cy, r, fill, o) {
    const d = "M" + cx + " " + (cy + r * 0.9) + " C" + (cx - r * 1.4) + " " + (cy - r * 0.1) + " " + (cx - r * 0.7) + " " + (cy - r * 1.2) + " " + cx + " " + (cy - r * 0.35) +
      " C" + (cx + r * 0.7) + " " + (cy - r * 1.2) + " " + (cx + r * 1.4) + " " + (cy - r * 0.1) + " " + cx + " " + (cy + r * 0.9) + " Z";
    return P(parent, d, fill, o || { stroke: "none", sw: 0 });
  }

  // ------------------------------------------------------------------ body geometry (left half; right is mirrored)
  const G = {
    leg: "M168 350 C162 392 163 432 166 470 C167 492 167 506 168 520 L189 520 C189 500 190 482 191 466 C193 430 195 392 197 356 Z",
    arm: "M156 216 C146 226 142 240 142 254 C140 282 137 306 135 330 C134 340 134 346 135 352 L147 352 C148 344 148 338 149 330 C151 306 154 282 157 258 C159 244 162 232 168 224 Z",
    hand: "M134.5 350 C132 356 131.5 364 133 370 C134 375 137 378 140.5 377.5 C144 377 146.5 373 147 367 C147.5 361 147 355 146.5 350 Z",
    thumb: "M146 354 C150 356 151 361 149 365",
    torso: "M156 212 C168 207 184 205 200 205 C216 205 232 207 244 212 C240 222 236 232 234 244 C232 258 234 270 237 282 C240 294 244 306 246 318 L154 318 C156 306 160 294 163 282 C166 270 168 258 166 244 C164 232 160 222 156 212 Z",
    neck: "M190 172 L190 206 C194 211 206 211 210 206 L210 172 Z",
    head: "M200 62 C228 62 244 82 244 108 C244 128 238 146 226 160 C218 170 209 177 200 178 C191 177 182 170 174 160 C162 146 156 128 156 108 C156 82 172 62 200 62 Z",
  };

  function skinPalette(hex) {
    return { base: hex, shade: shade(hex, -0.13), line: mix(hex, "#5a2a3a", 0.55), blush: mix("#ff7fa8", hex, 0.35) };
  }

  // ------------------------------------------------------------------ HAIR
  function hairPalette(hex) {
    return { base: hex, dark: shade(hex, -0.25), darker: shade(hex, -0.42), light: shade(hex, 0.32), shine: shade(hex, 0.62), line: mix(hex, "#2a1424", 0.6) };
  }
  const CAP = "M152 118 C148 76 170 54 200 54 C230 54 252 76 248 118 C246 104 240 92 232 86 C224 96 212 100 200 92 C190 100 176 98 168 86 C160 92 154 104 152 118 Z";

  function hairSides(g, st, hp) {
    const o = { stroke: hp.line, sw: 2.2 };
    const s = st.hair;
    if (s === "waves") {
      for (const side of [-1, 1]) {
        const gg = E("g", side === 1 ? { transform: "translate(400 0) scale(-1 1)" } : {}, g);
        P(gg, "M156 100 C146 130 150 170 142 206 C138 226 144 246 140 262 C152 258 160 246 158 228 C156 200 160 170 164 140 C166 124 164 110 162 100 Z", hp.base, o);
        P(gg, "M150 140 C148 170 150 200 146 232", "none", { stroke: hp.dark, sw: 1.5, op: 0.55 });
      }
    } else if (s === "bob") {
      for (const side of [-1, 1]) {
        const gg = E("g", side === 1 ? { transform: "translate(400 0) scale(-1 1)" } : {}, g);
        P(gg, "M156 100 C150 124 150 156 154 184 C156 194 164 196 168 188 C164 160 164 130 166 108 Z", hp.base, o);
      }
    } else if (s === "curly") {
      for (const side of [-1, 1]) {
        const x = 200 + side * 50;
        [[x, 118, 15], [x + side * 2, 146, 15], [x - side * 2, 174, 14], [x - side * 6, 198, 12]].forEach(([cx, cy, r], i) => {
          C(g, cx, cy, r, i % 2 ? shade(hp.base, -0.05) : hp.base, { stroke: hp.line, sw: 2 });
          P(g, "M" + (cx - 5) + " " + cy + " q5 -7 10 0", "none", { stroke: hp.dark, sw: 1.4, op: 0.6 });
        });
      }
      [[170, 84, 12], [190, 78, 12], [212, 78, 12], [232, 86, 12]].forEach(([cx, cy, r]) => C(g, cx, cy, r, hp.base, { stroke: hp.line, sw: 1.8 }));
    } else if (s === "buns" || s === "braids") {
      for (const side of [-1, 1]) {
        const gg = E("g", side === 1 ? { transform: "translate(400 0) scale(-1 1)" } : {}, g);
        P(gg, "M158 98 C150 118 150 140 156 160 C160 150 162 130 164 112 Z", hp.base, { stroke: hp.line, sw: 1.8 });
      }
    } else if (s === "ponytail") {
      for (const side of [-1, 1]) {
        const gg = E("g", side === 1 ? { transform: "translate(400 0) scale(-1 1)" } : {}, g);
        P(gg, "M157 100 C152 120 153 140 158 156 C162 146 163 126 164 110 Z", hp.base, { stroke: hp.line, sw: 1.8 });
      }
      // hair tie at side/back top
      EL(g, 232, 92, 8, 6, "#ff8fc7", { stroke: LINE, sw: 1.6, tf: "rotate(30 232 92)" });
    }
  }

  function hairBack(g, st, hp) {
    const o = { stroke: hp.line, sw: 2.2 };
    const s = st.hair;
    if (s === "waves") {
      const back = "M150 112 C142 160 136 220 140 280 C141 300 136 318 132 330 C146 334 160 330 168 322 C176 330 190 334 200 330 C210 334 224 330 232 322 C240 330 254 334 268 330 C264 318 259 300 260 280 C264 220 258 160 250 112 C240 80 160 80 150 112 Z";
      P(g, back, hp.base, o);
      // layered wave strands
      const str = { stroke: hp.dark, sw: 1.8, op: 0.55 };
      P(g, "M156 150 C150 210 152 270 146 318", "none", str);
      P(g, "M170 160 C164 220 168 280 162 324", "none", str);
      P(g, "M244 150 C250 210 248 270 254 318", "none", str);
      P(g, "M230 160 C236 220 232 280 238 324", "none", str);
      P(g, "M200 170 C196 230 204 280 200 326", "none", { stroke: hp.dark, sw: 1.6, op: 0.4 });
      P(g, "M150 190 C148 220 150 240 148 262", "none", { stroke: hp.shine, sw: 5, op: 0.55 });
    } else if (s === "braids") {
      for (const side of [-1, 1]) {
        const bg = E("g", side === 1 ? { transform: "translate(400 0) scale(-1 1)" } : {}, g);
        const braid = "M160 104 C146 112 136 126 136 142 C134 160 142 176 138 194 C134 212 142 228 138 246 C136 258 138 268 140 276 C146 280 152 278 154 272 C156 262 152 250 156 236 C160 220 152 206 156 190 C160 174 153 160 156 144 C158 128 164 116 170 108 Z";
        P(bg, braid, hp.base, o);
        const cid = "braidclip" + side;
        const cp = E("clipPath", { id: "bc" + (++uid) }, bg);
        P(cp, braid, "#fff", { stroke: "none" });
        const inner = E("g", { "clip-path": "url(#" + cp.getAttribute("id") + ")" }, bg);
        for (let y = 112; y < 280; y += 17) {
          P(inner, "M124 " + y + " Q146 " + (y + 14) + " 168 " + y, "none", { stroke: hp.dark, sw: 2, op: 0.7 });
          P(inner, "M126 " + (y + 7) + " Q146 " + (y + 19) + " 166 " + (y + 7), "none", { stroke: hp.shine, sw: 2.2, op: 0.45 });
        }
        void cid;
        // ribbon
        const rb = "#ff6fb5";
        P(bg, "M146 272 L128 296 L142 290 L146 302 L152 276 Z", rb, { sw: 1.8 });
        P(bg, "M148 272 L166 296 L154 290 L150 302 L142 276 Z", rb, { sw: 1.8 });
        C(bg, 147, 273, 5, shade(rb, -0.1), { stroke: LINE, sw: 1.6 });
      }
    } else if (s === "ponytail") {
      const pony = "M226 84 C262 80 290 104 292 140 C294 176 282 210 286 244 C288 262 280 276 268 282 C272 262 262 244 262 222 C262 190 270 160 258 134 C250 116 236 106 222 100 Z";
      P(g, pony, hp.base, o);
      P(g, "M262 130 C272 160 266 200 272 236", "none", { stroke: hp.dark, sw: 1.8, op: 0.55 });
      P(g, "M276 128 C282 160 276 196 280 230", "none", { stroke: hp.shine, sw: 4, op: 0.5 });
    } else if (s === "curly") {
      const curls = [[150, 100, 24], [250, 100, 24], [136, 136, 24], [264, 136, 24], [132, 174, 22], [268, 174, 22], [142, 210, 20], [258, 210, 20], [160, 70, 24], [240, 70, 24], [200, 58, 26], [180, 62, 22], [220, 62, 22]];
      for (const [x, y, r] of curls) C(g, x, y, r, hp.base, { stroke: hp.line, sw: 2.2 });
      P(g, "M146 120 C140 160 142 190 150 214 L250 214 C258 190 260 160 254 120 Z", hp.base, { stroke: "none" });
    } else if (s === "buns") {
      for (const side of [-1, 1]) {
        const x = 200 + side * 46;
        C(g, x, 62, 27, hp.base, { stroke: hp.line, sw: 2.2 });
        P(g, "M" + (x - 16) + " 52 Q" + x + " 40 " + (x + 16) + " 54", "none", { stroke: hp.dark, sw: 1.6, op: 0.6 });
        P(g, "M" + (x - 14) + " 72 Q" + x + " 82 " + (x + 16) + " 70", "none", { stroke: hp.dark, sw: 1.6, op: 0.6 });
        EL(g, x - side * 8, 52, 8, 4, hp.shine, { op: 0.6, tf: "rotate(-25 " + (x - side * 8) + " 52)" });
        // tie
        EL(g, 200 + side * 34, 82, 7, 5, "#ff8fc7", { stroke: LINE, sw: 1.5 });
      }
    } else if (s === "bob") {
      const bob = "M150 112 C146 150 146 178 152 196 C160 204 172 200 178 194 L222 194 C228 200 240 204 248 196 C254 178 254 150 250 112 C240 80 160 80 150 112 Z";
      P(g, bob, hp.base, o);
    }
  }

  function hairFront(g, st, hp) {
    const o = { stroke: hp.line, sw: 2.2 };
    const s = st.hair;
    P(g, CAP, hp.base, o);
    // shine band across the crown
    P(g, "M170 72 C184 64 214 64 230 72 C216 70 186 70 170 72 Z", hp.shine, { stroke: "none", op: 0.75 });
    P(g, "M166 80 C180 72 196 70 206 72", "none", { stroke: hp.shine, sw: 3, op: 0.5 });

    if (s === "waves" || s === "bob" || s === "curly") {
      // side-swept bangs
      P(g, "M160 96 C166 78 186 70 204 74 C196 84 190 96 176 104 C170 108 164 106 160 96 Z", hp.base, { stroke: hp.line, sw: 1.6 });
      P(g, "M204 74 C220 72 236 80 242 96 C234 92 226 94 218 100 C212 92 208 84 204 74 Z", hp.base, { stroke: hp.line, sw: 1.6 });
    } else if (s === "braids" || s === "buns") {
      // center part + bangs to the sides
      P(g, "M200 56 C196 70 190 80 180 88 C170 84 162 90 158 100 C156 86 166 68 182 60 Z", hp.base, { stroke: hp.line, sw: 1.6 });
      P(g, "M200 56 C204 70 210 80 220 88 C230 84 238 90 242 100 C244 86 234 68 218 60 Z", hp.base, { stroke: hp.line, sw: 1.6 });
      P(g, "M200 56 L200 70", "none", { stroke: hp.dark, sw: 1.6, op: 0.7 });
    } else if (s === "ponytail") {
      P(g, "M158 98 C164 78 190 68 214 72 C236 76 244 88 244 100 C232 90 214 86 196 90 C180 92 168 98 158 104 Z", hp.base, { stroke: hp.line, sw: 1.6 });
    }
    // strand lines on bangs
    P(g, "M176 80 C172 88 170 94 166 100", "none", { stroke: hp.dark, sw: 1.3, op: 0.5 });
    P(g, "M226 80 C230 86 232 92 236 96", "none", { stroke: hp.dark, sw: 1.3, op: 0.5 });
  }

  // ------------------------------------------------------------------ FACE
  function drawFace(g, st, sp, defs, blinkRef) {
    const face = st.face;
    const iris = findBy(EYE_COLORS, st.eyeColor).hex;
    // ears
    for (const side of [-1, 1]) {
      const x = 200 + side * 44;
      EL(g, x, 126, 7, 11, sp.base, { stroke: sp.line, sw: 2 });
      P(g, "M" + x + " 121 q" + side * 3 + " 4 0 10", "none", { stroke: sp.line, sw: 1.2, op: 0.6 });
    }
    // neck shadow under chin
    P(g, "M190 176 C194 186 206 186 210 176 L210 190 L190 190 Z", sp.shade, { stroke: "none", op: 0.8 });

    const eyes = [];
    for (const side of [-1, 1]) {
      const ex = 200 + side * 19, ey = 124;
      const eg = E("g", { class: "fd-eye" }, g);
      eyes.push(eg);
      const winkThis = face === "wink" && side === 1;
      if (winkThis) {
        P(eg, "M" + (ex - 13) + " " + (ey + 2) + " Q" + ex + " " + (ey - 9) + " " + (ex + 13) + " " + (ey + 1), "none", { stroke: "#3a2233", sw: 3.2 });
        P(eg, "M" + (ex + 11) + " " + (ey - 1) + " l5 -4 M" + (ex + 13) + " " + (ey + 3) + " l6 0", "none", { stroke: "#3a2233", sw: 2 });
      } else {
        const big = face === "starry" ? 1.08 : 1;
        const rx = 13 * big, ry = 15.5 * big;
        // sclera
        EL(eg, ex, ey, rx, ry, "#ffffff", { stroke: "#3a2233", sw: 1.6 });
        const clipId = "eyeclip" + (++uid);
        const cp = E("clipPath", { id: clipId }, defs);
        EL(cp, ex, ey, rx, ry, "#fff");
        const inner = E("g", { "clip-path": "url(#" + clipId + ")" }, eg);
        // upper shadow on sclera
        EL(inner, ex, ey - ry + 2, rx + 2, 6, "#d9cbe6", { op: 0.7 });
        const gid = "iris" + (++uid);
        const ig = E("radialGradient", { id: gid, cx: "50%", cy: "40%", r: "65%" }, defs);
        E("stop", { offset: "0", "stop-color": shade(iris, 0.35) }, ig);
        E("stop", { offset: "0.6", "stop-color": iris }, ig);
        E("stop", { offset: "1", "stop-color": shade(iris, -0.45) }, ig);
        EL(inner, ex, ey + 1, 9.2 * big, 12 * big, "url(#" + gid + ")", { stroke: shade(iris, -0.55), sw: 1.2 });
        if (face === "starry") {
          star(inner, ex, ey + 1, 7.5, "#fff3a0", { stroke: "#f0b840", sw: 0.8 });
        } else {
          EL(inner, ex, ey + 1.5, 4.4, 6.2, "#22141f");
        }
        // catchlights
        C(inner, ex - 3.6, ey - 5, 3.6, "#ffffff");
        C(inner, ex + 4, ey + 6, 1.9, "#ffffff", { op: 0.9 });
        C(inner, ex + 3.5, ey - 2, 1.1, "#ffffff", { op: 0.7 });
        // upper lash line + lashes
        P(eg, "M" + (ex - rx - 1) + " " + (ey - 3) + " C" + (ex - rx + 2) + " " + (ey - ry - 4) + " " + (ex + rx - 2) + " " + (ey - ry - 4) + " " + (ex + rx + 2) + " " + (ey - 5), "none", { stroke: "#2e1a2a", sw: 3.4 });
        P(eg, "M" + (ex + side * (rx + 1)) + " " + (ey - 5) + " l" + side * 5 + " -4", "none", { stroke: "#2e1a2a", sw: 2.4 });
        P(eg, "M" + (ex + side * (rx - 2)) + " " + (ey - ry + 1) + " l" + side * 3.5 + " -4.5", "none", { stroke: "#2e1a2a", sw: 1.8 });
        // lower lash hint
        P(eg, "M" + (ex - rx + 4) + " " + (ey + ry - 2) + " Q" + ex + " " + (ey + ry + 1.5) + " " + (ex + rx - 4) + " " + (ey + ry - 2), "none", { stroke: "#6a4558", sw: 1.1, op: 0.6 });
      }
      // eyebrow
      P(g, "M" + (ex - 12) + " " + (ey - 23) + " Q" + ex + " " + (ey - 29) + " " + (ex + 12) + " " + (ey - 22), "none", { stroke: "#5a3448", sw: 2.6 });
    }
    blinkRef.eyes = eyes;

    // blush
    for (const side of [-1, 1]) {
      const x = 200 + side * 31;
      EL(g, x, 142, 9, 5, sp.blush, { op: 0.7 });
      P(g, "M" + (x - 5) + " 143 l3 -3 M" + (x - 1) + " 144 l3 -3 M" + (x + 3) + " 143 l3 -3", "none", { stroke: shade(sp.blush, -0.2), sw: 1, op: 0.6 });
    }
    // nose
    P(g, "M199 138 Q200.5 142 203 140.5", "none", { stroke: sp.line, sw: 1.6 });

    // mouth
    if (face === "grin") {
      P(g, "M188 150 Q200 166 212 150 Q200 154 188 150 Z", "#c8476a", { stroke: "#7a2a44", sw: 1.8 });
      P(g, "M190 151 Q200 155 210 151 L209 153.5 Q200 157 191 153.5 Z", "#ffffff", { stroke: "none" });
      P(g, "M195 159 Q200 156 205 159 Q200 163 195 159 Z", "#ff8fae", { stroke: "none" });
    } else if (face === "starry") {
      EL(g, 200, 154, 5.5, 6.5, "#c8476a", { stroke: "#7a2a44", sw: 1.8 });
      EL(g, 200, 157.5, 3, 2, "#ff8fae");
    } else {
      P(g, "M190 150 Q200 160 210 150", "none", { stroke: "#8a3a52", sw: 2.4 });
      P(g, "M193 156 Q200 160 207 156", "none", { stroke: "#e88aa4", sw: 1.6, op: 0.8 });
      if (face === "wink") C(g, 213, 148, 1.4, "#8a3a52");
    }
  }

  // ------------------------------------------------------------------ clothing
  function sleeveShape(kind) {
    // kind: short | long | cap | none
    if (kind === "short") return "M156 212 C146 220 141 232 140 246 L139 262 C146 266 156 266 162 262 L163 246 C164 236 166 228 168 222 Z";
    if (kind === "long") return "M156 212 C146 220 141 232 141 246 C139 276 136 306 134 340 L148 341 C150 310 153 280 156 258 C158 242 162 230 168 222 Z";
    return null;
  }

  function drawArm(parent, side, skinKind, sleeveKind, sleeveFill, cuffFill, sp, refs) {
    const g = E("g", { class: side === 1 ? "fd-arm fd-arm-r" : "fd-arm fd-arm-l" }, parent);
    if (side === 1) g.setAttribute("transform", "translate(400 0) scale(-1 1)");
    // arm skin
    P(g, G.arm, sp.base, { stroke: sp.line });
    P(g, G.hand, sp.base, { stroke: sp.line, sw: 2 });
    P(g, G.thumb, "none", { stroke: sp.line, sw: 1.4 });
    P(g, "M136 362 q4 1.5 8 0", "none", { stroke: sp.line, sw: 1, op: 0.6 });
    if (sleeveKind && sleeveKind !== "none") {
      const d = sleeveShape(sleeveKind);
      if (d) {
        P(g, d, sleeveFill, { stroke: LINE });
        if (sleeveKind === "long" && cuffFill) P(g, "M133.5 332 L148.5 333 L148 342 L134 341 Z", cuffFill, { sw: 1.8 });
        if (sleeveKind === "short") P(g, "M139 258 Q150 264 162 258", "none", { stroke: shade(LINE, 0.2), sw: 1.2, op: 0.6 });
      }
    }
    if (refs && side === 1) refs.waveArm = g;
    return g;
  }

  function drawTop(g, st, defs, sp, fills) {
    const t = st.outfit;
    const fill = fills.top;
    const col = findBy(COLORS, st.outfitColor).hex;
    const trim = shade(col, 0.6), dark = shade(col, -0.25);
    if (t === "dress") {
      // fitted bodice + flared pleated knee-length skirt + waist sash
      const bodice = "M156 212 C168 207 184 205 200 205 C216 205 232 207 244 212 C240 222 236 232 234 244 C232 258 234 270 237 282 C238 290 240 296 242 302 L158 302 C160 296 162 290 163 282 C166 270 168 258 166 244 C164 232 160 222 156 212 Z";
      P(g, bodice, fill);
      const skirt = "M158 300 L242 300 C254 334 270 372 282 416 C252 427 226 430 200 430 C174 430 148 427 118 416 C130 372 146 334 158 300 Z";
      P(g, skirt, fill);
      const pl = { stroke: dark, sw: 1.5, op: 0.55 };
      [-3, -2, -1, 0, 1, 2, 3].forEach((k) => P(g, "M" + (200 + k * 10) + " 304 L" + (200 + k * 26) + " 426", "none", pl));
      P(g, "M120 416 C148 427 252 427 280 416", "none", { stroke: trim, sw: 4, op: 0.9 });
      // collar
      P(g, "M186 207 Q200 222 214 207 Q207 214 200 214 Q193 214 186 207 Z", "#ffffff", { sw: 1.6 });
      // sash
      P(g, "M157 294 L243 294 L243 305 L157 305 Z", trim, { sw: 1.8 });
      P(g, "M200 299 l-12 -7 l0 14 Z M200 299 l12 -7 l0 14 Z", shade(col, -0.1), { sw: 1.6 });
      C(g, 200, 299, 3.5, shade(col, -0.2), { stroke: LINE, sw: 1.4 });
      return;
    }
    // base torso for tops (modest, hip length)
    const torso = "M156 212 C168 207 184 205 200 205 C216 205 232 207 244 212 C240 222 236 232 234 244 C232 258 234 270 237 282 C240 296 243 310 244 326 L156 326 C157 310 160 296 163 282 C166 270 168 258 166 244 C164 232 160 222 156 212 Z";
    if (t === "jacket") {
      // white tee underneath
      P(g, torso, "#ffffff");
      P(g, "M187 207 Q200 220 213 207", "none", { sw: 1.8 });
      star(g, 200, 262, 9, mix(col, "#ffffff", 0.2), { stroke: dark, sw: 1.2 });
      // open jacket: two front panels
      for (const side of [-1, 1]) {
        const gg = E("g", side === 1 ? { transform: "translate(400 0) scale(-1 1)" } : {}, g);
        P(gg, "M156 212 C168 207 180 205 190 205 L186 232 L184 326 L156 326 C157 310 160 296 163 282 C166 270 168 258 166 244 C164 232 160 222 156 212 Z", fill);
        // striped ribbing trim
        P(gg, "M184 318 L156 318 L156 326 L184 326 Z", trim, { sw: 1.6 });
        P(gg, "M157 321 L184 321", "none", { stroke: dark, sw: 1.2 });
        // collar
        P(gg, "M190 205 L176 222 L186 232 L192 214 Z", trim, { sw: 1.6 });
        // snap buttons
        [250, 272, 294].forEach((y) => C(gg, 186, y, 2, trim, { stroke: LINE, sw: 0.8 }));
      }
      return;
    }
    if (t === "cardigan") {
      P(g, torso, "#fff8fb");
      P(g, "M188 207 Q200 218 212 207", "none", { sw: 1.6 });
      heart(g, 200, 250, 6, "#ff9cc4", { stroke: "#d9608f", sw: 1 });
      for (const side of [-1, 1]) {
        const gg = E("g", side === 1 ? { transform: "translate(400 0) scale(-1 1)" } : {}, g);
        P(gg, "M156 212 C168 207 182 205 192 206 L188 236 Q184 280 190 326 L156 326 C157 310 160 296 163 282 C166 270 168 258 166 244 C164 232 160 222 156 212 Z", fill);
        P(gg, "M156 319 L188 319", "none", { stroke: dark, sw: 1.4, op: 0.7 });
        [252, 276, 300].forEach((y) => C(gg, 188, y, 2.6, trim, { stroke: LINE, sw: 1 }));
      }
      return;
    }
    P(g, torso, fill);
    if (t === "tee") {
      P(g, "M186 207 Q200 222 214 207 Q208 213 200 214 Q192 213 186 207 Z", trim, { sw: 1.6 });
      P(g, "M157 319 L243 319", "none", { stroke: dark, sw: 1.3, op: 0.6 });
      star(g, 200, 262, 11, "#fff4b0", { stroke: "#e2b54a", sw: 1.2 });
    } else if (t === "hoodie") {
      // hood resting behind neck
      P(g, "M172 206 C176 190 224 190 228 206 C232 216 222 224 200 224 C178 224 168 216 172 206 Z", shade(col, -0.08));
      P(g, "M180 208 C186 216 214 216 220 208", "none", { stroke: dark, sw: 1.4, op: 0.7 });
      // drawstrings
      P(g, "M193 214 C192 226 194 234 192 242", "none", { stroke: "#ffffff", sw: 2.4 });
      P(g, "M207 214 C208 226 206 234 208 242", "none", { stroke: "#ffffff", sw: 2.4 });
      C(g, 192, 244, 1.8, "#ffffff", { stroke: LINE, sw: 0.8 }); C(g, 208, 244, 1.8, "#ffffff", { stroke: LINE, sw: 0.8 });
      // kangaroo pocket
      P(g, "M172 286 L228 286 L234 316 L166 316 Z", shade(col, -0.07));
      P(g, "M172 286 L180 300 M228 286 L220 300", "none", { sw: 1.4 });
      P(g, "M157 320 L243 320", "none", { stroke: dark, sw: 1.3, op: 0.6 });
    } else if (t === "sporty") {
      P(g, "M188 207 Q200 216 212 207", "none", { sw: 1.8 });
      P(g, "M200 210 L200 240", "none", { stroke: trim, sw: 2 });
      C(g, 200, 242, 2.2, trim, { stroke: LINE, sw: 0.8 });
      for (const side of [-1, 1]) {
        P(g, "M" + (200 + side * 36) + " 222 C" + (200 + side * 34) + " 260 " + (200 + side * 36) + " 296 " + (200 + side * 38) + " 324", "none", { stroke: "#ffffff", sw: 4 });
        P(g, "M" + (200 + side * 31) + " 222 C" + (200 + side * 29) + " 260 " + (200 + side * 31) + " 296 " + (200 + side * 33) + " 324", "none", { stroke: trim, sw: 2 });
      }
    }
  }

  function drawBottoms(g, st, defs, fills) {
    if (st.outfit === "dress") {
      // modest white tights under the knee-length dress
      return;
    }
    const b = st.bottoms;
    const fill = fills.bottom;
    const col = findBy(COLORS, st.bottomsColor).hex;
    const dark = shade(col, -0.3), trim = shade(col, 0.5);
    const legs = (d, f) => { P(g, d, f, { stroke: LINE }); P(g, mirrorD(d), f, { stroke: LINE }); };
    if (b === "skirt") {
      // full leggings first, then knee-length pleated skirt over them
      legs("M166 330 L197 330 C195 380 192 440 191 520 L168 520 C167 470 164 400 166 330 Z", fills.leggingsUnder);
      const skirt = "M160 316 L240 316 C250 348 262 382 272 418 C248 427 224 430 200 430 C176 430 152 427 128 418 C138 382 150 348 160 316 Z";
      P(g, skirt, fill);
      const pl = { stroke: dark, sw: 1.5, op: 0.55 };
      [-4, -3, -2, -1, 0, 1, 2, 3, 4].forEach((k) => P(g, "M" + (200 + k * 9) + " 320 L" + (200 + k * 17.5) + " 426", "none", pl));
      P(g, "M160 316 L240 316 L240 324 L160 324 Z", trim, { sw: 1.6 });
      return;
    }
    let d;
    if (b === "jeans") d = "M160 314 L240 314 C241 340 240 380 238 420 C236 460 234 490 233 514 L209 514 C208 480 206 440 204 404 C203 380 202 366 200 360 C198 366 197 380 196 404 C194 440 192 480 191 514 L167 514 C166 490 164 460 162 420 C160 380 159 340 160 314 Z";
    else if (b === "leggings") d = "M161 314 L239 314 C240 340 238 380 236 420 C234 460 232 494 231 520 L209 520 C208 484 206 440 204 404 C203 380 202 366 200 360 C198 366 197 380 196 404 C194 440 192 484 191 520 L169 520 C168 494 166 460 164 420 C162 380 160 340 161 314 Z";
    else d = "M160 314 L240 314 C242 340 242 380 239 420 C237 456 233 484 230 506 L208 506 C207 476 206 440 204 404 C203 380 202 366 200 360 C198 366 197 380 196 404 C194 440 193 476 192 506 L170 506 C167 484 163 456 161 420 C158 380 158 340 160 314 Z";
    P(g, d, fill);
    // waistband
    P(g, "M160 314 L240 314 L240 323 L160 323 Z", shade(col, -0.12), { sw: 1.6 });
    if (b === "jeans") {
      // fly + pockets + cuffs
      P(g, "M200 323 L200 340 C196 346 192 348 190 350", "none", { stroke: dark, sw: 1.4 });
      P(g, "M164 326 C170 336 176 338 180 334 M236 326 C230 336 224 338 220 334", "none", { stroke: dark, sw: 1.3 });
      P(g, "M167 506 L191 506 L191 514 L167 514 Z M209 506 L233 506 L233 514 L209 514 Z", shade(col, 0.12), { sw: 1.6 });
      P(g, "M172 350 L172 500 M228 350 L228 500", "none", { stroke: trim, sw: 1, op: 0.35 });
      C(g, 200, 318.5, 1.8, "#e8c56a", { stroke: LINE, sw: 0.7 });
    } else if (b === "joggers") {
      P(g, "M170 498 L192 498 L192 507 L170 507 Z M208 498 L230 498 L230 507 L208 507 Z", shade(col, -0.12), { sw: 1.6 });
      P(g, "M196 323 C194 332 192 336 190 342 M204 323 C206 332 208 336 210 342", "none", { stroke: "#ffffff", sw: 2 });
      P(g, "M164 334 C168 344 172 350 176 352 M236 334 C232 344 228 350 224 352", "none", { stroke: dark, sw: 1.2 });
    } else {
      P(g, "M176 330 L174 510 M224 330 L226 510", "none", { stroke: trim, sw: 1.2, op: 0.3 });
    }
  }

  function drawLegsSkin(g, sp) {
    P(g, G.leg, sp.base, { stroke: sp.line });
    P(g, mirrorD(G.leg), sp.base, { stroke: sp.line });
  }

  function drawShoes(g, st) {
    const kind = st.shoes;
    const col = findBy(SHOE_COLORS, st.shoesColor).hex;
    const dark = shade(col, -0.25);
    for (const side of [-1, 1]) {
      const gg = E("g", side === 1 ? { transform: "translate(400 0) scale(-1 1)" } : {}, g);
      if (kind === "sneakers") {
        P(gg, "M168 512 L191 512 C192 522 196 528 196 536 L160 536 C158 528 162 520 168 512 Z", col);
        P(gg, "M158.5 532 L196.5 532 L197 540 L158 540 Z", "#ffffff", { sw: 1.8 });
        P(gg, "M172 518 L186 522 M172 523 L186 527", "none", { stroke: "#ffffff", sw: 1.8 });
        P(gg, "M160 530 Q170 524 180 530", "none", { stroke: dark, sw: 1.2, op: 0.6 });
      } else if (kind === "hightops") {
        P(gg, "M167 496 L192 496 L192 514 C193 524 196 528 196 536 L160 536 C158 528 162 520 166 512 Z", col);
        P(gg, "M166 494 L193 494 L193 502 L166 502 Z", "#ffffff", { sw: 1.6 });
        P(gg, "M158.5 532 L196.5 532 L197 540 L158 540 Z", "#ffffff", { sw: 1.8 });
        P(gg, "M172 508 L187 512 M172 514 L187 518 M172 520 L187 524", "none", { stroke: "#ffffff", sw: 1.6 });
        star(gg, 179, 526, 3.5, "#ffe58a", { stroke: "none" });
      } else if (kind === "maryjanes") {
        P(gg, "M169 514 L190 514 C191 524 196 528 196 536 L161 536 C160 528 164 522 169 514 Z", col);
        P(gg, "M160 533 L196.5 533 L197 540 L158 540 Z", dark, { sw: 1.6 });
        P(gg, "M167 520 L191 520 L191 525 L167 525 Z", shade(col, -0.15), { sw: 1.4 });
        C(gg, 188, 522.5, 2, "#ffe58a", { stroke: LINE, sw: 0.8 });
      } else {
        P(gg, "M166 492 L193 492 L193 516 C194 526 197 530 197 537 L159 537 C158 528 162 518 165 508 Z", col);
        P(gg, "M158 533 L197.5 533 L198 541 L157 541 Z", shade(col, -0.4), { sw: 1.6 });
        P(gg, "M165 492 L194 492 L194 499 L165 499 Z", shade(col, 0.35), { sw: 1.4 });
        P(gg, "M172 504 L188 504 M172 510 L188 510", "none", { stroke: dark, sw: 1.2 });
      }
    }
  }

  function drawSocks(g, st) {
    if (st.shoes === "boots" || st.shoes === "hightops") return;
    for (const side of [-1, 1]) {
      const gg = E("g", side === 1 ? { transform: "translate(400 0) scale(-1 1)" } : {}, g);
      P(gg, "M170 504 L190 504 L190 516 L169 516 Z", "#ffffff", { sw: 1.6 });
      P(gg, "M170 508 L190 508", "none", { stroke: "#ffb3d6", sw: 1.4 });
    }
  }

  // ------------------------------------------------------------------ accessories
  function drawExtraBack(g, st) {
    if (st.extra !== "backpack") return;
    const col = findBy(COLORS, st.extraColor).hex;
    P(g, "M150 226 C140 240 138 280 146 306 L160 306 L160 226 Z", shade(col, -0.1));
    P(g, "M250 226 C260 240 262 280 254 306 L240 306 L240 226 Z", shade(col, -0.1));
  }
  function drawExtraFront(g, st, hp) {
    const x = st.extra;
    const col = findBy(COLORS, st.extraColor).hex;
    if (x === "bow") {
      const bx = 232, by = 70;
      P(g, "M" + bx + " " + by + " C" + (bx - 8) + " " + (by - 18) + " " + (bx - 30) + " " + (by - 16) + " " + (bx - 28) + " " + (by - 1) + " C" + (bx - 27) + " " + (by + 12) + " " + (bx - 8) + " " + (by + 10) + " " + bx + " " + by + " Z", col, { sw: 1.8 });
      P(g, "M" + bx + " " + by + " C" + (bx + 8) + " " + (by - 18) + " " + (bx + 30) + " " + (by - 16) + " " + (bx + 28) + " " + (by - 1) + " C" + (bx + 27) + " " + (by + 12) + " " + (bx + 8) + " " + (by + 10) + " " + bx + " " + by + " Z", col, { sw: 1.8 });
      P(g, "M" + (bx - 3) + " " + (by + 3) + " L" + (bx - 12) + " " + (by + 20) + " L" + (bx - 4) + " " + (by + 16) + " Z M" + (bx + 3) + " " + (by + 3) + " L" + (bx + 12) + " " + (by + 20) + " L" + (bx + 4) + " " + (by + 16) + " Z", shade(col, -0.08), { sw: 1.5 });
      EL(g, bx - 16, by - 5, 6, 2.5, "#ffffff", { op: 0.55, tf: "rotate(-15 " + (bx - 16) + " " + (by - 5) + ")" });
      C(g, bx, by, 5, shade(col, -0.15), { stroke: LINE, sw: 1.6 });
    } else if (x === "headphones") {
      P(g, "M150 122 C146 40 254 40 250 122", "none", { stroke: LINE, sw: 8 });
      P(g, "M150 122 C146 40 254 40 250 122", "none", { stroke: col, sw: 4.5 });
      P(g, "M172 58 C184 50 216 50 228 58", "none", { stroke: "#ffffff", sw: 2, op: 0.6 });
      for (const side of [-1, 1]) {
        const cx = 200 + side * 50;
        E("rect", { x: cx - 8, y: 108, width: 16, height: 30, rx: 7, fill: col, stroke: LINE, "stroke-width": 2 }, g);
        E("rect", { x: cx - 4, y: 113, width: 8, height: 20, rx: 4, fill: shade(col, 0.4) }, g);
      }
    } else if (x === "glasses") {
      for (const side of [-1, 1]) {
        C(g, 200 + side * 19, 125, 17, "#ffffff", { stroke: col === "#ffffff" ? "#d9a6c8" : shade(col, -0.25), sw: 2.6, op: 0.28 });
        C(g, 200 + side * 19, 125, 17, "none", { stroke: shade(col, -0.3), sw: 2.6 });
      }
      P(g, "M194 122 Q200 118 206 122", "none", { stroke: shade(col, -0.3), sw: 2.2 });
      P(g, "M164 122 L156 118 M236 122 L244 118", "none", { stroke: shade(col, -0.3), sw: 2.2 });
    } else if (x === "clips") {
      const cols = ["#ff7fb8", "#ffd95e", "#7fdcff"];
      [[166, 92, -30], [236, 90, 25], [226, 80, 10]].forEach(([cx, cy, r], i) => {
        E("rect", { x: cx - 8, y: cy - 3, width: 16, height: 6, rx: 3, fill: cols[i], stroke: LINE, "stroke-width": 1.4, transform: "rotate(" + r + " " + cx + " " + cy + ")" }, g);
      });
    } else if (x === "necklace") {
      P(g, "M188 206 Q200 222 212 206", "none", { stroke: "#e8c56a", sw: 1.8 });
      star(g, 200, 222, 6, "#ffe27a", { stroke: "#c89a2a", sw: 1.2 });
    }
    void hp;
  }

  // ------------------------------------------------------------------ buddy
  function drawBuddy(g, st) {
    const b = st.buddy;
    if (b === "none") return;
    const bg = E("g", { class: "fd-buddy", transform: "translate(300 0)" }, g);
    EL(bg, 0, 540, 34, 6, "#111111", { op: 0.08 });
    let body = "#ffb5d8";
    if (b === "mochi") {
      EL(bg, 0, 512, 32, 27, body, { stroke: LINE, sw: 2 });
      EL(bg, -12, 500, 9, 5, "#ffffff", { op: 0.6, tf: "rotate(-25 -12 500)" });
    } else if (b === "kitty") {
      body = "#ffe3cc";
      P(bg, "M-20 494 L-24 474 L-6 486 Z M20 494 L24 474 L6 486 Z", "#ffd2b4", { sw: 2 });
      EL(bg, 0, 512, 32, 27, body, { stroke: LINE, sw: 2 });
    } else if (b === "dumpling") {
      body = "#fff6e5";
      P(bg, "M-32 516 C-32 492 -18 484 0 484 C18 484 32 492 32 516 C32 532 18 538 0 538 C-18 538 -32 532 -32 516 Z", body, { sw: 2 });
      P(bg, "M-10 486 Q-4 478 0 486 Q4 478 10 486", "none", { sw: 1.6 });
    } else if (b === "noodle") {
      P(bg, "M-26 492 L26 492 L21 538 L-21 538 Z", "#ff8cb8", { sw: 2 });
      EL(bg, 0, 492, 26, 7, "#ffd97d", { stroke: LINE, sw: 1.8 });
      P(bg, "M-14 491 q4 -5 8 0 q4 -5 8 0 q4 -5 8 0", "none", { stroke: "#f2b84a", sw: 2 });
    }
    for (const s of [-1, 1]) {
      EL(bg, s * 8, b === "noodle" ? 514 : 512, 3, 4, "#2e1a2a");
      C(bg, s * 8 - 1, (b === "noodle" ? 514 : 512) - 1.5, 1.2, "#fff");
      EL(bg, s * 17, b === "noodle" ? 520 : 520, 5, 3, "#ff9fc4", { op: 0.8 });
    }
    P(bg, "M-4 " + 520 + " Q0 524 4 520", "none", { stroke: "#2e1a2a", sw: 1.6 });
  }

  // ------------------------------------------------------------------ full doll
  function renderDoll(svg, st, opts) {
    opts = opts || {};
    while (svg.firstChild) svg.removeChild(svg.firstChild);
    const defs = E("defs", {}, svg);
    uid = 0;
    const sp = skinPalette(findBy(SKINS, st.skin).hex);
    const hp = hairPalette(findBy(HAIR_COLORS, st.hairColor).hex);
    const fills = {
      top: patternFill(defs, findBy(COLORS, st.outfitColor).hex, st.outfitPattern),
      bottom: patternFill(defs, findBy(COLORS, st.bottomsColor).hex, st.bottomsPattern),
      leggingsUnder: patternFill(defs, "#d3c2f2", "solid"),
    };
    const refs = { eyes: [], waveArm: null };

    if (!opts.thumb) {
      // studio backdrop
      const bg = E("radialGradient", { id: "studioBg", cx: "50%", cy: "30%", r: "80%" }, defs);
      E("stop", { offset: "0", "stop-color": "#ffffff" }, bg);
      E("stop", { offset: "0.6", "stop-color": "#fdf1fb" }, bg);
      E("stop", { offset: "1", "stop-color": "#efe6ff" }, bg);
      E("rect", { x: 0, y: 0, width: 400, height: 600, fill: "url(#studioBg)" }, svg);
      const dots = E("g", { opacity: 0.55 }, svg);
      [[40, 90], [350, 70], [60, 300], [340, 260], [30, 470], [365, 440], [90, 40], [320, 150]].forEach(([x, y], i) => star(dots, x, y, i % 2 ? 6 : 8, i % 3 === 0 ? "#ffd1ea" : "#d9ccff"));
      [[70, 200], [330, 360], [50, 540], [350, 540]].forEach(([x, y]) => C(dots, x, y, 4, "#c9ecff"));
    }

    const root = E("g", { class: "fd-root" }, svg);

    // doll stand: round base + rod behind legs
    if (!opts.thumb) {
      EL(root, 200, 556, 92, 16, "#e8c9ee", { stroke: "#c79ad4", sw: 2 });
      EL(root, 200, 550, 92, 16, "#f8e6fb", { stroke: "#c79ad4", sw: 2 });
      EL(root, 200, 549, 70, 10, "#fff6ff", { stroke: "none" });
      P(root, "M195 470 L195 546 L205 546 L205 470 Z", "#f3dcf6", { stroke: "#c79ad4", sw: 1.6 });
      EL(root, 200, 470, 12, 4, "#f3dcf6", { stroke: "#c79ad4", sw: 1.4 });
    }

    const doll = E("g", { class: "fd-doll" }, root);
    drawBuddy(doll, st);
    drawExtraBack(doll, st);
    hairBack(doll, st, hp);
    hairSides(doll, st, hp);

    // body
    drawLegsSkin(doll, sp);
    P(doll, G.neck, sp.base, { stroke: sp.line });
    // arms behind torso edges
    const t = st.outfit;
    const sleeveKind = t === "hoodie" || t === "jacket" || t === "cardigan" ? "long" : "short";
    const sleeveFill = t === "jacket" || t === "cardigan" ? fills.top : fills.top;
    const armsG = E("g", {}, doll);
    drawArm(armsG, -1, null, sleeveKind, sleeveFill, t === "hoodie" ? shade(findBy(COLORS, st.outfitColor).hex, -0.12) : null, sp, refs);
    drawArm(armsG, 1, null, sleeveKind, sleeveFill, t === "hoodie" ? shade(findBy(COLORS, st.outfitColor).hex, -0.12) : null, sp, refs);

    // modest base layer is always covered by clothing; draw bottoms then top
    drawBottoms(doll, st, defs, fills);
    if (st.outfit === "dress") {
      // white tights under knee-length dress (modest)
      for (const side of [-1, 1]) {
        const gg = E("g", side === 1 ? { transform: "translate(400 0) scale(-1 1)" } : {}, doll);
        P(gg, "M168 380 L191 380 C191 430 190 480 189 520 L168 520 C167 480 166 430 168 380 Z", "#f7d9ee", { stroke: "#b9789f", sw: 1.8 });
        P(gg, "M172 400 L172 510", "none", { stroke: "#ffffff", sw: 2, op: 0.6 });
      }
    }
    drawSocks(doll, st);
    drawShoes(doll, st);
    P(doll, G.torso, sp.base, { stroke: "none" });
    drawTop(doll, st, defs, sp, fills);
    if (st.extra === "backpack") {
      const bc = findBy(COLORS, st.extraColor).hex;
      // backpack body peeking out behind shoulders + front straps
      P(doll, "M164 214 C176 206 224 206 236 214 L240 222 L160 222 Z", shade(bc, -0.05), { sw: 1.8 });
      for (const side of [-1, 1]) {
        const gg = E("g", side === 1 ? { transform: "translate(400 0) scale(-1 1)" } : {}, doll);
        P(gg, "M166 214 C170 240 172 270 172 306", "none", { stroke: LINE, sw: 9 });
        P(gg, "M166 214 C170 240 172 270 172 306", "none", { stroke: bc, sw: 6 });
        E("rect", { x: 167, y: 262, width: 10, height: 6, rx: 1.5, fill: shade(bc, 0.45), stroke: LINE, "stroke-width": 1.2 }, gg);
      }
    }

    // jacket/cardigan long sleeves drawn over arms already.

    // head
    const headG = E("g", { class: "fd-head" }, doll);
    P(headG, G.head, sp.base, { stroke: sp.line, sw: 2.2 });
    drawFace(headG, st, sp, defs, refs);
    hairFront(headG, st, hp);
    drawExtraFront(headG, st, hp);

    return { root, doll, refs };
  }

  // ------------------------------------------------------------------ stage
  let svg = null, scene = null, active = false, rafId = 0, lastT = performance.now(), idleT = 0;
  let nextBlink = 3.2, blinkT = -1, waveT = -1, waveCount = 0, bounce = 0, bounceV = 0;
  let sparkles = [];

  function buildStage() {
    if (svg) return;
    host.textContent = "";
    svg = E("svg", { class: "fd-stage", viewBox: "0 0 400 600", preserveAspectRatio: "xMidYMid meet", role: "img", "aria-label": "Fashion doll dress-up" });
    host.appendChild(svg);
    scene = renderDoll(svg, state);
    bindPointer();
  }
  function rerender() {
    if (!svg) return;
    scene = renderDoll(svg, state);
  }

  let pDown = null;
  function bindPointer() {
    host.addEventListener("pointerdown", (e) => { pDown = { x: e.clientX, y: e.clientY, id: e.pointerId }; const h = document.getElementById("hint"); if (h) h.classList.add("hide"); });
    host.addEventListener("pointerup", (e) => {
      if (!pDown || pDown.id !== e.pointerId) return;
      const d = Math.hypot(e.clientX - pDown.x, e.clientY - pDown.y);
      pDown = null;
      if (d < 12) startWave();
    });
    host.addEventListener("pointercancel", () => { pDown = null; });
  }

  function startWave() {
    waveT = 0;
    waveCount++;
    bounceV = 2.2;
    playTapSound(waveCount % 2 ? "mochi" : "plush", 1.15);
    sparkleBurst();
  }
  function sparkleBurst() {
    if (!svg || !scene) return;
    for (let i = 0; i < 7; i++) {
      const x = 90 + Math.random() * 220, y = 60 + Math.random() * 420;
      const s = star(scene.root, x, y, 5 + Math.random() * 5, i % 2 ? "#ffe58a" : "#ffb3e0", { stroke: "#ffffff", sw: 0.8 });
      sparkles.push({ el: s, t: 0, x, y });
    }
  }

  function tick(now) {
    if (!active) { rafId = 0; return; }
    rafId = requestAnimationFrame(tick);
    const dt = Math.min(0.05, Math.max(0.001, (now - lastT) / 1000));
    lastT = now;
    idleT += dt;
    if (!scene) return;
    // idle breathing + gentle sway
    const breathe = Math.sin(idleT * 2.0);
    bounceV += (-bounce * 90 - bounceV * 8) * dt;
    bounce += bounceV * dt;
    const doll = scene.doll;
    doll.setAttribute("transform", "translate(0 " + (-bounce * 6).toFixed(2) + ") translate(200 540) scale(1 " + (1 + breathe * 0.006).toFixed(4) + ") translate(-200 -540) rotate(" + (Math.sin(idleT * 0.9) * 0.6).toFixed(3) + " 200 540)");
    const head = doll.querySelector(".fd-head");
    if (head) head.setAttribute("transform", "rotate(" + (Math.sin(idleT * 1.3) * 1.2).toFixed(3) + " 200 180)");

    // blink every ~3.5-5s
    nextBlink -= dt;
    if (nextBlink <= 0 && blinkT < 0) { blinkT = 0; nextBlink = 3.5 + Math.random() * 1.5; }
    let lid = 1;
    if (blinkT >= 0) {
      blinkT += dt;
      const k = blinkT / 0.18;
      lid = k < 1 ? Math.max(0.08, 1 - Math.sin(k * Math.PI)) : 1;
      if (k >= 1) blinkT = -1;
    }
    for (const eg of scene.refs.eyes) eg.setAttribute("transform", "translate(0 " + (124 * (1 - lid)).toFixed(2) + ") scale(1 " + lid.toFixed(3) + ")");

    // wave animation on the doll's left arm (screen right)
    const arm = scene.refs.waveArm;
    if (arm) {
      let ang = 0;
      if (waveT >= 0) {
        waveT += dt;
        const dur = 1.4;
        if (waveT < dur) {
          const up = Math.min(1, waveT / 0.3) * (waveT > dur - 0.3 ? Math.max(0, (dur - waveT) / 0.3) : 1);
          ang = up * (135 + Math.sin(waveT * 16) * 12);
        } else waveT = -1;
      }
      // mirrored group: rotate around shoulder
      arm.setAttribute("transform", "translate(400 0) scale(-1 1) rotate(" + ang.toFixed(2) + " 152 222)");
    }
    // sparkles
    for (let i = sparkles.length - 1; i >= 0; i--) {
      const s = sparkles[i];
      s.t += dt;
      const k = s.t / 0.9;
      if (k >= 1) { s.el.remove(); sparkles.splice(i, 1); continue; }
      s.el.setAttribute("transform", "translate(0 " + (-k * 18).toFixed(1) + ") translate(" + s.x + " " + s.y + ") scale(" + (Math.sin(k * Math.PI) * 1.2).toFixed(2) + ") rotate(" + (k * 90).toFixed(1) + ") translate(" + -s.x + " " + -s.y + ")");
      s.el.setAttribute("opacity", (1 - k * 0.3).toFixed(2));
    }
  }

  // ------------------------------------------------------------------ UI: visual thumbnail picker
  let actionsEl = null, stepsEl = null;
  function h(tag, cls, txt) { const n = document.createElement(tag); if (cls) n.className = cls; if (txt !== undefined) n.textContent = txt; return n; }

  function commit(mut, sound) {
    undoStack.push(clone(state));
    if (undoStack.length > 40) undoStack.shift();
    redoStack = [];
    mut();
    saveState();
    rerender();
    bounceV = 1.6;
    if (sound !== false) playTapSound("pop", 1.06);
    renderUI();
  }
  function undo() {
    if (!undoStack.length) return;
    redoStack.push(clone(state));
    state = normalize(undoStack.pop());
    saveState(); rerender(); renderUI(); playTapSound("pop", 0.9);
  }
  function redo() {
    if (!redoStack.length) return;
    undoStack.push(clone(state));
    state = normalize(redoStack.pop());
    saveState(); rerender(); renderUI(); playTapSound("pop", 1.2);
  }
  function randomize() {
    commit(() => {
      const pick = (a) => a[Math.floor(Math.random() * a.length)].id;
      state = normalize({
        skin: pick(SKINS), hair: pick(HAIR_STYLES), hairColor: pick(HAIR_COLORS), eyeColor: pick(EYE_COLORS), face: pick(FACES),
        outfit: pick(TOPS), outfitColor: pick(COLORS), outfitPattern: pick(PATTERNS),
        bottoms: pick(BOTTOMS), bottomsColor: pick(COLORS), bottomsPattern: pick(PATTERNS),
        shoes: pick(SHOES), shoesColor: pick(SHOE_COLORS), extra: pick(EXTRAS), extraColor: pick(COLORS), buddy: pick(BUDDIES),
      });
    });
    sparkleBurst();
  }
  function saveToCloset() {
    closet.push({ name: "Look " + (closet.length + 1), state: clone(state) });
    if (closet.length > 12) closet.shift();
    saveCloset();
    activeCat = "closet";
    sparkleBurst();
    playTapSound("mochi", 1.2);
    renderUI();
  }

  // thumbnail generator: renders a mini doll (or item) as inline SVG
  function thumbSVG(st, view) {
    const s = E("svg", { viewBox: view || "0 0 400 600", class: "fd-thumb-svg", "aria-hidden": "true" });
    renderDoll(s, st, { thumb: true });
    return s;
  }
  const VIEWS = {
    skin: "140 50 120 140", face: "140 60 120 130", hair: "110 30 180 230",
    top: "110 180 180 170", bottom: "110 290 180 250", shoes: "140 470 120 80",
    extra: "120 40 160 220", buddy: "250 450 100 110", full: "90 20 240 560",
  };

  function optionButton(child, label, selected, onPick) {
    const b = h("button", "fd-opt" + (selected ? " active" : ""));
    b.type = "button";
    b.setAttribute("aria-label", label);
    b.setAttribute("aria-pressed", selected ? "true" : "false");
    if (child) b.appendChild(child);
    b.appendChild(h("span", "fd-opt-lbl", label));
    b.addEventListener("click", onPick);
    return b;
  }

  function styleOptions(cat) {
    const mk = (list, key, view, mod) => list.map((it) => {
      const st = { ...state, [key]: it.id };
      if (mod) mod(st, it);
      return optionButton(thumbSVG(st, view), it.name, state[key] === it.id, () => commit(() => { state[key] = it.id; }));
    });
    if (cat === "hair") return mk(HAIR_STYLES, "hair", VIEWS.hair);
    if (cat === "face") return mk(FACES, "face", VIEWS.face);
    if (cat === "top") return mk(TOPS, "outfit", "100 180 200 240");
    if (cat === "bottom") return mk(BOTTOMS, "bottoms", VIEWS.bottom, (st) => { if (st.outfit === "dress") st.outfit = "tee"; });
    if (cat === "shoes") return mk(SHOES, "shoes", VIEWS.shoes);
    if (cat === "extra") return mk(EXTRAS, "extra", "110 40 180 300");
    if (cat === "buddy") return mk(BUDDIES, "buddy", VIEWS.buddy);
    if (cat === "skin") return SKINS.map((it) => {
      const dot = h("span", "fd-swatch"); dot.style.background = it.hex;
      const st = { ...state, skin: it.id, hair: "bob", extra: "none", buddy: "none" };
      return optionButton(thumbSVG(st, VIEWS.skin), it.name, state.skin === it.id, () => commit(() => { state.skin = it.id; }));
    });
    return [];
  }
  function colorKeyFor(cat) {
    return { hair: "hairColor", face: "eyeColor", top: "outfitColor", bottom: "bottomsColor", shoes: "shoesColor", extra: "extraColor" }[cat];
  }
  function colorOptions(cat) {
    const key = colorKeyFor(cat);
    if (!key) return [];
    const list = key === "hairColor" ? HAIR_COLORS : key === "eyeColor" ? EYE_COLORS : key === "shoesColor" ? SHOE_COLORS : COLORS;
    return list.map((it) => {
      const dot = h("span", "fd-swatch"); dot.style.background = it.hex;
      return optionButton(dot, it.name, state[key] === it.id, () => commit(() => { state[key] = it.id; }));
    });
  }
  function patternOptions(cat) {
    const key = cat === "top" ? "outfitPattern" : cat === "bottom" ? "bottomsPattern" : null;
    if (!key) return [];
    const baseKey = cat === "top" ? "outfitColor" : "bottomsColor";
    return PATTERNS.map((it) => {
      const sw = E("svg", { viewBox: "0 0 54 54", class: "fd-pat" });
      const defs = E("defs", {}, sw);
      uid = 1000;
      const f = patternFill(defs, findBy(COLORS, state[baseKey]).hex, it.id);
      E("rect", { x: 2, y: 2, width: 50, height: 50, rx: 12, fill: f, stroke: LINE, "stroke-width": 2 }, sw);
      return optionButton(sw, it.name, state[key] === it.id, () => commit(() => { state[key] = it.id; }));
    });
  }

  function renderCloset() {
    const save = h("button", "fd-opt fd-save");
    save.type = "button";
    save.appendChild(h("span", "fd-save-ico", "💾"));
    save.appendChild(h("span", "fd-opt-lbl", "Save Look"));
    save.addEventListener("click", saveToCloset);
    optsEl.appendChild(save);
    if (!closet.length) optsEl.appendChild(h("span", "fd-empty", "Your closet is empty. Dress up, then tap Save Look! 💖"));
    closet.forEach((look, i) => {
      const card = h("div", "fd-look");
      const b = h("button", "fd-opt");
      b.type = "button";
      b.setAttribute("aria-label", "Wear " + look.name);
      b.appendChild(thumbSVG(look.state, VIEWS.full));
      b.appendChild(h("span", "fd-opt-lbl", look.name));
      b.addEventListener("click", () => commit(() => { state = normalize(look.state); }));
      const del = h("button", "fd-look-del", "✕");
      del.type = "button";
      del.setAttribute("aria-label", "Remove " + look.name);
      del.addEventListener("click", () => { closet.splice(i, 1); saveCloset(); renderUI(); });
      card.appendChild(b); card.appendChild(del);
      optsEl.appendChild(card);
    });
  }

  function catIcon(cat) {
    const s = E("svg", { viewBox: "0 0 32 32", class: "fd-cat-ico", "aria-hidden": "true" });
    const o = { stroke: LINE, sw: 1.8 };
    if (cat === "skin") { C(s, 16, 16, 11, findBy(SKINS, state.skin).hex, o); C(s, 12, 14, 1.5, LINE); C(s, 20, 14, 1.5, LINE); P(s, "M12 19 Q16 23 20 19", "none", o); }
    else if (cat === "hair") { P(s, "M6 26 C4 10 10 4 16 4 C22 4 28 10 26 26 C24 20 24 14 22 12 C20 16 12 16 10 12 C8 14 8 20 6 26 Z", findBy(HAIR_COLORS, state.hairColor).hex, o); }
    else if (cat === "face") { EL(s, 16, 16, 12, 9, "#fff", o); C(s, 16, 16, 6, findBy(EYE_COLORS, state.eyeColor).hex); C(s, 16, 16, 3, "#22141f"); C(s, 14, 14, 1.6, "#fff"); }
    else if (cat === "top") { P(s, "M11 5 L5 9 L8 15 L11 13 L11 27 L21 27 L21 13 L24 15 L27 9 L21 5 Q16 9 11 5 Z", findBy(COLORS, state.outfitColor).hex, o); }
    else if (cat === "bottom") { P(s, "M9 4 L23 4 L24 28 L18 28 L16 13 L14 28 L8 28 Z", findBy(COLORS, state.bottomsColor).hex, o); }
    else if (cat === "shoes") { P(s, "M6 10 L14 10 L15 17 L26 20 L26 25 L6 25 Z", findBy(SHOE_COLORS, state.shoesColor).hex, o); P(s, "M6 23 L26 23", "none", o); }
    else if (cat === "extra") { star(s, 16, 16, 12, "#ffd95e", o); }
    else if (cat === "buddy") { EL(s, 16, 18, 12, 10, "#ffb5d8", o); C(s, 12, 17, 1.5, LINE); C(s, 20, 17, 1.5, LINE); }
    else if (cat === "closet") { E("rect", { x: 6, y: 4, width: 20, height: 25, rx: 3, fill: "#ffd6ec", stroke: LINE, "stroke-width": 1.8 }, s); P(s, "M16 4 L16 29 M13 15 L13 18 M19 15 L19 18", "none", o); }
    return s;
  }

  function buildChrome() {
    const panel = tabsEl.parentElement;
    if (actionsEl || !panel) return;
    actionsEl = h("div", "fd-actions");
    const mk = (label, aria, fn, cls) => { const b = h("button", "fd-act " + (cls || ""), label); b.type = "button"; b.setAttribute("aria-label", aria); b.addEventListener("click", fn); actionsEl.appendChild(b); return b; };
    mk("↶ Undo", "Undo", undo, "undo");
    mk("↷ Redo", "Redo", redo, "redo");
    mk("🎲 Random", "Randomize outfit", randomize, "rand");
    mk("💾 Save to Closet", "Save this look to closet", saveToCloset, "save");
    panel.insertBefore(actionsEl, tabsEl);
    stepsEl = h("div", "fd-steps");
    stepsEl.setAttribute("role", "tablist");
    panel.insertBefore(stepsEl, optsEl);
    panel.classList.add("fd-panel");
    optsEl.classList.add("fd-grid");
  }

  function renderUI() {
    buildChrome();
    // actions state
    const ub = actionsEl.querySelector(".undo"), rb = actionsEl.querySelector(".redo");
    ub.disabled = !undoStack.length; rb.disabled = !redoStack.length;

    tabsEl.textContent = "";
    for (const c of CATS) {
      const btn = h("button", "stab fd-cat" + (c.id === activeCat ? " active" : ""));
      btn.type = "button";
      btn.setAttribute("role", "tab");
      btn.appendChild(catIcon(c.id));
      btn.appendChild(h("span", "", c.label));
      btn.addEventListener("click", () => { activeCat = c.id; activeStep = "style"; renderUI(); });
      tabsEl.appendChild(btn);
    }

    const cat = CATS.find((c) => c.id === activeCat) || CATS[0];
    stepsEl.textContent = "";
    const steps = cat.steps.filter((s) => !(s === "pattern" && false));
    if (steps.length > 1) {
      if (!steps.includes(activeStep)) activeStep = steps[0];
      const names = { style: cat.id === "face" ? "1 · Expression" : "1 · Style", pattern: "2 · Pattern", color: (steps.length === 3 ? "3" : "2") + " · " + (cat.id === "face" ? "Eye Color" : "Color") };
      steps.forEach((s) => {
        const b = h("button", "fd-step" + (s === activeStep ? " active" : ""), names[s]);
        b.type = "button";
        b.addEventListener("click", () => { activeStep = s; renderUI(); });
        stepsEl.appendChild(b);
      });
      stepsEl.hidden = false;
    } else {
      activeStep = "style";
      stepsEl.hidden = true;
    }
    if (cat.id === "bottom" && state.outfit === "dress") {
      stepsEl.hidden = false;
      stepsEl.appendChild(h("span", "fd-note", "👗 Dress selected — bottoms are tucked under the dress"));
    }

    optsEl.textContent = "";
    if (cat.id === "closet") { renderCloset(); return; }
    let items = [];
    if (activeStep === "pattern") items = patternOptions(cat.id);
    else if (activeStep === "color") items = colorOptions(cat.id);
    else items = styleOptions(cat.id);
    for (const it of items) optsEl.appendChild(it);
  }

  // ------------------------------------------------------------------ public API (same contract as before)
  window.__avatar3d = {
    enter() {
      buildStage();
      renderUI();
      active = true;
      lastT = performance.now();
      if (!rafId) rafId = requestAnimationFrame(tick);
    },
    leave() {
      active = false;
      if (rafId) { cancelAnimationFrame(rafId); rafId = 0; }
    },
    resize() {},
    get state() { return { ...state }; },
    setPart(key, val) {
      const map = { outfit: "outfit", bottoms: "bottoms" };
      void map;
      if (key in state) commit(() => { state = normalize({ ...state, [key]: val }); }, false);
    },
    wave: startWave,
  };
})();
