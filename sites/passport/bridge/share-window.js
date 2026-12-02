// The passport's one shared write. Another site's assistant asks what the visitor needs;
// this window opens on the passport's own origin, where the saved facts are, and the
// visitor ticks what that site may learn. Only the ticked facts go back.
//
// It is a "write" in the runtime's terms because it must run in a window the visitor
// sees: a hidden frame inside the shop gets partitioned storage and would see no facts.
import { PassportStore, LABELS } from "../passport-store.js";

export class ShareWindow {
  static definition() {
    return {
      name: "share_needs",
      description: "Ask the visitor which of their saved needs (diet, allergies, foods to avoid, budget, language, sizes) to share for this request. A window opens on the passport site, where the visitor ticks what to share. Returns only the facts they approved, or ok false if they share nothing. Never ask the visitor for these facts in chat.",
      effect: "write",
      availability: "bridge",
      // Any site may ask. The window is the consent step, and it returns only what the
      // visitor ticks there.
      callerOrigins: ["*"],
      confirmsInWindow: true,
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["request"],
        properties: {
          request: { type: "string", maxLength: 200, description: "What the asking site needs to know, in plain words." },
        },
      },
      execute: ShareWindow.start,
    };
  }

  static start(args, context) {
    const caller = ShareWindow.hostOf(context?.callerOrigin);
    const facts = PassportStore.facts();
    const keys = PassportStore.relevantKeys(args.request);
    if (!Object.keys(facts).length) {
      return { ok: false, reason: "This visitor has not filled in their passport yet." };
    }
    return new Promise((resolve) => ShareWindow.show({ caller, request: args.request, facts, keys, resolve }));
  }

  static show(state) {
    document.title = "Agent Passport: share?";
    const sheet = document.createElement("link");
    sheet.rel = "stylesheet";
    sheet.href = new URL("../styles.css", import.meta.url).href;
    document.head.append(sheet);
    const main = document.createElement("main");
    main.className = "share";
    const h1 = document.createElement("h1");
    h1.textContent = `Share with ${state.caller}?`;
    const asked = document.createElement("p");
    asked.textContent = `It asked: “${state.request}”`;
    const form = document.createElement("form");
    form.id = "share-form";
    const shown = state.keys.length ? state.keys : Object.keys(state.facts);
    for (const key of shown) {
      const label = document.createElement("label");
      const box = document.createElement("input");
      box.type = "checkbox";
      box.name = key;
      box.checked = state.keys.includes(key);
      label.append(box, ` ${LABELS[key] || key}: ${ShareWindow.show_value(state.facts[key])}`);
      form.append(label, document.createElement("br"));
    }
    const share = document.createElement("button");
    share.type = "submit";
    share.id = "share-btn";
    share.textContent = "Share ticked facts";
    const none = document.createElement("button");
    none.type = "button";
    none.id = "decline-btn";
    none.textContent = "Share nothing";
    form.append(share, " ", none);
    form.addEventListener("submit", (event) => {
      event.preventDefault();
      const shared = {};
      for (const key of shown) {
        if (form.elements[key].checked) shared[key] = state.facts[key];
      }
      PassportStore.logDisclosure({ site: state.caller, request: state.request, keys: Object.keys(shared) });
      main.replaceChildren(ShareWindow.note(`Shared ${Object.keys(shared).length} facts with ${state.caller}. This window closes now.`));
      state.resolve({ ok: true, shared, note: "These are the only facts the visitor approved for this request." });
    });
    none.addEventListener("click", () => {
      PassportStore.logDisclosure({ site: state.caller, request: state.request, keys: [] });
      main.replaceChildren(ShareWindow.note("Nothing was shared. This window closes now."));
      state.resolve({ ok: false, reason: "The visitor chose not to share anything." });
    });
    main.append(h1, asked, form);
    document.body.append(main);
    share.focus();
  }

  static show_value(value) {
    if (Array.isArray(value)) return value.join(", ");
    if (value && typeof value === "object") return Object.entries(value).map(([k, v]) => `${k} ${v}`).join(", ");
    return String(value);
  }

  static note(text) {
    const p = document.createElement("p");
    p.textContent = text;
    return p;
  }

  static hostOf(origin) {
    try { return new URL(origin).host; } catch { return "another site"; }
  }
}
