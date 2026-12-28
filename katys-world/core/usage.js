/* StudioCore: private family usage counters (family PWAs only; never in App Store builds). Numbers only.
   Strictly in-game input counts: room/game opens, brush/tool selections, coloring pages started/completed, word searches completed
   by tier, routine items completed, and lastActive. Zero device info, zero text/PII, zero photos/camera, zero UI.
   Silent fire-and-forget POST to this world's own MantleDB namespace (<ns>/usage/summary): throttled, flushed on pagehide/hidden,
   never blocks, offline-safe. */
(function () {
  "use strict";
  var S = window.StudioCore = window.StudioCore || {};
  S.createUsage = function (cfg, store) {
    var noop = { open: function () {}, tool: function () {}, pageStarted: function () {}, pageCompleted: function () {}, wordSearch: function () {}, routineDone: function () {}, summary: function () { return null; }, flush: function () {} };
    if (!cfg || cfg.distributionTarget !== "family-pwa" || !cfg.ideasNamespace || typeof fetch === "undefined") return noop;
    var URL_SUM = "https://mantledb.sh/v2/" + cfg.ideasNamespace + "/usage/summary", KEY = "usage.v1", ID = /^[a-z0-9][a-z0-9-]{0,47}$/, PID = /^[a-z0-9][a-z0-9-]{0,95}$/, GAP = 20 * 1000, TIERS = ["easy", "medium", "hard", "expert"];
    var d = null, dirty = false, lastSent = 0, timer = 0;
    function n(v) { v = +v; return isFinite(v) && v >= 0 ? Math.floor(v) : 0; }
    function load() {
      if (d) return d; var v = store.get(KEY, null);
      d = { opens: {}, tools: {}, started: 0, completed: 0, ws: { easy: 0, medium: 0, hard: 0, expert: 0 }, routine: 0, lastActive: "", pagesS: [], pagesC: [] };
      if (v && typeof v === "object") {
        ["opens", "tools"].forEach(function (k) { if (v[k] && typeof v[k] === "object") Object.keys(v[k]).slice(0, 60).forEach(function (id) { if (ID.test(id)) d[k][id] = n(v[k][id]); }); });
        d.started = n(v.started); d.completed = n(v.completed); d.routine = n(v.routine);
        if (v.ws) TIERS.forEach(function (t) { d.ws[t] = n(v.ws[t]); });
        d.lastActive = typeof v.lastActive === "string" ? v.lastActive.slice(0, 30) : "";
        ["pagesS", "pagesC"].forEach(function (k) { if (Array.isArray(v[k])) d[k] = v[k].filter(function (x) { return typeof x === "string" && PID.test(x); }).slice(-300); });
      }
      return d;
    }
    function summary() {
      var s = load(), o = {}, t = {}, w = {};
      Object.keys(s.opens).forEach(function (id) { o[id] = n(s.opens[id]); });
      Object.keys(s.tools).forEach(function (id) { t[id] = n(s.tools[id]); });
      TIERS.forEach(function (k) { w[k] = n(s.ws[k]); });
      return { schema: 1, lastActive: s.lastActive, opens: o, tools: t, pages: { started: n(s.started), completed: n(s.completed) }, wordSearch: w, routine: { completed: n(s.routine) } };
    }
    function send(final) {
      timer = 0; if (!dirty) return; dirty = false; lastSent = Date.now();
      try { fetch(URL_SUM, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(summary()), keepalive: !!final, credentials: "omit", cache: "no-store" }).catch(function () {}); } catch (e) {}
    }
    function bump() {
      var s = load(); s.lastActive = new Date().toISOString(); store.set(KEY, s); dirty = true;
      if (!timer) timer = setTimeout(function () { send(false); }, Math.max(1500, GAP - (Date.now() - lastSent)));
    }
    function inc(k, id) { id = String(id); if (!ID.test(id)) return; var s = load(); if (!(id in s[k]) && Object.keys(s[k]).length >= 60) return; s[k][id] = n(s[k][id]) + 1; bump(); }
    function once(listKey, cntKey, id) { id = String(id); if (!PID.test(id)) return; var s = load(); if (s[listKey].indexOf(id) >= 0) return; s[listKey].push(id); s[listKey] = s[listKey].slice(-300); s[cntKey]++; bump(); }
    function flush() { if (timer) { clearTimeout(timer); timer = 0; } send(true); }
    window.addEventListener("pagehide", flush);
    document.addEventListener("visibilitychange", function () { if (document.hidden) flush(); });
    return {
      open: function (id) { inc("opens", id); }, tool: function (id) { inc("tools", id); },
      pageStarted: function (id) { once("pagesS", "started", id); }, pageCompleted: function (id) { once("pagesC", "completed", id); },
      wordSearch: function (tier) { if (TIERS.indexOf(tier) < 0) return; var s = load(); s.ws[tier]++; bump(); },
      routineDone: function () { var s = load(); s.routine++; bump(); },
      summary: summary, flush: flush
    };
  };
})();
