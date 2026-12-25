/* Color Pop pages for Saige's World (Christmas 2026). Original vector art, 300x300 box, back-to-front.
   Each page = fillable regions (closed shapes) + ink details drawn on top (never filled). 100% on-device, no images, no network. */
(function () {
  "use strict";
  const TAU = Math.PI * 2;
  const E = (cx, cy, rx, ry, rot) => { const p = new Path2D(); p.ellipse(cx, cy, rx, ry, rot || 0, 0, TAU); return p; };
  const R = (x, y, w, h, r) => { const p = new Path2D(); if (r) p.roundRect(x, y, w, h, r); else p.rect(x, y, w, h); return p; };
  const P = (pts) => { const p = new Path2D(); p.moveTo(pts[0][0], pts[0][1]); for (let i = 1; i < pts.length; i++) p.lineTo(pts[i][0], pts[i][1]); p.closePath(); return p; };
  const D = (d) => new Path2D(d);
  const mirror = (pts, cx) => pts.map((q) => [2 * (cx == null ? 150 : cx) - q[0], q[1]]);
  const star = (cx, cy, ro, ri, n, rot) => { n = n || 5; rot = (rot == null ? -90 : rot) * Math.PI / 180; const pts = []; for (let i = 0; i < n * 2; i++) { const r = i % 2 ? ri : ro, a = rot + i * Math.PI / n; pts.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]); } return P(pts); };
  const heart = (cx, cy, s) => D("M" + cx + "," + (cy + s * 0.9) + " C" + (cx - s * 1.3) + "," + (cy + s * 0.1) + " " + (cx - s * 0.9) + "," + (cy - s * 0.9) + " " + cx + "," + (cy - s * 0.25) + " C" + (cx + s * 0.9) + "," + (cy - s * 0.9) + " " + (cx + s * 1.3) + "," + (cy + s * 0.1) + " " + cx + "," + (cy + s * 0.9) + " Z");
  const petal = (cx, cy, len, wid, ang) => { const p = new Path2D(); const c = Math.cos(ang), s = Math.sin(ang); p.ellipse(cx + c * len * 0.55, cy + s * len * 0.55, len * 0.55, wid, ang, 0, TAU); return p; };
  const flower = (out, cx, cy, r, n) => { for (let i = 0; i < n; i++) { const a = -Math.PI / 2 + i * TAU / n; out.push({ p: E(cx + Math.cos(a) * r * 0.62, cy + Math.sin(a) * r * 0.62, r * 0.42, r * 0.42), n: "petal" }); } out.push({ p: E(cx, cy, r * 0.34, r * 0.34), n: "flower center" }); };
  const bg = () => ({ p: R(0, 0, 300, 300), n: "background", bg: true });
  const INK = "#2b2340";

  // ---------------------------------------------------------------- 1. Butterfly Garden
  const bfly = () => {
    const regs = [bg()];
    regs.push({ p: E(150, 318, 190, 62), n: "grass" });
    regs.push({ p: E(46, 44, 17, 17), n: "sun" });
    regs.push({ p: D("M196,30 Q204,18 216,25 Q226,15 238,25 Q252,22 252,36 Q242,44 226,41 Q208,45 196,30 Z"), n: "cloud" });
    regs.push({ p: D("M214,36 Q222,22 236,30 Q246,20 258,30 Q272,28 272,42 Q260,50 244,47 Q226,51 214,36 Z"), n: "cloud" });
    // wings
    const upL = [[146, 128], [118, 70], [70, 62], [48, 96], [70, 136], [112, 146]];
    const loL = [[144, 150], [104, 156], [76, 190], [96, 222], [128, 210], [146, 176]];
    regs.push({ p: P(upL), n: "upper wing" }); regs.push({ p: P(mirror(upL)), n: "upper wing" });
    regs.push({ p: P(loL), n: "lower wing" }); regs.push({ p: P(mirror(loL)), n: "lower wing" });
    regs.push({ p: E(92, 104, 16, 13, -0.5), n: "wing spot" }); regs.push({ p: E(208, 104, 16, 13, 0.5), n: "wing spot" });
    regs.push({ p: E(108, 188, 11, 9, 0.6), n: "wing spot" }); regs.push({ p: E(192, 188, 11, 9, -0.6), n: "wing spot" });
    regs.push({ p: D("M150,70 C160,70 162,84 159,96 C157,110 158,150 156,184 C155,200 152,212 150,214 C148,212 145,200 144,184 C142,150 143,110 141,96 C138,84 140,70 150,70 Z"), n: "body" });
    regs.push({ p: E(150, 72, 15, 14), n: "head" });
    // flowers
    regs.push({ p: R(56, 236, 5, 50, 2), n: "stem" }); flower(regs, 58, 228, 20, 6);
    regs.push({ p: R(238, 240, 5, 48, 2), n: "stem" }); flower(regs, 240, 232, 18, 5);
    regs.push({ p: R(150, 262, 5, 34, 2), n: "stem" }); flower(regs, 152, 256, 15, 6);
    const ink = [
      { d: D("M144,60 Q134,42 122,38"), s: INK, w: 2.6 }, { d: D("M156,60 Q166,42 178,38"), s: INK, w: 2.6 },
      { d: E(122, 37, 3.2, 3.2), f: INK }, { d: E(178, 37, 3.2, 3.2), f: INK },
      { d: E(144, 71, 2.6, 2.6), f: INK }, { d: E(156, 71, 2.6, 2.6), f: INK },
      { d: D("M145,78 Q150,82 155,78"), s: INK, w: 2 },
      { d: D("M143,118 Q150,121 157,118 M142,140 Q150,143 158,140 M143,162 Q150,165 157,162 M145,184 Q150,187 155,184"), s: INK, w: 1.6 },
      { d: D("M70,262 Q58,254 50,262 Q58,270 70,262 Z M236,268 Q248,260 256,268 Q248,276 236,268 Z"), f: "none", s: INK, w: 2 },
    ];
    return { id: "butterfly", name: "Butterfly Garden", emoji: "🦋", regs, ink };
  };

  // ---------------------------------------------------------------- 2. Magical Castle
  const castle = () => {
    const regs = [bg()];
    regs.push({ p: E(150, 330, 210, 70), n: "hill" });
    regs.push({ p: E(250, 46, 20, 20), n: "moon" });
    for (const [x, y, r] of [[40, 40, 7], [90, 26, 5], [150, 40, 6], [200, 24, 5], [30, 100, 5], [272, 104, 5]]) regs.push({ p: star(x, y, r, r * 0.45), n: "star" });
    regs.push({ p: R(62, 150, 176, 116), n: "castle wall" });
    regs.push({ p: R(40, 118, 44, 148), n: "tower" }); regs.push({ p: R(216, 118, 44, 148), n: "tower" });
    regs.push({ p: R(124, 92, 52, 174), n: "middle tower" });
    regs.push({ p: P([[34, 120], [62, 66], [90, 120]]), n: "tower roof" });
    regs.push({ p: P([[210, 120], [238, 66], [266, 120]]), n: "tower roof" });
    regs.push({ p: P([[118, 94], [150, 30], [182, 94]]), n: "middle roof" });
    regs.push({ p: P([[150, 32], [150, 12], [176, 21]]), n: "flag" });
    regs.push({ p: D("M132,266 L132,226 Q150,204 168,226 L168,266 Z"), n: "door" });
    regs.push({ p: D("M56,160 L56,146 Q62,136 68,146 L68,160 Z"), n: "window" });
    regs.push({ p: D("M232,160 L232,146 Q238,136 244,146 L244,160 Z"), n: "window" });
    regs.push({ p: D("M142,140 L142,124 Q150,112 158,124 L158,140 Z"), n: "window" });
    regs.push({ p: R(84, 176, 22, 26, 4), n: "window" }); regs.push({ p: R(194, 176, 22, 26, 4), n: "window" });
    regs.push({ p: D("M150,266 Q136,280 110,300 L190,300 Q164,280 150,266 Z"), n: "path" });
    const ink = [
      { d: D("M62,168 L238,168 M40,140 L84,140 M216,140 L260,140 M124,112 L176,112"), s: INK, w: 2 },
      { d: D("M84,150 L84,140 L92,140 L92,150 L100,150 L100,140 L108,140 M192,150 L192,140 L200,140 L200,150 L208,150 L208,140 L216,140"), s: INK, w: 2.2 },
      { d: D("M150,236 L150,266"), s: INK, w: 1.8 }, { d: E(160, 246, 2.4, 2.4), f: INK },
      { d: D("M150,32 L150,12"), s: INK, w: 2.2 },
    ];
    return { id: "castle", name: "Magical Castle", emoji: "🏰", regs, ink };
  };

  // ---------------------------------------------------------------- 3. Kawaii Cupcake
  const cupcake = () => {
    const regs = [bg()];
    regs.push({ p: E(150, 262, 112, 20), n: "plate" });
    regs.push({ p: P([[84, 176], [216, 176], [200, 262], [100, 262]]), n: "wrapper" });
    regs.push({ p: D("M70,176 Q62,140 92,132 Q92,100 126,100 Q140,78 166,92 Q196,86 204,116 Q236,122 230,152 Q240,172 222,180 Q150,192 70,176 Z"), n: "frosting" });
    regs.push({ p: D("M92,150 Q120,160 150,150 Q182,160 210,148 Q214,166 222,180 Q150,192 70,176 Q80,164 92,150 Z"), n: "frosting swirl" });
    regs.push({ p: E(150, 70, 16, 16), n: "cherry" });
    regs.push({ p: R(22, 40, 30, 12, 6), n: "sprinkle" }); regs.push({ p: R(250, 60, 12, 30, 6), n: "sprinkle" });
    regs.push({ p: R(30, 210, 12, 30, 6), n: "sprinkle" }); regs.push({ p: R(256, 214, 30, 12, 6), n: "sprinkle" });
    regs.push({ p: heart(40, 130, 13), n: "heart" }); regs.push({ p: heart(262, 140, 13), n: "heart" });
    const ink = [
      { d: D("M150,56 Q156,36 176,32"), s: INK, w: 2.6 },
      { d: D("M104,176 L112,262 M128,178 L132,262 M150,179 L150,262 M172,178 L168,262 M196,176 L188,262"), s: INK, w: 2 },
      { d: E(126, 140, 4, 5), f: INK }, { d: E(174, 140, 4, 5), f: INK },
      { d: E(114, 150, 6, 3.6), f: "#ffb3d1" }, { d: E(186, 150, 6, 3.6), f: "#ffb3d1" },
      { d: D("M142,150 Q150,158 158,150"), s: INK, w: 2.4 },
      { d: D("M112,118 L124,112 M170,110 L182,116 M146,104 L154,104"), s: "#7a5a8a", w: 3 },
    ];
    return { id: "cupcake", name: "Kawaii Cupcake", emoji: "🧁", regs, ink };
  };

  // ---------------------------------------------------------------- 4. Rainbow Unicorn
  const unicorn = () => {
    const regs = [bg()];
    // rainbow arcs (bands)
    const bands = [[140, 128], [128, 116], [116, 104], [104, 92]];
    for (const [ro, ri] of bands) regs.push({ p: D("M" + (150 - ro) + ",150 A" + ro + "," + ro + " 0 0 1 " + (150 + ro) + ",150 L" + (150 + ri) + ",150 A" + ri + "," + ri + " 0 0 0 " + (150 - ri) + ",150 Z"), n: "rainbow band" });
    regs.push({ p: D("M8,150 Q14,128 36,134 Q44,120 62,132 Q70,146 58,156 L14,156 Z"), n: "cloud" });
    regs.push({ p: D("M236,150 Q240,128 260,132 Q272,122 286,136 Q294,150 280,156 L242,156 Z"), n: "cloud" });
    regs.push({ p: E(150, 330, 200, 60), n: "grass" });
    // mane behind head
    regs.push({ p: D("M118,118 Q70,120 62,170 Q56,210 84,226 Q80,190 100,176 Q92,206 112,214 Q112,170 128,150 Z"), n: "mane" });
    regs.push({ p: D("M182,120 Q226,130 232,176 Q236,210 212,224 Q216,192 200,178 Q206,204 186,212 Q188,170 174,150 Z"), n: "mane" });
    regs.push({ p: P([[112, 104], [104, 62], [136, 92]]), n: "ear" }); regs.push({ p: P([[188, 104], [196, 62], [164, 92]]), n: "ear" });
    regs.push({ p: P([[150, 22], [134, 96], [166, 96]]), n: "horn" });
    regs.push({ p: E(150, 150, 62, 56), n: "head" });
    regs.push({ p: E(150, 186, 36, 22), n: "muzzle" });
    regs.push({ p: D("M124,100 Q132,80 150,92 Q166,78 178,100 Q164,112 150,104 Q136,112 124,100 Z"), n: "forelock" });
    regs.push({ p: star(40, 226, 12, 5.5), n: "star" }); regs.push({ p: star(262, 232, 12, 5.5), n: "star" });
    regs.push({ p: heart(150, 262, 16), n: "heart" });
    const ink = [
      { d: E(124, 146, 7, 9), f: INK }, { d: E(176, 146, 7, 9), f: INK },
      { d: E(126.5, 143, 2.6, 2.6), f: "#fff" }, { d: E(178.5, 143, 2.6, 2.6), f: "#fff" },
      { d: D("M114,138 Q118,132 124,134 M186,138 Q182,132 176,134"), s: INK, w: 2 },
      { d: E(112, 168, 8, 5), f: "#ffb3d1" }, { d: E(188, 168, 8, 5), f: "#ffb3d1" },
      { d: E(140, 184, 3, 4), f: INK }, { d: E(160, 184, 3, 4), f: INK },
      { d: D("M140,194 Q150,202 160,194"), s: INK, w: 2.4 },
      { d: D("M140,50 L160,46 M138,64 L162,59 M136,80 L164,74"), s: INK, w: 2 },
    ];
    return { id: "unicorn", name: "Rainbow Unicorn", emoji: "🦄", regs, ink };
  };

  // ---------------------------------------------------------------- 5. Sea Friends (mermaid shell)
  const sea = () => {
    const regs = [bg()];
    regs.push({ p: D("M0,236 Q40,226 80,236 Q120,246 160,236 Q200,226 240,236 Q270,244 300,236 L300,300 L0,300 Z"), n: "sand" });
    // big shell
    regs.push({ p: D("M150,226 C118,232 84,222 66,200 C50,180 52,150 66,132 C62,108 84,92 102,96 C108,76 134,68 150,80 C166,68 192,76 198,96 C216,92 238,108 234,132 C248,150 250,180 234,200 C216,222 182,232 150,226 Z"), n: "shell" });
    regs.push({ p: P([[128, 222], [150, 150], [172, 222]]), n: "shell middle" });
    regs.push({ p: P([[136, 236], [164, 236], [172, 222], [128, 222]]), n: "shell hinge" });
    // seaweed
    regs.push({ p: D("M22,292 C10,270 34,258 24,238 C16,222 36,212 32,196 C30,188 40,186 40,196 C44,214 26,224 34,240 C44,260 22,272 34,292 Z"), n: "seaweed" });
    regs.push({ p: D("M270,292 C282,270 258,258 268,238 C276,222 256,212 260,196 C262,188 252,186 252,196 C248,214 266,224 258,240 C248,260 270,272 258,292 Z"), n: "seaweed" });
    // fish
    regs.push({ p: E(58, 80, 26, 16), n: "fish" }); regs.push({ p: P([[80, 80], [100, 64], [100, 96]]), n: "fish tail" });
    regs.push({ p: E(236, 60, 22, 14), n: "fish" }); regs.push({ p: P([[216, 60], [198, 46], [198, 74]]), n: "fish tail" });
    // bubbles
    for (const [x, y, r] of [[112, 44, 11], [150, 30, 8], [186, 50, 13], [92, 130, 7], [214, 128, 7]]) regs.push({ p: E(x, y, r, r), n: "bubble" });
    // starfish + pearl
    regs.push({ p: star(52, 266, 20, 9), n: "starfish" });
    regs.push({ p: E(246, 270, 14, 14), n: "pearl" });
    const ink = [
      { d: D("M150,222 L84,150 M150,222 L112,104 M150,222 L188,104 M150,222 L216,150"), s: INK, w: 1.8 },
      { d: E(46, 78, 3.4, 3.4), f: INK }, { d: D("M36,86 Q42,90 48,86"), s: INK, w: 1.8 },
      { d: E(246, 58, 3.2, 3.2), f: INK }, { d: D("M252,66 Q248,70 242,66"), s: INK, w: 1.8 },
      { d: D("M238,264 Q242,260 247,262"), s: "#8a7aa0", w: 2 },
      { d: D("M0,214 Q30,206 60,214 Q90,222 120,214 M180,214 Q210,206 240,214 Q270,222 300,214"), s: "#6f8fc0", w: 2 },
    ];
    return { id: "sea", name: "Sea Friends", emoji: "🐚", regs, ink };
  };

  // ---------------------------------------------------------------- 6. Cozy Kitty Room
  const kitty = () => {
    const regs = [bg()];
    regs.push({ p: R(0, 226, 300, 74), n: "floor" });
    regs.push({ p: R(24, 28, 84, 76, 8), n: "window" });
    regs.push({ p: E(214, 262, 70, 20), n: "rug" });
    regs.push({ p: E(66, 250, 22, 22), n: "yarn ball" });
    // plant
    regs.push({ p: P([[244, 226], [252, 190], [284, 190], [292, 226]]), n: "plant pot" });
    regs.push({ p: E(258, 172, 9, 22, -0.5), n: "leaf" }); regs.push({ p: E(280, 172, 9, 22, 0.5), n: "leaf" }); regs.push({ p: E(269, 160, 8, 24), n: "leaf" });
    // cat
    regs.push({ p: D("M200,214 C226,222 250,214 256,196 C262,178 252,160 240,162 C232,164 232,176 240,178 C246,180 248,190 242,198 C236,206 220,206 204,200 Z"), n: "tail" });
    regs.push({ p: E(160, 196, 56, 42), n: "body" });
    regs.push({ p: P([[112, 128], [108, 78], [142, 104]]), n: "ear" }); regs.push({ p: P([[188, 128], [192, 78], [158, 104]]), n: "ear" });
    regs.push({ p: E(150, 140, 52, 44), n: "head" });
    regs.push({ p: E(134, 232, 16, 10), n: "paw" }); regs.push({ p: E(184, 232, 16, 10), n: "paw" });
    regs.push({ p: heart(150, 206, 11), n: "heart" });
    regs.push({ p: R(196, 30, 70, 44, 6), n: "picture frame" });
    const ink = [
      { d: D("M66,28 L66,104 M24,66 L108,66"), s: INK, w: 2.4 },
      { d: D("M206,62 L222,44 L234,56 L246,38 L258,62 Z"), s: INK, w: 2, f: "none" }, { d: E(250, 42, 4, 4), f: "#f5c518" },
      { d: E(132, 138, 5, 6.5), f: INK }, { d: E(168, 138, 5, 6.5), f: INK },
      { d: P([[145, 152], [155, 152], [150, 158]]), f: "#e07a9a" },
      { d: D("M150,158 L150,162 M150,162 Q144,168 138,163 M150,162 Q156,168 162,163"), s: INK, w: 2.2 },
      { d: D("M104,146 L78,140 M104,154 L76,156 M106,162 L80,170 M196,146 L222,140 M196,154 L224,156 M194,162 L220,170"), s: INK, w: 1.8 },
      { d: E(120, 152, 7, 4), f: "#ffb3d1" }, { d: E(180, 152, 7, 4), f: "#ffb3d1" },
      { d: D("M54,240 Q66,232 78,242 Q66,252 54,258 Q70,262 80,252"), s: INK, w: 1.6 },
      { d: D("M128,232 L128,238 M140,232 L140,238 M178,232 L178,238 M190,232 L190,238"), s: INK, w: 1.6 },
    ];
    return { id: "kitty", name: "Cozy Kitty Room", emoji: "🐱", regs, ink };
  };

  const pages = [bfly(), castle(), cupcake(), unicorn(), sea(), kitty()];
  window.ColorPopPages = { pages, INK };
})();
