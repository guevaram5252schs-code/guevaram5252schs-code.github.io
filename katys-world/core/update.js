/* StudioCore: "Update Ready" poller. Fetches ./build.json?t=<ts> (no-store); if the version differs from this build,
   shows the indicator. Tapping it clears only this world's caches, then reloads. Never force-reloads mid-drawing. */
(function () {
  "use strict";
  var S = window.StudioCore = window.StudioCore || {};
  S.startUpdatePoller = function (opts) {
    var cfg = S.config;
    var el = opts.indicator;
    var state = { current: cfg.buildVersion, latest: null, ready: false, checks: 0 };
    var guardKey = cfg.storagePrefix + "reloadedBuild";
    async function check() {
      state.checks++;
      try {
        var res = await fetch("./build.json?t=" + Date.now(), { cache: "no-store" });
        if (!res.ok) return state;
        var j = await res.json();
        state.latest = j && j.version;
        state.ready = !!(state.latest && state.latest !== state.current);
        if (el) el.hidden = !state.ready;
      } catch (e) {}
      return state;
    }
    if (el) el.addEventListener("click", async function () {
      try { if (sessionStorage.getItem(guardKey) === state.latest) return; sessionStorage.setItem(guardKey, state.latest || ""); } catch (e) {}
      if (opts.isBusy && opts.isBusy()) { if (opts.toast) opts.toast("Finish your stroke, then tap Update"); return; }
      await S.clearStaleCaches(cfg.worldId);
      location.reload();
    });
    document.addEventListener("visibilitychange", function () { if (document.visibilityState === "visible") check(); });
    setInterval(check, 150 * 1000);
    setTimeout(check, 1500);
    S.updateState = state;
    S.checkForUpdate = check;
    return state;
  };
})();
