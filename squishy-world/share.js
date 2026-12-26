/* Snapshot Share: "📸 Share" saves a PNG picture of the current creation (game art only).
   Privacy: 100% on-device. No camera, no recording, no uploads, no accounts, no network requests.
   The PNG is built in memory from the toy canvas / 3D kitty canvas / fashion-doll SVG, then handed to
   the device Share Sheet (Web Share API with files) or saved as a download when sharing files isn't supported. */
(function () {
  "use strict";
  const btn = document.getElementById("shareBtn");
  if (!btn) return;
  const STAMP = btn.getAttribute("data-stamp") || "";
  const FILE_BASE = btn.getAttribute("data-file") || "squishy-world";
  const DPR_CAP = 3;

  // ---------------------------------------------------------------- feedback UI (created on demand)
  let toastEl = null, toastTimer = 0, flashEl = null;
  function toast(msg) {
    if (!toastEl) {
      toastEl = document.createElement("div");
      toastEl.className = "share-toast";
      toastEl.id = "shareToast";
      toastEl.setAttribute("role", "status");
      toastEl.setAttribute("aria-live", "polite");
      document.body.appendChild(toastEl);
    }
    toastEl.textContent = msg;
    toastEl.classList.remove("show");
    void toastEl.offsetWidth;
    toastEl.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.remove("show"), 2200);
  }
  function flash() {
    const stage = document.querySelector(".stage");
    if (!stage) return;
    if (!flashEl) {
      flashEl = document.createElement("div");
      flashEl.className = "share-flash";
      flashEl.setAttribute("aria-hidden", "true");
      stage.appendChild(flashEl);
    }
    flashEl.classList.remove("pop");
    void flashEl.offsetWidth;
    flashEl.classList.add("pop");
  }

  // ---------------------------------------------------------------- snapshot building
  function currentMode() {
    const a = document.querySelector(".toy.active");
    return (a && a.dataset.mode) || "mochi";
  }
  function paintPastel(g, w, h) {
    // Same pastel look as the page background + frosted stage
    const bg = g.createLinearGradient(0, 0, w * 0.6, h);
    bg.addColorStop(0, "#ffe6f4");
    bg.addColorStop(0.45, "#e9e2ff");
    bg.addColorStop(1, "#dcf6ff");
    g.fillStyle = bg;
    g.fillRect(0, 0, w, h);
    const r = Math.max(w, h) * 0.75;
    const frost = g.createRadialGradient(w * 0.3, h * 0.2, 0, w * 0.3, h * 0.2, r);
    frost.addColorStop(0, "rgba(255,255,255,0.80)");
    frost.addColorStop(0.6, "rgba(255,255,255,0.45)");
    frost.addColorStop(1, "rgba(255,255,255,0.30)");
    g.fillStyle = frost;
    g.fillRect(0, 0, w, h);
  }
  function roundRect(g, x, y, w, h, r) {
    g.beginPath();
    g.moveTo(x + r, y);
    g.arcTo(x + w, y, x + w, y + h, r);
    g.arcTo(x + w, y + h, x, y + h, r);
    g.arcTo(x, y + h, x, y, r);
    g.arcTo(x, y, x + w, y, r);
    g.closePath();
  }
  function drawStamp(g, w, h, k) {
    if (!STAMP) return;
    const fs = Math.round(15 * k);
    g.save();
    g.font = "800 " + fs + "px -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif";
    g.textBaseline = "middle";
    g.textAlign = "left";
    const tw = g.measureText(STAMP).width;
    const padX = 13 * k, padY = 7 * k;
    const bw = tw + padX * 2, bh = fs + padY * 2;
    const m = 14 * k;
    const x = w - bw - m, y = h - bh - m;
    g.shadowColor = "rgba(160,100,160,0.25)";
    g.shadowBlur = 8 * k;
    g.shadowOffsetY = 2 * k;
    g.fillStyle = "rgba(255,255,255,0.82)";
    roundRect(g, x, y, bw, bh, bh / 2);
    g.fill();
    g.shadowColor = "transparent";
    g.fillStyle = "#a4579a";
    g.fillText(STAMP, x + padX, y + bh / 2 + 0.5 * k);
    g.restore();
  }
  function svgToImage(svg) {
    return new Promise((resolve, reject) => {
      const rect = svg.getBoundingClientRect();
      const k = Math.min(window.devicePixelRatio || 1, DPR_CAP);
      const w = Math.max(1, Math.round(rect.width * k));
      const h = Math.max(1, Math.round(rect.height * k));
      const clone = svg.cloneNode(true);
      clone.setAttribute("xmlns", "http://www.w3.org/2000/svg");
      clone.setAttribute("xmlns:xlink", "http://www.w3.org/1999/xlink");
      clone.setAttribute("width", String(w));
      clone.setAttribute("height", String(h));
      const xml = new XMLSerializer().serializeToString(clone);
      const url = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(xml);
      const img = new Image();
      img.onload = () => resolve({ img, w, h, k });
      img.onerror = () => reject(new Error("svg snapshot failed"));
      img.src = url;
    });
  }
  // Returns a PNG Blob of the current creation + its mode.
  async function makeSnapshot() {
    const mode = currentMode();
    const out = document.createElement("canvas");
    const g = out.getContext("2d");
    let k = Math.min(window.devicePixelRatio || 1, DPR_CAP);
    if (mode === "avatar") {
      const svg = document.querySelector("#avatar3dHost svg");
      if (!svg) throw new Error("doll not ready");
      const r = await svgToImage(svg);
      out.width = r.w; out.height = r.h; k = r.k;
      paintPastel(g, out.width, out.height);
      g.drawImage(r.img, 0, 0, out.width, out.height);
    } else {
      let src = null;
      if (mode === "plush") {
        const p = window.__plush3d;
        src = p && p.snapshotCanvas ? p.snapshotCanvas() : document.querySelector("#plush3dHost canvas");
      } else if (mode === "color" && window.__cbn && window.__cbn.snapshotCanvas) {
        src = window.__cbn.snapshotCanvas();
      } else if (mode === "clickers" && window.__clk && window.__clk.snapshotCanvas) {
        src = window.__clk.snapshotCanvas();
      } else if (mode === "draw" && window.__drw && window.__drw.snapshotCanvas) {
        src = window.__drw.snapshotCanvas(); // clean framed artwork only (no guide, no camera)
      } else if (mode === "colorpop" && window.__cpop && window.__cpop.snapshotCanvas) {
        src = window.__cpop.snapshotCanvas(); // Color Pop artwork only
      } else if (mode === "clothing" && window.__clo && window.__clo.snapshotCanvas) {
        src = window.__clo.snapshotCanvas();
      } else {
        src = document.getElementById("game");
      }
      if (!src || !src.width || !src.height) throw new Error("canvas not ready");
      out.width = src.width; out.height = src.height;
      const cssW = src.getBoundingClientRect().width || src.width;
      k = src.__shareScale || src.width / cssW;
      paintPastel(g, out.width, out.height);
      g.drawImage(src, 0, 0);
    }
    drawStamp(g, out.width, out.height, k);
    const blob = await new Promise((res) => out.toBlob(res, "image/png"));
    out.width = 0; out.height = 0;
    if (!blob) throw new Error("png failed");
    return { blob, mode };
  }

  // ---------------------------------------------------------------- share / save
  function downloadBlob(blob, name) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = name;
    a.rel = "noopener";
    a.style.display = "none";
    document.body.appendChild(a);
    a.click();
    setTimeout(() => { a.remove(); URL.revokeObjectURL(url); }, 4000);
  }
  let busy = false;
  let lastResult = null;
  async function shareNow() {
    if (busy) return;
    busy = true;
    btn.disabled = true;
    try {
      flash();
      const { blob, mode } = await makeSnapshot();
      const name = FILE_BASE + "-" + mode + ".png";
      let file = null;
      try { file = new File([blob], name, { type: "image/png" }); } catch (e) { file = null; }
      let canShareFiles = false;
      try { canShareFiles = Boolean(file && navigator.share && navigator.canShare && navigator.canShare({ files: [file] })); } catch (e) { canShareFiles = false; }
      if (canShareFiles) {
        try {
          await navigator.share({ files: [file], title: "Melody's World" });
          lastResult = { mode, method: "share", size: blob.size, name };
          toast("Shared! 💖");
          return;
        } catch (e) {
          if (e && (e.name === "AbortError" || e.name === "AbortError")) { lastResult = { mode, method: "cancelled", size: blob.size, name }; return; }
          // Share sheet unavailable (e.g. lost user gesture): fall through to saving the PNG.
        }
      }
      downloadBlob(blob, name);
      lastResult = { mode, method: "download", size: blob.size, name };
      toast("Saved! Ready to text 📱");
    } catch (e) {
      lastResult = { error: String(e && e.message || e) };
      toast("Oops, try again 💭");
    } finally {
      busy = false;
      btn.disabled = false;
    }
  }
  btn.addEventListener("click", () => { shareNow(); });

  // Local test helper (no data leaves the device)
  window.__shareSnap = {
    makeSnapshot,
    stamp: STAMP,
    get lastResult() { return lastResult; },
  };
})();
