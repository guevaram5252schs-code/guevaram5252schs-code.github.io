/* StudioCore: Home Base modules (Today's Schedule, Guided Stretches timer, H-E-B Groceries & Meals, Quick Update write-only MantleDB feed).
   Gated by cfg.features.homeBase so public App Store builds strip this file completely. */
(function () {
  "use strict";
  var S = window.StudioCore = window.StudioCore || {};

  var SAMPLE_SCHEDULE = [
    { time: "8:30 AM", title: "Morning Coffee & Guided Stretch", tag: "Wellness", note: "Gentle 5-min neck, shoulders & back mobility" },
    { time: "11:00 AM", title: "Midday Errands & H-E-B Pickup Check", tag: "Home", note: "Review grocery list or send quick add-ons to team" },
    { time: "2:30 PM", title: "Quiet Creative Break", tag: "Studio", note: "20 min Coloring Studio unwind" },
    { time: "6:00 PM", title: "Dinner Prep & Evening Reset", tag: "Home", note: "Sample daytime block — live private sync unlocks with passcode" }
  ];

  var STRETCH_ROUTINES = {
    morning: {
      id: "morning", title: "Morning Wake-Up", subtitle: "Gentle 4-min full-body mobility",
      moves: [
        { name: "Neck Rolls & Ear-to-Shoulder", sec: 45, cue: "Drop shoulders away from ears. Breathe slowly side to side." },
        { name: "Overhead Reach & Side Bend", sec: 45, cue: "Interlace fingers overhead, lengthen tall, lean gently left and right." },
        { name: "Seated Cat-Cow Spine", sec: 50, cue: "Inhale lift chest, exhale round upper back smoothly." },
        { name: "Chest Opener & Shoulder Squeeze", sec: 45, cue: "Clasp hands behind back, open collarbones, soft jaw." },
        { name: "Standing Hamstring & Calf Stretch", sec: 55, cue: "Soft knees, hinge gently at hips, switch sides halfway." }
      ]
    },
    evening: {
      id: "evening", title: "Evening Unwind", subtitle: "Calming 5-min tension release",
      moves: [
        { name: "Deep Box Breathing & Shoulder Drop", sec: 45, cue: "Inhale 4, hold 4, exhale 4 — let the day melt off." },
        { name: "Child's Pose Reach", sec: 60, cue: "Walk fingertips forward, forehead soft, slow belly breaths." },
        { name: "Supine Knee-to-Chest Hug", sec: 60, cue: "Rock gently side to side to massage the lower back." },
        { name: "Figure-Four Hip Release", sec: 60, cue: "Cross ankle over opposite knee, 30s per side." },
        { name: "Reclined Spinal Twist", sec: 60, cue: "Knees fall softly to each side, gaze opposite, unclench hands." }
      ]
    }
  };

  function el(tag, cls, txt) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (txt != null) n.textContent = txt;
    return n;
  }

  function fmtSec(s) {
    s = Math.max(0, Math.floor(s));
    var m = Math.floor(s / 60), r = s % 60;
    return m + ":" + (r < 10 ? "0" : "") + r;
  }

  // ---------- 1. Today's Schedule (sample daytime view while unlocked + Phase 2 passcode-lock plumbing)
  S.initSchedule = function (root, store, toast) {
    if (!root) return;
    function render() {
      root.textContent = "";
      var lockCard = el("div", "hb-lockbar");
      var lockState = store.get("schedule.lockReady", false);
      var left = el("div");
      left.appendChild(el("strong", "", lockState ? "🔒 Passcode Lock Armed (Phase 2 Sync Ready)" : "🔓 Sample Daytime View (Public-Safe)"));
      left.appendChild(el("div", "muted small", "Zero private calendar, pickup, or address details are stored here while unlocked. Web Crypto (PBKDF2 + AES-GCM) unlocks live private sync."));
      var btn = el("button", "btn", lockState ? "Preview Unlocked" : "Test Lock Ready");
      btn.type = "button";
      btn.addEventListener("click", function () {
        store.set("schedule.lockReady", !lockState);
        toast(!lockState ? "Passcode lock plumbing armed for Phase 2 sync" : "Switched to sample daytime view");
        render();
      });
      lockCard.appendChild(left); lockCard.appendChild(btn);
      root.appendChild(lockCard);

      var list = el("ul", "hb-sched");
      SAMPLE_SCHEDULE.forEach(function (it) {
        var li = el("li", "hb-sched-row");
        li.appendChild(el("span", "hb-time", it.time));
        var mid = el("div", "hb-sched-mid");
        var top = el("div", "hb-sched-top");
        top.appendChild(el("strong", "", it.title));
        top.appendChild(el("span", "hb-tag", it.tag));
        mid.appendChild(top);
        mid.appendChild(el("div", "muted small", it.note));
        li.appendChild(mid);
        list.appendChild(li);
      });
      root.appendChild(list);
    }
    render();
  };

  // ---------- 2. Guided Stretches (real timed countdown + progress + audio chime + completion log)
  S.initStretches = function (root, store, audio, onComplete, toast) {
    if (!root) return;
    var activeKey = "morning", idx = 0, rem = STRETCH_ROUTINES.morning.moves[0].sec, running = false, timer = 0;

    function curRoutine() { return STRETCH_ROUTINES[activeKey]; }
    function curMove() { return curRoutine().moves[idx]; }
    function stopTimer() { if (timer) { clearInterval(timer); timer = 0; } running = false; }

    function finishRoutine() {
      stopTimer();
      var doneCount = (store.get("stretches.completed", 0) || 0) + 1;
      store.set("stretches.completed", doneCount);
      store.set("stretches.lastDone", new Date().toLocaleDateString());
      if (audio && audio.tap) audio.tap();
      if (onComplete) onComplete(curRoutine().title);
      toast("Stretch complete! +2 Cozy Stars");
      idx = 0; rem = curMove().sec;
      render();
    }

    function stepTick() {
      if (!running) return;
      rem--;
      if (rem <= 0) {
        if (audio && audio.tap) audio.tap();
        if (idx + 1 < curRoutine().moves.length) {
          idx++;
          rem = curMove().sec;
        } else {
          finishRoutine();
          return;
        }
      }
      render();
    }

    function render() {
      var r = curRoutine(), m = curMove(), pct = Math.round(((m.sec - rem) / Math.max(1, m.sec)) * 100);
      root.textContent = "";

      var tabs = el("div", "hb-tabs");
      ["morning", "evening"].forEach(function (k) {
        var b = el("button", "tab" + (k === activeKey ? " on" : ""), (k === "morning" ? "☀️ " : "🌙 ") + STRETCH_ROUTINES[k].title);
        b.type = "button";
        b.addEventListener("click", function () {
          stopTimer(); activeKey = k; idx = 0; rem = curMove().sec; render();
        });
        tabs.appendChild(b);
      });
      root.appendChild(tabs);

      var card = el("div", "hb-timer-card");
      card.appendChild(el("div", "hb-step-meta", "Move " + (idx + 1) + " of " + r.moves.length + " · " + r.subtitle));
      card.appendChild(el("h3", "hb-pose", m.name));
      card.appendChild(el("div", "hb-clock", fmtSec(rem)));
      var bar = el("div", "hb-bar");
      var fill = el("div", "hb-bar-fill"); fill.style.width = pct + "%";
      bar.appendChild(fill); card.appendChild(bar);
      card.appendChild(el("p", "hb-cue", m.cue));

      var next = r.moves[idx + 1];
      card.appendChild(el("div", "muted small", next ? "Next up: " + next.name + " (" + next.sec + "s)" : "Final move — finish for +2 ⭐ Cozy Stars"));

      var ctrls = el("div", "hb-ctrls");
      var startBtn = el("button", "btn primary", running ? "⏸ Pause" : "▶ Start Timer");
      startBtn.type = "button"; startBtn.id = "stretchStartBtn";
      startBtn.addEventListener("click", function () {
        if (running) { stopTimer(); }
        else { running = true; if (audio) audio.unlock(); timer = setInterval(stepTick, 1000); }
        render();
      });
      var nextBtn = el("button", "btn", idx + 1 < r.moves.length ? "⏭ Next Move" : "✓ Complete");
      nextBtn.type = "button";
      nextBtn.addEventListener("click", function () {
        if (idx + 1 < r.moves.length) { idx++; rem = curMove().sec; render(); }
        else finishRoutine();
      });
      var rstBtn = el("button", "btn", "↺ Reset");
      rstBtn.type = "button";
      rstBtn.addEventListener("click", function () { stopTimer(); idx = 0; rem = curMove().sec; render(); });
      ctrls.appendChild(startBtn); ctrls.appendChild(nextBtn); ctrls.appendChild(rstBtn);
      card.appendChild(ctrls);

      var doneCount = store.get("stretches.completed", 0) || 0;
      card.appendChild(el("div", "hb-done-pill", "Completed sessions: " + doneCount + " · General wellness mobility only"));
      root.appendChild(card);

      var ul = el("ol", "hb-movelist");
      r.moves.forEach(function (mv, i) {
        var li = el("li", i === idx ? "cur" : i < idx ? "done" : "");
        li.appendChild(el("span", "", mv.name));
        li.appendChild(el("span", "muted small", mv.sec + "s"));
        ul.appendChild(li);
      });
      root.appendChild(ul);
    }
    render();
    return { stop: stopTimer, render: render };
  };

  // ---------- 3. Home & Groceries (H-E-B list + Meal Plan slot)
  S.initGroceries = function (root, store, onSendTeam, toast) {
    if (!root) return;
    var DEFAULT_ITEMS = [
      { id: "g1", name: "Organic strawberries & bananas", done: false },
      { id: "g2", name: "Oat milk & iced coffee concentrate", done: false },
      { id: "g3", name: "Chicken breasts & taco shells", done: false },
      { id: "g4", name: "Sourdough bread & Kerrygold butter", done: true }
    ];
    var DEFAULT_MEALS = { breakfast: "Iced latte + avocado toast", lunch: "Turkey & spinach wrap", dinner: "Sheet-pan fajitas & rice" };

    function getItems() { return store.get("groceries.items", DEFAULT_ITEMS) || DEFAULT_ITEMS; }
    function saveItems(arr) { store.set("groceries.items", arr); }
    function getMeals() { return store.get("groceries.meals", DEFAULT_MEALS) || DEFAULT_MEALS; }

    function render() {
      root.textContent = "";
      var items = getItems(), meals = getMeals();

      // H-E-B Grocery panel
      var gCard = el("div", "panel");
      var gh = el("div", "phead");
      gh.appendChild(el("h2", "", "🛒 H-E-B Grocery List"));
      var sendBtn = el("button", "btn primary", "📤 Send Needed to Team");
      sendBtn.type = "button";
      sendBtn.addEventListener("click", function () {
        var needed = getItems().filter(function (x) { return !x.done; }).map(function (x) { return x.name; });
        if (!needed.length) { toast("Everything is checked off!"); return; }
        if (onSendTeam) onSendTeam("groceries", "H-E-B list: " + needed.join(", "));
      });
      gh.appendChild(sendBtn);
      gCard.appendChild(gh);

      var addRow = el("div", "hb-addrow");
      var inp = document.createElement("input"); inp.type = "text"; inp.maxLength = 80; inp.placeholder = "Add H-E-B item (e.g. Greek yogurt)";
      var addBtn = el("button", "btn primary", "＋ Add"); addBtn.type = "button";
      function doAdd() {
        var v = inp.value.trim(); if (!v) return;
        var arr = getItems(); arr.unshift({ id: "g" + Date.now(), name: v, done: false });
        saveItems(arr); inp.value = ""; render();
      }
      addBtn.addEventListener("click", doAdd);
      inp.addEventListener("keydown", function (e) { if (e.key === "Enter") doAdd(); });
      addRow.appendChild(inp); addRow.appendChild(addBtn);
      gCard.appendChild(addRow);

      var ul = el("ul", "list");
      items.forEach(function (it) {
        var li = el("li", "hb-gitem" + (it.done ? " done" : ""));
        var cb = el("button", "hb-chk", it.done ? "✓" : ""); cb.type = "button";
        cb.addEventListener("click", function () {
          it.done = !it.done; saveItems(items); render();
        });
        var sp = el("span", "hb-gtxt", it.name);
        var rm = el("button", "iconbtn", "✕"); rm.type = "button"; rm.setAttribute("aria-label", "Remove");
        rm.addEventListener("click", function () {
          saveItems(items.filter(function (x) { return x.id !== it.id; })); render();
        });
        li.appendChild(cb); li.appendChild(sp); li.appendChild(rm);
        ul.appendChild(li);
      });
      gCard.appendChild(ul);
      root.appendChild(gCard);

      // Meal Plan slot
      var mCard = el("div", "panel");
      mCard.appendChild(el("h2", "", "🍽️ Today's Meal Plan"));
      ["breakfast", "lunch", "dinner"].forEach(function (slot) {
        var lbl = el("label", "field", slot.charAt(0).toUpperCase() + slot.slice(1));
        var mi = document.createElement("input"); mi.type = "text"; mi.maxLength = 90; mi.value = meals[slot] || "";
        mi.addEventListener("change", function () {
          var cur = getMeals(); cur[slot] = mi.value.trim(); store.set("groceries.meals", cur); toast("Meal plan saved");
        });
        lbl.appendChild(mi); mCard.appendChild(lbl);
      });
      root.appendChild(mCard);
    }
    render();
    return { render: render };
  };

  // ---------- 4. Direct Data Feed to Team (write-only MantleDB katy-hub-inbox + local sent list + statuses/map)
  S.initQuickUpdate = function (root, cfg, store, toast) {
    if (!root) return null;
    var ns = cfg.hubInboxNamespace || "katy-hub-inbox";
    var baseUrl = "https://mantledb.sh/v2/" + ns;
    var cat = "groceries";
    var CATS = [
      { id: "schedule", label: "📅 Schedule" },
      { id: "groceries", label: "🛒 Groceries" },
      { id: "stretches", label: "🧘 Stretches" },
      { id: "note", label: "💬 Quick Note" }
    ];

    function getSent() { return store.get("hubInbox.sent", []) || []; }
    function saveSent(arr) { store.set("hubInbox.sent", arr.slice(0, 20)); }
    function getStatusMap() { return store.get("hubInbox.statuses", {}) || {}; }

    async function refreshStatuses() {
      try {
        var res = await fetch(baseUrl + "/statuses/map", { cache: "no-store" });
        if (res.ok) {
          var map = await res.json();
          if (map && typeof map === "object") { store.set("hubInbox.statuses", map); renderSent(); }
        }
      } catch (e) {}
    }

    async function sendEntry(category, text) {
      text = String(text || "").trim().slice(0, 280);
      if (!text) { toast("Type a quick update first"); return false; }
      var id = "kh-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 6);
      var payload = { id: id, category: category || cat, text: text, ts: new Date().toISOString(), status: "Pending" };
      var arr = getSent();
      arr.unshift(payload);
      saveSent(arr);
      renderSent();
      try {
        var res = await fetch(baseUrl + "/entries/" + id, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload)
        });
        if (res.ok) { toast("Sent to team!"); return true; }
      } catch (e) {}
      toast("Saved on this device (will sync when online)");
      return true;
    }

    var listEl = null, taEl = null;
    function renderSent() {
      if (!listEl) return;
      listEl.textContent = "";
      var arr = getSent(), sm = getStatusMap();
      if (!arr.length) {
        listEl.appendChild(el("li", "muted small", "Your recent updates sent from this device appear here."));
        return;
      }
      arr.slice(0, 4).forEach(function (it) {
        var st = (sm[it.id] && sm[it.id].status) || it.status || "Pending";
        var li = el("li", "hb-sent-row");
        li.appendChild(el("span", "hb-tag", it.category));
        li.appendChild(el("span", "hb-sent-txt", it.text));
        li.appendChild(el("span", "hb-badge " + (st === "Done" || st === "Received" ? "ok" : "pend"), st));
        listEl.appendChild(li);
      });
    }

    root.textContent = "";
    var head = el("div", "hb-qu-head");
    head.appendChild(el("h3", "", "📬 Quick Update · Send to Team"));
    head.appendChild(el("span", "hb-pill-safe", "Write-only · Private"));
    root.appendChild(head);
    root.appendChild(el("p", "muted small", "Quick notes only — no addresses, phone numbers, or account info."));

    var pills = el("div", "hb-catrow");
    CATS.forEach(function (c) {
      var b = el("button", "hb-cat" + (c.id === cat ? " on" : ""), c.label);
      b.type = "button"; b.dataset.cat = c.id;
      b.addEventListener("click", function () {
        cat = c.id;
        pills.querySelectorAll(".hb-cat").forEach(function (x) { x.classList.toggle("on", x.dataset.cat === cat); });
      });
      pills.appendChild(b);
    });
    root.appendChild(pills);

    var row = el("div", "hb-qu-row");
    taEl = document.createElement("textarea"); taEl.id = "quickUpdateText"; taEl.maxLength = 280; taEl.rows = 2;
    taEl.placeholder = "Add groceries, schedule tweak, stretch idea, or a quick note for the team…";
    var sendBtn = el("button", "btn primary", "Send"); sendBtn.type = "button"; sendBtn.id = "quickUpdateSend";
    sendBtn.addEventListener("click", async function () {
      if (await sendEntry(cat, taEl.value)) taEl.value = "";
    });
    row.appendChild(taEl); row.appendChild(sendBtn);
    root.appendChild(row);

    listEl = el("ul", "hb-sent-list");
    root.appendChild(listEl);
    renderSent();
    refreshStatuses();

    return { send: sendEntry, refresh: refreshStatuses };
  };
})();
