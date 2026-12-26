/* StudioCore: Ink - bold-line drawing kit for original coloring pages (1024 x 1024 page space).
   Packs register pages with StudioPacks.register({ id, title, emoji, pages: [{ id, title, draw: function (d) {...} }] }). */
(function () {
  "use strict";
  var S = window.StudioCore = window.StudioCore || {};
  var DEG = Math.PI / 180;
  function smoothPath(ctx, pts, closed) {
    var n = pts.length / 2; if (n < 2) return;
    function P(i) { if (closed) i = (i + n) % n; else i = Math.max(0, Math.min(n - 1, i)); return [pts[i * 2], pts[i * 2 + 1]]; }
    ctx.moveTo(pts[0], pts[1]);
    var last = closed ? n : n - 1;
    for (var i = 0; i < last; i++) {
      var p0 = P(i - 1), p1 = P(i), p2 = P(i + 1), p3 = P(i + 2);
      ctx.bezierCurveTo(p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6, p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6, p2[0], p2[1]);
    }
    if (closed) ctx.closePath();
  }
  function makePen(ctx) {
    var d = {
      ctx: ctx,
      lw: function (w) { ctx.lineWidth = w; return d; },
      path: function (s) { ctx.stroke(new Path2D(s)); return d; },
      circle: function (x, y, r) { ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.stroke(); return d; },
      dot: function (x, y, r) { ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill(); return d; },
      ellipse: function (x, y, rx, ry, rot) { ctx.beginPath(); ctx.ellipse(x, y, rx, ry, (rot || 0) * DEG, 0, Math.PI * 2); ctx.stroke(); return d; },
      arc: function (x, y, r, a0, a1) { ctx.beginPath(); ctx.arc(x, y, r, a0 * DEG, a1 * DEG); ctx.stroke(); return d; },
      earc: function (x, y, rx, ry, a0, a1, rot) { ctx.beginPath(); ctx.ellipse(x, y, rx, ry, (rot || 0) * DEG, a0 * DEG, a1 * DEG); ctx.stroke(); return d; },
      rect: function (x, y, w, h, r) {
        r = Math.min(r || 0, w / 2, h / 2); ctx.beginPath();
        ctx.moveTo(x + r, y); ctx.lineTo(x + w - r, y); ctx.arcTo(x + w, y, x + w, y + r, r); ctx.lineTo(x + w, y + h - r); ctx.arcTo(x + w, y + h, x + w - r, y + h, r);
        ctx.lineTo(x + r, y + h); ctx.arcTo(x, y + h, x, y + h - r, r); ctx.lineTo(x, y + r); ctx.arcTo(x, y, x + r, y, r); ctx.closePath(); ctx.stroke(); return d;
      },
      line: function (x1, y1, x2, y2) { ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke(); return d; },
      poly: function (pts, closed) { ctx.beginPath(); ctx.moveTo(pts[0], pts[1]); for (var i = 2; i < pts.length; i += 2) ctx.lineTo(pts[i], pts[i + 1]); if (closed !== false) ctx.closePath(); ctx.stroke(); return d; },
      curve: function (pts, closed) { ctx.beginPath(); smoothPath(ctx, pts, closed !== false); ctx.stroke(); return d; },
      open: function (pts) { return d.curve(pts, false); },
      tube: function (center, widths) {
        var n = center.length / 2, L = [], Rp = [], R = [];
        for (var i = 0; i < n; i++) {
          var a = Math.max(0, i - 1), b = Math.min(n - 1, i + 1);
          var dx = center[b * 2] - center[a * 2], dy = center[b * 2 + 1] - center[a * 2 + 1], len = Math.hypot(dx, dy) || 1;
          var nx = -dy / len, ny = dx / len, w = (Array.isArray(widths) ? widths[i] : widths) / 2;
          L.push(center[i * 2] + nx * w, center[i * 2 + 1] + ny * w); Rp.push([center[i * 2] - nx * w, center[i * 2 + 1] - ny * w]);
        }
        for (var j = Rp.length - 1; j >= 0; j--) R.push(Rp[j][0], Rp[j][1]);
        d.curve(L.concat(R), true); return { left: L, right: R };
      },
      star: function (cx, cy, R, r, n, rot) {
        n = n || 5; rot = rot == null ? -90 : rot; var pts = [];
        for (var i = 0; i < n * 2; i++) { var rr = i % 2 ? r : R, a = (rot + i * 180 / n) * DEG; pts.push(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr); }
        return d.poly(pts, true);
      },
      heart: function (cx, cy, s) {
        ctx.beginPath(); ctx.moveTo(cx, cy + s * 0.9);
        ctx.bezierCurveTo(cx - s * 1.4, cy + s * 0.1, cx - s * 0.9, cy - s * 0.95, cx, cy - s * 0.35);
        ctx.bezierCurveTo(cx + s * 0.9, cy - s * 0.95, cx + s * 1.4, cy + s * 0.1, cx, cy + s * 0.9); ctx.closePath(); ctx.stroke(); return d;
      },
      flower: function (cx, cy, R, n, pr) {
        n = n || 6; pr = pr || R * 0.55;
        for (var i = 0; i < n; i++) { var a = i * 2 * Math.PI / n; d.ellipse(cx + Math.cos(a) * R * 0.62, cy + Math.sin(a) * R * 0.62, pr, pr * 0.62, a / DEG); }
        return d.circle(cx, cy, R * 0.32);
      },
      leaf: function (x, y, len, ang, wid) {
        wid = wid || len * 0.38; var a = ang * DEG, ex = x + Math.cos(a) * len, ey = y + Math.sin(a) * len, nx = -Math.sin(a) * wid, ny = Math.cos(a) * wid;
        var mx = (x + ex) / 2, my = (y + ey) / 2;
        ctx.beginPath(); ctx.moveTo(x, y); ctx.quadraticCurveTo(mx + nx, my + ny, ex, ey); ctx.quadraticCurveTo(mx - nx, my - ny, x, y); ctx.closePath(); ctx.stroke();
        d.line(x, y, x + (ex - x) * 0.8, y + (ey - y) * 0.8); return d;
      },
      cloud: function (cx, cy, w) {
        var h = w * 0.42, b = cy + h * 0.35;
        ctx.beginPath(); ctx.moveTo(cx - w / 2, b);
        ctx.bezierCurveTo(cx - w / 2 - h * 0.5, b, cx - w / 2 - h * 0.3, cy - h * 0.4, cx - w * 0.28, cy - h * 0.25);
        ctx.bezierCurveTo(cx - w * 0.25, cy - h * 1.05, cx + w * 0.05, cy - h * 1.15, cx + w * 0.1, cy - h * 0.5);
        ctx.bezierCurveTo(cx + w * 0.22, cy - h * 0.95, cx + w * 0.5 + h * 0.2, cy - h * 0.6, cx + w * 0.38, cy - h * 0.05);
        ctx.bezierCurveTo(cx + w / 2 + h * 0.5, cy, cx + w / 2 + h * 0.4, b, cx + w / 2, b);
        ctx.closePath(); ctx.stroke(); return d;
      },
      drop: function (x, y, s) { ctx.beginPath(); ctx.moveTo(x, y - s); ctx.bezierCurveTo(x + s * 0.2, y - s * 0.5, x + s * 0.6, y, x + s * 0.6, y + s * 0.35); ctx.arc(x, y + s * 0.35, s * 0.6, 0, Math.PI); ctx.bezierCurveTo(x - s * 0.6, y, x - s * 0.2, y - s * 0.5, x, y - s); ctx.closePath(); ctx.stroke(); return d; },
      face: function (cx, cy, s, closedEyes) {
        var ex = s * 0.38, ey = -s * 0.05;
        if (closedEyes) { d.arc(cx - ex, cy + ey, s * 0.14, 20, 160); d.arc(cx + ex, cy + ey, s * 0.14, 20, 160); }
        else { d.dot(cx - ex, cy + ey, s * 0.1); d.dot(cx + ex, cy + ey, s * 0.1); }
        d.arc(cx, cy + s * 0.12, s * 0.14, 20, 160);
        var lw = ctx.lineWidth; ctx.lineWidth = Math.max(3, lw * 0.5);
        d.ellipse(cx - s * 0.62, cy + s * 0.18, s * 0.14, s * 0.08); d.ellipse(cx + s * 0.62, cy + s * 0.18, s * 0.14, s * 0.08);
        ctx.lineWidth = lw; return d;
      },
      sparkle: function (x, y, s) { return d.poly([x, y - s, x + s * 0.25, y - s * 0.25, x + s, y, x + s * 0.25, y + s * 0.25, x, y + s, x - s * 0.25, y + s * 0.25, x - s, y, x - s * 0.25, y - s * 0.25], true); },
      grass: function (x0, x1, y, h) { var pts = []; for (var x = x0, i = 0; x <= x1; x += h * 0.5, i++) pts.push(x, i % 2 ? y - h : y); return d.poly(pts, false); }
    };
    return d;
  }
  S.Ink = {
    LINE: "#16121a",
    drawPage: function (ctx, page, size) {
      var s = size / 1024;
      ctx.save(); ctx.setTransform(s, 0, 0, s, 0, 0);
      ctx.lineCap = "round"; ctx.lineJoin = "round"; ctx.strokeStyle = S.Ink.LINE; ctx.fillStyle = S.Ink.LINE; ctx.lineWidth = 7;
      var d = makePen(ctx);
      ctx.lineWidth = 9; d.rect(22, 22, 980, 980, 36); ctx.lineWidth = 7;
      try { page.draw(d); } catch (e) { console.warn("page draw", page.id, e && e.message); }
      ctx.restore();
    }
  };
  var packs = [];
  window.StudioPacks = S.Packs = {
    register: function (pack) { if (!packs.some(function (p) { return p.id === pack.id; })) packs.push(pack); },
    list: function (ids) { return ids && ids.length ? ids.map(function (id) { return packs.find(function (p) { return p.id === id; }); }).filter(Boolean) : packs.slice(); },
    page: function (pageId) { for (var i = 0; i < packs.length; i++) { var pg = packs[i].pages.find(function (p) { return p.id === pageId; }); if (pg) return { pack: packs[i], page: pg }; } return null; }
  };
})();
