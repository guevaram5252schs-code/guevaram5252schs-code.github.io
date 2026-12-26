/* StudioCore: gentle audio. master gain 0.55 -> DynamicsCompressor limiter (threshold -12 dB, knee 4, ratio 20,
   attack 2 ms, release 80 ms) -> destination. Short click-free fades. AudioContext.suspend() when the page is hidden.
   Everything is synthesized; no files, no network. Peaks are kept well under 0 dBFS (ITU-T H.870 safe-listening). */
(function () {
  "use strict";
  var S = window.StudioCore = window.StudioCore || {};
  var A = S.audio = { ctx: null, master: null, comp: null, enabled: true, suspendedByHide: false };
  function ensure() {
    if (A.ctx) return A.ctx;
    var AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    var ctx = new AC();
    var master = ctx.createGain(); master.gain.value = 0.55;
    var comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -12; comp.knee.value = 4; comp.ratio.value = 20; comp.attack.value = 0.002; comp.release.value = 0.08;
    master.connect(comp); comp.connect(ctx.destination);
    A.ctx = ctx; A.master = master; A.comp = comp;
    window.__audioSafety = { threshold: -12, ratio: 20, knee: 4, attack: 0.002, release: 0.08, masterGain: 0.55, get state() { return ctx.state; } };
    return ctx;
  }
  A.ensure = ensure;
  A.unlock = function () { var c = ensure(); if (c && c.state === "suspended" && document.visibilityState === "visible") c.resume().catch(function () {}); };
  function tone(freq, start, dur, peak, type) {
    var c = A.ctx; if (!c) return;
    var o = c.createOscillator(), g = c.createGain();
    o.type = type || "sine"; o.frequency.value = freq;
    g.gain.setValueAtTime(0, start);
    g.gain.linearRampToValueAtTime(peak, start + 0.015);
    g.gain.exponentialRampToValueAtTime(0.001, start + dur);
    o.connect(g); g.connect(A.master);
    o.start(start); o.stop(start + dur + 0.05);
  }
  A.chime = function () { if (!A.enabled) return; var c = ensure(); if (!c) return; A.unlock(); var t = c.currentTime + 0.01; tone(784, t, 0.45, 0.16); tone(1175, t + 0.09, 0.55, 0.12); };
  A.tap = function () { if (!A.enabled) return; var c = ensure(); if (!c) return; A.unlock(); tone(520, c.currentTime + 0.005, 0.12, 0.08, "triangle"); };
  A.sparkle = function () { if (!A.enabled) return; var c = ensure(); if (!c) return; A.unlock(); var t = c.currentTime + 0.01; [880, 1109, 1319].forEach(function (f, i) { tone(f, t + i * 0.07, 0.35, 0.09); }); };
  function onHide() { if (A.ctx && A.ctx.state === "running") { A.suspendedByHide = true; A.ctx.suspend().catch(function () {}); } }
  document.addEventListener("visibilitychange", function () {
    if (document.visibilityState === "hidden") onHide();
    else if (A.ctx && A.suspendedByHide) { A.suspendedByHide = false; A.ctx.resume().catch(function () {}); }
  });
  window.addEventListener("pagehide", onHide);
})();
