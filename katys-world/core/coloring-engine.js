/* StudioCore: Pro Coloring Engine. 1024 x 1024 page; layers: paint (under) + line art (over).
   Tap-to-Fill (scanline flood on the line mask, max 1 px growth under the lines that never touches the far side = crisp, no bleed),
   Stay-in-Lines brush lock (stroke clipped to the region it started in), pinch/zoom/pan, byte-bounded Undo/Redo,
   Art Replay (re-runs the recorded ops), autosave per page through the scoped storage, Apple Pencil pressure.
   Every brush in the unified real-media toolset (StudioCore.Brushes.visible) runs through StudioCore.Pigment (Even touch-up or Layer shading; Color Blender never crosses Stay-in-Lines). */
(function () {
  "use strict";
  var S = window.StudioCore = window.StudioCore || {};
  var DOC = 1024, WALL_A = 48, WALL_LUM = 210;
  S.DOC = DOC;
  function mk(w, h) { var c = document.createElement("canvas"); c.width = w; c.height = h || w; return c; }
  function hexRgb(h) { h = String(h || "").replace("#", ""); if (h.length === 3) h = h.split("").map(function (c) { return c + c; }).join(""); var n = parseInt(h, 16) || 0; return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }
  function rng32(a) { return function () { a |= 0; a = a + 1831565813 | 0; var t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
  var imgCache = new Map();
  function loadImg(src) {
    if (src && src.indexOf("data:") !== 0 && imgCache.has(src)) return imgCache.get(src);
    var pr = new Promise(function (res, rej) { var i = new Image(); i.onload = function () { res(i); }; i.onerror = rej; i.src = src; });
    if (src && src.indexOf("data:") !== 0) imgCache.set(src, pr);
    return pr;
  }
  S.loadImg = loadImg; S.hexRgb = hexRgb;

  function Engine(o) {
    var self = this;
    this.store = o.storage; this.view = o.canvas; this.vctx = this.view.getContext("2d");
    this.toast = o.toast || function () {}; this.onPick = o.onPick || function () {}; this.onState = o.onState || function () {};
    this.audio = S.audio;
    function ctx2(c) { return c.getContext("2d", { willReadFrequently: true }); }
    this.lines = mk(DOC); this.lctx = ctx2(this.lines);
    this.paint = mk(DOC); this.pctx = ctx2(this.paint);
    this.stroke = mk(DOC); this.sctx = this.stroke.getContext("2d");
    this.tmp = mk(DOC); this.tctx = this.tmp.getContext("2d");
    this.region = mk(DOC); this.rctx = this.region.getContext("2d");
    this.wall = new Uint8Array(DOC * DOC);
    this.tool = "brush"; this.brushId = "marker"; this.color = "#c4587a"; this.size = 18; this.opacity = 1; this.stay = false; this.pmode = "even"; this.regionMask = null;
    this.z = 1; this.tx = 0; this.ty = 0; this.bg = o.background || "#1e1a22";
    this.undo = []; this.redo = []; this.undoBytes = 0; this.maxUndoBytes = 48 * 1024 * 1024; this.ops = [];
    this.pageId = null; this.pageTitle = ""; this.active = null; this.pointers = new Map(); this.pinch = null; this.panning = null;
    this.dpr = Math.min(window.devicePixelRatio || 1, 3);
    this.inkHi = null; this.gesture = null; this.multi = false; this.lastTap = null; this.pendingFill = null;
    this.inkVec = null; this.inkVecReady = false; this.inkVecToken = 0; this.inkVecSrc = "";
    this.ensureInkVector();
    this.replaying = null; this.stats = { strokes: 0, fills: 0, lastPressure: null, lastPointerType: null, lastWidthFactor: null };
    this.clearPaint();
    var v = this.view;
    v.addEventListener("pointerdown", function (e) { self._down(e); });
    v.addEventListener("pointermove", function (e) { self._move(e); });
    v.addEventListener("pointerup", function (e) { self._up(e); });
    v.addEventListener("pointercancel", function (e) { self._up(e, true); });
    v.addEventListener("wheel", function (e) { e.preventDefault(); var r = v.getBoundingClientRect(); self.zoomAt(e.deltaY < 0 ? 1.12 : 1 / 1.12, e.clientX - r.left, e.clientY - r.top); }, { passive: false });
    if (window.ResizeObserver) new ResizeObserver(function () { self.resize(); }).observe(v);
    window.addEventListener("resize", function () { self.resize(); });
    this.resize();
  }
  var E = Engine.prototype;
  E.resize = function () {
    var r = this.view.getBoundingClientRect(); this.cw = Math.max(1, r.width); this.ch = Math.max(1, r.height);
    var w = Math.round(this.cw * this.dpr), h = Math.round(this.ch * this.dpr);
    if (this.view.width !== w || this.view.height !== h) { this.view.width = w; this.view.height = h; }
    this.render();
  };
  E.xf = function () { var base = Math.min(this.cw, this.ch) / DOC * 0.96, s = base * this.z; return { s: s, ox: (this.cw - DOC * s) / 2 + this.tx, oy: (this.ch - DOC * s) / 2 + this.ty }; };
  E.toDoc = function (cx, cy) { var t = this.xf(); return { x: (cx - t.ox) / t.s, y: (cy - t.oy) / t.s }; };
  E.schedule = function () { var self = this; if (!this.raf) this.raf = requestAnimationFrame(function () { self.raf = 0; self.render(); }); };
  E.render = function () {
    var c = this.vctx, t = this.xf(), a = this.active;
    c.setTransform(this.dpr, 0, 0, this.dpr, 0, 0); c.globalAlpha = 1; c.globalCompositeOperation = "source-over";
    c.fillStyle = this.bg; c.fillRect(0, 0, this.cw, this.ch);
    c.save(); c.translate(t.ox, t.oy); c.scale(t.s, t.s);
    c.shadowColor = "rgba(0,0,0,0.35)"; c.shadowBlur = 18; c.fillStyle = "#fff"; c.fillRect(0, 0, DOC, DOC); c.shadowBlur = 0; c.shadowColor = "transparent";
    c.imageSmoothingEnabled = true;
    if (a && a.pig) {
      S.Pigment.flush(a.pig, this.pctx); c.drawImage(this.paint, 0, 0);
    } else if (a && a.brush.erase) {
      this.tctx.globalCompositeOperation = "source-over"; this.tctx.clearRect(0, 0, DOC, DOC); this.tctx.drawImage(this.paint, 0, 0);
      this.tctx.globalCompositeOperation = "destination-out"; this.tctx.drawImage(this.stroke, 0, 0); this.tctx.globalCompositeOperation = "source-over";
      c.drawImage(this.tmp, 0, 0);
    } else {
      c.drawImage(this.paint, 0, 0);
      if (a) {
        var src = this.stroke;
        if (a.region) { this.tctx.clearRect(0, 0, DOC, DOC); this.tctx.drawImage(this.stroke, 0, 0); this.tctx.globalCompositeOperation = "destination-in"; this.tctx.drawImage(this.region, 0, 0); this.tctx.globalCompositeOperation = "source-over"; src = this.tmp; }
        c.globalAlpha = a.opacity * a.brush.alpha; c.drawImage(src, 0, 0); c.globalAlpha = 1;
      }
    }
    c.imageSmoothingEnabled = true; c.imageSmoothingQuality = "high";
    if (!this.inkVecReady) c.drawImage(this.inkHi || this.lines, 0, 0, DOC, DOC);
    c.restore();
    this.placeInkVector(t);
  };
  // ---------- page loading
  E.clearPaint = function () { this.pctx.setTransform(1, 0, 0, 1, 0, 0); this.pctx.globalCompositeOperation = "source-over"; this.pctx.globalAlpha = 1; this.pctx.fillStyle = "#fff"; this.pctx.fillRect(0, 0, DOC, DOC); };
  // line mask: catches thin 1-2 px anti-aliased ink (alpha > 48, or any visible dark ink), then seals 1 px pinholes / diagonal gaps
  E.computeWall = function () {
    var d = this.lctx.getImageData(0, 0, DOC, DOC).data, w = this.wall, W = DOC;
    for (var i = 0, j = 0; i < w.length; i++, j += 4) { var al = d[j + 3]; w[i] = al > WALL_A || (al > 16 && (0.2126 * d[j] + 0.7152 * d[j + 1] + 0.0722 * d[j + 2]) < WALL_LUM) ? 1 : 0; }
    var add = [];
    for (var y = 1; y < W - 1; y++) for (var x = 1, k = y * W + 1; x < W - 1; x++, k++) {
      if (w[k]) continue;
      if ((w[k - 1] && w[k + 1]) || (w[k - W] && w[k + W]) || (w[k - W - 1] && w[k + W + 1]) || (w[k - W + 1] && w[k + W - 1])) add.push(k);
    }
    for (var a = 0; a < add.length; a++) w[add[a]] = 1;
  };
  E.loadPage = async function (pageId) {
    this.stopReplay(true); this.flushSave();
    this.lctx.clearRect(0, 0, DOC, DOC);
    this.inkHi = null;
    var lineImg = null;
    if (pageId.indexOf("photo-") === 0) {
      var src = this.store.getRaw("photo.lines." + pageId); if (!src) throw new Error("photo page missing");
      lineImg = await loadImg(src);
      this.lctx.drawImage(lineImg, 0, 0, DOC, DOC); this.pageTitle = this.store.getRaw("photo.title." + pageId) || "My Photo Page";
    } else {
      var hit = S.Packs.page(pageId); if (!hit) throw new Error("page missing " + pageId);
      if (hit.page.img) { lineImg = await loadImg(hit.page.img); this.lctx.drawImage(lineImg, 0, 0, DOC, DOC); } else { S.Ink.drawPage(this.lctx, hit.page, DOC); }
      this.pageTitle = hit.page.title;
    }
    if (lineImg && lineImg.naturalWidth > DOC) {
      this.inkHi = mk(lineImg.naturalWidth, lineImg.naturalHeight);
      var hic = this.inkHi.getContext("2d"); hic.imageSmoothingEnabled = true; hic.imageSmoothingQuality = "high";
      hic.drawImage(lineImg, 0, 0);
    }
    this.loadInkVector(pageId, lineImg);
    this.pageId = pageId; this.computeWall(); this.clearPaint();
    var saved = this.store.getRaw("paint." + pageId);
    if (saved) { try { this.pctx.drawImage(await loadImg(saved), 0, 0, DOC, DOC); } catch (e) {} }
    this.ops = this.store.get("ops." + pageId, []) || [];
    this.undo = []; this.redo = []; this.undoBytes = 0; this.z = 1; this.tx = 0; this.ty = 0;
    this.store.set("lastPage", pageId);
    this.render(); this.onState(this);
  };
  E.setPhotoLines = function (lineCanvas, title) {
    var id = "photo-1";
    var ok = this.store.setRaw("photo.lines." + id, lineCanvas.toDataURL("image/png"));
    this.store.setRaw("photo.title." + id, title || "My Photo Page");
    this.store.remove("paint." + id); this.store.remove("ops." + id);
    if (!ok) this.toast("Storage is full, the photo page may not stay saved");
    return id;
  };
  // ---------- undo / redo (byte-bounded)
  E.snapshot = function (op) {
    var img = this.pctx.getImageData(0, 0, DOC, DOC);
    this.undo.push({ img: img, op: op }); this.undoBytes += img.data.length; this.redo = [];
    while (this.undoBytes > this.maxUndoBytes && this.undo.length > 1) this.undoBytes -= this.undo.shift().img.data.length;
  };
  E.doUndo = function () {
    if (this.replaying || !this.undo.length) return false;
    var u = this.undo.pop(); this.undoBytes -= u.img.data.length;
    this.redo.push({ img: this.pctx.getImageData(0, 0, DOC, DOC), op: u.op });
    this.pctx.putImageData(u.img, 0, 0); var i = this.ops.lastIndexOf(u.op); if (i >= 0) this.ops.splice(i, 1);
    this.saveSoon(); this.render(); this.onState(this); return true;
  };
  E.doRedo = function () {
    if (this.replaying || !this.redo.length) return false;
    var r = this.redo.pop(); var cur = this.pctx.getImageData(0, 0, DOC, DOC);
    this.undo.push({ img: cur, op: r.op }); this.undoBytes += cur.data.length;
    this.pctx.putImageData(r.img, 0, 0); this.ops.push(r.op);
    this.saveSoon(); this.render(); this.onState(this); return true;
  };
  // ---------- regions
  E.flood = function (fx, fy) {
    var W = DOC, wall = this.wall, x = Math.round(fx), y = Math.round(fy);
    if (x < 0 || y < 0 || x >= W || y >= W) return null;
    if (wall[y * W + x]) {
      var found = false;
      for (var r = 1; r <= 5 && !found; r++) for (var dy = -r; dy <= r && !found; dy++) for (var dx = -r; dx <= r && !found; dx++) {
        var nx = x + dx, ny = y + dy; if (nx >= 0 && ny >= 0 && nx < W && ny < W && !wall[ny * W + nx]) { x = nx; y = ny; found = true; }
      }
      if (!found) return null;
    }
    var m = new Uint8Array(W * W), stack = [x, y], x0 = x, x1 = x, y0 = y, y1 = y, count = 0;
    while (stack.length) {
      var cy = stack.pop(), cx = stack.pop(), row = cy * W;
      if (m[row + cx] || wall[row + cx]) continue;
      var l = cx, rr = cx;
      while (l > 0 && !wall[row + l - 1] && !m[row + l - 1]) l--;
      while (rr < W - 1 && !wall[row + rr + 1] && !m[row + rr + 1]) rr++;
      for (var xx = l; xx <= rr; xx++) m[row + xx] = 1;
      count += rr - l + 1; if (l < x0) x0 = l; if (rr > x1) x1 = rr; if (cy < y0) y0 = cy; if (cy > y1) y1 = cy;
      for (var k = -1; k <= 1; k += 2) {
        var ny2 = cy + k; if (ny2 < 0 || ny2 >= W) continue;
        var nrow = ny2 * W, span = false;
        for (var x2 = l; x2 <= rr; x2++) { var free = !wall[nrow + x2] && !m[nrow + x2]; if (free && !span) { stack.push(x2, ny2); span = true; } else if (!free) span = false; }
      }
    }
    // crisp anti-bleed: grow at most 1 px into line pixels (hidden under the ink), and never into a line pixel that also
    // touches free paper outside this region (a thin 1-2 px line stays a hard wall, so nothing can punch through it)
    var add = [], X0 = Math.max(1, x0 - 1), X1 = Math.min(W - 2, x1 + 1), Y0 = Math.max(1, y0 - 1), Y1 = Math.min(W - 2, y1 + 1);
    for (var yy = Y0; yy <= Y1; yy++) for (var x3 = X0, i = yy * W + X0; x3 <= X1; x3++, i++) {
      if (m[i] || !wall[i] || !(m[i - 1] || m[i + 1] || m[i - W] || m[i + W])) continue;
      var nb = [i - 1, i + 1, i - W, i + W, i - W - 1, i - W + 1, i + W - 1, i + W + 1], outside = false;
      for (var q = 0; q < 8; q++) { var n = nb[q]; if (!wall[n] && !m[n]) { outside = true; break; } }
      if (!outside) add.push(i);
    }
    for (var a = 0; a < add.length; a++) m[add[a]] = 1;
    x0 = X0; x1 = X1; y0 = Y0; y1 = Y1;
    return { m: m, x0: x0, y0: y0, x1: x1, y1: y1, count: count };
  };
  E.buildRegion = function (x, y) {
    var f = this.flood(x, y); if (!f) return false;
    var img = this.rctx.createImageData(DOC, DOC), d = img.data, m = f.m;
    for (var i = 0, j = 3; i < m.length; i++, j += 4) if (m[i]) d[j] = 255;
    this.rctx.putImageData(img, 0, 0); this.regionMask = m; return true;
  };
  E.applyFill = function (op) {
    var f = this.flood(op.x, op.y); if (!f) return false;
    var rgb = hexRgb(op.c), a = op.o == null ? 1 : op.o, bw = f.x1 - f.x0 + 1, bh = f.y1 - f.y0 + 1;
    var img = this.pctx.getImageData(f.x0, f.y0, bw, bh), d = img.data;
    for (var yy = 0; yy < bh; yy++) for (var xx = 0; xx < bw; xx++) {
      if (!f.m[(yy + f.y0) * DOC + xx + f.x0]) continue;
      var j = (yy * bw + xx) * 4, al = d[j + 3] / 255;
      for (var k = 0; k < 3; k++) { var base = d[j + k] * al + 255 * (1 - al); d[j + k] = Math.round(base * (1 - a) + rgb[k] * a); }
      d[j + 3] = 255;
    }
    this.pctx.putImageData(img, f.x0, f.y0); return true;
  };
  E.fillAt = function (x, y) {
    var op = { t: "f", x: Math.round(x), y: Math.round(y), c: this.color, o: this.opacity };
    if (!this.flood(op.x, op.y)) { this.toast("Tap inside a shape to fill it"); return false; }
    this.snapshot(op); this.applyFill(op); this.ops.push(op); this.stats.fills++;
    if (this.audio) this.audio.tap(); this.saveSoon(); this.render(); this.onState(this); return true;
  };
  E.pickAt = function (x, y) {
    var px = Math.max(0, Math.min(DOC - 1, Math.round(x))), py = Math.max(0, Math.min(DOC - 1, Math.round(y)));
    var d = this.pctx.getImageData(px, py, 1, 1).data, l = this.lctx.getImageData(px, py, 1, 1).data;
    var rgb = l[3] > 128 ? [l[0], l[1], l[2]] : d[3] < 10 ? [255, 255, 255] : [d[0], d[1], d[2]];
    var hex = "#" + rgb.map(function (v) { return (v | 256).toString(16).slice(1); }).join("");
    this.onPick(hex); return hex;
  };
  // ---------- strokes
  E.strokeBegin = function (op, tilt) {
    var brush = S.Brushes.get(op.b), rgb = hexRgb(op.c);
    var st = S.Brushes.prepare({ hex: op.c, rgb: rgb, size: op.s, rng: rng32(op.seed), walkRem: 0, dist: 0, started: false, carry: null, paint: this.pctx, tiltAngle: tilt });
    var region = false; if (op.st && !brush.erase && op.p.length) region = this.buildRegion(op.p[0][0], op.p[0][1]);
    // Stay-in-Lines never silently switches itself off: no region under the pen (e.g. it landed on a line) = the stroke paints nothing
    if (op.st && !brush.erase && !region) { if (this.toast && !this.replaying) this.toast("Start inside a shape to stay in the lines"); return { op: op, brush: brush, st: st, region: false, opacity: op.o, last: null, pig: null, blocked: true }; }
    this.sctx.globalCompositeOperation = "source-over"; this.sctx.globalAlpha = 1; this.sctx.clearRect(0, 0, DOC, DOC);
    var pig = null, ut = !brush.erase && S.Pigment ? S.Pigment.utensilFor(op.b, true) : null;
    if (ut) pig = S.Pigment.begin({ w: DOC, h: DOC, base: this.pctx.getImageData(0, 0, DOC, DOC), rgb: rgb, opacity: op.o, utensil: ut, mode: op.m === "l" ? "layer" : "even", size: op.s, seed: op.seed, region: region ? this.regionMask : null, nib: tilt });
    return { op: op, brush: brush, st: st, region: region, opacity: op.o, last: null, pig: pig };
  };
  E.strokePoint = function (rt, pt) {
    if (rt.blocked) return;
    var p = { x: pt[0], y: pt[1], p: pt[2] };
    if (rt.pig) { S.Pigment.point(rt.pig, p.x, p.y, p.p || 1); rt.last = p; return; }
    if (!rt.last) {
      var rad = Math.max(1, (rt.op.s || this.size) * (p.p || 1) / 2);
      this.sctx.save();
      this.sctx.globalAlpha = 1;
      this.sctx.fillStyle = rt.brush.erase ? "#ffffff" : (rt.op.c || this.color);
      this.sctx.beginPath(); this.sctx.arc(p.x, p.y, rad, 0, Math.PI * 2); this.sctx.fill();
      this.sctx.restore();
    }
    rt.brush.segment(this.sctx, rt.last || p, p, rt.st); rt.last = p;
  };
  E.strokeCommit = function (rt) {
    var c = this.pctx; if (rt.blocked) return;
    if (rt.pig) { S.Pigment.end(rt.pig, c); return; }
    if (rt.region) { this.sctx.globalCompositeOperation = "destination-in"; this.sctx.drawImage(this.region, 0, 0); this.sctx.globalCompositeOperation = "source-over"; }
    c.save(); c.globalAlpha = rt.brush.erase ? 1 : rt.opacity * rt.brush.alpha; c.globalCompositeOperation = rt.brush.erase ? "destination-out" : "source-over";
    c.drawImage(this.stroke, 0, 0); c.restore();
    this.sctx.clearRect(0, 0, DOC, DOC);
  };
  E.widthFactor = function (e) {
    this.stats.lastPointerType = e.pointerType;
    if (e.pointerType === "pen") { var pr = e.pressure > 0 ? e.pressure : 0.5; var f = 0.25 + pr * 1.25; this.stats.lastPressure = pr; this.stats.lastWidthFactor = f; return f; }
    this.stats.lastWidthFactor = 1; return 1;
  };
  E._local = function (e) { var r = this.view.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
E._down = function (e) {
    e.preventDefault(); try { this.view.setPointerCapture(e.pointerId); } catch (x) {}
    if (this.audio) this.audio.unlock();
    var loc = this._local(e); this.pointers.set(e.pointerId, loc);
    if (this.replaying) { this.stopReplay(); return; }
    if (this.pointers.size >= 2) {
      this.multi = true;
      this.pendingFill = null;
      this.gesture = null;
      this.cancelStroke();
      if (this.pointers.size === 2) this.startPinch();
      return;
    }
    this.multi = false;
    var p = this.toDoc(loc.x, loc.y);
    this.gesture = { id: e.pointerId, x: loc.x, y: loc.y, moved: 0, t: performance.now(), doc: p, kind: "stroke" };
    if (this.tool === "pan") { this.panning = { x: loc.x, y: loc.y, tx: this.tx, ty: this.ty }; this.gesture.kind = "pan"; return; }
    if (p.x < 0 || p.y < 0 || p.x >= DOC || p.y >= DOC) { this.panning = { x: loc.x, y: loc.y, tx: this.tx, ty: this.ty }; this.gesture.kind = "pan"; return; }
    if (this.tool === "fill" || this.tool === "pick") { this.pendingFill = { tool: this.tool, x: p.x, y: p.y }; this.gesture.kind = this.tool; return; }
    var bid = this.tool === "erase" ? "eraser" : this.brushId;
    var tilt = e.pointerType === "pen" && (e.tiltX || e.tiltY) ? Math.atan2(e.tiltY || 0, e.tiltX || 0) + Math.PI / 2 : null;
    var op = { t: "s", b: bid, c: this.color, s: this.size, o: this.opacity, st: this.stay, m: this.pmode === "layer" ? "l" : "e", seed: (Math.random() * 2147483647) | 0, p: [] };
    var pt = [Math.round(p.x * 10) / 10, Math.round(p.y * 10) / 10, Math.round(this.widthFactor(e) * 100) / 100];
    op.p.push(pt);
    var rt = this.strokeBegin(op, tilt); rt.pointerId = e.pointerId; this.active = rt;
    this.strokePoint(rt, pt); this.schedule();
  };
  E._move = function (e) {
    if (!this.pointers.has(e.pointerId)) return;
    var loc = this._local(e); this.pointers.set(e.pointerId, loc);
    if (this.gesture && this.gesture.id === e.pointerId) {
      var md = Math.hypot(loc.x - this.gesture.x, loc.y - this.gesture.y);
      if (md > this.gesture.moved) this.gesture.moved = md;
    }
    if (this.pinch) { this.updatePinch(); return; }
    if (this.multi) return;
    if (this.panning) { this.tx = this.panning.tx + loc.x - this.panning.x; this.ty = this.panning.ty + loc.y - this.panning.y; this.clampPan(); this.schedule(); return; }
    if (this.pendingFill) {
      if (this.gesture && this.gesture.moved > 10 && this.z > 1.001 && this.tool !== "pan") {
        // small drift stays a tap; larger drag with fill does not paint
      }
      return;
    }
    var rt = this.active; if (!rt || rt.pointerId !== e.pointerId) return;
    var evs = e.getCoalescedEvents ? e.getCoalescedEvents() : null; if (!evs || !evs.length) evs = [e];
    var r = this.view.getBoundingClientRect();
    for (var i = 0; i < evs.length; i++) {
      var ev = evs[i], p = this.toDoc(ev.clientX - r.left, ev.clientY - r.top);
      var pt = [Math.round(p.x * 10) / 10, Math.round(p.y * 10) / 10, Math.round(this.widthFactor(ev) * 100) / 100];
      var last = rt.op.p[rt.op.p.length - 1]; if (Math.abs(last[0] - pt[0]) + Math.abs(last[1] - pt[1]) < 0.6) continue;
      rt.op.p.push(pt); this.strokePoint(rt, pt);
    }
    this.schedule();
  };
  E._up = function (e, cancelled) {
    var wasMulti = this.multi;
    this.pointers.delete(e.pointerId);
    if (this.pinch && this.pointers.size < 2) { this.pinch = null; }
    if (wasMulti) {
      this.pendingFill = null;
      this.cancelStroke();
      if (this.pointers.size === 0) { this.multi = false; this.panning = null; this.gesture = null; }
      return;
    }
    if (this.panning && this.pointers.size === 0) { this.panning = null; this.gesture = null; this.pendingFill = null; return; }
    if (cancelled) { this.cancelStroke(); this.pendingFill = null; this.gesture = null; return; }
    var g = this.gesture;
    var cleanTap = g && g.moved <= 10;
    if (this.pendingFill) {
      var pf = this.pendingFill; this.pendingFill = null;
      if (!cleanTap) { this.gesture = null; return; }
      if (this._doubleTap(g)) { this.gesture = null; return; }
      var beforeUndo = this.undo.length;
      if (pf.tool === "fill") this.fillAt(pf.x, pf.y); else this.pickAt(pf.x, pf.y);
      this.lastTap = { t: performance.now(), x: g.x, y: g.y, undo: this.undo.length > beforeUndo, kind: pf.tool };
      this.gesture = null;
      return;
    }
    var rt = this.active; if (!rt || rt.pointerId !== e.pointerId) { this.gesture = null; return; }
    if (cleanTap && this._doubleTap(g)) { this.cancelStroke(); this.gesture = null; return; }
    this.active = null;
    var before = rt.pig ? rt.pig.base : this.pctx.getImageData(0, 0, DOC, DOC);
    this.strokeCommit(rt);
    var after = this.pctx.getImageData(0, 0, DOC, DOC);
    var changed = false;
    for (var i = 0; i < before.data.length; i += 4) {
      if (before.data[i] !== after.data[i] || before.data[i + 1] !== after.data[i + 1] || before.data[i + 2] !== after.data[i + 2] || before.data[i + 3] !== after.data[i + 3]) { changed = true; break; }
    }
    if (!changed) { this.render(); this.gesture = null; return; }
    this.snapshot(rt.op);
    // snapshot stored current paint; restore? snapshot reads current paint which is AFTER commit. Undo needs BEFORE.
    this.undo[this.undo.length - 1].img = before;
    this.ops.push(rt.op); this.stats.strokes++;
    if (cleanTap) this.lastTap = { t: performance.now(), x: g.x, y: g.y, undo: true, kind: "stroke" };
    else this.lastTap = null;
    this.saveSoon(); this.render(); this.onState(this);
    this.gesture = null;
  };
  E._doubleTap = function (g) {
    var prev = this.lastTap;
    if (!prev) return false;
    var dt = performance.now() - prev.t;
    var dist = Math.hypot(g.x - prev.x, g.y - prev.y);
    if (dt > 520 || dist > 36) return false;
    if (prev.undo && this.undo.length) this.doUndo();
    this.lastTap = null;
    // anti-auto-zoom: double-tap no longer zooms the canvas on its own (use zoom buttons or a deliberate pinch)
    return true;
  };
  E.cancelStroke = function () { if (this.active) { if (this.active.pig) S.Pigment.cancel(this.active.pig, this.pctx); this.active = null; this.sctx.clearRect(0, 0, DOC, DOC); this.render(); } };
  // ---------- zoom & pan
  E.clampPan = function () {
    if (this.z <= 1.001) { this.tx = 0; this.ty = 0; return; }
    var base = Math.min(this.cw, this.ch) / DOC * 0.96, s = base * this.z, pw = DOC * s, ph = DOC * s;
    var maxX = Math.max(0, (pw - this.cw) / 2), maxY = Math.max(0, (ph - this.ch) / 2);
    if (pw <= this.cw + 0.5) this.tx = 0; else this.tx = Math.max(-maxX, Math.min(maxX, this.tx));
    if (ph <= this.ch + 0.5) this.ty = 0; else this.ty = Math.max(-maxY, Math.min(maxY, this.ty));
  };
  E.zoomAt = function (f, cx, cy) {
    if (cx == null) { cx = this.cw / 2; cy = this.ch / 2; }
    var p = this.toDoc(cx, cy); this.z = Math.max(1, Math.min(8, this.z * f));
    var s = Math.min(this.cw, this.ch) / DOC * 0.96 * this.z;
    this.tx = cx - p.x * s - (this.cw - DOC * s) / 2; this.ty = cy - p.y * s - (this.ch - DOC * s) / 2;
    this.clampPan(); this.render(); this.onState(this);
  };
  E.resetView = function () { this.z = 1; this.tx = 0; this.ty = 0; this.render(); this.onState(this); };
  E.startPinch = function () {
    var pts = Array.from(this.pointers.values()), a = pts[0], b = pts[1], cx = (a.x + b.x) / 2, cy = (a.y + b.y) / 2;
    this.pinch = { d0: Math.hypot(a.x - b.x, a.y - b.y) || 1, z0: this.z, doc: this.toDoc(cx, cy), engaged: false };
  };
  E.updatePinch = function () {
    var pts = Array.from(this.pointers.values()); if (pts.length < 2) return;
    var a = pts[0], b = pts[1], cx = (a.x + b.x) / 2, cy = (a.y + b.y) / 2, d = Math.hypot(a.x - b.x, a.y - b.y);
    // anti-auto-zoom: a resting palm / accidental second finger must not zoom; require a deliberate pinch (> 28px span change)
    if (!this.pinch.engaged) {
      if (Math.abs(d - this.pinch.d0) <= 28) return;
      this.pinch.engaged = true; this.pinch.d0 = d || 1; this.pinch.z0 = this.z; this.pinch.doc = this.toDoc(cx, cy);
    }
    this.z = Math.max(1, Math.min(8, this.pinch.z0 * d / this.pinch.d0));
    var s = Math.min(this.cw, this.ch) / DOC * 0.96 * this.z;
    this.tx = cx - this.pinch.doc.x * s - (this.cw - DOC * s) / 2; this.ty = cy - this.pinch.doc.y * s - (this.ch - DOC * s) / 2;
    this.clampPan(); this.schedule(); this.onState(this);
  };
  // ---------- Art Replay
  E.replay = function (onDone) {
    var self = this;
    if (this.replaying) return;
    if (!this.ops.length) { this.toast("Color something first, then watch it replay"); return false; }
    var final = this.pctx.getImageData(0, 0, DOC, DOC), ops = this.ops.slice(), total = 0;
    ops.forEach(function (o) { total += o.t === "s" ? o.p.length : 20; });
    var perFrame = Math.max(4, Math.ceil(total / 240)), i = 0, j = 0, rt = null;
    this.replaying = { final: final, done: false, onDone: onDone }; this.clearPaint(); this.resetView();
    function frame() {
      if (!self.replaying) return;
      var budget = perFrame;
      while (budget > 0 && i < ops.length) {
        var op = ops[i];
        if (op.t === "f") { self.applyFill(op); i++; budget -= 20; continue; }
        if (op.t !== "s") { i++; continue; }
        if (!rt) { rt = self.strokeBegin(op, null); self.active = rt; j = 0; }
        while (budget > 0 && j < op.p.length) { self.strokePoint(rt, op.p[j]); j++; budget--; }
        if (j >= op.p.length) { self.active = null; self.strokeCommit(rt); rt = null; i++; }
      }
      self.render();
      if (i >= ops.length) { self.stopReplay(); return; }
      requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame); this.onState(this); return true;
  };
  E.stopReplay = function (silent) {
    var r = this.replaying; if (!r) return;
    if (this.active && this.active.pig) S.Pigment.cancel(this.active.pig, null);
    this.replaying = null; this.active = null; this.sctx.clearRect(0, 0, DOC, DOC);
    this.pctx.putImageData(r.final, 0, 0); this.render(); this.onState(this);
    window.__studioReplay = { done: true, at: Date.now() };
    if (!silent && r.onDone) r.onDone();
  };

  E.ensureInkVector = function () {
    if (this.inkVec || !this.view || !this.view.parentNode) return;
    var img = document.createElement("img");
    img.id = "inkVector";
    img.alt = "";
    img.setAttribute("aria-hidden", "true");
    img.draggable = false;
    img.style.cssText = "position:absolute;pointer-events:none;display:none;z-index:1;max-width:none;mix-blend-mode:multiply;"; // vector ink art ships on a white sheet: multiply keeps the color underneath visible
    this.view.parentNode.insertBefore(img, this.view.nextSibling);
    this.inkVec = img;
  };
  E.hideInkVector = function () {
    this.inkVecReady = false;
    if (this.inkVec) { this.inkVec.style.display = "none"; this.inkVec.removeAttribute("src"); }
  };
  E.loadInkVector = function (pageId, lineImg) {
    this.ensureInkVector();
    this.inkVecToken++;
    var token = this.inkVecToken;
    this.hideInkVector();
    if (!lineImg || !pageId || pageId.indexOf("photo-") === 0) return;
    var hit = S.Packs.page(pageId);
    var png = hit && hit.page && hit.page.img;
    if (!png || !/\.png$/i.test(png)) return;
    var src = png.replace(/\.png$/i, ".svg");
    var img = this.inkVec;
    var self = this;
    img.onload = function () {
      if (token !== self.inkVecToken) return;
      self.inkVecReady = true;
      img.style.display = "block";
      self.schedule();
    };
    img.onerror = function () {
      if (token !== self.inkVecToken) return;
      self.hideInkVector();
      self.schedule();
    };
    this.inkVecSrc = src;
    img.src = src;
  };
  E.placeInkVector = function (t) {
    var img = this.inkVec;
    if (!img) return;
    if (!this.inkVecReady) { img.style.display = "none"; return; }
    img.style.display = "block";
    img.style.left = t.ox + "px";
    img.style.top = t.oy + "px";
    img.style.width = (DOC * t.s) + "px";
    img.style.height = (DOC * t.s) + "px";
  };

  // ---------- save / export
  E.saveSoon = function () { var self = this; clearTimeout(this._st); this._st = setTimeout(function () { self.save(); }, 450); };
  E.flushSave = function () { if (this._st) { clearTimeout(this._st); this._st = 0; if (this.pageId) this.save(); } };
  E.save = function () {
    this._st = 0; if (!this.pageId) return;
    if (this.replaying) { this.saveSoon(); return; }
    var id = this.pageId, ok = this.store.setRaw("paint." + id, this.paint.toDataURL("image/png"));
    if (!ok) ok = this.store.setRaw("paint." + id, this.paint.toDataURL("image/jpeg", 0.9));
    if (!ok) this.toast("Storage is full, this page could not autosave");
    var opsJson = JSON.stringify(this.ops);
    if (opsJson.length < 250 * 1024) this.store.setRaw("ops." + id, opsJson); else this.store.set("ops." + id, []);
    var touched = this.store.get("touched", {}); touched[id] = Date.now(); this.store.set("touched", touched);
    this.lastSavedAt = Date.now();
  };
  E.exportCanvas = function () { var c = mk(DOC), x = c.getContext("2d"); x.fillStyle = "#fff"; x.fillRect(0, 0, DOC, DOC); x.drawImage(this.paint, 0, 0); if (this.inkVecReady && this.inkVec && this.inkVec.naturalWidth) { x.globalCompositeOperation = "multiply"; x.drawImage(this.inkVec, 0, 0, DOC, DOC); x.globalCompositeOperation = "source-over"; } else x.drawImage(this.lines, 0, 0); return c; };
  // Reset: the WHOLE DOC x DOC page goes back to clean paper (never clipped to the zoomed/panned view or a region), every
  // scratch buffer is emptied, undo/redo history is dropped and the autosave is overwritten right away, so a reload stays clean.
  E.clearAll = function () {
    if (this.replaying) this.stopReplay(true);
    this.cancelStroke(); this.pendingFill = null; this.lastTap = null;
    this.paint.width = DOC; this.paint.height = DOC; // resets any transform / clip / composite state on the paint context
    this.clearPaint();
    [this.sctx, this.tctx, this.rctx].forEach(function (c) { c.setTransform(1, 0, 0, 1, 0, 0); c.globalCompositeOperation = "source-over"; c.globalAlpha = 1; c.clearRect(0, 0, DOC, DOC); });
    this.regionMask = null; this.undo = []; this.redo = []; this.undoBytes = 0; this.ops = [];
    clearTimeout(this._st); this._st = 0; if (this.pageId) this.save();
    this.render(); this.onState(this);
  };
  S.thumbnail = async function (store, page, size) {
    var c = mk(size), x = c.getContext("2d"); x.fillStyle = "#fff"; x.fillRect(0, 0, size, size);
    var saved = store.getRaw("paint." + page.id);
    if (saved) { try { x.drawImage(await loadImg(saved), 0, 0, size, size); } catch (e) {} }
    if (page.thumb || page.img) { try { x.globalCompositeOperation = "multiply"; x.drawImage(await loadImg(page.thumb || page.img), 0, 0, size, size); } catch (e) {} x.globalCompositeOperation = "source-over"; } else { S.Ink.drawPage(x, page, size); }
    return c;
  };
  S.ColoringEngine = Engine;
})();
