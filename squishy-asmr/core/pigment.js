/* StudioCore: Pigment strokes + Hide Tools.
   Directional utensils (Chisel Marker, Colored Pencil, Paintbrush, Waxy Crayon) follow the smoothed pointer direction
   atan2(dy, dx). Each continuous stroke is built as ONE coverage mask (max blend, so crossing yourself inside a stroke
   never makes dark seams), then composited onto the paint layer from the pre-stroke snapshot:
   - Even (touch-up): pixels already holding this color stay exactly as they are; only lighter or missed spots rise to
     the stroke tone, so filling a missed gap leaves zero dark halo.
   - Layer (shade): every lifted pass glazes over the last (multiply deposit), deepening in gentle steps and capped at a
     rich shade of the color (never muddy black).
   Tap-to-Fill, line art (drawn on top by the host), Eraser and Undo are untouched. 100% on-device. */
(function () {
  "use strict";
  var S = window.StudioCore = window.StudioCore || {};
  var UT = {
    marker: { name: "Chisel Marker", flow: 0.8, glaze: 0.07, kref: 0.92, kr: 4 },
    pencil: { name: "Colored Pencil", flow: 0.56, glaze: 0.05, kref: 0.5, kr: 5 },
    brush: { name: "Paintbrush", flow: 0.68, glaze: 0.06, kref: 0.6, kr: 5 },
    crayon: { name: "Waxy Crayon", flow: 0.76, glaze: 0.06, kref: 0.66, kr: 8 }
  };
  var MAP = { marker: "marker", pencil: "pencil", crayon: "crayon", pastel: "crayon", brush: "brush", oil: "brush" };
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function sstep(a, b, x) { var t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }
  function h2(x, y, s) {
    var n = (Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(s | 0, 1442695041)) | 0;
    n = Math.imul(n ^ (n >>> 13), 1274126177); n ^= n >>> 16; return (n >>> 0) / 4294967296;
  }
  function vn(x, y, s) {
    var xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi;
    fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy);
    var a = h2(xi, yi, s), b = h2(xi + 1, yi, s), c = h2(xi, yi + 1, s), d = h2(xi + 1, yi + 1, s);
    return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
  }
  var maskBuf = null;
  function getMask(n) { if (!maskBuf || maskBuf.length !== n) maskBuf = new Uint8Array(n); return maskBuf; }

  // o: { w, h, base: ImageData (full layer before the stroke), rgb, opacity, utensil, mode "even"|"layer", size (px), seed, region (Uint8Array w*h, nonzero = allowed) | null, nib (radians) | null }
  function begin(o) {
    var u = UT[o.utensil] || UT.marker, a = clamp(o.opacity == null ? 1 : o.opacity, 0.05, 1) * u.flow, rgb = o.rgb;
    var T = [0, 1, 2].map(function (k) { return 255 - (255 - rgb[k]) * a; });
    var st = {
      w: o.w, h: o.h, base: o.base, rgb: rgb, ut: UT[o.utensil] ? o.utensil : "marker", u: u, a: a, T: T,
      M: T.map(function (t) { return (t / 255) * (1 - u.glaze); }),
      F: rgb.map(function (c) { return c * 0.58; }),
      mode: o.mode === "layer" ? "layer" : "even", size: Math.max(1.5, o.size || 12), seed: (o.seed | 0) || 7,
      region: o.region || null, nib: o.nib != null ? o.nib : -Math.PI / 4,
      mask: getMask(o.w * o.h), last: null, dx: 1, dy: 0, hasDir: false, dist: 0,
      d0: o.w, d1: o.h, d2: -1, d3: -1, b0: o.w, b1: o.h, b2: -1, b3: -1, stamps: 0
    };
    return st;
  }
  function grow(st, x0, y0, x1, y1) {
    if (x0 < st.d0) st.d0 = x0; if (y0 < st.d1) st.d1 = y0; if (x1 > st.d2) st.d2 = x1; if (y1 > st.d3) st.d3 = y1;
    if (x0 < st.b0) st.b0 = x0; if (y0 < st.b1) st.b1 = y0; if (x1 > st.b2) st.b2 = x1; if (y1 > st.b3) st.b3 = y1;
  }
  // stamp one short sub-segment a->b with direction (c, s) into the stroke mask (max blend)
  function stamp(st, ax, ay, bx, by, pa, pb, c, s, distA) {
    var W = st.w, H = st.h, m = st.mask, reg = st.region, ut = st.ut, size = st.size, seed = st.seed;
    var dx = bx - ax, dy = by - ay, L2 = dx * dx + dy * dy, len = Math.sqrt(L2);
    var R, hx = 0, hy = 0, n1x = 0, n1y = 0;
    if (ut === "marker") {
      var pf = clamp(Math.max(pa, pb), 0.5, 1.5);
      hx = size * 0.5 * pf; hy = Math.max(1.1, size * 0.13); n1x = Math.cos(st.nib); n1y = Math.sin(st.nib);
      R = Math.sqrt(hx * hx + hy * hy) + 1.5;
    } else {
      var k = ut === "pencil" ? 0.3 : 0.5; R = size * k * Math.max(pa, pb) * 1.15 + 2;
    }
    var x0 = Math.max(0, Math.floor(Math.min(ax, bx) - R)), y0 = Math.max(0, Math.floor(Math.min(ay, by) - R));
    var x1 = Math.min(W - 1, Math.ceil(Math.max(ax, bx) + R)), y1 = Math.min(H - 1, Math.ceil(Math.max(ay, by) + R));
    if (x1 < x0 || y1 < y0) return;
    grow(st, x0, y0, x1, y1); st.stamps++;
    var DX = dx * n1x + dy * n1y, DY = -dx * n1y + dy * n1x;
    var taperLen = size * 1.3;
    for (var y = y0; y <= y1; y++) {
      var py = y + 0.5, row = y * W;
      for (var x = x0; x <= x1; x++) {
        var idx = row + x; if (reg && !reg[idx]) continue;
        var px = x + 0.5, rx = px - ax, ry = py - ay, cov = 0;
        if (ut === "marker") {
          // chisel nib (rotated rectangle) swept along the segment: wide ribbon across the nib, hairline along it
          var X = rx * n1x + ry * n1y, Y = -rx * n1y + ry * n1x, best = 1e9, cand = [0, 1];
          if (DX) cand.push(X / DX); if (DY) cand.push(Y / DY);
          for (var s1 = -1; s1 <= 1; s1 += 2) for (var s2 = -1; s2 <= 1; s2 += 2) { var den = s2 * DY - s1 * DX; if (den) cand.push((s2 * Y - s1 * X + hx - hy) / den); }
          for (var ci = 0; ci < cand.length; ci++) {
            var t = clamp(cand[ci], 0, 1), ex = Math.abs(X - t * DX) - hx, ey = Math.abs(Y - t * DY) - hy, e = ex > ey ? ex : ey;
            if (e < best) best = e;
          }
          if (best >= 0.5) continue;
          var inside = clamp(0.5 - best, 0, 1), edge = clamp(1 + best / 2.2, 0, 1);
          var gv0 = -rx * s + ry * c, streak = vn(gv0 * 0.45 + 50, (distA + rx * c + ry * s) * 0.015, seed);
          cov = inside * (0.86 + 0.1 * edge + 0.04 * streak);
        } else {
          var tt = L2 > 1e-6 ? clamp((rx * dx + ry * dy) / L2, 0, 1) : 0, qx = rx - dx * tt, qy = ry - dy * tt, dist = Math.sqrt(qx * qx + qy * qy);
          var p = pa + (pb - pa) * tt, along = distA + tt * len, gu = px * c + py * s, gv = -px * s + py * c;
          if (ut === "pencil") {
            var r = Math.max(1.2, size * 0.3 * p); if (dist > r + 1) continue;
            var edgeP = clamp((r - dist) / (r * 0.35 + 0.8), 0, 1);
            var grain = vn(gu * 0.1, gv * 0.95, seed) * 0.5 + vn(px * 0.6, py * 0.6, 7) * 0.35 + vn(gu * 0.35, gv * 2.2, seed + 9) * 0.15;
            cov = edgeP * (0.08 + 0.9 * sstep(0.3, 0.7, grain + 0.1));
          } else if (ut === "crayon") {
            var rc = Math.max(1.5, size * 0.5 * p), side = (qx * -s + qy * c) >= 0 ? 1 : -1;
            var rough = rc * (0.86 + 0.16 * vn(along * 0.09, side * 5 + 20, seed));
            if (dist > rough + 1) continue;
            var edgeC = clamp(rough - dist + 0.5, 0, 1);
            var tooth = vn(px * 0.34, py * 0.34, 11) * 0.45 + vn(gu * 0.05, gv * 0.6, seed + 3) * 0.55;
            cov = edgeC * (0.05 + 0.93 * sstep(0.36, 0.5, tooth));
          } else {
            var taper = clamp(0.4 + 0.6 * (along / taperLen), 0.4, 1), rb = Math.max(1.5, size * 0.5 * p * taper);
            if (dist > rb + 0.5) continue;
            // bristle lanes run along the smoothed stroke direction (perpendicular offset), caps only feather
            var vperp = -rx * s + ry * c, vnrm = clamp(vperp / rb, -1, 1), av = Math.max(Math.abs(vnrm), dist / rb);
            along = distA + rx * c + ry * s;
            var N = 9, lane = (vnrm + 1) * N * 0.5, sid = Math.min(N - 1, Math.floor(lane)), fr = lane - sid;
            var ridge = 0.5 + 0.5 * Math.cos((fr - 0.5) * Math.PI * 1.6), inten = 0.62 + 0.38 * h2(sid, 3, seed);
            var dry = sstep(0.18, 0.42, vn(along * 0.035, sid * 7.3, seed + 5));
            var feather = 1 - sstep(0.7, 1, av), pool = 1 + 0.2 * sstep(0.55, 0.85, av) * feather;
            cov = feather * (0.34 + 0.66 * ridge * inten) * (0.45 + 0.55 * dry) * pool;
          }
        }
        if (cov <= 0) continue;
        var v = cov >= 1 ? 255 : (cov * 255 + 0.5) | 0;
        if (v > m[idx]) m[idx] = v;
      }
    }
  }
  // add one input point (x, y in layer pixels, p = pressure width factor)
  function point(st, x, y, p) {
    p = p > 0 ? p : 1;
    if (!st.last) { st.last = { x: x, y: y, p: p }; stamp(st, x, y, x, y, p, p, st.dx, st.dy, 0); return; }
    var l = st.last, dx = x - l.x, dy = y - l.y, len = Math.sqrt(dx * dx + dy * dy);
    if (len < 0.25) return;
    var ux = dx / len, uy = dy / len, step = Math.max(1.5, st.size * 0.22), n = Math.max(1, Math.ceil(len / step));
    for (var i = 1; i <= n; i++) {
      var t0 = (i - 1) / n, t1 = i / n, sl = len / n;
      // distance-based smoothing of the direction vector: curves stay smooth, no jitter or stair-steps
      if (!st.hasDir) { st.dx = ux; st.dy = uy; st.hasDir = true; }
      else { var k = 1 - Math.exp(-sl / (st.size * 0.35 + 2.5)); st.dx += (ux - st.dx) * k; st.dy += (uy - st.dy) * k; var nn = Math.sqrt(st.dx * st.dx + st.dy * st.dy) || 1; st.dx /= nn; st.dy /= nn; }
      stamp(st, l.x + dx * t0, l.y + dy * t0, l.x + dx * t1, l.y + dy * t1, l.p + (p - l.p) * t0, l.p + (p - l.p) * t1, st.dx, st.dy, st.dist);
      st.dist += sl;
    }
    st.last = { x: x, y: y, p: p };
  }
  // Even mode: how much of THIS color already sits around each pixel (box mean, 9 to 17 px wide per utensil, of same-color coverage on the
  // pre-stroke layer). Areas that are already colored keep their exact pixels (texture included); missed spots fill.
  function evenWeights(st, x0, y0, x1, y1) {
    var KR = st.u.kr || 4, W = st.w, H = st.h, bd = st.base.data, T = st.T, t0 = 255 - T[0], t1 = 255 - T[1], t2 = 255 - T[2], tt = t0 * t0 + t1 * t1 + t2 * t2, tl = Math.sqrt(tt);
    var X0 = Math.max(0, x0 - KR), Y0 = Math.max(0, y0 - KR), X1 = Math.min(W - 1, x1 + KR), Y1 = Math.min(H - 1, y1 + KR), pw = X1 - X0 + 1, ph = Y1 - Y0 + 1;
    var sum = new Float32Array((pw + 1) * (ph + 1));
    for (var y = 0; y < ph; y++) {
      var acc = 0, bi = ((y + Y0) * W + X0) * 4;
      for (var x = 0; x < pw; x++, bi += 4) {
        var k = 0, al = bd[bi + 3] / 255, v0 = (255 - bd[bi]) * al, v1 = (255 - bd[bi + 1]) * al, v2 = (255 - bd[bi + 2]) * al, vv = v0 * v0 + v1 * v1 + v2 * v2;
        if (vv >= 9 && tt >= 4) { var dot = v0 * t0 + v1 * t1 + v2 * t2; if (dot / (Math.sqrt(vv) * tl) > 0.9) k = Math.min(1.5, dot / tt); }
        acc += k; sum[(y + 1) * (pw + 1) + x + 1] = sum[y * (pw + 1) + x + 1] + acc;
      }
    }
    var bw = x1 - x0 + 1, bh = y1 - y0 + 1, wts = new Float32Array(bw * bh), kref = st.u.kref;
    for (var yy = 0; yy < bh; yy++) for (var xx = 0; xx < bw; xx++) {
      var ax = Math.max(0, xx + x0 - KR - X0), ay = Math.max(0, yy + y0 - KR - Y0), bx = Math.min(pw, xx + x0 + KR - X0 + 1), by = Math.min(ph, yy + y0 + KR - Y0 + 1);
      var mean = (sum[by * (pw + 1) + bx] - sum[ay * (pw + 1) + bx] - sum[by * (pw + 1) + ax] + sum[ay * (pw + 1) + ax]) / ((bx - ax) * (by - ay));
      wts[yy * bw + xx] = clamp((kref * 0.97 - mean) / (kref * 0.27), 0, 1);
    }
    return wts;
  }
  function compositeRect(st, x0, y0, x1, y1) {
    var W = st.w, bw = x1 - x0 + 1, bh = y1 - y0 + 1, out = new ImageData(bw, bh), od = out.data, bd = st.base.data, m = st.mask;
    var wts = st.mode === "layer" ? null : evenWeights(st, x0, y0, x1, y1);
    var T0 = st.T[0], T1 = st.T[1], T2 = st.T[2], M0 = st.M[0], M1 = st.M[1], M2 = st.M[2], F0 = st.F[0], F1 = st.F[1], F2 = st.F[2];
    var t0 = 255 - T0, t1 = 255 - T1, t2 = 255 - T2, tt = t0 * t0 + t1 * t1 + t2 * t2, tl = Math.sqrt(tt), layer = st.mode === "layer";
    for (var y = 0; y < bh; y++) {
      var bi = ((y + y0) * W + x0) * 4, mi = (y + y0) * W + x0, oi = y * bw * 4;
      for (var x = 0; x < bw; x++, bi += 4, mi++, oi += 4) {
        var al = bd[bi + 3], P0 = bd[bi], P1 = bd[bi + 1], P2 = bd[bi + 2];
        if (al < 255) { var fa = al / 255; P0 = P0 * fa + 255 * (1 - fa); P1 = P1 * fa + 255 * (1 - fa); P2 = P2 * fa + 255 * (1 - fa); }
        var mv = m[mi];
        if (!mv) { od[oi] = P0; od[oi + 1] = P1; od[oi + 2] = P2; od[oi + 3] = 255; continue; }
        var A = mv / 255, R0, R1, R2;
        if (layer) {
          R0 = P0 * (1 - A + A * M0); R1 = P1 * (1 - A + A * M1); R2 = P2 * (1 - A + A * M2);
          var f0 = P0 < F0 ? P0 : F0, f1 = P1 < F1 ? P1 : F1, f2 = P2 < F2 ? P2 : F2;
          if (R0 < f0) R0 = f0; if (R1 < f1) R1 = f1; if (R2 < f2) R2 = f2;
        } else {
          var f = A;
          if (tt >= 4) {
            var v0 = 255 - P0, v1 = 255 - P1, v2 = 255 - P2, vv = v0 * v0 + v1 * v1 + v2 * v2, wv = wts[y * bw + x];
            if (vv < 9) f = A * wv; // white paper: grain gaps inside an already-colored area stay; missed spots fill fully
            else {
              var dot = v0 * t0 + v1 * t1 + v2 * t2, cs = dot / (Math.sqrt(vv) * tl);
              if (cs > 0.9 && P0 <= T0 + 3 && P1 <= T1 + 3 && P2 <= T2 + 3) f = 0; // already at/deeper than this tone: leave it exactly
              else if (cs > 0.9) { var kk = dot / tt; f = kk >= A ? 0 : ((A - kk) / (1 - kk)) * wv; } // same color, lighter: lift only where still uncolored
            }
          }
          R0 = P0 + (T0 - P0) * f; R1 = P1 + (T1 - P1) * f; R2 = P2 + (T2 - P2) * f;
        }
        od[oi] = R0; od[oi + 1] = R1; od[oi + 2] = R2; od[oi + 3] = 255;
      }
    }
    return out;
  }
  // write the changed box (since the last flush) to the paint layer
  function flush(st, ctx) {
    if (st.d2 < st.d0 || st.d3 < st.d1) return false;
    var img = compositeRect(st, st.d0, st.d1, st.d2, st.d3);
    ctx.putImageData(img, st.d0, st.d1);
    st.d0 = st.w; st.d1 = st.h; st.d2 = -1; st.d3 = -1; return true;
  }
  function clearMask(st) {
    if (st.b2 < st.b0) return; var W = st.w, m = st.mask;
    for (var y = st.b1; y <= st.b3; y++) m.fill(0, y * W + st.b0, y * W + st.b2 + 1);
  }
  function end(st, ctx) { flush(st, ctx); clearMask(st); return st.b2 < st.b0 ? null : { x0: st.b0, y0: st.b1, x1: st.b2, y1: st.b3 }; }
  function cancel(st, ctx) {
    if (ctx && st.b2 >= st.b0) ctx.putImageData(st.base, 0, 0, st.b0, st.b1, st.b2 - st.b0 + 1, st.b3 - st.b1 + 1);
    clearMask(st);
  }
  S.Pigment = {
    utensils: UT, begin: begin, point: point, flush: flush, end: end, cancel: cancel,
    utensilFor: function (id) { return MAP[id] || null; },
    modeLabel: function (m) { return m === "layer" ? "Layer" : "Even"; }
  };

  // ---------- Hide Tools: one tap hides the studio chrome, a small floating pill brings it back.
  // o: { root (element that gets the class), cls, button (hide button), host (where the pill lives), pillText, pillClass, onChange(hidden) }
  S.HideTools = function (o) {
    var root = o.root || document.body, cls = o.cls || "tools-hidden", pill = document.createElement("button");
    pill.type = "button"; pill.className = o.pillClass || "show-tools-pill"; pill.textContent = o.pillText || "Show Tools";
    pill.setAttribute("aria-label", "Show the tools"); pill.hidden = true;
    (o.host || document.body).appendChild(pill);
    var api = {
      hidden: false, pill: pill,
      set: function (h) {
        h = !!h; if (h === api.hidden) return; api.hidden = h;
        root.classList.toggle(cls, h); pill.hidden = !h;
        if (o.button) { o.button.setAttribute("aria-pressed", String(h)); o.button.setAttribute("aria-expanded", String(!h)); }
        if (o.onChange) o.onChange(h);
        if (h) pill.focus({ preventScroll: true }); else if (o.button) o.button.focus({ preventScroll: true });
      },
      toggle: function () { api.set(!api.hidden); }
    };
    ["pointerdown", "pointerup", "touchstart"].forEach(function (ev) { pill.addEventListener(ev, function (e) { e.stopPropagation(); }, { passive: true }); });
    pill.addEventListener("click", function (e) { e.stopPropagation(); api.set(false); });
    if (o.button) { o.button.setAttribute("aria-pressed", "false"); o.button.addEventListener("click", function (e) { e.stopPropagation(); api.set(true); }); }
    return api;
  };
})();
