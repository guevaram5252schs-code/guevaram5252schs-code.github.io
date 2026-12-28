/* Fashion Star: shared, world-agnostic 2D fashion-doll studio with theme challenges, a friendly runway show,
   earned collections and an on-device lookbook. The SAME file ships unchanged in every app.
   Identity comes only from this script tag's data-* attributes:
     data-save-prefix, data-brand-title, data-world-id, data-custom-clothing-key, data-launcher, data-launcher-style, data-sound-hook
   Everything stays on this device: no network, no camera, no photo picker, no uploads, no ads, no purchases,
   no streaks, no reward nags, no push, no rating prompts. Sparkles fade slowly (well under 3 changes a second). */
(function () {
  "use strict";
  if (window.FashionStar) return;
  const TAU = Math.PI * 2;
  const SCRIPT = document.currentScript;
  const DS = (SCRIPT && SCRIPT.dataset) || {};
  const CFG = {
    savePrefix: DS.savePrefix || "app",
    brandTitle: DS.brandTitle || "My Studio",
    worldId: DS.worldId || "app",
    customClothingKey: DS.customClothingKey || "",
    launcher: DS.launcher || "",
    launcherStyle: DS.launcherStyle || "pill",
    soundHook: /^[A-Za-z_$][\w$]{0,40}$/.test(DS.soundHook || "") ? DS.soundHook : ""
  };
  const SAVE_KEY = CFG.savePrefix + ".fashionStar.v1";
  const CLOSET_SLOTS = 30, TIMER_SECS = 120;
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const lerp = (a, b, t) => a + (b - a) * t;
  const lp = (A, B, t) => [lerp(A[0], B[0], t), lerp(A[1], B[1], t)];
  const dist = (A, B) => Math.hypot(B[0] - A[0], B[1] - A[1]);
  const ease = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));
  const calm = () => !!(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);

  // ------------------------------------------------------------------ color helpers
  function rgb(h) { h = String(h || "#ffffff").replace("#", ""); if (h.length === 3) h = h.replace(/./g, "$&$&"); const n = parseInt(h, 16) || 0; return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }
  function hex(r, g, b) { return "#" + [r, g, b].map((v) => clamp(Math.round(v), 0, 255).toString(16).padStart(2, "0")).join(""); }
  function mixc(a, b, t) { const A = rgb(a), B = rgb(b); return hex(lerp(A[0], B[0], t), lerp(A[1], B[1], t), lerp(A[2], B[2], t)); }
  const PLUM = "#3a1f4d";
  function sh(h, amt) { return amt < 0 ? mixc(h, PLUM, -amt) : mixc(h, "#ffffff", amt); }
  function rgba(h, a) { const c = rgb(h); return "rgba(" + c[0] + "," + c[1] + "," + c[2] + "," + a + ")"; }
  function rng(seed) { let t = seed >>> 0; return () => { t = (t + 0x6D2B79F5) >>> 0; let r = Math.imul(t ^ (t >>> 15), 1 | t); r ^= r + Math.imul(r ^ (r >>> 7), 61 | r); return ((r ^ (r >>> 14)) >>> 0) / 4294967296; }; }
  function hashStr(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }

  // ------------------------------------------------------------------ catalog (every item earned by play; cost 0 = starter)
  const THEMES = [
    { id: "winter", name: "Winter", prompt: "Bundle up for a sparkly snow day! Think cozy knits, fluffy boots and warm layers.", tags: ["winter", "cozy", "warm"], bd: "snow", pal: ["#7fb6ff", "#e9f3ff"], pal2: "#4b6fd6", pal3: "#ffffff" },
    { id: "princess", name: "Princess", prompt: "The royal ball is tonight! Twirl in a gown, add a tiara and lots of sparkle.", tags: ["princess", "elegant", "sparkle"], bd: "stage", pal: ["#c9a8ff", "#fff0fb"], pal2: "#8a5bd6", pal3: "#ffd86b" },
    { id: "sporty", name: "Sporty Day", prompt: "Game day! Mix comfy sneakers, a track jacket and a bright ponytail.", tags: ["sporty", "active"], bd: "runway", pal: ["#5fb8ff", "#e8fbff"], pal2: "#2f7ad6", pal3: "#ffe27a" },
    { id: "pajama", name: "Pajama Party", prompt: "Sleepover time! Fluffy robes, bunny slippers and the comfiest cozy looks.", tags: ["pajama", "cozy", "comfy"], bd: "boutique", pal: ["#ffc6e0", "#fff4fa"], pal2: "#d667a3", pal3: "#c9b6ff" },
    { id: "space", name: "Space", prompt: "Blast off to the stars! Galaxy prints, moon boots and shiny silver.", tags: ["space", "starry", "futuristic"], bd: "stage", pal: ["#4b3b9a", "#a98bff"], pal2: "#2c2366", pal3: "#ffe98a" },
    { id: "sea", name: "Under the Sea", prompt: "Make a splash! Shimmery mermaid colors, seashells and pearls.", tags: ["sea", "ocean", "shimmer"], bd: "runway", pal: ["#38c6b8", "#d8fff7"], pal2: "#1d8f8a", pal3: "#ffc7d9" },
    { id: "garden", name: "Garden Party", prompt: "Tea in the flower garden! Florals, sun hats and sunny pastel colors.", tags: ["garden", "floral", "sunny"], bd: "garden", pal: ["#b8ecb0", "#fffbe0"], pal2: "#4f9a4a", pal3: "#ff9fb8" },
    { id: "holiday", name: "Holiday", prompt: "It's a festive party! Velvet reds, candy canes and jingle bells.", tags: ["holiday", "festive"], bd: "snow", pal: ["#e2384f", "#fff0f0"], pal2: "#a51f38", pal3: "#2f9a5a" }
  ];
  const TH = {}; THEMES.forEach((t) => (TH[t.id] = t));

  const LAYERS = [
    { id: "dress", name: "Dresses & Gowns", short: "Dresses", focus: "dress" },
    { id: "outer", name: "Outerwear & Jackets", short: "Jackets", focus: "outer" },
    { id: "legs", name: "Socks & Tights", short: "Socks", focus: "legs" },
    { id: "shoes", name: "Shoes", short: "Shoes", focus: "feet" },
    { id: "hair", name: "Hair", short: "Hair", focus: "head" },
    { id: "head", name: "Hats & Headwear", short: "Hats", focus: "head" },
    { id: "bag", name: "Bags", short: "Bags", focus: "bag" },
    { id: "jewel", name: "Jewelry", short: "Jewelry", focus: "jewel" },
    { id: "makeup", name: "Gentle Makeup", short: "Makeup", focus: "face" },
    { id: "pose", name: "Poses", short: "Poses", focus: "full" },
    { id: "custom", name: "My Designs", short: "My Designs", focus: "dress" }
  ];
  const I = (id, n, L, k, c, t, cost, extra) => Object.assign({ id, n, L, k, c, t, cost: cost || 0 }, extra || {});
  const ITEMS = [
    I("d_tutu", "Pink Tulle Party Dress", "dress", "tutu", ["#ff9ccf", "#ffd6ea", "#ffffff"], ["princess", "party", "sparkle"], 0, { fx: { sequins: 1, bow: 1 } }),
    I("d_sundress", "Daisy Sundress", "dress", "aline", ["#ffe07a", "#ffffff", "#7cc96b"], ["garden", "floral", "sunny"], 0, { p: "floral", fx: { ruffle: 1, bow: 1 } }),
    I("d_tennis", "Tennis Pleat Dress", "dress", "pleat", ["#ffffff", "#5fb8ff", "#ff6fa8"], ["sporty", "active"], 0, { fx: { stripe: 1, collar: 1 } }),
    I("d_night", "Cloud Nightgown", "dress", "night", ["#bfe3ff", "#ffffff", "#ffb8d9"], ["pajama", "cozy", "comfy"], 0, { p: "clouds", fx: { ruffle: 1, lace: 1 } }),
    I("d_sweater", "Snowflake Sweater Dress", "dress", "sweater", ["#7fb6ff", "#ffffff", "#e9f3ff"], ["winter", "cozy", "warm"], 0, { p: "snowband" }),
    I("d_velvet", "Holly Velvet Dress", "dress", "aline", ["#d6334f", "#ffffff", "#2f9a5a"], ["holiday", "festive", "cozy"], 0, { fx: { lace: 1, bow: 1, velvet: 1, furhem: 1 } }),
    I("d_wave", "Wave Ruffle Dress", "dress", "tiered", ["#5fd3d0", "#c9f4ff", "#ffffff"], ["sea", "ocean"], 0, { p: "waves", fx: { ruffle: 1 } }),
    I("d_galaxy", "Galaxy Swirl Dress", "dress", "aline", ["#4b3b9a", "#ff8fe0", "#8fe6ff"], ["space", "starry", "futuristic"], 0, { p: "galaxy", fx: { sequins: 1 } }),
    I("d_mermaid", "Mermaid Shimmer Gown", "dress", "mermaid", ["#38c6b8", "#b9fff1", "#a98bff"], ["sea", "shimmer", "elegant"], 6, { p: "scales", fx: { sequins: 1 } }),
    I("d_ballgown", "Starlight Ball Gown", "dress", "gown", ["#c9a8ff", "#fff3ff", "#ffd86b"], ["princess", "elegant", "sparkle"], 6, { fx: { sequins: 1, lace: 1, bow: 1 } }),
    I("d_rose", "Rose Garden Gown", "dress", "gown", ["#ff9fb2", "#fff0f3", "#78c27a"], ["garden", "floral", "princess", "elegant"], 8, { p: "roses", fx: { ruffle: 1 } }),
    I("d_aurora", "Aurora Ice Gown", "dress", "gown", ["#a9e6ff", "#ffffff", "#d9c8ff"], ["winter", "princess", "sparkle"], 10, { p: "snow", fx: { sequins: 1, lace: 1 } }),

    I("o_puffer", "Snow Puffer Coat", "outer", "puffer", ["#ff9ec8", "#ffffff", "#ffd6e8"], ["winter", "warm", "cozy"], 0),
    I("o_track", "Rainbow Track Jacket", "outer", "track", ["#5b7bff", "#ffffff", "#ffd84f"], ["sporty", "active"], 0),
    I("o_robe", "Fluffy Cloud Robe", "outer", "robe", ["#e3d4ff", "#ffffff", "#ffb8d9"], ["pajama", "cozy", "comfy"], 0),
    I("o_cardigan", "Petal Cardigan", "outer", "cardigan", ["#b8ecb0", "#ffffff", "#ff9fc1"], ["garden", "floral", "sunny"], 0),
    I("o_shawl", "Seafoam Pearl Shawl", "outer", "shawl", ["#9ff0e4", "#ffffff", "#fff6ee"], ["sea", "shimmer", "elegant"], 0),
    I("o_astro", "Silver Astro Jacket", "outer", "astro", ["#dfe6f5", "#8fd8ff", "#ff9fe8"], ["space", "futuristic"], 4),
    I("o_cape", "Royal Velvet Cape", "outer", "cape", ["#7b4bd6", "#ffd86b", "#ffffff"], ["princess", "elegant", "holiday"], 5),
    I("o_peacoat", "Candy Cane Peacoat", "outer", "peacoat", ["#e2384f", "#ffffff", "#ffd36b"], ["holiday", "winter", "festive"], 6),

    I("s_ruffle", "Ruffle Ankle Socks", "legs", "ankle", ["#ffffff", "#ffc6e0"], ["princess", "garden", "party"], 0),
    I("s_crew", "Sporty Crew Socks", "legs", "crew", ["#ffffff", "#5fb8ff"], ["sporty", "active"], 0),
    I("s_snowknee", "Snowflake Knee Socks", "legs", "knee", ["#9cc8ff", "#ffffff"], ["winter", "cozy", "warm"], 0),
    I("s_fuzzy", "Fuzzy Slipper Socks", "legs", "fuzzy", ["#ffc6e0", "#ffffff"], ["pajama", "cozy", "comfy"], 0),
    I("s_candy", "Candy Cane Tights", "legs", "tights", ["#ffffff", "#e2384f"], ["holiday", "festive"], 0, { p: "candy" }),
    I("s_shimmer", "Ocean Shimmer Tights", "legs", "tights", ["#7fdcd6", "#e2fff9"], ["sea", "shimmer"], 3, { p: "scales" }),
    I("s_star", "Starry Night Tights", "legs", "tights", ["#3d3a8f", "#ffe98a"], ["space", "starry"], 3, { p: "stars" }),
    I("s_lace", "Lace Petal Tights", "legs", "tights", ["#fff4fa", "#ffb3d4"], ["princess", "elegant", "garden"], 4, { p: "lace" }),

    I("sh_mary", "Mary Jane Flats", "shoes", "mary", ["#ff6fa8", "#ffffff"], ["princess", "garden", "party"], 0),
    I("sh_sneaker", "Rainbow Sneakers", "shoes", "sneaker", ["#ffffff", "#5fb8ff", "#ff7fb5"], ["sporty", "active"], 0),
    I("sh_boots", "Fuzzy Snow Boots", "shoes", "snowboot", ["#c8a27a", "#fff8ef"], ["winter", "warm", "cozy"], 0),
    I("sh_bunny", "Bunny Slippers", "shoes", "bunny", ["#ffffff", "#ffb6d2"], ["pajama", "cozy", "comfy"], 0),
    I("sh_sandal", "Seashell Sandals", "shoes", "sandal", ["#ffd7b8", "#ff9fb2"], ["sea", "garden", "sunny"], 0),
    I("sh_ruby", "Ruby Holiday Boots", "shoes", "tallboot", ["#d6334f", "#ffffff"], ["holiday", "festive", "winter"], 0),
    I("sh_glass", "Crystal Slippers", "shoes", "glass", ["#bdf0ff", "#ffffff"], ["princess", "sparkle", "elegant"], 5),
    I("sh_moon", "Moon Boots", "shoes", "moon", ["#e6ecf7", "#a98bff"], ["space", "futuristic"], 4),

    I("h_waves", "Long Waves", "hair", "waves", [], ["elegant", "princess"], 0),
    I("h_pony", "High Ponytail", "hair", "pony", [], ["sporty", "active"], 0),
    I("h_buns", "Space Buns", "hair", "buns", [], ["space", "sporty"], 0),
    I("h_braid", "Side Braid", "hair", "braid", [], ["garden", "sea"], 0),
    I("h_bob", "Curly Bob", "hair", "bob", [], ["cozy", "party"], 0),
    I("h_pig", "Pigtails", "hair", "pig", [], ["pajama", "comfy"], 0),
    I("h_updo", "Princess Updo", "hair", "updo", [], ["princess", "elegant", "holiday"], 5),
    I("h_mermaid", "Mermaid Waves", "hair", "mermaid", [], ["sea", "shimmer", "princess"], 4),

    I("hc_choc", "Chocolate", "hairColor", "", ["#6b3f2a"], [], 0), I("hc_espresso", "Espresso", "hairColor", "", ["#3b2622"], [], 0),
    I("hc_honey", "Honey Blonde", "hairColor", "", ["#e2ad5e"], [], 0), I("hc_auburn", "Auburn", "hairColor", "", ["#b5532f"], [], 0),
    I("hc_straw", "Strawberry", "hairColor", "", ["#f09a78"], [], 0), I("hc_lilac", "Lilac Dream", "hairColor", "", ["#b996ff"], [], 3),
    I("hc_mint", "Mint Swirl", "hairColor", "", ["#7fd9bd"], [], 3), I("hc_rose", "Rose Pink", "hairColor", "", ["#ff8fc0"], [], 3),

    I("hw_tiara", "Sparkle Tiara", "head", "tiara", ["#ffd86b", "#ff8fd1", "#8fe6ff"], ["princess", "sparkle", "elegant"], 0),
    I("hw_beanie", "Pom Beanie", "head", "beanie", ["#ff8fb8", "#ffffff"], ["winter", "cozy", "warm"], 0),
    I("hw_visor", "Sport Visor", "head", "visor", ["#5fb8ff", "#ffffff"], ["sporty", "active"], 0),
    I("hw_cloud", "Sleepy Cloud Headband", "head", "cloudband", ["#c9b6ff", "#ffffff", "#ffe27a"], ["pajama", "cozy"], 0),
    I("hw_sunhat", "Garden Sun Hat", "head", "sunhat", ["#f3d9a4", "#ff9fb8", "#8ed27a"], ["garden", "sunny", "floral"], 0),
    I("hw_holly", "Holly Bow Headband", "head", "holly", ["#d6334f", "#2f9a5a"], ["holiday", "festive"], 0),
    I("hw_antenna", "Star Antenna Headband", "head", "antenna", ["#a98bff", "#ffe27a"], ["space", "starry"], 3),
    I("hw_shell", "Seashell Crown", "head", "shellcrown", ["#ffcfc2", "#fff3e8", "#9ff0e4"], ["sea", "shimmer", "princess"], 4),
    I("hw_earmuffs", "Fluffy Earmuffs", "head", "earmuffs", ["#ffffff", "#9cc8ff"], ["winter", "warm"], 3),

    I("b_heart", "Heart Purse", "bag", "heart", ["#ff6fa8", "#ffd86b"], ["princess", "party"], 0),
    I("b_backpack", "Mini Backpack", "bag", "backpack", ["#5fb8ff", "#ffe27a"], ["sporty", "active"], 0),
    I("b_basket", "Flower Basket", "bag", "basket", ["#d9a86a", "#ff9fb8", "#8ed27a"], ["garden", "floral"], 0),
    I("b_plush", "Plushie Pal Bag", "bag", "plush", ["#ffd1e6", "#ffffff"], ["pajama", "cozy", "comfy"], 0),
    I("b_muff", "Snowball Muff Bag", "bag", "muff", ["#ffffff", "#9cc8ff"], ["winter", "warm", "cozy"], 0),
    I("b_moon", "Moon Orb Bag", "bag", "moon", ["#ffe98a", "#a98bff"], ["space", "starry"], 0),
    I("b_shell", "Clamshell Clutch", "bag", "shell", ["#ffc7d9", "#fff3e8"], ["sea", "shimmer"], 3),
    I("b_gift", "Gift Box Bag", "bag", "gift", ["#2f9a5a", "#d6334f", "#ffd86b"], ["holiday", "festive"], 3),

    I("j_pearls", "Pearl Necklace", "jewel", "pearls", ["#fffaf3"], ["princess", "elegant", "sea"], 0),
    I("j_star", "Star Pendant", "jewel", "pendant", ["#ffd86b"], ["space", "starry", "sparkle"], 0, { sub: "star" }),
    I("j_daisy", "Daisy Chain", "jewel", "daisy", ["#ffffff", "#ffd23f"], ["garden", "floral", "sunny"], 0),
    I("j_snow", "Snowflake Locket", "jewel", "pendant", ["#cfe8ff"], ["winter", "sparkle"], 0, { sub: "snow" }),
    I("j_bands", "Sport Wristbands", "jewel", "bands", ["#ff6fa8", "#5fb8ff"], ["sporty", "active"], 0),
    I("j_hearts", "Heart Charm Bracelets", "jewel", "bracelets", ["#ff9fc8", "#ffd86b"], ["pajama", "party", "comfy"], 0),
    I("j_bells", "Jingle Bell Necklace", "jewel", "bells", ["#d6334f", "#ffd86b"], ["holiday", "festive"], 0),
    I("j_shell", "Shell Charm Necklace", "jewel", "pendant", ["#ffc7d9"], ["sea", "ocean"], 3, { sub: "shell" }),

    I("bd_runway", "Runway", "backdrop", "runway", [], [], 0), I("bd_boutique", "Boutique", "backdrop", "boutique", [], [], 0),
    I("bd_garden", "Garden", "backdrop", "garden", [], [], 3), I("bd_snow", "Snow", "backdrop", "snow", [], [], 4), I("bd_stage", "Stage", "backdrop", "stage", [], [], 5),

    I("p_relaxed", "Relaxed", "pose", "relaxed", [], [], 0), I("p_wave", "Wave", "pose", "wave", [], [], 0), I("p_hips", "Hands on Hips", "pose", "hips", [], [], 0),
    I("p_twirl", "Twirl", "pose", "twirl", [], [], 2), I("p_peace", "Peace Sign", "pose", "peace", [], [], 2), I("p_curtsy", "Curtsy", "pose", "curtsy", [], [], 3)
  ];
  const IT = {}; ITEMS.forEach((it) => (IT[it.id] = it));
  const SKINS = ["#fbe1d0", "#f3c9a8", "#e2a87f", "#c78a5f", "#a06840", "#78492c"];
  const MAKEUP = {
    blush: [["none", "None", ""], ["rosy", "Rosy Blush", "#ff7fa3"], ["peach", "Peach Blush", "#ffa07f"], ["berry", "Berry Blush", "#e07bc0"]],
    lip: [["none", "None", ""], ["cherry", "Cherry Tint", "#ff6f8e"], ["peach", "Peach Tint", "#ff9f80"], ["berry", "Berry Tint", "#d96aa6"]],
    shadow: [["none", "None", ""], ["lavender", "Lavender", "#c9a6ff"], ["peach", "Peach", "#ffc2a1"], ["mint", "Mint", "#9fe8cf"]]
  };
  const mk = (kind, id) => (MAKEUP[kind].find((m) => m[0] === id) || MAKEUP[kind][0])[2];
  const POSE_IDS = ["relaxed", "wave", "twirl", "hips", "peace", "curtsy"];
  const DEFAULT_LOOK = { dress: "d_tutu", outer: null, legs: "s_ruffle", shoes: "sh_mary", hair: "h_waves", hairColor: "hc_choc", skin: 1, head: "hw_tiara", bag: null, jewel: null, blush: "rosy", lip: "none", shadow: "none", pose: "relaxed", custom: null };

  // ------------------------------------------------------------------ geometry helpers
  function cr(p, pts) {
    for (let i = 0; i < pts.length - 1; i++) {
      const p0 = pts[Math.max(0, i - 1)], p1 = pts[i], p2 = pts[i + 1], p3 = pts[Math.min(pts.length - 1, i + 2)], k = 1 / 6;
      p.bezierCurveTo(p1[0] + (p2[0] - p0[0]) * k, p1[1] + (p2[1] - p0[1]) * k, p2[0] - (p3[0] - p1[0]) * k, p2[1] - (p3[1] - p1[1]) * k, p2[0], p2[1]);
    }
  }
  function blob(pts) {
    const p = new Path2D(), n = pts.length; p.moveTo(pts[0][0], pts[0][1]);
    for (let i = 0; i < n; i++) {
      const p0 = pts[(i - 1 + n) % n], p1 = pts[i], p2 = pts[(i + 1) % n], p3 = pts[(i + 2) % n], k = 1 / 6;
      p.bezierCurveTo(p1[0] + (p2[0] - p0[0]) * k, p1[1] + (p2[1] - p0[1]) * k, p2[0] - (p3[0] - p1[0]) * k, p2[1] - (p3[1] - p1[1]) * k, p2[0], p2[1]);
    }
    p.closePath(); return p;
  }
  function limb(pts, ws) {
    const n = pts.length, Lp = [], Rp = [];
    for (let i = 0; i < n; i++) {
      const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)], dx = b[0] - a[0], dy = b[1] - a[1], d = Math.hypot(dx, dy) || 1, nx = -dy / d, ny = dx / d;
      Lp.push([pts[i][0] + nx * ws[i], pts[i][1] + ny * ws[i]]); Rp.push([pts[i][0] - nx * ws[i], pts[i][1] - ny * ws[i]]);
    }
    const p = new Path2D(); p.moveTo(Lp[0][0], Lp[0][1]); cr(p, Lp);
    const e = pts[n - 1], a1 = Math.atan2(Lp[n - 1][1] - e[1], Lp[n - 1][0] - e[0]); p.arc(e[0], e[1], ws[n - 1], a1, a1 - Math.PI, true);
    cr(p, Rp.slice().reverse());
    const s0 = pts[0], a0 = Math.atan2(Rp[0][1] - s0[1], Rp[0][0] - s0[0]); p.arc(s0[0], s0[1], ws[0], a0, a0 - Math.PI, true);
    p.closePath(); return { p, Lp, Rp };
  }
  function ellP(x, y, rx, ry, rot) { const p = new Path2D(); p.ellipse(x, y, Math.max(0.01, rx), Math.max(0.01, ry), rot || 0, 0, TAU); return p; }
  function starP(x, y, r, inner, pts, rot) { const p = new Path2D(); const n = pts || 5; for (let i = 0; i < n * 2; i++) { const rr = i % 2 ? r * (inner || 0.45) : r, a = (rot == null ? -Math.PI / 2 : rot) + i * Math.PI / n; if (i) p.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); else p.moveTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); } p.closePath(); return p; }
  function heartP(x, y, s) { const p = new Path2D(); p.moveTo(x, y + 0.9 * s); p.bezierCurveTo(x - 1.35 * s, y - 0.05 * s, x - 0.62 * s, y - 1.12 * s, x, y - 0.38 * s); p.bezierCurveTo(x + 0.62 * s, y - 1.12 * s, x + 1.35 * s, y - 0.05 * s, x, y + 0.9 * s); p.closePath(); return p; }
  function sparkP(x, y, r) { const p = new Path2D(); p.moveTo(x, y - r); p.quadraticCurveTo(x + r * 0.16, y - r * 0.16, x + r, y); p.quadraticCurveTo(x + r * 0.16, y + r * 0.16, x, y + r); p.quadraticCurveTo(x - r * 0.16, y + r * 0.16, x - r, y); p.quadraticCurveTo(x - r * 0.16, y - r * 0.16, x, y - r); p.closePath(); return p; }

  // cel shading: shadow base, lit base offset toward the light (upper left), soft sheen gradient, tinted outline
  function cel(c, path, base, o) {
    o = o || {};
    c.save();
    c.fillStyle = sh(base, -(o.sh == null ? 0.22 : o.sh)); c.fill(path);
    c.clip(path);
    c.translate(o.dx == null ? -2.4 : o.dx, o.dy == null ? -1.3 : o.dy); c.fillStyle = base; c.fill(path);
    c.restore();
    if (o.gx != null) {
      c.save(); c.clip(path);
      const g = c.createLinearGradient(o.gx, o.gy || 0, o.gx2, o.gy2 || 0);
      g.addColorStop(0, "rgba(255,255,255," + (o.hi == null ? 0.3 : o.hi) + ")"); g.addColorStop(0.38, "rgba(255,255,255,0)"); g.addColorStop(1, "rgba(58,31,77,0.12)");
      c.fillStyle = g; c.fillRect(-300, -300, 700, 1100); c.restore();
    }
    if (o.line !== false) { c.strokeStyle = o.ln || rgba(sh(base, -0.6), 0.72); c.lineWidth = o.lw || 1.05; c.lineJoin = "round"; c.stroke(path); }
  }
  // draped fabric: multi-stop fold gradient + vertical depth + tinted outline
  function fabric(c, path, col, o) {
    const x0 = o.x0, x1 = o.x1, n = o.folds || 0;
    c.save();
    const g = c.createLinearGradient(x0, 0, x1, 0);
    g.addColorStop(0, sh(col, 0.2));
    if (n) { for (let i = 1; i < n * 2; i++) { const u = i / (n * 2); g.addColorStop(u, i % 2 ? sh(col, -0.08 - 0.1 * u) : sh(col, 0.1 * (1 - u))); } }
    else g.addColorStop(0.42, col);
    g.addColorStop(1, sh(col, -0.28));
    c.fillStyle = g; c.fill(path);
    c.clip(path);
    if (o.y0 != null) {
      const v = c.createLinearGradient(0, o.y0, 0, o.y1);
      v.addColorStop(0, "rgba(255,255,255,0.14)"); v.addColorStop(0.55, "rgba(255,255,255,0)"); v.addColorStop(1, "rgba(58,31,77,0.18)");
      c.fillStyle = v; c.fillRect(x0 - 20, o.y0 - 10, x1 - x0 + 40, o.y1 - o.y0 + 20);
    }
    c.restore();
    if (o.line !== false) { c.strokeStyle = rgba(sh(col, -0.62), 0.75); c.lineWidth = o.lw || 1.05; c.stroke(path); }
  }
  function sparkle(c, x, y, r, a, col) { c.save(); c.globalAlpha = clamp(a, 0, 1); c.fillStyle = col || "#ffffff"; c.fill(sparkP(x, y, r)); c.restore(); }
  function sequins(c, path, col, n, seed, t, b) {
    const R = rng(seed); c.save(); c.clip(path);
    for (let i = 0; i < n; i++) {
      const x = lerp(b[0], b[2], R()), y = lerp(b[1], b[3], R()), r = 0.7 + R() * 1.0, tw = 0.55 + 0.45 * Math.sin(t * 1.3 + i * 1.7);
      c.globalAlpha = 0.5 + 0.4 * tw; c.fillStyle = sh(col, 0.55); c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill();
      c.globalAlpha = tw; c.fillStyle = "#ffffff"; c.beginPath(); c.arc(x - r * 0.3, y - r * 0.3, r * 0.4, 0, TAU); c.fill();
    }
    c.restore();
  }
  function bow(c, x, y, s, col, rot) {
    c.save(); c.translate(x, y); c.rotate(rot || 0); c.scale(s, s);
    for (const k of [-1, 1]) {
      const tl = new Path2D(); tl.moveTo(k * 0.8, 1); tl.quadraticCurveTo(k * 4, 7, k * 7.5, 13); tl.lineTo(k * 4.6, 12.4); tl.lineTo(k * 3.4, 15); tl.quadraticCurveTo(k * 1.4, 8, -k * 0.6, 1.4); tl.closePath();
      cel(c, tl, sh(col, -0.06), { lw: 0.6, dx: -0.8, dy: -0.4 });
    }
    for (const k of [-1, 1]) {
      const lpp = new Path2D(); lpp.moveTo(0, 0); lpp.bezierCurveTo(k * 4, -7.5, k * 13, -8, k * 12, -1); lpp.bezierCurveTo(k * 11.5, 5, k * 4, 4, 0, 0); lpp.closePath();
      cel(c, lpp, col, { lw: 0.6, dx: -0.9, dy: -0.6, gx: -12, gx2: 12, hi: 0.35 });
      c.strokeStyle = rgba(sh(col, -0.45), 0.5); c.lineWidth = 0.5; c.beginPath(); c.moveTo(k * 2, -0.5); c.quadraticCurveTo(k * 7, -4, k * 9.5, -2); c.stroke();
    }
    cel(c, ellP(0, 0, 2.6, 3.1), sh(col, -0.04), { lw: 0.6, dx: -0.5, dy: -0.4 });
    c.restore();
  }
  function lace(c, pts, col, r) {
    c.save();
    for (let i = 0; i < pts.length; i++) {
      const [x, y] = pts[i];
      c.fillStyle = col; c.strokeStyle = rgba(sh(col, -0.35), 0.7); c.lineWidth = 0.5;
      c.beginPath(); c.arc(x, y, r, 0, Math.PI); c.closePath(); c.fill(); c.stroke();
      c.fillStyle = rgba(sh(col, -0.3), 0.55); c.beginPath(); c.arc(x, y + r * 0.42, r * 0.28, 0, TAU); c.fill();
    }
    c.restore();
  }

  // ------------------------------------------------------------------ fabric motifs (clipped by caller)
  function flower5(c, x, y, r, petal, center) {
    for (let i = 0; i < 5; i++) { const a = i * TAU / 5 - Math.PI / 2; c.fillStyle = petal; c.beginPath(); c.ellipse(x + Math.cos(a) * r * 0.62, y + Math.sin(a) * r * 0.62, r * 0.52, r * 0.36, a, 0, TAU); c.fill(); }
    c.fillStyle = center; c.beginPath(); c.arc(x, y, r * 0.34, 0, TAU); c.fill();
  }
  function snowflake(c, x, y, r, col, w) {
    c.save(); c.strokeStyle = col; c.lineWidth = w || 0.7; c.lineCap = "round"; c.beginPath();
    for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3, ex = x + Math.cos(a) * r, ey = y + Math.sin(a) * r; c.moveTo(x, y); c.lineTo(ex, ey); const mx = x + Math.cos(a) * r * 0.6, my = y + Math.sin(a) * r * 0.6; for (const d of [-0.6, 0.6]) { c.moveTo(mx, my); c.lineTo(mx + Math.cos(a + d) * r * 0.32, my + Math.sin(a + d) * r * 0.32); } }
    c.stroke(); c.restore();
  }
  function motif(c, kind, col, b, seed, t, base) {
    const R = rng(seed || 7), [x0, y0, x1, y1] = b;
    c.save();
    if (kind === "floral") { for (let y = y0, row = 0; y < y1 + 10; y += 15, row++) for (let x = x0 + (row % 2) * 8; x < x1 + 10; x += 16) flower5(c, x + R() * 3, y + R() * 3, 3.6, col, "#ffc93c"); }
    else if (kind === "roses") { for (let y = y0, row = 0; y < y1 + 12; y += 18, row++) for (let x = x0 + (row % 2) * 10; x < x1 + 12; x += 20) { const xx = x + R() * 4, yy = y + R() * 4; c.fillStyle = "#6fb56d"; c.beginPath(); c.ellipse(xx + 4, yy + 3, 3, 1.5, 0.6, 0, TAU); c.fill(); c.fillStyle = sh(col, -0.05); c.beginPath(); c.arc(xx, yy, 3.6, 0, TAU); c.fill(); c.strokeStyle = sh(col, -0.35); c.lineWidth = 0.6; c.beginPath(); c.arc(xx, yy, 2.2, 0.4, 5.2); c.stroke(); c.beginPath(); c.arc(xx + 0.4, yy - 0.2, 1.1, 2, 7); c.stroke(); } }
    else if (kind === "stars") { for (let y = y0, row = 0; y < y1 + 8; y += 11, row++) for (let x = x0 + (row % 2) * 6; x < x1 + 8; x += 12) { c.fillStyle = col; c.fill(starP(x + R() * 2, y + R() * 2, 2.2 + R(), 0.45)); } }
    else if (kind === "snow" || kind === "snowband") { for (let y = y0, row = 0; y < y1 + 10; y += 14, row++) for (let x = x0 + (row % 2) * 8; x < x1 + 10; x += 16) snowflake(c, x + R() * 2, y + R() * 2, 3 + R() * 1.4, rgba(col, 0.9), 0.65); }
    else if (kind === "scales") { c.strokeStyle = rgba(col, 0.75); c.lineWidth = 0.7; for (let y = y0, row = 0; y < y1 + 6; y += 4.5, row++) for (let x = x0 + (row % 2) * 3.5; x < x1 + 6; x += 7) { c.beginPath(); c.arc(x, y, 3.6, 0.15 * Math.PI, 0.85 * Math.PI); c.stroke(); } }
    else if (kind === "waves") { c.strokeStyle = rgba(col, 0.85); c.lineWidth = 1.1; for (let y = y0; y < y1 + 6; y += 9) { c.beginPath(); for (let x = x0 - 4; x <= x1 + 4; x += 2) { const yy = y + Math.sin(x * 0.35) * 1.6; if (x === x0 - 4) c.moveTo(x, yy); else c.lineTo(x, yy); } c.stroke(); } }
    else if (kind === "clouds") { for (let y = y0, row = 0; y < y1 + 10; y += 17, row++) for (let x = x0 + (row % 2) * 10; x < x1 + 10; x += 20) { c.fillStyle = rgba(col, 0.92); for (const q of [[0, 0, 3], [3.2, -1.2, 3.4], [6.2, 0, 2.8], [3, 1.2, 3]]) { c.beginPath(); c.arc(x + q[0], y + q[1], q[2], 0, TAU); c.fill(); } } }
    else if (kind === "galaxy") {
      for (let i = 0; i < 5; i++) { const x = lerp(x0, x1, R()), y = lerp(y0, y1, R()), r = 14 + R() * 18, g = c.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, rgba(i % 2 ? col : (base || "#8fe6ff"), 0.55)); g.addColorStop(1, rgba(col, 0)); c.fillStyle = g; c.fillRect(x - r, y - r, r * 2, r * 2); }
      for (let i = 0; i < 40; i++) { const x = lerp(x0, x1, R()), y = lerp(y0, y1, R()), tw = 0.5 + 0.5 * Math.sin(t * 1.1 + i); c.fillStyle = "rgba(255,255,255," + (0.45 + 0.5 * tw) + ")"; c.beginPath(); c.arc(x, y, 0.4 + R() * 0.7, 0, TAU); c.fill(); }
      for (let i = 0; i < 6; i++) sparkle(c, lerp(x0, x1, R()), lerp(y0, y1, R()), 2.2, 0.6 + 0.4 * Math.sin(t + i), "#fff6c9");
    }
    else if (kind === "candy") { c.strokeStyle = col; c.lineWidth = 3.2; for (let y = y0 - 40; y < y1 + 10; y += 9) { c.beginPath(); c.moveTo(x0 - 10, y); c.lineTo(x1 + 10, y + 18); c.stroke(); } }
    else if (kind === "lace") { c.strokeStyle = rgba(col, 0.9); c.lineWidth = 0.6; for (let y = y0, row = 0; y < y1 + 6; y += 7, row++) for (let x = x0 + (row % 2) * 4; x < x1 + 6; x += 8) { c.beginPath(); c.arc(x, y, 2, 0, TAU); c.stroke(); c.fillStyle = rgba(col, 0.7); c.beginPath(); c.arc(x, y, 0.6, 0, TAU); c.fill(); } }
    else if (kind === "dots") { c.fillStyle = col; for (let y = y0, row = 0; y < y1 + 6; y += 8, row++) for (let x = x0 + (row % 2) * 4; x < x1 + 6; x += 8) { c.beginPath(); c.arc(x, y, 1.5, 0, TAU); c.fill(); } }
    c.restore();
  }

  // ------------------------------------------------------------------ poses -> skeleton (doll units: head top ~6, feet ~394)
  const POSE_DEF = {
    relaxed: { tilt: 0, head: 0.03, dip: 0, flow: 0.08, flare: 0, swing: 0, arm: { L: { e: [7, 52], w: [12, 102], h: "relax" }, R: { e: [7, 52], w: [12, 102], h: "relax" } }, leg: { L: { k: [1, 80], a: [2, 160] }, R: { k: [1, 80], a: [2, 160] } } },
    wave: { tilt: -0.02, head: 0.08, dip: 0, flow: 0.25, flare: 0.06, swing: -0.12, arm: { L: { e: [7, 52], w: [11, 102], h: "relax" }, R: { e: [36, -12], w: [46, -60], h: "wave" } }, leg: { L: { k: [0, 80], a: [1, 160] }, R: { k: [4, 80], a: [8, 160] } } },
    twirl: { tilt: 0.06, head: 0.12, dip: 0, flow: 0.95, flare: 0.62, swing: 0.5, arm: { L: { e: [40, 22], w: [80, 20], h: "open" }, R: { e: [42, 12], w: [84, 2], h: "open" } }, leg: { L: { k: [2, 80], a: [3, 160] }, R: { k: [-3, 74], a: [-13, 150], tip: 1 } } },
    hips: { tilt: 0.035, head: -0.06, dip: 0, flow: -0.18, flare: 0.08, swing: 0.12, arm: { L: { e: [37, 42], w: [-1, 86], h: "hip" }, R: { e: [37, 42], w: [-1, 86], h: "hip" } }, leg: { L: { k: [5, 80], a: [11, 160] }, R: { k: [5, 80], a: [11, 160] } } },
    peace: { tilt: -0.04, head: -0.13, dip: 0, flow: -0.32, flare: 0.06, swing: -0.18, arm: { L: { e: [7, 52], w: [12, 101], h: "relax" }, R: { e: [32, 36], w: [14, -12], h: "peace" } }, leg: { L: { k: [3, 80], a: [4, 160] }, R: { k: [-6, 78], a: [-1, 158] } } },
    curtsy: { tilt: 0, head: 0.15, dip: 7, flow: 0.2, flare: 0.35, swing: 0, arm: { L: { e: [21, 46], w: [42, 88], h: "pinch" }, R: { e: [21, 46], w: [42, 88], h: "pinch" } }, leg: { L: { k: [-4, 72], a: [-12, 146], back: 1 }, R: { k: [3, 74], a: [4, 153] } } }
  };
  function skel(pid, t, walk) {
    const P = POSE_DEF[pid] || POSE_DEF.relaxed;
    const S = { pid: walk != null ? "walk" : pid, tilt: P.tilt, head: P.head, dip: P.dip || 0, flow: P.flow, flare: P.flare, swing: P.swing, hands: {}, back: {}, tip: {}, sh: { L: [-29, 114], R: [29, 114] }, el: {}, wr: {}, hip: { L: [-12, 210], R: [12, 210] }, kn: {}, an: {} };
    const idle = Math.sin(t * 1.5) * 0.05;
    S.flow += idle; S.swing += idle * 0.4;
    if (walk != null) { S.tilt = Math.sin(walk) * 0.025; S.head = 0.02; S.flow = Math.sin(walk) * 0.25; S.swing = Math.sin(walk) * 0.22; S.flare = 0.12; S.dip = -Math.abs(Math.cos(walk)) * 2.5; }
    for (const side of ["L", "R"]) {
      const s = side === "L" ? -1 : 1, a = P.arm[side], l = P.leg[side];
      let e = a.e, w = a.w, k = l.k, an = l.a;
      if (walk != null) {
        const ph = walk + (side === "L" ? 0 : Math.PI), sw = Math.sin(ph);
        e = [8, 52 - sw * 2]; w = [12 + sw * 5, 100 - sw * 5];
        const lift = Math.max(0, -sw);
        k = [1 + sw * 2, 80 - lift * 5]; an = [2 + sw * 4, 160 - lift * 12];
      }
      if (a.h === "wave" && walk == null) { const wv = Math.sin(t * 3.2) * 6; w = [w[0] + wv, w[1] + Math.abs(wv) * 0.3]; }
      S.el[side] = [S.sh[side][0] + s * e[0], S.sh[side][1] + e[1]];
      S.wr[side] = [S.sh[side][0] + s * w[0], S.sh[side][1] + w[1]];
      S.kn[side] = [S.hip[side][0] + s * k[0], S.hip[side][1] + k[1]];
      S.an[side] = [S.hip[side][0] + s * an[0], S.hip[side][1] + an[1]];
      S.hands[side] = walk != null ? "relax" : a.h; S.back[side] = walk == null && !!l.back; S.tip[side] = walk == null && !!l.tip;
    }
    return S;
  }

  // ------------------------------------------------------------------ item paint extras
  Object.assign(IT.d_tutu, { sash: "#ffd6ea", bowc: "#ff6fb0" }); Object.assign(IT.d_sundress, { sash: "#ffffff", bowc: "#ff9fc1" });
  Object.assign(IT.d_velvet, { sash: "#2f9a5a", bowc: "#2f9a5a" }); Object.assign(IT.d_ballgown, { sash: "#ffd86b", bowc: "#ffd86b" });
  Object.assign(IT.d_rose, { sash: "#ff7f9b", bowc: "#ff7f9b" }); Object.assign(IT.d_aurora, { sash: "#d9c8ff" }); Object.assign(IT.d_wave, { sash: "#ffffff" }); Object.assign(IT.d_galaxy, { sash: "#c9b6ff" });
  Object.assign(IT.d_tennis, { sash: "" }); Object.assign(IT.d_night, { sash: "" }); Object.assign(IT.d_sweater, { sash: "" });

  const TEE = "#f7f1fb", LEGGINGS = "#6f5a96", EYE = "#8a5a3c";

  // ------------------------------------------------------------------ Clothing Maker designs (read-only bridge)
  const CU_ITEMS = ["hoodie", "tee", "dress", "skirt", "jacket", "sneakers", "hat", "sketch"];
  const cuKind = (it) => (it === "hoodie" || it === "tee" || it === "jacket" ? "top" : it === "dress" || it === "sketch" ? "dress" : it === "skirt" ? "skirt" : it === "sneakers" ? "shoes" : it === "hat" ? "hat" : "");
  const CU_NAMES = { hoodie: "Hoodie", tee: "Tee", dress: "Dress", skirt: "Skirt", jacket: "Jacket", sneakers: "Sneakers", hat: "Beanie", sketch: "Sketch Dress" };
  const cleanCache = new WeakMap();
  function cleanDesign(v) {
    if (!v || typeof v !== "object") return null;
    if (cleanCache.has(v)) return cleanCache.get(v);
    const hx = (s, d) => (typeof s === "string" && /^#[0-9a-fA-F]{6}$/.test(s) ? s.toLowerCase() : d);
    const out = { item: CU_ITEMS.indexOf(v.item) >= 0 ? v.item : "tee", c1: hx(v.c1, "#ff9ecb"), c2: hx(v.c2, "#ffffff"), pat: typeof v.pat === "string" ? v.pat.slice(0, 16) : "solid", name: typeof v.name === "string" && v.name.trim() ? v.name.trim().slice(0, 28) : "My Design", patches: [], draw: { s: [] } };
    if (Array.isArray(v.patches)) for (const p of v.patches.slice(0, 16)) if (p && typeof p.s === "string" && isFinite(p.x) && isFinite(p.y)) out.patches.push({ s: p.s.slice(0, 16), x: clamp(+p.x, 0, 200), y: clamp(+p.y, 0, 200), z: clamp(+p.z || 1, 0.5, 1.6) });
    let tot = 0;
    if (v.draw && Array.isArray(v.draw.s)) for (const s of v.draw.s.slice(0, 90)) {
      if (!s || !Array.isArray(s.p) || !s.p.length) continue;
      const p = []; for (const q of s.p.slice(0, 1500)) if (Array.isArray(q) && isFinite(q[0]) && isFinite(q[1])) p.push([clamp(+q[0], -20, 220), clamp(+q[1], -20, 220)]);
      if (!p.length || tot + p.length > 4800) continue; tot += p.length;
      out.draw.s.push({ b: typeof s.b === "string" ? s.b : "marker", c: hx(s.c, "#3b2a4a"), w: clamp(+s.w || 3, 0.8, 18), e: s.e ? 1 : 0, m: s.m ? 1 : 0, p });
    }
    cleanCache.set(v, out); return out;
  }
  function readDesigns() {
    const out = [];
    if (!CFG.customClothingKey) return out;
    try {
      const v = JSON.parse(localStorage.getItem(CFG.customClothingKey) || "null");
      if (!v || typeof v !== "object") return out;
      const list = Array.isArray(v.closet) ? v.closet : Array.isArray(v.items) ? v.items : [];
      const seen = new Set();
      const add = (d, src) => { const c = cleanDesign(d); if (!c) return; const sig = JSON.stringify([c.item, c.c1, c.c2, c.pat, c.patches.length, c.draw.s.length, c.name]); if (seen.has(sig)) return; seen.add(sig); out.push({ d: c, src }); };
      list.slice(0, 48).forEach((d, i) => add(d, "closet:" + i));
      if (v.cur && ((v.cur.draw && v.cur.draw.s && v.cur.draw.s.length) || (v.cur.patches && v.cur.patches.length) || v.cur.pat !== "solid")) add(v.cur, "current");
    } catch (e) {}
    return out;
  }
  function sticker(g, id, x, y, r) {
    g.save(); g.translate(x, y);
    const face = (col, ears) => {
      if (ears === "cat") for (const s of [-1, 1]) { g.fillStyle = sh(col, -0.1); g.beginPath(); g.moveTo(s * r * 0.85, -r * 0.2); g.lineTo(s * r * 0.7, -r * 1.05); g.lineTo(s * r * 0.15, -r * 0.75); g.closePath(); g.fill(); }
      if (ears === "bunny") for (const s of [-1, 1]) { g.fillStyle = col; g.beginPath(); g.ellipse(s * r * 0.4, -r * 1.0, r * 0.24, r * 0.62, s * 0.12, 0, TAU); g.fill(); g.fillStyle = "#ffb3c8"; g.beginPath(); g.ellipse(s * r * 0.4, -r * 0.98, r * 0.11, r * 0.42, s * 0.12, 0, TAU); g.fill(); }
      if (ears === "bear") for (const s of [-1, 1]) { g.fillStyle = sh(col, -0.15); g.beginPath(); g.arc(s * r * 0.72, -r * 0.68, r * 0.32, 0, TAU); g.fill(); }
      if (ears === "frog") for (const s of [-1, 1]) { g.fillStyle = col; g.beginPath(); g.arc(s * r * 0.5, -r * 0.62, r * 0.36, 0, TAU); g.fill(); g.fillStyle = "#fff"; g.beginPath(); g.arc(s * r * 0.5, -r * 0.62, r * 0.24, 0, TAU); g.fill(); }
      g.fillStyle = col; g.beginPath(); g.ellipse(0, 0, r, r * 0.86, 0, 0, TAU); g.fill();
      g.strokeStyle = "rgba(58,31,77,0.35)"; g.lineWidth = r * 0.08; g.stroke();
      g.fillStyle = "#3b2440"; for (const s of [-1, 1]) { g.beginPath(); g.arc(s * r * 0.38, -r * 0.05, r * 0.12, 0, TAU); g.fill(); }
      g.fillStyle = "rgba(255,110,150,0.45)"; for (const s of [-1, 1]) { g.beginPath(); g.ellipse(s * r * 0.62, r * 0.22, r * 0.16, r * 0.1, 0, 0, TAU); g.fill(); }
      g.strokeStyle = "#3b2440"; g.lineWidth = r * 0.07; g.beginPath(); g.arc(0, r * 0.18, r * 0.16, 0.2, Math.PI - 0.2); g.stroke();
    };
    if (id === "kitty") face("#ffb35c", "cat"); else if (id === "bunny") face("#ffffff", "bunny"); else if (id === "bear") face("#c8875a", "bear"); else if (id === "frog") face("#8fdc7a", "frog");
    else if (id === "mochi" || id === "dumpling") face(id === "mochi" ? "#fff6fa" : "#f6e2c4", "");
    else if (id === "cloud") { g.fillStyle = "#ffffff"; for (const q of [[-0.45, 0.1, 0.5], [0, -0.2, 0.62], [0.48, 0.1, 0.48], [0, 0.25, 0.5]]) { g.beginPath(); g.arc(q[0] * r, q[1] * r, q[2] * r, 0, TAU); g.fill(); } }
    else if (id === "paw") { g.fillStyle = "#7a4a5a"; g.beginPath(); g.ellipse(0, r * 0.25, r * 0.5, r * 0.4, 0, 0, TAU); g.fill(); for (const q of [[-0.55, -0.25], [-0.2, -0.6], [0.2, -0.6], [0.55, -0.25]]) { g.beginPath(); g.arc(q[0] * r, q[1] * r, r * 0.2, 0, TAU); g.fill(); } }
    else if (id === "sparkle") { g.fillStyle = "#fff3a8"; g.fill(sparkP(0, 0, r)); }
    else if (id === "bow") { g.restore(); bow(g, x, y, r / 12, "#ff6fa8"); return; }
    else if (id === "rainbow") { ["#ff6b6b", "#ffbf5a", "#ffe27a", "#8fdc7a", "#8fd0ff"].forEach((col, i) => { g.strokeStyle = col; g.lineWidth = r * 0.16; g.beginPath(); g.arc(0, r * 0.4, r * (0.95 - i * 0.16), Math.PI, TAU); g.stroke(); }); }
    else if (id === "berry") { g.fillStyle = "#ff4d6d"; g.fill(heartP(0, 0.1 * r, r * 0.8)); g.fillStyle = "#6fcf6a"; g.beginPath(); g.ellipse(0, -r * 0.6, r * 0.45, r * 0.18, 0, 0, TAU); g.fill(); }
    else if (id === "daisy") flower5(g, 0, 0, r, "#ffffff", "#ffc93c");
    else if (id === "crown") { g.fillStyle = "#ffd86b"; g.beginPath(); g.moveTo(-r, r * 0.5); g.lineTo(-r, -r * 0.3); g.lineTo(-r * 0.5, r * 0.1); g.lineTo(0, -r * 0.6); g.lineTo(r * 0.5, r * 0.1); g.lineTo(r, -r * 0.3); g.lineTo(r, r * 0.5); g.closePath(); g.fill(); }
    else if (id === "rocket") { g.fillStyle = "#e8eef8"; g.beginPath(); g.ellipse(0, 0, r * 0.4, r * 0.9, 0, 0, TAU); g.fill(); g.fillStyle = "#ff6b6b"; g.beginPath(); g.arc(0, -r * 0.1, r * 0.18, 0, TAU); g.fill(); }
    else if (id === "butterfly") { for (const s of [-1, 1]) { g.fillStyle = "#c6a8ff"; g.beginPath(); g.ellipse(s * r * 0.45, -r * 0.2, r * 0.45, r * 0.38, s * 0.4, 0, TAU); g.fill(); g.fillStyle = "#ff9ecb"; g.beginPath(); g.ellipse(s * r * 0.38, r * 0.35, r * 0.3, r * 0.26, -s * 0.4, 0, TAU); g.fill(); } }
    else if (id === "boba") { g.fillStyle = "#f3d9b8"; g.beginPath(); g.moveTo(-r * 0.6, -r * 0.6); g.lineTo(r * 0.6, -r * 0.6); g.lineTo(r * 0.45, r * 0.8); g.lineTo(-r * 0.45, r * 0.8); g.closePath(); g.fill(); g.fillStyle = "#4a2c2a"; for (let i = 0; i < 5; i++) { g.beginPath(); g.arc(-r * 0.3 + i * r * 0.15, r * 0.55, r * 0.09, 0, TAU); g.fill(); } }
    else if (id === "star") { g.fillStyle = "#ffe27a"; g.fill(starP(0, 0, r)); }
    else { g.fillStyle = "#ff8fbf"; g.fill(heartP(0, 0, r * 0.8)); }
    g.restore();
  }
  const texCache = new WeakMap();
  function designTex(d) {
    if (texCache.has(d)) return texCache.get(d);
    const N = 256, cv = document.createElement("canvas"); cv.width = cv.height = N;
    const g = cv.getContext("2d"); g.scale(N / 200, N / 200);
    g.fillStyle = d.c1; g.fillRect(-10, -10, 220, 220);
    const c2 = d.c2; g.fillStyle = c2; g.strokeStyle = c2;
    if (d.pat === "stripes") for (let y = 0; y < 200; y += 20) g.fillRect(0, y, 200, 9);
    else if (d.pat === "dots") { for (let y = 10, r = 0; y < 200; y += 20, r++) for (let x = 10 + (r % 2) * 10; x < 205; x += 20) { g.beginPath(); g.arc(x, y, 4, 0, TAU); g.fill(); } }
    else if (d.pat === "hearts") { for (let y = 12, r = 0; y < 205; y += 24, r++) for (let x = 12 + (r % 2) * 12; x < 210; x += 24) g.fill(heartP(x, y, 5)); }
    else if (d.pat === "stars") { for (let y = 12, r = 0; y < 205; y += 24, r++) for (let x = 12 + (r % 2) * 12; x < 210; x += 24) g.fill(starP(x, y, 6)); }
    else if (d.pat === "tiedye") { for (let r = 150, i = 0; r > 0; r -= 18, i++) { g.fillStyle = i % 2 ? rgba(c2, 0.75) : rgba(d.c1, 0.9); g.beginPath(); g.arc(100 + Math.sin(i) * 8, 100 + Math.cos(i) * 8, r, 0, TAU); g.fill(); } }
    else if (d.pat === "plaid") { g.globalAlpha = 0.45; for (let i = 0; i < 200; i += 32) { g.fillRect(i, 0, 11, 200); g.fillRect(0, i, 200, 11); } g.globalAlpha = 0.8; g.lineWidth = 1.2; for (let i = 20; i < 200; i += 32) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i, 200); g.moveTo(0, i); g.lineTo(200, i); g.stroke(); } g.globalAlpha = 1; }
    else if (d.pat === "colorblock") g.fillRect(0, 100, 200, 100);
    else if (d.pat === "checker") { for (let y = 0; y < 200; y += 20) for (let x = (y / 20) % 2 ? 20 : 0; x < 200; x += 40) g.fillRect(x, y, 20, 20); }
    if (d.draw.s.length) {
      const lay = document.createElement("canvas"); lay.width = lay.height = N;
      const lg = lay.getContext("2d"); lg.scale(N / 200, N / 200); lg.lineCap = lg.lineJoin = "round";
      for (const s of d.draw.s) {
        const vs = s.m ? [s.p, s.p.map((q) => [200 - q[0], q[1]])] : [s.p];
        for (const p of vs) {
          lg.globalCompositeOperation = s.e ? "destination-out" : "source-over";
          lg.strokeStyle = s.c; lg.fillStyle = s.c; lg.globalAlpha = s.b === "chalk" ? 0.72 : 1;
          if (s.b === "glitter" && !s.e) { for (let i = 0; i < p.length; i++) { lg.beginPath(); lg.arc(p[i][0], p[i][1], Math.max(0.8, s.w * 0.35), 0, TAU); lg.fill(); } continue; }
          lg.lineWidth = s.w * (s.b === "marker" ? 1.5 : 1);
          if ((s.b === "trim" || s.b === "stitch") && !s.e) lg.setLineDash([3, 2.4]);
          lg.beginPath(); lg.moveTo(p[0][0], p[0][1]); if (p.length === 1) lg.lineTo(p[0][0] + 0.1, p[0][1]); for (let i = 1; i < p.length; i++) lg.lineTo(p[i][0], p[i][1]); lg.stroke(); lg.setLineDash([]);
        }
      }
      g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(lay, 0, 0); g.restore();
    }
    for (const p of d.patches) sticker(g, p.s, p.x, p.y, 13 * p.z);
    texCache.set(d, cv); return cv;
  }
  const CU_SRC = { hoodie: [30, 24, 170, 188], tee: [32, 30, 168, 172], jacket: [28, 24, 172, 188], dress: [42, 14, 158, 192], sketch: [52, 12, 148, 196], skirt: [36, 50, 164, 172], sneakers: [18, 60, 182, 160], hat: [30, 26, 170, 150] };
  function drawTex(c, path, tex, src, dst) { c.save(); c.clip(path); const k = 256 / 200; c.drawImage(tex, src[0] * k, src[1] * k, (src[2] - src[0]) * k, (src[3] - src[1]) * k, dst[0], dst[1], dst[2], dst[3]); c.restore(); }
  function shadeOver(c, path, x0, x1, y0, y1, folds) {
    c.save(); c.clip(path);
    const g = c.createLinearGradient(x0, 0, x1, 0); g.addColorStop(0, "rgba(255,255,255,0.3)");
    const n = folds || 0; for (let i = 1; i < n * 2; i++) g.addColorStop(i / (n * 2), i % 2 ? "rgba(58,31,77,0.12)" : "rgba(255,255,255,0.08)");
    g.addColorStop(0.45, "rgba(255,255,255,0.02)"); g.addColorStop(1, "rgba(58,31,77,0.34)");
    c.fillStyle = g; c.fill(path);
    const v = c.createLinearGradient(0, y0, 0, y1); v.addColorStop(0, "rgba(255,255,255,0.12)"); v.addColorStop(0.6, "rgba(255,255,255,0)"); v.addColorStop(1, "rgba(58,31,77,0.2)");
    c.fillStyle = v; c.fill(path); c.restore();
    c.strokeStyle = "rgba(58,31,77,0.6)"; c.lineWidth = 1.05; c.stroke(path);
  }

  // ------------------------------------------------------------------ body
  const torso = (X, fn) => { const c = X.c; c.save(); c.translate(0, 206); c.rotate(X.S.tilt); c.translate(0, -206); fn(); c.restore(); };
  const headT = (X, fn) => { const c = X.c; c.save(); c.translate(0, 100); c.rotate(X.S.head); c.translate(0, -100); fn(); c.restore(); };
  function teePath(hem, wide) {
    const w = wide || 0, h = hem || 214, p = new Path2D();
    p.moveTo(-10, 103); p.quadraticCurveTo(0, 113, 10, 103);
    p.bezierCurveTo(18, 106, 27 + w, 108, 31 + w, 114); p.bezierCurveTo(33 + w, 130, 24 + w, 140, 21 + w, 152);
    p.bezierCurveTo(18 + w, 165, 17 + w, 172, 19 + w, 184); p.bezierCurveTo(22 + w, 196, 26 + w, h - 10, 27 + w, h);
    p.quadraticCurveTo(0, h + 6, -27 - w, h);
    p.bezierCurveTo(-26 - w, h - 10, -22 - w, 196, -19 - w, 184); p.bezierCurveTo(-17 - w, 172, -18 - w, 165, -21 - w, 152);
    p.bezierCurveTo(-24 - w, 140, -33 - w, 130, -31 - w, 114); p.bezierCurveTo(-27 - w, 108, -18, 106, -10, 103); p.closePath(); return p;
  }
  function neck(X) {
    const c = X.c, p = new Path2D(); p.moveTo(-7.6, 82); p.lineTo(7.6, 82); p.bezierCurveTo(8, 94, 8.5, 102, 11, 108); p.lineTo(-11, 108); p.bezierCurveTo(-8.5, 102, -8, 94, -7.6, 82); p.closePath();
    cel(c, p, X.R.skin, { lw: 0.8 });
    c.save(); c.clip(p); const g = c.createLinearGradient(0, 84, 0, 97); g.addColorStop(0, rgba(sh(X.R.skin, -0.4), 0.45)); g.addColorStop(1, rgba(sh(X.R.skin, -0.4), 0)); c.fillStyle = g; c.fillRect(-12, 82, 24, 18); c.restore();
  }
  function baseTee(X) {
    const c = X.c, p = teePath(214); cel(c, p, TEE, { gx: -31, gx2: 31, hi: 0.35, lw: 1 });
    c.strokeStyle = rgba(sh(TEE, -0.3), 0.8); c.lineWidth = 1.2; c.beginPath(); c.moveTo(-9.4, 104.6); c.quadraticCurveTo(0, 113.6, 9.4, 104.6); c.stroke();
    c.strokeStyle = "rgba(120,90,150,0.22)"; c.lineWidth = 0.8; c.beginPath(); c.moveTo(-12, 140); c.quadraticCurveTo(-8, 170, -12, 205); c.moveTo(13, 150); c.quadraticCurveTo(9, 175, 14, 206); c.stroke();
    X.log.push("baseTee");
  }
  function hipBlock(X) {
    const c = X.c, p = new Path2D(); p.moveTo(-26, 198); p.lineTo(26, 198); p.bezierCurveTo(27, 210, 26, 220, 22, 228); p.quadraticCurveTo(10, 236, 0, 238); p.quadraticCurveTo(-10, 236, -22, 228); p.bezierCurveTo(-26, 220, -27, 210, -26, 198); p.closePath();
    cel(c, p, LEGGINGS, { lw: 1 }); X.log.push("baseLeggings");
  }
  function legPts(S, side) { const s = side === "L" ? -1 : 1, H = S.hip[side], K = S.kn[side], A = S.an[side]; return { s, H, K, A, pts: [[H[0] + s * 1.5, H[1] - 8], lp(H, K, 0.5), K, lp(K, A, 0.42), A], ws: [13.4, 11.6, 7.4, 7.6, 4.6] }; }
  function footPath(A, s, tip, k) {
    k = k || 1; const x = A[0], y = A[1], p = new Path2D();
    if (tip) { p.moveTo(x - 4.6 * k, y - 2); p.bezierCurveTo(x - 5 * k, y + 8 * k, x - 2 * k + s, y + 17 * k, x + s * 1.5, y + 19 * k); p.bezierCurveTo(x + 4 * k + s, y + 17 * k, x + 5 * k, y + 8 * k, x + 4.6 * k, y - 2); }
    else { p.moveTo(x - 5 * k, y - 3); p.bezierCurveTo(x - 6.6 * k, y + 5 * k, x - 6 * k + s * 2, y + 15 * k, x + s * 3, y + 16 * k); p.bezierCurveTo(x + 6.5 * k + s * 3, y + 16 * k, x + 7 * k, y + 6 * k, x + 5 * k, y - 3); }
    p.closePath(); return p;
  }
  function leg(X, side) {
    const { c, S, R } = X, L = legPts(S, side), s = L.s, A = L.A, tip = S.tip[side];
    cel(c, footPath(A, s, tip, 1), R.skin, { lw: 0.8 });
    const lg = limb(L.pts, L.ws.map((w) => w + 0.9));
    cel(c, lg.p, LEGGINGS, { gx: L.K[0] - 13, gx2: L.K[0] + 13, hi: 0.24, lw: 1 });
    c.strokeStyle = "rgba(255,255,255,0.16)"; c.lineWidth = 1.4; c.beginPath(); c.moveTo(L.pts[1][0] - 5, L.pts[1][1]); c.quadraticCurveTo(L.K[0] - 4, L.K[1], L.pts[3][0] - 3.5, L.pts[3][1]); c.stroke();
    X.log.push("baseLeggings:" + side);
    if (R.legs) legwear(X, side, L, R.legs);
    if (S.back[side]) { c.save(); c.globalAlpha = 0.14; c.fillStyle = PLUM; c.fill(lg.p); c.restore(); }
    if (X.shoes) shoe(X, side, L, X.shoes); else if (X.cuK === "shoes") customShoe(X, side, L);
  }
  function legwear(X, side, L, it) {
    const c = X.c, [c1, c2] = it.c, s = L.s, A = L.A, K = L.K, tip = X.S.tip[side];
    if (it.k === "tights") {
      const p = limb(L.pts, L.ws.map((w) => w + 1.2)).p;
      cel(c, p, c1, { gx: K[0] - 13, gx2: K[0] + 13, hi: 0.3, lw: 0.9 });
      c.save(); c.clip(p); motif(c, it.p, c2, [K[0] - 18, 196, K[0] + 18, A[1] + 6], 11 + (s > 0 ? 3 : 0), X.t); const g = c.createLinearGradient(K[0] - 13, 0, K[0] + 13, 0); g.addColorStop(0, "rgba(255,255,255,0.18)"); g.addColorStop(0.5, "rgba(255,255,255,0)"); g.addColorStop(1, "rgba(58,31,77,0.22)"); c.fillStyle = g; c.fill(p); c.restore();
      cel(c, footPath(A, s, tip, 1.06), c1, { lw: 0.8 });
      return;
    }
    const u0 = it.k === "ankle" ? 0.8 : it.k === "crew" ? 0.55 : it.k === "fuzzy" ? 0.5 : -0.04;
    const top = lp(K, A, u0), pts = [top, lp(K, A, (u0 + 1) / 2), A], ws = [lerp(7.6, 5, Math.max(0, u0)) + 1.4, lerp(7.6, 5, (u0 + 1) / 2) + 1.3, 5.9];
    const p = limb(pts, ws).p; const foot = footPath(A, s, tip, 1.1);
    cel(c, foot, c1, { lw: 0.8 }); cel(c, p, c1, { gx: K[0] - 10, gx2: K[0] + 10, hi: 0.3, lw: 0.9 });
    const ang = Math.atan2(A[1] - K[1], A[0] - K[0]) - Math.PI / 2;
    c.save(); c.translate(top[0], top[1]); c.rotate(ang);
    const w = ws[0];
    if (it.k === "ankle") { for (let i = -3; i <= 3; i++) { c.fillStyle = c2; c.strokeStyle = rgba(sh(c2, -0.4), 0.6); c.lineWidth = 0.4; c.beginPath(); c.arc(i * w / 3.2, 1, w / 3.4, 0, Math.PI); c.fill(); c.stroke(); } }
    else if (it.k === "crew") { c.fillStyle = c2; c.fillRect(-w, 3, w * 2, 1.8); c.fillRect(-w, 6.4, w * 2, 1.8); }
    else if (it.k === "fuzzy") { for (let i = -3; i <= 3; i++) for (const yy of [0, 3]) { c.fillStyle = i % 2 ? "#ffffff" : c2; c.beginPath(); c.arc(i * w / 3.2, yy, w / 3, 0, TAU); c.fill(); } }
    else { c.fillStyle = sh(c1, -0.1); c.fillRect(-w, -1, w * 2, 5); c.strokeStyle = rgba(sh(c1, -0.4), 0.5); c.lineWidth = 0.5; for (let x = -w + 1.5; x < w; x += 2) { c.beginPath(); c.moveTo(x, -1); c.lineTo(x, 4); c.stroke(); } }
    c.restore();
    if (it.k === "knee") { c.save(); c.clip(p); snowflake(c, lp(K, A, 0.45)[0], lp(K, A, 0.45)[1], 3.2, c2, 0.8); snowflake(c, lp(K, A, 0.75)[0] + s, lp(K, A, 0.75)[1], 2.4, c2, 0.7); c.restore(); }
  }
  function shaft(K, A, u0, add) { const top = lp(K, A, u0); return limb([top, lp(K, A, (u0 + 1) / 2), A], [lerp(7.6, 5, u0) + add, lerp(7.6, 5, (u0 + 1) / 2) + add, 5 + add]).p; }
  function shoe(X, side, L, it) {
    const { c, t } = X, [c1, c2, c3] = it.c, s = L.s, A = L.A, K = L.K, tip = X.S.tip[side], k = it.k;
    if (k === "mary") {
      const p = footPath([A[0], A[1] + 1], s, tip, 1.28); cel(c, p, c1, { gx: A[0] - 8, gx2: A[0] + 8, hi: 0.45, lw: 0.9 });
      c.fillStyle = "rgba(255,255,255,0.55)"; c.beginPath(); c.ellipse(A[0] - 2 + s * 2, A[1] + 11, 2.4, 1.2, -0.4, 0, TAU); c.fill();
      c.strokeStyle = sh(c1, -0.2); c.lineWidth = 1.8; c.beginPath(); c.moveTo(A[0] - 6, A[1] + 3); c.quadraticCurveTo(A[0], A[1] + 5.5, A[0] + 6, A[1] + 3); c.stroke();
      c.fillStyle = c2; c.beginPath(); c.arc(A[0] + s * 4, A[1] + 3.8, 1.3, 0, TAU); c.fill();
    } else if (k === "sneaker" || k === "glass") {
      if (k === "glass") { c.save(); c.globalAlpha = 0.62; cel(c, footPath([A[0], A[1] + 1], s, tip, 1.3), c1, { lw: 0.9, hi: 0.6, gx: A[0] - 8, gx2: A[0] + 8 }); c.restore(); c.strokeStyle = "rgba(255,255,255,0.9)"; c.lineWidth = 0.9; c.beginPath(); c.moveTo(A[0] - 4, A[1] + 4); c.quadraticCurveTo(A[0] - 5, A[1] + 11, A[0] - 1 + s, A[1] + 15); c.stroke(); sparkle(c, A[0] + s * 3, A[1] + 7, 3.2, 0.6 + 0.4 * Math.sin(t * 1.4 + s), "#ffffff"); cel(c, ellP(A[0] + s * 2, A[1] + 3, 2.4, 1.8), "#ff9fd8", { lw: 0.5 }); return; }
      const p = footPath([A[0], A[1] + 1], s, tip, 1.38); cel(c, p, c1, { gx: A[0] - 9, gx2: A[0] + 9, hi: 0.35, lw: 0.9 });
      c.save(); c.clip(p); c.fillStyle = "#ffffff"; c.fillRect(A[0] - 12, A[1] + 15, 24, 8); c.strokeStyle = "rgba(58,31,77,0.35)"; c.lineWidth = 0.7; c.beginPath(); c.moveTo(A[0] - 12, A[1] + 15); c.lineTo(A[0] + 12, A[1] + 15); c.stroke();
      c.strokeStyle = c3; c.lineWidth = 2; c.beginPath(); c.moveTo(A[0] - s * 6, A[1] + 12); c.quadraticCurveTo(A[0], A[1] + 8, A[0] + s * 8, A[1] + 11); c.stroke(); c.restore();
      c.strokeStyle = c2; c.lineWidth = 1; for (let i = 0; i < 3; i++) { c.beginPath(); c.moveTo(A[0] - 3, A[1] + 1 + i * 3); c.lineTo(A[0] + 3, A[1] + 2 + i * 3); c.stroke(); }
    } else if (k === "snowboot" || k === "tallboot" || k === "moon") {
      const u0 = k === "tallboot" ? 0.05 : k === "moon" ? 0.42 : 0.48, add = k === "moon" ? 4.4 : 2.6;
      const sp = shaft(K, A, u0, add), fp = footPath([A[0], A[1] + 1], s, tip, k === "moon" ? 1.65 : 1.4);
      cel(c, fp, c1, { lw: 0.9, gx: A[0] - 10, gx2: A[0] + 10, hi: 0.35 }); cel(c, sp, c1, { lw: 0.9, gx: K[0] - 10, gx2: K[0] + 10, hi: k === "tallboot" ? 0.5 : 0.3 });
      const top = lp(K, A, u0), ang = Math.atan2(A[1] - K[1], A[0] - K[0]) - Math.PI / 2, w = lerp(7.6, 5, u0) + add + 1;
      if (k === "moon") { c.save(); c.clip(sp); c.strokeStyle = c2; c.lineWidth = 2.2; for (const u of [0.6, 0.78]) { const q = lp(K, A, u); c.beginPath(); c.moveTo(q[0] - 12, q[1] + 1); c.lineTo(q[0] + 12, q[1] + 1); c.stroke(); } c.restore(); c.fillStyle = sh(c1, -0.12); c.beginPath(); c.ellipse(A[0] + s * 3, A[1] + 22, 11, 3.4, 0, 0, TAU); c.fill(); }
      else { c.save(); c.translate(top[0], top[1]); c.rotate(ang); for (let i = -3; i <= 3; i++) for (const yy of [-1, 2.4]) { c.fillStyle = (i + (yy > 0 ? 1 : 0)) % 2 ? c2 : sh(c2, -0.06); c.beginPath(); c.arc(i * w / 3.2, yy, w / 2.9, 0, TAU); c.fill(); } c.restore(); }
      if (k === "tallboot") { c.fillStyle = "rgba(255,255,255,0.45)"; c.beginPath(); c.ellipse(lp(K, A, 0.4)[0] - 3, lp(K, A, 0.4)[1], 1.4, 10, 0, 0, TAU); c.fill(); }
    } else if (k === "bunny") {
      const cx = A[0] + s * 2, cy = A[1] + 9;
      for (const e of [-1, 1]) { cel(c, ellP(cx + e * 4, cy - 10, 2.6, 7, e * 0.25), c1, { lw: 0.7 }); c.fillStyle = c2; c.beginPath(); c.ellipse(cx + e * 4, cy - 10, 1.2, 4.6, e * 0.25, 0, TAU); c.fill(); }
      cel(c, blob([[cx - 11, cy + 2], [cx - 8, cy - 6], [cx, cy - 8], [cx + 8, cy - 6], [cx + 11, cy + 2], [cx + 7, cy + 9], [cx, cy + 10], [cx - 7, cy + 9]]), c1, { lw: 0.8, gx: cx - 10, gx2: cx + 10, hi: 0.4 });
      c.fillStyle = "#3b2440"; c.beginPath(); c.arc(cx - 3.4, cy - 1, 1, 0, TAU); c.arc(cx + 3.4, cy - 1, 1, 0, TAU); c.fill();
      c.fillStyle = c2; c.beginPath(); c.ellipse(cx, cy + 1.5, 1.4, 1, 0, 0, TAU); c.fill(); c.fillStyle = "rgba(255,120,160,0.4)"; c.beginPath(); c.ellipse(cx - 6, cy + 2, 1.8, 1.1, 0, 0, TAU); c.ellipse(cx + 6, cy + 2, 1.8, 1.1, 0, 0, TAU); c.fill();
    } else if (k === "sandal") {
      c.fillStyle = sh(c1, -0.1); c.beginPath(); c.ellipse(A[0] + s * 3, A[1] + 16.5, 8, 2.4, 0, 0, TAU); c.fill();
      c.strokeStyle = c2; c.lineWidth = 2; c.beginPath(); c.moveTo(A[0] - 5.5, A[1] + 6); c.quadraticCurveTo(A[0], A[1] + 9, A[0] + 6, A[1] + 6); c.moveTo(A[0] - 6, A[1] + 11); c.quadraticCurveTo(A[0] + s * 2, A[1] + 14, A[0] + 7, A[1] + 11); c.stroke();
      c.fillStyle = "#fff3e8"; c.beginPath(); c.moveTo(A[0] + s, A[1] + 9); c.arc(A[0] + s, A[1] + 9, 2.6, Math.PI * 1.1, Math.PI * 1.9); c.closePath(); c.fill(); c.strokeStyle = "rgba(200,120,130,0.7)"; c.lineWidth = 0.4; c.stroke();
    }
  }

  // ------------------------------------------------------------------ arms + hands
  const AW = [7.6, 5.0, 3.8];
  function armGeom(S, side) { const s = side === "L" ? -1 : 1, A = [S.sh[side][0] - s * 3, S.sh[side][1] + 1], B = S.el[side], C = S.wr[side]; return { s, side, A, B, C, l1: dist(A, B), l2: dist(B, C) }; }
  function armAlong(G, u0, u1, add, puff) {
    const T = G.l1 + G.l2, ue = G.l1 / T, pts = [], ws = [];
    for (let i = 0; i <= 6; i++) {
      const u = lerp(u0, u1, i / 6); let p, w;
      if (u <= ue) { const k = u / ue; p = lp(G.A, G.B, k); w = lerp(AW[0], AW[1], k) + Math.sin(Math.PI * k) * 0.8; }
      else { const k = (u - ue) / (1 - ue); p = lp(G.B, G.C, k); w = lerp(AW[1], AW[2], k) + Math.sin(Math.PI * k) * 0.6; }
      pts.push(p); ws.push(w + add + (puff ? puff * Math.sin(Math.PI * (i / 6)) : 0));
    }
    return { pts, ws };
  }
  function sleeve(X, G, u0, u1, add, puff, col, o) {
    const c = X.c, a = armAlong(G, u0, u1, add, puff), L = limb(a.pts, a.ws);
    cel(c, L.p, col, { lw: 0.95, gx: G.A[0] - 12, gx2: G.A[0] + 12, hi: 0.3 });
    o = o || {};
    if (o.tex) { drawTex(c, L.p, o.tex, o.src, [G.A[0] - 16, G.A[1] - 6, 32, 120]); shadeOver(c, L.p, G.A[0] - 12, G.A[0] + 12, G.A[1], G.C[1], 1); }
    const n = a.pts.length, e = a.pts[n - 1], pr = a.pts[n - 2], ang = Math.atan2(e[1] - pr[1], e[0] - pr[0]), w = a.ws[n - 1];
    if (o.cuff) { c.save(); c.translate(e[0], e[1]); c.rotate(ang); cel(c, ellP(-1.2, 0, 2.8, w + 0.7), o.cuff, { lw: 0.7, dx: -0.6, dy: -0.4 }); if (o.fluffy) { for (let i = -2; i <= 2; i++) { c.fillStyle = i % 2 ? o.cuff : sh(o.cuff, -0.06); c.beginPath(); c.arc(-1, i * w / 2.2, w / 2.4, 0, TAU); c.fill(); } } c.restore(); }
    if (o.stripe) { c.save(); c.clip(L.p); c.strokeStyle = o.stripe; c.lineWidth = 1.3; for (const off of [-0.25, 0.1]) { c.beginPath(); a.pts.forEach((q, i) => { const nx = i < n - 1 ? a.pts[i + 1] : q, pv = i ? a.pts[i - 1] : q, dx = nx[0] - pv[0], dy = nx[1] - pv[1], d = Math.hypot(dx, dy) || 1, x = q[0] + (-dy / d) * a.ws[i] * off * G.s, y = q[1] + (dx / d) * a.ws[i] * off * G.s; if (i) c.lineTo(x, y); else c.moveTo(x, y); }); c.stroke(); } c.restore(); }
    if (o.quilt) { c.save(); c.clip(L.p); c.strokeStyle = rgba(sh(col, -0.5), 0.45); c.lineWidth = 0.8; for (const i of [2, 4]) { const q = a.pts[i], q2 = a.pts[i + 1], ang2 = Math.atan2(q2[1] - q[1], q2[0] - q[0]); c.save(); c.translate(q[0], q[1]); c.rotate(ang2); c.beginPath(); c.moveTo(0, -a.ws[i]); c.quadraticCurveTo(2, 0, 0, a.ws[i]); c.stroke(); c.restore(); } c.restore(); }
    if (o.ruffle) { c.save(); c.translate(e[0], e[1]); c.rotate(ang); for (let i = -2; i <= 2; i++) { c.fillStyle = o.ruffle; c.strokeStyle = rgba(sh(o.ruffle, -0.4), 0.5); c.lineWidth = 0.4; c.beginPath(); c.arc(0.5, i * w / 2.4, w / 2.6, -Math.PI / 2, Math.PI / 2); c.fill(); c.stroke(); } c.restore(); }
    c.strokeStyle = rgba(sh(col, -0.55), 0.3); c.lineWidth = 0.7; const mid = a.pts[3]; c.beginPath(); c.moveTo(mid[0] - 2, mid[1] - 2); c.quadraticCurveTo(mid[0] + 1, mid[1], mid[0] - 1.5, mid[1] + 3); c.stroke();
    return L;
  }
  function hand(X, G) {
    const { c, S, R } = X, type = S.hands[G.side], s = G.s, ang = Math.atan2(G.C[1] - G.B[1], G.C[0] - G.B[0]);
    const skin = R.skin, o = { lw: 0.75, dx: -0.7, dy: -0.5 };
    c.save(); c.translate(G.C[0], G.C[1]); c.rotate(ang - Math.PI / 2);
    const finger = (a, len, w) => { const b = [Math.sin(a) * 3.5, 6.5 + Math.cos(a) * 2], e = [Math.sin(a) * (3.5 + len), 6.5 + Math.cos(a) * (2 + len)]; cel(c, limb([b, lp(b, e, 0.5), e], [w, w * 0.95, w * 0.85]).p, skin, o); };
    if (type === "open" || type === "wave") { cel(c, ellP(0, 4.8, 4.6, 5.3), skin, o); for (let i = 0; i < 4; i++) finger((-0.5 + i * 0.33), 5.4 - Math.abs(i - 1.5) * 0.7, 1.35); cel(c, limb([[s * -3.6, 3], [s * -6, 5], [s * -7.6, 7]], [1.5, 1.4, 1.2]).p, skin, o); }
    else if (type === "peace") { cel(c, ellP(0, 4.2, 4.6, 4.9), skin, o); finger(-0.3, 9, 1.45); finger(0.3, 9.5, 1.45); cel(c, ellP(s * 1.6, 6.2, 3, 1.6, 0.2), skin, o); }
    else if (type === "hip" || type === "pinch") { cel(c, ellP(0, 3.8, 4.8, 4.5), skin, o); c.strokeStyle = rgba(sh(skin, -0.45), 0.5); c.lineWidth = 0.5; c.beginPath(); c.moveTo(-2.6, 6.2); c.lineTo(-2.2, 7.6); c.moveTo(0, 6.6); c.lineTo(0, 8); c.moveTo(2.4, 6.2); c.lineTo(2.2, 7.6); c.stroke(); }
    else { cel(c, ellP(0, 5, 4.1, 5.8), skin, o); cel(c, ellP(s * 0.6, 10, 3.3, 3.4), skin, o); cel(c, ellP(-s * 3.4, 4.6, 1.5, 2.8, -s * 0.4), skin, o); }
    c.restore();
  }
  function arm(X, side) {
    const { c, S, R } = X, G = armGeom(S, side), a = armAlong(G, 0, 1, 0, 0);
    cel(c, limb(a.pts, a.ws).p, R.skin, { lw: 0.85, gx: G.A[0] - 10, gx2: G.A[0] + 10, hi: 0.22 });
    sleeve(X, G, 0, 0.34, 2.2, 0, TEE, { cuff: sh(TEE, -0.06) }); X.log.push("baseTeeSleeve:" + side);
    const d = X.dress;
    if (d && d.k === "night") sleeve(X, G, 0, 0.5, 3.4, 3.4, d.c[0], { ruffle: d.c[1] });
    if (d && d.k === "sweater") sleeve(X, G, 0, 0.93, 2.4, 0.6, d.c[0], { cuff: sh(d.c[0], -0.08) });
    if (X.cuK === "top") { const cu = X.R.custom; sleeve(X, G, 0, cu.item === "tee" ? 0.38 : 0.93, cu.item === "tee" ? 2.8 : 2.8, 0.6, cu.c1, { tex: designTex(cu), src: [0, 40, 60, 190], cuff: cu.item === "tee" ? null : sh(cu.c1, -0.12) }); }
    if (R.outer) outerSleeve(X, G, R.outer);
    hand(X, G);
    if (R.jewel && (R.jewel.k === "bands" || R.jewel.k === "bracelets")) wristJewel(X, G, R.jewel);
  }
  function wristJewel(X, G, it) {
    const c = X.c, [c1, c2] = it.c, a = armAlong(G, 0.9, 0.95, 0, 0), q = a.pts[3], q2 = a.pts[5], ang = Math.atan2(q2[1] - q[1], q2[0] - q[0]);
    c.save(); c.translate(q[0], q[1]); c.rotate(ang);
    if (it.k === "bands") { cel(c, ellP(0, 0, 3.4, 5.6), G.s > 0 ? c2 : c1, { lw: 0.7, dx: -0.5, dy: -0.5 }); c.fillStyle = "rgba(255,255,255,0.8)"; c.fillRect(-0.5, -5, 1, 10); }
    else { for (let i = -2; i <= 2; i++) { cel(c, ellP(0, i * 1.9, 1.2, 1.2), i % 2 ? c2 : c1, { lw: 0.4, dx: -0.3, dy: -0.3 }); } c.fillStyle = c1; c.fill(heartP(2.6, 5.8, 1.9)); }
    c.restore();
  }

  // ------------------------------------------------------------------ head, face, makeup
  function headPath() { const p = new Path2D(); p.moveTo(0, 13); p.bezierCurveTo(22, 13, 35, 28, 35, 50); p.bezierCurveTo(35, 68, 26, 82, 14, 90); p.quadraticCurveTo(0, 97, -14, 90); p.bezierCurveTo(-26, 82, -35, 68, -35, 50); p.bezierCurveTo(-35, 28, -22, 13, 0, 13); p.closePath(); return p; }
  const HEAD = headPath();
  function headBase(X) {
    const c = X.c, sk = X.R.skin;
    for (const s of [-1, 1]) { cel(c, ellP(s * 34, 61, 4.6, 7.2), sk, { lw: 0.8 }); c.fillStyle = rgba(sh(sk, -0.3), 0.5); c.beginPath(); c.ellipse(s * 34, 61, 2, 3.8, 0, 0, TAU); c.fill(); }
    cel(c, HEAD, sk, { gx: -35, gx2: 35, hi: 0.26, lw: 1, dx: -2.2, dy: -1.8 });
  }
  function eye(c, x, y, s, shadow, hairCol, t) {
    if (shadow) { const g = c.createRadialGradient(x + s * 1, y - 6, 1, x + s * 1, y - 6, 13); g.addColorStop(0, rgba(shadow, 0.6)); g.addColorStop(1, rgba(shadow, 0)); c.fillStyle = g; c.beginPath(); c.ellipse(x + s * 1, y - 5, 13, 8.5, 0, 0, TAU); c.fill(); }
    const blink = (Math.sin(t * 0.9 + s) > 0.995);
    const sc = new Path2D(); sc.moveTo(x - s * 9, y + 1); sc.bezierCurveTo(x - s * 5, y - 12.5, x + s * 6, y - 13, x + s * 10.2, y - 2.4); sc.bezierCurveTo(x + s * 7.5, y + 10.5, x - s * 5, y + 11.5, x - s * 9, y + 1); sc.closePath();
    if (blink) { c.strokeStyle = "#2a1630"; c.lineWidth = 1.8; c.beginPath(); c.moveTo(x - s * 9, y + 1); c.quadraticCurveTo(x, y + 5, x + s * 10, y - 1); c.stroke(); return; }
    c.fillStyle = "#ffffff"; c.fill(sc);
    c.save(); c.clip(sc);
    const ix = x + s * 0.8, iy = y + 1.2, ig = c.createRadialGradient(ix - 1, iy - 2, 0.5, ix, iy, 8.6);
    ig.addColorStop(0, sh(EYE, 0.45)); ig.addColorStop(0.55, EYE); ig.addColorStop(1, sh(EYE, -0.55));
    c.fillStyle = ig; c.beginPath(); c.ellipse(ix, iy, 7.2, 8.4, 0, 0, TAU); c.fill();
    c.fillStyle = "rgba(255,230,190,0.45)"; c.beginPath(); c.ellipse(ix, iy + 4.4, 4.4, 2.6, 0, 0, TAU); c.fill();
    c.fillStyle = "#24122c"; c.beginPath(); c.ellipse(ix, iy + 0.4, 3.5, 4.4, 0, 0, TAU); c.fill();
    const lid = c.createLinearGradient(0, y - 12, 0, y - 2); lid.addColorStop(0, "rgba(70,30,80,0.38)"); lid.addColorStop(1, "rgba(70,30,80,0)"); c.fillStyle = lid; c.fillRect(x - 12, y - 14, 24, 13);
    c.fillStyle = "#ffffff"; c.beginPath(); c.ellipse(ix - 2.6, iy - 3.4, 2.5, 2.8, -0.3, 0, TAU); c.fill(); c.beginPath(); c.arc(ix + 2.6, iy + 3.2, 1.15, 0, TAU); c.fill();
    c.restore();
    c.strokeStyle = "#2a1630"; c.lineWidth = 2.5; c.lineCap = "round"; c.beginPath(); c.moveTo(x - s * 9, y + 0.6); c.bezierCurveTo(x - s * 5, y - 12.5, x + s * 6, y - 13, x + s * 10.2, y - 2.4); c.stroke();
    c.fillStyle = "#2a1630"; c.beginPath(); c.moveTo(x + s * 8.6, y - 5.6); c.quadraticCurveTo(x + s * 12.5, y - 7.2, x + s * 14, y - 9.6); c.quadraticCurveTo(x + s * 12.6, y - 4.2, x + s * 10, y - 1.8); c.closePath(); c.fill();
    c.lineWidth = 0.9; c.beginPath(); c.moveTo(x + s * 4, y - 10.6); c.quadraticCurveTo(x + s * 6, y - 13.6, x + s * 8.2, y - 14); c.moveTo(x + s * 0.5, y - 11.6); c.quadraticCurveTo(x + s * 1.8, y - 14.6, x + s * 3.6, y - 15.4); c.stroke();
    c.strokeStyle = "rgba(42,22,48,0.4)"; c.lineWidth = 0.8; c.beginPath(); c.moveTo(x - s * 6, y + 7.4); c.quadraticCurveTo(x + s * 1, y + 10.4, x + s * 7.4, y + 5.6); c.stroke();
    c.strokeStyle = sh(hairCol, -0.25); c.lineWidth = 1.9; c.beginPath(); c.moveTo(x - s * 7, y - 15.5); c.quadraticCurveTo(x + s * 1.5, y - 20.5, x + s * 9.5, y - 16.4); c.stroke();
  }
  function face(X) {
    const { c, R, t } = X, sk = R.skin;
    const bl = R.blush || "#ff8fa8", ba = R.blush ? 0.42 : 0.16;
    for (const s of [-1, 1]) { const g = c.createRadialGradient(s * 21, 72, 0.5, s * 21, 72, 9.5); g.addColorStop(0, rgba(bl, ba)); g.addColorStop(1, rgba(bl, 0)); c.fillStyle = g; c.beginPath(); c.ellipse(s * 21, 72, 10, 7, 0, 0, TAU); c.fill(); }
    if (R.blush) { c.fillStyle = "rgba(255,255,255,0.5)"; for (const s of [-1, 1]) { c.beginPath(); c.arc(s * 23, 70, 0.8, 0, TAU); c.fill(); } }
    eye(c, -14, 58, -1, R.shadow, R.hairCol, t); eye(c, 14, 58, 1, R.shadow, R.hairCol, t);
    c.strokeStyle = rgba(sh(sk, -0.45), 0.6); c.lineWidth = 1; c.beginPath(); c.moveTo(-1.6, 71.6); c.quadraticCurveTo(0.2, 73.6, 2, 71.4); c.stroke();
    c.fillStyle = "rgba(255,255,255,0.55)"; c.beginPath(); c.ellipse(-0.6, 68.6, 0.9, 1.6, 0, 0, TAU); c.fill();
    const lipC = R.lip || "#e48c97", mp = new Path2D(); mp.moveTo(-6.4, 79.4); mp.quadraticCurveTo(0, 87.4, 6.4, 79.4); mp.quadraticCurveTo(0, 82.4, -6.4, 79.4); mp.closePath();
    c.fillStyle = R.lip ? lipC : "#c2475f"; c.fill(mp);
    c.fillStyle = R.lip ? sh(lipC, 0.2) : "#ff8fa3"; c.beginPath(); c.ellipse(0, 83.2, 2.8, 1.3, 0, 0, TAU); c.fill();
    c.strokeStyle = R.lip ? sh(lipC, -0.35) : "#7a3646"; c.lineWidth = 0.9; c.beginPath(); c.moveTo(-6.6, 79.2); c.quadraticCurveTo(0, 82.6, 6.6, 79.2); c.stroke();
    if (R.lip) { c.fillStyle = "rgba(255,255,255,0.7)"; c.beginPath(); c.ellipse(2.4, 81.6, 1.1, 0.5, -0.2, 0, TAU); c.fill(); }
  }

  // ------------------------------------------------------------------ hair
  function hairFill(c, path, col, y0, y1, strands) {
    const g = c.createLinearGradient(0, y0, 0, y1); g.addColorStop(0, sh(col, 0.14)); g.addColorStop(0.45, col); g.addColorStop(1, sh(col, -0.3));
    c.fillStyle = g; c.fill(path);
    c.save(); c.clip(path);
    const sg = c.createLinearGradient(-50, 0, 50, 0); sg.addColorStop(0, "rgba(255,255,255,0.18)"); sg.addColorStop(0.4, "rgba(255,255,255,0)"); sg.addColorStop(1, "rgba(58,31,77,0.22)"); c.fillStyle = sg; c.fillRect(-90, y0 - 10, 180, y1 - y0 + 20);
    if (strands) { c.lineCap = "round"; for (const st of strands) { c.strokeStyle = st[0] ? "rgba(255,255,255,0.22)" : rgba(sh(col, -0.45), 0.42); c.lineWidth = st[0] ? 1.1 : 0.8; c.beginPath(); c.moveTo(st[1][0], st[1][1]); c.bezierCurveTo(st[2][0], st[2][1], st[3][0], st[3][1], st[4][0], st[4][1]); c.stroke(); } }
    c.restore();
    c.strokeStyle = rgba(sh(col, -0.55), 0.8); c.lineWidth = 1; c.stroke(path);
  }
  const bend = (S, k) => (q) => [q[0] + S.flow * k * Math.pow(Math.max(0, q[1] - 60) / 180, 1.6), q[1]];
  const NAPE = [[-34, 50], [-33, 82], [-22, 98], [0, 102], [22, 98], [33, 82], [34, 50], [0, 10]];
  function strandsFor(pts, col, n, seed) { const R = rng(seed), out = []; for (let i = 0; i < n; i++) { const a = pts[Math.floor(R() * pts.length)]; const x0 = lerp(-20, 20, R()); out.push([i % 3 === 0, [x0, 14], [x0 * 1.6, 60], [a[0] * 0.95, a[1] - 30], [a[0] * 0.92, a[1] - 4]]); } return out; }
  function hairBack(X) {
    const { c, S, R } = X, col = R.hairCol, k = R.hair.k, bd = bend(S, k === "mermaid" ? 22 : 16);
    let pts = null;
    if (k === "waves") pts = [[-34, 38], [-42, 80], [-47, 120], [-42, 150], [-49, 185], [-44, 215], [-30, 232], [-16, 222], [0, 230], [16, 222], [30, 232], [44, 215], [49, 185], [42, 150], [47, 120], [42, 80], [34, 38], [0, 8]];
    else if (k === "mermaid") pts = [[-34, 38], [-44, 90], [-50, 140], [-44, 180], [-54, 222], [-48, 262], [-34, 290], [-18, 278], [0, 288], [18, 278], [34, 290], [48, 262], [54, 222], [44, 180], [50, 140], [44, 90], [34, 38], [0, 8]];
    else if (k === "bob") pts = [[-36, 34], [-45, 60], [-48, 84], [-44, 104], [-34, 114], [-22, 108], [-10, 114], [0, 108], [10, 114], [22, 108], [34, 114], [44, 104], [48, 84], [45, 60], [36, 34], [0, 6]];
    else pts = NAPE;
    pts = pts.map(bd);
    hairFill(c, blob(pts), sh(col, -0.08), 10, Math.max(...pts.map((q) => q[1])), strandsFor(pts.filter((q) => q[1] > 90), col, 10, 3));
    if (k === "pony") { const bp = bend(S, 30); const tail = [[2, 14], [24, 2], [44, 14], [52, 46], [50, 86], [56, 124], [50, 156], [40, 166], [38, 140], [34, 104], [30, 66], [20, 30]].map(bp); hairFill(c, blob(tail), col, 0, 166, [[1, [30, 10], [48, 40], [44, 100], [46, 150]], [0, [26, 14], [40, 50], [38, 110], [42, 160]], [0, [36, 12], [52, 60], [50, 120], [48, 150]]]); }
    if (k === "updo") { const bun = blob([[-20, 6], [-24, -12], [-12, -26], [6, -28], [22, -16], [22, 4], [0, 12]]); hairFill(c, bun, col, -28, 12, [[1, [-14, -18], [-4, -26], [10, -24], [16, -12]], [0, [-18, -6], [-8, -16], [8, -16], [14, -2]]]); }
  }
  function cap(kind) {
    const outer = [[-37, 72], [-40, 44], [-31, 20], [-14, 8], [6, 7], [26, 15], [38, 38], [37, 72]];
    const inner = {
      swept: [[32, 64], [31, 46], [22, 32], [10, 29], [-3, 37], [-15, 45], [-25, 48], [-31, 60]],
      blunt: [[32, 64], [31, 44], [20, 41], [7, 42], [-7, 42], [-20, 41], [-31, 44], [-32, 64]],
      curtain: [[32, 66], [29, 46], [19, 33], [7, 27], [0, 31], [-7, 27], [-19, 33], [-29, 46], [-32, 66]],
      curly: [[32, 64], [32, 46], [24, 41], [16, 46], [8, 40], [0, 45], [-8, 40], [-16, 46], [-24, 41], [-32, 46], [-32, 64]]
    }[kind];
    return { p: blob(outer.concat(inner)), inner };
  }
  function hairFront(X) {
    const { c, S, R } = X, col = R.hairCol, k = R.hair.k, bd = bend(S, 14);
    if (k === "pig") for (const s of [-1, 1]) { const pts = [[s * 32, 52], [s * 48, 64], [s * 54, 92], [s * 50, 120], [s * 56, 146], [s * 46, 158], [s * 40, 136], [s * 42, 108], [s * 38, 80], [s * 30, 66]].map(bd); hairFill(c, blob(pts), col, 50, 158, [[1, [s * 40, 66], [s * 50, 90], [s * 46, 120], [s * 50, 146]], [0, [s * 36, 70], [s * 44, 100], [s * 44, 130], [s * 46, 150]]]); cel(c, ellP(s * 35, 58, 3.6, 5, s * 0.5), "#ff8fc0", { lw: 0.6 }); }
    const kind = k === "pony" || k === "braid" || k === "waves" || k === "mermaid" ? "swept" : k === "bob" ? "curly" : k === "pig" ? "blunt" : "curtain";
    const C = cap(kind);
    hairFill(c, C.p, col, 6, 72, C.inner.map((q, i) => [i % 3 === 1, [q[0] * 0.2, 9], [q[0] * 0.7, 14], [q[0] * 1.05, q[1] - 16], q]));
    c.save(); c.clip(C.p); c.strokeStyle = "rgba(255,255,255,0.34)"; c.lineWidth = 4.2; c.beginPath(); c.ellipse(0, 48, 33, 31, 0, Math.PI * 1.13, Math.PI * 1.87); c.stroke(); c.strokeStyle = "rgba(255,255,255,0.5)"; c.lineWidth = 1.2; c.beginPath(); c.ellipse(0, 47, 31, 30, 0, Math.PI * 1.2, Math.PI * 1.5); c.stroke(); c.restore();
    if (k === "waves" || k === "mermaid") {
      const len = k === "mermaid" ? 206 : 176;
      for (const s of [-1, 1]) { const pts = [[s * 31, 52], [s * 38, 80], [s * 35, 110], [s * 41, 140], [s * 36, len - 8], [s * 30, len], [s * 28, 150], [s * 24, 118], [s * 27, 88], [s * 25, 62]].map(bd); hairFill(c, blob(pts), col, 50, len, [[1, [s * 32, 62], [s * 36, 92], [s * 32, 130], [s * 34, len - 14]], [0, [s * 29, 70], [s * 31, 110], [s * 30, 140], [s * 31, len - 10]]]); }
    }
    if (k === "braid") { const bp = bend(S, 10); for (let i = 7; i >= 0; i--) { const q = bp(lp([27, 70], [40, 200], i / 8)); hairFill(c, ellP(q[0] + (i % 2 ? 2.4 : -2.4), q[1], 7.4 - i * 0.3, 9.2, i % 2 ? 0.5 : -0.5), col, q[1] - 9, q[1] + 9, null); } const e = bp([40, 208]); cel(c, ellP(e[0], e[1] - 2, 4, 3), "#ff8fc0", { lw: 0.6 }); hairFill(c, blob([[e[0] - 4, e[1]], [e[0] + 4, e[1]], [e[0] + 6, e[1] + 10], [e[0], e[1] + 16], [e[0] - 6, e[1] + 10]]), col, e[1], e[1] + 16, null); }
    if (k === "buns") for (const s of [-1, 1]) { hairFill(c, ellP(s * 27, 13, 14, 13.5), col, 0, 27, [[1, [s * 18, 8], [s * 22, 2], [s * 32, 2], [s * 36, 10]], [0, [s * 18, 16], [s * 24, 22], [s * 34, 20], [s * 38, 12]]]); c.strokeStyle = rgba(sh(col, -0.45), 0.5); c.lineWidth = 0.9; c.beginPath(); c.arc(s * 27, 13, 7, 0, Math.PI * 1.5); c.stroke(); cel(c, ellP(s * 22, 24, 6, 2.4, s * 0.4), "#ff8fc0", { lw: 0.6 }); }
    if (k === "pony") cel(c, ellP(17, 11, 4.4, 5, 0.6), "#ff8fc0", { lw: 0.6 });
    if (k === "updo") for (const s of [-1, 1]) { const pts = [[s * 31, 54], [s * 35, 72], [s * 31, 92], [s * 34, 104], [s * 30, 100], [s * 28, 84], [s * 30, 68]].map(bd); hairFill(c, blob(pts), col, 54, 104, null); }
  }

  // ------------------------------------------------------------------ dresses
  const SKS = { aline: { hem: 286, hw: 48, lob: 7, dep: 4, fold: 4 }, tiered: { hem: 290, hw: 54, lob: 9, dep: 3, fold: 5 }, pleat: { hem: 256, hw: 42, lob: 12, dep: 1.2, fold: 9 }, night: { hem: 330, hw: 50, lob: 8, dep: 4, fold: 4 }, sweater: { hem: 264, hw: 31, lob: 1, dep: 0, fold: 2 }, gown: { hem: 386, hw: 84, lob: 9, dep: 6, fold: 6 }, tutu: { hem: 256, hw: 62, lob: 12, dep: 3, fold: 0 }, custom: { hem: 282, hw: 46, lob: 6, dep: 3, fold: 4 }, skirt: { hem: 272, hw: 44, lob: 6, dep: 3, fold: 4 } };
  function skirtSpec(kind, S) {
    const b = SKS[kind] || SKS.aline, fl = kind === "sweater" ? 0.2 : 1;
    const hw = b.hw * (1 + S.flare * 0.5 * fl), hem = b.hem - S.flare * (b.hem - 172) * 0.07 * fl, sw = S.swing * 16 * (hw / 50) * fl;
    const k = { wy: 172, wh: 17, hem, hw, sw, lob: b.lob, dep: b.dep, fold: b.fold, liftL: 0, liftR: 0, xl: -hw + sw, xr: hw + sw };
    for (const side of ["L", "R"]) if (S.hands[side] === "pinch") { const W = S.wr[side], lift = clamp((hem - (W[1] + 30)) * 0.55, 0, 58); if (side === "L") { k.liftL = lift; k.xl = Math.min(k.xl, W[0] - 9); } else { k.liftR = lift; k.xr = Math.max(k.xr, W[0] + 9); } }
    return k;
  }
  function skirtPath(k) {
    const p = new Path2D(), yr = k.hem - k.liftR, yl = k.hem - k.liftL;
    p.moveTo(-k.wh, k.wy); p.lineTo(k.wh, k.wy);
    p.bezierCurveTo(k.wh + 9, k.wy + 16, k.xr - (k.xr - k.wh) * 0.18, yr - (yr - k.wy) * 0.42, k.xr, yr);
    const Xf = (u) => lerp(k.xr, k.xl, u), Yf = (u) => lerp(yr, yl, u) + Math.sin(Math.PI * u) * 6;
    for (let i = 0; i < k.lob; i++) { const u1 = (i + 1) / k.lob, um = (i + 0.5) / k.lob; p.quadraticCurveTo(Xf(um), Yf(um) + k.dep * 2, Xf(u1), Yf(u1)); }
    p.bezierCurveTo(k.xl + (-k.wh - k.xl) * 0.18, yl - (yl - k.wy) * 0.42, -k.wh - 9, k.wy + 16, -k.wh, k.wy);
    p.closePath(); k.X = Xf; k.Y = Yf; return p;
  }
  function skirtFolds(c, k, col) {
    for (let i = 1; i < k.lob; i++) { const u = i / k.lob, hx = k.X(u), hy = k.Y(u), wx = lerp(k.wh, -k.wh, u) * 0.85; c.strokeStyle = rgba(sh(col, -0.55), 0.3); c.lineWidth = 0.9; c.beginPath(); c.moveTo(wx, k.wy + 8); c.quadraticCurveTo((wx + hx) / 2 + k.sw * 0.3, (k.wy + hy) / 2 + 4, hx, hy - 0.5); c.stroke(); }
    for (let i = 0; i < k.lob; i++) { const u = (i + 0.5) / k.lob, hx = k.X(u), hy = k.Y(u) + k.dep, wx = lerp(k.wh, -k.wh, u) * 0.8; c.strokeStyle = "rgba(255,255,255,0.2)"; c.lineWidth = 1.3; c.beginPath(); c.moveTo(lerp(wx, hx, 0.35), lerp(k.wy, hy, 0.35)); c.lineTo(lerp(wx, hx, 0.9), lerp(k.wy, hy, 0.9)); c.stroke(); }
  }
  function hemPts(k, step, up) { const out = [], n = Math.max(4, Math.round(Math.abs(k.xr - k.xl) / step)); for (let i = 0; i <= n; i++) { const u = i / n; out.push([k.X(u), k.Y(u) + k.dep * 0.6 - (up || 0)]); } return out; }
  function bodiceSleeveless(neck) {
    const p = new Path2D(); p.moveTo(-25, 112); p.lineTo(-15, 109.5);
    if (neck === "sweet") { p.quadraticCurveTo(-13, 121, -6, 124); p.quadraticCurveTo(0, 119, 6, 124); p.quadraticCurveTo(13, 121, 15, 109.5); }
    else if (neck === "square") { p.lineTo(-14, 121); p.lineTo(14, 121); p.lineTo(15, 109.5); }
    else p.bezierCurveTo(-12, 123, 12, 123, 15, 109.5);
    p.lineTo(25, 112); p.bezierCurveTo(27, 124, 22, 134, 21, 146); p.bezierCurveTo(19, 158, 17, 166, 18, 176); p.quadraticCurveTo(0, 179, -18, 176); p.bezierCurveTo(-17, 166, -19, 158, -21, 146); p.bezierCurveTo(-22, 134, -27, 124, -25, 112); p.closePath(); return p;
  }
  function bodiceFull() {
    const p = new Path2D(); p.moveTo(-10.5, 103); p.quadraticCurveTo(0, 110, 10.5, 103);
    p.bezierCurveTo(18, 106, 28, 108, 31.5, 114); p.bezierCurveTo(33.5, 130, 24.5, 140, 21.5, 152); p.bezierCurveTo(18.5, 164, 17.5, 170, 18.5, 177); p.quadraticCurveTo(0, 180, -18.5, 177);
    p.bezierCurveTo(-17.5, 170, -18.5, 164, -21.5, 152); p.bezierCurveTo(-24.5, 140, -33.5, 130, -31.5, 114); p.bezierCurveTo(-28, 108, -18, 106, -10.5, 103); p.closePath(); return p;
  }
  function sash(c, col, y) { const p = new Path2D(); p.moveTo(-18.6, y - 5); p.quadraticCurveTo(0, y - 2, 18.6, y - 5); p.lineTo(18.4, y + 3); p.quadraticCurveTo(0, y + 6, -18.4, y + 3); p.closePath(); cel(c, p, col, { gx: -19, gx2: 19, hi: 0.4, lw: 0.8 }); }
  function dressBody(X, d) {
    const { c, S, t } = X, [c1, c2, c3] = d.c, fx = d.fx || {}, seed = hashStr(d.id);
    if (d.k === "mermaid") mermaid(X, d);
    else {
      const k = skirtSpec(d.k, S);
      if (fx.ruffle) { const k2 = Object.assign({}, k, { hem: k.hem + 7, hw: k.hw + 4, xl: k.xl - 4, xr: k.xr + 4, lob: k.lob * 2, dep: 1.6 }); fabric(c, skirtPath(k2), d.k === "tiered" ? c3 : c2, { x0: k2.xl, x1: k2.xr, folds: 0, y0: 172, y1: k2.hem }); }
      if (d.k === "tutu") {
        for (let j = 0; j < 3; j++) { const kk = Object.assign({}, k, { hw: k.hw * (1 - j * 0.13), hem: k.hem - j * 10, lob: 14, dep: 2.2 }); kk.xl = -kk.hw + k.sw * (1 - j * 0.2); kk.xr = kk.hw + k.sw * (1 - j * 0.2); if (k.liftL) { kk.xl = Math.min(kk.xl, k.xl + j * 4); kk.liftL = k.liftL; } if (k.liftR) { kk.xr = Math.max(kk.xr, k.xr - j * 4); kk.liftR = k.liftR; } const tp = skirtPath(kk); c.save(); c.globalAlpha = 0.72 + j * 0.1; fabric(c, tp, j === 1 ? c2 : c1, { x0: kk.xl, x1: kk.xr, folds: 3, y0: 172, y1: kk.hem, lw: 0.8 }); c.restore(); c.strokeStyle = "rgba(255,255,255,0.55)"; c.lineWidth = 0.8; c.beginPath(); hemPts(kk, 5, 1).forEach((q, i) => (i ? c.lineTo(q[0], q[1]) : c.moveTo(q[0], q[1]))); c.stroke(); if (j === 2) sequins(c, tp, c1, 36, seed, t, [kk.xl, 175, kk.xr, kk.hem]); }
      } else {
        const sp = skirtPath(k); fabric(c, sp, c1, { x0: k.xl, x1: k.xr, folds: k.fold, y0: 172, y1: k.hem });
        if (d.p && d.p !== "snowband") { c.save(); c.clip(sp); c.globalAlpha = 0.92; motif(c, d.p, c2, [k.xl, 172, k.xr, k.hem + 8], seed, t, c3); c.globalAlpha = 1; const g = c.createLinearGradient(k.xl, 0, k.xr, 0); g.addColorStop(0, "rgba(255,255,255,0.1)"); g.addColorStop(0.5, "rgba(255,255,255,0)"); g.addColorStop(1, "rgba(58,31,77,0.2)"); c.fillStyle = g; c.fill(sp); c.restore(); }
        if (d.k === "tiered") for (const u of [0.38, 0.68]) { const y = lerp(172, k.hem, u), w = lerp(k.wh, k.hw, u * 0.95); c.strokeStyle = c3; c.lineWidth = 1.6; c.beginPath(); for (let x = -w; x <= w; x += 2) { const yy = y + Math.sin((x + w) * 0.7) * 1.4 + (1 - (x / w) * (x / w)) * 3; if (x === -w) c.moveTo(x + k.sw * u, yy); else c.lineTo(x + k.sw * u, yy); } c.stroke(); }
        skirtFolds(c, k, c1);
        if (d.k === "pleat") { c.save(); c.clip(sp); c.strokeStyle = rgba(sh(c1, -0.5), 0.35); c.lineWidth = 0.7; for (let i = 1; i < 12; i++) { const u = i / 12; c.beginPath(); c.moveTo(lerp(k.wh, -k.wh, u), 176); c.lineTo(k.X(u), k.Y(u) + 2); c.stroke(); } c.restore(); }
        if (fx.velvet) { c.save(); c.clip(sp); for (const x of [-22, 4, 26]) { const g = c.createLinearGradient(x - 5, 0, x + 5, 0); g.addColorStop(0, "rgba(255,255,255,0)"); g.addColorStop(0.5, "rgba(255,220,230,0.28)"); g.addColorStop(1, "rgba(255,255,255,0)"); c.fillStyle = g; c.fillRect(x - 6 + k.sw * 0.5, 180, 12, k.hem - 180); } c.restore(); }
        if (fx.stripe) { for (const [off, col] of [[6, c2], [9.5, c3]]) { c.strokeStyle = col; c.lineWidth = 1.6; c.beginPath(); hemPts(k, 4, off).forEach((q, i) => (i ? c.lineTo(q[0], q[1]) : c.moveTo(q[0], q[1]))); c.stroke(); } }
        if (fx.lace) lace(c, hemPts(k, 5.2, -1), "#ffffff", 2.8);
        if (fx.furhem) { const pts = hemPts(k, 4.4, 2); for (const q of pts) { const g = c.createRadialGradient(q[0] - 1, q[1] - 1, 0.5, q[0], q[1], 4.6); g.addColorStop(0, "#ffffff"); g.addColorStop(1, "#e9dfe8"); c.fillStyle = g; c.beginPath(); c.arc(q[0], q[1], 4.4, 0, TAU); c.fill(); } }
        if (fx.sequins) sequins(c, sp, c1, 46, seed, t, [k.xl, 176, k.xr, k.hem]);
      }
    }
    const full = d.k === "night" || d.k === "sweater";
    const bp = full ? bodiceFull() : bodiceSleeveless(d.k === "gown" || d.k === "mermaid" ? "sweet" : d.k === "aline" ? "square" : "scoop");
    fabric(c, bp, c1, { x0: -26, x1: 26, folds: 0, y0: 104, y1: 178 });
    if (d.p && d.p !== "snowband" && d.k !== "tutu" && d.p !== "waves") { c.save(); c.clip(bp); c.globalAlpha = 0.9; motif(c, d.p, c2, [-30, 104, 30, 178], seed + 5, t, c3); c.restore(); }
    c.strokeStyle = rgba(sh(c1, -0.5), 0.35); c.lineWidth = 0.8; c.beginPath(); c.moveTo(-10, 128); c.quadraticCurveTo(-12, 150, -10, 172); c.moveTo(10, 128); c.quadraticCurveTo(12, 150, 10, 172); c.stroke();
    c.fillStyle = "rgba(255,255,255,0.18)"; c.beginPath(); c.ellipse(-9, 132, 4, 6, -0.3, 0, TAU); c.fill();
    if (d.p === "snowband") { const band = new Path2D(); band.rect(-34, 126, 68, 18); c.save(); c.clip(bp); c.fillStyle = c2; c.fill(band); for (let x = -26; x <= 26; x += 13) snowflake(c, x, 135, 4.4, c1, 1); c.strokeStyle = sh(c1, -0.1); c.lineWidth = 1.4; c.beginPath(); c.moveTo(-34, 127); c.lineTo(34, 127); c.moveTo(-34, 143); c.lineTo(34, 143); c.stroke(); c.restore(); }
    if (d.k === "sweater") { const kk = skirtSpec("sweater", S); c.save(); c.clip(bp); c.strokeStyle = rgba(sh(c1, -0.4), 0.25); c.lineWidth = 0.6; for (let x = -30; x <= 30; x += 3) { c.beginPath(); c.moveTo(x, 146); c.lineTo(x, 178); c.stroke(); } c.restore(); const hb = new Path2D(); hb.moveTo(kk.xl + 1, kk.hem - 6); hb.quadraticCurveTo(kk.sw, kk.hem - 2, kk.xr - 1, kk.hem - 6); hb.lineTo(kk.xr, kk.hem); hb.quadraticCurveTo(kk.sw, kk.hem + 5, kk.xl, kk.hem); hb.closePath(); cel(c, hb, sh(c1, -0.08), { lw: 0.7 }); const nb = new Path2D(); nb.moveTo(-11, 102.4); nb.quadraticCurveTo(0, 110, 11, 102.4); nb.lineTo(12.4, 106); nb.quadraticCurveTo(0, 114.4, -12.4, 106); nb.closePath(); cel(c, nb, sh(c1, -0.08), { lw: 0.7 }); }
    if (d.k === "night") { const pts = []; for (let i = 0; i <= 8; i++) { const u = i / 8, x = lerp(-11, 11, u), y = 104 + Math.sin(Math.PI * u) * 6.5; pts.push([x, y]); } lace(c, pts, d.c[1], 2.4); bow(c, 0, 116, 0.42, d.c[2]); }
    if (fx.collar) { for (const s of [-1, 1]) { const cp = new Path2D(); cp.moveTo(s * 1, 108); cp.lineTo(s * 11, 102); cp.lineTo(s * 13, 112); cp.quadraticCurveTo(s * 6, 116, s * 1, 108); cp.closePath(); cel(c, cp, c1, { lw: 0.7 }); c.strokeStyle = c2; c.lineWidth = 0.9; c.beginPath(); c.moveTo(s * 3, 109.4); c.lineTo(s * 11.5, 105); c.stroke(); } }
    if (fx.lace && !full) { const pts = []; for (let i = 0; i <= 7; i++) pts.push([lerp(-14, 14, i / 7), d.k === "aline" ? 121 : 118 + Math.sin(Math.PI * i / 7) * 4]); lace(c, pts, "#ffffff", 2.2); }
    const sc = d.sash == null ? c3 : d.sash; if (sc) sash(c, sc, 172);
    if (fx.bow) bow(c, d.k === "tutu" ? 0 : -12, 172, d.k === "gown" ? 0.85 : 0.7, d.bowc || sc || c3, d.k === "tutu" ? 0 : -0.2);
    if (fx.sequins) sequins(c, bp, c1, 22, seed + 9, t, [-24, 110, 24, 176]);
  }
  function mermaid(X, d) {
    const { c, S, t } = X, [c1, c2, c3] = d.c, sw = S.swing * 14, fw = 56 * (1 + S.flare * 0.45), seed = hashStr(d.id);
    const p = new Path2D(); p.moveTo(-17, 172); p.lineTo(17, 172); p.bezierCurveTo(27, 186, 29, 210, 26, 236); p.bezierCurveTo(23, 262, 19, 286, 20, 300); p.bezierCurveTo(26, 330, 40 + sw * 0.5, 360, fw + sw, 384);
    const n = 8; for (let i = 0; i < n; i++) { const u1 = (i + 1) / n, um = (i + 0.5) / n; p.quadraticCurveTo(lerp(fw + sw, -fw + sw, um), 388 + Math.sin(Math.PI * um) * 5 + 6, lerp(fw + sw, -fw + sw, u1), 384 + Math.sin(Math.PI * u1) * 5); }
    p.bezierCurveTo(-40 + sw * 0.5, 360, -26, 330, -20, 300); p.bezierCurveTo(-19, 286, -23, 262, -26, 236); p.bezierCurveTo(-29, 210, -27, 186, -17, 172); p.closePath();
    fabric(c, p, c1, { x0: -fw, x1: fw, folds: 3, y0: 172, y1: 388 });
    c.save(); c.clip(p); motif(c, "scales", c2, [-fw, 172, fw, 300], seed, t);
    const fg = c.createLinearGradient(0, 296, 0, 392); fg.addColorStop(0, rgba(c3, 0)); fg.addColorStop(1, rgba(c3, 0.55)); c.fillStyle = fg; c.fillRect(-fw - 10, 296, fw * 2 + 20, 100);
    c.strokeStyle = rgba(sh(c1, -0.5), 0.35); c.lineWidth = 0.9; for (let i = 0; i <= 10; i++) { const u = i / 10; c.beginPath(); c.moveTo(lerp(-18, 18, u), 302); c.quadraticCurveTo(lerp(-30, 30, u) + sw * 0.4, 340, lerp(-fw, fw, u) + sw, 386); c.stroke(); }
    c.restore(); sequins(c, p, c1, 40, seed, t, [-30, 176, 30, 300]);
  }

  // ------------------------------------------------------------------ outerwear
  function coatPanel(s, o) {
    const W = 32, H = o.H, hem = o.hem, sw = o.sw || 0, p = new Path2D();
    p.moveTo(s * 9.5, 104.5); p.bezierCurveTo(s * 18, 106, s * (W - 4), 108, s * W, 114); p.bezierCurveTo(s * (W + 3), 130, s * 26, 146, s * 23.5, 160);
    p.bezierCurveTo(s * 21, 172, s * (H - 3) + sw * 0.5, hem - 34, s * H + sw, hem);
    p.quadraticCurveTo(s * (H + o.gb) / 2 + sw, hem + 3, s * o.gb + sw, hem + 1.5);
    p.bezierCurveTo(s * o.gb + sw * 0.5, hem - 30, s * o.gm, o.vy + 24, s * o.gm, o.vy);
    p.lineTo(s * 9.5, 104.5); p.closePath(); return p;
  }
  function fluffRow(c, pts, col, r) { for (const q of pts) { const g = c.createRadialGradient(q[0] - r * 0.3, q[1] - r * 0.3, 0.3, q[0], q[1], r); g.addColorStop(0, sh(col, 0.3)); g.addColorStop(1, sh(col, -0.1)); c.fillStyle = g; c.beginPath(); c.arc(q[0], q[1], r, 0, TAU); c.fill(); } }
  function arcPts(x0, y0, xm, ym, x1, y1, n) { const out = []; for (let i = 0; i <= n; i++) { const u = i / n, a = (1 - u) * (1 - u), b = 2 * u * (1 - u), cc = u * u; out.push([a * x0 + b * xm + cc * x1, a * y0 + b * ym + cc * y1]); } return out; }
  function metal(c, path, col, x0, x1) { const g = c.createLinearGradient(x0, 0, x1, 0); g.addColorStop(0, "#ffffff"); g.addColorStop(0.2, col); g.addColorStop(0.42, "#b9c3dc"); g.addColorStop(0.58, "#ffffff"); g.addColorStop(0.8, sh(col, -0.12)); g.addColorStop(1, "#a6b0ca"); c.fillStyle = g; c.fill(path); c.strokeStyle = "rgba(70,70,110,0.7)"; c.lineWidth = 1; c.stroke(path); }
  const OUT = {
    puffer: { hem: 252, H: 36, gb: 0, gm: 0, vy: 118 }, track: { hem: 188, H: 26, gb: 0.6, gm: 0.6, vy: 112 }, robe: { hem: 300, H: 44, gb: 20, gm: 7, vy: 172 },
    cardigan: { hem: 224, H: 30, gb: 12, gm: 5, vy: 150 }, astro: { hem: 190, H: 27, gb: 0, gm: 0, vy: 112 }, peacoat: { hem: 254, H: 40, gb: 0, gm: 0, vy: 118 }
  };
  function outerBody(X, o) {
    const { c, S, t } = X, [c1, c2, c3] = o.c, spec = OUT[o.k];
    if (!spec) return;
    const sp = Object.assign({ sw: S.swing * 8 }, spec), panels = [coatPanel(-1, sp), coatPanel(1, sp)];
    for (const p of panels) { if (o.k === "astro") metal(c, p, c1, -32, 32); else fabric(c, p, c1, { x0: -sp.H - 4, x1: sp.H + 4, folds: o.k === "robe" ? 3 : 1, y0: 104, y1: sp.hem }); }
    const both = new Path2D(); both.addPath(panels[0]); both.addPath(panels[1]);
    if (o.k === "puffer") {
      c.save(); c.clip(both); for (let y = 128; y < sp.hem; y += 16) { const g = c.createLinearGradient(0, y - 8, 0, y + 8); g.addColorStop(0, "rgba(255,255,255,0.22)"); g.addColorStop(0.55, "rgba(255,255,255,0)"); g.addColorStop(1, "rgba(58,31,77,0.2)"); c.fillStyle = g; c.fillRect(-50, y - 8, 100, 16); c.strokeStyle = rgba(sh(c1, -0.5), 0.5); c.lineWidth = 0.8; c.beginPath(); c.moveTo(-50, y + 8); c.quadraticCurveTo(0, y + 11, 50, y + 8); c.stroke(); } c.restore();
      c.strokeStyle = sh(c1, -0.35); c.lineWidth = 1.2; c.beginPath(); c.moveTo(0, 116); c.lineTo(sp.sw, sp.hem); c.stroke(); cel(c, ellP(0, 132, 1.8, 3.4), "#e8e8f0", { lw: 0.5 });
      fluffRow(c, arcPts(-22, 107, 0, 124, 22, 107, 12), c2, 4.6);
    } else if (o.k === "track") {
      c.save(); c.clip(both); c.fillStyle = c3; c.fillRect(-40, 181, 80, 8); c.strokeStyle = rgba(sh(c3, -0.4), 0.5); c.lineWidth = 0.5; for (let x = -30; x <= 30; x += 2.4) { c.beginPath(); c.moveTo(x, 181); c.lineTo(x, 189); c.stroke(); } c.fillStyle = c2; c.fillRect(-33, 132, 4, 50); c.fillRect(29, 132, 4, 50); c.restore();
      c.strokeStyle = "#e8e8f0"; c.lineWidth = 1.4; c.beginPath(); c.moveTo(0, 106); c.lineTo(sp.sw * 0.5, 188); c.stroke(); cel(c, ellP(0, 122, 1.6, 3.4), c3, { lw: 0.5 });
      const col = new Path2D(); col.moveTo(-12, 100); col.quadraticCurveTo(0, 106, 12, 100); col.lineTo(13, 108); col.quadraticCurveTo(0, 114, -13, 108); col.closePath(); cel(c, col, sh(c1, -0.05), { lw: 0.8 });
      c.fillStyle = c3; c.fill(starP(-16, 128, 3.2));
    } else if (o.k === "robe") {
      const R = rng(5); c.save(); c.clip(both); for (let i = 0; i < 140; i++) { c.fillStyle = "rgba(255,255,255," + (0.15 + R() * 0.2) + ")"; c.beginPath(); c.arc(lerp(-46, 46, R()), lerp(108, sp.hem, R()), 0.8 + R() * 1.2, 0, TAU); c.fill(); } c.restore();
      for (const s of [-1, 1]) fluffRow(c, arcPts(s * 9.5, 105, s * 7, 150, s * (sp.gb + 1) + sp.sw, sp.hem - 2, 14), c2, 3.4);
      const belt = new Path2D(); belt.moveTo(-26, 168); belt.quadraticCurveTo(0, 172, 26, 168); belt.lineTo(26, 176); belt.quadraticCurveTo(0, 180, -26, 176); belt.closePath(); cel(c, belt, c3, { lw: 0.7 }); bow(c, -14, 174, 0.6, c3, -0.25);
    } else if (o.k === "cardigan") {
      c.save(); c.clip(both); c.strokeStyle = rgba(sh(c1, -0.4), 0.22); c.lineWidth = 0.6; for (let x = -34; x <= 34; x += 3) { c.beginPath(); c.moveTo(x, 110); c.lineTo(x + 2, sp.hem); c.stroke(); } c.fillStyle = sh(c1, -0.1); c.fillRect(-40, sp.hem - 6, 80, 8); c.restore();
      for (const y of [132, 152, 172, 192]) cel(c, ellP(-sp.gm - 3.2 - (y - 132) * 0.07, y, 2, 2), c3, { lw: 0.5 });
      for (const s of [-1, 1]) { const pc = new Path2D(); pc.moveTo(s * 9.5, 104); pc.bezierCurveTo(s * 20, 103, s * 22, 114, s * 13, 120); pc.quadraticCurveTo(s * 9, 114, s * 9.5, 104); pc.closePath(); cel(c, pc, c2, { lw: 0.7 }); c.strokeStyle = c3; c.lineWidth = 0.8; c.stroke(pc); }
      flower5(c, 18, 196, 3.2, c3, "#ffd23f");
    } else if (o.k === "astro") {
      c.save(); c.lineCap = "round"; for (const [w, a] of [[3.2, 0.25], [1.2, 0.95]]) { c.strokeStyle = rgba(c2, a); c.lineWidth = w; c.beginPath(); c.moveTo(-20, 116); c.quadraticCurveTo(-14, 150, -22, 186); c.moveTo(20, 116); c.quadraticCurveTo(14, 150, 22, 186); c.moveTo(0, 108); c.lineTo(sp.sw * 0.5, 190); c.stroke(); } c.restore();
      const col = new Path2D(); col.moveTo(-13, 96); col.quadraticCurveTo(0, 102, 13, 96); col.lineTo(14, 110); col.quadraticCurveTo(0, 116, -14, 110); col.closePath(); metal(c, col, c1, -14, 14);
      c.fillStyle = c3; c.fill(starP(14, 134, 4.4)); c.fillStyle = "rgba(255,255,255,0.9)"; c.fill(starP(13.4, 133.2, 1.4));
    } else if (o.k === "peacoat") {
      for (const x of [-6.5, 6.5]) for (const y of [134, 152, 170]) { cel(c, ellP(x, y, 2, 2), c3, { lw: 0.5, gx: x - 2, gx2: x + 2, hi: 0.6 }); }
      const belt = new Path2D(); belt.moveTo(-24, 184); belt.quadraticCurveTo(0, 188, 24, 184); belt.lineTo(24.5, 191); belt.quadraticCurveTo(0, 195, -24.5, 191); belt.closePath(); cel(c, belt, sh(c1, -0.12), { lw: 0.7 }); cel(c, ellP(0, 189.5, 4, 3.4), c3, { lw: 0.6 });
      fluffRow(c, arcPts(-22, 107, 0, 126, 22, 107, 12), c2, 4.6);
      const hp = []; for (let i = 0; i <= 14; i++) { const u = i / 14; hp.push([lerp(-sp.H, sp.H, u) + sp.sw, sp.hem + Math.sin(Math.PI * u) * 3]); } fluffRow(c, hp, c2, 3.8);
    }
  }
  function outerSleeve(X, G, o) {
    const [c1, c2, c3] = o.c;
    if (o.k === "puffer") sleeve(X, G, 0, 0.92, 4.4, 1.6, c1, { cuff: c3, quilt: 1 });
    else if (o.k === "track") sleeve(X, G, 0, 0.92, 2.6, 0.4, c1, { cuff: c3, stripe: c2 });
    else if (o.k === "robe") sleeve(X, G, 0, 0.9, 4.6, 2.2, c1, { cuff: c2, fluffy: 1 });
    else if (o.k === "cardigan") sleeve(X, G, 0, 0.93, 2.6, 0.6, c1, { cuff: sh(c1, -0.1) });
    else if (o.k === "astro") { const L = sleeve(X, G, 0, 0.92, 2.8, 0.6, c1, { cuff: c2 }); X.c.save(); X.c.clip(L.p); X.c.globalAlpha = 0.55; metal(X.c, L.p, c1, G.A[0] - 10, G.A[0] + 10); X.c.restore(); }
    else if (o.k === "peacoat") sleeve(X, G, 0, 0.9, 3.2, 0.8, c1, { cuff: c2, fluffy: 1 });
  }
  function capeBack(X) {
    const { c, S } = X, [c1] = X.R.outer.c, fl = 1 + S.flare * 0.6, sw = S.swing * 22 + S.flow * 8;
    const pts = [[-30, 110], [-46 * fl + sw * 0.4, 200], [-66 * fl + sw, 330], [-30 * fl + sw, 338], [0 + sw, 334], [30 * fl + sw, 338], [66 * fl + sw, 330], [46 * fl + sw * 0.4, 200], [30, 110], [0, 104]];
    const p = blob(pts); fabric(c, p, sh(c1, -0.1), { x0: -70, x1: 70, folds: 4, y0: 110, y1: 338 });
  }
  function outerPost(X, o) {
    const { c, S, t } = X, [c1, c2, c3] = o.c;
    if (o.k === "cape") {
      for (const s of [-1, 1]) { const p = new Path2D(); p.moveTo(s * 9, 103); p.bezierCurveTo(s * 22, 104, s * 36, 108, s * 41, 126); p.quadraticCurveTo(s * 30, 138, s * 18, 130); p.quadraticCurveTo(s * 10, 120, s * 9, 103); p.closePath(); fabric(c, p, c1, { x0: -42, x1: 42, folds: 1, y0: 103, y1: 138 }); const fp = arcPts(s * 41, 126, s * 30, 140, s * 12, 124, 7); fluffRow(c, fp, c3, 2.8); c.fillStyle = "rgba(58,31,77,0.65)"; for (let i = 1; i < fp.length; i += 2) { c.beginPath(); c.ellipse(fp[i][0], fp[i][1] + 0.5, 0.6, 1.2, 0, 0, TAU); c.fill(); } }
      c.strokeStyle = c2; c.lineWidth = 1; c.beginPath(); c.moveTo(-9, 112); c.quadraticCurveTo(0, 118, 9, 112); c.stroke(); cel(c, ellP(-9, 111, 2.6, 2.6), c2, { lw: 0.5, gx: -12, gx2: -6, hi: 0.6 }); cel(c, ellP(9, 111, 2.6, 2.6), c2, { lw: 0.5, gx: 6, gx2: 12, hi: 0.6 });
    } else if (o.k === "shawl") {
      for (const s of [-1, 1]) { const p = new Path2D(); p.moveTo(s * 10, 103); p.bezierCurveTo(s * 24, 104, s * 38, 110, s * 41, 128); p.bezierCurveTo(s * 42, 140, s * 36, 152, s * 24, 158); p.quadraticCurveTo(s * 12, 160, s * 4, 154); p.quadraticCurveTo(s * 9, 132, s * 10, 103); p.closePath(); c.save(); c.globalAlpha = 0.92; fabric(c, p, c1, { x0: -42, x1: 42, folds: 2, y0: 103, y1: 160 }); c.restore(); c.save(); c.clip(p); motif(c, "scales", "#ffffff", [-44, 100, 44, 162], 8 + s, t); c.restore(); const pe = arcPts(s * 41, 130, s * 32, 160, s * 5, 155, 9); for (const q of pe) cel(c, ellP(q[0], q[1], 1.6, 1.6), c3, { lw: 0.4, dx: -0.4, dy: -0.4 }); }
      cel(c, ellP(0, 154, 5.4, 4.4), sh(c1, -0.06), { lw: 0.7 });
      for (const s of [-1, 1]) { const p = new Path2D(); p.moveTo(s * 2, 156); p.quadraticCurveTo(s * 6, 176, s * 7 + S.swing * 6, 198); p.lineTo(s * 1 + S.swing * 6, 200); p.quadraticCurveTo(s * 1, 178, -s * 1, 157); p.closePath(); fabric(c, p, c1, { x0: -8, x1: 8, folds: 0, y0: 156, y1: 200, lw: 0.7 }); cel(c, ellP(s * 4 + S.swing * 6, 201, 1.8, 1.8), c3, { lw: 0.4 }); }
    }
  }
  function hoodBack(X) { const c = X.c, cu = X.R.custom; const p = blob([[-26, 112], [-30, 96], [-22, 88], [0, 92], [22, 88], [30, 96], [26, 112], [0, 116]]); cel(c, p, sh(cu.c1, -0.12), { lw: 0.9 }); }

  // ------------------------------------------------------------------ custom Clothing Maker design worn on the doll
  function customBody(X) {
    const { c, S } = X, d = X.R.custom, tex = designTex(d), src = CU_SRC[d.item] || [20, 20, 180, 180];
    if (X.cuK === "top") {
      const hem = d.item === "tee" ? 212 : 226, p = teePath(hem, 2.2);
      drawTex(c, p, tex, src, [-36, 100, 72, hem - 96]); shadeOver(c, p, -34, 34, 104, hem, 2);
      if (d.item === "hoodie") { const pk = new Path2D(); pk.moveTo(-15, 196); pk.quadraticCurveTo(-13, 186, -8, 184); pk.lineTo(8, 184); pk.quadraticCurveTo(13, 186, 15, 196); pk.lineTo(17, 212); pk.lineTo(-17, 212); pk.closePath(); c.strokeStyle = "rgba(58,31,77,0.45)"; c.lineWidth = 1; c.stroke(pk); c.strokeStyle = "#ffffff"; c.lineWidth = 1.1; c.beginPath(); c.moveTo(-5, 110); c.lineTo(-6, 132); c.moveTo(5, 110); c.lineTo(6, 130); c.stroke(); cel(c, ellP(-6, 133, 1.2, 1.8), "#ffffff", { lw: 0.4 }); cel(c, ellP(6, 131, 1.2, 1.8), "#ffffff", { lw: 0.4 }); c.fillStyle = sh(d.c1, -0.2); c.fillRect(-36, hem - 6, 72, 6); }
      else if (d.item === "jacket") { c.strokeStyle = "#e8e8f0"; c.lineWidth = 1.4; c.beginPath(); c.moveTo(0, 108); c.lineTo(0, hem); c.stroke(); const col = new Path2D(); col.moveTo(-12, 101); col.lineTo(-3, 116); col.lineTo(-14, 112); col.closePath(); col.moveTo(12, 101); col.lineTo(3, 116); col.lineTo(14, 112); col.closePath(); cel(c, col, sh(d.c2, -0.05), { lw: 0.7 }); c.fillStyle = sh(d.c1, -0.2); c.fillRect(-36, hem - 6, 72, 6); }
      else { c.strokeStyle = rgba(sh(d.c1, -0.4), 0.8); c.lineWidth = 1.6; c.beginPath(); c.moveTo(-9.4, 104.6); c.quadraticCurveTo(0, 113.6, 9.4, 104.6); c.stroke(); }
      X.log.push("custom:" + d.item);
      return;
    }
    const k = skirtSpec(X.cuK === "skirt" ? "skirt" : "custom", S);
    if (X.cuK === "skirt") k.wy = 176;
    const sp = skirtPath(k);
    const full = new Path2D(); full.addPath(sp); if (X.cuK === "dress") full.addPath(bodiceSleeveless("scoop"));
    const top = X.cuK === "dress" ? 108 : 172;
    drawTex(c, full, tex, src, [k.xl - 4, top, k.xr - k.xl + 8, k.hem - top + 8]);
    shadeOver(c, full, k.xl, k.xr, top, k.hem, 3); skirtFolds(c, k, d.c1);
    if (X.cuK === "skirt") sash(c, sh(d.c1, -0.15), 176);
    X.log.push("custom:" + d.item);
  }
  function customShoe(X, side, L) {
    const c = X.c, d = X.R.custom, A = L.A, s = L.s, p = footPath([A[0], A[1] + 1], s, X.S.tip[side], 1.38);
    drawTex(c, p, designTex(d), CU_SRC.sneakers, [A[0] - 12, A[1] - 4, 24, 24]); shadeOver(c, p, A[0] - 9, A[0] + 9, A[1], A[1] + 18, 0);
    c.save(); c.clip(p); c.fillStyle = "#ffffff"; c.fillRect(A[0] - 12, A[1] + 15, 24, 8); c.restore();
    c.strokeStyle = "#ffffff"; c.lineWidth = 1; for (let i = 0; i < 3; i++) { c.beginPath(); c.moveTo(A[0] - 3, A[1] + 1 + i * 3); c.lineTo(A[0] + 3, A[1] + 2 + i * 3); c.stroke(); }
    X.log.push("custom:sneakers");
  }
  function customHat(X) {
    const c = X.c, d = X.R.custom, p = new Path2D(); p.moveTo(-39, 40); p.bezierCurveTo(-40, 4, -20, -6, 0, -6); p.bezierCurveTo(20, -6, 40, 4, 39, 40); p.closePath();
    drawTex(c, p, designTex(d), CU_SRC.hat, [-40, -8, 80, 50]); shadeOver(c, p, -40, 40, -6, 40, 1);
    const cf = new Path2D(); cf.moveTo(-40, 30); cf.quadraticCurveTo(0, 22, 40, 30); cf.lineTo(40, 42); cf.quadraticCurveTo(0, 34, -40, 42); cf.closePath(); cel(c, cf, sh(d.c1, -0.12), { lw: 0.8 });
    fluffRow(c, [[0, -9], [-5, -6], [5, -6], [-3, -12], [3, -12]], d.c2, 6);
    X.log.push("custom:hat");
  }

  // ------------------------------------------------------------------ bags, jewelry, headwear
  function bag(X, b) {
    const { c, t } = X, [c1, c2, c3] = b.c, bx = -37, by = 206;
    if (b.k !== "muff") { c.strokeStyle = sh(c1, -0.3); c.lineWidth = 2.6; c.beginPath(); c.moveTo(22, 110); c.bezierCurveTo(10, 140, -18, 170, bx + 5, by - 12); c.stroke(); c.strokeStyle = "rgba(255,255,255,0.35)"; c.lineWidth = 0.8; c.beginPath(); c.moveTo(21, 111); c.bezierCurveTo(9, 140, -18, 169, bx + 4, by - 13); c.stroke(); }
    if (b.k === "heart") { const p = heartP(bx, by + 2, 11.5); cel(c, p, c1, { gx: bx - 12, gx2: bx + 12, hi: 0.45, lw: 0.9 }); c.save(); c.setLineDash([1.6, 1.4]); c.strokeStyle = "rgba(255,255,255,0.7)"; c.lineWidth = 0.6; c.stroke(heartP(bx, by + 2.5, 9)); c.restore(); cel(c, ellP(bx, by - 6, 2.4, 2.4), c2, { lw: 0.5, gx: bx - 2, gx2: bx + 2, hi: 0.6 }); c.fillStyle = "rgba(255,255,255,0.6)"; c.beginPath(); c.ellipse(bx - 5, by - 2, 2.6, 1.4, -0.6, 0, TAU); c.fill(); }
    else if (b.k === "backpack") { const p = new Path2D(); p.roundRect(bx - 10, by - 12, 20, 24, 7); cel(c, p, c1, { gx: bx - 10, gx2: bx + 10, hi: 0.4, lw: 0.9 }); const pk = new Path2D(); pk.roundRect(bx - 7, by + 1, 14, 9, 3.5); cel(c, pk, c2, { lw: 0.7 }); c.strokeStyle = "rgba(58,31,77,0.5)"; c.lineWidth = 0.6; c.beginPath(); c.arc(bx, by - 2, 8, Math.PI * 1.15, Math.PI * 1.85); c.stroke(); c.fillStyle = "#ff8fc0"; c.fill(starP(bx + 9, by + 14, 3)); }
    else if (b.k === "basket") { const p = new Path2D(); p.moveTo(bx - 13, by - 6); p.lineTo(bx + 13, by - 6); p.quadraticCurveTo(bx + 11, by + 10, bx + 8, by + 12); p.lineTo(bx - 8, by + 12); p.quadraticCurveTo(bx - 11, by + 10, bx - 13, by - 6); p.closePath(); cel(c, p, c1, { lw: 0.9 }); c.save(); c.clip(p); c.strokeStyle = rgba(sh(c1, -0.45), 0.6); c.lineWidth = 0.7; for (let i = -16; i < 16; i += 3.4) { c.beginPath(); c.moveTo(bx + i, by - 8); c.lineTo(bx + i + 6, by + 14); c.moveTo(bx + i + 6, by - 8); c.lineTo(bx + i, by + 14); c.stroke(); } c.restore(); for (const [dx, col] of [[-7, c2], [0, "#ffffff"], [7, c2]]) { c.fillStyle = c3; c.beginPath(); c.ellipse(bx + dx + 3, by - 6, 3.4, 1.6, 0.4, 0, TAU); c.fill(); flower5(c, bx + dx, by - 8, 3.8, col, "#ffd23f"); } }
    else if (b.k === "plush") { for (const s of [-1, 1]) { cel(c, ellP(bx + s * 4.5, by - 13, 2.8, 7, s * 0.2), c1, { lw: 0.7 }); c.fillStyle = "#ff9fc8"; c.beginPath(); c.ellipse(bx + s * 4.5, by - 13, 1.2, 4.6, s * 0.2, 0, TAU); c.fill(); } cel(c, ellP(bx, by + 1, 11.5, 10.5), c1, { gx: bx - 11, gx2: bx + 11, hi: 0.4, lw: 0.9 }); c.fillStyle = "#3b2440"; c.beginPath(); c.arc(bx - 4, by - 1, 1.3, 0, TAU); c.arc(bx + 4, by - 1, 1.3, 0, TAU); c.fill(); c.fillStyle = "rgba(255,120,160,0.45)"; c.beginPath(); c.ellipse(bx - 6.5, by + 2.5, 2, 1.2, 0, 0, TAU); c.ellipse(bx + 6.5, by + 2.5, 2, 1.2, 0, 0, TAU); c.fill(); c.strokeStyle = "#3b2440"; c.lineWidth = 0.7; c.beginPath(); c.arc(bx, by + 2, 1.6, 0.2, Math.PI - 0.2); c.stroke(); }
    else if (b.k === "muff") { const mx = -26, my = 200; const p = blob([[mx - 14, my - 6], [mx - 6, my - 11], [mx + 6, my - 11], [mx + 14, my - 6], [mx + 15, my + 4], [mx + 6, my + 10], [mx - 6, my + 10], [mx - 15, my + 4]]); cel(c, p, c1, { gx: mx - 14, gx2: mx + 14, hi: 0.4, lw: 0.8 }); fluffRow(c, arcPts(mx - 14, my - 7, mx, my - 13, mx + 14, my - 7, 6), c1, 3); c.fillStyle = c2; c.fillRect(mx - 2.5, my - 11, 5, 21); bow(c, mx, my - 2, 0.42, c2); }
    else if (b.k === "moon") { const g = c.createRadialGradient(bx, by, 2, bx, by, 18); g.addColorStop(0, rgba(c1, 0.4)); g.addColorStop(1, rgba(c1, 0)); c.fillStyle = g; c.beginPath(); c.arc(bx, by, 18, 0, TAU); c.fill(); const p = new Path2D(); p.arc(bx, by, 11, 0, TAU); p.arc(bx + 5, by - 3, 9, 0, TAU); c.save(); c.fillStyle = c1; c.fill(p, "evenodd"); c.restore(); c.strokeStyle = sh(c1, -0.4); c.lineWidth = 0.8; c.stroke(p); c.fillStyle = c2; c.fill(starP(bx + 6, by + 5, 2.6)); sparkle(c, bx + 8, by - 8, 2.6, 0.6 + 0.4 * Math.sin(t * 1.2), "#ffffff"); }
    else if (b.k === "shell") { const p = new Path2D(); p.moveTo(bx, by + 9); for (let i = 0; i <= 8; i++) { const a = Math.PI + i * Math.PI / 8, a2 = Math.PI + (i + 0.5) * Math.PI / 8; p.quadraticCurveTo(bx + Math.cos(a2) * 15, by + 4 + Math.sin(a2) * 15, bx + Math.cos(a + Math.PI / 8) * 12.5, by + 4 + Math.sin(a + Math.PI / 8) * 12.5); } p.closePath(); cel(c, p, c1, { gx: bx - 13, gx2: bx + 13, hi: 0.45, lw: 0.9 }); c.strokeStyle = rgba(sh(c1, -0.4), 0.55); c.lineWidth = 0.7; for (let i = 1; i < 8; i++) { const a = Math.PI + i * Math.PI / 8; c.beginPath(); c.moveTo(bx, by + 8); c.lineTo(bx + Math.cos(a) * 12, by + 4 + Math.sin(a) * 12); c.stroke(); } cel(c, ellP(bx, by + 9, 2.4, 2.4), c2, { lw: 0.4, gx: bx - 2, gx2: bx + 2, hi: 0.7 }); }
    else if (b.k === "gift") { const p = new Path2D(); p.roundRect(bx - 10, by - 8, 20, 19, 2.5); cel(c, p, c1, { gx: bx - 10, gx2: bx + 10, hi: 0.35, lw: 0.9 }); c.fillStyle = c2; c.fillRect(bx - 2.2, by - 8, 4.4, 19); c.fillRect(bx - 10, by - 0.5, 20, 4); bow(c, bx, by - 9, 0.5, c3); }
  }
  function necklace(X, j) {
    const { c, t } = X, [c1, c2] = j.c, pts = arcPts(-10.8, 104.5, 0, 125, 10.8, 104.5, 14);
    if (j.k === "pearls") { for (const q of pts) { const g = c.createRadialGradient(q[0] - 0.6, q[1] - 0.6, 0.2, q[0], q[1], 1.9); g.addColorStop(0, "#ffffff"); g.addColorStop(0.6, c1); g.addColorStop(1, "#d8c8c0"); c.fillStyle = g; c.beginPath(); c.arc(q[0], q[1], 1.8, 0, TAU); c.fill(); } }
    else if (j.k === "pendant") {
      c.strokeStyle = "#e7b84a"; c.lineWidth = 0.7; c.beginPath(); pts.forEach((q, i) => (i ? c.lineTo(q[0], q[1]) : c.moveTo(q[0], q[1]))); c.stroke();
      if (j.sub === "star") { const p = starP(0, 120, 5.2); const g = c.createLinearGradient(-5, 115, 5, 125); g.addColorStop(0, "#fff3b0"); g.addColorStop(1, "#e7a83a"); c.fillStyle = g; c.fill(p); c.strokeStyle = "#b9822a"; c.lineWidth = 0.5; c.stroke(p); sparkle(c, 3, 116, 2.2, 0.6 + 0.4 * Math.sin(t * 1.3), "#ffffff"); }
      else if (j.sub === "snow") { cel(c, ellP(0, 120, 5, 5), c1, { lw: 0.6, gx: -5, gx2: 5, hi: 0.6 }); snowflake(c, 0, 120, 3.6, "#ffffff", 0.8); }
      else { const p = new Path2D(); p.moveTo(0, 125); for (let i = 0; i <= 6; i++) { const a = Math.PI + i * Math.PI / 6; p.lineTo(Math.cos(a) * 5.4, 121 + Math.sin(a) * 5.4); } p.closePath(); cel(c, p, c1, { lw: 0.6 }); }
    }
    else if (j.k === "daisy") { for (let i = 0; i < pts.length; i += 2) flower5(c, pts[i][0], pts[i][1], 2.6, c1, c2); }
    else if (j.k === "bells") { c.strokeStyle = c1; c.lineWidth = 2.4; c.beginPath(); pts.forEach((q, i) => (i ? c.lineTo(q[0], q[1]) : c.moveTo(q[0], q[1]))); c.stroke(); for (const i of [4, 7, 10]) { const q = pts[i]; cel(c, ellP(q[0], q[1] + 3, 2.6, 2.6), c2, { lw: 0.5, gx: q[0] - 2.6, gx2: q[0] + 2.6, hi: 0.6 }); c.strokeStyle = "#8a5a1a"; c.lineWidth = 0.5; c.beginPath(); c.moveTo(q[0] - 1.4, q[1] + 3.6); c.lineTo(q[0] + 1.4, q[1] + 3.6); c.stroke(); } }
  }
  function bandArc(c, col, w, y0) { c.save(); c.strokeStyle = sh(col, -0.35); c.lineWidth = w + 1.4; c.beginPath(); c.ellipse(0, 52, 38, 46 - (y0 || 0), 0, Math.PI * 1.04, Math.PI * 1.96); c.stroke(); c.strokeStyle = col; c.lineWidth = w; c.stroke(); c.strokeStyle = "rgba(255,255,255,0.45)"; c.lineWidth = w * 0.3; c.beginPath(); c.ellipse(0, 51, 38, 46 - (y0 || 0), 0, Math.PI * 1.2, Math.PI * 1.55); c.stroke(); c.restore(); }
  function headwear(X, h) {
    const { c, t } = X, [c1, c2, c3] = h.c, k = h.k;
    if (k === "tiara") {
      const p = new Path2D(); p.moveTo(-24, 22); p.quadraticCurveTo(-22, 12, -20, 12); p.lineTo(-16, 17); p.quadraticCurveTo(-13, 6, -11, 6); p.lineTo(-6, 13); p.quadraticCurveTo(-2, -4, 0, -5); p.quadraticCurveTo(2, -4, 6, 13); p.lineTo(11, 6); p.quadraticCurveTo(13, 6, 16, 17); p.lineTo(20, 12); p.quadraticCurveTo(22, 12, 24, 22); p.quadraticCurveTo(0, 14, -24, 22); p.closePath();
      const g = c.createLinearGradient(0, -5, 0, 22); g.addColorStop(0, "#fff6c8"); g.addColorStop(0.5, c1); g.addColorStop(1, sh(c1, -0.35)); c.fillStyle = g; c.fill(p); c.strokeStyle = "#a87a22"; c.lineWidth = 0.7; c.stroke(p);
      cel(c, heartP(0, 9, 3.6), c2, { lw: 0.5, gx: -4, gx2: 4, hi: 0.7 }); for (const s of [-1, 1]) cel(c, ellP(s * 11, 13, 2, 2.4), c3, { lw: 0.4, gx: s * 11 - 2, gx2: s * 11 + 2, hi: 0.7 });
      sparkle(c, -4, 2, 3, 0.55 + 0.45 * Math.sin(t * 1.2), "#ffffff"); sparkle(c, 15, 8, 2.2, 0.55 + 0.45 * Math.sin(t * 1.2 + 2), "#ffffff");
    } else if (k === "beanie" || k === "earmuffs") {
      if (k === "earmuffs") { bandArc(c, c2, 4.2, -4); for (const s of [-1, 1]) { const mx = s * 37, my = 60; cel(c, ellP(mx, my, 11, 12), c1, { gx: mx - 11, gx2: mx + 11, hi: 0.35, lw: 0.8 }); const bumps = []; for (let i = 0; i < 12; i++) { const a = i * TAU / 12; bumps.push([mx + Math.cos(a) * 10, my + Math.sin(a) * 11]); } fluffRow(c, bumps, c1, 3); cel(c, ellP(mx, my, 5, 5.6), c2, { lw: 0.5 }); } return; }
      const p = new Path2D(); p.moveTo(-39, 40); p.bezierCurveTo(-40, 4, -20, -6, 0, -6); p.bezierCurveTo(20, -6, 40, 4, 39, 40); p.closePath();
      fabric(c, p, c1, { x0: -40, x1: 40, folds: 0, y0: -6, y1: 40 }); c.save(); c.clip(p); c.strokeStyle = rgba(sh(c1, -0.45), 0.35); c.lineWidth = 0.9; for (let x = -36; x <= 36; x += 5) { c.beginPath(); c.moveTo(x * 0.4, -6); c.quadraticCurveTo(x, 10, x * 1.05, 40); c.stroke(); } c.restore();
      const cf = new Path2D(); cf.moveTo(-40, 28); cf.quadraticCurveTo(0, 20, 40, 28); cf.lineTo(40.5, 41); cf.quadraticCurveTo(0, 33, -40.5, 41); cf.closePath(); cel(c, cf, sh(c1, -0.08), { lw: 0.8 }); c.save(); c.clip(cf); c.strokeStyle = rgba(sh(c1, -0.45), 0.4); c.lineWidth = 0.6; for (let x = -40; x <= 40; x += 2.6) { c.beginPath(); c.moveTo(x, 20); c.lineTo(x, 44); c.stroke(); } c.restore();
      const pom = []; for (let i = 0; i < 9; i++) { const a = i * TAU / 9; pom.push([Math.cos(a) * 6.5, -10 + Math.sin(a) * 6]); } pom.push([0, -10]); fluffRow(c, pom, c2, 4.4);
    } else if (k === "visor") {
      bandArc(c, c1, 4.2, 10);
      const br = new Path2D(); br.moveTo(-30, 30); br.quadraticCurveTo(0, 50, 30, 30); br.quadraticCurveTo(0, 38, -30, 30); br.closePath(); cel(c, br, c1, { gx: -30, gx2: 30, hi: 0.4, lw: 0.8 }); c.strokeStyle = c2; c.lineWidth = 1.2; c.beginPath(); c.moveTo(-26, 33); c.quadraticCurveTo(0, 46, 26, 33); c.stroke();
    } else if (k === "cloudband") {
      bandArc(c, c1, 4); const cl = blob([[-34, 14], [-30, 2], [-20, -2], [-10, 2], [-6, 12], [-14, 18], [-28, 18]]); cel(c, cl, c2, { gx: -34, gx2: -6, hi: 0.4, lw: 0.8 }); c.fillStyle = c3; c.fill(starP(-6, 0, 3)); c.fill(starP(-36, 4, 2.2));
      const m = new Path2D(); m.roundRect(4, 6, 26, 12, 6); cel(c, m, c1, { lw: 0.8 }); c.strokeStyle = "#3b2440"; c.lineWidth = 0.9; c.beginPath(); c.arc(11, 11, 3, 0.2, Math.PI - 0.2); c.moveTo(26, 11); c.arc(23, 11, 3, 0.2, Math.PI - 0.2); c.stroke();
    } else if (k === "sunhat") {
      const crown = new Path2D(); crown.moveTo(-30, 26); crown.bezierCurveTo(-31, 2, -16, -8, 0, -8); crown.bezierCurveTo(16, -8, 31, 2, 30, 26); crown.closePath();
      const brim = ellP(0, 27, 64, 15);
      fabric(c, brim, c1, { x0: -64, x1: 64, folds: 0, y0: 12, y1: 42 }); c.save(); c.clip(brim); c.strokeStyle = rgba(sh(c1, -0.4), 0.35); c.lineWidth = 0.6; for (let r = 30; r <= 64; r += 5) { c.beginPath(); c.ellipse(0, 27, r, r * 0.234, 0, 0, TAU); c.stroke(); } c.restore();
      fabric(c, crown, c1, { x0: -30, x1: 30, folds: 0, y0: -8, y1: 26 }); const rb = new Path2D(); rb.moveTo(-30.5, 16); rb.quadraticCurveTo(0, 22, 30.5, 16); rb.lineTo(30, 25); rb.quadraticCurveTo(0, 31, -30, 25); rb.closePath(); cel(c, rb, c2, { lw: 0.7 });
      for (const [x, y] of [[18, 20], [25, 17], [22, 25]]) { c.fillStyle = c3; c.beginPath(); c.ellipse(x + 4, y + 2, 4, 1.8, 0.4, 0, TAU); c.fill(); flower5(c, x, y, 4.2, x === 22 ? "#ffffff" : c2, "#ffd23f"); }
    } else if (k === "holly") {
      bandArc(c, c1, 3.4); bow(c, 22, 14, 0.75, c1, 0.35); for (const a of [-0.6, 0.5]) { c.save(); c.translate(14, 10); c.rotate(a); const lf = new Path2D(); lf.moveTo(0, 0); lf.quadraticCurveTo(-5, -4, -12, -2); lf.quadraticCurveTo(-10, 1, -12, 3); lf.quadraticCurveTo(-5, 5, 0, 0); lf.closePath(); cel(c, lf, c2, { lw: 0.6 }); c.restore(); } for (const q of [[12, 8], [15, 11], [11, 12]]) cel(c, ellP(q[0], q[1], 1.9, 1.9), "#e2384f", { lw: 0.4, gx: q[0] - 2, gx2: q[0] + 2, hi: 0.7 });
    } else if (k === "antenna") {
      bandArc(c, c1, 3.6); for (const s of [-1, 1]) { const wob = Math.sin(t * 1.6 + s) * 2.4, tx = s * 20 + wob, ty = -26; c.strokeStyle = sh(c1, -0.2); c.lineWidth = 1.2; c.beginPath(); c.moveTo(s * 12, 10); c.bezierCurveTo(s * 18, 0, s * 10 + wob, -14, tx, ty); c.stroke(); const g = c.createRadialGradient(tx, ty, 0.5, tx, ty, 9); g.addColorStop(0, rgba(c2, 0.6)); g.addColorStop(1, rgba(c2, 0)); c.fillStyle = g; c.beginPath(); c.arc(tx, ty, 9, 0, TAU); c.fill(); cel(c, starP(tx, ty, 5.4), c2, { lw: 0.6, dx: -0.6, dy: -0.6 }); }
    } else if (k === "shellcrown") {
      bandArc(c, c3, 3.2, 6); for (const [x, y, r] of [[-17, 14, 5], [0, 5, 7.4], [17, 14, 5]]) { const p = new Path2D(); p.moveTo(x, y + r * 0.6); for (let i = 0; i <= 6; i++) { const a = Math.PI + i * Math.PI / 6, a2 = Math.PI + (i + 0.5) * Math.PI / 6; p.quadraticCurveTo(x + Math.cos(a2) * r * 1.2, y + Math.sin(a2) * r * 1.2, x + Math.cos(a + Math.PI / 6) * r, y + Math.sin(a + Math.PI / 6) * r); } p.closePath(); cel(c, p, c1, { gx: x - r, gx2: x + r, hi: 0.5, lw: 0.6 }); c.strokeStyle = rgba(sh(c1, -0.4), 0.5); c.lineWidth = 0.5; for (let i = 1; i < 6; i++) { const a = Math.PI + i * Math.PI / 6; c.beginPath(); c.moveTo(x, y + r * 0.5); c.lineTo(x + Math.cos(a) * r * 0.9, y + Math.sin(a) * r * 0.9); c.stroke(); } } for (const x of [-9, 9]) cel(c, ellP(x, 13, 1.8, 1.8), c2, { lw: 0.4, gx: x - 2, gx2: x + 2, hi: 0.7 });
    }
  }

  // ------------------------------------------------------------------ the doll
  function resolve(look) {
    const L = Object.assign({}, DEFAULT_LOOK, look || {}), g = (id, layer) => (id && IT[id] && IT[id].L === layer ? IT[id] : null);
    return { dress: g(L.dress, "dress"), outer: g(L.outer, "outer"), legs: g(L.legs, "legs"), shoes: g(L.shoes, "shoes"), hair: g(L.hair, "hair") || IT.h_waves, hairCol: (g(L.hairColor, "hairColor") || IT.hc_choc).c[0], head: g(L.head, "head"), bag: g(L.bag, "bag"), jewel: g(L.jewel, "jewel"), custom: L.custom && L.custom.d ? cleanDesign(L.custom.d) : null, skin: SKINS[clamp(L.skin | 0, 0, SKINS.length - 1)], blush: mk("blush", L.blush), lip: mk("lip", L.lip), shadow: mk("shadow", L.shadow), pose: POSE_DEF[L.pose] ? L.pose : "relaxed" };
  }
  function renderDoll(c, look, o) {
    const R = resolve(look), t = o.t || 0, S = skel(o.pose || R.pose, t, o.walk), cu = R.custom, cuK = cu ? cuKind(cu.item) : "";
    const X = { c, S, R, t, log: [], cuK, dress: cuK === "top" || cuK === "dress" || cuK === "skirt" ? null : R.dress, shoes: cuK === "shoes" ? null : R.shoes, head: cuK === "hat" ? null : R.head };
    c.save(); c.translate(o.x, o.y); c.scale(o.s, o.s); c.translate(0, -396); c.lineCap = "round"; c.lineJoin = "round";
    if (o.shadow !== false) { const g = c.createRadialGradient(0, 394, 2, 0, 394, 56); g.addColorStop(0, "rgba(40,16,60,0.34)"); g.addColorStop(1, "rgba(40,16,60,0)"); c.fillStyle = g; c.beginPath(); c.ellipse(0, 394, 58, 9, 0, 0, TAU); c.fill(); }
    c.translate(0, S.dip);
    torso(X, () => { if (R.outer && R.outer.k === "cape") capeBack(X); if (cuK === "top" && cu.item === "hoodie") hoodBack(X); headT(X, () => hairBack(X)); });
    hipBlock(X);
    for (const side of S.back.R ? ["R", "L"] : ["L", "R"]) leg(X, side);
    torso(X, () => {
      neck(X); baseTee(X);
      if (cuK === "dress" || cuK === "skirt") customBody(X); else if (X.dress) dressBody(X, X.dress);
      if (cuK === "top") customBody(X);
      if (R.outer) outerBody(X, R.outer);
      if (R.bag) bag(X, R.bag);
      if (R.jewel && R.jewel.k !== "bands" && R.jewel.k !== "bracelets") necklace(X, R.jewel);
      const late = [];
      for (const side of ["L", "R"]) { if (S.hands[side] === "wave" || S.hands[side] === "peace") late.push(side); else arm(X, side); }
      if (R.outer) outerPost(X, R.outer);
      headT(X, () => { headBase(X); face(X); hairFront(X); if (cuK === "hat") customHat(X); else if (X.head) headwear(X, X.head); });
      for (const side of late) arm(X, side);
    });
    c.restore();
    return X.log;
  }
  const FOCUS = { full: [-80, -30, 160, 430], dress: [-84, 90, 168, 304], outer: [-64, 92, 128, 220], legs: [-54, 226, 108, 174], feet: [-42, 330, 84, 72], head: [-66, -30, 132, 136], bag: [-76, 150, 100, 100], jewel: [-38, 84, 76, 66], face: [-42, 20, 84, 80] };
  function fit(W, H, rect, pad) { const p = pad || 0.06, s = Math.min(W / rect[2], H / rect[3]) * (1 - p); return { s, x: W / 2 - s * (rect[0] + rect[2] / 2), y: H / 2 - s * (rect[1] + rect[3] / 2 - 396) }; }

  // ------------------------------------------------------------------ backdrops (static layer cached, gentle animated overlay)
  const bdCache = new Map();
  function bdStatic(id, W, H) {
    const key = id + ":" + W + "x" + H; if (bdCache.has(key)) return bdCache.get(key);
    const cv = document.createElement("canvas"); cv.width = Math.max(1, Math.round(W)); cv.height = Math.max(1, Math.round(H));
    const c = cv.getContext("2d"); (BD[id] || BD.runway)(c, cv.width, cv.height);
    if (bdCache.size > 24) bdCache.clear(); bdCache.set(key, cv); return cv;
  }
  function vgrad(c, y0, y1, stops) { const g = c.createLinearGradient(0, y0, 0, y1); stops.forEach((s, i) => g.addColorStop(i / (stops.length - 1), s)); return g; }
  function glow(c, x, y, r, col, a) { const g = c.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, rgba(col, a)); g.addColorStop(1, rgba(col, 0)); c.fillStyle = g; c.fillRect(x - r, y - r, r * 2, r * 2); }
  function miniDress(c, x, y, s, col) { const p = new Path2D(); p.moveTo(x - 3 * s, y); p.lineTo(x + 3 * s, y); p.lineTo(x + 4 * s, y + 7 * s); p.quadraticCurveTo(x + 9 * s, y + 18 * s, x + 11 * s, y + 26 * s); p.quadraticCurveTo(x, y + 29 * s, x - 11 * s, y + 26 * s); p.quadraticCurveTo(x - 9 * s, y + 18 * s, x - 4 * s, y + 7 * s); p.closePath(); const g = c.createLinearGradient(x - 11 * s, 0, x + 11 * s, 0); g.addColorStop(0, sh(col, 0.25)); g.addColorStop(0.5, col); g.addColorStop(1, sh(col, -0.25)); c.fillStyle = g; c.fill(p); c.strokeStyle = rgba(sh(col, -0.5), 0.6); c.lineWidth = Math.max(0.6, s * 0.4); c.stroke(p); c.strokeStyle = "#b9a7c9"; c.beginPath(); c.moveTo(x, y); c.lineTo(x, y - 4 * s); c.arc(x + 1.5 * s, y - 5 * s, 1.5 * s, Math.PI, Math.PI * 2.2); c.stroke(); }
  function pine(c, x, y, s) { for (let i = 0; i < 4; i++) { const w = (22 - i * 4.5) * s, ty = y - i * 13 * s, p = new Path2D(); p.moveTo(x, ty - 20 * s); p.quadraticCurveTo(x + w * 0.4, ty - 8 * s, x + w, ty); p.quadraticCurveTo(x, ty + 5 * s, x - w, ty); p.quadraticCurveTo(x - w * 0.4, ty - 8 * s, x, ty - 20 * s); p.closePath(); const g = c.createLinearGradient(x - w, 0, x + w, 0); g.addColorStop(0, "#3f8f6a"); g.addColorStop(1, "#1f5a48"); c.fillStyle = g; c.fill(p); c.fillStyle = "rgba(255,255,255,0.92)"; c.beginPath(); c.moveTo(x, ty - 20 * s); c.quadraticCurveTo(x + w * 0.3, ty - 11 * s, x + w * 0.55, ty - 6 * s); c.quadraticCurveTo(x, ty - 9 * s, x - w * 0.5, ty - 5 * s); c.quadraticCurveTo(x - w * 0.3, ty - 11 * s, x, ty - 20 * s); c.fill(); } c.fillStyle = "#6b4a3a"; c.fillRect(x - 2.5 * s, y + 2 * s, 5 * s, 8 * s); }
  const BD = {
    runway(c, W, H) {
      const hz = H * 0.5;
      c.fillStyle = vgrad(c, 0, H, ["#1d0b30", "#3c1452", "#5c1f66", "#2a0f3a"]); c.fillRect(0, 0, W, H);
      for (let i = 0; i < 9; i++) glow(c, W * (0.06 + i * 0.11), H * 0.035, W * 0.06, "#ffd9a8", 0.55);
      const ax = W * 0.2, aw = W * 0.6, ay = H * 0.08, ah = H * 0.36;
      const ar = new Path2D(); ar.moveTo(ax, ay + ah); ar.lineTo(ax, ay + aw * 0.28); ar.quadraticCurveTo(ax, ay, ax + aw / 2, ay); ar.quadraticCurveTo(ax + aw, ay, ax + aw, ay + aw * 0.28); ar.lineTo(ax + aw, ay + ah); ar.closePath();
      const ag = c.createLinearGradient(ax, ay, ax + aw, ay + ah); ag.addColorStop(0, "#ff8fd0"); ag.addColorStop(0.5, "#b46cf0"); ag.addColorStop(1, "#6a4bd6"); c.fillStyle = ag; c.fill(ar);
      c.save(); c.clip(ar); for (let i = 0; i < 6; i++) { c.strokeStyle = "rgba(255,255,255," + (0.08 + i * 0.02) + ")"; c.lineWidth = W * 0.01; c.beginPath(); c.arc(ax + aw / 2, ay + ah * 1.05, aw * (0.2 + i * 0.12), Math.PI, TAU); c.stroke(); } c.restore();
      c.strokeStyle = "#ffd86b"; c.lineWidth = Math.max(2, W * 0.008); c.stroke(ar);
      for (let i = 0; i < 18; i++) { const u = i / 17; const x = ax + aw * u, y = u < 0.5 ? ay + aw * 0.28 * (1 - Math.sin(Math.PI * u)) : ay + aw * 0.28 * (1 - Math.sin(Math.PI * u)); glow(c, x, Math.max(ay, y), W * 0.016, "#fff3c4", 0.9); }
      
      for (const side of [-1, 1]) for (let row = 0; row < 3; row++) for (let i = 0; i < 6; i++) { const x = W / 2 + side * (W * 0.34 + i * W * 0.05 + row * W * 0.02), y = hz - H * 0.02 + row * H * 0.045; c.fillStyle = row === 2 ? "#2a0f3a" : "#371449"; c.beginPath(); c.arc(x, y, W * 0.022, 0, TAU); c.fill(); c.fillRect(x - W * 0.028, y + W * 0.015, W * 0.056, H * 0.05); c.strokeStyle = "rgba(255,170,220,0.35)"; c.lineWidth = 1; c.beginPath(); c.arc(x, y, W * 0.022, Math.PI * 1.1, Math.PI * 1.7); c.stroke(); }
      c.fillStyle = vgrad(c, hz, H, ["#2a0f3a", "#1a0826"]); c.fillRect(0, hz + H * 0.05, W, H);
      const rw = new Path2D(); rw.moveTo(W * 0.4, hz); rw.lineTo(W * 0.6, hz); rw.lineTo(W * 0.9, H); rw.lineTo(W * 0.1, H); rw.closePath();
      c.fillStyle = vgrad(c, hz, H, ["#f7c6e2", "#ffe9f5", "#ffd1ea"]); c.fill(rw);
      c.save(); c.clip(rw); const rg = c.createRadialGradient(W / 2, H * 0.8, 2, W / 2, H * 0.8, W * 0.4); rg.addColorStop(0, "rgba(255,255,255,0.7)"); rg.addColorStop(1, "rgba(255,255,255,0)"); c.fillStyle = rg; c.fillRect(0, hz, W, H); c.restore();
      for (let i = 0; i <= 10; i++) { const u = i / 10, y = lerp(hz, H, u * u), xl = lerp(W * 0.4, W * 0.1, u * u), xr = lerp(W * 0.6, W * 0.9, u * u), r = lerp(2, 7, u) * W / 400; glow(c, xl, y, r * 3, "#ffe6a8", 0.9); glow(c, xr, y, r * 3, "#ffe6a8", 0.9); }
    },
    boutique(c, W, H) {
      const fy = H * 0.66;
      c.fillStyle = vgrad(c, 0, fy, ["#fff6f8", "#ffe4ec"]); c.fillRect(0, 0, W, fy);
      for (let x = 0; x < W; x += W / 14) { c.fillStyle = "rgba(255,255,255,0.45)"; c.fillRect(x, 0, W / 28, fy); }
      c.fillStyle = "#ffd3e0"; c.fillRect(0, fy - H * 0.11, W, H * 0.11); c.strokeStyle = "rgba(200,120,150,0.35)"; c.lineWidth = 1.2; for (let x = W * 0.02; x < W; x += W * 0.16) { c.strokeRect(x, fy - H * 0.095, W * 0.13, H * 0.075); }
      c.fillStyle = "#f6b9cc"; c.fillRect(0, fy - H * 0.115, W, H * 0.008);
      const mx = W * 0.32, mw = W * 0.36, my = H * 0.08, mh = H * 0.48, ar = new Path2D(); ar.moveTo(mx, my + mh); ar.lineTo(mx, my + mw / 2); ar.arc(mx + mw / 2, my + mw / 2, mw / 2, Math.PI, TAU); ar.lineTo(mx + mw, my + mh); ar.closePath();
      const mg = c.createLinearGradient(mx, my, mx + mw, my + mh); mg.addColorStop(0, "#e8f6ff"); mg.addColorStop(0.5, "#fbe9ff"); mg.addColorStop(1, "#dfe9ff"); c.fillStyle = mg; c.fill(ar);
      c.save(); c.clip(ar); c.fillStyle = "rgba(255,255,255,0.55)"; for (const off of [0.15, 0.32]) { c.beginPath(); c.moveTo(mx + mw * off, my + mh); c.lineTo(mx + mw * (off + 0.1), my + mh); c.lineTo(mx + mw * (off + 0.42), my); c.lineTo(mx + mw * (off + 0.32), my); c.closePath(); c.fill(); } c.restore();
      const fg = c.createLinearGradient(mx, 0, mx + mw, 0); fg.addColorStop(0, "#e7b84a"); fg.addColorStop(0.5, "#fff0b8"); fg.addColorStop(1, "#c9922e"); c.strokeStyle = fg; c.lineWidth = Math.max(3, W * 0.014); c.stroke(ar);
      for (const side of [0, 1]) {
        const rx0 = side ? W * 0.72 : W * 0.02, rx1 = side ? W * 0.98 : W * 0.28, ry = H * 0.17;
        c.strokeStyle = "#c9a26a"; c.lineWidth = Math.max(2, W * 0.008); c.beginPath(); c.moveTo(rx0, ry); c.lineTo(rx1, ry); c.moveTo(rx0 + 4, ry); c.lineTo(rx0 + 4, fy - H * 0.02); c.moveTo(rx1 - 4, ry); c.lineTo(rx1 - 4, fy - H * 0.02); c.stroke();
        const cols = side ? ["#a9d8ff", "#ffe07a", "#c9a8ff", "#9ff0e4"] : ["#ff9ccf", "#b8ecb0", "#ffc2a1", "#d9c8ff"];
        cols.forEach((col, i) => miniDress(c, lerp(rx0, rx1, (i + 0.6) / 4.2), ry + H * 0.018, W * 0.0062, col));
        c.fillStyle = "#f3d6c4"; c.fillRect(rx0 + 6, fy - H * 0.2, rx1 - rx0 - 12, H * 0.012);
        for (let i = 0; i < 3; i++) { const bx = lerp(rx0 + 14, rx1 - 14, i / 2), by = fy - H * 0.2; const p = heartP(bx, by - W * 0.02, W * 0.016); c.fillStyle = ["#ff6fa8", "#5fb8ff", "#ffd86b"][i]; c.fill(p); }
      }
      for (const lx of [W * 0.2, W * 0.5, W * 0.8]) { glow(c, lx, H * 0.1, W * 0.14, "#fff0c8", 0.55); c.strokeStyle = "#c9a26a"; c.lineWidth = 1; c.beginPath(); c.moveTo(lx, 0); c.lineTo(lx, H * 0.05); c.stroke(); const d = new Path2D(); d.moveTo(lx - W * 0.035, H * 0.08); d.quadraticCurveTo(lx, H * 0.03, lx + W * 0.035, H * 0.08); d.closePath(); c.fillStyle = "#ffd86b"; c.fill(d); }
      c.fillStyle = vgrad(c, fy, H, ["#efc9a4", "#d9a476"]); c.fillRect(0, fy, W, H - fy);
      c.strokeStyle = "rgba(140,80,50,0.25)"; c.lineWidth = 1; for (let i = -8; i <= 8; i++) { c.beginPath(); c.moveTo(W / 2 + i * W * 0.04, fy); c.lineTo(W / 2 + i * W * 0.16, H); c.stroke(); } for (let y = fy + 6, k = 0; y < H; y += (H - fy) * 0.12 * (1 + k * 0.4), k++) { c.beginPath(); c.moveTo(0, y); c.lineTo(W, y); c.stroke(); }
      c.fillStyle = "#ff9fc4"; c.beginPath(); c.ellipse(W / 2, H * 0.88, W * 0.38, H * 0.075, 0, 0, TAU); c.fill(); c.strokeStyle = "#ffe0ee"; c.lineWidth = Math.max(2, W * 0.008); c.setLineDash([W * 0.012, W * 0.01]); c.beginPath(); c.ellipse(W / 2, H * 0.88, W * 0.34, H * 0.06, 0, 0, TAU); c.stroke(); c.setLineDash([]);
    },
    garden(c, W, H) {
      const gy = H * 0.6;
      c.fillStyle = vgrad(c, 0, gy, ["#7fcbff", "#bfe6ff", "#ffe9f1"]); c.fillRect(0, 0, W, gy); glow(c, W * 0.82, H * 0.1, W * 0.3, "#fff2b0", 0.8);
      for (const [x, y, s] of [[0.18, 0.12, 1], [0.6, 0.08, 0.8], [0.4, 0.22, 0.6]]) { c.fillStyle = "rgba(255,255,255,0.92)"; for (const q of [[0, 0, 22], [24, -8, 26], [50, 0, 20], [26, 6, 22]]) { c.beginPath(); c.arc(W * x + q[0] * s * W / 400, H * y + q[1] * s * W / 400, q[2] * s * W / 400, 0, TAU); c.fill(); } }
      for (let i = 0; i < 9; i++) { const x = W * (i / 8), r = W * 0.1; c.fillStyle = i % 2 ? "#5fae5a" : "#6cbf66"; c.beginPath(); c.arc(x, gy - H * 0.04, r, Math.PI, TAU); c.fill(); }
      c.fillStyle = vgrad(c, gy - H * 0.05, H, ["#7fd06f", "#5aae57", "#4a9a4a"]); c.fillRect(0, gy - H * 0.05, W, H);
      const ax = W / 2, ay = gy - H * 0.02, ar = W * 0.24; c.strokeStyle = "#3f8f4a"; c.lineWidth = W * 0.045; c.beginPath(); c.moveTo(ax - ar, ay); c.lineTo(ax - ar, ay - H * 0.18); c.arc(ax, ay - H * 0.18, ar, Math.PI, TAU); c.lineTo(ax + ar, ay); c.stroke();
      const R = rng(4); for (let i = 0; i < 40; i++) { const u = R(); let x, y; if (u < 0.3) { x = ax - ar + (R() - 0.5) * W * 0.04; y = ay - R() * H * 0.18; } else if (u < 0.6) { x = ax + ar + (R() - 0.5) * W * 0.04; y = ay - R() * H * 0.18; } else { const a = Math.PI + R() * Math.PI; x = ax + Math.cos(a) * ar; y = ay - H * 0.18 + Math.sin(a) * ar; } c.fillStyle = ["#ff7fa3", "#ffb3c8", "#ffffff"][i % 3]; c.beginPath(); c.arc(x, y, W * 0.011, 0, TAU); c.fill(); }
      const path = new Path2D(); path.moveTo(W * 0.44, gy); path.lineTo(W * 0.56, gy); path.lineTo(W * 0.78, H); path.lineTo(W * 0.22, H); path.closePath(); c.fillStyle = "#e9dcc8"; c.fill(path); c.save(); c.clip(path); for (let y = gy, k = 0; y < H; y += H * 0.03 * (1 + k * 0.25), k++) for (let x = W * 0.2; x < W * 0.8; x += W * 0.06 * (1 + k * 0.15)) { c.fillStyle = "rgba(190,170,150,0.55)"; c.beginPath(); c.ellipse(x + (k % 2) * W * 0.03, y, W * 0.022 * (1 + k * 0.1), H * 0.008 * (1 + k * 0.15), 0, 0, TAU); c.fill(); } c.restore();
      for (const side of [0, 1]) for (let i = 0; i < 26; i++) { const x = side ? W * (0.8 + R() * 0.2) : W * R() * 0.2, y = H * (0.68 + R() * 0.3); c.fillStyle = "#3f8f4a"; c.beginPath(); c.arc(x, y + 4, W * 0.035, 0, TAU); c.fill(); flower5(c, x, y, W * 0.016, ["#ff8fb8", "#ffffff", "#ffd23f", "#c9a8ff"][i % 4], "#ffcf3a"); }
      c.strokeStyle = "rgba(90,70,60,0.5)"; c.lineWidth = 1; c.beginPath(); c.moveTo(0, H * 0.06); c.quadraticCurveTo(W / 2, H * 0.2, W, H * 0.06); c.stroke();
      for (let i = 1; i < 12; i++) { const u = i / 12, x = W * u, y = H * 0.06 + Math.sin(Math.PI * u) * H * 0.07; glow(c, x, y + 4, W * 0.025, "#fff1b0", 0.9); }
    },
    snow(c, W, H) {
      const gy = H * 0.62;
      c.fillStyle = vgrad(c, 0, gy, ["#26336e", "#5b5fb0", "#c4b6f0"]); c.fillRect(0, 0, W, gy);
      const R = rng(9); for (let i = 0; i < 70; i++) { c.fillStyle = "rgba(255,255,255," + (0.4 + R() * 0.6) + ")"; c.beginPath(); c.arc(W * R(), gy * 0.6 * R(), 0.6 + R() * 1.2, 0, TAU); c.fill(); }
      glow(c, W * 0.8, H * 0.12, W * 0.18, "#fff6d8", 0.6); c.fillStyle = "#fff6d8"; c.beginPath(); c.arc(W * 0.8, H * 0.12, W * 0.05, 0, TAU); c.fill(); c.fillStyle = "#7a76c4"; c.beginPath(); c.arc(W * 0.82, H * 0.11, W * 0.045, 0, TAU); c.fill();
      for (const [y, col] of [[0.48, "#dfe4ff"], [0.54, "#eef0ff"], [0.6, "#f7f8ff"]]) { c.fillStyle = col; c.beginPath(); c.moveTo(0, H); c.lineTo(0, H * y); for (let x = 0; x <= W; x += W / 8) c.quadraticCurveTo(x + W / 16, H * (y - 0.04 + R() * 0.03), x + W / 8, H * y); c.lineTo(W, H); c.closePath(); c.fill(); }
      for (const [x, y, s] of [[0.08, 0.58, 1.3], [0.2, 0.55, 0.9], [0.86, 0.57, 1.4], [0.94, 0.62, 1], [0.72, 0.52, 0.7], [0.3, 0.5, 0.6]]) pine(c, W * x, H * y, s * W / 400);
      for (let i = 0; i < 6; i++) glow(c, W * (0.32 + i * 0.07), H * 0.5, W * 0.02, "#ffd98a", 0.8);
      c.fillStyle = vgrad(c, gy, H, ["#f5f6ff", "#dfe3fb"]); c.fillRect(0, gy, W, H - gy);
      c.fillStyle = "rgba(160,170,230,0.25)"; for (let i = 0; i < 8; i++) { c.beginPath(); c.ellipse(W * R(), gy + (H - gy) * R(), W * 0.08, H * 0.01, 0, 0, TAU); c.fill(); }
    },
    stage(c, W, H) {
      const fy = H * 0.64;
      c.fillStyle = vgrad(c, 0, fy, ["#1c0a1c", "#3a1030", "#24091f"]); c.fillRect(0, 0, W, fy);
      for (let i = 0; i < 26; i++) { const x = W * (0.25 + (i % 13) * 0.04), y = H * (0.18 + Math.floor(i / 13) * 0.08); c.fillStyle = "#ffd86b"; c.fill(starP(x, y, W * 0.008)); glow(c, x, y, W * 0.02, "#ffe8a0", 0.4); }
      for (const side of [-1, 1]) {
        const x0 = side < 0 ? 0 : W, x1 = side < 0 ? W * 0.27 : W * 0.73, p = new Path2D(); p.moveTo(x0, 0); p.lineTo(x1, 0); p.quadraticCurveTo(lerp(x0, x1, 0.55), H * 0.32, lerp(x0, x1, 0.62), H * 0.44); p.quadraticCurveTo(lerp(x0, x1, 0.4), H * 0.6, lerp(x0, x1, 0.6), fy + H * 0.02); p.lineTo(x0, fy + H * 0.02); p.closePath();
        const g = c.createLinearGradient(Math.min(x0, x1), 0, Math.max(x0, x1), 0); for (let i = 0; i <= 10; i++) g.addColorStop(i / 10, i % 2 ? "#8a1430" : "#c62a4a"); c.fillStyle = g; c.fill(p);
        c.strokeStyle = "#ffd86b"; c.lineWidth = Math.max(2, W * 0.01); c.beginPath(); c.moveTo(lerp(x0, x1, 0.3), H * 0.44); c.quadraticCurveTo(lerp(x0, x1, 0.6), H * 0.47, lerp(x0, x1, 0.66), H * 0.43); c.stroke(); glow(c, lerp(x0, x1, 0.66), H * 0.44, W * 0.02, "#ffd86b", 0.8);
      }
      const vh = H * 0.1, val = new Path2D(); val.moveTo(0, 0); val.lineTo(W, 0); val.lineTo(W, vh); for (let i = 8; i >= 0; i--) { const x = W * i / 8; val.quadraticCurveTo(x + W / 16, vh + H * 0.05, x, vh); } val.closePath(); c.fillStyle = vgrad(c, 0, vh + H * 0.05, ["#7a0f2a", "#b8223f"]); c.fill(val); c.strokeStyle = "#ffd86b"; c.lineWidth = Math.max(2, W * 0.008); c.stroke(val);
      c.fillStyle = vgrad(c, fy, H, ["#b9774a", "#8f5434"]); c.fillRect(0, fy, W, H - fy);
      c.strokeStyle = "rgba(70,30,15,0.3)"; c.lineWidth = 1; for (let i = -10; i <= 10; i++) { c.beginPath(); c.moveTo(W / 2 + i * W * 0.05, fy); c.lineTo(W / 2 + i * W * 0.16, H); c.stroke(); }
      const sp = c.createRadialGradient(W / 2, H * 0.84, 4, W / 2, H * 0.84, W * 0.36); sp.addColorStop(0, "rgba(255,245,200,0.6)"); sp.addColorStop(1, "rgba(255,245,200,0)"); c.fillStyle = sp; c.beginPath(); c.ellipse(W / 2, H * 0.84, W * 0.36, H * 0.09, 0, 0, TAU); c.fill();
      for (let i = 0; i < 9; i++) glow(c, W * (0.08 + i * 0.105), H * 0.985, W * 0.04, "#ffe6a0", 0.7);
    }
  };
  function drawBackdrop(c, id, W, H, t, dpr) {
    const st = bdStatic(id, Math.round(W * dpr), Math.round(H * dpr)); c.drawImage(st, 0, 0, W, H);
    const R = rng(hashStr(id) + 3);
    if (id === "runway" || id === "stage") {
      c.save(); c.globalCompositeOperation = "lighter";
      for (const s of [-1, 1]) { const ox = W / 2 + s * W * 0.48, oy = -H * 0.02, ang = Math.PI / 2 - s * (0.42 + Math.sin(t * 0.45 + s) * 0.08), len = H * 1.05, wd = 0.13; const g = c.createLinearGradient(ox, oy, ox + Math.cos(ang) * len, oy + Math.sin(ang) * len); g.addColorStop(0, "rgba(255,240,220,0.32)"); g.addColorStop(1, "rgba(255,240,220,0)"); c.fillStyle = g; c.beginPath(); c.moveTo(ox, oy); c.lineTo(ox + Math.cos(ang - wd) * len, oy + Math.sin(ang - wd) * len); c.lineTo(ox + Math.cos(ang + wd) * len, oy + Math.sin(ang + wd) * len); c.closePath(); c.fill(); }
      c.restore();
    }
    if (id === "snow") { c.fillStyle = "rgba(255,255,255,0.9)"; for (let i = 0; i < 60; i++) { const sx = R() * W, sp = 8 + R() * 14, y = ((R() * H + t * sp) % (H + 10)) - 5, x = sx + Math.sin(t * 0.6 + i) * 8; c.beginPath(); c.arc(x, y, 0.8 + R() * 1.8, 0, TAU); c.fill(); } }
    if (id === "garden") { for (let i = 0; i < 10; i++) { const sx = R() * W, y = ((R() * H + t * (6 + R() * 6)) % (H + 10)) - 5, x = sx + Math.sin(t * 0.5 + i) * 14; c.fillStyle = i % 2 ? "rgba(255,170,200,0.85)" : "rgba(255,255,255,0.85)"; c.beginPath(); c.ellipse(x, y, 3, 1.8, t * 0.4 + i, 0, TAU); c.fill(); } }
    for (let i = 0; i < 14; i++) { const x = R() * W, y = R() * H * 0.6, a = 0.25 + 0.35 * (0.5 + 0.5 * Math.sin(t * 1.1 + i * 2.1)); sparkle(c, x, y, 2 + R() * 3.5, a, "#fff8d8"); }
  }

  // ------------------------------------------------------------------ judges
  const JUDGES = [{ id: "kitty", name: "Kitty", role: "Theme Star" }, { id: "mochi", name: "Mochi", role: "Style & Layers" }, { id: "bunny", name: "Bunny", role: "Sparkle & Details" }];
  function judgeChar(c, id, t) {
    const eyes = (y, col) => { for (const s of [-1, 1]) { c.fillStyle = col || "#3b2440"; c.beginPath(); c.ellipse(s * 9, y, 4, 4.8, 0, 0, TAU); c.fill(); c.fillStyle = "#ffffff"; c.beginPath(); c.arc(s * 9 - 1.4, y - 1.8, 1.6, 0, TAU); c.fill(); c.beginPath(); c.arc(s * 9 + 1.4, y + 1.6, 0.7, 0, TAU); c.fill(); } };
    const blushes = (y) => { for (const s of [-1, 1]) { const g = c.createRadialGradient(s * 16, y, 0.5, s * 16, y, 6); g.addColorStop(0, "rgba(255,110,150,0.55)"); g.addColorStop(1, "rgba(255,110,150,0)"); c.fillStyle = g; c.beginPath(); c.arc(s * 16, y, 6, 0, TAU); c.fill(); } };
    const smile = (y) => { c.strokeStyle = "#3b2440"; c.lineWidth = 1.4; c.beginPath(); c.arc(-2.6, y, 2.6, 0.1, Math.PI * 0.95); c.arc(2.6, y, 2.6, Math.PI * 0.05, Math.PI * 0.9); c.stroke(); };
    const body = (col) => { const p = new Path2D(); p.moveTo(-26, 60); p.quadraticCurveTo(-24, 30, 0, 28); p.quadraticCurveTo(24, 30, 26, 60); p.closePath(); cel(c, p, col, { gx: -26, gx2: 26, hi: 0.35 }); };
    if (id === "kitty") {
      body("#ffd6ea"); bow(c, 0, 32, 0.7, "#ff6fa8");
      for (const s of [-1, 1]) { const e = new Path2D(); e.moveTo(s * 24, -6); e.quadraticCurveTo(s * 28, -30, s * 20, -32); e.quadraticCurveTo(s * 10, -24, s * 6, -18); e.closePath(); cel(c, e, "#ffb35c", {}); c.fillStyle = "#ffb3c8"; c.beginPath(); c.moveTo(s * 20, -10); c.quadraticCurveTo(s * 23, -24, s * 19, -26); c.quadraticCurveTo(s * 13, -20, s * 11, -16); c.closePath(); c.fill(); }
      cel(c, ellP(0, 0, 27, 24), "#ffb35c", { gx: -27, gx2: 27, hi: 0.35 }); cel(c, ellP(0, 10, 13, 9), "#fff1dc", { line: false });
      for (const x of [-4, 0, 4]) { c.strokeStyle = "#e8832a"; c.lineWidth = 1.4; c.beginPath(); c.moveTo(x, -23); c.lineTo(x * 0.8, -16); c.stroke(); }
      eyes(0); blushes(8); c.fillStyle = "#ff7ea6"; c.beginPath(); c.moveTo(-2, 5); c.lineTo(2, 5); c.lineTo(0, 7.4); c.closePath(); c.fill(); smile(8.4);
      c.strokeStyle = "rgba(120,80,60,0.55)"; c.lineWidth = 0.8; for (const s of [-1, 1]) { c.beginPath(); c.moveTo(s * 12, 7); c.lineTo(s * 26, 5); c.moveTo(s * 12, 10); c.lineTo(s * 26, 11); c.stroke(); }
      bow(c, 17, -20, 0.55, "#ff6fa8", 0.3);
    } else if (id === "mochi") {
      body("#d9f5e8"); const p = blob([[-28, 18], [-27, -6], [-16, -22], [0, -26], [16, -22], [27, -6], [28, 18], [0, 22]]); cel(c, p, "#fff7fb", { gx: -28, gx2: 28, hi: 0.5 });
      c.strokeStyle = "#5fae5a"; c.lineWidth = 1.6; c.beginPath(); c.moveTo(0, -26); c.quadraticCurveTo(1, -32, 0, -36); c.stroke(); for (const s of [-1, 1]) { const lf = new Path2D(); lf.moveTo(0, -34); lf.quadraticCurveTo(s * 9, -42, s * 13, -35); lf.quadraticCurveTo(s * 7, -30, 0, -34); lf.closePath(); cel(c, lf, "#8ed27a", { lw: 0.8 }); }
      eyes(0); blushes(9); smile(7); c.fillStyle = "#ff9fc4"; c.fill(sparkP(18, -12, 3.4));
    } else {
      body("#e7f0ff");
      for (const s of [-1, 1]) { const e = ellP(s * 11, -34, 7, 20, s * 0.14 + Math.sin(t * 1.2 + s) * 0.04); cel(c, e, "#f1e9ff", {}); c.fillStyle = "#ffc3dc"; c.fill(ellP(s * 11, -32, 3.4, 14, s * 0.14)); }
      cel(c, ellP(0, 0, 26, 23), "#f1e9ff", { gx: -26, gx2: 26, hi: 0.45 }); eyes(0); blushes(8); c.fillStyle = "#ff8fb8"; c.beginPath(); c.ellipse(0, 5.4, 2.4, 1.7, 0, 0, TAU); c.fill(); smile(8.4);
      flower5(c, -16, -18, 5, "#ffe27a", "#ff9f5a");
    }
  }
  function paddle(c, x, y, r, n) {
    c.strokeStyle = "#c9a26a"; c.lineWidth = r * 0.16; c.beginPath(); c.moveTo(x, y + r); c.lineTo(x, y + r * 2.4); c.stroke();
    const g = c.createLinearGradient(x - r, y - r, x + r, y + r); g.addColorStop(0, "#ffffff"); g.addColorStop(1, "#ffe1f0"); c.fillStyle = g; c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill(); c.strokeStyle = "#ff7fb8"; c.lineWidth = r * 0.1; c.stroke();
    const sz = r * 0.36, pos = n === 1 ? [[0, 0]] : n === 2 ? [[-0.42, 0], [0.42, 0]] : [[-0.5, 0.18], [0, -0.3], [0.5, 0.18]];
    for (const q of pos) { const p = starP(x + q[0] * r, y + q[1] * r, sz, 0.46); const sg = c.createLinearGradient(x, y - sz, x, y + sz); sg.addColorStop(0, "#fff1a0"); sg.addColorStop(1, "#f2a93a"); c.fillStyle = sg; c.fill(p); c.strokeStyle = "#c27a1f"; c.lineWidth = r * 0.04; c.stroke(p); }
  }
  function drawJudges(c, x0, y0, w, h, stars, raise, t) {
    const deskY = y0 + h * 0.6;
    JUDGES.forEach((J, i) => {
      const jx = x0 + w * (0.18 + i * 0.32), u = Math.min(w * 0.0042, h * 0.0088);
      if (stars && raise[i] > 0) { const r = h * 0.17, py = lerp(deskY + r, y0 + h * 0.2, ease(raise[i])); paddle(c, jx + w * 0.095, py, r, stars[i]); }
      c.save(); c.translate(jx, deskY - u * 30); c.scale(u, u); judgeChar(c, J.id, t); c.restore();
    });
    const dp = new Path2D(); dp.roundRect(x0 + w * 0.02, deskY, w * 0.96, h * 0.4, h * 0.06);
    const dg = c.createLinearGradient(0, deskY, 0, deskY + h * 0.4); dg.addColorStop(0, "#ffffff"); dg.addColorStop(1, "#ffcfe6"); c.fillStyle = dg; c.fill(dp); c.strokeStyle = "#e7b84a"; c.lineWidth = Math.max(2, h * 0.02); c.stroke(dp);
    c.textAlign = "center"; c.textBaseline = "middle";
    JUDGES.forEach((J, i) => { const jx = x0 + w * (0.18 + i * 0.32); const np = new Path2D(); np.roundRect(jx - w * 0.11, deskY + h * 0.1, w * 0.22, h * 0.2, h * 0.05); c.fillStyle = ["#ffb35c", "#8ed27a", "#c9a8ff"][i]; c.fill(np); c.fillStyle = "#ffffff"; c.font = "800 " + Math.round(h * 0.11) + "px -apple-system, 'Segoe UI', Roboto, Arial, sans-serif"; c.fillText(J.name, jx, deskY + h * 0.205); });
  }

  // ------------------------------------------------------------------ scoring (real theme tags) + friendly AI model
  const WORN = ["dress", "outer", "legs", "shoes", "head", "bag", "jewel"];
  function scoreLook(look, themeId) {
    const th = TH[themeId] || THEMES[0], L = Object.assign({}, DEFAULT_LOOK, look), tags = new Set(th.tags), cu = L.custom && L.custom.d ? cleanDesign(L.custom.d) : null, cuK = cu ? cuKind(cu.item) : "";
    const worn = {}; for (const k of WORN) worn[k] = L[k] && IT[L[k]] ? IT[L[k]] : null;
    if (cuK === "top" || cuK === "dress" || cuK === "skirt") worn.dress = "custom"; if (cuK === "shoes") worn.shoes = "custom"; if (cuK === "hat") worn.head = "custom";
    const matchOf = (it) => it === "custom" || (it && it.t.some((x) => tags.has(x)));
    const matched = [], missing = [];
    for (const k of WORN) { if (worn[k] && matchOf(worn[k])) matched.push(k); }
    const hairIt = IT[L.hair]; const hairMatch = hairIt && hairIt.t.some((x) => tags.has(x));
    const M = matched.length + (hairMatch ? 1 : 0);
    const filled = WORN.filter((k) => worn[k]).length;
    const acc = ["head", "bag", "jewel"].filter((k) => worn[k] && matchOf(worn[k])).length;
    const makeup = (L.blush !== "none" ? 1 : 0) + (L.lip !== "none" ? 1 : 0) + (L.shadow !== "none" ? 1 : 0);
    const bunnyPts = acc + (makeup ? 1 : 0) + (L.pose && L.pose !== "relaxed" ? 1 : 0) + (cu ? 1 : 0);
    const kitty = M >= 4 ? 3 : M >= 2 ? 2 : 1, mochi = filled >= 6 ? 3 : filled >= 4 ? 2 : 1, bunny = bunnyPts >= 4 ? 3 : bunnyPts >= 2 ? 2 : 1;
    for (const k of WORN) if (!worn[k] || !matchOf(worn[k])) missing.push(k);
    return { stars: [kitty, mochi, bunny], total: kitty + mochi + bunny, M, filled, complete: filled === WORN.length, acc, makeup, bunnyPts, matched, missing, hairMatch, custom: !!cu };
  }
  const LAYER_WORD = { dress: "dress", outer: "jacket", legs: "pair of socks or tights", shoes: "pair of shoes", head: "hat or headband", bag: "bag", jewel: "piece of jewelry" };
  function feedback(sc, themeId) {
    const th = TH[themeId], tag = th.tags[0], miss = sc.missing[0] ? LAYER_WORD[sc.missing[0]] : "accessory";
    const kitty = sc.stars[0] === 3 ? "Purr-fect " + th.name + " look! Every piece fits the theme." : sc.stars[0] === 2 ? "So " + th.name + "! One more " + tag + " " + miss + " would make it shine even brighter." : "I love your bold style! Try a " + tag + " " + miss + " to make it extra " + th.name + ".";
    const mochi = sc.stars[1] === 3 ? (sc.complete ? "A complete look, top to toe! That's the Complete Look bonus!" : "So many lovely layers. Such a polished outfit!") : sc.stars[1] === 2 ? "Great outfit! Adding a " + miss + " would complete it." : "Cute start! Layer on shoes, a jacket or accessories next time.";
    const bunny = sc.stars[2] === 3 ? "Those details are dazzling: accessories, makeup and that pose!" : sc.stars[2] === 2 ? "Sweet details! A matching accessory or a fun pose is the cherry on top." : "Your smile shines! Try a pose or a little blush for extra charm.";
    return [kitty, mochi, bunny];
  }
  const RIVALS = { winter: "Ivy", princess: "Rosie", sporty: "Jazzy", pajama: "Coco", space: "Nova", sea: "Marina", garden: "Daisy", holiday: "Holly" };
  function opponentLook(themeId, seed) {
    const th = TH[themeId], R = rng(hashStr(themeId) + seed * 7919), tags = new Set(th.tags), look = { skin: (seed + 3) % SKINS.length, blush: "rosy", lip: "peach", shadow: R() < 0.5 ? "lavender" : "none", pose: ["wave", "twirl", "hips", "peace", "curtsy"][Math.floor(R() * 5)] };
    for (const L of ["dress", "outer", "legs", "shoes", "head", "bag", "jewel", "hair"]) {
      const pool = ITEMS.filter((it) => it.L === L && it.t.some((x) => tags.has(x)));
      look[L] = pool.length && (L === "dress" || L === "shoes" || L === "hair" || R() < 0.75) ? pool[Math.floor(R() * pool.length)].id : (L === "hair" ? "h_waves" : L === "shoes" ? "sh_mary" : L === "dress" ? "d_tutu" : null);
    }
    const hc = ["hc_honey", "hc_espresso", "hc_auburn", "hc_straw", "hc_lilac", "hc_rose"]; look.hairColor = hc[Math.floor(R() * hc.length)];
    return look;
  }

  // ------------------------------------------------------------------ saved state (this app's own prefix only)
  function sanitizeLook(l) {
    const out = Object.assign({}, DEFAULT_LOOK), ok = (id, layer) => id && IT[id] && IT[id].L === layer;
    if (!l || typeof l !== "object") return out;
    for (const k of ["dress", "outer", "legs", "shoes", "head", "bag", "jewel"]) out[k] = l[k] === null ? null : ok(l[k], k) ? l[k] : out[k];
    if (ok(l.hair, "hair")) out.hair = l.hair; if (ok(l.hairColor, "hairColor")) out.hairColor = l.hairColor;
    out.skin = clamp(l.skin | 0, 0, SKINS.length - 1);
    for (const k of ["blush", "lip", "shadow"]) if (MAKEUP[k].some((m) => m[0] === l[k])) out[k] = l[k];
    if (POSE_DEF[l.pose]) out.pose = l.pose;
    out.custom = l.custom && l.custom.d ? { d: cleanDesign(l.custom.d) } : null;
    return out;
  }
  function load() {
    const s = { v: 1, stars: 0, earned: 0, shows: 0, unlocked: [], theme: "winter", timerOn: false, look: Object.assign({}, DEFAULT_LOOK), closet: new Array(CLOSET_SLOTS).fill(null), coverBd: "runway", last: null };
    let v = null; try { v = JSON.parse(localStorage.getItem(SAVE_KEY) || "null"); } catch (e) {}
    if (v && typeof v === "object") {
      s.stars = Math.max(0, v.stars | 0); s.earned = Math.max(0, v.earned | 0); s.shows = Math.max(0, v.shows | 0);
      if (Array.isArray(v.unlocked)) s.unlocked = v.unlocked.filter((id) => IT[id]);
      if (TH[v.theme]) s.theme = v.theme; s.timerOn = !!v.timerOn; s.look = sanitizeLook(v.look);
      if (Array.isArray(v.closet)) for (let i = 0; i < CLOSET_SLOTS; i++) { const e = v.closet[i]; s.closet[i] = e && e.look ? { name: String(e.name || "My Look").slice(0, 26), look: sanitizeLook(e.look), theme: TH[e.theme] ? e.theme : "winter", stars: clamp(e.stars | 0, 0, 9), bd: IT["bd_" + e.bd] ? e.bd : "runway", issue: e.issue | 0 } : null; }
      if (IT["bd_" + v.coverBd]) s.coverBd = v.coverBd;
      if (v.last && typeof v.last === "object") s.last = { theme: TH[v.last.theme] ? v.last.theme : "winter", stars: Array.isArray(v.last.stars) ? v.last.stars.slice(0, 3).map((n) => clamp(n | 0, 1, 3)) : [1, 1, 1] };
    }
    return s;
  }
  let st = load();
  function save() { try { localStorage.setItem(SAVE_KEY, JSON.stringify(st)); } catch (e) {} }
  const isUnlocked = (id) => !!IT[id] && (IT[id].cost === 0 || st.unlocked.indexOf(id) >= 0);
  function unlock(id) { const it = IT[id]; if (!it || isUnlocked(id)) return true; if (st.stars < it.cost) return false; st.stars -= it.cost; st.unlocked.push(id); save(); chime([784, 988, 1319]); return true; }

  // ------------------------------------------------------------------ tiny DOM + sound helpers
  const $ = (id) => document.getElementById(id);
  const el = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; };
  const btn = (cls, txt, label) => { const b = el("button", cls, txt); b.type = "button"; if (label) b.setAttribute("aria-label", label); return b; };
  const SVG = {
    star: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.6l2.9 5.9 6.5.9-4.7 4.6 1.1 6.5L12 17.4l-5.8 3.1 1.1-6.5L2.6 9.4l6.5-.9z" fill="currentColor"/></svg>',
    close: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" fill="none"/></svg>',
    lock: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="11" width="14" height="9" rx="2.4" fill="currentColor"/><path d="M8 11V8a4 4 0 0 1 8 0v3" stroke="currentColor" stroke-width="2.2" fill="none"/></svg>',
    crown: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 18l1.6-10 4.7 4.2L12 5l2.7 7.2 4.7-4.2L21 18z" fill="currentColor"/><rect x="3" y="18.6" width="18" height="2.6" rx="1.2" fill="currentColor"/></svg>',
    hanger: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 6a2 2 0 1 1 2 2c0 1.2-2 1.8-2 3l-8 5.2A1.5 1.5 0 0 0 4.8 19h14.4a1.5 1.5 0 0 0 .8-2.8L12 11" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    book: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v15H6.5A2.5 2.5 0 0 0 4 20.5zM4 20.5A2.5 2.5 0 0 0 6.5 23H20" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/></svg>',
    gem: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 3h12l4 6-10 12L2 9z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><path d="M2 9h20M9 3l3 18 3-18" fill="none" stroke="currentColor" stroke-width="1.6"/></svg>',
    check: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    timer: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="13" r="8" fill="none" stroke="currentColor" stroke-width="2"/><path d="M12 13V9M9 2h6" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>'
  };
  const icon = (name, cls) => { const s = el("span", "fs-icon" + (cls ? " " + cls : "")); s.innerHTML = SVG[name]; return s; };
  function starsRow(n, of) { const w = el("span", "fs-starsrow"); for (let i = 0; i < (of || 3); i++) w.appendChild(icon("star", i < n ? "on" : "off")); w.setAttribute("aria-label", n + " of " + (of || 3) + " stars"); return w; }
  function chime(notes) {
    try {
      const sq = CFG.soundHook ? window[CFG.soundHook] : null, S = sq && sq.sound;
      if (S && S.enabled) { S.init(); const ac = S.ac; if (!ac || !S.master) return; const t0 = ac.currentTime; notes.forEach((f, i) => { const o = ac.createOscillator(), g = ac.createGain(), tt = t0 + i * 0.1; o.type = "sine"; o.frequency.setValueAtTime(f, tt); g.gain.setValueAtTime(0.001, tt); g.gain.exponentialRampToValueAtTime(0.12, tt + 0.015); g.gain.exponentialRampToValueAtTime(0.001, tt + 0.32); o.connect(g); g.connect(S.master); o.start(tt); o.stop(tt + 0.34); }); return; }
      if (window.LTDAudio && typeof window.LTDAudio.chime === "function") window.LTDAudio.chime(notes[0]);
    } catch (e) {}
  }
  let toastT = 0;
  function toast(msg) { const t = $("fsToast"); if (!t) return; t.textContent = msg; t.hidden = false; t.classList.add("on"); clearTimeout(toastT); toastT = setTimeout(() => { t.classList.remove("on"); t.hidden = true; }, 2200); }
  function prep(cv) {
    const r = cv.getBoundingClientRect(), dpr = Math.min(3, Math.max(1, window.devicePixelRatio || 1)), W = Math.max(10, r.width), H = Math.max(10, r.height);
    const pw = Math.round(W * dpr), ph = Math.round(H * dpr); if (cv.width !== pw || cv.height !== ph) { cv.width = pw; cv.height = ph; }
    const c = cv.getContext("2d"); c.setTransform(dpr, 0, 0, dpr, 0, 0); c.clearRect(0, 0, W, H); return { c, W, H, dpr };
  }
  const QA = { renders: 0, baseOK: 0, lastLog: [] };
  function doll(c, look, o) { const log = renderDoll(c, look, o); QA.renders++; QA.lastLog = log; const need = ["baseTee", "baseLeggings", "baseLeggings:L", "baseLeggings:R", "baseTeeSleeve:L", "baseTeeSleeve:R"]; if (need.every((k) => log.indexOf(k) >= 0)) QA.baseOK++; return log; }
  function thumb(cv, look, focus, bg) {
    const { c, W, H } = prep(cv);
    const g = c.createRadialGradient(W / 2, H * 0.42, 2, W / 2, H / 2, Math.max(W, H) * 0.75); g.addColorStop(0, bg ? bg[0] : "#ffffff"); g.addColorStop(1, bg ? bg[1] : "#ffe6f2"); c.fillStyle = g; c.fillRect(0, 0, W, H);
    const f = fit(W, H, FOCUS[focus] || FOCUS.full, 0.04); doll(c, look, { x: f.x, y: f.y, s: f.s, t: 0, shadow: focus === "full" || focus === "feet" });
  }

  // ------------------------------------------------------------------ build the overlay
  let root = null, tab = "boutique", layer = "dress", rafId = 0, lastFrame = 0, timerLeft = TIMER_SECS, timerId = 0, timeUpShown = false, show = null, lbView = -1, renaming = -1, delArm = -1;
  const TABS = [["boutique", "Boutique", "hanger"], ["runway", "Runway", "star"], ["collections", "Collections", "gem"], ["lookbook", "Lookbook", "book"]];
  function build() {
    if (root) return;
    root = el("div", "fs-root"); root.id = "fsRoot"; root.hidden = true; root.setAttribute("role", "dialog"); root.setAttribute("aria-modal", "true"); root.setAttribute("aria-label", "Fashion Star");
    const head = el("header", "fs-head");
    const close = btn("fs-ic", null, "Close Fashion Star"); close.id = "fsClose"; close.appendChild(icon("close")); close.addEventListener("click", closeFS);
    const brand = el("div", "fs-brand"); const logo = el("div", "fs-logo"); logo.appendChild(icon("crown")); const bt = el("div", "fs-brandtxt"); bt.appendChild(el("h2", "fs-title", "Fashion Star")); bt.appendChild(el("p", "fs-sub", CFG.brandTitle + " Runway")); brand.append(logo, bt);
    const bal = el("div", "fs-bal"); bal.id = "fsStarBal"; bal.setAttribute("aria-live", "polite"); bal.appendChild(icon("star")); const bn = el("b", null, "0"); bn.id = "fsStarNum"; bal.appendChild(bn);
    head.append(close, brand, bal);
    const nav = el("nav", "fs-tabs"); nav.setAttribute("role", "tablist");
    for (const [id, name, ic] of TABS) { const b = btn("fs-tab", null); b.dataset.tab = id; b.setAttribute("role", "tab"); b.appendChild(icon(ic)); b.appendChild(el("span", null, name)); b.addEventListener("click", () => setTab(id)); nav.appendChild(b); }
    const main = el("div", "fs-main");
    // Boutique
    const vb = el("section", "fs-view"); vb.id = "fsViewBoutique";
    const th = el("div", "fs-theme"); th.id = "fsTheme";
    const tTop = el("div", "fs-theme-top"); const tb = el("div", "fs-theme-badge"); tb.appendChild(icon("star")); const tt = el("div", "fs-theme-txt"); tt.appendChild(el("div", "fs-kicker", "Theme Challenge")); const tn = el("h3", "fs-theme-name"); tn.id = "fsThemeName"; tt.appendChild(tn); const tp = el("p", "fs-theme-prompt"); tp.id = "fsThemePrompt"; tt.appendChild(tp); tTop.append(tb, tt);
    const tags = el("div", "fs-tags"); tags.id = "fsThemeTags";
    const pick = el("div", "fs-theme-pick"); pick.id = "fsThemePick"; pick.setAttribute("role", "radiogroup"); pick.setAttribute("aria-label", "Pick a theme");
    for (const T of THEMES) { const b = btn("fs-chip", T.name); b.dataset.theme = T.id; b.setAttribute("role", "radio"); b.addEventListener("click", () => setTheme(T.id)); pick.appendChild(b); }
    const trow = el("div", "fs-timer-row"); const sw = btn("fs-switch", null, "Relaxed timer"); sw.id = "fsTimerToggle"; sw.setAttribute("role", "switch"); sw.appendChild(el("span", "fs-knob")); sw.addEventListener("click", () => setTimer(!st.timerOn));
    const tl = el("span", "fs-timer-lbl", "Relaxed timer"); const tv = el("span", "fs-timer"); tv.id = "fsTimer"; tv.prepend(icon("timer")); tv.appendChild(el("b")); trow.append(sw, tl, tv);
    th.append(tTop, tags, pick, trow);
    const studio = el("div", "fs-studio");
    const sw2 = el("div", "fs-stage-wrap"); const scv = el("canvas", "fs-stage"); scv.id = "fsStage"; scv.setAttribute("role", "img"); scv.setAttribute("aria-label", "Your fashion doll in the boutique"); const note = el("div", "fs-stage-note"); note.id = "fsStageNote"; sw2.append(scv, note);
    const panel = el("div", "fs-panel"); const lay = el("div", "fs-layers"); lay.id = "fsLayers"; lay.setAttribute("role", "tablist");
    for (const L of LAYERS) { const b = btn("fs-layer", L.short); b.dataset.layer = L.id; b.title = L.name; b.addEventListener("click", () => { layer = L.id; renderItems(); }); lay.appendChild(b); }
    const items = el("div", "fs-items"); items.id = "fsItems"; panel.append(lay, items);
    studio.append(sw2, panel);
    const acts = el("div", "fs-actions"); const walk = btn("fs-cta", null); walk.id = "fsWalk"; walk.appendChild(icon("star")); walk.appendChild(el("span", null, "Walk the Runway")); walk.addEventListener("click", () => startShow({})); acts.appendChild(walk);
    vb.append(th, studio, acts);
    // Runway
    const vr = el("section", "fs-view"); vr.id = "fsViewRunway"; const rw = el("div", "fs-run-wrap"); const rcv = el("canvas", "fs-run"); rcv.id = "fsRun"; rcv.setAttribute("role", "img"); rcv.setAttribute("aria-label", "Runway show with judges Kitty, Mochi and Bunny"); rw.appendChild(rcv); const res = el("div", "fs-results"); res.id = "fsResults"; res.hidden = true; const empty = el("div", "fs-empty", "Style a look in the Boutique, then tap Walk the Runway!"); empty.id = "fsRunEmpty"; vr.append(empty, rw, res);
    // Collections
    const vc = el("section", "fs-view"); vc.id = "fsViewCollections"; const ch = el("div", "fs-col-head"); ch.id = "fsColHead"; const cg = el("div", "fs-col"); cg.id = "fsColGrid"; vc.append(ch, cg);
    // Lookbook
    const vl = el("section", "fs-view"); vl.id = "fsViewLookbook"; const lb = el("div", "fs-lb"); const cw = el("div", "fs-cover-wrap"); const ccv = el("canvas", "fs-cover"); ccv.id = "fsCover"; ccv.setAttribute("role", "img"); ccv.setAttribute("aria-label", "Magazine cover of your look"); cw.appendChild(ccv);
    const ctl = el("div", "fs-lb-ctl"); ctl.id = "fsLbCtl"; lb.append(cw, ctl);
    const clh = el("div", "fs-closet-head"); clh.id = "fsClosetHead"; const cl = el("div", "fs-closet"); cl.id = "fsCloset"; vl.append(lb, clh, cl);
    main.append(vb, vr, vc, vl);
    const toastEl = el("div", "fs-toast"); toastEl.id = "fsToast"; toastEl.hidden = true; toastEl.setAttribute("role", "status");
    const modal = el("div", "fs-modal"); modal.id = "fsTimeUp"; modal.hidden = true; const card = el("div", "fs-modal-card"); card.setAttribute("role", "alertdialog"); card.setAttribute("aria-label", "Time to shine"); card.appendChild(icon("star", "big")); card.appendChild(el("h3", null, "Time to shine!")); card.appendChild(el("p", null, "Your look is ready for the runway. Wonderful styling!"));
    const mrow = el("div", "fs-modal-row"); const m1 = btn("fs-cta", "Walk the Runway"); m1.id = "fsTimeUpWalk"; m1.addEventListener("click", () => { modal.hidden = true; startShow({}); }); const m2 = btn("fs-btn", "Keep Styling"); m2.id = "fsTimeUpKeep"; m2.addEventListener("click", () => { modal.hidden = true; setTimer(false); }); mrow.append(m1, m2); card.appendChild(mrow); modal.appendChild(card);
    root.append(head, nav, main, toastEl, modal);
    document.body.appendChild(root);
    document.addEventListener("keydown", (e) => { if (e.key === "Escape" && root && !root.hidden) closeFS(); });
    window.addEventListener("resize", () => { if (root && !root.hidden) refresh(); });
  }
  function updBal() { const n = $("fsStarNum"); if (n) n.textContent = String(st.stars); }
  function refresh() { updBal(); renderTheme(); if (tab === "boutique") renderItems(); if (tab === "collections") renderCollections(); if (tab === "lookbook") renderLookbook(); if (tab === "runway") renderRunwayIdle(); }
  function setTab(id) {
    tab = id; for (const b of root.querySelectorAll(".fs-tab")) { const on = b.dataset.tab === id; b.classList.toggle("on", on); b.setAttribute("aria-selected", on ? "true" : "false"); }
    for (const [vid, sid] of [["boutique", "fsViewBoutique"], ["runway", "fsViewRunway"], ["collections", "fsViewCollections"], ["lookbook", "fsViewLookbook"]]) $(sid).hidden = vid !== id;
    refresh(); loop();
  }

  // ------------------------------------------------------------------ theme + timer
  function renderTheme() {
    const T = TH[st.theme], box = $("fsTheme"); box.dataset.theme = T.id;
    $("fsThemeName").textContent = T.name; $("fsThemePrompt").textContent = T.prompt;
    const tags = $("fsThemeTags"); tags.textContent = ""; for (const g of T.tags) tags.appendChild(el("span", "fs-tag", "#" + g));
    for (const b of root.querySelectorAll("#fsThemePick .fs-chip")) { const on = b.dataset.theme === T.id; b.classList.toggle("on", on); b.setAttribute("aria-checked", on ? "true" : "false"); }
    const sw = $("fsTimerToggle"); sw.setAttribute("aria-checked", st.timerOn ? "true" : "false"); sw.classList.toggle("on", st.timerOn);
    const tv = $("fsTimer"); tv.querySelector("b").textContent = st.timerOn ? Math.floor(timerLeft / 60) + ":" + String(timerLeft % 60).padStart(2, "0") : "Untimed creative mode"; tv.classList.toggle("live", st.timerOn);
  }
  function setTheme(id) { if (!TH[id]) return; st.theme = id; save(); timerLeft = TIMER_SECS; timeUpShown = false; renderTheme(); renderItems(); }
  function setTimer(on) { st.timerOn = !!on; timerLeft = TIMER_SECS; timeUpShown = false; save(); renderTheme(); runTimer(); }
  function runTimer() {
    clearInterval(timerId); timerId = 0;
    if (!st.timerOn || !root || root.hidden) return;
    timerId = setInterval(() => {
      if (!root || root.hidden || tab !== "boutique" || !st.timerOn) return;
      timerLeft = Math.max(0, timerLeft - 1); renderTheme();
      if (timerLeft === 0 && !timeUpShown) { timeUpShown = true; $("fsTimeUp").hidden = false; chime([659, 784, 988]); }
    }, 1000);
  }
  function timeUpNow() { timerLeft = 0; timeUpShown = true; renderTheme(); $("fsTimeUp").hidden = false; }

  // ------------------------------------------------------------------ boutique items
  const OPTIONAL = { dress: 1, outer: 1, legs: 1, head: 1, bag: 1, jewel: 1, shoes: 1 };
  function equip(L, id) {
    if (L === "custom") return;
    if (id && !isUnlocked(id)) { const it = IT[id]; if (st.stars >= it.cost) { unlock(id); toast("Unlocked " + it.n + "!"); } else { toast("Earn " + (it.cost - st.stars) + " more stars on the runway to unlock " + it.n + "!"); return; } }
    if (L === "hairColor") st.look.hairColor = id; else if (L === "pose") st.look.pose = IT[id] ? IT[id].k : id; else st.look[L] = id;
    if (st.look.custom && id) { const k = cuKind(st.look.custom.d.item); if ((L === "dress" && (k === "top" || k === "dress" || k === "skirt")) || (L === "shoes" && k === "shoes") || (L === "head" && k === "hat")) st.look.custom = null; }
    save(); updBal(); renderItems(); chime([880]);
  }
  function itemCard(it, on, onClick, focus, lookOverride) {
    const b = btn("fs-item" + (on ? " on" : "") + (it && !isUnlocked(it.id) ? " locked" : ""));
    if (it) b.dataset.id = it.id;
    const cv = el("canvas", "fs-thumb"); b.appendChild(cv);
    b.appendChild(el("span", "fs-item-name", it ? it.n : "None"));
    if (on) b.appendChild(icon("check", "fs-on"));
    if (it && !isUnlocked(it.id)) { const lk = el("span", "fs-lock"); lk.appendChild(icon("lock")); lk.appendChild(el("b", null, String(it.cost))); lk.appendChild(icon("star")); b.appendChild(lk); }
    b.setAttribute("aria-pressed", on ? "true" : "false");
    b.addEventListener("click", onClick);
    requestAnimationFrame(() => thumb(cv, lookOverride, focus));
    return b;
  }
  function renderItems() {
    const box = $("fsItems"); if (!box) return; box.textContent = "";
    for (const b of root.querySelectorAll(".fs-layer")) b.classList.toggle("on", b.dataset.layer === layer);
    const look = st.look, L = LAYERS.find((x) => x.id === layer), T = TH[st.theme], tags = new Set(T.tags);
    const grid = el("div", "fs-grid"); box.appendChild(el("h4", "fs-sec", L.name));
    if (layer === "makeup") {
      box.removeChild(box.lastChild);
      for (const [kind, title] of [["blush", "Soft Blush"], ["lip", "Lip Tint"], ["shadow", "Pastel Eyeshadow"]]) {
        box.appendChild(el("h4", "fs-sec", title)); const row = el("div", "fs-chips");
        for (const [id, name, col] of MAKEUP[kind]) { const b = btn("fs-chip fs-mk" + (look[kind] === id ? " on" : ""), null); b.dataset.mk = kind + ":" + id; const sw = el("span", "fs-sw" + (col ? "" : " none")); if (col) sw.style.background = col; b.append(sw, el("span", null, name)); b.setAttribute("aria-pressed", look[kind] === id ? "true" : "false"); b.addEventListener("click", () => setMakeup(kind, id)); row.appendChild(b); }
        box.appendChild(row);
      }
      box.appendChild(el("p", "fs-hint", "Gentle, sweet shades only. Tap None to go natural."));
      renderNote(); return;
    }
    if (layer === "pose") {
      for (const pid of POSE_IDS) { const it = IT["p_" + pid]; grid.appendChild(itemCard(it, look.pose === pid, () => equip("pose", it.id), "full", Object.assign({}, look, { pose: pid }))); }
      box.appendChild(grid); renderNote(); return;
    }
    if (layer === "custom") {
      const ds = readDesigns();
      if (!ds.length) { box.appendChild(el("p", "fs-empty", "Design an outfit in Clothing Maker and save it to your closet. It will appear here, ready to wear on the runway!")); renderNote(); return; }
      const cur = look.custom && look.custom.d;
      ds.forEach((D, i) => {
        const on = !!cur && JSON.stringify(cur) === JSON.stringify(D.d);
        const fake = { id: "cu_" + i, n: D.d.name + " (" + CU_NAMES[D.d.item] + ")", cost: 0 };
        const k = cuKind(D.d.item), focus = k === "shoes" ? "feet" : k === "hat" ? "head" : "dress";
        const card = itemCard(fake, on, () => wearDesign(i), focus, Object.assign({}, look, { custom: { d: D.d } })); card.dataset.design = String(i); card.classList.add("fs-design"); grid.appendChild(card);
      });
      if (cur) { const off = btn("fs-btn fs-wide", "Take off my design"); off.id = "fsDesignOff"; off.addEventListener("click", () => { st.look.custom = null; save(); renderItems(); }); box.appendChild(grid); box.appendChild(off); } else box.appendChild(grid);
      renderNote(); return;
    }
    if (layer === "hair") {
      for (const it of ITEMS.filter((x) => x.L === "hair")) grid.appendChild(itemCard(it, look.hair === it.id, () => equip("hair", it.id), "head", Object.assign({}, look, { hair: it.id, head: null })));
      box.appendChild(grid); box.appendChild(el("h4", "fs-sec", "Hair Color")); const hc = el("div", "fs-chips");
      for (const it of ITEMS.filter((x) => x.L === "hairColor")) { const b = btn("fs-chip fs-hc" + (look.hairColor === it.id ? " on" : "") + (isUnlocked(it.id) ? "" : " locked"), null); b.dataset.id = it.id; const sw = el("span", "fs-sw"); sw.style.background = it.c[0]; b.append(sw, el("span", null, it.n)); if (!isUnlocked(it.id)) { b.appendChild(icon("lock")); b.appendChild(el("b", null, String(it.cost))); } b.addEventListener("click", () => equip("hairColor", it.id)); hc.appendChild(b); }
      box.appendChild(hc); box.appendChild(el("h4", "fs-sec", "Skin Tone")); const sk = el("div", "fs-chips");
      SKINS.forEach((col, i) => { const b = btn("fs-chip fs-skin" + (look.skin === i ? " on" : ""), null, "Skin tone " + (i + 1)); const sw = el("span", "fs-sw"); sw.style.background = col; b.appendChild(sw); b.addEventListener("click", () => { st.look.skin = i; save(); renderItems(); }); sk.appendChild(b); });
      box.appendChild(sk); renderNote(); return;
    }
    if (OPTIONAL[layer]) grid.appendChild(itemCard(null, !look[layer], () => equip(layer, null), L.focus, Object.assign({}, look, { [layer]: null })));
    const list = ITEMS.filter((x) => x.L === layer).sort((a, b) => (b.t.some((g) => tags.has(g)) ? 1 : 0) - (a.t.some((g) => tags.has(g)) ? 1 : 0));
    for (const it of list) { const card = itemCard(it, look[layer] === it.id, () => equip(layer, it.id), L.focus, Object.assign({}, look, { [layer]: it.id }, layer === "dress" || layer === "outer" ? { custom: null } : {})); if (it.t.some((g) => tags.has(g))) { card.classList.add("match"); card.appendChild(el("span", "fs-match", T.name)); } grid.appendChild(card); }
    box.appendChild(grid); renderNote();
  }
  function renderNote() { const sc = scoreLook(st.look, st.theme), n = $("fsStageNote"); if (!n) return; n.textContent = ""; n.appendChild(el("span", null, "Theme pieces: " + sc.M)); n.appendChild(el("span", null, "Layers: " + sc.filled + "/7")); if (sc.complete) n.appendChild(el("span", "fs-good", "Complete look!")); }
  function setMakeup(kind, id) { if (!MAKEUP[kind] || !MAKEUP[kind].some((m) => m[0] === id)) return; st.look[kind] = id; save(); renderItems(); chime([988]); }
  function wearDesign(i) { const ds = readDesigns(), D = ds[i]; if (!D) return false; st.look.custom = { d: JSON.parse(JSON.stringify(D.d)) }; save(); renderItems(); toast("Wearing your own design: " + D.d.name + "!"); chime([784, 1047]); return true; }

  // ------------------------------------------------------------------ render loop (about 30 fps, paused when closed)
  function loop() { if (!rafId) rafId = requestAnimationFrame(frame); }
  function frame(now) {
    rafId = 0; if (!root || root.hidden) return;
    if (now - lastFrame >= 32 || !lastFrame) { lastFrame = now; const t = calm() ? 0 : now / 1000; if (tab === "boutique") drawStage(t); else if (tab === "runway" && show) drawRunway(now); }
    if (tab === "boutique" || (tab === "runway" && show && !show.settled)) loop();
  }
  function drawStage(t) {
    const cv = $("fsStage"); if (!cv) return; const { c, W, H, dpr } = prep(cv);
    drawBackdrop(c, "boutique", W, H, t, dpr);
    const f = fit(W, H, layer === "makeup" ? FOCUS.face : layer === "hair" || layer === "head" ? FOCUS.head : FOCUS.full, layer === "makeup" ? 0.02 : 0.05);
    doll(c, st.look, { x: f.x, y: f.y, s: f.s, t, shadow: true });
  }

  // ------------------------------------------------------------------ runway show
  // Friendly rival: always lands within one star of the player so every show feels close and kind.
  function balanceOpp(osc, sc) {
    const s = osc.stars.slice(), lo = Math.max(3, sc.total - 1), hi = Math.min(9, sc.total + 1);
    let t = s.reduce((a, b) => a + b, 0), i = 0;
    while (t > hi && i < 12) { const j = s.indexOf(Math.max(...s)); if (s[j] > 1) { s[j]--; t--; } i++; }
    while (t < lo && i < 24) { const j = s.indexOf(Math.min(...s)); if (s[j] < 3) { s[j]++; t++; } i++; }
    return Object.assign({}, osc, { stars: s, total: t });
  }
  function startShow(o) {
    o = o || {};
    const look = JSON.parse(JSON.stringify(st.look)), sc = scoreLook(look, st.theme), opp = opponentLook(st.theme, st.shows + 1), osc = balanceOpp(scoreLook(opp, st.theme), sc);
    const bdPref = TH[st.theme].bd, bd = isUnlocked("bd_" + bdPref) ? bdPref : "runway";
    show = { t0: performance.now(), instant: !!o.instant || calm(), look, sc, opp, osc, theme: st.theme, bd, lines: feedback(sc, st.theme), rival: RIVALS[st.theme], done: false, settled: false };
    st.stars += sc.total; st.earned += sc.total; st.shows += 1; st.last = { theme: st.theme, stars: sc.stars.slice() }; save();
    timerLeft = TIMER_SECS; timeUpShown = false; $("fsTimeUp").hidden = true;
    $("fsResults").hidden = true; setTab("runway");
    if (show.instant) { drawRunway(performance.now()); }
    return { stars: sc.stars.slice(), total: sc.total, opp: osc.stars.slice(), oppTotal: osc.total, rival: show.rival, bd };
  }
  function renderRunwayIdle() { $("fsRunEmpty").hidden = !!show; root.querySelector(".fs-run-wrap").hidden = !show; if (show) { drawRunway(performance.now()); if (show.done) showResults(); } }
  function drawRunway(now) {
    const cv = $("fsRun"); if (!cv || !show) return; const { c, W, H, dpr } = prep(cv); const S = show;
    let t = (now - S.t0) / 1000; if (S.instant) t = 99;
    const tt = calm() ? 0 : now / 1000;
    drawBackdrop(c, S.bd, W, H, tt, dpr);
    if (S.bd === "runway") { c.save(); c.fillStyle = "#ffffff"; c.textAlign = "center"; c.textBaseline = "middle"; c.font = "800 " + Math.round(W * 0.058) + "px Georgia, 'Times New Roman', serif"; c.shadowColor = "rgba(255,120,200,0.9)"; c.shadowBlur = W * 0.02; c.fillText("FASHION STAR", W / 2, H * 0.152); c.restore(); }
    const T = TH[S.theme], hz = H * 0.48, footY = H * 0.71, sF = (H * 0.5) / 430;
    const bw = Math.min(W * 0.7, 300), bh = H * 0.055, bx = W / 2 - bw / 2, by = H * 0.018; const bp = new Path2D(); bp.roundRect(bx, by, bw, bh, bh / 2); const bg = c.createLinearGradient(bx, 0, bx + bw, 0); bg.addColorStop(0, T.pal2); bg.addColorStop(1, sh(T.pal2, 0.25)); c.fillStyle = bg; c.fill(bp); c.strokeStyle = "rgba(255,255,255,0.8)"; c.lineWidth = 1.5; c.stroke(bp);
    c.fillStyle = "#ffffff"; c.textAlign = "center"; c.textBaseline = "middle"; c.font = "800 " + Math.round(bh * 0.5) + "px -apple-system, 'Segoe UI', Roboto, Arial, sans-serif"; c.fillText(T.name + " Runway Show", W / 2, by + bh / 2 + 1);
    let px = W / 2, py = footY, ps = sF, walk = null;
    if (t < 3) { const z = ease(t / 3); py = lerp(hz + H * 0.04, footY, z); ps = sF * lerp(0.5, 1, z); walk = t * 6.4; }
    if (t > 4) px = lerp(W / 2, W * 0.31, ease((t - 4) / 1.2));
    const drawP = () => doll(c, S.look, { x: px, y: py, s: ps, t: tt, walk, pose: walk == null ? (S.look.pose === "relaxed" ? "wave" : S.look.pose) : null });
    if (t > 4) {
      const z = clamp((t - 4) / 2.4, 0, 1), ox = W * 0.71, oy = lerp(hz + H * 0.04, footY - H * 0.01, ease(z)), os = sF * lerp(0.45, 0.88, ease(z));
      drawP(); renderDoll(c, S.opp, { x: ox, y: oy, s: os, t: tt + 1.3, walk: z < 1 ? (t - 4) * 6.4 : null });
      const pLY = py - 405 * ps - 30, oLY = oy - 405 * os - 30;
      if (t > 6.5) { tagLabel(c, px, pLY, "You", T.pal2); tagLabel(c, ox, oLY, S.rival + " (Model Pal)", "#6a4bd6"); }
      if (t > 8.4) { const r = H * 0.02; for (let i = 0; i < 3; i++) { const p = starP(ox - r * 2.4 + i * r * 2.4, oLY - r * 1.3, r, 0.46); c.fillStyle = i < Math.round(S.osc.total / 3) ? "#ffd86b" : "rgba(255,255,255,0.5)"; c.fill(p); c.strokeStyle = "#c27a1f"; c.lineWidth = 1; c.stroke(p); } }
    } else drawP();
    const raise = [0, 1, 2].map((i) => clamp((t - (6.6 + i * 0.6)) / 0.45, 0, 1));
    drawJudges(c, 0, H * 0.735, W, H * 0.265, S.sc.stars, raise, tt);
    if (t >= 8.6 && !S.done) { S.done = true; showResults(); chime([784, 988, 1175, 1568]); }
    if (t >= 9.5) S.settled = true;
  }
  function tagLabel(c, x, y, text, col) { c.font = "800 13px -apple-system, 'Segoe UI', Roboto, Arial, sans-serif"; const w = c.measureText(text).width + 18, h = 22, p = new Path2D(); p.roundRect(x - w / 2, y, w, h, 11); c.fillStyle = "rgba(255,255,255,0.95)"; c.fill(p); c.strokeStyle = col; c.lineWidth = 2; c.stroke(p); c.fillStyle = col; c.textAlign = "center"; c.textBaseline = "middle"; c.fillText(text, x, y + h / 2 + 0.5); }
  function showResults() {
    const S = show, box = $("fsResults"); if (!S || !box) return; box.textContent = ""; box.hidden = false;
    const T = TH[S.theme];
    const top = el("div", "fs-res-top"); top.appendChild(el("h3", null, T.name + " Runway Results")); const tot = el("div", "fs-res-total"); tot.appendChild(icon("star")); tot.appendChild(el("b", null, "+" + S.sc.total)); tot.appendChild(el("span", null, "stars earned!")); top.appendChild(tot); box.appendChild(top);
    if (S.sc.complete) box.appendChild(el("div", "fs-bonus", "Complete Look bonus from Mochi!"));
    JUDGES.forEach((J, i) => { const row = el("div", "fs-judge fs-j-" + J.id); const av = el("span", "fs-jav", J.name[0]); const tx = el("div", "fs-jtxt"); const nm = el("div", "fs-jname"); nm.appendChild(el("b", null, J.name)); nm.appendChild(el("span", null, J.role)); nm.appendChild(starsRow(S.sc.stars[i])); tx.appendChild(nm); tx.appendChild(el("p", null, S.lines[i])); row.append(av, tx); box.appendChild(row); });
    const opp = el("div", "fs-opp"); opp.appendChild(el("b", null, S.rival + " walked the runway too!")); opp.appendChild(el("span", null, "Her " + T.name + " look earned " + S.osc.total + " stars. Both looks shine, and everyone gets a big cheer!")); box.appendChild(opp);
    const row = el("div", "fs-res-actions");
    const a1 = btn("fs-cta", "Style Again"); a1.id = "fsAgain"; a1.addEventListener("click", () => setTab("boutique"));
    const a2 = btn("fs-btn", "New Theme"); a2.id = "fsNewTheme"; a2.addEventListener("click", () => { const i = THEMES.findIndex((x) => x.id === st.theme); setTheme(THEMES[(i + 1) % THEMES.length].id); setTab("boutique"); });
    const a3 = btn("fs-btn", "Save to Lookbook"); a3.id = "fsSaveFromShow"; a3.addEventListener("click", () => { const i = saveLook(null, S.sc.total, S.theme, S.look); if (i >= 0) { lbView = i; setTab("lookbook"); } });
    const a4 = btn("fs-btn", "Collections"); a4.addEventListener("click", () => setTab("collections"));
    row.append(a1, a2, a3, a4); box.appendChild(row); updBal();
  }

  // ------------------------------------------------------------------ collections
  const COL_GROUPS = [["dress", "Dresses & Gowns", "dress"], ["outer", "Outerwear & Jackets", "outer"], ["legs", "Socks & Tights", "legs"], ["shoes", "Shoes", "feet"], ["hair", "Hairstyles", "head"], ["hairColor", "Hair Colors", "head"], ["head", "Hats & Headwear", "head"], ["bag", "Bags", "bag"], ["jewel", "Jewelry", "jewel"], ["backdrop", "Runway Backdrops", "bd"], ["pose", "Poses", "full"]];
  function renderCollections() {
    const head = $("fsColHead"), grid = $("fsColGrid"); head.textContent = ""; grid.textContent = "";
    const all = ITEMS.filter((x) => COL_GROUPS.some((g) => g[0] === x.L)), un = all.filter((x) => isUnlocked(x.id)).length;
    const bal = el("div", "fs-col-bal"); bal.appendChild(icon("star")); bal.appendChild(el("b", null, String(st.stars))); bal.appendChild(el("span", null, "stars to spend")); head.appendChild(bal);
    head.appendChild(el("p", null, "Unlocked " + un + " of " + all.length + ". Stars come only from runway shows. Every item is earned with runway stars."));
    const jobs = [];
    for (const [L, title, focus] of COL_GROUPS) {
      grid.appendChild(el("h4", "fs-sec", title)); const g = el("div", "fs-grid");
      for (const it of ITEMS.filter((x) => x.L === L)) {
        const card = el("div", "fs-ccard" + (isUnlocked(it.id) ? "" : " locked")); card.dataset.id = it.id;
        const cv = el("canvas", "fs-thumb"); card.appendChild(cv); card.appendChild(el("span", "fs-item-name", it.n));
        const worn = (L === "pose" && st.look.pose === it.k) || (L === "backdrop" && st.coverBd === it.k) || st.look[L] === it.id;
        let b;
        if (isUnlocked(it.id)) { b = btn("fs-btn fs-sm" + (worn ? " on" : ""), worn ? "In use" : L === "backdrop" ? "Use" : "Wear"); b.addEventListener("click", () => { if (L === "backdrop") { st.coverBd = it.k; save(); } else equip(L, it.id); renderCollections(); }); }
        else { const need = it.cost - st.stars; b = btn("fs-btn fs-sm fs-unlock", null); b.appendChild(icon("lock")); b.appendChild(el("span", null, need > 0 ? "Need " + need + " more" : "Unlock for " + it.cost)); b.disabled = need > 0; b.dataset.unlock = it.id; b.addEventListener("click", () => { if (unlock(it.id)) { toast("Unlocked " + it.n + "!"); if (L === "backdrop") st.coverBd = it.k; else equip(L, it.id); save(); updBal(); renderCollections(); } }); }
        card.appendChild(b); g.appendChild(card);
        jobs.push(() => { if (L === "backdrop") { const { c, W, H, dpr } = prep(cv); drawBackdrop(c, it.k, W, H, 0, dpr); } else if (L === "pose") thumb(cv, Object.assign({}, st.look, { pose: it.k }), "full"); else thumb(cv, Object.assign({}, st.look, L === "hairColor" ? { hairColor: it.id, head: null } : L === "hair" ? { hair: it.id, head: null } : { [L]: it.id }, L === "dress" ? { custom: null } : {}), focus); });
      }
      grid.appendChild(g);
    }
    let i = 0; const step = () => { const end = Math.min(jobs.length, i + 10); for (; i < end; i++) jobs[i](); if (i < jobs.length) requestAnimationFrame(step); }; requestAnimationFrame(step);
  }

  // ------------------------------------------------------------------ lookbook + magazine cover (drawn on this device only)
  function saveLook(name, stars, theme, look) {
    const i = st.closet.findIndex((x) => !x); if (i < 0) { toast("Your closet is full! Delete a look to make room."); return -1; }
    const n = (name && String(name).trim()) || (TH[theme || st.theme].name + " Look " + (i + 1));
    st.closet[i] = { name: n.slice(0, 26), look: sanitizeLook(look || st.look), theme: theme || st.theme, stars: clamp((stars == null ? (st.last && st.last.theme === (theme || st.theme) ? st.last.stars.reduce((a, b) => a + b, 0) : 0) : stars) | 0, 0, 9), bd: st.coverBd, issue: st.shows + i + 1 };
    save(); toast("Saved \"" + st.closet[i].name + "\" to slot " + (i + 1) + "!"); chime([659, 880]); return i;
  }
  function renameLook(i, name) { const e = st.closet[i]; const n = String(name || "").trim().slice(0, 26); if (!e || !n) return false; e.name = n; save(); return true; }
  function deleteLook(i) { if (!st.closet[i]) return false; st.closet[i] = null; if (lbView === i) lbView = -1; save(); return true; }
  function loadLook(i) { const e = st.closet[i]; if (!e) return false; st.look = sanitizeLook(e.look); st.theme = e.theme; save(); return true; }
  function drawCover(cv, entry, opt) {
    const { c, W, H, dpr } = prep(cv), look = entry ? entry.look : st.look, theme = entry ? entry.theme : st.theme, T = TH[theme], bd = (opt && opt.bd) || (entry ? entry.bd : st.coverBd);
    drawBackdrop(c, isUnlocked("bd_" + bd) ? bd : "runway", W, H, 0, dpr);
    const vg = c.createLinearGradient(0, 0, 0, H); vg.addColorStop(0, "rgba(20,8,30,0.45)"); vg.addColorStop(0.25, "rgba(20,8,30,0)"); vg.addColorStop(0.7, "rgba(20,8,30,0)"); vg.addColorStop(1, "rgba(20,8,30,0.55)"); c.fillStyle = vg; c.fillRect(0, 0, W, H);
    const f = fit(W, H * 0.86, FOCUS.full, 0.02); doll(c, look, { x: f.x + W * 0.06, y: f.y + H * 0.12, s: f.s, t: 0.6, shadow: true });
    if (opt && opt.mini) { c.strokeStyle = "rgba(255,255,255,0.85)"; c.lineWidth = 2; c.strokeRect(1, 1, W - 2, H - 2); return; }
    c.textAlign = "center"; c.textBaseline = "alphabetic"; c.fillStyle = "#ffffff"; c.shadowColor = "rgba(40,10,60,0.6)"; c.shadowBlur = W * 0.02;
    c.font = "900 " + Math.round(W * 0.15) + "px Georgia, 'Times New Roman', serif"; c.fillText("FASHION", W / 2, H * 0.13); c.font = "italic 700 " + Math.round(W * 0.075) + "px Georgia, 'Times New Roman', serif"; c.fillStyle = sh(T.pal[0], 0.55); c.fillText("Star", W * 0.8, H * 0.175); c.shadowBlur = 0;
    const r = W * 0.1, cx = W * 0.85, cy = H * 0.29; const g = c.createRadialGradient(cx - r * 0.3, cy - r * 0.3, 2, cx, cy, r); g.addColorStop(0, "#fff3b0"); g.addColorStop(1, "#f2a93a"); c.fillStyle = g; c.fill(starP(cx, cy, r * 1.15, 0.78, 12)); c.fillStyle = "#5a2a0a"; c.font = "800 " + Math.round(r * 0.3) + "px -apple-system, 'Segoe UI', Roboto, Arial, sans-serif"; c.fillText("ISSUE", cx, cy - r * 0.18); c.font = "900 " + Math.round(r * 0.62) + "px Georgia, serif"; c.fillText(String((entry ? entry.issue : st.shows + 1) || 1).padStart(2, "0"), cx, cy + r * 0.42);
    c.textAlign = "left"; const lx = W * 0.06;
    c.fillStyle = sh(T.pal[0], 0.6); c.font = "800 " + Math.round(W * 0.038) + "px -apple-system, 'Segoe UI', Roboto, Arial, sans-serif"; c.fillText(T.name.toUpperCase() + " EDITION", lx, H * 0.24);
    c.fillStyle = "#ffffff"; c.shadowColor = "rgba(40,10,60,0.7)"; c.shadowBlur = 6;
    c.font = "italic 800 " + Math.round(W * 0.068) + "px Georgia, 'Times New Roman', serif"; const nm = entry ? entry.name : "My " + T.name + " Look"; wrapText(c, nm, lx, H * 0.79, W * 0.56, W * 0.075);
    c.font = "700 " + Math.round(W * 0.036) + "px -apple-system, 'Segoe UI', Roboto, Arial, sans-serif";
    const stars = entry ? entry.stars : st.last && st.last.theme === theme ? st.last.stars.reduce((a, b) => a + b, 0) : 0;
    c.fillText(stars ? stars + "/9 runway stars" : "Ready for the runway", lx, H * 0.885); c.fillText("Styled in " + CFG.brandTitle, lx, H * 0.935); c.shadowBlur = 0;
    c.strokeStyle = "rgba(255,255,255,0.9)"; c.lineWidth = 3; c.strokeRect(6, 6, W - 12, H - 12);
  }
  function wrapText(c, text, x, y, maxW, lh) { const words = String(text).split(" "); let line = "", yy = y; const lines = []; for (const w of words) { const test = line ? line + " " + w : w; if (c.measureText(test).width > maxW && line) { lines.push(line); line = w; } else line = test; } lines.push(line); lines.slice(0, 2).forEach((l, i) => c.fillText(l, x, yy + i * lh - (lines.length > 1 ? lh * 0.5 : 0))); }
  function renderLookbook() {
    const entry = lbView >= 0 ? st.closet[lbView] : null; if (lbView >= 0 && !entry) lbView = -1;
    requestAnimationFrame(() => drawCover($("fsCover"), entry));
    const ctl = $("fsLbCtl"); ctl.textContent = "";
    ctl.appendChild(el("h4", "fs-sec", entry ? "Viewing: " + entry.name : "Your current look"));
    ctl.appendChild(el("h4", "fs-sec fs-small", "Backdrop"));
    const bdr = el("div", "fs-chips"); for (const it of ITEMS.filter((x) => x.L === "backdrop")) { const on = (entry ? entry.bd : st.coverBd) === it.k, b = btn("fs-chip" + (on ? " on" : "") + (isUnlocked(it.id) ? "" : " locked"), it.n); b.dataset.bd = it.k; if (!isUnlocked(it.id)) b.appendChild(icon("lock")); b.addEventListener("click", () => { if (!isUnlocked(it.id)) { toast("Unlock the " + it.n + " backdrop in Collections!"); return; } if (entry) entry.bd = it.k; else st.coverBd = it.k; save(); renderLookbook(); }); bdr.appendChild(b); } ctl.appendChild(bdr);
    ctl.appendChild(el("h4", "fs-sec fs-small", "Pose"));
    const pr = el("div", "fs-chips"); for (const pid of POSE_IDS) { const it = IT["p_" + pid], lk = entry ? entry.look : st.look, on = lk.pose === pid, b = btn("fs-chip" + (on ? " on" : "") + (isUnlocked(it.id) ? "" : " locked"), it.n); b.dataset.pose = pid; if (!isUnlocked(it.id)) b.appendChild(icon("lock")); b.addEventListener("click", () => { if (!isUnlocked(it.id)) { toast("Unlock " + it.n + " in Collections!"); return; } lk.pose = pid; save(); renderLookbook(); }); pr.appendChild(b); } ctl.appendChild(pr);
    if (!entry) { const row = el("div", "fs-save-row"); const inp = el("input", "fs-input"); inp.id = "fsLookName"; inp.maxLength = 26; inp.placeholder = "Name this look"; inp.setAttribute("aria-label", "Look name"); const sv = btn("fs-cta", "Save Look"); sv.id = "fsSaveLook"; sv.addEventListener("click", () => { const i = saveLook(inp.value); if (i >= 0) { inp.value = ""; renderLookbook(); } }); row.append(inp, sv); ctl.appendChild(row); }
    else { const back = btn("fs-btn fs-wide", "Back to my current look"); back.id = "fsLbCurrent"; back.addEventListener("click", () => { lbView = -1; renderLookbook(); }); ctl.appendChild(back); }
    const used = st.closet.filter(Boolean).length; const ch = $("fsClosetHead"); ch.textContent = ""; ch.appendChild(el("h4", null, "My Closet")); ch.appendChild(el("span", "fs-count", used + " / " + CLOSET_SLOTS + " looks"));
    const cl = $("fsCloset"); cl.textContent = ""; const jobs = [];
    st.closet.forEach((e, i) => {
      const slot = el("div", "fs-slot" + (e ? "" : " empty") + (i === lbView ? " on" : "")); slot.dataset.slot = String(i);
      if (!e) { slot.appendChild(el("span", "fs-slot-n", String(i + 1))); slot.appendChild(el("span", "fs-slot-empty", "Empty")); cl.appendChild(slot); return; }
      const cv = el("canvas", "fs-slot-cv"); slot.appendChild(cv); jobs.push(() => drawCover(cv, e, { mini: true }));
      if (renaming === i) { const inp = el("input", "fs-input fs-sm"); inp.value = e.name; inp.maxLength = 26; inp.dataset.rename = String(i); inp.setAttribute("aria-label", "New look name"); const ok = btn("fs-btn fs-sm on", "Save"); ok.dataset.renameOk = String(i); ok.addEventListener("click", () => { renameLook(i, inp.value); renaming = -1; renderLookbook(); }); slot.append(inp, ok); }
      else slot.appendChild(el("span", "fs-slot-name", e.name));
      const acts = el("div", "fs-slot-acts");
      const v = btn("fs-mini", "View"); v.addEventListener("click", () => { lbView = i; renderLookbook(); });
      const w = btn("fs-mini", "Wear"); w.addEventListener("click", () => { loadLook(i); toast("Wearing " + e.name + "!"); renderLookbook(); });
      const r = btn("fs-mini", "Rename"); r.dataset.renameBtn = String(i); r.addEventListener("click", () => { renaming = i; renderLookbook(); });
      const d = btn("fs-mini" + (delArm === i ? " warn" : ""), delArm === i ? "Sure?" : "Delete"); d.dataset.delBtn = String(i); d.addEventListener("click", () => { if (delArm === i) { deleteLook(i); delArm = -1; } else delArm = i; renderLookbook(); });
      acts.append(v, w, r, d); slot.appendChild(acts); cl.appendChild(slot);
    });
    let k = 0; const step = () => { const end = Math.min(jobs.length, k + 6); for (; k < end; k++) jobs[k](); if (k < jobs.length) requestAnimationFrame(step); }; requestAnimationFrame(step);
  }

  // ------------------------------------------------------------------ open / close / launcher
  function openFS(toTab) { build(); st = load(); root.hidden = false; document.documentElement.classList.add("fs-open"); setTab(toTab || tab); runTimer(); }
  function closeFS() { if (!root) return; root.hidden = true; document.documentElement.classList.remove("fs-open"); clearInterval(timerId); timerId = 0; if (rafId) cancelAnimationFrame(rafId); rafId = 0; }
  function mountLauncher() {
    if (!CFG.launcher) return;
    const host = document.querySelector(CFG.launcher); if (!host || host.querySelector(".fs-launch")) return;
    let b;
    if (CFG.launcherStyle === "hub") { b = btn("hubcard new fs-launch fs-hublaunch", null, "Open Fashion Star"); const e = el("span", "hub-emoji fs-hubicon"); e.setAttribute("aria-hidden", "true"); e.appendChild(icon("crown")); b.append(e, el("span", "hub-name", "Fashion Star"), el("span", "hub-sub", "Theme runway challenges"), el("span", "hub-new", "NEW")); }
    else { b = btn("pill-btn fs-launch fs-pilllaunch", null, "Open Fashion Star"); b.appendChild(icon("crown")); b.appendChild(el("span", null, "Fashion Star")); }
    b.id = "fsLaunch"; b.addEventListener("click", (e) => { e.stopPropagation(); openFS("boutique"); });
    host.insertBefore(b, host.firstChild);
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", mountLauncher); else mountLauncher();

  const API = {
    cfg: Object.assign({}, CFG), key: SAVE_KEY, open: openFS, close: closeFS, tab: (id) => { if (id && root && !root.hidden) setTab(id); return tab; }, layer: (id) => { layer = id; if (root) renderItems(); return layer; },
    state: () => JSON.parse(JSON.stringify(st)), setTheme, setTimer, timeUpNow, timerLeft: () => timerLeft, equip, setMakeup, setPose: (p) => equip("pose", "p_" + p),
    startShow, showState: () => (show ? { done: show.done, stars: show.sc.stars.slice(), total: show.sc.total, oppTotal: show.osc.total, rival: show.rival, bd: show.bd } : null),
    unlock, isUnlocked, saveLook, renameLook, deleteLook, loadLook, viewLook: (i) => { lbView = i; if (root) renderLookbook(); }, designs: () => readDesigns().map((d) => ({ item: d.d.item, name: d.d.name, src: d.src })), wearDesign,
    qa: () => ({ renders: QA.renders, baseOK: QA.baseOK, lastLog: QA.lastLog.slice() }), themes: THEMES.map((t) => t.id), items: ITEMS.length, poses: POSE_IDS.slice(), closetSlots: CLOSET_SLOTS, score: scoreLook,
    renderDoll, drawBackdrop
  };
  window.FashionStar = API; window.__fashionStar = API;
})();
