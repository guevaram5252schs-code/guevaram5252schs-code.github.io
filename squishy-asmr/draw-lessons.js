/* Learn to Draw: lesson geometry + guide painter for Saige's World.
   Pure vector data (circles, ellipses, arcs, polylines, smooth curves) in a 300x300 box.
   No network, no camera: the guide is only painted on the canvas as a faint overlay. */
(function () {
  "use strict";
  const D = Math.PI / 180;
  const C = (x, y, r) => ({ t: "c", x, y, r });
  const E = (x, y, rx, ry, rot) => ({ t: "e", x, y, rx, ry, rot: rot || 0 });
  const A = (x, y, r, a0, a1) => ({ t: "a", x, y, r, a0, a1 });
  const P = (pts, z) => ({ t: "p", pts, z: !!z });
  const S = (pts, z) => ({ t: "s", pts, z: !!z });

  const LIST = [
    { id: "cat", name: "Kawaii Cat", emoji: "🐱", dy: 0, steps: [
      ["Draw a big round head, like a squishy mochi!", [E(150, 165, 90, 72)]],
      ["Add two cute pointy ears on top!", [P([[80, 122], [80, 62], [128, 96]]), P([[220, 122], [220, 62], [172, 96]])]],
      ["Give your kitty two big sparkly eyes!", [C(112, 160, 10), C(188, 160, 10)]],
      ["Draw a teeny nose and a happy 'w' smile!", [P([[143, 176], [157, 176], [150, 184]], true), A(141, 188, 9, 10, 170), A(159, 188, 9, 10, 170)]],
      ["Add three whiskers on each cheek!", [P([[82, 170], [46, 162]]), P([[80, 181], [42, 183]]), P([[84, 192], [50, 204]]), P([[218, 170], [254, 162]]), P([[220, 181], [258, 183]]), P([[216, 192], [250, 204]])]],
      ["Finish with a round body, a curly tail and pink cheeks!", [E(150, 272, 56, 26), S([[204, 276], [240, 272], [262, 244], [250, 218]]), C(98, 184, 8), C(202, 184, 8)]]
    ] },
    { id: "puppy", name: "Puppy", emoji: "🐶", dy: 0, steps: [
      ["Draw a big round head!", [E(150, 148, 80, 72)]],
      ["Add two floppy ears on the sides!", [E(66, 150, 24, 46, -15), E(234, 150, 24, 46, 15)]],
      ["Draw two shiny, happy eyes!", [C(118, 136, 9), C(182, 136, 9)]],
      ["Add a round snout and a big shiny nose!", [E(150, 176, 34, 26), E(150, 166, 12, 8)]],
      ["Draw a smiley mouth with a little tongue!", [P([[150, 174], [150, 186]]), A(140, 186, 10, 0, 170), A(160, 186, 10, 10, 180), E(150, 205, 9, 12)]],
      ["Finish with a cuddly body, wiggly tail and two paws!", [E(150, 258, 52, 34), S([[198, 262], [232, 252], [246, 224]]), E(122, 288, 16, 9), E(178, 288, 16, 9)]]
    ] },
    { id: "bunny", name: "Bunny", emoji: "🐰", dy: 0, steps: [
      ["Draw a round, fluffy bunny head!", [E(150, 185, 76, 64)]],
      ["Add two super long ears on top!", [E(112, 76, 22, 62, -8), E(188, 76, 22, 62, 8)]],
      ["Draw the soft pink inside of each ear!", [E(112, 80, 10, 40, -8), E(188, 80, 10, 40, 8)]],
      ["Add two sweet eyes and rosy cheeks!", [C(122, 178, 8), C(178, 178, 8), C(100, 200, 9), C(200, 200, 9)]],
      ["Draw a tiny nose, smile, two buck teeth and whiskers!", [P([[144, 192], [156, 192], [150, 199]], true), A(143, 200, 7, 10, 170), A(157, 200, 7, 10, 170), P([[144, 206], [144, 218], [156, 218], [156, 206]]), P([[86, 190], [54, 184]]), P([[86, 202], [54, 210]]), P([[214, 190], [246, 184]]), P([[214, 202], [246, 210]])]],
      ["Finish with a round body and a puffy tail!", [E(150, 275, 46, 23), C(206, 278, 12)]]
    ] },
    { id: "butterfly", name: "Butterfly", emoji: "🦋", dy: 8, steps: [
      ["Draw a long, thin body in the middle!", [E(150, 160, 9, 50)]],
      ["Add two big wings at the top!", [E(98, 120, 46, 40, -25), E(202, 120, 46, 40, 25)]],
      ["Add two smaller wings at the bottom!", [E(112, 200, 34, 30, 22), E(188, 200, 34, 30, -22)]],
      ["Give her a round head with two curly antennae!", [C(150, 104, 12), S([[146, 94], [134, 72], [116, 62]]), C(114, 61, 4), S([[154, 94], [166, 72], [184, 62]]), C(186, 61, 4)]],
      ["Decorate the wings with pretty circles and dots!", [C(88, 116, 14), C(212, 116, 14), C(112, 200, 11), C(188, 200, 11), C(70, 134, 5), C(230, 134, 5)]]
    ] },
    { id: "cupcake", name: "Cupcake", emoji: "🧁", dy: 10, steps: [
      ["Draw the cupcake wrapper like a little cup!", [P([[78, 170], [222, 170], [198, 272], [102, 272]], true)]],
      ["Add three lines to make the wrapper pleats!", [P([[112, 170], [120, 272]]), P([[150, 170], [150, 272]]), P([[188, 170], [180, 272]])]],
      ["Draw a big fluffy layer of frosting!", [E(150, 148, 86, 28)]],
      ["Stack two more frosting swirls on top!", [E(150, 114, 64, 24), E(150, 82, 42, 20)]],
      ["Put a juicy cherry on top!", [C(150, 52, 14), S([[152, 38], [160, 22], [176, 16]])]],
      ["Add sprinkles and a happy smiley face!", [P([[110, 142], [118, 138]]), P([[172, 152], [180, 148]]), P([[138, 110], [146, 106]]), P([[160, 118], [168, 122]]), P([[144, 80], [152, 84]]), C(126, 214, 5), C(174, 214, 5), A(150, 222, 14, 20, 160), C(106, 230, 7), C(194, 230, 7)]]
    ] },
    { id: "rainbow", name: "Rainbow", emoji: "🌈", dy: 0, steps: [
      ["Draw the biggest arch, from left to right!", [A(150, 218, 120, 180, 360)]],
      ["Add a second arch just inside it!", [A(150, 218, 100, 180, 360)]],
      ["Add a third arch inside that one!", [A(150, 218, 80, 180, 360)]],
      ["Finish the rainbow with the smallest arch!", [A(150, 218, 60, 180, 360)]],
      ["Make fluffy clouds at both ends!", [C(48, 236, 20), C(74, 226, 26), C(100, 238, 20), P([[46, 256], [102, 256]]), C(252, 236, 20), C(226, 226, 26), C(200, 238, 20), P([[198, 256], [254, 256]])]],
      ["Give the clouds happy faces and add sparkles!", [C(66, 224, 3), C(82, 224, 3), A(74, 230, 7, 25, 155), C(218, 224, 3), C(234, 224, 3), A(226, 230, 7, 25, 155), P([[150, 36], [150, 58]]), P([[139, 47], [161, 47]]), P([[60, 70], [60, 84]]), P([[53, 77], [67, 77]]), P([[240, 70], [240, 84]]), P([[233, 77], [247, 77]])]]
    ] },
    { id: "unicorn", name: "Unicorn", emoji: "🦄", dy: 14, steps: [
      ["Draw a big round head!", [E(150, 172, 70, 66)]],
      ["Add two little pointy ears!", [P([[96, 132], [92, 84], [126, 112]]), P([[204, 132], [208, 84], [174, 112]])]],
      ["Draw the magic horn with swirly stripes!", [P([[133, 110], [150, 30], [167, 110]], true), P([[138, 88], [162, 92]]), P([[142, 66], [158, 69]])]],
      ["Add fluffy mane curls on both sides!", [C(72, 128, 16), C(58, 164, 16), C(64, 200, 16), C(228, 128, 16), C(242, 164, 16), C(236, 200, 16)]],
      ["Draw happy closed eyes and rosy cheeks!", [A(120, 168, 12, 200, 340), A(180, 168, 12, 200, 340), C(104, 192, 8), C(196, 192, 8)]],
      ["Add a cute muzzle, tiny nostrils, a smile and sparkles!", [E(150, 206, 26, 16), C(141, 204, 2.5), C(159, 204, 2.5), A(150, 208, 12, 25, 155), P([[40, 50], [40, 68]]), P([[31, 59], [49, 59]]), P([[260, 50], [260, 68]]), P([[251, 59], [269, 59]])]]
    ] },
    { id: "panda", name: "Cute Panda", emoji: "🐼", dy: 0, steps: [
      ["Draw a big round head!", [E(150, 148, 86, 74)]],
      ["Add two round ears on top!", [C(84, 86, 26), C(216, 86, 26)]],
      ["Draw two tilted eye patches!", [E(114, 146, 20, 26, 20), E(186, 146, 20, 26, -20)]],
      ["Add little eyes and a round nose!", [C(116, 144, 7), C(184, 144, 7), E(150, 170, 13, 9)]],
      ["Draw a happy smile and rosy cheeks!", [P([[150, 179], [150, 188]]), A(141, 188, 9, 10, 170), A(159, 188, 9, 10, 170), C(94, 176, 9), C(206, 176, 9)]],
      ["Finish with a chubby body, two arms and two feet!", [E(150, 250, 54, 34), E(94, 244, 14, 26, 28), E(206, 244, 14, 26, -28), E(120, 284, 19, 10), E(180, 284, 19, 10)]]
    ] }
  ];
  for (const L of LIST) L.steps = L.steps.map((s) => ({ tip: s[0], shapes: s[1] }));


  // ---- Simply-Draw-style structure: difficulty packs + Sketch -> Ink -> Color & Shade stages
  const PACKS = [{ id: 1, name: "Starter", stars: "⭐" }, { id: 2, name: "Level Up", stars: "⭐⭐" }, { id: 3, name: "Pro", stars: "⭐⭐⭐" }];
  const STAGES = ["Sketch", "Ink", "Color & Shade"];
  const PACK_OF = { cat: 1, rainbow: 1, cupcake: 1, puppy: 2, bunny: 2, butterfly: 2, unicorn: 3, panda: 3 };
  const SHADE_TIP = {
    cat: "Color your kitty! Soft pastel for the fur, then glitter on the cheeks and eyes ✨",
    puppy: "Color your puppy! Pastel for the fur, a darker spot or two, and a glitter shine on the nose ✨",
    bunny: "Color your bunny! Pastel pink inside the ears and cheeks, glitter for sparkly eyes ✨",
    butterfly: "Color the wings! Layer two pastels so they blend, then glitter along the edges ✨",
    cupcake: "Color your cupcake! Pastel for the frosting and wrapper, glitter sprinkles on top ✨",
    rainbow: "Color the rainbow! One soft pastel stripe at a time, then glitter on the clouds ✨",
    unicorn: "Color your unicorn! Pastel mane and horn, a little shading, glitter in the mane ✨",
    panda: "Color your panda! Shade the ears, eyes and arms, then add a tiny glitter highlight ✨"
  };
  for (const L of LIST) {
    L.pack = PACK_OF[L.id] || 1;
    const g = L.steps.length, sk = Math.ceil(g / 2);
    L.steps.forEach((s, i) => { s.stage = i < sk ? 0 : 1; });
    L.steps.push({ tip: SHADE_TIP[L.id] || "Color it in with Pastel, then add Glitter highlights! ✨", shapes: [], stage: 2, shade: true });
  }
  function sample(s) {
    const pts = [], N = 56;
    if (s.t === "c") { for (let i = 0; i <= N; i++) { const a = -Math.PI / 2 + (i / N) * 2 * Math.PI; pts.push([s.x + Math.cos(a) * s.r, s.y + Math.sin(a) * s.r]); } }
    else if (s.t === "e") {
      const r = s.rot * D, cr = Math.cos(r), sr = Math.sin(r);
      for (let i = 0; i <= N; i++) { const a = -Math.PI / 2 + (i / N) * 2 * Math.PI, ex = Math.cos(a) * s.rx, ey = Math.sin(a) * s.ry; pts.push([s.x + ex * cr - ey * sr, s.y + ex * sr + ey * cr]); }
    } else if (s.t === "a") { const n = 28; for (let i = 0; i <= n; i++) { const a = (s.a0 + (s.a1 - s.a0) * (i / n)) * D; pts.push([s.x + Math.cos(a) * s.r, s.y + Math.sin(a) * s.r]); } }
    else if (s.t === "p") { for (const q of s.pts) pts.push([q[0], q[1]]); if (s.z) pts.push([s.pts[0][0], s.pts[0][1]]); }
    else if (s.t === "s") {
      const p = s.pts.slice(); if (s.z) p.push(p[0]);
      for (let i = 0; i < p.length - 1; i++) {
        const p0 = p[i - 1] || p[i], p1 = p[i], p2 = p[i + 1], p3 = p[i + 2] || p2, n = 12;
        for (let k = 0; k < n; k++) {
          const t = k / n, t2 = t * t, t3 = t2 * t;
          const b1x = p1[0] + (p2[0] - p0[0]) / 6, b1y = p1[1] + (p2[1] - p0[1]) / 6, b2x = p2[0] - (p3[0] - p1[0]) / 6, b2y = p2[1] - (p3[1] - p1[1]) / 6, u = 1 - t;
          pts.push([u * u * u * p1[0] + 3 * u * u * t * b1x + 3 * u * t2 * b2x + t3 * p2[0], u * u * u * p1[1] + 3 * u * u * t * b1y + 3 * u * t2 * b2y + t3 * p2[1]]);
        }
      }
      pts.push([p[p.length - 1][0], p[p.length - 1][1]]);
    }
    return pts;
  }
  function plen(p) { let l = 0; for (let i = 1; i < p.length; i++) l += Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]); return l; }
  // polylines a step asks the learner to draw (lesson coordinates, with the lesson's dy offset applied)
  function stepPolys(lesson, step) {
    const st = lesson.steps[step]; if (!st) return [];
    const dy = lesson.dy || 0;
    if (st.shade) {
      let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
      for (const s of lesson.steps) for (const sh of s.shapes) for (const q of sample(sh)) { if (q[0] < x0) x0 = q[0]; if (q[0] > x1) x1 = q[0]; if (q[1] < y0) y0 = q[1]; if (q[1] > y1) y1 = q[1]; }
      const w = x1 - x0, h = y1 - y0, cx = (x0 + x1) / 2, cy = (y0 + y1) / 2 + dy, zz = [];
      for (let i = 0; i < 9; i++) { const f = i / 8; zz.push([cx - w * 0.3 + (i % 2 ? w * 0.6 : 0) * 1, cy - h * 0.22 + f * h * 0.44]); }
      return [zz];
    }
    return st.shapes.map((sh) => sample(sh).map((q) => [q[0], q[1] + dy]));
  }
  function stepTargets(lesson, step) { // sample points (every ~5 units) used for the gentle coverage check
    const out = []; for (const poly of stepPolys(lesson, step)) { let acc = 0; out.push(poly[0]); for (let i = 1; i < poly.length; i++) { acc += Math.hypot(poly[i][0] - poly[i - 1][0], poly[i][1] - poly[i - 1][1]); if (acc >= 5) { out.push(poly[i]); acc = 0; } } }
    return out;
  }
  // ghost-pencil demo plan: shapes are traced one after another with a short pause between them
  function demoPlan(lesson, step) {
    const polys = stepPolys(lesson, step), items = []; let tt = 0;
    for (const p of polys) { const len = plen(p), dur = Math.max(0.55, Math.min(1.5, len / 150)); items.push({ p, len, t0: tt, dur }); tt += dur + 0.28; }
    const scale = tt > 5.2 ? 5.2 / tt : 1; if (scale < 1) for (const it of items) { it.t0 *= scale; it.dur *= scale; }
    return { items, total: tt * scale };
  }
  function pointAt(it, f) {
    const target = it.len * f; let acc = 0; const p = it.p;
    for (let i = 1; i < p.length; i++) { const d = Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]); if (acc + d >= target) { const k = d ? (target - acc) / d : 0; return { x: p[i - 1][0] + (p[i][0] - p[i - 1][0]) * k, y: p[i - 1][1] + (p[i][1] - p[i - 1][1]) * k, i, ang: Math.atan2(p[i][1] - p[i - 1][1], p[i][0] - p[i - 1][0]) }; } acc += d; }
    const l = p[p.length - 1], q = p[p.length - 2] || l; return { x: l[0], y: l[1], i: p.length - 1, ang: Math.atan2(l[1] - q[1], l[0] - q[0]) };
  }
  function demoPaint(c, plan, t) {
    if (!plan || !plan.items.length) return false;
    let playing = false;
    c.save(); c.lineCap = c.lineJoin = "round"; c.setLineDash([]);
    let tip = null;
    for (const it of plan.items) {
      if (t < it.t0) continue;
      const raw = Math.min(1, (t - it.t0) / it.dur), f = raw < 0.5 ? 2 * raw * raw : 1 - Math.pow(-2 * raw + 2, 2) / 2;
      const pa = pointAt(it, f);
      c.beginPath(); c.moveTo(it.p[0][0], it.p[0][1]); for (let i = 1; i <= pa.i && i < it.p.length; i++) c.lineTo(it.p[i][0], it.p[i][1]); c.lineTo(pa.x, pa.y);
      c.strokeStyle = "rgba(255,120,200,0.30)"; c.lineWidth = 11; c.stroke();
      c.strokeStyle = "rgba(255,160,215,0.65)"; c.lineWidth = 5; c.stroke();
      c.strokeStyle = "rgba(255,255,255,0.95)"; c.lineWidth = 1.8; c.stroke();
      if (raw < 1) { playing = true; tip = pa; }
      else if (it === plan.items[plan.items.length - 1] && t - it.t0 - it.dur < 0.5) { tip = pa; playing = true; }
    }
    if (tip) { // ghost pencil with a direction arrow
      c.save(); c.translate(tip.x, tip.y);
      c.save(); c.rotate(tip.ang); c.fillStyle = "rgba(255,255,255,0.92)"; c.strokeStyle = "rgba(201,63,176,0.9)"; c.lineWidth = 1.6; c.beginPath(); c.moveTo(15, 0); c.lineTo(8, -5.5); c.lineTo(8, 5.5); c.closePath(); c.fill(); c.stroke(); c.restore();
      c.rotate(-0.95); c.globalAlpha = 0.72;
      c.fillStyle = "#ffd84d"; c.fillRect(2, -3.4, 34, 6.8);
      c.fillStyle = "#ff9ecb"; c.fillRect(34, -3.4, 8, 6.8);
      c.fillStyle = "#ffe9c2"; c.beginPath(); c.moveTo(2, -3.4); c.lineTo(-9, 0); c.lineTo(2, 3.4); c.closePath(); c.fill();
      c.fillStyle = "#7a3fd1"; c.beginPath(); c.moveTo(-5, -1.3); c.lineTo(-9, 0); c.lineTo(-5, 1.3); c.closePath(); c.fill();
      c.restore();
    }
    c.restore();
    return playing;
  }

  function path(c, s) {
    c.beginPath();
    if (s.t === "c") c.arc(s.x, s.y, s.r, 0, 2 * Math.PI);
    else if (s.t === "e") c.ellipse(s.x, s.y, s.rx, s.ry, s.rot * D, 0, 2 * Math.PI);
    else if (s.t === "a") c.arc(s.x, s.y, s.r, s.a0 * D, s.a1 * D);
    else if (s.t === "p") {
      c.moveTo(s.pts[0][0], s.pts[0][1]);
      for (let i = 1; i < s.pts.length; i++) c.lineTo(s.pts[i][0], s.pts[i][1]);
      if (s.z) c.closePath();
    } else if (s.t === "s") {
      // Catmull-Rom spline through the points
      const p = s.pts; c.moveTo(p[0][0], p[0][1]);
      for (let i = 0; i < p.length - 1; i++) {
        const p0 = p[i - 1] || p[i], p1 = p[i], p2 = p[i + 1], p3 = p[i + 2] || p2;
        c.bezierCurveTo(p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6, p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6, p2[0], p2[1]);
      }
      if (s.z) c.closePath();
    }
  }
  function startPoint(s) {
    if (s.t === "c") return [s.x, s.y - s.r];
    if (s.t === "e") { const r = s.rot * D; return [s.x + Math.sin(r) * s.ry, s.y - Math.cos(r) * s.ry]; }
    if (s.t === "a") return [s.x + Math.cos(s.a0 * D) * s.r, s.y + Math.sin(s.a0 * D) * s.r];
    return s.pts[0];
  }
  // step: index of the current step (earlier steps drawn faint); step >= steps.length means "all finished".
  function paintGuide(c, lesson, step, t) {
    if (!lesson) return;
    c.save();
    c.translate(0, lesson.dy || 0);
    c.lineCap = "round"; c.lineJoin = "round";
    c.setLineDash([]);
    const shadeStage = step >= lesson.steps.length - 1;
    c.globalAlpha = shadeStage ? 0.3 : 1; // Color & Shade: the construction lines fade down to ~15%
    c.strokeStyle = "rgba(160,140,205,0.5)"; c.lineWidth = 2;
    for (let i = 0; i < Math.min(step, lesson.steps.length); i++) for (const s of lesson.steps[i].shapes) { path(c, s); c.stroke(); }
    c.globalAlpha = 1;
    const cur = lesson.steps[step];
    if (cur) {
      c.strokeStyle = "rgba(255,143,199,0.28)"; c.lineWidth = 9;
      for (const s of cur.shapes) { path(c, s); c.stroke(); }
      c.strokeStyle = "#c93fb0"; c.lineWidth = 3; c.setLineDash([9, 7]); c.lineDashOffset = -(t || 0) * 16;
      for (const s of cur.shapes) { path(c, s); c.stroke(); }
      c.setLineDash([]);
      const pulse = 1 + 0.22 * Math.sin((t || 0) * 5);
      for (const s of cur.shapes) {
        const [x, y] = startPoint(s);
        c.fillStyle = "#fff"; c.beginPath(); c.arc(x, y, 6.5 * pulse, 0, 2 * Math.PI); c.fill();
        c.fillStyle = "#7a3fd1"; c.beginPath(); c.arc(x, y, 4 * pulse, 0, 2 * Math.PI); c.fill();
      }
    }
    c.restore();
  }
  window.DrawLessons = { list: LIST, byId: Object.fromEntries(LIST.map((l) => [l.id, l])), paintGuide, PACKS, STAGES, demoPlan, demoPaint, stepTargets };
})();
