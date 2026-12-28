/* StudioCore: the unified real-media toolset (18 tools) + dedicated Eraser. Each brush draws one segment a->b onto the stroke layer.
   v3: every world (Katy's, Saige's, Melody's) gets the same collection. Chisel Marker, Colored Pencil, Paintbrush, Waxy Crayon,
   Watercolor Wash, Pastel Chalk, Charcoal Sketch, Calligraphy Nib, Glitter Gel Pen, Soft Airbrush, Rainbow Brush, Oil Paint (Impasto),
   Metallic Foil Pen, Color Blender, Neon Highlighter, Fine Splatter Mist, Fine Pen and Dotted Stipple are all painted by
   StudioCore.Pigment (core/pigment.js, Even / Layer, Stay-in-Lines). The segment functions below are the light fallback used only if
   Pigment is unavailable. "gel" (Gel Highlight) is kept hidden so older saved drawings still replay.
   Pressure: a.p / b.p is a width factor (1 for finger/mouse, 0.25..1.5 for Apple Pencil pointerType "pen").
   Brushes use the per-stroke seeded rng so Art Replay reproduces the same marks. */
(function () {
  "use strict";
  var S = window.StudioCore = window.StudioCore || {};
  function rgba(rgb, a) { return "rgba(" + rgb[0] + "," + rgb[1] + "," + rgb[2] + "," + a + ")"; }
  function mix(rgb, t, to) { to = to || [255, 255, 255]; return [Math.round(rgb[0] + (to[0] - rgb[0]) * t), Math.round(rgb[1] + (to[1] - rgb[1]) * t), Math.round(rgb[2] + (to[2] - rgb[2]) * t)]; }
  function walk(st, a, b, step, fn) {
    step = Math.max(0.6, step);
    var dx = b.x - a.x, dy = b.y - a.y, len = Math.hypot(dx, dy);
    if (len === 0) { if (!st.started) { st.started = true; fn(a.x, a.y, a.p, 0, 0); st.walkRem = step; } return; }
    st.started = true;
    var pos = st.walkRem || 0, ux = dx / len, uy = dy / len;
    while (pos <= len) { var t = pos / len; fn(a.x + dx * t, a.y + dy * t, a.p + (b.p - a.p) * t, ux, uy); pos += step; }
    st.walkRem = pos - len; st.dist += len;
  }
  function seg(ctx, a, b, w, style) { ctx.strokeStyle = style; ctx.lineWidth = w; ctx.lineCap = "round"; ctx.lineJoin = "round"; ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke(); }
  function W(st, p) { return Math.max(1, st.size * p); }
  var list = [
    { id: "marker", name: "Chisel Marker", icon: "🖊️", alpha: 1, segment: function (c, a, b, st) { seg(c, a, b, W(st, b.p), st.hex); st.dist += Math.hypot(b.x - a.x, b.y - a.y); } },
    { id: "pencil", name: "Colored Pencil", icon: "✏️", alpha: 0.85, segment: function (c, a, b, st) {
      var w = Math.max(2, W(st, b.p) * 0.5); c.fillStyle = rgba(st.rgb, 0.4);
      walk(st, a, b, 1.1, function (x, y) { for (var i = 0; i < 3; i++) { var r = st.rng(), ang = st.rng() * 6.283; c.fillRect(x + Math.cos(ang) * r * w * 0.5, y + Math.sin(ang) * r * w * 0.5, 1.4, 1.4); } });
    } },
    { id: "oil", name: "Paintbrush", icon: "🖌️", alpha: 1, segment: function (c, a, b, st) {
      var w = W(st, b.p), dx = b.x - a.x, dy = b.y - a.y, len = Math.hypot(dx, dy) || 1, nx = -dy / len, ny = dx / len;
      for (var i = 0; i < st.bristles.length; i++) { var br = st.bristles[i], o = br.off * w * 0.5; seg(c, { x: a.x + nx * o, y: a.y + ny * o }, { x: b.x + nx * o, y: b.y + ny * o }, Math.max(1.5, w * br.w), br.col); }
    } },
    { id: "crayon", name: "Waxy Crayon", icon: "🖍️", alpha: 0.95, segment: function (c, a, b, st) {
      var w = W(st, b.p); c.fillStyle = rgba(st.rgb, 0.85);
      walk(st, a, b, 2, function (x, y) { var n = Math.ceil(w * 0.9); for (var i = 0; i < n; i++) { if (st.rng() < 0.32) continue; var r = Math.sqrt(st.rng()) * w * 0.5, ang = st.rng() * 6.283; c.fillRect(x + Math.cos(ang) * r, y + Math.sin(ang) * r, 2.2, 2.2); } });
    } },
    { id: "watercolor", name: "Watercolor Wash", icon: "💧", alpha: 0.9, segment: function (c, a, b, st) {
      var base = W(st, b.p);
      walk(st, a, b, Math.max(2, base * 0.18), function (x, y) {
        var r = base * 0.6 * (0.85 + st.rng() * 0.3), g = c.createRadialGradient(x, y, 0, x, y, r);
        g.addColorStop(0, rgba(st.rgb, 0.05)); g.addColorStop(0.78, rgba(st.rgb, 0.08)); g.addColorStop(0.93, rgba(st.rgb, 0.14)); g.addColorStop(1, rgba(st.rgb, 0));
        c.fillStyle = g; c.beginPath(); c.arc(x, y, r, 0, 6.283); c.fill();
      });
    } },
    { id: "chalk", name: "Pastel Chalk", icon: "🩰", alpha: 0.9, segment: function (c, a, b, st) {
      var w = W(st, b.p), soft = mix(st.rgb, 0.25); c.fillStyle = rgba(soft, 0.55);
      walk(st, a, b, 2, function (x, y) { for (var i = 0; i < 7; i++) { if (st.rng() < 0.25) continue; var ox = (st.rng() - 0.5) * w, oy = (st.rng() - 0.5) * w * 0.8, s = 1.5 + st.rng() * 2.5; c.fillRect(x + ox, y + oy, s, s * 0.6); } });
    } },
    { id: "charcoal", name: "Charcoal Sketch", icon: "🪨", alpha: 0.9, segment: function (c, a, b, st) {
      var w = W(st, b.p), dark = mix(st.rgb, 0.55, [22, 18, 26]);
      walk(st, a, b, 1.6, function (x, y, p, ux, uy) {
        c.fillStyle = rgba(dark, 0.35); for (var i = 0; i < 5; i++) { var ox = (st.rng() - 0.5) * w, oy = (st.rng() - 0.5) * w; c.fillRect(x + ox, y + oy, 1.8, 1.8); }
        if (st.rng() < 0.3) { var o = (st.rng() - 0.5) * w; c.strokeStyle = rgba(dark, 0.3); c.lineWidth = 1; c.beginPath(); c.moveTo(x - uy * o, y + ux * o); c.lineTo(x - uy * o + ux * 6, y + ux * o + uy * 6); c.stroke(); }
      });
    } },
    { id: "calligraphy", name: "Calligraphy Nib", icon: "🪶", alpha: 1, segment: function (c, a, b, st) {
      var w = W(st, b.p) * 0.6, ang = st.nibAngle, nx = Math.cos(ang) * w, ny = Math.sin(ang) * w, wa = W(st, a.p) * 0.6, ax = Math.cos(ang) * wa, ay = Math.sin(ang) * wa;
      c.fillStyle = st.hex; c.beginPath(); c.moveTo(a.x + ax, a.y + ay); c.lineTo(b.x + nx, b.y + ny); c.lineTo(b.x - nx, b.y - ny); c.lineTo(a.x - ax, a.y - ay); c.closePath(); c.fill();
      seg(c, a, b, 1.2, st.hex);
    } },
    { id: "glitter", name: "Glitter Gel Pen", icon: "✨", alpha: 1, segment: function (c, a, b, st) {
      var w = W(st, b.p), light = mix(st.rgb, 0.55), gold = [246, 214, 128];
      walk(st, a, b, Math.max(2, w * 0.22), function (x, y) {
        for (var i = 0; i < 4; i++) {
          var r = Math.sqrt(st.rng()) * w * 0.55, ang = st.rng() * 6.283, px = x + Math.cos(ang) * r, py = y + Math.sin(ang) * r, k = st.rng();
          c.fillStyle = k < 0.55 ? st.hex : k < 0.8 ? rgba(light, 1) : rgba(gold, 1);
          if (k > 0.93) { var s = 2 + st.rng() * 4; c.beginPath(); c.moveTo(px, py - s); c.lineTo(px + s * 0.3, py); c.lineTo(px, py + s); c.lineTo(px - s * 0.3, py); c.closePath(); c.fill(); c.fillRect(px - s, py - 0.6, s * 2, 1.2); }
          else { c.beginPath(); c.arc(px, py, 0.8 + st.rng() * 1.8, 0, 6.283); c.fill(); }
        }
      });
    } },
    { id: "airbrush", name: "Soft Airbrush", icon: "🌫️", alpha: 0.9, segment: function (c, a, b, st) {
      var w = W(st, b.p); c.fillStyle = rgba(st.rgb, 0.22);
      walk(st, a, b, Math.max(1.5, w * 0.08), function (x, y) { for (var i = 0; i < 16; i++) { var u = st.rng() + st.rng() + st.rng() - 1.5, v = st.rng() + st.rng() + st.rng() - 1.5; c.fillRect(x + u * w * 0.55, y + v * w * 0.55, 1.6, 1.6); } });
    } },
    { id: "rainbow", name: "Rainbow Brush", icon: "🌈", alpha: 1, segment: function (c, a, b, st) {
      var hue = (st.hue0 + st.dist * 0.5) % 360; seg(c, a, b, W(st, b.p), "hsl(" + hue.toFixed(1) + ",82%,62%)"); st.dist += Math.hypot(b.x - a.x, b.y - a.y);
    } },
    { id: "impasto", name: "Oil Paint (Impasto)", icon: "🎨", alpha: 1, segment: function (c, a, b, st) {
      var w = W(st, b.p) * 1.05, dx = b.x - a.x, dy = b.y - a.y, len = Math.hypot(dx, dy) || 1, nx = -dy / len, ny = dx / len, dk = mix(st.rgb, 0.35, [20, 16, 12]), lt = mix(st.rgb, 0.4);
      seg(c, a, b, w, st.hex);
      for (var i = -3; i <= 3; i++) { var o = i * w * 0.13; seg(c, { x: a.x + nx * o, y: a.y + ny * o }, { x: b.x + nx * o, y: b.y + ny * o }, Math.max(1, w * 0.05), rgba(i % 2 ? dk : lt, 0.45)); }
    } },
    { id: "foil", name: "Metallic Foil Pen", icon: "🪙", alpha: 1, segment: function (c, a, b, st) {
      var w = Math.max(2, W(st, b.p) * 0.6), dx = b.x - a.x, dy = b.y - a.y, len = Math.hypot(dx, dy) || 1, nx = -dy / len, ny = dx / len;
      seg(c, a, b, w, rgba(mix(st.rgb, 0.3, [30, 24, 16]), 1)); seg(c, a, b, w * 0.6, st.hex);
      var o = -w * 0.18; seg(c, { x: a.x + nx * o, y: a.y + ny * o }, { x: b.x + nx * o, y: b.y + ny * o }, Math.max(1, w * 0.18), rgba(mix(st.rgb, 0.8), 0.9));
    } },
    { id: "smudge", name: "Color Blender", icon: "🫳", alpha: 0.85, segment: function (c, a, b, st) {
      var w = W(st, b.p);
      walk(st, a, b, Math.max(2, w * 0.2), function (x, y) {
        var px = Math.max(0, Math.min(1023, Math.round(x))), py = Math.max(0, Math.min(1023, Math.round(y)));
        var d = st.paint.getImageData(px, py, 1, 1).data, sample = d[3] < 10 ? [255, 255, 255] : [d[0], d[1], d[2]];
        st.carry = st.carry ? mix(st.carry, 0.18, sample) : sample;
        var r = w * 0.55, g = c.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, rgba(st.carry, 0.35)); g.addColorStop(1, rgba(st.carry, 0));
        c.fillStyle = g; c.beginPath(); c.arc(x, y, r, 0, 6.283); c.fill();
      });
    } },
    { id: "neon", name: "Neon Highlighter", icon: "🖍", alpha: 0.6, segment: function (c, a, b, st) {
      var w = W(st, b.p) * 1.1; seg(c, a, b, w * 1.3, rgba(st.rgb, 0.18)); seg(c, a, b, w, st.hex);
    } },
    { id: "splatter", name: "Fine Splatter Mist", icon: "💦", alpha: 1, segment: function (c, a, b, st) {
      var w = W(st, b.p); c.fillStyle = st.hex;
      walk(st, a, b, Math.max(1.5, w * 0.15), function (x, y) {
        for (var i = 0; i < 3; i++) { var r = (st.rng() + st.rng() - 1) * w * 1.2, an = st.rng() * 6.283, u = st.rng(); c.beginPath(); c.arc(x + Math.cos(an) * r, y + Math.sin(an) * r, 0.5 + w * 0.1 * u * u * u * u, 0, 6.283); c.fill(); }
      });
    } },
    { id: "pen", name: "Fine Pen", icon: "✒️", alpha: 1, segment: function (c, a, b, st) { seg(c, a, b, Math.max(1.5, W(st, b.p) * 0.28), st.hex); } },
    { id: "stipple", name: "Dotted Stipple", icon: "⚫", alpha: 1, segment: function (c, a, b, st) {
      var w = W(st, b.p); c.fillStyle = st.hex;
      walk(st, a, b, Math.max(3, w * 0.9), function (x, y) { c.beginPath(); c.arc(x, y, Math.max(1, w * 0.28 * (0.7 + st.rng() * 0.6)), 0, 6.283); c.fill(); });
    } },
    { id: "gel", name: "Gel Highlight", icon: "🫧", alpha: 0.5, hidden: true, segment: function (c, a, b, st) {
      var w = W(st, b.p) * 1.3; seg(c, a, b, w, st.hex);
      var ox = -w * 0.22, oy = -w * 0.22; seg(c, { x: a.x + ox, y: a.y + oy }, { x: b.x + ox, y: b.y + oy }, Math.max(1.5, w * 0.18), "rgba(255,255,255,0.95)");
    } }
  ];
  var eraser = { id: "eraser", name: "Eraser", icon: "🧽", alpha: 1, erase: true, segment: function (c, a, b, st) { seg(c, a, b, W(st, b.p) * 1.2, "#fff"); } };
  S.Brushes = {
    list: list, eraser: eraser, visible: list.filter(function (b) { return !b.hidden; }),
    get: function (id) { return id === "eraser" ? eraser : (list.find(function (b) { return b.id === id; }) || list[0]); },
    prepare: function (st) {
      st.hue0 = st.rng() * 360; st.nibAngle = st.tiltAngle != null ? st.tiltAngle : -Math.PI / 4;
      st.bristles = []; for (var i = 0; i < 6; i++) { var t = (st.rng() - 0.5) * 0.5; st.bristles.push({ off: -1 + i * 0.4, w: 0.22 + st.rng() * 0.1, col: rgba(t > 0 ? mix(st.rgb, t) : mix(st.rgb, -t, [20, 16, 22]), 0.9) }); }
      return st;
    },
    mix: mix
  };
})();
