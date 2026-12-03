// Uweb's one shared action. A site's assistant asks to wear the visitor's style; this
// window opens on Uweb's own origin, where the style is saved, reads the asking site's
// public style contract, and shows exactly what the site would change. The visitor lends
// the style, or not. Only the style plan for that site goes back, never the profile.
//
// It is a "write" in the runtime's terms because it must run in a window the visitor
// sees: a hidden frame inside the site gets partitioned storage and would find no style.
import { UwebStore } from "../uweb-store.js";
import { compile, describe, choiceSchema, applyChoices } from "../osp/profile.js";
import { composePlan, checkPlan, normalizeContract } from "../osp/plan.js";
import { UWEB_MARK } from "../kit/style-dock.js";
import { paintScope } from "../own-style.js";

export class LendWindow {
  static definition() {
    return {
      name: "lend_style",
      description: "Ask the visitor to lend their personal style to the asking site. A window opens on Uweb, reads the site's public style contract, shows what the site would change, and the visitor approves. Returns a style plan (Open Style Protocol 0.1) made for that site only, or ok false. Never ask the visitor to describe their style in chat.",
      effect: "write",
      availability: "bridge",
      // Any site may ask. The window is the consent step, and it returns only a plan for
      // that site's contract, never the visitor's saved profile.
      callerOrigins: ["*"],
      confirmsInWindow: true,
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["request"],
        properties: {
          request: { type: "string", maxLength: 300, description: "What the asking site wants, with the visitor's own words if any (e.g. \"make it calm\")." },
          tweak: { ...choiceSchema({ forVisit: true }), description: "Optional: your reading of the visitor's own words about this visit (\"I'm tired\", \"too loud\", \"I'm on my phone in the sun\"), as changes to their style for this visit only. Include only what the words call for, with notes. Leave it out when they only asked to wear their style." },
        },
      },
      execute: LendWindow.start,
    };
  }

  /** In the visible window, show a waiting state until a request arrives. */
  static prepare() {
    if (typeof document === "undefined" || !window.opener) return;
    LendWindow.styles();
    document.title = "Uweb · waiting for a request";
    LendWindow.shell().querySelector(".lend-card").innerHTML = `<p class="lend-wait" role="status">Waiting for the site's request…</p>`;
  }

  static async start(args, context) {
    const origin = String(context?.callerOrigin || "");
    let contract;
    try {
      // The contract travels in the site's public agent manifest (served to every origin).
      const response = await fetch(new URL("/agent-manifest.json", origin), { cache: "no-store" });
      const manifest = await response.json();
      const c = manifest?.open_style?.contract;
      contract = c && typeof c === "object" ? normalizeContract(c) : null;
    } catch {
      contract = null;
    }
    return new Promise((resolve) => LendWindow.show({ origin, host: LendWindow.hostOf(origin), contract, request: String(args.request || ""), tweak: args.tweak || null, resolve }));
  }

  /** Words in the site's request beyond "wear my style", e.g. "make it calm". */
  static extraWords(request) {
    const said = /visitor said:\s*(.*)$/i.exec(request)?.[1] ?? request;
    return said.replace(/\b(please|wear|my|your|style|here|on|this|site|page|the|put)\b/gi, " ").replace(/[^a-z0-9 ,'-]/gi, " ").replace(/\s+/g, " ").trim();
  }

  static styles() {
    if (document.querySelector("link[data-lend]")) return;
    for (const href of ["../osp/kit.css", "../styles.css", "../kit/ui.css"]) {
      const sheet = document.createElement("link");
      sheet.rel = "stylesheet";
      sheet.dataset.lend = "";
      sheet.href = new URL(href, import.meta.url).href;
      document.head.append(sheet);
    }
    if (!document.querySelector("meta[name=viewport]")) {
      document.head.append(Object.assign(document.createElement("meta"), { name: "viewport", content: "width=device-width, initial-scale=1" }));
    }
  }

  static shell() {
    let main = document.querySelector("main.lend");
    if (main) return main;
    document.body.textContent = "";
    document.body.className = "lend-body";
    main = document.createElement("main");
    main.className = "lend";
    main.innerHTML = `
      <header class="lend-head"><span class="lend-mark">${UWEB_MARK}</span><span class="lend-brand">Uweb</span></header>
      <section class="lend-card" aria-live="polite"></section>
      <p class="lend-foot">This window is your Uweb's own site. The asking site cannot see or change it.</p>`;
    document.body.append(main);
    return main;
  }

  static show(state) {
    LendWindow.styles();
    const data = UwebStore.read();
    // The window wears your style too, so you see it before you lend it.
    if (data.profile) {
      const own = checkPlan(composePlan(data.profile, { site: "Uweb" }), { site: "Uweb" });
      paintScope(document.documentElement, own.applied);
    }
    const main = LendWindow.shell();
    const card = main.querySelector(".lend-card");
    const site = state.contract?.site || state.host;
    document.title = `Uweb · lend your style to ${site}?`;
    let finished = false;
    const finish = (value, note) => {
      if (finished) return;
      finished = true;
      document.removeEventListener("keydown", onKey);
      state.resolve(value);
      LendWindow.done(card, note);
    };
    const onKey = (event) => { if (event.key === "Escape") decline(); };
    document.addEventListener("keydown", onKey);
    const decline = () => {
      UwebStore.logLend({ site, origin: state.origin, declined: true });
      finish({ ok: false, reason: "The visitor chose not to lend their style this time." }, { title: "Not this time", text: `${site} keeps its own look.` });
    };

    if (!data.profile) {
      card.innerHTML = `
        <p class="lend-eyebrow">Request from <b class="host"></b></p>
        <h1>You haven't made a style yet</h1>
        <p class="lede">Make one in a few words, then ask the site again.</p>
        <div class="lend-actions">
          <a class="btn" id="make-btn" target="_blank" rel="noopener" href="../">Make my style</a>
          <button type="button" class="btn secondary" id="decline-btn">Continue without</button>
        </div>`;
      card.querySelector(".host").textContent = state.host;
      card.querySelector("#decline-btn").addEventListener("click", () => finish({ ok: false, reason: "The visitor has not made a style yet." }, { title: "Nothing lent", text: "Make a style, then ask again." }));
      card.querySelector("#decline-btn").focus();
      return;
    }
    if (!state.contract) {
      card.innerHTML = `<h1>This site has no style contract</h1><p class="lede">Its agent manifest has no Open Style Protocol contract, so Uweb can't tell what it would change. Nothing was lent.</p>`;
      setTimeout(() => finish({ ok: false, reason: "The asking site has no Open Style Protocol contract." }, { title: "Nothing lent", text: "That site doesn't support the Open Style Protocol." }), 1500);
      return;
    }

    // Extra words in the request ("make it calm") tweak the style for this visit only.
    // An AI model's reading of those words arrives as tweak, checked like any choice;
    // without one, Uweb's own word rules read them.
    const extra = LendWindow.extraWords(state.request);
    let tweak = null;
    if (state.tweak) {
      tweak = applyChoices(data.profile, state.tweak);
      tweak.profile.name = `${data.profile.name} (for this visit)`;
      if (!tweak.notes.length) tweak.notes = [{ word: extra || "this visit", means: "adjusted for this visit" }];
    } else if (extra) {
      tweak = compile(extra, { base: data.profile, tweak: true });
    }
    const usable = tweak && tweak.notes.length && !/no style words/.test(tweak.notes[0].means);
    const profile = usable ? tweak.profile : data.profile;
    const plan = composePlan(profile, state.contract, { now: new Date() });
    const preview = checkPlan(plan, state.contract);

    card.innerHTML = `
      <p class="lend-eyebrow"><b class="site"></b> at <span class="host"></span> asks:</p>
      <h1>Wear <span class="style-name"></span> here?</h1>
      <div class="lend-style">
        <span class="lend-swatches" aria-hidden="true"></span>
        <p class="lend-traits"></p>
      </div>
      <p class="lend-tweak" hidden></p>
      <h2>What ${'<span class="site"></span>'} says it will change</h2>
      <ul class="lend-granted"></ul>
      <div class="lend-refused-wrap" hidden><h2>What it will keep as it is</h2><ul class="lend-refused"></ul></div>
      <label class="lend-always"><input type="checkbox" id="always"> Always lend to <span class="site"></span> without asking</label>
      <div class="lend-actions">
        <button type="button" class="btn osp-raised" id="lend-btn">Lend my style</button>
        <button type="button" class="btn secondary" id="decline-btn">Not this time</button>
      </div>
      <p class="lend-small">${'<span class="site"></span>'} gets a plan for its own page, not your saved style, and keeps it only in its own storage on this device.</p>`;
    card.querySelectorAll(".site").forEach((el) => { el.textContent = site; });
    card.querySelector(".host").textContent = state.host;
    card.querySelector(".style-name").textContent = `"${profile.name}"`;
    card.querySelector(".lend-traits").textContent = `${describe(profile).join(", ")}.`;
    card.querySelector(".lend-swatches").append(...Object.values(profile.palette).slice(0, 6).map((c) => {
      const s = document.createElement("i");
      s.style.background = c;
      return s;
    }));
    if (usable) {
      const p = card.querySelector(".lend-tweak");
      p.hidden = false;
      p.textContent = `Just for this visit, from "${extra || "what you said"}": ${tweak.notes.map((n) => n.means).join("; ")}.`;
    }
    const li = (text) => Object.assign(document.createElement("li"), { textContent: text });
    card.querySelector(".lend-granted").append(...preview.granted.map(li));
    if (preview.refused.length) {
      card.querySelector(".lend-refused-wrap").hidden = false;
      card.querySelector(".lend-refused").append(...preview.refused.map((r) => li(`${r.asked}: ${r.why}. Instead: ${r.instead}.`)));
    }
    const lend = () => {
      if (card.querySelector("#always").checked) UwebStore.setAlways(state.origin, true);
      UwebStore.logLend({ site, origin: state.origin, style: profile.name, refused: preview.refused.length });
      finish({ ok: true, plan, note: "A style plan for this site only. Check it against your contract before painting." }, { title: `Lent to ${site}`, text: `${site} is putting on "${profile.name}" now.` });
    };
    card.querySelector("#lend-btn").addEventListener("click", lend);
    card.querySelector("#decline-btn").addEventListener("click", decline);
    if (data.always[state.origin]) {
      card.querySelector("#always").checked = true;
      const auto = document.createElement("p");
      auto.className = "lend-auto";
      auto.setAttribute("role", "status");
      auto.textContent = `You always lend to ${site}. Lending in a moment…`;
      card.querySelector(".lend-actions").before(auto);
      setTimeout(lend, 900);
    }
    card.querySelector("#lend-btn").focus();
  }

  static done(card, note) {
    card.innerHTML = `<h1 class="done-title"></h1><p class="lede done-text"></p><p class="lend-small">This window closes in a moment.</p>`;
    card.querySelector(".done-title").textContent = note.title;
    card.querySelector(".done-text").textContent = note.text;
    document.title = `Uweb · ${note.title}`;
    setTimeout(() => { try { window.close(); } catch { /* the site closes it */ } }, 1400);
  }

  static hostOf(origin) {
    try { return new URL(origin).host; } catch { return "another site"; }
  }
}

LendWindow.prepare();
