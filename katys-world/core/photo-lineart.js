/* StudioCore: 100% on-device Photo -> Coloring Page. File picker only (no camera API), no uploads, no network.
   Pipeline: fit to 1024 page -> grayscale -> box blur -> Sobel edges -> adaptive (local-mean) threshold -> speck cleanup ->
   Line Boldness dilation -> closing frame so Tap-to-Fill works. Output: black line art on a transparent 1024 canvas. */
(function () {
  "use strict";
  var S = window.StudioCore = window.StudioCore || {};
  var N = 1024;
  function mk(w, h) { var c = document.createElement("canvas"); c.width = w; c.height = h || w; return c; }
  function boxBlur(src, w, h, r) {
    if (r < 1) return src;
    var tmp = new Float32Array(w * h), out = new Float32Array(w * h), win = 2 * r + 1;
    for (var y = 0; y < h; y++) { var row = y * w, acc = 0; for (var x = -r; x <= r; x++) acc += src[row + Math.min(w - 1, Math.max(0, x))]; for (var x2 = 0; x2 < w; x2++) { tmp[row + x2] = acc / win; acc += src[row + Math.min(w - 1, x2 + r + 1)] - src[row + Math.max(0, x2 - r)]; } }
    for (var x3 = 0; x3 < w; x3++) { var acc2 = 0; for (var y2 = -r; y2 <= r; y2++) acc2 += tmp[Math.min(h - 1, Math.max(0, y2)) * w + x3]; for (var y3 = 0; y3 < h; y3++) { out[y3 * w + x3] = acc2 / win; acc2 += tmp[Math.min(h - 1, y3 + r + 1) * w + x3] - tmp[Math.max(0, y3 - r) * w + x3]; } }
    return out;
  }
  S.PhotoLineArt = {
    fileToImage: function (file) {
      return new Promise(function (res, rej) {
        if (!file || !/^image\//.test(file.type || "image/")) { rej(new Error("Please choose a photo")); return; }
        var url = URL.createObjectURL(file), img = new Image();
        img.onload = function () { URL.revokeObjectURL(url); res(img); };
        img.onerror = function () { URL.revokeObjectURL(url); rej(new Error("That photo could not be opened")); };
        img.src = url;
      });
    },
    samplePhoto: function () {
      var c = mk(900, 680), x = c.getContext("2d");
      var sky = x.createLinearGradient(0, 0, 0, 680); sky.addColorStop(0, "#9cc8ec"); sky.addColorStop(1, "#f7d9c4"); x.fillStyle = sky; x.fillRect(0, 0, 900, 680);
      x.fillStyle = "#f6c453"; x.beginPath(); x.arc(720, 150, 70, 0, 6.283); x.fill();
      x.fillStyle = "#fff"; [[180, 120, 60], [240, 105, 48], [290, 128, 40]].forEach(function (b) { x.beginPath(); x.arc(b[0], b[1], b[2], 0, 6.283); x.fill(); });
      x.fillStyle = "#7fae6e"; x.beginPath(); x.moveTo(0, 470); x.quadraticCurveTo(250, 360, 520, 460); x.quadraticCurveTo(720, 520, 900, 420); x.lineTo(900, 680); x.lineTo(0, 680); x.fill();
      x.fillStyle = "#e9e1d2"; x.fillRect(360, 330, 240, 190); x.fillStyle = "#b5523f"; x.beginPath(); x.moveTo(340, 340); x.lineTo(480, 230); x.lineTo(620, 340); x.fill();
      x.fillStyle = "#7a4b35"; x.fillRect(455, 420, 50, 100); x.fillStyle = "#8fc3e6"; x.fillRect(385, 370, 50, 45); x.fillRect(525, 370, 50, 45);
      x.fillStyle = "#6b4a33"; x.fillRect(150, 400, 28, 140); x.fillStyle = "#4f8f4a"; x.beginPath(); x.arc(164, 380, 80, 0, 6.283); x.fill();
      x.fillStyle = "#3d3540"; x.beginPath(); x.ellipse(700, 560, 70, 45, 0, 0, 6.283); x.fill(); x.beginPath(); x.arc(760, 510, 34, 0, 6.283); x.fill();
      x.beginPath(); x.moveTo(740, 485); x.lineTo(748, 455); x.lineTo(762, 480); x.fill(); x.beginPath(); x.moveTo(768, 480); x.lineTo(782, 455); x.lineTo(788, 488); x.fill();
      x.strokeStyle = "#3d3540"; x.lineWidth = 14; x.lineCap = "round"; x.beginPath(); x.moveTo(635, 570); x.quadraticCurveTo(590, 540, 610, 500); x.stroke();
      x.fillStyle = "#e96f8f"; [[250, 600], [300, 620], [560, 610], [840, 600]].forEach(function (f) { x.beginPath(); x.arc(f[0], f[1], 14, 0, 6.283); x.fill(); });
      var d = x.getImageData(0, 0, 900, 680), p = d.data, seed = 7; for (var i = 0; i < p.length; i += 4) { seed = (seed * 16807) % 2147483647; var n = (seed / 2147483647 - 0.5) * 14; p[i] += n; p[i + 1] += n; p[i + 2] += n; } x.putImageData(d, 0, 0);
      return c;
    },
    fit: function (src) {
      var w = src.naturalWidth || src.width, h = src.naturalHeight || src.height, sc = Math.min((N - 64) / w, (N - 64) / h);
      var dw = Math.round(w * sc), dh = Math.round(h * sc), ox = Math.round((N - dw) / 2), oy = Math.round((N - dh) / 2);
      var c = mk(N), x = c.getContext("2d", { willReadFrequently: true }); x.fillStyle = "#fff"; x.fillRect(0, 0, N, N); x.drawImage(src, ox, oy, dw, dh);
      return { canvas: c, box: [ox, oy, dw, dh] };
    },
    convert: function (src, opt) {
      opt = opt || {}; var bold = Math.max(1, Math.min(6, opt.boldness || 3)), detail = Math.max(1, Math.min(10, opt.detail || 5));
      var f = this.fit(src), ctx = f.canvas.getContext("2d", { willReadFrequently: true }), data = ctx.getImageData(0, 0, N, N).data;
      var g = new Float32Array(N * N);
      for (var i = 0, j = 0; i < g.length; i++, j += 4) g[i] = data[j] * 0.299 + data[j + 1] * 0.587 + data[j + 2] * 0.114;
      var r = Math.round(4 - (detail - 1) * 3 / 9); g = boxBlur(g, N, N, r);
      var mag = new Float32Array(N * N);
      for (var y = 1; y < N - 1; y++) for (var x = 1; x < N - 1; x++) {
        var k = y * N + x, a = g[k - N - 1], b = g[k - N], c = g[k - N + 1], d = g[k - 1], e = g[k + 1], ff = g[k + N - 1], gg = g[k + N], hh = g[k + N + 1];
        var gx = c + 2 * e + hh - a - 2 * d - ff, gy = ff + 2 * gg + hh - a - 2 * b - c; mag[k] = Math.sqrt(gx * gx + gy * gy);
      }
      var I = new Float64Array((N + 1) * (N + 1));
      for (var y2 = 1; y2 <= N; y2++) { var rs = 0; for (var x2 = 1; x2 <= N; x2++) { rs += mag[(y2 - 1) * N + x2 - 1]; I[y2 * (N + 1) + x2] = I[(y2 - 1) * (N + 1) + x2] + rs; } }
      var R = 15, base = 70 - (detail - 1) * 6, kf = 1.5 + (10 - detail) * 0.06, edge = new Uint8Array(N * N);
      for (var y3 = 0; y3 < N; y3++) { var ya = Math.max(0, y3 - R), yb = Math.min(N, y3 + R + 1); for (var x3 = 0; x3 < N; x3++) {
        var xa = Math.max(0, x3 - R), xb = Math.min(N, x3 + R + 1), area = (yb - ya) * (xb - xa);
        var mean = (I[yb * (N + 1) + xb] - I[ya * (N + 1) + xb] - I[yb * (N + 1) + xa] + I[ya * (N + 1) + xa]) / area, m = mag[y3 * N + x3];
        if (m > base && m > mean * kf) edge[y3 * N + x3] = 1;
      } }
      var clean = new Uint8Array(N * N);
      for (var y4 = 1; y4 < N - 1; y4++) for (var x4 = 1; x4 < N - 1; x4++) { var q = y4 * N + x4; if (!edge[q]) continue; var nb = edge[q - 1] + edge[q + 1] + edge[q - N] + edge[q + N] + edge[q - N - 1] + edge[q - N + 1] + edge[q + N - 1] + edge[q + N + 1]; if (nb >= 2) clean[q] = 1; }
      var out = clean;
      for (var it = 1; it < bold; it++) {
        var nx = new Uint8Array(N * N);
        for (var y5 = 1; y5 < N - 1; y5++) for (var x5 = 1; x5 < N - 1; x5++) { var q2 = y5 * N + x5; nx[q2] = out[q2] || out[q2 - 1] || out[q2 + 1] || out[q2 - N] || out[q2 + N] ? 1 : 0; }
        out = nx;
      }
      var lc = mk(N), lx = lc.getContext("2d"), img = lx.createImageData(N, N), od = img.data, count = 0;
      for (var p2 = 0, o2 = 0; p2 < out.length; p2++, o2 += 4) { od[o2] = 22; od[o2 + 1] = 18; od[o2 + 2] = 26; if (out[p2]) { od[o2 + 3] = 255; count++; } }
      lx.putImageData(img, 0, 0);
      lx.strokeStyle = "#16121a"; lx.lineWidth = 6; lx.lineJoin = "round"; var b2 = f.box; lx.strokeRect(b2[0] - 3, b2[1] - 3, b2[2] + 6, b2[3] + 6);
      return { canvas: lc, inkRatio: count / (N * N), box: f.box };
    }
  };
})();
