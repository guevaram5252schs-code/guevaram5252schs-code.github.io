/* Color Pop pages for Melody's World (Christmas 2026). Original vector art, 300x300 box, back-to-front.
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


  // ---------------------------------------------------------------- xmas4: 3 detailed multi-region scenes (crisp #141418 outlines, closed paths only)
  const K = "#141418", KW = 1.45;
  const leafAt = (cx, cy, s, rot) => E(cx, cy, 6.5 * s, 3.2 * s, rot);

  // ---------------------------------------------------------------- 7. Autumn Pumpkin House
  const pumpkinHouse = () => {
    const regs = [bg()];
    regs.push({ p: E(254, 44, 20, 20), n: "sun" });
    regs.push({ p: D("M20,56 Q26,42 42,48 Q50,36 66,44 Q80,40 82,54 Q72,64 54,60 Q34,66 20,56 Z"), n: "cloud" });
    regs.push({ p: D("M150,30 Q156,18 170,24 Q178,14 192,22 Q206,20 206,32 Q196,42 180,38 Q162,44 150,30 Z"), n: "cloud" });
    regs.push({ p: D("M0,172 Q60,122 132,162 L132,300 L0,300 Z"), n: "far hill" });
    regs.push({ p: D("M150,166 Q230,112 300,152 L300,300 L150,300 Z"), n: "far hill" });
    regs.push({ p: D("M0,212 Q80,176 160,196 Q230,212 300,196 L300,300 L0,300 Z"), n: "hill" });
    regs.push({ p: D("M0,258 C50,246 90,268 140,258 C185,249 220,266 300,252 L300,274 C222,288 186,272 142,282 C92,292 50,270 0,282 Z"), n: "stream" });
    // autumn trees
    regs.push({ p: R(22, 166, 12, 46, 2), n: "tree trunk" });
    regs.push({ p: E(14, 156, 17, 17), n: "tree leaves" }); regs.push({ p: E(42, 152, 17, 19), n: "tree leaves" }); regs.push({ p: E(28, 134, 18, 17), n: "tree leaves" });
    regs.push({ p: R(258, 158, 12, 44, 2), n: "tree trunk" });
    regs.push({ p: E(248, 148, 17, 17), n: "tree leaves" }); regs.push({ p: E(278, 146, 16, 19), n: "tree leaves" }); regs.push({ p: E(264, 127, 18, 17), n: "tree leaves" });
    // chimney + curling smoke
    regs.push({ p: R(138, 92, 14, 32, 2), n: "chimney" });
    regs.push({ p: R(134, 86, 22, 8, 2), n: "chimney top" });
    regs.push({ p: E(150, 74, 8, 7), n: "smoke" }); regs.push({ p: E(161, 60, 10, 8), n: "smoke" }); regs.push({ p: E(176, 45, 12, 9), n: "smoke" });
    // carved pumpkin cottage (back lobes first)
    regs.push({ p: E(76, 168, 28, 44), n: "pumpkin" }); regs.push({ p: E(164, 168, 28, 44), n: "pumpkin" });
    regs.push({ p: E(97, 168, 30, 48), n: "pumpkin" }); regs.push({ p: E(143, 168, 30, 48), n: "pumpkin" });
    regs.push({ p: E(120, 168, 30, 50), n: "pumpkin wall" });
    regs.push({ p: D("M114,124 L111,104 Q118,97 126,103 L124,124 Z"), n: "pumpkin stem" });
    regs.push({ p: D("M112,112 Q96,94 82,104 Q98,120 112,112 Z"), n: "stem leaf" });
    // mullioned windows + rounded wooden door
    regs.push({ p: E(80, 156, 12, 13), n: "window" }); regs.push({ p: E(160, 156, 12, 13), n: "window" });
    regs.push({ p: D("M106,216 L106,186 Q106,168 120,168 Q134,168 134,186 L134,216 Z"), n: "door" });
    // bushes at the base
    regs.push({ p: E(56, 208, 15, 10), n: "bush" }); regs.push({ p: E(182, 208, 15, 10), n: "bush" }); regs.push({ p: E(200, 214, 11, 8), n: "bush" });
    // stepping stones down to the stream
    for (const [x, y, rx] of [[112, 226, 8], [98, 235, 8.5], [84, 243, 8.5], [68, 249, 8]]) regs.push({ p: E(x, y, rx, rx * 0.5), n: "stepping stone" });
    // curved stone arch bridge
    regs.push({ p: D("M184,242 Q225,224 266,242 L266,284 L252,284 Q225,240 198,284 L184,284 Z"), n: "bridge" });
    for (const [x, y] of [[188, 247], [204, 244], [220, 243], [236, 244], [252, 247]]) regs.push({ p: R(x, y, 12, 7, 2), n: "bridge stone" });
    regs.push({ p: R(186, 262, 10, 12, 2), n: "bridge stone" }); regs.push({ p: R(254, 262, 10, 12, 2), n: "bridge stone" });
    // falling leaves
    for (const [x, y, r] of [[100, 72, 0.6], [212, 86, -0.5], [236, 108, 0.9], [48, 96, -0.8], [206, 128, 0.3], [40, 232, 0.4], [282, 222, -0.6]]) regs.push({ p: leafAt(x, y, 1, r), n: "leaf" });
    const ink = [
      { d: D("M80,143 L80,169 M68,156 L92,156 M160,143 L160,169 M148,156 L172,156"), s: K, w: 1.4 },
      { d: D("M115,172 L115,216 M125,172 L125,216"), s: K, w: 1.2 },
      { d: E(130, 196, 2.2, 2.2), f: K },
      { d: D("M58,152 Q54,168 58,184 M182,152 Q186,168 182,184"), s: K, w: 1.1 },
      { d: D("M109,110 Q98,104 88,105"), s: K, w: 1 },
      { d: D("M254,14 L254,8 M254,74 L254,80 M224,44 L218,44 M284,44 L290,44 M233,23 L229,19 M275,23 L279,19 M233,65 L229,69 M275,65 L279,69"), s: K, w: 1.4 },
      { d: D("M20,226 l3,-6 l3,6 M206,226 l3,-6 l3,6 M282,240 l3,-6 l3,6 M150,236 l3,-6 l3,6"), s: K, w: 1.1 },
      { d: D("M30,270 q8,-3 16,0 M100,276 q8,-3 16,0 M282,264 q6,-3 12,0"), s: K, w: 1 },
    ];
    return { id: "pumpkin", name: "Autumn Pumpkin House", emoji: "🎃", regs, ink, lw: KW, line: K, isNew: true };
  };

  // ---------------------------------------------------------------- 8. Enchanted Fairy Mushroom Cottage
  const mushroomHouse = () => {
    const regs = [bg()];
    regs.push({ p: E(258, 46, 20, 20), n: "moon" });
    for (const [x, y, r] of [[30, 30, 8], [80, 58, 6], [130, 24, 7], [196, 40, 6], [222, 86, 5], [40, 100, 5]]) regs.push({ p: star(x, y, r, r * 0.45), n: "star" });
    regs.push({ p: D("M0,190 Q70,150 150,180 Q230,150 300,184 L300,300 L0,300 Z"), n: "far hill" });
    regs.push({ p: D("M0,226 Q150,200 300,224 L300,300 L0,300 Z"), n: "garden" });
    regs.push({ p: E(236, 262, 48, 16), n: "pond" });
    regs.push({ p: E(220, 260, 9, 4.5), n: "lily pad" }); regs.push({ p: E(248, 266, 8, 4), n: "lily pad" }); regs.push({ p: E(262, 255, 6, 3), n: "lily pad" });
    regs.push({ p: R(4, 210, 74, 6), n: "fence rail" }); regs.push({ p: R(4, 226, 74, 6), n: "fence rail" });
    for (const x of [8, 26, 44, 62]) regs.push({ p: P([[x, 242], [x, 206], [x + 6, 198], [x + 12, 206], [x + 12, 242]]), n: "fence post" });
    regs.push({ p: D("M112,250 Q106,200 118,168 L182,168 Q194,200 188,250 Z"), n: "mushroom stem" });
    regs.push({ p: D("M64,176 Q66,96 150,86 Q234,96 236,176 Q150,192 64,176 Z"), n: "mushroom cap" });
    for (const [x, y, rx, ry] of [[100, 140, 12, 9], [150, 112, 14, 10], [200, 140, 12, 9], [124, 162, 8, 6], [176, 162, 8, 6], [150, 146, 9, 7]]) regs.push({ p: E(x, y, rx, ry), n: "cap spot" });
    regs.push({ p: D("M136,250 L136,218 Q136,204 150,204 Q164,204 164,218 L164,250 Z"), n: "door" });
    regs.push({ p: E(171, 192, 8.5, 8.5), n: "window" }); regs.push({ p: E(128, 190, 8, 8), n: "window" });
    regs.push({ p: R(204, 188, 12, 16, 3), n: "lantern" }); regs.push({ p: R(206, 184, 8, 4, 1), n: "lantern cap" });
    regs.push({ p: D("M138,250 L162,250 Q170,268 186,282 Q196,292 194,300 L150,300 Q156,288 146,276 Q136,262 138,250 Z"), n: "garden path" });
    regs.push({ p: E(70, 266, 40, 12), n: "flower bed" });
    flower(regs, 52, 256, 11, 5); flower(regs, 86, 254, 11, 5);
    regs.push({ p: E(112, 288, 24, 9), n: "flower bed" }); flower(regs, 108, 280, 9, 5);
    const bf = (x, y) => {
      regs.push({ p: E(x - 7, y - 4, 7, 6, -0.4), n: "butterfly wing" }); regs.push({ p: E(x + 7, y - 4, 7, 6, 0.4), n: "butterfly wing" });
      regs.push({ p: E(x - 5, y + 5, 5, 4, 0.4), n: "butterfly wing" }); regs.push({ p: E(x + 5, y + 5, 5, 4, -0.4), n: "butterfly wing" });
      regs.push({ p: E(x, y, 2.2, 8), n: "butterfly body" });
    };
    bf(40, 150); bf(262, 130);
    const ink = [
      { d: D("M171,183.5 L171,200.5 M162.5,192 L179.5,192 M128,182 L128,198 M120,190 L136,190"), s: K, w: 1.3 },
      { d: E(158, 230, 2, 2), f: K },
      { d: D("M210,178 L210,184"), s: K, w: 1.2 },
      { d: E(250, 40, 4, 3), s: K, w: 1 }, { d: E(265, 55, 3, 2.5), s: K, w: 1 },
      { d: D("M20,284 l2,-6 l2,6 M278,242 l2,-6 l2,6 M204,296 l2,-6 l2,6"), s: K, w: 1 },
      { d: D("M38,142 q-3,-6 -6,-7 M42,142 q3,-6 6,-7 M260,122 q-3,-6 -6,-7 M264,122 q3,-6 6,-7"), s: K, w: 1 },
      { d: D("M200,268 q6,-3 12,0 M262,270 q6,-3 12,0"), s: K, w: 1 },
    ];
    return { id: "mushroom", name: "Fairy Mushroom Cottage", emoji: "🍄", regs, ink, lw: KW, line: K, isNew: true };
  };

  // ---------------------------------------------------------------- 9. Underwater Coral Castle
  const coralCastle = () => {
    const regs = [bg()];
    regs.push({ p: D("M0,236 Q40,226 80,236 Q130,248 170,234 Q220,222 260,236 Q285,244 300,236 L300,300 L0,300 Z"), n: "sand" });
    regs.push({ p: D("M20,240 Q8,210 22,186 Q34,162 22,140 Q36,160 34,186 Q24,212 30,240 Z"), n: "seaweed" });
    regs.push({ p: D("M276,238 Q290,206 276,180 Q266,156 280,134 Q290,160 286,182 Q298,210 286,238 Z"), n: "seaweed" });
    regs.push({ p: R(96, 96, 28, 140), n: "tower" }); regs.push({ p: R(176, 96, 28, 140), n: "tower" });
    regs.push({ p: P([[92, 98], [110, 58], [128, 98]]), n: "tower roof" }); regs.push({ p: P([[172, 98], [190, 58], [208, 98]]), n: "tower roof" });
    regs.push({ p: R(130, 80, 40, 156), n: "tower" }); regs.push({ p: P([[124, 82], [150, 36], [176, 82]]), n: "tower roof" });
    regs.push({ p: P([[110, 41], [126, 46], [110, 51]]), n: "banner" }); regs.push({ p: P([[150, 19], [168, 24], [150, 29]]), n: "banner" }); regs.push({ p: P([[190, 41], [206, 46], [190, 51]]), n: "banner" });
    const wall = [[70, 236], [70, 140]];
    for (let x = 80; x < 230; x += 20) wall.push([x, 140], [x, 150], [x + 10, 150], [x + 10, 140]);
    wall.push([230, 140], [230, 236]);
    regs.push({ p: P(wall), n: "castle wall" });
    regs.push({ p: D("M130,236 L130,196 Q130,172 150,172 Q170,172 170,196 L170,236 Z"), n: "gate" });
    const win = (x, y) => D("M" + (x - 5) + "," + (y + 8) + " L" + (x - 5) + "," + y + " Q" + (x - 5) + "," + (y - 7) + " " + x + "," + (y - 7) + " Q" + (x + 5) + "," + (y - 7) + " " + (x + 5) + "," + y + " L" + (x + 5) + "," + (y + 8) + " Z");
    regs.push({ p: win(110, 112), n: "window" }); regs.push({ p: win(190, 112), n: "window" }); regs.push({ p: win(150, 100), n: "window" });
    regs.push({ p: win(92, 180), n: "window" }); regs.push({ p: win(208, 180), n: "window" });
    regs.push({ p: D("M34,244 L38,214 Q30,200 34,188 Q40,198 42,208 L46,196 Q44,180 52,172 Q56,186 52,200 L50,216 Q60,206 62,196 Q68,206 60,222 L56,244 Z"), n: "coral" });
    regs.push({ p: D("M238,246 L240,220 Q232,206 238,196 Q244,206 246,214 L250,200 Q248,186 256,178 Q262,192 256,206 L254,220 Q262,212 266,202 Q272,212 264,228 L260,246 Z"), n: "coral" });
    regs.push({ p: D("M80,252 Q76,240 82,234 Q84,242 88,242 Q88,232 94,230 Q96,240 98,242 Q102,234 108,236 Q108,246 102,252 Z"), n: "anemone" });
    regs.push({ p: D("M196,254 Q192,242 198,236 Q200,244 204,244 Q204,234 210,232 Q212,242 214,244 Q218,236 224,238 Q224,248 218,254 Z"), n: "anemone" });
    regs.push({ p: R(112, 254, 40, 26, 3), n: "treasure chest" });
    regs.push({ p: D("M112,256 L112,248 Q132,234 152,248 L152,256 Z"), n: "chest lid" });
    regs.push({ p: R(128, 252, 8, 10, 2), n: "chest lock" });
    regs.push({ p: star(40, 272, 12, 5.5), n: "starfish" }); regs.push({ p: star(252, 276, 11, 5), n: "starfish" }); regs.push({ p: star(196, 284, 8, 3.6, 5, -60), n: "starfish" });
    regs.push({ p: E(80, 286, 14, 8), n: "rock" }); regs.push({ p: E(288, 270, 11, 8), n: "rock" });
    const fish = (x, y, s, d) => {
      regs.push({ p: P([[x - d * 13 * s, y], [x - d * 24 * s, y - 8 * s], [x - d * 24 * s, y + 8 * s]]), n: "fish tail" });
      regs.push({ p: E(x, y, 16 * s, 10 * s), n: "fish" });
      regs.push({ p: P([[x - d * 3 * s, y - 8 * s], [x + d * 4 * s, y - 16 * s], [x + d * 8 * s, y - 8 * s]]), n: "fish fin" });
    };
    fish(52, 86, 1, 1); fish(244, 120, 1, -1); fish(238, 62, 0.7, -1);
    for (const [x, y, r] of [[74, 62, 4], [80, 48, 3], [218, 100, 4], [212, 86, 3], [40, 40, 5], [30, 24, 3.5], [270, 30, 4.5]]) regs.push({ p: E(x, y, r, r), n: "bubble" });
    const ink = [
      { d: D("M110,58 L110,41 M150,36 L150,19 M190,58 L190,41"), s: K, w: 1.4 },
      { d: D("M140,168 L140,236 M150,168 L150,236 M160,168 L160,236"), s: K, w: 1.3 },
      { d: D("M70,196 L130,196 M170,196 L230,196 M70,216 L130,216 M170,216 L230,216"), s: K, w: 1.2 },
      { d: D("M112,268 L152,268"), s: K, w: 1.2 },
      { d: E(62, 84, 2.2, 2.2), f: K }, { d: E(234, 118, 2.2, 2.2), f: K }, { d: E(231, 60.5, 1.6, 1.6), f: K },
      { d: D("M20,262 q6,-3 12,0 M150,290 q6,-3 12,0 M224,262 q6,-3 12,0"), s: K, w: 1 },
      { d: D("M60,124 q5,-4 10,0 q5,4 10,0 M230,170 q5,-4 10,0 q5,4 10,0"), s: K, w: 1 },
    ];
    return { id: "coral", name: "Underwater Coral Castle", emoji: "🐠", regs, ink, lw: KW, line: K, isNew: true };
  };

  const pages = [pumpkinHouse(), mushroomHouse(), coralCastle(), bfly(), castle(), cupcake(), unicorn(), sea(), kitty()];
  window.ColorPopPages = { pages, INK };
})();
