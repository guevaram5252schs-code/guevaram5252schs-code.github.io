/* World shell: hub + views wired to StudioCore. All world-specific text comes from world-config.js. */
(function () {
  "use strict";
  var S = window.StudioCore, cfg = S.loadConfig(), store = S.createStorage(cfg), migration = store.migrate();
  var usage = S.createUsage ? S.createUsage(cfg, store) : { open: function () {}, tool: function () {}, pageStarted: function () {}, pageCompleted: function () {}, wordSearch: function () {}, routineDone: function () {}, summary: function () { return null; }, flush: function () {} };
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
    if (v === "wordsearch") { if (!wsPuz) wsNew(true); else wsRender(); }
    if (v !== "hub") usage.open(v);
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
  var covT = 0, covOps = -1;
  function trackPage() {
    if (!engine.pageId || !engine.ops || !engine.ops.length) return;
    usage.pageStarted(engine.pageId);
    var now = Date.now(); if (now - covT < 4000 || engine.ops.length === covOps) return; covT = now; covOps = engine.ops.length;
    setTimeout(function () { // coverage of the page's open areas (sampled), off the input path
      try { var d = engine.pctx.getImageData(0, 0, 1024, 1024).data, w = engine.wall, tot = 0, got = 0; for (var y = 4; y < 1024; y += 8) for (var x = 4; x < 1024; x += 8) { var i = y * 1024 + x; if (w[i]) continue; tot++; var o = i * 4; if (d[o] < 244 || d[o + 1] < 244 || d[o + 2] < 244) got++; } if (tot && got / tot >= 0.9) usage.pageCompleted(engine.pageId); } catch (e) {}
    }, 0);
  }
  function updateStudioUi() {
    if (!engine) return; trackPage();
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
  document.querySelectorAll(".tool").forEach(function (b) { b.addEventListener("click", function () { setTool(b.dataset.tool); usage.tool(b.dataset.tool); }); });
  var grid = $("brushGrid");
  // the unified real-media toolset, grouped so the tray stays easy to scan (same 18 tools as the other worlds)
  var BRUSH_GROUPS = [["Classics", ["marker", "pencil", "oil", "crayon"]], ["Wet & Dry Media", ["watercolor", "chalk", "charcoal", "calligraphy"]], ["Shine & Texture", ["glitter", "airbrush", "rainbow", "impasto", "foil"]], ["Blend & Detail", ["smudge", "neon", "splatter", "pen", "stipple"]]];
  if (engine.brushId === "gel") engine.brushId = "glitter";
  BRUSH_GROUPS.forEach(function (gr) {
    var h = document.createElement("div"); h.className = "bgh"; h.textContent = gr[0]; grid.appendChild(h);
    gr[1].forEach(function (id) {
      var br = S.Brushes.get(id); if (!br || br.id !== id || br.hidden) return;
      var b = document.createElement("button"); b.type = "button"; b.className = "brush" + (br.id === engine.brushId ? " on" : ""); b.dataset.brush = br.id; b.title = br.name;
      var i = document.createElement("span"); i.className = "bi"; i.textContent = br.icon; var n = document.createElement("span"); n.className = "bn"; n.textContent = br.name;
      b.appendChild(i); b.appendChild(n);
      b.addEventListener("click", function () { engine.brushId = br.id; grid.querySelectorAll(".brush").forEach(function (x) { x.classList.toggle("on", x === b); }); setTool("brush"); store.set("brush", br.id); usage.tool(br.id); });
      grid.appendChild(b);
    });
  });
  var onB = grid.querySelector(".brush.on"); if (onB && onB.scrollIntoView) onB.scrollIntoView({ block: "nearest" });
  $("sizeRange").addEventListener("input", function () { engine.size = +this.value; $("sizeVal").textContent = this.value; });
  $("undoBtn").addEventListener("click", function () { engine.doUndo(); });
  $("redoBtn").addEventListener("click", function () { engine.doRedo(); });
  $("stayBtn").addEventListener("click", function () { engine.stay = !engine.stay; this.classList.toggle("on", engine.stay); this.setAttribute("aria-pressed", String(engine.stay)); toast(engine.stay ? "Stay in Lines is on" : "Stay in Lines is off"); });
  $("replayBtn").addEventListener("click", function () { if (engine.replaying) engine.stopReplay(); else engine.replay(function () { toast("Replay finished"); }); });
  $("clearBtn").addEventListener("click", function () { if (engine.pageId && confirm("Reset this whole page to clean line art? All color on it is removed.")) engine.clearAll(); });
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
        c.addEventListener("click", function () { var r = routine.toggle(t.id); if (r && r.done) { usage.routineDone(); S.audio.chime(); toast("+" + r.delta + " ⭐ Nice!"); } renderRoutine(); });
        var e = el("button", "mini", "✏️ Edit"); e.type = "button"; e.addEventListener("click", function () { openTask(t); });
        var sp = stepsFor(t, false), tt = el("button", "tt tt-x", t.title); tt.type = "button"; tt.setAttribute("aria-expanded", String(!!sp.open)); tt.title = "Show the steps";
        tt.appendChild(el("span", "chev", sp.open ? " ▾" : " ▸"));
        tt.addEventListener("click", function () { sp.open = !sp.open; saveSteps(); renderRoutine(); });
        li.appendChild(c); li.appendChild(tt); li.appendChild(el("span", "sv", "⭐ " + t.stars)); li.appendChild(e); ul.appendChild(li);
        if (sp.open) {
          var box = el("li", "steps"); box.dataset.stepsFor = t.id; var sl = el("ul", "steplist"), nDone = 0;
          sp.steps.forEach(function (txt, i) {
            var on = !!sp.done[i]; if (on) nDone++;
            var row = el("li", "step" + (on ? " done" : "")), cb = el("button", "scheck", on ? "✓" : ""); cb.type = "button"; cb.setAttribute("aria-label", (on ? "Uncheck " : "Check ") + txt);
            cb.addEventListener("click", function () {
              sp.done[i] = !sp.done[i]; saveSteps();
              if (sp.done.every(Boolean) && !routine.isDone(t)) { var r = routine.toggle(t.id); if (r && r.done) { usage.routineDone(); S.audio.chime(); toast("All steps done · +" + r.delta + " ⭐"); } }
              renderRoutine();
            });
            row.appendChild(cb); row.appendChild(el("span", "stx", txt)); sl.appendChild(row);
          });
          box.appendChild(el("div", "stephead", nDone + " / " + sp.steps.length + " steps"));
          box.appendChild(sl);
          var sh = el("button", "mini shuffle", "🔀 Fresh ideas"); sh.type = "button"; sh.addEventListener("click", function () { stepsFor(t, true).open = true; saveSteps(); renderRoutine(); toast("Fresh steps for " + t.title); });
          box.appendChild(sh); ul.appendChild(box);
        }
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

  // ---------- Word Search Puzzles (4 tiers, cozy adult themes, drag to highlight; progress saved in katysWorld_ storage)
  var WS_THEMES = [
    { id: "botanical", name: "🌿 Botanical Garden", words: ["FERN", "IVY", "ORCHID", "PEONY", "MONSTERA", "SUCCULENT", "LAVENDER", "MAGNOLIA", "GREENHOUSE", "TERRARIUM", "BLOSSOM", "TRELLIS", "ROSEMARY", "JASMINE", "BONSAI", "WILLOW", "POPPY", "DAHLIA", "MOSS", "PETAL"] },
    { id: "reading", name: "📚 Cozy Reading Nook", words: ["NOVEL", "CHAPTER", "BOOKMARK", "ARMCHAIR", "BLANKET", "LANTERN", "PAPERBACK", "LIBRARY", "POETRY", "PROLOGUE", "SHELF", "CANDLE", "MYSTERY", "ROMANCE", "EPILOGUE", "CUSHION", "SPINE", "PAGES", "STORY", "QUILL"] },
    { id: "nightsky", name: "🌙 Night Sky & Mystics", words: ["MOON", "STARDUST", "COMET", "GALAXY", "ORION", "NEBULA", "ECLIPSE", "TAROT", "CRYSTAL", "ZODIAC", "AURORA", "LUNAR", "SOLSTICE", "CELESTIAL", "VENUS", "METEOR", "CONSTELLATION", "TWILIGHT", "SAGE", "AMETHYST"] },
    { id: "baking", name: "☕ Coffee & Baking", words: ["LATTE", "ESPRESSO", "CROISSANT", "SCONE", "CINNAMON", "MOCHA", "BRIOCHE", "VANILLA", "CARAMEL", "MUFFIN", "CAPPUCCINO", "SOURDOUGH", "BISCOTTI", "HONEY", "NUTMEG", "WHISK", "OVEN", "PASTRY", "CREMA", "MACARON"] },
    { id: "selfcare", name: "🛁 Self-Care Sanctuary", words: ["BUBBLE", "BATH", "CANDLE", "JOURNAL", "SERUM", "FACEMASK", "MEDITATE", "BREATHE", "YOGA", "SLIPPERS", "ROBE", "TEA", "AROMA", "LOTION", "STRETCH", "GRATITUDE", "PILLOW", "CALM", "REST", "GLOW"] },
    { id: "cottage", name: "🍂 Autumn Cottage", words: ["MAPLE", "PUMPKIN", "CIDER", "SWEATER", "HEARTH", "ACORN", "HARVEST", "CHESTNUT", "FIREPLACE", "ORCHARD", "SCARF", "QUILT", "BONFIRE", "GOURD", "AMBER", "CRISP", "WOOL", "SPICE", "FOREST", "LEAVES"] },
    { id: "tea", name: "🫖 Tea Time", words: ["EARLGREY", "CHAMOMILE", "TEAPOT", "SAUCER", "STEEP", "OOLONG", "MATCHA", "BERGAMOT", "INFUSER", "JASMINE", "SUGAR", "LEMON", "SCONES", "CLOTTED", "BISCUIT", "KETTLE", "DARJEELING", "HIBISCUS", "CHAI", "MINT"] }
  ];
  var WS_TIERS = {
    easy: { name: "Easy", n: 8, words: 6, max: 8, dirs: [[1, 0], [0, 1]] },
    medium: { name: "Medium", n: 10, words: 8, max: 10, dirs: [[1, 0], [0, 1], [1, 1]] },
    hard: { name: "Hard", n: 12, words: 10, max: 12, dirs: [[1, 0], [0, 1], [1, 1], [1, -1], [-1, 0], [0, -1]] },
    expert: { name: "Expert", n: 14, words: 13, max: 14, dirs: [[1, 0], [0, 1], [1, 1], [1, -1], [-1, 0], [0, -1], [-1, -1], [-1, 1]] }
  };
  var WS_KEY = "wordsearch.v1", ws = store.get(WS_KEY, null);
  if (!ws || typeof ws !== "object") ws = {};
  ws.tier = WS_TIERS[ws.tier] ? ws.tier : "easy"; ws.theme = WS_THEMES.some(function (t) { return t.id === ws.theme; }) ? ws.theme : "botanical";
  ws.done = ws.done && typeof ws.done === "object" ? ws.done : {}; Object.keys(WS_TIERS).forEach(function (k) { ws.done[k] = Math.max(0, Math.floor(+ws.done[k] || 0)); });
  function wsSave() { store.set(WS_KEY, ws); }
  function wsRng(seed) { var a = seed >>> 0; return function () { a = (a + 0x6D2B79F5) >>> 0; var t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  function wsBuild(tierId, themeId, seed) {
    var T = WS_TIERS[tierId], th = WS_THEMES.find(function (t) { return t.id === themeId; }), rnd = wsRng(seed), n = T.n;
    var pool = th.words.filter(function (w) { return w.length <= T.max && w.length >= 3; }).slice();
    for (var i = pool.length - 1; i > 0; i--) { var j = Math.floor(rnd() * (i + 1)), tmp = pool[i]; pool[i] = pool[j]; pool[j] = tmp; }
    if (tierId === "expert") pool.sort(function (a, b) { return b.length - a.length; });
    var grid = [], placed = []; for (var y = 0; y < n; y++) { grid.push([]); for (var x = 0; x < n; x++) grid[y].push(""); }
    for (var w = 0; w < pool.length && placed.length < T.words; w++) {
      var word = pool[w], ok = false;
      for (var tries = 0; tries < 160 && !ok; tries++) {
        var d = T.dirs[Math.floor(rnd() * T.dirs.length)], sx = Math.floor(rnd() * n), sy = Math.floor(rnd() * n), ex = sx + d[0] * (word.length - 1), ey = sy + d[1] * (word.length - 1);
        if (ex < 0 || ey < 0 || ex >= n || ey >= n) continue;
        var fits = true; for (var k = 0; k < word.length; k++) { var c = grid[sy + d[1] * k][sx + d[0] * k]; if (c && c !== word[k]) { fits = false; break; } }
        if (!fits) continue;
        for (var k2 = 0; k2 < word.length; k2++) grid[sy + d[1] * k2][sx + d[0] * k2] = word[k2];
        placed.push({ w: word, x: sx, y: sy, dx: d[0], dy: d[1] }); ok = true;
      }
    }
    var AL = "ABCDEFGHIJKLMNOPRSTUVWY";
    for (var y2 = 0; y2 < n; y2++) for (var x2 = 0; x2 < n; x2++) if (!grid[y2][x2]) grid[y2][x2] = AL[Math.floor(rnd() * AL.length)];
    return { n: n, grid: grid, words: placed };
  }
  var wsPuz = null, wsSel = null, wsCells = [];
  function wsNew(keepSeed) {
    if (!keepSeed || !ws.cur || ws.cur.tier !== ws.tier || ws.cur.theme !== ws.theme) ws.cur = { tier: ws.tier, theme: ws.theme, seed: (Math.random() * 2147483647) | 0, found: [], hints: 0, done: false };
    wsPuz = wsBuild(ws.cur.tier, ws.cur.theme, ws.cur.seed); wsSave(); wsRender();
  }
  function wsCellsOf(a, b) {
    var dx = b.x - a.x, dy = b.y - a.y, adx = Math.abs(dx), ady = Math.abs(dy);
    if (!(dx === 0 || dy === 0 || adx === ady)) { if (adx > ady * 2) { dy = 0; ady = 0; } else if (ady > adx * 2) { dx = 0; adx = 0; } else { var m = Math.min(adx, ady); dx = Math.sign(dx) * m; dy = Math.sign(dy) * m; adx = ady = m; } }
    var len = Math.max(adx, ady), sx = Math.sign(dx), sy = Math.sign(dy), out = [];
    var allowed = WS_TIERS[ws.cur.tier].dirs.some(function (d) { return (d[0] === sx && d[1] === sy) || (d[0] === -sx && d[1] === -sy); });
    if (len && !allowed) return [a];
    for (var k = 0; k <= len; k++) out.push({ x: a.x + sx * k, y: a.y + sy * k });
    return out;
  }
  function wsPaintSel() { wsCells.forEach(function (c) { c.classList.remove("sel"); }); if (wsSel) wsSel.cells.forEach(function (p) { var c = wsCells[p.y * wsPuz.n + p.x]; if (c) c.classList.add("sel"); }); }
  function wsWordCells(o) { var out = []; for (var k = 0; k < o.w.length; k++) out.push({ x: o.x + o.dx * k, y: o.y + o.dy * k }); return out; }
  function wsRender() {
    var root = $("wsRoot"); if (!root || !wsPuz) return; root.textContent = "";
    var tiers = el("div", "ws-tiers"); tiers.setAttribute("role", "group"); tiers.setAttribute("aria-label", "Difficulty");
    Object.keys(WS_TIERS).forEach(function (k) { var b = el("button", "ws-tier" + (ws.tier === k ? " on" : "")); b.type = "button"; b.dataset.tier = k; b.setAttribute("aria-pressed", String(ws.tier === k)); b.appendChild(el("span", "wt-n", WS_TIERS[k].name)); b.appendChild(el("span", "wt-s", WS_TIERS[k].n + "×" + WS_TIERS[k].n + " · ✓" + ws.done[k])); b.addEventListener("click", function () { ws.tier = k; wsNew(false); }); tiers.appendChild(b); });
    root.appendChild(tiers);
    var bar = el("div", "ws-bar"), sel = document.createElement("select"); sel.id = "wsTheme"; sel.className = "ws-theme"; sel.setAttribute("aria-label", "Theme");
    WS_THEMES.forEach(function (t) { var o = document.createElement("option"); o.value = t.id; o.textContent = t.name; if (t.id === ws.theme) o.selected = true; sel.appendChild(o); });
    sel.addEventListener("change", function () { ws.theme = sel.value; wsNew(false); });
    var hint = el("button", "btn", "💡 Hint"); hint.type = "button"; hint.id = "wsHint"; hint.addEventListener("click", wsHint);
    var nw = el("button", "btn primary", "↻ New Puzzle"); nw.type = "button"; nw.id = "wsNew"; nw.addEventListener("click", function () { wsNew(false); });
    bar.appendChild(sel); bar.appendChild(hint); bar.appendChild(nw); root.appendChild(bar);
    var found = ws.cur.found, total = wsPuz.words.length;
    var prog = el("p", "ws-prog", (ws.cur.done ? "🎉 Puzzle complete! " : "") + found.length + " / " + total + " words found" + (ws.cur.hints ? " · " + ws.cur.hints + " hint" + (ws.cur.hints > 1 ? "s" : "") : "")); prog.id = "wsProg"; root.appendChild(prog);
    var g = el("div", "ws-grid"); g.id = "wsGrid"; g.style.setProperty("--n", wsPuz.n); g.setAttribute("role", "grid"); wsCells = [];
    var foundSet = {}; wsPuz.words.forEach(function (o, i) { if (found.indexOf(o.w) >= 0) wsWordCells(o).forEach(function (p) { foundSet[p.y * wsPuz.n + p.x] = (i % 6) + 1; }); });
    for (var y = 0; y < wsPuz.n; y++) for (var x = 0; x < wsPuz.n; x++) { var c = el("div", "ws-cell" + (foundSet[y * wsPuz.n + x] ? " f f" + foundSet[y * wsPuz.n + x] : ""), wsPuz.grid[y][x]); c.dataset.x = x; c.dataset.y = y; g.appendChild(c); wsCells.push(c); }
    root.appendChild(g);
    var list = el("ul", "ws-words"); list.id = "wsWords";
    wsPuz.words.slice().sort(function (a, b) { return a.w < b.w ? -1 : 1; }).forEach(function (o) { var li = el("li", found.indexOf(o.w) >= 0 ? "got" : "", o.w); li.dataset.word = o.w; list.appendChild(li); });
    root.appendChild(list);
    if (ws.cur.done) { var cel = el("div", "ws-cele", "🎉 Beautifully done! Every word found."); cel.id = "wsCele"; root.appendChild(cel); }
    var cellAt = function (e) { var t = document.elementFromPoint(e.clientX, e.clientY); t = t && t.closest ? t.closest(".ws-cell") : null; return t && g.contains(t) ? { x: +t.dataset.x, y: +t.dataset.y } : null; };
    g.addEventListener("pointerdown", function (e) { if (ws.cur.done) return; var p = cellAt(e); if (!p) return; e.preventDefault(); try { g.setPointerCapture(e.pointerId); } catch (x) {} wsSel = { id: e.pointerId, a: p, cells: [p] }; wsPaintSel(); });
    g.addEventListener("pointermove", function (e) { if (!wsSel || wsSel.id !== e.pointerId) return; var p = cellAt(e); if (!p) return; wsSel.cells = wsCellsOf(wsSel.a, p); wsPaintSel(); });
    var end = function (e) { if (!wsSel || wsSel.id !== e.pointerId) return; var s = wsSel; wsSel = null; wsPaintSel(); wsCheck(s.cells); };
    g.addEventListener("pointerup", end); g.addEventListener("pointercancel", function () { wsSel = null; wsPaintSel(); });
  }
  function wsCheck(cells) {
    if (cells.length < 2) return;
    var str = cells.map(function (p) { return wsPuz.grid[p.y][p.x]; }).join(""), rev = str.split("").reverse().join("");
    var hit = wsPuz.words.find(function (o) { if (ws.cur.found.indexOf(o.w) >= 0 || (o.w !== str && o.w !== rev)) return false; var wc = wsWordCells(o), a = cells[0], b = cells[cells.length - 1], s = wc[0], t = wc[wc.length - 1]; return (a.x === s.x && a.y === s.y && b.x === t.x && b.y === t.y) || (a.x === t.x && a.y === t.y && b.x === s.x && b.y === s.y); });
    if (!hit) return;
    ws.cur.found.push(hit.w); S.audio.chime();
    if (ws.cur.found.length === wsPuz.words.length && !ws.cur.done) { ws.cur.done = true; ws.done[ws.cur.tier]++; usage.wordSearch(ws.cur.tier); S.audio.sparkle(); toast("🎉 Puzzle complete!"); }
    wsSave(); wsRender();
  }
  function wsHint() {
    if (!wsPuz || ws.cur.done) return;
    var left = wsPuz.words.filter(function (o) { return ws.cur.found.indexOf(o.w) < 0; }); if (!left.length) return;
    var o = left[Math.floor(Math.random() * left.length)], c = wsCells[o.y * wsPuz.n + o.x];
    ws.cur.hints++; wsSave(); var p = $("wsProg"); if (p) p.textContent = ws.cur.found.length + " / " + wsPuz.words.length + " words found · " + ws.cur.hints + " hint" + (ws.cur.hints > 1 ? "s" : "");
    if (c) { c.classList.remove("hint"); void c.offsetWidth; c.classList.add("hint"); }
    toast("Look for " + o.w + " starting at the glowing letter");
  }
  window.__wordSearch = { tiers: WS_TIERS, themes: WS_THEMES, state: function () { return ws; }, puzzle: function () { return wsPuz; }, build: wsBuild, render: wsRender, newPuzzle: wsNew };

  // ---------- Daily Routine: every task expands into specific, checkable steps (shuffle for fresh ideas)
  var STEP_LIB = [
    { k: /stretch|mobility|yoga/i, steps: ["Neck rolls: 30 s each direction", "Cat-cow: 45 s, slow breaths", "Standing hamstring fold: 30 s", "Child's pose: 60 s", "Doorway chest stretch: 30 s per side", "Seated spinal twist: 30 s per side", "Low lunge hip-flexor stretch: 30 s per side", "Shoulder rolls: 20 reps", "Figure-four glute stretch: 45 s per side", "Wrist circles: 20 s each way", "Cobra or sphinx: 30 s", "Side-body reach: 30 s per side"] },
    { k: /water|hydrat|drink/i, steps: ["Fill a 16 oz glass or bottle", "Drink the first half now", "Add lemon, cucumber or mint", "Set the bottle where you'll see it", "Refill once it's empty", "Pair a glass with your next meal", "Swap one coffee for sparkling water", "Sip a full glass before 10 am"] },
    { k: /skin|face|serum|moistur/i, steps: ["Gentle cleanser: 60 s massage", "Pat dry with a clean towel", "Toner or essence: 3 pats", "Serum: 2-3 drops, press in", "Eye cream: tap ring finger, 10 s", "Moisturizer: upward strokes", "Lip balm", "SPF in the morning (2 finger-lengths)"] },
    { k: /tidy|reset|clean|declutter|laundry|dish/i, steps: ["Set a 10 min timer", "Clear one surface completely", "Put 10 things back where they live", "Load or unload the dishwasher", "Wipe the kitchen counter", "Fold one basket of laundry", "Take out trash or recycling", "Fluff pillows and fold the throw", "Reset the entryway: shoes and bags"] },
    { k: /read|book/i, steps: ["Pick your book and a bookmark", "Silence notifications for 20 min", "Make a warm drink", "Read 10 pages", "Note one line you loved (in your head)", "Read one more chapter if it's flowing", "Put the book where you'll see it tomorrow"] },
    { k: /walk|steps|outside/i, steps: ["Shoes on, water bottle filled", "Walk 10 min out, 10 min back", "Notice 5 things you can see", "Roll your shoulders while walking", "Finish with 30 s calf stretch per side"] },
    { k: /journal|gratitude|write/i, steps: ["Write the date", "3 things you're grateful for", "One win from today", "One thing to let go of", "One intention for tomorrow"] },
    { k: /meditat|breath|calm|relax/i, steps: ["Sit comfortably, close your eyes", "Box breathing: 4 rounds (4-4-4-4)", "Body scan head to toe: 2 min", "Name 3 sounds you hear", "Exhale-long breaths: 6 rounds (4 in, 6 out)", "Smile softly and open your eyes"] },
    { k: /sleep|bed|wind/i, steps: ["Dim the lights", "Phone on the charger, out of reach", "Set tomorrow's alarm", "Lay out tomorrow's outfit", "Sip herbal tea", "Lights out by your target time"] },
    { k: /meal|cook|lunch|dinner|breakfast/i, steps: ["Pick the recipe", "Pull ingredients onto the counter", "Prep veggies first", "Cook the protein", "Plate it nicely", "Clean as you go"] },
    { k: /./, steps: ["Set a 10 min timer", "Gather what you need", "Do the first small step", "Keep going until the timer ends", "Put things back", "Take a breath and enjoy the win"] }
  ];
  var STEPS_KEY = "routine.steps.v1", stepState = store.get(STEPS_KEY, {}) || {};
  if (typeof stepState !== "object") stepState = {};
  function stepsFor(t, fresh) {
    var day = routine ? routine.today() : "", st = stepState[t.id];
    if (!st || st.day !== day || fresh || !Array.isArray(st.steps)) {
      var lib = STEP_LIB.find(function (L) { return L.k.test(t.title); }), pool = lib.steps.slice(), rnd = wsRng((Math.random() * 2147483647) | 0), n = Math.min(pool.length, 5);
      for (var i = pool.length - 1; i > 0; i--) { var j = Math.floor(rnd() * (i + 1)), tmp = pool[i]; pool[i] = pool[j]; pool[j] = tmp; }
      st = { day: day, steps: pool.slice(0, n), done: pool.slice(0, n).map(function () { return false; }), open: st ? !!st.open : false };
      stepState[t.id] = st; store.set(STEPS_KEY, stepState);
    }
    return st;
  }
  function saveSteps() { store.set(STEPS_KEY, stepState); }
  window.__routineSteps = { lib: STEP_LIB, stepsFor: stepsFor, state: function () { return stepState; } };
  window.__studio = { cfg: cfg, store: store, engine: engine, colorStudio: cs, routine: routine, ideas: ideas, show: show, openPage: openPage, migration: migration, setTool: setTool, setPMode: setPMode, hideTools: hideTools, usage: usage };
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

/* anti-auto-zoom: block iOS Safari pinch/gesture page zoom everywhere (single taps and scrolling unaffected) */
(function () {
  var stop = function (e) { if (e.cancelable !== false) e.preventDefault(); };
  ["gesturestart", "gesturechange", "gestureend"].forEach(function (t) { document.addEventListener(t, stop, { passive: false }); });
})();
