/* StudioCore: Ideas Box client (family PWAs only; compiled out of App Store builds). Per-world MantleDB namespace from config.
   Add + Edit ideas. Local copy in scoped storage first, then POST; unsent items retry. Status badges from "statuses/map". */
(function () {
  "use strict";
  var S = window.StudioCore = window.StudioCore || {};
  S.createIdeas = function (cfg, store) {
    var ns = cfg.ideasNamespace, BASE = "https://mantledb.sh/v2/" + ns + "/ideas/", EXPORT = "https://mantledb.sh/v2/export/" + ns, KEY = "ideas.v1";
    var remote = null;
    function load() { var v = store.get(KEY, []); return Array.isArray(v) ? v : []; }
    function save(list) { store.set(KEY, list.slice(-80)); }
    function norm(v) { var s = String(v == null ? "" : v).trim().toLowerCase(); if (s === "completed" || s === "complete" || s === "done") return "Completed"; if (s === "denied" || s === "declined") return "Denied"; return "Pending"; }
    function note(v) { return typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, 80) : ""; }
    async function req(url, init, ms) {
      var ctrl = typeof AbortController !== "undefined" ? new AbortController() : null, t = ctrl ? setTimeout(function () { ctrl.abort(); }, ms || 9000) : 0;
      try { init = init || {}; if (ctrl) init.signal = ctrl.signal; return await fetch(url, init); } finally { if (t) clearTimeout(t); }
    }
    async function post(it) {
      try {
        var body = { text: it.text, ts: it.ts }; if (it.editedTs) body.editedTs = it.editedTs;
        var r = await req(BASE + encodeURIComponent(it.id), { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }, 12000);
        return !!(r && r.ok);
      } catch (e) { return false; }
    }
    var api = {
      namespace: ns,
      list: function () {
        var by = new Map();
        load().forEach(function (it) { by.set(it.id, { id: it.id, text: it.text, ts: it.ts || "", editedTs: it.editedTs || "", sent: !!it.sent }); });
        if (remote) Object.keys(remote.items).forEach(function (id) { if (!by.has(id)) { var e = remote.items[id]; by.set(id, { id: id, text: e.text, ts: e.ts || "", editedTs: e.editedTs || "", sent: true }); } });
        return Array.from(by.values()).sort(function (a, b) { return a.ts < b.ts ? 1 : a.ts > b.ts ? -1 : 0; });
      },
      statusFor: function (id, sent) {
        if (!sent) return { status: "Pending", note: "", sending: true };
        var rm = remote && remote.map ? (remote.map[id] || remote.map["ideas/" + id]) : null;
        if (rm != null) return typeof rm === "object" ? { status: norm(rm.status), note: note(rm.note) } : { status: norm(rm), note: "" };
        var re = remote && remote.items[id]; if (re && re.status != null) return { status: norm(re.status), note: note(re.note) };
        return { status: "Pending", note: "" };
      },
      add: async function (text) {
        text = String(text || "").trim().slice(0, 280); if (!text) return null;
        var it = { id: Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 8), text: text, ts: new Date().toISOString(), sent: false };
        var list = load(); list.push(it); save(list);
        var ok = await post(it); if (ok) { it.sent = true; list = load(); list.forEach(function (x) { if (x.id === it.id) x.sent = true; }); save(list); }
        return { item: it, sent: ok };
      },
      edit: async function (id, text) {
        text = String(text || "").trim().slice(0, 280); if (!text) return null;
        var list = load(), it = list.find(function (x) { return x.id === id; });
        if (!it) { var r0 = remote && remote.items[id]; it = { id: id, text: text, ts: (r0 && r0.ts) || new Date().toISOString(), sent: false }; list.push(it); }
        it.text = text; it.editedTs = new Date().toISOString(); it.sent = false; save(list);
        if (remote && remote.items[id]) remote.items[id].text = text;
        var ok = await post(it); if (ok) { list = load(); list.forEach(function (x) { if (x.id === id) x.sent = true; }); save(list); }
        return { item: it, sent: ok };
      },
      retryUnsent: async function () { var list = load(), changed = false; for (var i = 0; i < list.length; i++) if (!list[i].sent && await post(list[i])) { list[i].sent = true; changed = true; } if (changed) save(list); return changed; },
      refresh: async function () {
        try {
          var r = await req(EXPORT, { cache: "no-store" }, 9000); if (!r.ok) return false;
          var data = await r.json(), entries = data && data.entries && typeof data.entries === "object" ? data.entries : {}, items = {}, map = {};
          Object.keys(entries).forEach(function (k) { var v = entries[k]; if (k.indexOf("ideas/") === 0 && v && typeof v.text === "string") items[k.slice(6)] = { text: v.text.slice(0, 280), ts: typeof v.ts === "string" ? v.ts : "", editedTs: v.editedTs, status: v.status, note: v.note }; else if (k === "statuses/map" && v && typeof v === "object") map = v; });
          remote = { items: items, map: map }; return true;
        } catch (e) { return false; }
      }
    };
    return api;
  };
})();
