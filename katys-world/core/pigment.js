/* StudioCore: Pigment strokes v3 (unified real-media toolset) + Hide Tools.
   Directional utensils follow the smoothed pointer direction atan2(dy, dx). Each continuous stroke is built as ONE
   coverage mask (max blend, so crossing yourself inside a stroke never makes dark seams) plus two helper buffers
   (ink pool blobs and inner depth for wet-edge rims), then composited onto the paint layer from the pre-stroke snapshot:
   - Even (touch-up): pixels already holding this color stay exactly as they are (pools and rims too); only lighter or
     missed spots rise to the stroke tone, so filling a missed gap leaves zero dark halo.
   - Layer (shade): every lifted pass glazes over the last (multiply deposit), deepening in gentle steps and capped at a
     rich shade of the color (never muddy black).
   Real-media looks (v2):
   - Chisel Marker: thick/thin chisel ribbon as the stroke turns, ink pooling at start/stop and sharp corners, fiber feathered edges.
   - Colored Pencil: fine wax fibers along the stroke, tapered entry/exit tips, cold-press paper tooth that fills in across passes.
   - Paintbrush: individual bristle strands that bend with the path, wet-edge pigment ridge, paint load that runs out along a stroke.
   - Waxy Crayon: crumbling wax edges, coarse paper-valley skips on light strokes that pack in on layered passes.
   - Watercolor Wash (wet-edge bloom), Pastel Chalk (powdery scatter), Charcoal (gritty dry-brush drag), Calligraphy Nib (thick-down /
     thin-up broad edge), Glitter Gel Pen (glossy bead + metallic flecks), Soft Airbrush (dithered gaussian mist), Rainbow Brush
     (hue-cycling ribbon), Oil Paint Impasto (lit bristle ridges), Metallic Foil Pen (anisotropic sheen + glints), Color Blender
     (pulls neighbouring paint along the stroke, never across Stay-in-Lines), Neon Highlighter (fluorescent chisel + glow),
     Fine Splatter Mist (micro-droplets), Fine Pen and Dotted Stipple.
   v3 smoothing: raw pointer samples are curve-fitted (tangent-limited Catmull-Rom) and swept at <= max(0.75, r * 0.14) px sub-steps into
   max-coverage stroke buffers, so fast curves stay round and overlapping sub-segments never stack into dark joints or beads.
   v3: ONE unified toolset in every world (Katy's, Saige's and Melody's): only pages and themes differ.
   Tap-to-Fill, line art (drawn on top by the host), Eraser and Undo are untouched. 100% on-device. */
(function () {
  "use strict";
  var S = window.StudioCore = window.StudioCore || {};
  // flow: tone strength, glaze: Layer deepening per pass, kref: Even reference coverage, kr: Even box radius,
  // pool: ink pool blob strength, rim: [depth start, depth end, strength] wet-edge ridge, tail: exit taper length (x size)
  var UT = {
    marker: { name: "Chisel Marker", flow: 0.8, glaze: 0.07, kref: 0.9, kr: 4, pool: 0.3 },
    pencil: { name: "Colored Pencil", flow: 0.6, glaze: 0.05, kref: 0.35, kr: 7, tail: 1.7 },
    brush: { name: "Paintbrush", flow: 0.7, glaze: 0.06, kref: 0.27, kr: 7, rim: [0.03, 0.2, 120] },
    crayon: { name: "Waxy Crayon", flow: 0.78, glaze: 0.06, kref: 0.42, kr: 8 },
    wash: { name: "Watercolor Wash", flow: 0.66, glaze: 0.05, kref: 0.36, kr: 6, rim: [0.02, 0.24, 255] },
    chalk: { name: "Pastel Chalk", flow: 0.72, glaze: 0.05, kref: 0.44, kr: 7, soft: 0.16 },
    charcoal: { name: "Charcoal", flow: 0.84, glaze: 0.07, kref: 0.38, kr: 7, dark: 0.45 },
    nib: { name: "Calligraphy Nib", flow: 0.96, glaze: 0.08, kref: 0.9, kr: 3, pool: 0.42 },
    // v3 unified real-media set (same in every world)
    pen: { name: "Fine Pen", flow: 0.96, glaze: 0.08, kref: 0.9, kr: 3, keepLight: 0.01 },
    gelpen: { name: "Glitter Gel Pen", flow: 0.9, glaze: 0.07, kref: 0.8, kr: 3, rim: [0.0, 0.3, 80], opaque: 1, specK: 0.95 },
    airbrush: { name: "Soft Airbrush", flow: 0.62, glaze: 0.04, kref: 3, kr: 3, keepLight: 0.3 },
    rainbow: { name: "Rainbow Brush", flow: 0.9, glaze: 0.06, kref: 0.8, kr: 4, multi: 1 },
    impasto: { name: "Oil Paint (Impasto)", flow: 0.95, glaze: 0.06, kref: 0.7, kr: 5, opaque: 1, poolK: 0.42, specK: 0.5, floor: 0.45 },
    foil: { name: "Metallic Foil Pen", flow: 1, glaze: 0.07, kref: 0.6, kr: 4, opaque: 1, poolK: 0.55, specK: 0.9, floor: 0.34 },
    blender: { name: "Color Blender", flow: 1, glaze: 0, kref: 1, kr: 2, blend: 1 },
    neon: { name: "Neon Highlighter", flow: 0.66, glaze: 0.05, kref: 0.8, kr: 4, fluor: 1 },
    splatter: { name: "Fine Splatter Mist", flow: 0.88, glaze: 0.06, kref: 0.3, kr: 6, keepLight: 0.01 },
    stipple: { name: "Dotted Stipple", flow: 0.95, glaze: 0.08, kref: 0.3, kr: 5, keepLight: 0.01 }
  };
  // one shared id map for every world (only pages and themes differ between worlds)
  var MAP = { marker: "marker", pencil: "pencil", crayon: "crayon", pastel: "crayon", brush: "brush", oil: "brush",
    watercolor: "wash", chalk: "chalk", charcoal: "charcoal", calligraphy: "nib", pen: "pen", glitter: "gelpen", gelpen: "gelpen",
    airbrush: "airbrush", rainbow: "rainbow", impasto: "impasto", foil: "foil", smudge: "blender", blender: "blender",
    neon: "neon", splatter: "splatter", stipple: "stipple" };
  var RK = { pencil: 0.36, brush: 0.6, crayon: 0.64, wash: 0.68, chalk: 0.74, charcoal: 0.7, pen: 0.2, gelpen: 0.32, airbrush: 0.98, rainbow: 0.5, impasto: 0.6, foil: 0.36, blender: 0.55 };
  function hsl(h, s, l) { var a = s * Math.min(l, 1 - l); return [0, 8, 4].map(function (n) { var k = (n + h / 30) % 12; return Math.round(255 * (l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)))); }); }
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
  var maskBuf = null, poolBuf = null, depBuf = null, specBuf = null, hueBuf = null, dirBuf = null;
  function buf(b, n) { return b && b.length === n ? b : new Uint8Array(n); }

  // o: { w, h, base: ImageData (full layer before the stroke), rgb, opacity, utensil, mode "even"|"layer", size (px), seed, region (Uint8Array w*h, nonzero = allowed) | null, nib (radians) | null }
  function begin(o) {
    var key = UT[o.utensil] ? o.utensil : "marker", u = UT[key], a = clamp(o.opacity == null ? 1 : o.opacity, 0.05, 1) * u.flow, rgb = o.rgb;
    if (u.dark) rgb = rgb.map(function (c, k) { return Math.round(c + ([22, 18, 26][k] - c) * u.dark); });
    if (u.soft) rgb = rgb.map(function (c) { return Math.round(c + (255 - c) * u.soft); });
    if (u.fluor) { var mx = Math.max(rgb[0], rgb[1], rgb[2]), mn = Math.min(rgb[0], rgb[1], rgb[2]); if (mx - mn > 12) rgb = rgb.map(function (c) { return Math.round(((c - mn) / (mx - mn)) * 217 + 38); }); }
    var n = o.w * o.h; maskBuf = buf(maskBuf, n); poolBuf = buf(poolBuf, n); if (u.rim) depBuf = buf(depBuf, n);
    if (u.specK) specBuf = buf(specBuf, n); if (u.multi) hueBuf = buf(hueBuf, n); if (u.blend) dirBuf = buf(dirBuf, n);
    var LT = null, hue0 = 0;
    if (u.multi) {
      var r0 = rgb[0] / 255, g0 = rgb[1] / 255, b0 = rgb[2] / 255, M2 = Math.max(r0, g0, b0), m2 = Math.min(r0, g0, b0), hh = 0;
      if (M2 - m2 > 0.02) { hh = M2 === r0 ? ((g0 - b0) / (M2 - m2)) % 6 : M2 === g0 ? (b0 - r0) / (M2 - m2) + 2 : (r0 - g0) / (M2 - m2) + 4; hh = (hh * 60 + 360) % 360; }
      hue0 = Math.round(hh / 360 * 256) & 255; LT = new Float32Array(256 * 9);
      for (var hi = 0; hi < 256; hi++) { var cc = hsl(hi / 256 * 360, 0.88, 0.56); for (var kk = 0; kk < 3; kk++) { var tv = 255 - (255 - cc[kk]) * clamp(o.opacity == null ? 1 : o.opacity, 0.05, 1) * u.flow; LT[hi * 9 + kk] = tv; LT[hi * 9 + 3 + kk] = (tv / 255) * (1 - u.glaze); LT[hi * 9 + 6 + kk] = cc[kk] * 0.58; } }
    }
    var T = [0, 1, 2].map(function (k) { return 255 - (255 - rgb[k]) * a; }), rimL = null;
    if (u.rim) { rimL = new Uint8Array(256); for (var i = 1; i < 256; i++) rimL[i] = Math.round(u.rim[2] * (1 - sstep(u.rim[0], u.rim[1], i / 255))); }
    var st = {
      w: o.w, h: o.h, base: o.base, rgb: rgb, ut: key, u: u, a: a, T: T,
      M: T.map(function (t) { return (t / 255) * (1 - u.glaze); }),
      F: rgb.map(function (c) { return c * (u.floor || 0.58); }),
      mode: o.mode === "layer" ? "layer" : "even", size: Math.max(1.5, o.size || 12), seed: (o.seed | 0) || 7,
      region: o.region || null, nib: o.nib != null ? o.nib : -Math.PI / 4,
      mask: maskBuf, pool: poolBuf, dep: u.rim ? depBuf : null, rimL: rimL, spec: u.specK ? specBuf : null, hue: u.multi ? hueBuf : null, dirb: u.blend ? dirBuf : null, LT: LT, hue0: hue0,
      SL: u === UT.foil ? rgb.map(function (c) { return c + (255 - c) * 0.82; }) : [255, 252, 238], segs: u.tail ? [] : null, clip: null, endDist: -1,
      last: null, dx: 1, dy: 0, hasDir: false, kt: 0, dist: 0, pux: 0, puy: 0, hasPu: false,
      d0: o.w, d1: o.h, d2: -1, d3: -1, b0: o.w, b1: o.h, b2: -1, b3: -1, stamps: 0
    };
    return st;
  }
  function grow(st, x0, y0, x1, y1) {
    if (x0 < st.d0) st.d0 = x0; if (y0 < st.d1) st.d1 = y0; if (x1 > st.d2) st.d2 = x1; if (y1 > st.d3) st.d3 = y1;
    if (x0 < st.b0) st.b0 = x0; if (y0 < st.b1) st.b1 = y0; if (x1 > st.b2) st.b2 = x1; if (y1 > st.b3) st.b3 = y1;
  }
  function nibDims(st, pf) {
    var sz = st.size;
    return st.ut === "nib" ? [sz * 0.56 * pf, Math.max(0.6, sz * 0.035)] : st.ut === "neon" ? [sz * 0.55 * pf, Math.max(1.4, sz * 0.16)] : [sz * 0.5 * pf, Math.max(1.1, sz * 0.13)];
  }
  // stamp one short sub-segment a->b with direction (c, s) into the stroke buffers (max blend)
  function stamp(st, ax, ay, bx, by, pa, pb, c, s, distA) {
    if (st.segs && !st.clip) st.segs.push([ax, ay, bx, by, pa, pb, c, s, distA]);
    var W = st.w, H = st.h, m = st.mask, pool = st.pool, dep = st.dep, spec = st.spec, hue = st.hue, dirb = st.dirb, reg = st.region, ut = st.ut, size = st.size, seed = st.seed;
    var dx = bx - ax, dy = by - ay, L2 = dx * dx + dy * dy, len = Math.sqrt(L2), pm = Math.max(pa, pb);
    if (ut === "splatter" || ut === "stipple") { drops(st, ax, ay, dx, dy, len, c, s, distA, pm); return; }
    var R, hx = 0, hy = 0, n1x = 0, n1y = 0, chisel = ut === "marker" || ut === "nib" || ut === "neon", opq = !!st.u.opaque;
    var dbyte = ((Math.atan2(s, c) / 6.283185307 + 1) * 256) & 255;
    if (chisel) {
      var nd = nibDims(st, clamp(pm, 0.4, 1.5)); hx = nd[0]; hy = nd[1]; n1x = Math.cos(st.nib); n1y = Math.sin(st.nib);
      R = Math.sqrt(hx * hx + hy * hy) + 3;
    } else R = size * RK[ut] * pm + 3;
    var x0 = Math.max(0, Math.floor(Math.min(ax, bx) - R)), y0 = Math.max(0, Math.floor(Math.min(ay, by) - R));
    var x1 = Math.min(W - 1, Math.ceil(Math.max(ax, bx) + R)), y1 = Math.min(H - 1, Math.ceil(Math.max(ay, by) + R));
    var cl = st.clip; if (cl) { if (cl[0] > x0) x0 = cl[0]; if (cl[1] > y0) y0 = cl[1]; if (cl[2] < x1) x1 = cl[2]; if (cl[3] < y1) y1 = cl[3]; }
    if (x1 < x0 || y1 < y0) return;
    grow(st, x0, y0, x1, y1); st.stamps++;
    var DX = dx * n1x + dy * n1y, DY = -dx * n1y + dy * n1x, TL = size * (st.u.tail || 1.3), endD = st.endDist;
    var lj = h2(seed, 5, 77) * 1.7; // per-pass fiber phase (pencil)
    for (var y = y0; y <= y1; y++) {
      var py = y + 0.5, row = y * W;
      for (var x = x0; x <= x1; x++) {
        var idx = row + x; if (reg && !reg[idx]) continue;
        var px = x + 0.5, rx = px - ax, ry = py - ay, cov = 0, pv = 0, dv = 0, sv = 0, hv = -1, alongM = 0;
        if (chisel) {
          // chisel / broad nib (rotated rectangle) swept along the segment: wide ribbon across the nib, hairline along it
          var X = rx * n1x + ry * n1y, Y = -rx * n1y + ry * n1x, best = 1e9, cand = [0, 1];
          if (DX) cand.push(X / DX); if (DY) cand.push(Y / DY);
          for (var s1 = -1; s1 <= 1; s1 += 2) for (var s2 = -1; s2 <= 1; s2 += 2) { var den = s2 * DY - s1 * DX; if (den) cand.push((s2 * Y - s1 * X + hx - hy) / den); }
          for (var ci = 0; ci < cand.length; ci++) {
            var t = clamp(cand[ci], 0, 1), ex = Math.abs(X - t * DX) - hx, ey = Math.abs(Y - t * DY) - hy, e = ex > ey ? ex : ey;
            if (e < best) best = e;
          }
          if (ut === "nib") {
            if (best >= 0.5) continue;
            cov = clamp(0.5 - best, 0, 1);
          } else if (ut === "neon") {
            // fluorescent chisel: flat luminous ink + a soft glow just outside the edge
            if (best >= 0.5) { if (best < 7) cov = 0.2 * Math.exp(-best / 2.2) * (1 - best / 7); else continue; }
            else cov = Math.max(0.2, clamp(0.5 - best, 0, 1) * 0.94);
          } else {
            var fib = vn(px * 0.55 + 40, py * 0.55, seed + 12), ef = best - (fib - 0.45) * 0.9; // isotropic world-space felt edge: identical in every overlapping sub-segment
            if (ef >= 0.5) {
              // stray felt fibers just outside the edge
              if (best < 2.4 && fib > 0.7) cov = 0.5 * sstep(0.7, 0.95, fib) * clamp(1 - best / 2.4, 0, 1); else continue;
            } else {
              cov = clamp(0.5 - ef, 0, 1) * 0.95; // flat ink, monotone in distance: overlapping sub-segments never stack into dark joints
            }
          }
        } else {
          var tt = L2 > 1e-6 ? clamp((rx * dx + ry * dy) / L2, 0, 1) : 0, qx = rx - dx * tt, qy = ry - dy * tt, dist = Math.sqrt(qx * qx + qy * qy);
          var p = pa + (pb - pa) * tt, along = distA + tt * len, gu = px * c + py * s, gv = -px * s + py * c, vperp = -rx * s + ry * c;
          if (ut === "pencil") {
            var tf = 0.3 + 0.7 * sstep(0, TL, along); if (endD >= 0) tf = Math.min(tf, 0.3 + 0.7 * sstep(0, TL, endD - along));
            var r = Math.max(1.1, size * 0.3 * p * tf); if (dist > r + 1) continue;
            var edgeP = clamp((r - dist) / (r * 0.3 + 0.8), 0, 1);
            var lane = (vperp + 64) / 1.75 + lj, li = Math.floor(lane), fr = lane - li;
            var fibr = (1 - Math.abs(fr - 0.5) * 2) * (0.45 + 0.55 * h2(li, 3, seed)) * sstep(0.25, 0.55, vn(along * 0.09, li * 3.1, seed + 2));
            var paper = vn(px * 0.42, py * 0.42, 7) * 0.62 + vn(px * 1.15, py * 1.15, 8) * 0.38, swell = vn(px * 0.07, py * 0.07, 6);
            var dens = 0.4 * fibr + 0.42 * paper + 0.16 * swell + 0.16 * (vn(px * 0.5, py * 0.5, seed + 5) - 0.5) + 0.06 * (p - 1);
            cov = edgeP * (0.08 + 0.9 * sstep(0.2, 0.5, dens)) * (0.5 + 0.5 * tf);
          } else if (ut === "crayon") {
            var rc = Math.max(1.5, size * 0.5 * p), side = vperp >= 0 ? 1 : -1;
            var crumb = vn(along * 0.11, side * 5 + 20, seed) * 0.6 + vn(px * 0.42, py * 0.42, seed + 4) * 0.4;
            var rough = rc * (0.8 + 0.26 * crumb);
            if (dist > rough + 0.5) {
              // crumbs of wax broken off just past the edge
              if (dist < rc * 1.2 && vn(px * 0.8, py * 0.8, seed + 8) > 0.8) cov = 0.75; else continue;
            } else {
              var edgeC = clamp(rough - dist + 0.5, 0, 1);
              var tooth = vn(px * 0.3, py * 0.3, 11) * 0.4 + vn(px * 0.68, py * 0.68, 12) * 0.12 + vn(px * 0.1, py * 0.1, 13) * 0.12 + vn(gu * 0.035, gv * 0.62, seed + 3) * 0.36;
              var th = 0.36 - 0.1 * (p - 1);
              cov = edgeC * (0.05 + 0.93 * sstep(th, th + 0.11, tooth + (vn(px * 0.36, py * 0.36, seed + 7) - 0.5) * 0.12)) * (0.8 + 0.12 * sstep(0.35, 0.75, tooth) + 0.08 * vn(gu * 0.05, gv * 0.9, seed + 9));
            }
          } else if (ut === "brush") {
            alongM = distA + rx * c + ry * s;
            var load = Math.exp(-Math.max(0, alongM) / (size * 30)), ent = 0.22 + 0.78 * sstep(-size * 0.2, size * 1.4, alongM);
            var rb = Math.max(1.5, size * 0.5 * p * ent * (0.76 + 0.24 * load));
            if (dist > rb + 0.6) continue;
            var vnrm = clamp(vperp / rb, -1, 1), av = Math.max(Math.abs(vnrm), dist / rb);
            var N = 13, ln = (vnrm + 1) * N * 0.5 + (vn(alongM * 0.02, 3, seed) - 0.5) * 0.5, sid = Math.floor(ln), fb = ln - sid;
            var prof = Math.sqrt(Math.sin(clamp(fb, 0, 1) * Math.PI)), inten = 0.5 + 0.5 * h2(sid, 3, seed), bend = sstep(0.2, 0.7, rb * st.kt);
            prof += (0.78 - prof) * bend; inten += (0.78 - inten) * bend; // tight turns: bristles splay and smear instead of fanning
            var dth = 0.12 + 0.5 * (1 - load) * (0.4 + 0.6 * h2(sid, 9, seed));
            var dry = sstep(dth, dth + 0.2, vn(alongM * 0.03, sid * 7.3, seed + 5));
            var strk = 0.82 + 0.18 * vn(alongM * 0.22, ln * 2.3, seed + 6);
            var feather = 1 - sstep(0.84, 1, av);
            cov = feather * (0.74 + 0.26 * prof * inten * strk) * (0.8 + 0.2 * dry); // silky body, bristle grain kept subtle
            dv = 1 - av;
            
          } else if (ut === "pen") {
            var rp = Math.max(0.8, size * 0.14 * p); if (dist > rp + 0.6) continue;
            cov = clamp(rp - dist + 0.5, 0, 1);
          } else if (ut === "gelpen") {
            var rg = Math.max(1.2, size * 0.26 * p); if (dist > rg + 0.6) continue;
            cov = clamp(rg - dist + 0.5, 0, 1) * 0.97; dv = Math.max(0.004, 1 - dist / rg);
            var lit = (vperp / rg) * (0.6 * s - 0.8 * c); // + where the ink bead faces the light (up-left)
            sv = 0.2 * (1 - sstep(0.06, 0.22, Math.abs(lit - 0.42)));
            var gx = (px * 0.55) | 0, gy = (py * 0.55) | 0, hf = h2(gx, gy, seed + 51);
            if (hf > 0.9 && dist < rg * 0.9) sv = Math.max(sv, 0.55 + 0.45 * h2(gx, gy, seed + 52)); // metallic glitter flecks
          } else if (ut === "airbrush") {
            var ra = Math.max(2, size * 0.7 * p), qa = dist / ra; if (qa > 1.35) continue;
            var qa2 = qa * qa; cov = Math.exp(-2.6 * qa2 * qa2) - 0.0002 + (h2(x, y, seed + 61) - 0.5) / 170; // flat-top super-gaussian mist (overlapping passes merge without ridges), dithered (no banding)
          } else if (ut === "rainbow") {
            var rr = Math.max(1.5, size * 0.45 * p); if (dist > rr + 0.6) continue;
            cov = clamp(rr - dist + 0.5, 0, 1) * 0.96;
            hv = (st.hue0 + ((along * 256 / (size * 16)) | 0)) & 255;
          } else if (ut === "impasto") {
            alongM = distA + rx * c + ry * s;
            var ri = Math.max(1.5, size * 0.52 * p * (0.35 + 0.65 * sstep(-size * 0.2, size * 0.9, alongM)));
            if (dist > ri + 0.6) continue;
            var vi = clamp(vperp / ri, -1, 1), NI = 8, li2 = (vi + 1) * NI * 0.5 + (vn(alongM * 0.03, 5, seed) - 0.5) * 0.7, si = Math.floor(li2), fi = li2 - si;
            var amp = 0.55 + 0.45 * h2(si, 4, seed), drag = 0.75 + 0.25 * vn(alongM * 0.09, li2 * 2.1, seed + 8);
            var slope = Math.cos(fi * Math.PI) * amp * drag, shade = -slope * (0.6 * s - 0.8 * c);
            var fe = 1 - sstep(0.86, 1, Math.max(Math.abs(vi), dist / ri));
            cov = fe * (0.9 + 0.1 * Math.sin(fi * Math.PI) * amp);
            sv = Math.max(0, shade) * 0.75 * fe; pv = Math.max(0, -shade) * 0.8 * fe;
            if (Math.abs(vi) > 0.8) pv = Math.max(pv, 0.45 * sstep(0.8, 0.95, Math.abs(vi)) * fe); // thick paint ridge at the edges
          } else if (ut === "foil") {
            var rf = Math.max(1.2, size * 0.3 * p); if (dist > rf + 0.6) continue;
            cov = clamp(rf - dist + 0.5, 0, 1);
            var alongF = distA + rx * c + ry * s, vf = vperp / rf;
            var sh = Math.sin(vf * 2.3 + (vn(alongF * 0.022, 2, seed) - 0.5) * 6 + (vn(alongF * 0.12, vf * 2, seed + 3) - 0.5) * 1.1);
            sv = sh > 0 ? sh * sh * 0.8 : 0; pv = sh < 0 ? -sh * 0.8 : 0;
            if (h2((px * 0.7) | 0, (py * 0.7) | 0, seed + 71) > 0.965 && dist < rf * 0.85) { sv = 1; pv = 0; } // specular micro-glints
          } else if (ut === "blender") {
            var rbn = Math.max(1.5, size * 0.5 * p), qb = dist / rbn; if (qb > 1) continue;
            cov = 1 - sstep(0.4, 1, qb);
          } else if (ut === "wash") {
            var rw = size * 0.5 * p * (0.86 + 0.3 * vn(px * 0.045, py * 0.045, seed + 1)), dw = (rw - dist) / rw;
            if (dw <= 0) continue;
            var mot = vn(px * 0.05, py * 0.05, seed) * 0.6 + vn(px * 0.19, py * 0.19, seed + 2) * 0.4;
            cov = sstep(0, 0.05, dw) * (0.34 + 0.2 * mot);
            dv = dw;
          } else if (ut === "chalk") {
            var rq = Math.max(1.5, size * 0.5 * p), q = dist / rq;
            if (q > 1.45) continue;
            var inner = 1 - sstep(0.72, 1.04, q + (vn(along * 0.1, vperp > 0 ? 9 : 19, seed) - 0.5) * 0.2);
            var tq = vn(px * 0.3, py * 0.3, 21) * 0.6 + vn(px * 0.95, py * 0.95, 22) * 0.4;
            var velvet = sstep(0.22, 0.62, tq + 0.18 * (vn(gu * 0.08, gv * 0.45, seed) - 0.5));
            cov = inner * (0.2 + 0.62 * velvet);
            var sp = (1 - sstep(0.8, 1.45, q)) * 0.55;
            if (sp > 0 && h2((px * 0.62) | 0, (py * 0.62) | 0, seed + 17) < sp * 0.5) cov = Math.max(cov, 0.3 + 0.3 * h2(x, y, seed + 18));
          } else { // charcoal
            var rh = Math.max(1.5, size * 0.5 * p), qh = dist / rh;
            if (qh > 1.32) continue;
            var eh = 1 - sstep(0.62, 1.1, qh + (vn(along * 0.08, vperp > 0 ? 3 : 13, seed) - 0.5) * 0.32);
            var drag = vn(gu * 0.028, gv * 1.1, seed + 2), grit = vn(px * 0.5, py * 0.5, 31) * 0.6 + vn(px * 1.3, py * 1.3, 32) * 0.4;
            cov = eh * (0.05 + 0.95 * sstep(0.37, 0.54, drag * 0.5 + grit * 0.5));
            var dust = (1 - sstep(0.85, 1.32, qh)) * 0.16 * grit; if (dust > cov) cov = dust;
          }
        }
        var v = cov >= 1 ? 255 : cov > 0 ? (cov * 255 + 0.5) | 0 : 0;
        if (opq) {
          // opaque media: the newest layer of ink/paint sits on top (its sheen replaces what it covers)
          if (v > 0 && v + 3 >= m[idx]) { if (v > m[idx]) m[idx] = v; pool[idx] = (pv * 255 + 0.5) | 0; if (spec) spec[idx] = (sv * 255 + 0.5) | 0; }
          if (dep && dv > 0) { var dd8 = dv >= 1 ? 255 : Math.max(1, (dv * 255 + 0.5) | 0); if (dd8 > dep[idx]) dep[idx] = dd8; }
          continue;
        }
        if (v > 0) { if (hue && hv >= 0 && (m[idx] < 96 || v > m[idx] + 90)) hue[idx] = hv; if (v >= m[idx]) { if (dirb) dirb[idx] = dbyte; } if (v > m[idx]) m[idx] = v; }
        if (pv > 0) { var w8 = (pv * 255 + 0.5) | 0; if (w8 > pool[idx]) pool[idx] = w8; }
        if (spec && sv > 0) { var s8 = (sv * 255 + 0.5) | 0; if (s8 > spec[idx]) spec[idx] = s8; }
        if (dep && dv > 0) { var d8 = dv >= 1 ? 255 : Math.max(1, (dv * 255 + 0.5) | 0); if (d8 > dep[idx]) dep[idx] = d8; }
      }
    }
  }
  // micro-droplet spray (Fine Splatter Mist) and pen dots (Dotted Stipple): discrete round marks, deterministic per stroke
  function disc(st, cx, cy, r, k, ring, gloss) {
    var W = st.w, H = st.h, m = st.mask, pool = st.pool, spec = st.spec, reg = st.region, R = r + 1.2, cl = st.clip;
    var x0 = Math.max(0, Math.floor(cx - R)), y0 = Math.max(0, Math.floor(cy - R)), x1 = Math.min(W - 1, Math.ceil(cx + R)), y1 = Math.min(H - 1, Math.ceil(cy + R));
    if (cl) { if (cl[0] > x0) x0 = cl[0]; if (cl[1] > y0) y0 = cl[1]; if (cl[2] < x1) x1 = cl[2]; if (cl[3] < y1) y1 = cl[3]; }
    if (x1 < x0 || y1 < y0) return; grow(st, x0, y0, x1, y1);
    for (var y = y0; y <= y1; y++) for (var x = x0; x <= x1; x++) {
      var idx = y * W + x; if (reg && !reg[idx]) continue;
      var ddx = x + 0.5 - cx, ddy = y + 0.5 - cy, d = Math.sqrt(ddx * ddx + ddy * ddy), cv = clamp(r - d + 0.5, 0, 1) * k;
      if (cv <= 0) continue;
      var v = (cv * 255 + 0.5) | 0; if (v > m[idx]) m[idx] = v;
      if (ring && d > r * 0.55) { var pr = (ring * sstep(0.55, 0.95, d / r) * 255) | 0; if (pr > pool[idx]) pool[idx] = pr; }
    }
  }
  function drops(st, ax, ay, dx, dy, len, c, s, distA, pm) {
    var size = st.size, seed = st.seed, k, n, t, ox, oy, r;
    if (st.ut === "stipple") {
      var sp = Math.max(2.4, size * 0.3), k0 = Math.ceil(distA / sp), k1 = Math.floor((distA + len) / sp);
      if (!len) k0 = k1 = 0;
      for (k = k0; k <= k1; k++) {
        t = len ? (k * sp - distA) / len : 0; ox = (h2(k, 1, seed) - 0.5) * size * 0.42; oy = (h2(k, 2, seed) - 0.5) * size * 0.42;
        r = Math.max(0.9, size * 0.1 * pm * (0.7 + 0.6 * h2(k, 3, seed)));
        disc(st, ax + dx * t + ox, ay + dy * t + oy, r, 1, 0.25, 0);
        if (h2(k, 4, seed) > 0.55) disc(st, ax + dx * t - oy * 0.8, ay + dy * t + ox * 0.8, r * 0.8, 1, 0.25, 0);
      }
      return;
    }
    // splatter: many fine mist droplets + a few larger drops, gaussian spread around the path
    var idx0 = st.stamps++; n = Math.max(2, Math.round((len + 1.5) * (0.5 + size * 0.04)));
    for (k = 0; k < n; k++) {
      var hA = h2(idx0, k * 7 + 1, seed), hB = h2(idx0, k * 7 + 2, seed), hC = h2(idx0, k * 7 + 3, seed), hD = h2(idx0, k * 7 + 4, seed), hE = h2(idx0, k * 7 + 5, seed);
      var g1 = (hB + hC + hD - 1.5) * 1.15, ang = hE * 6.283185307, rad = Math.abs(g1) * size * 0.62 * pm;
      t = hA; ox = Math.cos(ang) * rad; oy = Math.sin(ang) * rad;
      var u = h2(idx0, k * 7 + 6, seed); r = 0.45 + size * 0.11 * u * u * u * u;
      var big = r > 2.2;
      disc(st, ax + dx * t + ox, ay + dy * t + oy, r, big ? 0.97 : 0.55 + 0.4 * u, big ? 0.55 : 0, 0);
    }
  }
  // ink pool blob (chisel marker / nib): darker ink where the nib rests (stroke start, stop, sharp corners)
  function blob(st, x, y, k) {
    if (!k) return;
    var nd = nibDims(st, 1), a = nd[0] * 0.9, b = Math.max(1.6, nd[1] * 1.6), cn = Math.cos(st.nib), sn = Math.sin(st.nib), R = a + 2;
    var W = st.w, H = st.h, pool = st.pool, reg = st.region;
    var x0 = Math.max(0, Math.floor(x - R)), y0 = Math.max(0, Math.floor(y - R)), x1 = Math.min(W - 1, Math.ceil(x + R)), y1 = Math.min(H - 1, Math.ceil(y + R));
    if (x1 < x0 || y1 < y0) return; grow(st, x0, y0, x1, y1);
    for (var yy = y0; yy <= y1; yy++) for (var xx = x0; xx <= x1; xx++) {
      var idx = yy * W + xx; if (reg && !reg[idx]) continue;
      var rx = xx + 0.5 - x, ry = yy + 0.5 - y, X = (rx * cn + ry * sn) / a, Y = (-rx * sn + ry * cn) / b, q = X * X + Y * Y;
      if (q >= 1) continue;
      var v = (k * 255 * (1 - sstep(0.3, 1, q)) * (0.85 + 0.15 * vn(xx * 0.3, yy * 0.3, st.seed + 40))) | 0;
      if (v > pool[idx]) pool[idx] = v;
    }
  }
  // add one input point (x, y in layer pixels, p = pressure width factor)
  // input smoothing: raw pointer samples become a tangent-limited Catmull-Rom curve (one-sample lag), so fast curves are round, never faceted
  function point(st, x, y, p) {
    p = p > 0 ? p : 1;
    var H = st.hist || (st.hist = []), q = H[H.length - 1];
    if (q && (x - q.x) * (x - q.x) + (y - q.y) * (y - q.y) < 0.0625) return;
    H.push({ x: x, y: y, p: p }); if (H.length > 4) H.shift();
    var n = H.length;
    if (n === 1) { lin(st, x, y, p); return; }
    if (n === 2) return;
    if (n === 3) curve(st, H[0], H[0], H[1], H[2]); else curve(st, H[0], H[1], H[2], H[3]);
  }
  function splineTail(st) {
    var H = st.hist, n = H ? H.length : 0; if (n < 2) return;
    curve(st, n >= 3 ? H[n - 3] : H[n - 2], H[n - 2], H[n - 1], H[n - 1]); st.hist = [H[n - 1]];
  }
  function curve(st, a, b, c, d) {
    var sx = c.x - b.x, sy = c.y - b.y, sl = Math.sqrt(sx * sx + sy * sy); if (sl < 1e-6) return;
    var m1x = (c.x - a.x) * 0.5, m1y = (c.y - a.y) * 0.5, m2x = (d.x - b.x) * 0.5, m2y = (d.y - b.y) * 0.5;
    var l1 = Math.sqrt(m1x * m1x + m1y * m1y), l2 = Math.sqrt(m2x * m2x + m2y * m2y);
    if (l1 > sl) { m1x *= sl / l1; m1y *= sl / l1; } if (l2 > sl) { m2x *= sl / l2; m2y *= sl / l2; } // no overshoot loops on uneven samples
    var k = Math.max(1, Math.ceil(sl / 2));
    for (var i = 1; i <= k; i++) {
      var t = i / k, t2 = t * t, t3 = t2 * t, h00 = 2 * t3 - 3 * t2 + 1, h10 = t3 - 2 * t2 + t, h01 = -2 * t3 + 3 * t2, h11 = t3 - t2;
      lin(st, h00 * b.x + h10 * m1x + h01 * c.x + h11 * m2x, h00 * b.y + h10 * m1y + h01 * c.y + h11 * m2y, b.p + (c.p - b.p) * t);
    }
  }
  function lin(st, x, y, p) {
    if (!st.last) {
      st.last = { x: x, y: y, p: p }; stamp(st, x, y, x, y, p, p, st.dx, st.dy, 0);
      if (st.u.pool) blob(st, x, y, st.u.pool); return;
    }
    var l = st.last, dx = x - l.x, dy = y - l.y, len = Math.sqrt(dx * dx + dy * dy);
    if (len < 0.05) return;
    var ux = dx / len, uy = dy / len;
    if (st.u.pool && len >= 2) {
      if (st.ut === "nib" && st.hasPu && ux * st.pux + uy * st.puy < 0.4) blob(st, l.x, l.y, st.u.pool * 0.75); // sharp corner: nib dwells, ink pools
      st.pux = ux; st.puy = uy; st.hasPu = true;
    }
    var step = Math.max(0.75, st.size * 0.5 * 0.14), n = Math.max(1, Math.ceil(len / step)); // sub-pixel spacing: seamless ribbon, no dab beads
    for (var i = 1; i <= n; i++) {
      var t0 = (i - 1) / n, t1 = i / n, sl = len / n;
      // distance-based smoothing of the direction vector: curves stay smooth, no jitter or stair-steps
      if (!st.hasDir) { st.dx = ux; st.dy = uy; st.hasDir = true; }
      else {
        var k = 1 - Math.exp(-sl / (st.size * 0.35 + 2.5)), odx = st.dx, ody = st.dy; st.dx += (ux - st.dx) * k; st.dy += (uy - st.dy) * k;
        var nn = Math.sqrt(st.dx * st.dx + st.dy * st.dy) || 1; st.dx /= nn; st.dy /= nn;
        var tk = Math.acos(clamp(odx * st.dx + ody * st.dy, -1, 1)) / Math.max(0.5, sl); st.kt = Math.max(tk, st.kt * Math.exp(-sl / (st.size * 0.6))); // turn rate (rad/px), decays after the turn
      }
      stamp(st, l.x + dx * t0, l.y + dy * t0, l.x + dx * t1, l.y + dy * t1, l.p + (p - l.p) * t0, l.p + (p - l.p) * t1, st.dx, st.dy, st.dist);
      st.dist += sl;
    }
    st.last = { x: x, y: y, p: p };
  }
  // pencil exit taper: on lift, re-stamp the last stretch of the stroke (and anything crossing it) with tapered tips
  function taperTail(st) {
    var segs = st.segs; if (!segs || !segs.length || st.dist <= 0) return;
    var TL = st.size * st.u.tail, tot = st.dist, R = st.size * RK[st.ut] * 1.6 + 3, W = st.w, H = st.h;
    var c0 = W, c1 = H, c2 = -1, c3 = -1, i, sg;
    for (i = segs.length - 1; i >= 0; i--) {
      sg = segs[i]; if (sg[8] + Math.hypot(sg[2] - sg[0], sg[3] - sg[1]) < tot - TL - 1) break;
      c0 = Math.min(c0, sg[0], sg[2]); c1 = Math.min(c1, sg[1], sg[3]); c2 = Math.max(c2, sg[0], sg[2]); c3 = Math.max(c3, sg[1], sg[3]);
    }
    if (c2 < 0) return;
    var cl = [Math.max(0, Math.floor(c0 - R)), Math.max(0, Math.floor(c1 - R)), Math.min(W - 1, Math.ceil(c2 + R)), Math.min(H - 1, Math.ceil(c3 + R))];
    for (var y = cl[1]; y <= cl[3]; y++) st.mask.fill(0, y * W + cl[0], y * W + cl[2] + 1);
    grow(st, cl[0], cl[1], cl[2], cl[3]);
    st.clip = cl; st.endDist = tot;
    for (i = 0; i < segs.length; i++) {
      sg = segs[i];
      if (Math.max(sg[0], sg[2]) + R < cl[0] || Math.min(sg[0], sg[2]) - R > cl[2] || Math.max(sg[1], sg[3]) + R < cl[1] || Math.min(sg[1], sg[3]) - R > cl[3]) continue;
      stamp(st, sg[0], sg[1], sg[2], sg[3], sg[4], sg[5], sg[6], sg[7], sg[8]);
    }
    st.clip = null;
  }
  // Even mode: how much of THIS color already sits around each pixel (box mean, 7 to 17 px wide per utensil, of same-color coverage on the
  // pre-stroke layer). Areas that are already colored keep their exact pixels (texture included); missed spots fill.
  function evenWeights(st, x0, y0, x1, y1) {
    var KR = st.u.kr || 4, W = st.w, H = st.h, bd = st.base.data, T = st.T, t0 = 255 - T[0], t1 = 255 - T[1], t2 = 255 - T[2], tt = t0 * t0 + t1 * t1 + t2 * t2, tl = Math.sqrt(tt), multi = !!st.u.multi;
    var X0 = Math.max(0, x0 - KR), Y0 = Math.max(0, y0 - KR), X1 = Math.min(W - 1, x1 + KR), Y1 = Math.min(H - 1, y1 + KR), pw = X1 - X0 + 1, ph = Y1 - Y0 + 1;
    var sum = new Float32Array((pw + 1) * (ph + 1));
    for (var y = 0; y < ph; y++) {
      var acc = 0, bi = ((y + Y0) * W + X0) * 4;
      for (var x = 0; x < pw; x++, bi += 4) {
        var k = 0, al = bd[bi + 3] / 255, v0 = (255 - bd[bi]) * al, v1 = (255 - bd[bi + 1]) * al, v2 = (255 - bd[bi + 2]) * al, vv = v0 * v0 + v1 * v1 + v2 * v2;
        if (multi) { if (vv >= 9 && tl > 2) k = Math.min(1.5, Math.sqrt(vv) / tl); }
        else if (vv >= 9 && tt >= 4) { var dot = v0 * t0 + v1 * t1 + v2 * t2; if (dot / (Math.sqrt(vv) * tl) > 0.9) k = Math.min(1.5, dot / tt); }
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
  // Color Blender: each covered pixel pulls paint from behind it along the stroke direction (reads the pre-stroke layer only,
  // and with Stay-in-Lines only from inside the same region, so it can never bleed across a line)
  function blendRect(st, x0, y0, x1, y1, od, bw) {
    var W = st.w, H = st.h, bd = st.base.data, m = st.mask, db = st.dirb, reg = st.region, size = st.size, step = Math.max(1, size * 0.2);
    for (var y = 0; y <= y1 - y0; y++) {
      var Y = y + y0, mi = Y * W + x0, bi = mi * 4, oi = y * bw * 4;
      for (var x = 0; x <= x1 - x0; x++, mi++, bi += 4, oi += 4) {
        var al = bd[bi + 3] / 255, P0 = bd[bi] * al + 255 * (1 - al), P1 = bd[bi + 1] * al + 255 * (1 - al), P2 = bd[bi + 2] * al + 255 * (1 - al), mv = m[mi];
        if (!mv) { od[oi] = P0; od[oi + 1] = P1; od[oi + 2] = P2; od[oi + 3] = 255; continue; }
        var an = db[mi] / 256 * 6.283185307, c = Math.cos(an), s = Math.sin(an), sr = P0, sg = P1, sb = P2, ws = 1, X = x + x0;
        for (var j = -3; j <= 9; j++) {
          if (!j) continue;
          var d = j * step, wj = (j < 0 ? 0.3 : 1 - j / 11) * 0.5;
          for (var side = -1; side <= 1; side += 2) {
            var lat = side * (0.45 + 0.09 * (j < 0 ? -j : j)) * step, sx = Math.round(X - c * d - s * lat), sy = Math.round(Y - s * d + c * lat);
            if (sx < 0 || sy < 0 || sx >= W || sy >= H) continue;
            var si = sy * W + sx; if (reg && !reg[si]) continue;
            var q = si * 4, a2 = bd[q + 3] / 255;
            sr += (bd[q] * a2 + 255 * (1 - a2)) * wj; sg += (bd[q + 1] * a2 + 255 * (1 - a2)) * wj; sb += (bd[q + 2] * a2 + 255 * (1 - a2)) * wj; ws += wj;
          }
        }
        var A = mv / 255 * 0.92;
        od[oi] = P0 + (sr / ws - P0) * A; od[oi + 1] = P1 + (sg / ws - P1) * A; od[oi + 2] = P2 + (sb / ws - P2) * A; od[oi + 3] = 255;
      }
    }
  }
  // is P a highlight (toward SL) or shadow (toward the floor) of tone T? (glossy/metallic inks are already "this color" there)
  function segD(P0, P1, P2, A0, A1, A2, B0, B1, B2) {
    var e0 = B0 - A0, e1 = B1 - A1, e2 = B2 - A2, ee = e0 * e0 + e1 * e1 + e2 * e2, t = ee ? ((P0 - A0) * e0 + (P1 - A1) * e1 + (P2 - A2) * e2) / ee : 0;
    t = clamp(t, 0, 1); var d0 = P0 - A0 - e0 * t, d1 = P1 - A1 - e1 * t, d2 = P2 - A2 - e2 * t; return d0 * d0 + d1 * d1 + d2 * d2;
  }
  function onSheen(P0, P1, P2, T0, T1, T2, S0, S1, S2, F0, F1, F2) {
    return segD(P0, P1, P2, T0, T1, T2, S0, S1, S2) < 300 || segD(P0, P1, P2, T0 * 0.3, T1 * 0.3, T2 * 0.3, T0, T1, T2) < 300;
  }
  function compositeRect(st, x0, y0, x1, y1) {
    var W = st.w, bw = x1 - x0 + 1, bh = y1 - y0 + 1, out = new ImageData(bw, bh), od = out.data, bd = st.base.data, m = st.mask, pool = st.pool, dep = st.dep, rimL = st.rimL;
    if (st.u.blend) { blendRect(st, x0, y0, x1, y1, od, bw); return out; }
    var wts = st.mode === "layer" ? null : evenWeights(st, x0, y0, x1, y1), spec = st.spec, hue = st.hue, LT = st.LT, keepLight = st.u.keepLight || 0;
    var poolK = st.u.poolK || 0.26, specK = st.u.specK || 0, SL0 = st.SL[0], SL1 = st.SL[1], SL2 = st.SL[2];
    var T0 = st.T[0], T1 = st.T[1], T2 = st.T[2], M0 = st.M[0], M1 = st.M[1], M2 = st.M[2], F0 = st.F[0], F1 = st.F[1], F2 = st.F[2];
    var t0 = 255 - T0, t1 = 255 - T1, t2 = 255 - T2, tt = t0 * t0 + t1 * t1 + t2 * t2, tl = Math.sqrt(tt), layer = st.mode === "layer";
    for (var y = 0; y < bh; y++) {
      var bi = ((y + y0) * W + x0) * 4, mi = (y + y0) * W + x0, oi = y * bw * 4;
      for (var x = 0; x < bw; x++, bi += 4, mi++, oi += 4) {
        var al = bd[bi + 3], P0 = bd[bi], P1 = bd[bi + 1], P2 = bd[bi + 2];
        if (al < 255) { var fa = al / 255; P0 = P0 * fa + 255 * (1 - fa); P1 = P1 * fa + 255 * (1 - fa); P2 = P2 * fa + 255 * (1 - fa); }
        var mv = m[mi];
        if (!mv) { od[oi] = P0; od[oi + 1] = P1; od[oi + 2] = P2; od[oi + 3] = 255; continue; }
        if (LT) { var hb = hue[mi] * 9; T0 = LT[hb]; T1 = LT[hb + 1]; T2 = LT[hb + 2]; M0 = LT[hb + 3]; M1 = LT[hb + 4]; M2 = LT[hb + 5]; F0 = LT[hb + 6]; F1 = LT[hb + 7]; F2 = LT[hb + 8]; }
        var A = mv / 255, R0, R1, R2, g = 1;
        if (layer) {
          R0 = P0 * (1 - A + A * M0); R1 = P1 * (1 - A + A * M1); R2 = P2 * (1 - A + A * M2);
          var f0 = P0 < F0 ? P0 : F0, f1 = P1 < F1 ? P1 : F1, f2 = P2 < F2 ? P2 : F2;
          if (R0 < f0) R0 = f0; if (R1 < f1) R1 = f1; if (R2 < f2) R2 = f2;
        } else {
          var f = A;
          if (tt >= 4) {
            var v0 = 255 - P0, v1 = 255 - P1, v2 = 255 - P2, vv = v0 * v0 + v1 * v1 + v2 * v2, wv = wts[y * bw + x];
            if (vv < 9) f = A * wv; // white paper: grain gaps inside an already-colored area stay; missed spots fill fully
            else if (LT) f = 0; // rainbow: Even only fills missed paper, never re-tints existing color
            else {
              var dot = v0 * t0 + v1 * t1 + v2 * t2, cs = dot / (Math.sqrt(vv) * tl);
              if (cs > 0.9 && P0 <= T0 + 3 && P1 <= T1 + 3 && P2 <= T2 + 3) f = 0; // already at/deeper than this tone: leave it exactly
              else if (specK && onSheen(P0, P1, P2, T0, T1, T2, SL0, SL1, SL2, F0, F1, F2)) f = 0; // this ink's own sheen / glints: already colored
              else if (cs > 0.9) { var kk = dot / tt; f = kk >= A || (keepLight && kk >= keepLight) ? 0 : ((A - kk) / (1 - kk)) * wv; } // same color, lighter: lift only where still uncolored
            }
          }
          R0 = P0 + (T0 - P0) * f; R1 = P1 + (T1 - P1) * f; R2 = P2 + (T2 - P2) * f;
          g = f > 0 ? Math.min(1, f / A) : 0; // pools / rims / sheen only land where this stroke actually lays new pigment
        }
        var pv = pool[mi]; if (dep) { var rv = rimL[dep[mi]]; if (rv > pv) pv = rv; }
        if (pv && g > 0) {
          var kp = pv / 255 * poolK * g, l0 = P0 < F0 ? P0 : F0, l1 = P1 < F1 ? P1 : F1, l2 = P2 < F2 ? P2 : F2;
          R0 -= R0 * kp; R1 -= R1 * kp; R2 -= R2 * kp;
          if (R0 < l0) R0 = l0; if (R1 < l1) R1 = l1; if (R2 < l2) R2 = l2;
        }
        if (spec && g > 0) { var sv = spec[mi]; if (sv) { var ks = sv / 255 * specK * g; R0 += (SL0 - R0) * ks; R1 += (SL1 - R1) * ks; R2 += (SL2 - R2) * ks; } }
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
    if (st.b2 < st.b0) return; var W = st.w, m = st.mask, pool = st.pool, dep = st.dep, spec = st.spec;
    for (var y = st.b1; y <= st.b3; y++) { var a = y * W + st.b0, b = y * W + st.b2 + 1; m.fill(0, a, b); pool.fill(0, a, b); if (dep) dep.fill(0, a, b); if (spec) spec.fill(0, a, b); }
  }
  function end(st, ctx) {
    splineTail(st);
    if (st.last && st.u.pool && st.dist > 0) blob(st, st.last.x, st.last.y, st.u.pool);
    taperTail(st);
    flush(st, ctx); clearMask(st); st.segs = null; return st.b2 < st.b0 ? null : { x0: st.b0, y0: st.b1, x1: st.b2, y1: st.b3 };
  }
  function cancel(st, ctx) {
    if (ctx && st.b2 >= st.b0) ctx.putImageData(st.base, 0, 0, st.b0, st.b1, st.b2 - st.b0 + 1, st.b3 - st.b1 + 1);
    clearMask(st); st.segs = null;
  }
  S.Pigment = {
    utensils: UT, begin: begin, point: point, flush: flush, end: end, cancel: cancel,
    // one unified real-media toolset for every world (the second argument is accepted for older hosts and ignored)
    utensilFor: function (id) { return MAP[id] || null; },
    toolset: ["marker", "pencil", "brush", "crayon", "watercolor", "chalk", "charcoal", "calligraphy", "glitter", "airbrush", "rainbow", "impasto", "foil", "smudge", "neon", "splatter", "pen", "stipple"],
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
