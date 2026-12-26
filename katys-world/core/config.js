/* StudioCore: world config loader. The build injects world-config.js (window.WORLD_CONFIG) before core. */
(function () {
  "use strict";
  var S = window.StudioCore = window.StudioCore || {};
  var DEFAULTS = {
    worldId: "world", brandTitle: "Studio", storagePrefix: "studio_", legacyKeyMap: {},
    swCachePrefix: "studio", ideasEnabled: false, ideasNamespace: "", shareEnabled: false,
    shareFileBase: "studio-art", buildVersion: "dev", maxDpr: 2,
    features: { routineTasks: false, passcodeLock: false, photoToColoring: false, share: false, ideasEdit: false },
    packs: [], distributionTarget: "family-pwa"
  };
  function merge(a, b) {
    var out = {}, k;
    for (k in a) out[k] = a[k];
    for (k in b) {
      if (b[k] && typeof b[k] === "object" && !Array.isArray(b[k]) && a[k] && typeof a[k] === "object") out[k] = merge(a[k], b[k]);
      else out[k] = b[k];
    }
    return out;
  }
  S.loadConfig = function () {
    var raw = window.WORLD_CONFIG || {};
    var cfg = merge(DEFAULTS, raw);
    if (cfg.distributionTarget === "appstore-kids") { cfg.ideasEnabled = false; cfg.shareEnabled = false; cfg.features.share = false; cfg.features.photoToColoring = false; }
    S.config = Object.freeze(cfg);
    return S.config;
  };
  S.feature = function (name) { return !!(S.config && S.config.features && S.config.features[name]); };
})();
