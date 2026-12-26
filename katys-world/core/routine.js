/* StudioCore: Daily Routine + Rewards (feature flag routineTasks). 100% offline in scoped storage.
   Check off tasks to earn stars, gentle daily reset (no day-count chains, no nags, never takes stars away),
   badges/themes unlock from total stars earned, custom reward treats redeemed with earned stars. */
(function () {
  "use strict";
  var S = window.StudioCore = window.StudioCore || {};
  S.ROUTINE_GROUPS = ["Morning", "Afternoon", "Evening", "Anytime"];
  S.ROUTINE_BADGES = [
    { id: "first-sparkle", name: "First Sparkle", icon: "✨", at: 5 },
    { id: "cozy-starter", name: "Cozy Starter", icon: "🕯️", at: 15 },
    { id: "golden-hour", name: "Golden Hour Theme", icon: "🌅", at: 30, theme: "golden" },
    { id: "sage-garden", name: "Sage Garden Theme", icon: "🌿", at: 60, theme: "sage" },
    { id: "midnight-velvet", name: "Midnight Velvet Theme", icon: "🌙", at: 100, theme: "midnight" }
  ];
  function uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }
  function today() { var d = new Date(), p = function (n) { return (n < 10 ? "0" : "") + n; }; return d.getFullYear() + "-" + p(d.getMonth() + 1) + "-" + p(d.getDate()); }
  S.createRoutine = function (store, seed) {
    var KEY = "routine.v1";
    var data = store.get(KEY, null);
    if (!data || !Array.isArray(data.tasks)) {
      data = { tasks: [], rewards: [], stars: 0, earned: 0, theme: "default", history: [] };
      (seed && seed.tasks || []).forEach(function (t) { data.tasks.push({ id: uid(), title: t.title, group: t.group, stars: t.stars, doneOn: null }); });
      (seed && seed.rewards || []).forEach(function (r) { data.rewards.push({ id: uid(), title: r.title, cost: r.cost, redeemed: 0 }); });
      store.set(KEY, data);
    }
    function save() { store.set(KEY, data); }
    function log(ev) { data.history.unshift(Object.assign({ at: new Date().toISOString() }, ev)); data.history = data.history.slice(0, 30); }
    function clean(t, n) { return String(t || "").replace(/\s+/g, " ").trim().slice(0, n || 60); }
    function num(v, lo, hi, fb) { v = Math.round(+v); return isFinite(v) ? Math.max(lo, Math.min(hi, v)) : fb; }
    var api = {
      data: function () { return data; }, today: today,
      isDone: function (t) { return t.doneOn === today(); },
      addTask: function (o) { var t = { id: uid(), title: clean(o.title), group: S.ROUTINE_GROUPS.indexOf(o.group) >= 0 ? o.group : "Anytime", stars: num(o.stars, 1, 20, 1), doneOn: null }; if (!t.title) return null; data.tasks.push(t); save(); return t; },
      editTask: function (id, o) { var t = data.tasks.find(function (x) { return x.id === id; }); if (!t) return null; if (o.title != null && clean(o.title)) t.title = clean(o.title); if (o.group && S.ROUTINE_GROUPS.indexOf(o.group) >= 0) t.group = o.group; if (o.stars != null) t.stars = num(o.stars, 1, 20, t.stars); save(); return t; },
      removeTask: function (id) { data.tasks = data.tasks.filter(function (x) { return x.id !== id; }); save(); },
      toggle: function (id) {
        var t = data.tasks.find(function (x) { return x.id === id; }); if (!t) return null;
        if (t.doneOn === today()) { t.doneOn = null; var back = Math.min(t.stars, data.stars); data.stars -= back; data.earned = Math.max(0, data.earned - back); log({ type: "uncheck", title: t.title }); save(); return { done: false, delta: -back }; }
        t.doneOn = today(); data.stars += t.stars; data.earned += t.stars; log({ type: "check", title: t.title, stars: t.stars }); save(); return { done: true, delta: t.stars };
      },
      resetDay: function () { var n = 0; data.tasks.forEach(function (t) { if (t.doneOn) { t.doneOn = null; n++; } }); log({ type: "reset", count: n }); save(); return n; },
      addReward: function (o) { var r = { id: uid(), title: clean(o.title, 60), cost: num(o.cost, 1, 500, 10), redeemed: 0 }; if (!r.title) return null; data.rewards.push(r); save(); return r; },
      editReward: function (id, o) { var r = data.rewards.find(function (x) { return x.id === id; }); if (!r) return null; if (o.title != null && clean(o.title)) r.title = clean(o.title); if (o.cost != null) r.cost = num(o.cost, 1, 500, r.cost); save(); return r; },
      removeReward: function (id) { data.rewards = data.rewards.filter(function (x) { return x.id !== id; }); save(); },
      redeem: function (id) { var r = data.rewards.find(function (x) { return x.id === id; }); if (!r) return { ok: false }; if (data.stars < r.cost) return { ok: false, need: r.cost - data.stars }; data.stars -= r.cost; r.redeemed++; log({ type: "redeem", title: r.title, cost: r.cost }); save(); return { ok: true, reward: r }; },
      badges: function () { return S.ROUTINE_BADGES.map(function (b) { return Object.assign({ unlocked: data.earned >= b.at }, b); }); },
      setTheme: function (th) { var ok = th === "default" || S.ROUTINE_BADGES.some(function (b) { return b.theme === th && data.earned >= b.at; }); if (ok) { data.theme = th; save(); } return ok; }
    };
    return api;
  };
})();
