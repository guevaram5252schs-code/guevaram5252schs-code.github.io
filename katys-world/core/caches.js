/* Scoped CacheStorage cleanup: only touches caches belonging to the active world. */
(function (g) {
  "use strict";
  var S = (g.StudioCore = g.StudioCore || {});
  S.clearStaleCaches = async function (worldId) {
    var cfg = (S.getConfig && S.getConfig()) || g.WORLD_CONFIG || {};
    var prefixes = [];
    if (cfg.cachePrefix) prefixes.push(String(cfg.cachePrefix));
    if (cfg.storagePrefix) {
      var sp = String(cfg.storagePrefix).replace(/_+$/, "");
      if (sp) prefixes.push(sp);
    }
    if (worldId) prefixes.push(String(worldId));
    else if (cfg.worldId) prefixes.push(String(cfg.worldId));
    var purgedCaches = [];
    var keptCaches = [];
    if (!g.caches || typeof g.caches.keys !== "function" || !prefixes.length) {
      return { worldId: worldId || cfg.worldId || "", purgedCaches: purgedCaches, keptCaches: keptCaches };
    }
    var keys = await g.caches.keys();
    for (var i = 0; i < keys.length; i++) {
      var k = keys[i];
      var match = false;
      for (var j = 0; j < prefixes.length; j++) {
        if (prefixes[j] && k.indexOf(prefixes[j]) === 0) { match = true; break; }
      }
      if (match) {
        await g.caches.delete(k);
        purgedCaches.push(k);
      } else {
        keptCaches.push(k);
      }
    }
    return { worldId: worldId || cfg.worldId || "", purgedCaches: purgedCaches, keptCaches: keptCaches };
  };
})(window);
