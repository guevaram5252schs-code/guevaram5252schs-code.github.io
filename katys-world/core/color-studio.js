/* StudioCore: 16.7M-Color Studio. HSB square + rainbow Hue + Tone/Shade + Opacity, Hex & RGB inputs, Eyedropper,
   90+ named shades in families, saved Favorite Colors (scoped storage). */
(function () {
  "use strict";
  var S = window.StudioCore = window.StudioCore || {};
  var FAMILIES = [
    ["Rose & Pink", [["Blush", "#f6c9d3"], ["Petal", "#f3a6b8"], ["Rose", "#e07a95"], ["Dusty Rose", "#c98b98"], ["Peony", "#e45c86"], ["Bubblegum", "#f58fb7"], ["Raspberry", "#c2335f"], ["Orchid Pink", "#e9a1c9"], ["Ballet", "#f9dde3"], ["Mauve", "#b9849a"]]],
    ["Reds & Berry", [["Cherry", "#d1283c"], ["Poppy", "#e8443a"], ["Crimson", "#a8172f"], ["Wine", "#7a1f35"], ["Brick", "#b5473a"], ["Strawberry", "#e94f64"], ["Cranberry", "#9d2342"], ["Garnet", "#6e1b2d"], ["Scarlet", "#f23a2e"]]],
    ["Corals & Oranges", [["Coral", "#f27b6b"], ["Peach", "#f9b78f"], ["Apricot", "#f7a35c"], ["Tangerine", "#f2852a"], ["Pumpkin", "#d9661f"], ["Terracotta", "#c46a4a"], ["Salmon", "#f49a85"], ["Papaya", "#fb9c51"], ["Rust", "#a84b24"]]],
    ["Golds & Yellows", [["Butter", "#fbe7a1"], ["Lemon", "#f7dc4d"], ["Sunflower", "#f5bf27"], ["Honey", "#e4a632"], ["Mustard", "#cc9a2b"], ["Champagne", "#efd9a7"], ["Gold", "#d4a73c"], ["Marigold", "#f3a712"], ["Cream", "#fbf3dc"]]],
    ["Greens & Sage", [["Sage", "#9cae8f"], ["Mint Leaf", "#8fd1a8"], ["Fern", "#5f9b5a"], ["Olive", "#7d8a3c"], ["Moss", "#5e7046"], ["Pistachio", "#bcd59a"], ["Emerald", "#2f9a6b"], ["Forest", "#2e5b3c"], ["Matcha", "#a9bf6b"], ["Eucalyptus", "#7fa59a"]]],
    ["Teals & Mint", [["Seafoam", "#9fe1cf"], ["Mint", "#bdeedd"], ["Teal", "#2a9d93"], ["Lagoon", "#3fb8c1"], ["Peacock", "#1f7a87"], ["Aqua", "#7fd6e3"], ["Jade", "#4fae8f"], ["Deep Teal", "#1d5c63"]]],
    ["Blues", [["Sky", "#a8d3f2"], ["Powder", "#c8def3"], ["Cornflower", "#6f95e2"], ["Denim", "#4e6f9e"], ["Cobalt", "#2f55c4"], ["Navy", "#25335f"], ["Periwinkle", "#9aa6ec"], ["Ocean", "#2b7cc1"], ["Midnight", "#1c2446"]]],
    ["Purples & Plum", [["Lavender", "#c8b4ea"], ["Lilac", "#d9b8e3"], ["Wisteria", "#a88bd6"], ["Amethyst", "#8a5cc2"], ["Plum", "#7b3f6e"], ["Grape", "#5e3b8f"], ["Violet", "#7d4fd9"], ["Mulberry", "#8c2f5e"], ["Heather", "#b39bb8"], ["Eggplant", "#4a2645"]]],
    ["Browns & Neutrals", [["Latte", "#c8a27c"], ["Mocha", "#8a6047"], ["Cocoa", "#5d3a2a"], ["Caramel", "#c27c3e"], ["Sand", "#dcc5a1"], ["Oat", "#e8dcc4"], ["Taupe", "#a39383"], ["Stone", "#8e8b86"], ["Charcoal", "#3a3740"], ["Soft White", "#fbf8f3"]]],
    ["Warm Tones", [["Porcelain", "#f6e1d3"], ["Shell", "#efcfb8"], ["Honey Tan", "#d9a77f"], ["Golden Tan", "#c68a5e"], ["Amber Tan", "#a96e45"], ["Chestnut", "#8a5535"], ["Espresso", "#5a3826"], ["Deep Umber", "#3f271c"]]]
  ];
  S.NAMED_SHADES = FAMILIES;
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function hsv2rgb(h, s, v) { var f = function (n) { var k = (n + h / 60) % 6; return v - v * s * Math.max(0, Math.min(k, 4 - k, 1)); }; return [Math.round(f(5) * 255), Math.round(f(3) * 255), Math.round(f(1) * 255)]; }
  function rgb2hsv(r, g, b) { r /= 255; g /= 255; b /= 255; var mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn, h = 0; if (d) { if (mx === r) h = ((g - b) / d) % 6; else if (mx === g) h = (b - r) / d + 2; else h = (r - g) / d + 4; h *= 60; if (h < 0) h += 360; } return [h, mx ? d / mx : 0, mx]; }
  function toHex(rgb) { return "#" + rgb.map(function (v) { return (clamp(Math.round(v), 0, 255) | 256).toString(16).slice(1); }).join(""); }
  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  S.ColorStudio = function (root, o) {
    var store = o.storage, favKey = "colorFavs.v1";
    var st = { h: 340, s: 0.55, v: 0.77, tone: 0, opacity: o.opacity == null ? 1 : o.opacity };
    root.classList.add("cs");
    var top = el("div", "cs-top"), sw = el("div", "cs-swatch"); sw.setAttribute("aria-label", "Current color");
    var hex = el("input", "cs-hex"); hex.type = "text"; hex.maxLength = 7; hex.setAttribute("aria-label", "Hex color"); hex.spellcheck = false;
    var rgbWrap = el("div", "cs-rgb"), rgbIn = ["R", "G", "B"].map(function (n) { var l = el("label", "cs-rgbl"), s = el("span", null, n), i = el("input"); i.type = "number"; i.min = 0; i.max = 255; i.inputMode = "numeric"; i.setAttribute("aria-label", n); l.appendChild(s); l.appendChild(i); rgbWrap.appendChild(l); return i; });
    top.appendChild(sw); top.appendChild(hex); top.appendChild(rgbWrap);
    var sv = el("canvas", "cs-sv"); sv.setAttribute("aria-label", "Saturation and brightness"); var svc = sv.getContext("2d");
    function slider(cls, label, min, max, val, step) { var l = el("label", "cs-sl " + cls), s = el("span", null, label), i = el("input"); i.type = "range"; i.min = min; i.max = max; i.step = step || 1; i.value = val; l.appendChild(s); l.appendChild(i); return { l: l, i: i }; }
    var hue = slider("cs-hue", "Hue", 0, 360, st.h), tone = slider("cs-tone", "Tone / Shade", -60, 60, 0), op = slider("cs-op", "Opacity", 5, 100, Math.round(st.opacity * 100));
    var acts = el("div", "cs-acts"), eye = el("button", "cs-btn cs-eye", "💧 Eyedropper"), fav = el("button", "cs-btn cs-fav", "⭐ Save Favorite");
    eye.type = fav.type = "button"; acts.appendChild(eye); acts.appendChild(fav);
    var favWrap = el("div", "cs-favs"), favTitle = el("div", "cs-h", "Favorite Colors");
    var named = el("div", "cs-named");
    FAMILIES.forEach(function (fam) {
      var sec = el("div", "cs-fam"), h = el("div", "cs-h", fam[0]), row = el("div", "cs-row");
      fam[1].forEach(function (c) { var b = el("button", "cs-chip"); b.type = "button"; b.title = c[0]; b.setAttribute("aria-label", c[0]); b.dataset.hex = c[1]; b.style.background = c[1]; b.addEventListener("click", function () { api.setHex(c[1]); }); row.appendChild(b); });
      sec.appendChild(h); sec.appendChild(row); named.appendChild(sec);
    });
    [top, sv, hue.l, tone.l, op.l, acts, favTitle, favWrap, named].forEach(function (n) { root.appendChild(n); });
    function current() { var rgb = hsv2rgb(st.h, st.s, st.v); if (st.tone > 0) rgb = S.Brushes.mix(rgb, st.tone / 100); else if (st.tone < 0) rgb = S.Brushes.mix(rgb, -st.tone / 100, [16, 12, 20]); return toHex(rgb); }
    function drawSV() {
      var r = sv.getBoundingClientRect(), dpr = Math.min(window.devicePixelRatio || 1, 2), w = Math.max(10, Math.round((r.width || 240) * dpr)), h = Math.max(10, Math.round((r.height || 150) * dpr));
      if (sv.width !== w) sv.width = w; if (sv.height !== h) sv.height = h;
      svc.fillStyle = toHex(hsv2rgb(st.h, 1, 1)); svc.fillRect(0, 0, w, h);
      var g1 = svc.createLinearGradient(0, 0, w, 0); g1.addColorStop(0, "#fff"); g1.addColorStop(1, "rgba(255,255,255,0)"); svc.fillStyle = g1; svc.fillRect(0, 0, w, h);
      var g2 = svc.createLinearGradient(0, 0, 0, h); g2.addColorStop(0, "rgba(0,0,0,0)"); g2.addColorStop(1, "#000"); svc.fillStyle = g2; svc.fillRect(0, 0, w, h);
      var x = st.s * w, y = (1 - st.v) * h; svc.lineWidth = 2.5 * dpr; svc.strokeStyle = st.v > 0.5 ? "#222" : "#fff"; svc.beginPath(); svc.arc(x, y, 7 * dpr, 0, 6.283); svc.stroke();
    }
    function sync(from) {
      var c = current(), rgb = S.hexRgb(c);
      sw.style.background = c; if (from !== "hex") hex.value = c;
      if (from !== "rgb") rgbIn.forEach(function (i, k) { i.value = rgb[k]; });
      if (from !== "hue") hue.i.value = Math.round(st.h);
      drawSV(); if (o.onChange) o.onChange(c);
    }
    var dragging = false;
    function svPick(e) { var r = sv.getBoundingClientRect(); st.s = clamp((e.clientX - r.left) / r.width, 0, 1); st.v = clamp(1 - (e.clientY - r.top) / r.height, 0, 1); sync(); }
    sv.addEventListener("pointerdown", function (e) { e.preventDefault(); dragging = true; try { sv.setPointerCapture(e.pointerId); } catch (x) {} svPick(e); });
    sv.addEventListener("pointermove", function (e) { if (dragging) svPick(e); });
    sv.addEventListener("pointerup", function () { dragging = false; });
    hue.i.addEventListener("input", function () { st.h = +hue.i.value; sync("hue"); });
    tone.i.addEventListener("input", function () { st.tone = +tone.i.value; sync(); });
    op.i.addEventListener("input", function () { st.opacity = +op.i.value / 100; if (o.onOpacity) o.onOpacity(st.opacity); });
    hex.addEventListener("change", function () { var v = hex.value.trim(); if (/^#?[0-9a-f]{6}$/i.test(v) || /^#?[0-9a-f]{3}$/i.test(v)) api.setHex(v.charAt(0) === "#" ? v : "#" + v); else hex.value = current(); });
    rgbIn.forEach(function (i) { i.addEventListener("change", function () { var rgb = rgbIn.map(function (x) { return clamp(+x.value || 0, 0, 255); }); var hv = rgb2hsv(rgb[0], rgb[1], rgb[2]); st.h = hv[0]; st.s = hv[1]; st.v = hv[2]; st.tone = 0; tone.i.value = 0; sync("rgb"); }); });
    eye.addEventListener("click", function () { if (o.onEyedropper) o.onEyedropper(); });
    function favs() { return store.get(favKey, []) || []; }
    function renderFavs() {
      favWrap.textContent = ""; var list = favs();
      if (!list.length) { favWrap.appendChild(el("span", "cs-empty", "Tap ⭐ to keep colors here")); return; }
      list.forEach(function (c) {
        var b = el("button", "cs-chip cs-favchip"); b.type = "button"; b.style.background = c; b.dataset.hex = c; b.title = c + " (hold to remove)";
        var t = 0; b.addEventListener("pointerdown", function () { t = setTimeout(function () { t = -1; store.set(favKey, favs().filter(function (x) { return x !== c; })); renderFavs(); }, 650); });
        b.addEventListener("pointerup", function () { if (t !== -1) { clearTimeout(t); api.setHex(c); } });
        b.addEventListener("pointerleave", function () { if (t > 0) clearTimeout(t); });
        favWrap.appendChild(b);
      });
    }
    fav.addEventListener("click", function () { var c = current(), list = favs().filter(function (x) { return x !== c; }); list.unshift(c); store.set(favKey, list.slice(0, 24)); renderFavs(); if (o.toast) o.toast("Saved " + c + " to Favorites"); });
    var api = {
      setHex: function (h) { var rgb = S.hexRgb(h), hv = rgb2hsv(rgb[0], rgb[1], rgb[2]); st.h = hv[0]; st.s = hv[1]; st.v = hv[2]; st.tone = 0; tone.i.value = 0; sync(); },
      get: current, state: st, redraw: drawSV, favorites: favs, renderFavs: renderFavs, namedCount: FAMILIES.reduce(function (n, f) { return n + f[1].length; }, 0)
    };
    renderFavs();
    if (o.initial) api.setHex(o.initial); else sync();
    return api;
  };
})();
