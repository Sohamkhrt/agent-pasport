// The passport page: profiles, the facts editor (autosaved on this device), the address
// to link, demo shop links, the stamps log, and the passport's own assistant.
import { PassportStore, FIELDS, LABELS, showValue } from "./passport-store.js";
import { AssistantMount, toast } from "./kit/assistant-mount.js";
import { PASSPORT_ICON } from "./kit/passport-bar.js";
import { stampSvg, stampsFromLog } from "./stamp-art.js";
import { DEMO } from "./kit/demo-config.js";

const $ = (s) => document.querySelector(s);
const NETWORK_URL = new URL("agent_passport", location.href).href;

class Editor {
  static wire() {
    $("#pp-logo").innerHTML = PASSPORT_ICON;
    $("#booklet-emblem").innerHTML = PASSPORT_ICON;
    $("#network-url").textContent = NETWORK_URL;
    $("#copy-url").addEventListener("click", Editor.copy);
    $("#sample").addEventListener("click", () => Editor.sample("asha"));
    $("#sample-rohan").addEventListener("click", () => Editor.sample("rohan"));
    $("#clear").addEventListener("click", Editor.clearAll);
    $("#clear-log").addEventListener("click", () => { PassportStore.clearLog(); Stamps.render(); toast("Stamps cleared"); });
    $("#profile-add").addEventListener("click", Editor.addProfile);
    $("#profile-remove").addEventListener("click", Editor.removeProfile);
    $("#profile-name").addEventListener("change", (e) => { PassportStore.renameProfile(PassportStore.read().activeId, e.target.value); Editor.renderProfiles(); Editor.saved(); });
    $("#facts-form").addEventListener("input", Editor.queueSave);
    $("#facts-form").addEventListener("change", Editor.queueSave);
    $("#facts-form").addEventListener("submit", (e) => e.preventDefault());
    Editor.renderShops();
    Editor.render();
    Stamps.render();
    // The share window is another tab on this origin: update when it writes.
    window.addEventListener("storage", () => { Stamps.render(); Editor.renderProfiles(); });
    DemoRibbon.show();
  }

  static render() {
    Editor.renderProfiles();
    Editor.renderForm();
  }

  static renderProfiles() {
    const data = PassportStore.read();
    const active = PassportStore.active(data);
    const tabs = $("#profile-tabs");
    tabs.replaceChildren(...data.profiles.map((p) => {
      const b = document.createElement("button");
      b.type = "button";
      b.className = `profile-tab${p.id === active.id ? " active" : ""}`;
      b.textContent = p.name;
      b.setAttribute("aria-pressed", String(p.id === active.id));
      b.addEventListener("click", () => { PassportStore.setActive(p.id); Editor.render(); });
      return b;
    }));
    $("#profile-name").value = active.name;
    $("#profile-remove").hidden = data.profiles.length < 2;
    $("#booklet-name").textContent = Object.keys(active.facts).length ? active.name : "";
    $("#empty").hidden = Object.keys(active.facts).length > 0;
  }

  static renderForm() {
    const facts = PassportStore.facts();
    const form = $("#facts-form");
    const groups = [...new Set(FIELDS.map((f) => f.group))];
    form.replaceChildren(...groups.map((group) => {
      const set = document.createElement("fieldset");
      set.className = "group";
      set.innerHTML = `<legend></legend><div class="group-fields"></div>`;
      set.querySelector("legend").textContent = group;
      set.querySelector(".group-fields").append(...FIELDS.filter((f) => f.group === group).map((f) => Editor.field(f, facts[f.key])));
      return set;
    }));
  }

  static field(field, value) {
    const wrap = document.createElement("div");
    wrap.className = `field kind-${field.kind}`;
    const id = `f-${field.key}`;
    if (field.kind === "list") {
      const values = new Set(value || []);
      const extra = [...values].filter((v) => !field.suggestions.includes(v));
      wrap.innerHTML = `<span class="field-label" id="${id}-l"></span><div class="chips toggles" role="group" aria-labelledby="${id}-l"></div><input type="text" class="other" placeholder="Others, separated by commas">`;
      wrap.querySelector(".field-label").textContent = field.label;
      const box = wrap.querySelector(".toggles");
      for (const s of field.suggestions) {
        const label = document.createElement("label");
        label.className = "toggle-chip";
        label.innerHTML = `<input type="checkbox"><span></span>`;
        const input = label.querySelector("input");
        input.name = field.key;
        input.value = s;
        input.checked = values.has(s);
        label.querySelector("span").textContent = s;
        box.append(label);
      }
      const other = wrap.querySelector(".other");
      other.name = `${field.key}__other`;
      other.value = extra.join(", ");
      other.setAttribute("aria-label", `Other ${field.label.toLowerCase()}`);
    } else if (field.kind === "number") {
      wrap.innerHTML = `<label for="${id}"></label><div class="money"><span aria-hidden="true">₹</span><input type="number" id="${id}" min="0" step="10" inputmode="numeric"></div><span class="hint"></span>`;
      wrap.querySelector("label").textContent = field.label;
      wrap.querySelector(".hint").textContent = field.unit.replace("₹ ", "");
      const input = wrap.querySelector("input");
      input.name = field.key;
      input.value = value ?? "";
    } else {
      wrap.innerHTML = `<label for="${id}"></label><select id="${id}"><option value="">Not set</option></select>`;
      wrap.querySelector("label").textContent = field.label;
      const select = wrap.querySelector("select");
      select.name = field.key;
      for (const o of field.options) select.append(new Option(o.charAt(0).toUpperCase() + o.slice(1), o, false, o === value));
    }
    return wrap;
  }

  static read() {
    const form = $("#facts-form");
    const facts = {};
    for (const field of FIELDS) {
      if (field.kind === "list") {
        const ticked = [...form.querySelectorAll(`input[name="${field.key}"]:checked`)].map((i) => i.value);
        const other = form.querySelector(`input[name="${field.key}__other"]`).value.split(",");
        facts[field.key] = [...ticked, ...other];
      } else {
        facts[field.key] = form.elements[field.key]?.value;
      }
    }
    return facts;
  }

  static queueSave() {
    clearTimeout(Editor.timer);
    $("#save-state").textContent = "Saving…";
    Editor.timer = setTimeout(() => {
      PassportStore.saveFacts(Editor.read());
      Editor.renderProfiles();
      Editor.saved();
    }, 350);
  }

  static saved() {
    $("#save-state").textContent = "✓ Saved on this device. Nothing was sent anywhere.";
  }

  static sample(which) {
    PassportStore.loadSample(which);
    Editor.render();
    Editor.saved();
    toast("Sample loaded. Try it at a demo shop →");
  }

  static addProfile() {
    const name = `Profile ${PassportStore.read().profiles.length + 1}`;
    PassportStore.addProfile(name);
    Editor.render();
    $("#profile-name").focus();
    $("#profile-name").select();
  }

  static removeProfile() {
    const data = PassportStore.read();
    const active = PassportStore.active(data);
    if (!confirmInline($("#profile-remove"), `Remove ${active.name}?`)) return;
    PassportStore.removeProfile(active.id);
    Editor.render();
    toast(`${active.name} removed`);
  }

  static clearAll() {
    if (!confirmInline($("#clear"), "Delete all profiles and stamps?")) return;
    PassportStore.clear();
    Editor.render();
    Stamps.render();
    toast("Everything deleted from this browser");
  }

  static async copy() {
    try {
      await navigator.clipboard.writeText(NETWORK_URL);
      toast("Address copied");
    } catch {
      const range = document.createRange();
      range.selectNodeContents($("#network-url"));
      getSelection().removeAllRanges();
      getSelection().addRange(range);
      toast("Selected: press Ctrl+C to copy");
    }
  }

  static renderShops() {
    $("#shops").replaceChildren(...DEMO.shops.map((shop) => {
      const li = document.createElement("li");
      li.innerHTML = `<a class="shop-link" target="_blank" rel="noopener"><span class="shop-emoji" aria-hidden="true"></span><span><b></b><span class="muted small"></span></span><span class="arrow" aria-hidden="true">→</span></a>`;
      const a = li.querySelector("a");
      a.href = `${shop.url}#passport=${encodeURIComponent(NETWORK_URL)}`;
      a.id = `try-${shop.id}`;
      li.querySelector(".shop-emoji").textContent = shop.emoji;
      li.querySelector("b").textContent = shop.name;
      li.querySelector(".muted").textContent = shop.kind;
      return li;
    }));
  }
}

/** A two-step button: the first press asks, the second within 4 s does it. */
function confirmInline(button, question) {
  if (button.dataset.armed) {
    delete button.dataset.armed;
    button.textContent = button.dataset.label;
    return true;
  }
  button.dataset.label = button.textContent;
  button.dataset.armed = "1";
  button.textContent = `${question} Press again`;
  setTimeout(() => {
    if (!button.dataset.armed) return;
    delete button.dataset.armed;
    button.textContent = button.dataset.label;
  }, 4000);
  return false;
}

class Stamps {
  static render() {
    const stamps = stampsFromLog(PassportStore.read().log);
    $("#log-empty").hidden = stamps.length > 0;
    $("#clear-log").hidden = !stamps.length;
    $("#log").replaceChildren(...stamps.slice(0, 24).map((stamp) => {
      const li = document.createElement("li");
      li.className = `stamp-entry ${stamp.declined ? "declined" : "shared"}`;
      li.innerHTML = `<div class="stamp-art"></div><div class="stamp-caption"><b class="stamp-site"></b><span class="stamp-what"></span><ul class="chips"></ul></div>`;
      li.querySelector(".stamp-art").innerHTML = stampSvg({ host: stamp.host, date: stamp.date, count: stamp.keys.length, declined: stamp.declined });
      li.querySelector(".stamp-site").textContent = stamp.host;
      const times = stamp.asks > 1 ? ` · asked ${stamp.asks} times` : "";
      li.querySelector(".stamp-what").textContent = stamp.declined
        ? `Nothing declared · ${Stamps.when(stamp.date)}${times}`
        : `${stamp.keys.length} fact${stamp.keys.length === 1 ? "" : "s"} declared${stamp.profiles.length ? ` as ${stamp.profiles.join(", ")}` : ""} · ${Stamps.when(stamp.date)}${times}`;
      li.querySelector(".chips").append(...stamp.keys.map((k) => Object.assign(document.createElement("li"), { className: "chip", textContent: LABELS[k] || k })));
      li.title = stamp.requests[0] ? `It asked: ${stamp.requests[0]}` : "";
      return li;
    }));
  }

  static when(iso) {
    const seconds = (Date.now() - new Date(iso).getTime()) / 1000;
    if (seconds < 60) return "just now";
    if (seconds < 3600) return `${Math.floor(seconds / 60)} min ago`;
    if (seconds < 86400) return `${Math.floor(seconds / 3600)} h ago`;
    return new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short" });
  }
}

class DemoRibbon {
  static show() {
    const el = $("#demo-ribbon");
    if (!el || !DEMO.scripted) return;
    el.textContent = "Demo build: the assistants answer from a scripted router, not a real AI model. Your passport and the sharing are real.";
    el.hidden = false;
  }
}

if (typeof window !== "undefined") {
  Editor.wire();
  await AssistantMount.start({
    greeting: "I'm your passport's own assistant. Ask me what you've shared, or what I would tell a shop about you.",
  });
}

export { showValue };
