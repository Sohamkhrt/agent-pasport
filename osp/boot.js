// OSP page boot (classic script, loaded in <head> before any CSS paints).
// Re-applies the last style this site agreed to wear, from this site's own storage, so a
// returning visitor never sees a flash of the default look. Also exposes window.OSP for
// osp/apply.js. Nothing here talks to any other site.
(function () {
  var KEY = "osp:applied:v1";
  var root = document.documentElement;
  var current = null;

  function clear() {
    var names = [];
    for (var i = 0; i < root.attributes.length; i += 1) {
      var n = root.attributes[i].name;
      if (n.indexOf("data-osp") === 0 || n.indexOf("data-v-") === 0 || n.indexOf("data-c-") === 0) names.push(n);
    }
    names.forEach(function (n) { root.removeAttribute(n); });
    var props = [];
    for (var j = 0; j < root.style.length; j += 1) if (root.style[j].indexOf("--") === 0) props.push(root.style[j]);
    props.forEach(function (p) { root.style.removeProperty(p); });
    if (document.body) {
      document.querySelectorAll("[data-osp-op]").forEach(function (el) { if (el.closest(".osp-scope")) return; el.removeAttribute("data-osp-op"); });
      document.querySelectorAll("[data-osp-tone]").forEach(function (el) { if (el.closest(".osp-scope")) return; el.removeAttribute("data-osp-tone"); el.removeAttribute("data-osp-size"); el.style.removeProperty("--c-ink"); });
    }
  }

  // Previews (.osp-scope) wear their own plans; the page's style leaves them alone.
  function own(el) { return !el.closest(".osp-scope"); }

  function regions(applied) {
    if (!applied) return;
    var r = applied.regions || {};
    document.querySelectorAll("[data-osp-region]").forEach(function (el) {
      if (!own(el)) return;
      var op = r[el.getAttribute("data-osp-region")];
      if (op) el.setAttribute("data-osp-op", op); else el.removeAttribute("data-osp-op");
    });
    var a = applied.attrs || {}, v = applied.vars || {};
    document.querySelectorAll("[data-osp-control]").forEach(function (el) {
      if (!own(el)) return;
      var name = el.getAttribute("data-osp-control");
      if (a["data-c-" + name] === "accent") {
        el.setAttribute("data-osp-tone", "accent");
        if (v["--c-" + name + "-ink"]) el.style.setProperty("--c-ink", v["--c-" + name + "-ink"]);
      }
      if (a["data-c-" + name + "-size"] === "large") el.setAttribute("data-osp-size", "large");
    });
  }

  function write(applied) {
    clear();
    current = applied || null;
    if (!applied) return;
    var vars = applied.vars || {}, attrs = applied.attrs || {};
    Object.keys(vars).forEach(function (k) { if (/^--[a-z0-9-]+$/.test(k)) root.style.setProperty(k, String(vars[k])); });
    Object.keys(attrs).forEach(function (k) { if (/^data-[a-z0-9-]+$/.test(k)) root.setAttribute(k, String(attrs[k])); });
    if (document.body) regions(applied);
  }

  function load() {
    try { var raw = localStorage.getItem(KEY); return raw ? JSON.parse(raw) : null; } catch (e) { return null; }
  }

  window.OSP = {
    KEY: KEY,
    write: write,
    clear: clear,
    regions: function () { regions(current); },
    stored: load,
  };
  var saved = load();
  if (saved && saved.applied) write(saved.applied);
  document.addEventListener("DOMContentLoaded", function () { regions(current); });
})();
