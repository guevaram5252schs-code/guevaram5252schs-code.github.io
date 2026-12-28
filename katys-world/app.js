/* World shell: hub + views wired to StudioCore. All world-specific text comes from world-config.js. */
(function () {
  "use strict";
  var S = window.StudioCore, cfg = S.loadConfig(), store = S.createStorage(cfg), migration = store.migrate();
  var APP_BUILD_VERSION = cfg.buildVersion;
  window.APP_BUILD_VERSION = APP_BUILD_VERSION;
  var $ = function (id) { return document.getElementById(id); };
  document.title = cfg.brandTitle;
  // ---------- toast
  var toastT = 0;
  function toast(msg) { var t = $("toast"); t.textContent = msg; t.hidden = false; clearTimeout(toastT); toastT = setTimeout(function () { t.hidden = true; }, 2400); }
  // ---------- audio unlock on first gesture
  document.addEventListener("pointerdown", function () { S.audio.unlock(); }, { once: true, capture: true });
  // ---------- views
  var view = "hub";
  function show(v) {
    if (!$("view-" + v)) return;
    view = v;
    document.querySelectorAll(".view").forEach(function (el) { el.hidden = el.dataset.view !== v; });
    $("backBtn").hidden = v === "hub";
    document.body.classList.toggle("dark", v === "coloring");
    if (v !== "coloring") { $("pagePicker").hidden = true; if (hideTools) hideTools.set(false); }
    window.scrollTo(0, 0);
    if (v === "coloring") { requestAnimationFrame(function () { engine.resize(); cs.redraw(); }); }
    if (v === "routine") renderRoutine();
    if (v !== "stretches" && stretchCtrl) stretchCtrl.stop();
  }
  $("backBtn").addEventListener("click", function () { engine.flushSave(); show("hub"); });
  document.addEventListener("click", function (e) {
    var go = e.target.closest("[data-go]");
    if (go) { show(go.dataset.go); if (go.dataset.go === "coloring") openPicker(); return; }
    var sh = e.target.closest("[data-sheet]"); if (sh) { openSheet(sh.dataset.sheet); return; }
    var wn = e.target.closest("[data-open-page]");
    if (wn) { closeSheets(); openPage(wn.dataset.openPage); return; }
    if (e.target.closest("[data-close]") || e.target.id === "backdrop") closeSheets();
  });
  function openSheet(id) { closeSheets(); $("backdrop").hidden = false; $(id).hidden = false; if (id === "ideasSheet") openIdeas(); }
  function closeSheets() { $("backdrop").hidden = true; document.querySelectorAll(".sheet").forEach(function (s) { s.hidden = true; }); }
  // ---------- coloring engine
  var engine = new S.ColoringEngine({
    canvas: $("artCanvas"), storage: store, toast: toast,
    onPick: function (hex) { cs.setHex(hex); setTool("brush"); toast("Picked " + hex); },
    onState: updateStudioUi
  });
  function updateStudioUi() {
    if (!engine) return;
    $("undoBtn").disabled = !engine.undo.length || !!engine.replaying; $("redoBtn").disabled = !engine.redo.length || !!engine.replaying;
    $("zoomLabel").textContent = Math.round(engine.z * 100) + "%";
    $("pageTitle").textContent = engine.pageTitle || "Pick a page";
    $("replayBtn").textContent = engine.replaying ? "■ Stop" : "▶ Art Replay";
  }
  function setTool(t) {
    engine.tool = t;
    document.querySelectorAll(".tool").forEach(function (b) { b.classList.toggle("on", b.dataset.tool === t); });
    var eye = document.querySelector(".cs-eye"); if (eye) eye.classList.toggle("on", t === "pick");
  }
  document.querySelectorAll(".tool").forEach(function (b) { b.addEventListener("click", function () { setTool(b.dataset.tool); }); });
  var grid = $("brushGrid");
  S.Brushes.list.forEach(function (br) {
    var b = document.createElement("button"); b.type = "button"; b.className = "brush" + (br.id === engine.brushId ? " on" : ""); b.dataset.brush = br.id; b.title = br.name;
    var i = document.createElement("span"); i.className = "bi"; i.textContent = br.icon; var n = document.createElement("span"); n.className = "bn"; n.textContent = br.name;
    b.appendChild(i); b.appendChild(n);
    b.addEventListener("click", function () { engine.brushId = br.id; grid.querySelectorAll(".brush").forEach(function (x) { x.classList.toggle("on", x === b); }); setTool("brush"); store.set("brush", br.id); });
    grid.appendChild(b);
  });
  $("sizeRange").addEventListener("input", function () { engine.size = +this.value; $("sizeVal").textContent = this.value; });
  $("undoBtn").addEventListener("click", function () { engine.doUndo(); });
  $("redoBtn").addEventListener("click", function () { engine.doRedo(); });
  $("stayBtn").addEventListener("click", function () { engine.stay = !engine.stay; this.classList.toggle("on", engine.stay); this.setAttribute("aria-pressed", String(engine.stay)); toast(engine.stay ? "Stay in Lines is on" : "Stay in Lines is off"); });
  $("replayBtn").addEventListener("click", function () { if (engine.replaying) engine.stopReplay(); else engine.replay(function () { toast("Replay finished"); }); });
  $("clearBtn").addEventListener("click", function () { if (engine.pageId && confirm("Clear all color on this page? You can Undo.")) engine.clearAll(); });
  $("zoomIn").addEventListener("click", function () { engine.zoomAt(1.25); });
  $("zoomOut").addEventListener("click", function () { engine.zoomAt(0.8); });
  $("zoomReset").addEventListener("click", function () { engine.resetView(); });
  // ---------- Even (touch-up) / Layer (shade) color mode + Hide Tools full-screen coloring
  function setPMode(m) {
    engine.pmode = m === "layer" ? "layer" : "even"; store.set("pmode", engine.pmode);
    document.querySelectorAll("#pmodeSeg [data-pm]").forEach(function (b) { var on = b.dataset.pm === engine.pmode; b.classList.toggle("on", on); b.setAttribute("aria-pressed", String(on)); });
  }
  document.querySelectorAll("#pmodeSeg [data-pm]").forEach(function (b) {
    b.addEventListener("click", function () { setPMode(b.dataset.pm); toast(engine.pmode === "layer" ? "Layer: each new pass shades a little deeper" : "Even: touch-ups match the color, no dark edges"); });
  });
  setPMode(store.get("pmode", "even"));
  var hideTools = S.HideTools({ root: $("view-coloring"), cls: "tools-hidden", button: $("hideToolsBtn"), host: $("view-coloring"), pillText: "🎨 Show Tools", pillClass: "show-tools-pill",
    onChange: function (h) { document.body.classList.toggle("studio-full", h); requestAnimationFrame(function () { engine.resize(); }); } });
  var cs = S.ColorStudio($("colorStudio"), {
    storage: store, initial: store.get("color", "#c4587a"), opacity: 1, toast: toast,
    onChange: function (hex) { engine.color = hex; store.set("color", hex); },
    onOpacity: function (o) { engine.opacity = o; },
    onEyedropper: function () { setTool(engine.tool === "pick" ? "brush" : "pick"); }
  });
  var savedBrush = store.get("brush", null); if (savedBrush) { var bb = grid.querySelector('[data-brush="' + savedBrush + '"]'); if (bb) bb.click(); }
  // ---------- page picker
  var packs = S.Packs.list(cfg.packs), activePack = packs[0] && packs[0].id;
  function openPicker() {
    $("pagePicker").hidden = false;
    var last = store.get("lastPage", null);
    $("continueBtn").hidden = !last; if (last) $("continueBtn").textContent = "Continue: " + (titleOf(last) || "last page");
    renderTabs(); renderPages();
  }
  function titleOf(id) { if (id.indexOf("photo-") === 0) return store.getRaw("photo.title." + id) || "My Photo Page"; var h = S.Packs.page(id); return h && h.page.title; }
  function renderTabs() {
    var tabs = $("packTabs"); tabs.textContent = "";
    var all = packs.map(function (p) { return { id: p.id, title: p.emoji + " " + p.title }; });
    if (store.getRaw("photo.lines.photo-1")) all.push({ id: "photo", title: "🖼️ My Photo Pages" });
    all.forEach(function (p) { var b = document.createElement("button"); b.type = "button"; b.className = "tab" + (p.id === activePack ? " on" : ""); b.dataset.pack = p.id; b.setAttribute("role", "tab"); b.textContent = p.title; b.addEventListener("click", function () { activePack = p.id; renderTabs(); renderPages(); }); tabs.appendChild(b); });
  }
  function renderPages() {
    var g = $("pageGrid"); g.textContent = "";
    var list = activePack === "photo" ? [{ id: "photo-1", title: titleOf("photo-1"), photo: true }] : (packs.find(function (p) { return p.id === activePack; }) || packs[0]).pages;
    list.forEach(function (pg) {
      var b = document.createElement("button"); b.type = "button"; b.className = "pagecard"; b.dataset.page = pg.id;
      var t = document.createElement("span"); t.className = "pt"; t.textContent = pg.title;
      var ph = document.createElement("canvas"); ph.width = ph.height = 240; b.appendChild(ph); b.appendChild(t);
      if (pg.photo) { var src = store.getRaw("photo.lines.photo-1"); if (src) S.loadImg(src).then(function (im) { var x = ph.getContext("2d"); x.fillStyle = "#fff"; x.fillRect(0, 0, 240, 240); var p = store.getRaw("paint.photo-1"); var draw = function () { x.drawImage(im, 0, 0, 240, 240); }; if (p) S.loadImg(p).then(function (pi) { x.drawImage(pi, 0, 0, 240, 240); draw(); }); else draw(); }); }
      else S.thumbnail(store, pg, 240).then(function (c) { ph.getContext("2d").drawImage(c, 0, 0); });
      b.addEventListener("click", function () { openPage(pg.id); });
      g.appendChild(b);
    });
  }
  function openPage(id) { $("pagePicker").hidden = true; show("coloring"); return engine.loadPage(id).then(updateStudioUi).catch(function (e) { toast("Could not open that page"); }); }
  $("pagesBtn").addEventListener("click", openPicker);
  $("pickClose").addEventListener("click", function () { $("pagePicker").hidden = true; if (!engine.pageId) show("hub"); });
  $("continueBtn").addEventListener("click", function () { var last = store.get("lastPage", null); if (last) openPage(last); });
  // ---------- share (art only)
  var shareBtn = $("shareBtn");
  if (shareBtn) shareBtn.addEventListener("click", async function () {
    var canvas = null;
    if (view === "photo" && photoResult) { canvas = document.createElement("canvas"); canvas.width = canvas.height = S.DOC; var x = canvas.getContext("2d"); x.fillStyle = "#fff"; x.fillRect(0, 0, S.DOC, S.DOC); x.drawImage(photoResult.canvas, 0, 0); }
    else if (engine.pageId) canvas = engine.exportCanvas();
    if (!canvas) { toast("Open a page in the Coloring Studio, then tap Share"); return; }
    var r = await S.shareArt(canvas, { title: cfg.brandTitle, fileBase: cfg.shareFileBase });
    if (r.mode === "download") toast("Saved your art as a PNG");
  });
  // ---------- photo -> coloring page
  var photoSrc = null, photoResult = null, convT = 0;
  function drawPreview(canvas, src, white) { var x = canvas.getContext("2d"); x.fillStyle = "#fff"; x.fillRect(0, 0, canvas.width, canvas.height); x.drawImage(src, 0, 0, canvas.width, canvas.height); }
  function runConvert() {
    if (!photoSrc) return;
    var t0 = performance.now();
    photoResult = S.PhotoLineArt.convert(photoSrc, { boldness: +$("boldRange").value, detail: +$("detailRange").value });
    drawPreview($("photoBefore"), S.PhotoLineArt.fit(photoSrc).canvas); drawPreview($("photoAfter"), photoResult.canvas);
    $("colorThisBtn").disabled = false;
    $("photoStatus").textContent = "Line art ready (" + Math.round(performance.now() - t0) + " ms, made on this device).";
    window.__photoInfo = { inkRatio: photoResult.inkRatio, boldness: +$("boldRange").value, detail: +$("detailRange").value };
  }
  if ($("photoInput")) {
    $("photoInput").addEventListener("change", function () {
      var f = this.files && this.files[0]; if (!f) return;
      $("photoStatus").textContent = "Converting on this device…";
      S.PhotoLineArt.fileToImage(f).then(function (img) { photoSrc = img; runConvert(); }).catch(function (e) { $("photoStatus").textContent = e.message; });
      this.value = "";
    });
    $("samplePhotoBtn").addEventListener("click", function () { photoSrc = S.PhotoLineArt.samplePhoto(); runConvert(); });
    ["boldRange", "detailRange"].forEach(function (id) { $(id).addEventListener("input", function () { $(id === "boldRange" ? "boldVal" : "detailVal").textContent = this.value; clearTimeout(convT); convT = setTimeout(runConvert, 140); }); });
    $("colorThisBtn").addEventListener("click", function () {
      if (!photoResult) return;
      var id = engine.setPhotoLines(photoResult.canvas, "My Photo Page");
      openPage(id).then(function () { engine.tool = "fill"; setTool("fill"); toast("Tap a shape to fill it"); });
    });
  }
  // ---------- routine + rewards
  var routine = S.feature("routineTasks") ? S.createRoutine(store, cfg.routineSeed) : null;
  var editingTask = null, editingReward = null;
  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  function applyTheme() { if (routine) document.documentElement.dataset.theme = routine.data().theme || "default"; }
  function renderRoutine() {
    if (!routine) return; var data = routine.data();
    $("starCount").textContent = data.stars; $("earnedLine").textContent = data.earned + " earned in total";
    var wrap = $("taskGroups"); wrap.textContent = "";
    S.ROUTINE_GROUPS.forEach(function (gname) {
      var tasks = data.tasks.filter(function (t) { return t.group === gname; }); if (!tasks.length) return;
      var g = el("div", "group"); g.appendChild(el("h3", null, gname)); var ul = el("ul", "list");
      tasks.forEach(function (t) {
        var done = routine.isDone(t), li = el("li", "item" + (done ? " done" : "")); li.dataset.task = t.id;
        var c = el("button", "check", done ? "✓" : ""); c.type = "button"; c.setAttribute("aria-label", (done ? "Uncheck " : "Check off ") + t.title);
        c.addEventListener("click", function () { var r = routine.toggle(t.id); if (r && r.done) { S.audio.chime(); toast("+" + r.delta + " ⭐ Nice!"); } renderRoutine(); });
        var e = el("button", "mini", "✏️ Edit"); e.type = "button"; e.addEventListener("click", function () { openTask(t); });
        li.appendChild(c); li.appendChild(el("span", "tt", t.title)); li.appendChild(el("span", "sv", "⭐ " + t.stars)); li.appendChild(e); ul.appendChild(li);
      });
      g.appendChild(ul); wrap.appendChild(g);
    });
    if (!data.tasks.length) wrap.appendChild(el("p", "muted", "Add a gentle task to get started."));
    var rl = $("rewardList"); rl.textContent = "";
    data.rewards.forEach(function (r) {
      var li = el("li", "item"); li.dataset.reward = r.id;
      li.appendChild(el("span", "tt", r.title + (r.redeemed ? " · enjoyed " + r.redeemed + "×" : ""))); li.appendChild(el("span", "sv", r.cost + " ⭐"));
      var red = el("button", "mini primary", "Redeem"); red.type = "button"; red.disabled = data.stars < r.cost;
      red.addEventListener("click", function () { var res = routine.redeem(r.id); if (res.ok) { S.audio.sparkle(); toast("Enjoy: " + r.title + " 💛"); } else toast("Need " + res.need + " more ⭐"); renderRoutine(); });
      var ed = el("button", "mini", "✏️"); ed.type = "button"; ed.setAttribute("aria-label", "Edit reward " + r.title); ed.addEventListener("click", function () { openReward(r); });
      li.appendChild(red); li.appendChild(ed); rl.appendChild(li);
    });
    if (!data.rewards.length) rl.appendChild(el("li", "muted", "Create a treat to save your stars for."));
    var bg = $("badgeGrid"); bg.textContent = "";
    routine.badges().forEach(function (b) { var d = el("div", "badge" + (b.unlocked ? " on" : "")); d.appendChild(el("span", "bi", b.icon)); d.appendChild(el("span", null, b.name)); d.appendChild(el("span", "muted small", " " + (b.unlocked ? "Unlocked" : b.at + " ⭐ earned"))); bg.appendChild(d); });
    var tr = $("themeRow"); tr.textContent = "";
    [{ id: "default", name: "Rose Plum" }].concat(routine.badges().filter(function (b) { return b.theme; }).map(function (b) { return { id: b.theme, name: b.name.replace(" Theme", ""), locked: !b.unlocked }; })).forEach(function (th) {
      var b = el("button", "themebtn" + (data.theme === th.id ? " on" : ""), (th.locked ? "🔒 " : "") + th.name); b.type = "button"; b.disabled = !!th.locked; b.dataset.theme = th.id;
      b.addEventListener("click", function () { if (routine.setTheme(th.id)) { applyTheme(); renderRoutine(); } }); tr.appendChild(b);
    });
  }
  function openTask(t) { editingTask = t || null; $("taskTitle").textContent = t ? "Edit Task" : "New Task"; $("taskName").value = t ? t.title : ""; $("taskGroup").value = t ? t.group : "Morning"; $("taskStars").value = t ? t.stars : 2; $("taskDelete").hidden = !t; openSheet("taskSheet"); setTimeout(function () { $("taskName").focus(); }, 30); }
  function openReward(r) { editingReward = r || null; $("rewardTitle").textContent = r ? "Edit Reward" : "New Reward"; $("rewardName").value = r ? r.title : ""; $("rewardCost").value = r ? r.cost : 10; $("rewardDelete").hidden = !r; openSheet("rewardSheet"); setTimeout(function () { $("rewardName").focus(); }, 30); }
  if (routine) {
    $("addTaskBtn").addEventListener("click", function () { openTask(null); });
    $("addRewardBtn").addEventListener("click", function () { openReward(null); });
    $("taskSave").addEventListener("click", function () { var o = { title: $("taskName").value, group: $("taskGroup").value, stars: $("taskStars").value }; var ok = editingTask ? routine.editTask(editingTask.id, o) : routine.addTask(o); if (!ok) { toast("Give the task a name"); return; } closeSheets(); renderRoutine(); });
    $("taskDelete").addEventListener("click", function () { if (editingTask) routine.removeTask(editingTask.id); closeSheets(); renderRoutine(); });
    $("rewardSave").addEventListener("click", function () { var o = { title: $("rewardName").value, cost: $("rewardCost").value }; var ok = editingReward ? routine.editReward(editingReward.id, o) : routine.addReward(o); if (!ok) { toast("Give the reward a name"); return; } closeSheets(); renderRoutine(); });
    $("rewardDelete").addEventListener("click", function () { if (editingReward) routine.removeReward(editingReward.id); closeSheets(); renderRoutine(); });
    $("resetDayBtn").addEventListener("click", function () { var n = routine.resetDay(); toast(n ? "Fresh start. Your stars are safe ⭐" : "All fresh already"); renderRoutine(); });
    applyTheme();
  }
  // ---------- ideas box (add + edit)
  var ideas = cfg.ideasEnabled ? S.createIdeas(cfg, store) : null;
  function renderIdeas() {
    var ul = $("ideaList"); if (!ul || !ideas) return; ul.textContent = "";
    var list = ideas.list();
    if (!list.length) { ul.appendChild(el("li", "muted", "No ideas yet. Add the first one ✨")); return; }
    list.forEach(function (it) {
      var st = ideas.statusFor(it.id, it.sent), li = el("li", "item"); li.dataset.id = it.id; li.dataset.status = st.status.toLowerCase();
      var tt = el("span", "tt idea-text", it.text), badge = el("span", "stbadge " + st.status.toLowerCase(), st.status + (st.sending ? " · saving" : ""));
      var eb = el("button", "mini idea-editbtn", "✏️ Edit"); eb.type = "button";
      eb.addEventListener("click", function () {
        li.textContent = ""; var ta = el("textarea", "idea-edit"); ta.maxLength = 280; ta.rows = 2; ta.value = it.text;
        var row = el("div", "row"), sv = el("button", "btn primary idea-save", "Save Edit"), cn = el("button", "btn ghost", "Cancel"); sv.type = cn.type = "button";
        sv.addEventListener("click", async function () { sv.disabled = true; var r = await ideas.edit(it.id, ta.value); $("ideaStatus").textContent = r ? (r.sent ? "Edit saved 💛" : "Edit saved here, will send when online") : "Write something first"; renderIdeas(); });
        cn.addEventListener("click", renderIdeas); row.appendChild(sv); row.appendChild(cn); li.appendChild(ta); li.appendChild(row); ta.focus();
      });
      li.appendChild(tt); li.appendChild(badge); li.appendChild(eb);
      if (st.note) li.appendChild(el("span", "idea-note", "📝 " + st.note));
      ul.appendChild(li);
    });
  }
  function openIdeas() { if (!ideas) return; $("ideaStatus").textContent = ""; renderIdeas(); ideas.retryUnsent().then(renderIdeas); ideas.refresh().then(function (ok) { if (ok) renderIdeas(); }); }
  if (ideas && $("ideaSend")) $("ideaSend").addEventListener("click", async function () {
    var ta = $("ideaText"), btn = this; if (!ta.value.trim()) { $("ideaStatus").textContent = "Write an idea first"; return; }
    btn.disabled = true; var r = await ideas.add(ta.value); btn.disabled = false;
    if (r) { ta.value = ""; $("ideaStatus").textContent = r.sent ? "Idea sent 💌" : "Saved here, will send when online"; }
    renderIdeas();
  });
  // ---------- update poller
  S.startUpdatePoller({ indicator: $("updateBtn"), isBusy: function () { return !!engine.active; }, toast: toast });
  document.addEventListener("visibilitychange", function () { if (document.visibilityState === "hidden") engine.flushSave(); });
  window.addEventListener("pagehide", function () { engine.flushSave(); });
  window.__studio = { cfg: cfg, store: store, engine: engine, colorStudio: cs, routine: routine, ideas: ideas, show: show, openPage: openPage, migration: migration, setTool: setTool, setPMode: setPMode, hideTools: hideTools };
  show("hub");
  // ---------- Home Base (Today's Schedule, Guided Stretches, Groceries, Quick Update)
  var quickFeed = null, stretchCtrl = null;
  if (cfg.features && cfg.features.homeBase && S.initQuickUpdate) {
    quickFeed = S.initQuickUpdate($("quickUpdateBox"), cfg, store, toast);
    S.initSchedule($("scheduleRoot"), store, toast);
    stretchCtrl = S.initStretches($("stretchesRoot"), store, S.audio, function () {
      if (typeof routine !== "undefined" && routine && routine.addStars) routine.addStars(2);
    }, toast);
    S.initGroceries($("groceriesRoot"), store, function (cat, txt) {
      if (quickFeed) quickFeed.send(cat, txt);
    }, toast);
  }
})();
