/* StudioCore: scoped localStorage. Every key is <storagePrefix><name>. The only code that touches localStorage.
   legacyKeyMap: { "oldKey": "newName" } copies old -> new ONLY when new is absent, never deletes the old key.
   A legacy key ending in "*" copies every key starting with that stem (stem rest is appended to newName). */
(function () {
  "use strict";
  var S = window.StudioCore = window.StudioCore || {};
  S.createStorage = function (cfg) {
    var prefix = String(cfg.storagePrefix || "studio_");
    function k(n) { return prefix + n; }
    function ls() { try { return window.localStorage; } catch (e) { return null; } }
    var api = {
      prefix: prefix,
      key: k,
      get: function (n, fb) { var s = ls(); if (!s) return fb; try { var v = s.getItem(k(n)); return v == null ? fb : JSON.parse(v); } catch (e) { return fb; } },
      set: function (n, v) { var s = ls(); if (!s) return false; try { s.setItem(k(n), JSON.stringify(v)); return true; } catch (e) { return false; } },
      getRaw: function (n) { var s = ls(); if (!s) return null; try { return s.getItem(k(n)); } catch (e) { return null; } },
      setRaw: function (n, v) { var s = ls(); if (!s) return false; try { s.setItem(k(n), String(v)); return true; } catch (e) { return false; } },
      remove: function (n) { var s = ls(); if (s) try { s.removeItem(k(n)); } catch (e) {} },
      ownKeys: function () { var s = ls(), out = []; if (!s) return out; for (var i = 0; i < s.length; i++) { var key = s.key(i); if (key && key.indexOf(prefix) === 0) out.push(key); } return out; },
      migrate: function () {
        var s = ls(); if (!s) return { copied: 0, skipped: true };
        var marker = k("migrated.v1");
        if (s.getItem(marker)) return { copied: 0, skipped: true };
        var map = cfg.legacyKeyMap || {}, copied = 0;
        Object.keys(map).forEach(function (oldKey) {
          var target = map[oldKey];
          if (oldKey.charAt(oldKey.length - 1) === "*") {
            var stem = oldKey.slice(0, -1), all = [];
            for (var i = 0; i < s.length; i++) { var key = s.key(i); if (key && key.indexOf(stem) === 0) all.push(key); }
            all.forEach(function (key) { var nk = k(target + key.slice(stem.length)); if (s.getItem(nk) == null) { try { s.setItem(nk, s.getItem(key)); copied++; } catch (e) {} } });
          } else {
            var ov = s.getItem(oldKey);
            if (ov != null && s.getItem(k(target)) == null) { try { s.setItem(k(target), ov); copied++; } catch (e) {} }
          }
        });
        try { s.setItem(marker, JSON.stringify({ at: new Date().toISOString(), copied: copied })); } catch (e) {}
        return { copied: copied, skipped: false };
      }
    };
    return api;
  };
})();
