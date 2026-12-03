// The passport's one shared action. Another site's assistant asks what the visitor needs;
// this window opens on the passport's own origin, where the saved facts are, and the
// visitor ticks what that site may learn. Only the ticked facts go back.
//
// It is a "write" in the runtime's terms because it must run in a window the visitor
// sees: a hidden frame inside the shop gets partitioned storage and would see no facts.
import { PassportStore, FIELDS, LABELS, showValue } from "../passport-store.js";
import { PASSPORT_ICON } from "../kit/passport-bar.js";
import { stampSvg, siteName } from "../stamp-art.js";

export class ShareWindow {
  static definition() {
    return {
      name: "share_needs",
      description: "Ask the visitor which of their saved needs (diet, allergies, foods to avoid, meal budget, clothing size, favourite colours, clothes budget, reply language) to share for this request. A window opens on the passport site, where the visitor ticks what to share. Returns only the facts they approved, or ok false if they share nothing. Never ask the visitor for these facts in chat.",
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

  /** In the visible window, show a waiting state until a request arrives. */
  static prepare() {
    if (typeof document === "undefined" || !window.opener) return;
    ShareWindow.styles();
    document.title = "Agent Passport · waiting for a request";
    const main = ShareWindow.shell();
    main.querySelector(".share-card").innerHTML = `<p class="share-wait" role="status"><span class="spinner" aria-hidden="true"></span> Waiting for the shop's request…</p>`;
  }

  static start(args, context) {
    const caller = ShareWindow.hostOf(context?.callerOrigin);
    return new Promise((resolve) => ShareWindow.show({ caller, request: String(args.request || ""), resolve }));
  }

  static styles() {
    if (document.querySelector("link[data-share]")) return;
    for (const href of ["../kit/base.css", "../styles.css"]) {
      const sheet = document.createElement("link");
      sheet.rel = "stylesheet";
      sheet.dataset.share = "";
      sheet.href = new URL(href, import.meta.url).href;
      document.head.append(sheet);
    }
    let viewport = document.querySelector("meta[name=viewport]");
    if (!viewport) {
      viewport = Object.assign(document.createElement("meta"), { name: "viewport", content: "width=device-width, initial-scale=1" });
      document.head.append(viewport);
    }
  }

  static shell() {
    let main = document.querySelector("main.share");
    if (main) return main;
    document.body.textContent = "";
    document.body.className = "share-body";
    main = document.createElement("main");
    main.className = "share";
    main.innerHTML = `
      <header class="share-head"><span class="pp-logo">${PASSPORT_ICON}</span><span class="share-brand">Agent Passport</span><span class="share-profile"></span></header>
      <section class="share-card" aria-live="polite"></section>
      <p class="share-foot">This window is your passport's own site. The shop cannot see or change it.</p>`;
    document.body.append(main);
    return main;
  }

  static show(state) {
    ShareWindow.styles();
    document.title = `Agent Passport · share with ${state.caller}?`;
    const main = ShareWindow.shell();
    const card = main.querySelector(".share-card");
    const data = PassportStore.read();
    const withFacts = data.profiles.filter((p) => Object.keys(p.facts || {}).length);
    let finished = false;
    const finish = (value, note) => {
      if (finished) return;
      finished = true;
      document.removeEventListener("keydown", onKey);
      state.resolve(value);
      ShareWindow.done(card, note, value.ok, { caller: state.caller, count: Object.keys(value.shared || {}).length });
    };
    const onKey = (event) => {
      if (event.key === "Escape") decline();
    };
    document.addEventListener("keydown", onKey);

    const decline = () => {
      PassportStore.logDisclosure({ site: state.caller, request: state.request, keys: [], profile: ShareWindow.profile?.name || "" });
      finish({ ok: false, reason: "The visitor chose not to share anything for this request." }, { title: `Stamped: ${siteName(state.caller)}, nothing declared`, text: `${state.caller} learned nothing from your passport.` });
    };

    if (!withFacts.length) {
      card.innerHTML = `
        <p class="eyebrow">Request from <b class="host"></b></p>
        <h1 id="share-title">Your passport is empty</h1>
        <p class="lede">The shop's assistant asked what you need, but you have not filled in your passport yet. It will carry on without it.</p>
        <div class="share-actions">
          <a class="btn" id="fill-btn" target="_blank" rel="noopener" href="../">Fill in my passport</a>
          <button type="button" class="btn secondary" id="decline-btn">Continue without it</button>
        </div>`;
      card.querySelector(".host").textContent = state.caller;
      card.querySelector("#decline-btn").addEventListener("click", () => finish({ ok: false, reason: "The visitor has not filled in their passport yet." }, { title: "Nothing shared", text: "Fill in your passport, then ask the shop again." }));
      card.querySelector("#decline-btn").focus();
      return;
    }

    const render = (profileId) => {
      const profile = withFacts.find((p) => p.id === profileId) || withFacts.find((p) => p.id === data.activeId) || withFacts[0];
      ShareWindow.profile = profile;
      const facts = profile.facts;
      const asked = PassportStore.relevantKeys(state.request, facts);
      const other = FIELDS.map((f) => f.key).filter((k) => k in facts && !asked.includes(k));
      card.innerHTML = `
        <p class="eyebrow">Request from <b class="host"></b></p>
        <h1 id="share-title">Border check: <span class="host"></span> asks what you need</h1>
        <blockquote class="request"></blockquote>
        <form id="share-form" aria-labelledby="share-title">
          <div class="profile-pick" hidden><label for="profile-select">Answer as</label><select id="profile-select"></select></div>
          <fieldset class="facts asked"><legend></legend><ul></ul></fieldset>
          <details class="facts other"${asked.length ? "" : " open"}><summary></summary><ul></ul></details>
          <p class="share-note">Only what you tick goes to <b class="host"></b>, for this request only. Either way, your passport gets its stamp.</p>
          <div class="share-actions">
            <button type="submit" class="btn" id="share-btn"></button>
            <button type="button" class="btn secondary" id="decline-btn">Declare nothing</button>
          </div>
        </form>`;
      card.querySelectorAll(".host").forEach((el) => { el.textContent = state.caller; });
      card.querySelector(".request").textContent = `“${state.request || "(no details given)"}”`;
      card.querySelector(".asked legend").textContent = asked.length ? `It asked about (${asked.length})` : "It asked about nothing in your passport";
      card.querySelector(".other summary").textContent = `Other facts, not asked for (${other.length}) · off`;
      if (!other.length) card.querySelector(".other").hidden = true;
      if (!asked.length) card.querySelector(".asked ul").outerHTML = `<p class="muted small">Nothing in this request matches your passport. You can still tick a fact below, or share nothing.</p>`;
      const row = (key, checked) => {
        const li = document.createElement("li");
        li.innerHTML = `<label class="fact"><input type="checkbox"><span class="switch" aria-hidden="true"></span><span class="fact-text"><span class="fact-label"></span><span class="fact-value"></span></span></label>`;
        const box = li.querySelector("input");
        box.name = key;
        box.checked = checked;
        li.querySelector(".fact-label").textContent = LABELS[key];
        li.querySelector(".fact-value").textContent = showValue(key, facts[key]);
        return li;
      };
      card.querySelector(".asked ul")?.append(...asked.map((k) => row(k, true)));
      card.querySelector(".other ul").append(...other.map((k) => row(k, false)));
      if (withFacts.length > 1) {
        const pick = card.querySelector(".profile-pick");
        pick.hidden = false;
        const select = pick.querySelector("select");
        for (const p of withFacts) select.append(new Option(p.name, p.id, false, p.id === profile.id));
        select.addEventListener("change", () => render(select.value));
      }
      main.querySelector(".share-profile").textContent = profile.name;
      const form = card.querySelector("form");
      const shareBtn = card.querySelector("#share-btn");
      const count = () => {
        const n = [...form.querySelectorAll("input[type=checkbox]")].filter((b) => b.checked).length;
        shareBtn.textContent = n ? `Declare ${n} fact${n === 1 ? "" : "s"} and stamp` : "Tick a fact to declare";
        shareBtn.disabled = !n;
      };
      form.addEventListener("change", count);
      count();
      form.addEventListener("submit", (event) => {
        event.preventDefault();
        const shared = {};
        for (const box of form.querySelectorAll("input[type=checkbox]")) {
          if (box.checked) shared[box.name] = facts[box.name];
        }
        const keys = Object.keys(shared);
        if (!keys.length) return;
        PassportStore.logDisclosure({ site: state.caller, request: state.request, keys, profile: profile.name });
        finish(
          { ok: true, shared, note: "These are the only facts the visitor approved, for this request only." },
          { title: `Stamped: ${siteName(state.caller)}, ${keys.length} fact${keys.length === 1 ? "" : "s"} declared`, text: `${state.caller} got: ${keys.map((k) => LABELS[k]).join(", ")}. Nothing else.` },
        );
      });
      card.querySelector("#decline-btn").addEventListener("click", decline);
      (asked.length ? shareBtn : card.querySelector("#decline-btn")).focus();
    };
    render(data.activeId);
  }

  static done(card, note, ok, state = {}) {
    card.innerHTML = `
      <div class="stamp" aria-hidden="true"></div>
      <h1 class="done-title"></h1>
      <p class="lede done-text"></p>
      <p class="muted small">This window closes in a moment. Your answer is back with the shop's assistant, and the stamp is in your passport.</p>`;
    card.querySelector(".stamp").innerHTML = stampSvg({ host: state.caller || "site", date: new Date(), count: state.count || 0, declined: !ok });
    card.querySelector(".done-title").textContent = note.title;
    card.querySelector(".done-text").textContent = note.text;
    document.title = `Agent Passport · ${note.title}`;
    setTimeout(() => { try { window.close(); } catch { /* the shop closes it */ } }, 1800);
  }

  static hostOf(origin) {
    try { return new URL(origin).host; } catch { return "another site"; }
  }
}

ShareWindow.prepare();
