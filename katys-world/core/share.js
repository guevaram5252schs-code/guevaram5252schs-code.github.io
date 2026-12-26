/* StudioCore: Share. Art-only PNG of the page (no UI, no photos of people, nothing uploaded).
   Uses the native share sheet when it can share files, else downloads the PNG. */
(function () {
  "use strict";
  var S = window.StudioCore = window.StudioCore || {};
  function stamp() { var d = new Date(), p = function (n) { return (n < 10 ? "0" : "") + n; }; return d.getFullYear() + "-" + p(d.getMonth() + 1) + "-" + p(d.getDate()) + "-" + p(d.getHours()) + p(d.getMinutes()); }
  function toBlob(c) { return new Promise(function (res) { c.toBlob(function (b) { res(b); }, "image/png"); }); }
  S.shareArt = async function (canvas, o) {
    var title = o.title, name = (o.fileBase || "art") + "-" + stamp() + ".png";
    var blob = await toBlob(canvas); if (!blob) return { mode: "error" };
    var info = { title: title, name: name, bytes: blob.size, type: blob.type };
    try {
      var file = new File([blob], name, { type: "image/png" });
      if (navigator.canShare && navigator.share && navigator.canShare({ files: [file] })) {
        await navigator.share({ files: [file], title: title }); info.mode = "share"; window.__lastShare = info; return info;
      }
    } catch (e) { if (e && e.name === "AbortError") { info.mode = "cancelled"; window.__lastShare = info; return info; } }
    var url = URL.createObjectURL(blob), a = document.createElement("a"); a.href = url; a.download = name; a.rel = "noopener"; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
    info.mode = "download"; window.__lastShare = info; return info;
  };
})();
