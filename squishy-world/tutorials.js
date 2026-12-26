/* Melody's World visual tutorials: bouncing arrow + pulsing ring + a tiny 3-5 word callout.
   100% on-device: no network, no camera, no audio, no third-party code. Seen-state and the Tips On/Off switch live in localStorage. */
(function () {
  "use strict";
  var KEY_SEEN = "squishyWorld.tutorialsSeen.v1", KEY_EN = "squishyWorld.tutorialsEnabled.v1";
  var NS = "http://www.w3.org/2000/svg";
  function lsGet(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function lsSet(k, v) { try { localStorage.setItem(k, v); } catch (e) {} }
  function seenMap() { try { var v = JSON.parse(lsGet(KEY_SEEN) || "{}"); return v && typeof v === "object" ? v : {}; } catch (e) { return {}; } }
  function enabled() { return lsGet(KEY_EN) !== "false"; }
  var reg = {}, cur = null, raf = 0, autoT = 0, seq = 0;

  function mk(tag, cls, txt) { var e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; }
  function arrowSvg() {
    var s = document.createElementNS(NS, "svg"); s.setAttribute("viewBox", "0 0 44 56"); s.setAttribute("width", "44"); s.setAttribute("height", "56"); s.setAttribute("aria-hidden", "true");
    var p = document.createElementNS(NS, "path");
    p.setAttribute("d", "M15,3 H29 Q31,3 31,5 V30 H38.5 Q42,30 39.8,33 L24.2,52.5 Q22,55 19.8,52.5 L4.2,33 Q2,30 5.5,30 H13 V5 Q13,3 15,3 Z");
    p.setAttribute("fill", "#ff4fa3"); p.setAttribute("stroke", "#ffffff"); p.setAttribute("stroke-width", "3"); p.setAttribute("stroke-linejoin", "round");
    s.appendChild(p); return s;
  }
  function refreshUI() {
    var on = enabled();
    document.body.classList.toggle("tips-off", !on);
    var bs = document.querySelectorAll(".tut-tips");
    for (var i = 0; i < bs.length; i++) { bs[i].textContent = "Tips: " + (on ? "On" : "Off"); bs[i].setAttribute("aria-pressed", on ? "true" : "false"); bs[i].classList.toggle("off", !on); }
  }
  function setEnabled(v) {
    lsSet(KEY_EN, v ? "true" : "false");
    if (!v) { clearTimeout(autoT); stop(); }
    refreshUI();
  }
  function register(id, def) { reg[id] = def; }
  function modeNow() { return window.__squishy && window.__squishy.mode; }

  function resolve(s) {
    var t = null; try { t = s.target(); } catch (e) { t = null; }
    if (!t) return null;
    var r = t.getBoundingClientRect ? t.getBoundingClientRect() : t;
    var x = r.left != null ? r.left : r.x, y = r.top != null ? r.top : r.y, w = r.width != null ? r.width : r.w, h = r.height != null ? r.height : r.h;
    if (!(w > 2 && h > 2)) return null;
    if (t.getBoundingClientRect && !t.offsetParent && getComputedStyle(t).position !== "fixed") return null;
    return { x: x, y: y, w: w, h: h };
  }
  function layout() {
    if (!cur || cur.busy) return;
    var s = cur.steps[cur.i], r = resolve(s); if (!r) return;
    var vw = window.innerWidth, vh = window.innerHeight, pad = s.pad == null ? 6 : s.pad;
    var ring = cur.ring, arrow = cur.arrow, bub = cur.bub;
    ring.style.left = (r.x - pad) + "px"; ring.style.top = (r.y - pad) + "px"; ring.style.width = (r.w + pad * 2) + "px"; ring.style.height = (r.h + pad * 2) + "px";
    ring.style.borderRadius = s.round ? "50%" : (r.h > 90 ? "22px" : "999px");
    if (!s.round && r.h > 90) ring.style.borderRadius = "22px";
    var big = r.h > vh * 0.3;
    var cx = r.x + r.w / 2, tipX = cx, tipY, down = true;
    if (big) { tipY = r.y + r.h * 0.5; }
    else if (r.y < 150) { down = false; tipY = r.y + r.h + pad + 2; }
    else { tipY = r.y - pad - 2; }
    if (s.point) { try { var pt = s.point(); if (pt) { tipX = pt.x; tipY = pt.y; } } catch (e) {} }
    arrow.className = "tut-arrow " + (down ? "down" : "up");
    arrow.style.left = (tipX - 22) + "px"; arrow.style.top = (down ? tipY - 56 : tipY) + "px";
    var bw = Math.min(300, vw - 24); bub.style.width = bw + "px";
    var bh = bub.offsetHeight, aTop = down ? tipY - 56 : tipY, top;
    if (down) { top = aTop - bh - 2; if (top < 8) top = 8; } else { top = aTop + 58; if (top + bh > vh - 8) top = vh - 8 - bh; }
    bub.style.top = top + "px"; bub.style.left = Math.max(12, Math.min(vw - bw - 12, tipX - bw / 2)) + "px";
  }
  function loop() { if (!cur) return; layout(); raf = requestAnimationFrame(loop); }
  function wait(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }

  function render() {
    var s = cur.steps[cur.i], n = cur.steps.length, last = cur.i === n - 1;
    cur.text.textContent = s.text;
    cur.dots.textContent = "";
    for (var i = 0; i < n; i++) cur.dots.appendChild(mk("i", i === cur.i ? "on" : ""));
    cur.skip.hidden = last;
    cur.next.textContent = last ? "Let's Go! ✨" : "Next →";
    cur.next.classList.toggle("go", last);
  }
  async function show(i, dir) {
    var my = cur; if (!my) return;
    var id = my.seq;
    while (i >= 0 && i < my.steps.length) {
      var s = my.steps[i];
      my.busy = true;
      if (s.before) { try { s.before(); } catch (e) {} }
      await wait(110);
      if (!cur || cur.seq !== id) return;
      if (resolve(s)) { my.i = i; my.busy = false; render(); my.root.classList.add("show"); layout(); try { my.next.focus({ preventScroll: true }); } catch (e) {} return; }
      i += dir || 1;
    }
    finish(true);
  }
  function teardown() {
    if (!cur) return;
    cancelAnimationFrame(raf); window.removeEventListener("resize", layout);
    var c = cur; cur = null;
    if (c.root.parentNode) c.root.parentNode.removeChild(c.root);
    document.body.classList.remove("tut-open");
    try { if (c.def.end) c.def.end(c.ctx); } catch (e) {}
  }
  function finish(markSeen) {
    if (!cur) return;
    var id = cur.id;
    if (markSeen) { var m = seenMap(); m[id] = 1; lsSet(KEY_SEEN, JSON.stringify(m)); }
    teardown();
  }
  function stop() { teardown(); }
  function start(id, opts) {
    var def = reg[id]; if (!def) return false;
    if (!(opts && opts.manual) && !enabled()) return false;
    if (cur) teardown();
    var root = mk("div", "tut-root"); root.setAttribute("role", "dialog"); root.setAttribute("aria-label", "Quick tour");
    var ring = mk("div", "tut-ring"); ring.appendChild(mk("i", "tut-pulse"));
    var arrow = mk("div", "tut-arrow down"); arrow.appendChild(arrowSvg());
    var bub = mk("div", "tut-bubble");
    var text = mk("div", "tut-text"), dots = mk("div", "tut-dots"), btns = mk("div", "tut-btns");
    var skip = mk("button", "tut-btn skip", "Skip"), next = mk("button", "tut-btn next", "Next →");
    skip.type = next.type = "button"; skip.setAttribute("aria-label", "Skip the tour"); next.setAttribute("aria-label", "Next tip");
    btns.appendChild(skip); btns.appendChild(next); bub.appendChild(text); bub.appendChild(dots); bub.appendChild(btns);
    root.appendChild(ring); root.appendChild(arrow); root.appendChild(bub);
    ["pointerdown", "touchstart", "click"].forEach(function (ev) { root.addEventListener(ev, function (e) { if (e.target === root) { e.preventDefault(); e.stopPropagation(); } }, { passive: false }); });
    document.body.appendChild(root); document.body.classList.add("tut-open");
    var ctx = {}; try { if (def.begin) def.begin(ctx); } catch (e) {}
    var steps = def.steps(ctx);
    cur = { id: id, def: def, ctx: ctx, steps: steps, i: 0, root: root, ring: ring, arrow: arrow, bub: bub, text: text, dots: dots, skip: skip, next: next, busy: true, seq: ++seq };
    skip.addEventListener("click", function (e) { e.stopPropagation(); finish(true); });
    next.addEventListener("click", function (e) { e.stopPropagation(); if (!cur) return; if (cur.i >= cur.steps.length - 1) finish(true); else show(cur.i + 1, 1); });
    window.addEventListener("resize", layout);
    raf = requestAnimationFrame(loop);
    show(0, 1);
    return true;
  }
  function maybeAuto(id) {
    clearTimeout(autoT);
    if (!reg[id] || !enabled() || seenMap()[id]) return;
    autoT = setTimeout(function () {
      if (!enabled() || cur || seenMap()[id]) return;
      if (document.body.classList.contains("on-hub") || modeNow() !== id) return;
      start(id);
    }, 900);
  }
  function wire() {
    var q = document.querySelectorAll(".tut-ctl .tut-q");
    for (var i = 0; i < q.length; i++) q[i].addEventListener("click", function (e) {
      var id = e.currentTarget.parentNode.getAttribute("data-tut");
      if (!enabled()) setEnabled(true);
      start(id, { manual: true });
    });
    var t = document.querySelectorAll(".tut-ctl .tut-tips");
    for (var j = 0; j < t.length; j++) t[j].addEventListener("click", function () { setEnabled(!enabled()); });
    document.addEventListener("keydown", function (e) { if (e.key === "Escape" && cur) finish(true); });
    refreshUI();
  }
  window.Tutorials = { register: register, start: start, stop: stop, maybeAuto: maybeAuto, enabled: enabled, setEnabled: setEnabled, seen: seenMap, active: function () { return cur ? cur.id : null; }, refreshUI: refreshUI, KEY_SEEN: KEY_SEEN, KEY_EN: KEY_EN };
  wire();
})();
