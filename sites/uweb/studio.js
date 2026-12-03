// The Uweb studio: describe your style in words, see it on three sites at once,
// fine-tune it, and see which sites have worn it. Everything is saved on this device.
import { PRESETS, VOCAB, FONT_NAMES, fromPreset, describe, finish } from "./osp/profile.js";
import { UwebStore } from "./uweb-store.js";
import { wearOwn } from "./own-style.js";
import { buildWall, dressWall } from "./minis.js";
import { toast } from "./kit/assistant-mount.js";
import { DEMO } from "./kit/demo-config.js";

const $ = (s) => document.querySelector(s);

export class Studio {
  static start() {
    buildWall($("#wall"));
    Studio.renderPresets();
    Studio.renderTune();
    Studio.renderSites();
    $("#describe").addEventListener("submit", (e) => {
      e.preventDefault();
      const words = $("#words").value;
      // Instant: Uweb's own word rules. Then, when an AI model is connected, it reads the
      // fuzzy parts too and the style updates again, through the same checks.
      if (Studio.make(words)) Studio.refine?.(words, "new");
    });
    for (const b of document.querySelectorAll("[data-tweak]")) b.addEventListener("click", () => Studio.make(b.dataset.tweak, { tweak: true }));
    /** Set by site.js when a real AI model is connected: (words, mode) asks Uweb's assistant. */
    Studio.refine = null;
    $("#reset-style").addEventListener("click", Studio.reset);
    // The lend window is another tab on this origin: refresh when it writes.
    window.addEventListener("storage", () => Studio.render({ animate: false }));
    Studio.render({ animate: false });
  }

  static make(words, options = {}) {
    const text = String(words || "").trim();
    if (!text) { $("#words").focus(); return; }
    const { profile, notes, by } = UwebStore.fromWords(text, options);
    Studio.understood(notes, by);
    Studio.render();
    toast(`Your style is now "${profile.name}"`);
    return { profile, notes, by };
  }

  static understood(notes, by = "rules") {
    $("#understood-h").textContent = by === "model" ? "What your AI understood" : "What I understood";
    $("#understood").replaceChildren(...notes.map((n) => {
      const li = document.createElement("li");
      const w = document.createElement("b");
      w.textContent = n.word;
      li.append(w, ` ${n.means}`);
      return li;
    }));
    $("#understood-wrap").hidden = !notes.length;
  }

  static render({ animate = true } = {}) {
    const { profile } = UwebStore.read();
    wearOwn(profile, { animate });
    dressWall($("#wall"), profile);
    document.body.dataset.hasStyle = profile ? "yes" : "no";
    $("#style-name").textContent = profile ? profile.name : "No style yet";
    $("#style-words").textContent = profile?.words ? `"${profile.words}"` : "Describe one above, or start from a preset.";
    $("#style-traits").replaceChildren(...(profile ? describe(profile) : []).map((t) => Object.assign(document.createElement("li"), { textContent: t })));
    $("#swatches").replaceChildren(...(profile ? Object.entries(profile.palette) : []).map(([k, v]) => {
      const s = document.createElement("span");
      s.className = "swatch";
      s.style.background = v;
      s.title = `${k} ${v}`;
      return s;
    }));
    $("#reset-style").hidden = !profile;
    Studio.syncTune(profile);
    Studio.renderSites();
  }

  static reset() {
    UwebStore.clear();
    Studio.understood([]);
    $("#words").value = "";
    Studio.render();
    toast("Style removed from this device");
  }

  static renderPresets() {
    $("#presets").replaceChildren(...PRESETS.map((preset) => {
      const p = fromPreset(preset);
      const b = document.createElement("button");
      b.type = "button";
      b.className = "preset osp-raised";
      b.style.setProperty("--p-ground", p.palette.ground);
      b.style.setProperty("--p-ink", p.palette.ink);
      b.style.setProperty("--p-accent", p.palette.accent);
      b.style.setProperty("--p-accent2", p.palette.accent2);
      b.dataset.preset = preset.id;
      b.setAttribute("data-osp-display", p.type.display);
      b.innerHTML = `<span class="preset-sw" aria-hidden="true"><i></i><i></i><i></i></span><span class="preset-name"></span>`;
      b.querySelector(".preset-name").textContent = preset.name;
      b.addEventListener("click", () => {
        UwebStore.setProfile(p);
        Studio.understood([{ word: preset.name, means: describe(p).slice(0, 4).join(", ").toLowerCase() }]);
        Studio.render();
      });
      return b;
    }));
  }

  /** Fine-tune controls: each one edits a single field of the saved profile. */
  static renderTune() {
    const groups = [
      ["density", "Spacing", VOCAB.density],
      ["shape", "Corners", VOCAB.shape],
      ["texture", "Texture", VOCAB.texture],
      ["motion", "Motion", VOCAB.motion],
    ];
    $("#tune-groups").innerHTML = groups.map(([key, label, list]) => `
      <fieldset class="seg"><legend>${label}</legend>${list.map((v) => `<label><input type="radio" name="${key}" value="${v}"><span>${v}</span></label>`).join("")}</fieldset>`).join("") + `
      <fieldset class="seg"><legend>Ground</legend><label><input type="radio" name="mode" value="light"><span>light</span></label><label><input type="radio" name="mode" value="dark"><span>dark</span></label></fieldset>
      <label class="field">Headings <select name="display">${VOCAB.font.map((f) => `<option value="${f}">${FONT_NAMES[f]}</option>`).join("")}</select></label>
      <label class="field">Text <select name="body">${VOCAB.font.map((f) => `<option value="${f}">${FONT_NAMES[f]}</option>`).join("")}</select></label>
      <label class="field">Accent colour <input type="range" name="accentHue" min="0" max="359"></label>
      <label class="field">Text size <input type="range" name="scale" min="0.9" max="1.4" step="0.02"></label>
      <fieldset class="checks"><legend>Needs</legend>
        <label><input type="checkbox" name="hideDistractions"> Hide distractions</label>
        <label><input type="checkbox" name="readable"> Reading-friendly</label>
        <label><input type="checkbox" name="largeTargets"> Bigger buttons</label>
        <label><input type="checkbox" name="minContrast"> Extra contrast</label>
      </fieldset>`;
    $("#tune").addEventListener("change", Studio.tune);
    $("#tune").addEventListener("input", (e) => { if (e.target.type === "range") Studio.tune(e); });
  }

  static syncTune(profile) {
    const form = $("#tune");
    form.toggleAttribute("inert", !profile);
    if (!profile) return;
    for (const key of ["density", "shape", "texture", "motion"]) {
      const input = form.querySelector(`input[name=${key}][value=${profile[key]}]`);
      if (input) input.checked = true;
    }
    form.querySelector(`input[name=mode][value=${profile.seed.mode}]`).checked = true;
    form.elements.display.value = profile.type.display;
    form.elements.body.value = profile.type.body;
    form.elements.accentHue.value = profile.seed.accentHue;
    form.elements.scale.value = profile.type.scale;
    form.elements.hideDistractions.checked = profile.access.hideDistractions;
    form.elements.readable.checked = profile.access.readable;
    form.elements.largeTargets.checked = profile.access.largeTargets;
    form.elements.minContrast.checked = profile.access.minContrast >= 7;
  }

  static tune(event) {
    const { profile } = UwebStore.read();
    if (!profile) return;
    const t = event.target;
    if (["density", "shape", "texture", "motion"].includes(t.name)) profile[t.name] = t.value;
    else if (t.name === "mode") profile.seed.mode = t.value;
    else if (t.name === "display" || t.name === "body") profile.type[t.name] = t.value;
    else if (t.name === "accentHue") profile.seed.accentHue = Number(t.value);
    else if (t.name === "scale") profile.type.scale = Number(t.value);
    else if (t.name === "minContrast") profile.access.minContrast = t.checked ? 7 : 4.5;
    else if (["hideDistractions", "readable", "largeTargets"].includes(t.name)) profile.access[t.name] = t.checked;
    else return;
    UwebStore.setProfile(finish(profile));
    Studio.render({ animate: false });
  }

  static renderSites() {
    const { lent, profile } = UwebStore.read();
    $("#sites").replaceChildren(...DEMO.sites.map((site) => {
      const li = document.createElement("li");
      li.className = "site-card osp-raised";
      const last = lent.find((e) => e.origin === new URL(site.url).origin);
      li.innerHTML = `<p class="site-kind"></p><h3><a></a></h3><p class="site-last"></p>`;
      li.querySelector(".site-kind").textContent = site.kind;
      const a = li.querySelector("a");
      a.textContent = site.name;
      a.href = site.url;
      a.target = "_blank";
      a.rel = "noopener";
      li.querySelector(".site-last").textContent = last
        ? `Wore "${last.style}" ${new Date(last.at).toLocaleString([], { dateStyle: "medium", timeStyle: "short" })}${last.refused ? `, said no to ${last.refused}` : ""}.`
        : profile ? "Hasn't worn your style yet. Open it and press Wear my style." : "Make a style first.";
      return li;
    }));
    $("#lent-log").replaceChildren(...lent.slice(0, 8).map((e) => {
      const li = document.createElement("li");
      li.textContent = `${new Date(e.at).toLocaleString([], { dateStyle: "medium", timeStyle: "short" })}: ${e.site} ${e.declined ? "asked; you said not this time" : `wore "${e.style}"`}`;
      return li;
    }));
    $("#lent-empty").hidden = lent.length > 0;
  }
}
