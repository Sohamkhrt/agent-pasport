// The border desk a shop puts at its entrance: an officer who greets the visitor, checks
// their Agent Passport and asks before the shop's assistant may consult it.
//
// Linking binds the network's unbound link slot (visitor_passport) to the visitor's own
// passport, in this browser only: spec §3.3 caller-owned binding. It lives in this
// origin's localStorage; the shop's published links.json and closed peer policy never
// change. Consent is still the runtime's own: the officer shows the runtime's consent
// card (origin and request) and answers it with the visitor's click, so nothing is
// contacted without that click (spec §3.2).
import { DEMO } from "./demo-config.js";

export const PASSPORT_ICON = `<svg viewBox="0 0 32 32" aria-hidden="true" focusable="false"><rect x="5" y="3" width="22" height="26" rx="3.5" fill="currentColor"/><circle cx="16" cy="14" r="6" fill="none" stroke="#fff" stroke-width="1.6"/><path d="M10 14h12M16 8c-2.4 3.4-2.4 8.6 0 12M16 8c2.4 3.4 2.4 8.6 0 12" fill="none" stroke="#fff" stroke-width="1.3"/><rect x="11" y="23" width="10" height="1.8" rx=".9" fill="#fff"/></svg>`;

/** A friendly border officer. The uniform takes the shop's brand colour. */
export const OFFICER_SVG = `<svg viewBox="0 0 120 120" aria-hidden="true" focusable="false">
  <circle cx="60" cy="60" r="58" fill="#f3ede2"/>
  <path d="M18 118c4-26 20-38 42-38s38 12 42 38z" fill="var(--brand, #3b2d8f)"/>
  <path d="M48 82l12 14 12-14" fill="#fff"/><path d="M57 88h6l-1 22h-4z" fill="#c8962c"/>
  <circle cx="84" cy="98" r="4.5" fill="#d9b45a"/>
  <rect x="50" y="68" width="20" height="16" rx="6" fill="#c98b62"/>
  <ellipse cx="60" cy="54" rx="22" ry="24" fill="#d89c72"/>
  <ellipse cx="38" cy="56" rx="4" ry="6" fill="#c98b62"/><ellipse cx="82" cy="56" rx="4" ry="6" fill="#c98b62"/>
  <circle cx="51" cy="55" r="2.6" fill="#2b2230"/><circle cx="69" cy="55" r="2.6" fill="#2b2230"/>
  <path d="M46 48q5-3 10 0M64 48q5-3 10 0" stroke="#2b2230" stroke-width="2" fill="none" stroke-linecap="round"/>
  <path d="M52 66q8 6 16 0" stroke="#7a3b2a" stroke-width="2.4" fill="none" stroke-linecap="round"/>
  <path d="M34 40q26-22 52 0v4H34z" fill="var(--brand, #3b2d8f)"/>
  <rect x="31" y="40" width="58" height="7" rx="3" fill="#1d1b22"/>
  <circle cx="60" cy="31" r="5" fill="#d9b45a"/>
</svg>`;

export class PassportBar {
  static SLOT = "visitor_passport";
  static pending = null;

  /**
   * :param engine: The runtime engine, or null when the assistant failed to load.
   * :param options: shop (name), officer (name), onReset() for "Show everything".
   */
  static mount(engine, options = {}) {
    const root = document.querySelector("#passport-bar");
    if (!root) return;
    PassportBar.root = root;
    PassportBar.engine = engine;
    PassportBar.options = { shop: document.title.split("·")[0].trim(), officer: "Officer Kiran", ...options };
    const { officer } = PassportBar.options;
    root.classList.add("border-desk");
    root.innerHTML = `
      <div class="desk-top">
        <div class="officer" aria-hidden="true">${OFFICER_SVG}</div>
        <div class="desk-id">
          <h2 id="pb-title">Border desk</h2>
          <p class="desk-officer"></p>
          <span class="chip plain pb-badge" id="pb-badge">Not checked</span>
        </div>
      </div>
      <div class="speech" id="officer-says" role="status" aria-live="polite"><p class="pb-text" id="pb-text"></p><p class="pb-status" id="passport-status"></p></div>
      <div class="desk-actions" id="desk-actions" hidden></div>
      <form class="pb-form" id="pb-form" novalidate>
        <label class="visually-hidden" for="passport-url">Your passport's address</label>
        <input id="passport-url" type="url" inputmode="url" autocomplete="url" spellcheck="false" placeholder="https://your-passport.example/agent_passport">
        <button id="passport-connect-btn" class="btn" type="submit">Show passport</button>
      </form>
      <div class="pb-tailored" id="pb-tailored" hidden>
        <p class="pb-tailored-title">Declared at this border</p>
        <ul class="chips" id="pb-chips"></ul>
        <button type="button" class="btn ghost small" id="pb-reset">Show everything</button>
      </div>
      <div class="pb-links">
        <a id="pb-make" href="${DEMO.passport.home}" target="_blank" rel="noopener">No passport yet? Get one in a minute</a>
        <button type="button" class="btn ghost small" id="pb-unlink" hidden>Take my passport back</button>
      </div>`;
    root.setAttribute("aria-labelledby", "pb-title");
    PassportBar.$(".desk-officer").textContent = `${officer}, ${PassportBar.options.shop}`;
    PassportBar.$("#pb-form").addEventListener("submit", (event) => { event.preventDefault(); PassportBar.link(); });
    PassportBar.$("#pb-unlink").addEventListener("click", () => PassportBar.unlink());
    PassportBar.$("#pb-reset").addEventListener("click", () => options.onReset?.());

    if (!engine) {
      PassportBar.render("off");
      return;
    }
    document.body.classList.add("border-desk-on");
    // When the assistant asks for an unlinked passport, it continues without one and the
    // officer invites the visitor, instead of the runtime's developer-facing URL prompt.
    engine.onLinkRequired = async () => {
      PassportBar.nudge();
      return null;
    };
    PassportBar.watchChat();
    const invited = PassportBar.invitation();
    const current = PassportBar.current();
    if (current) {
      PassportBar.$("#passport-url").value = current;
      PassportBar.render("linked", "");
    } else if (invited) {
      PassportBar.$("#passport-url").value = invited;
      PassportBar.render("invited");
    } else {
      PassportBar.$("#passport-url").value = DEMO.target === "prod" ? "" : DEMO.passport.network;
      PassportBar.render("none");
    }
    Arrival.open(PassportBar);
  }

  static $(selector) { return PassportBar.root.querySelector(selector); }

  static say(text, detail = "") {
    PassportBar.$("#pb-text").textContent = text;
    PassportBar.$("#passport-status").textContent = detail;
  }

  static render(state, detail = "") {
    const root = PassportBar.root;
    root.dataset.state = state;
    const { shop } = PassportBar.options;
    const linked = state === "linked";
    PassportBar.$("#pb-form").hidden = linked || state === "off";
    PassportBar.$("#pb-unlink").hidden = !linked;
    PassportBar.$("#pb-make").hidden = linked;
    const badge = PassportBar.$("#pb-badge");
    badge.className = `chip pb-badge ${linked ? "ok" : state === "error" ? "bad" : "plain"}`;
    badge.textContent = linked ? "Passport checked" : state === "connecting" ? "Checking…" : "Not checked";
    const button = PassportBar.$("#passport-connect-btn");
    button.disabled = state === "connecting";
    button.textContent = state === "connecting" ? "Checking…" : "Show passport";
    root.classList.toggle("pb-glow", state === "invited");
    if (state === "off") {
      PassportBar.say("The desk is closed: the assistant could not load. You can still browse the shop by hand.");
    } else if (linked) {
      PassportBar.say(`Passport from ${PassportBar.host(PassportBar.current())} checked. Welcome to ${shop}, you may enter! I'll ask you before the assistant reads anything from it.`, detail);
    } else if (state === "invited") {
      PassportBar.say(`Namaste! I see a passport from ${PassportBar.host(PassportBar.$("#passport-url").value)}. Shall I check it?`, detail);
    } else if (state === "connecting") {
      PassportBar.say("One moment, checking your passport…");
    } else if (state === "error") {
      PassportBar.say(`Welcome to ${shop}. Passport, please?`, detail);
    } else {
      PassportBar.say(`Namaste, welcome to ${shop}! Passport, please? The shop only learns what you allow, one question at a time.`, detail);
    }
  }

  static async link() {
    const { engine } = PassportBar;
    const input = PassportBar.$("#passport-url");
    const value = input.value.trim();
    if (!value) {
      PassportBar.render("error", "Paste your passport's address first. You can copy it from your passport page.");
      input.focus();
      return;
    }
    PassportBar.render("connecting");
    const top = engine.top;
    const previous = engine.onLinkRequired;
    try {
      PassportBar.forget();
      // The runtime's own resolver checks the URL, fetches the passport's public manifest,
      // picks the exact network, allows its origin for this tab and stores the link.
      engine.onLinkRequired = async () => value;
      const linked = await engine.resolveLink(PassportBar.SLOT, top.network, top.base, null);
      if (!linked) throw new Error("No passport network at that address.");
      // Spec §3.2: a named network must match exactly. The runtime's link prompt falls
      // back to a site's only network; the desk does not.
      const typed = new URL(value).pathname.split("/").filter(Boolean).pop();
      const resolved = new URL(linked).pathname.split("/").filter(Boolean).pop();
      if (typed && !new URL(value).pathname.endsWith("/") && typed !== resolved) {
        throw new Error(`there is no network called "${typed}" at that address.`);
      }
      await PassportBar.checkIsPassport(linked);
      PassportBar.render("linked", "Passport connected. Ask the assistant anything.");
      PassportBar.root.classList.add("pb-cleared");
      document.querySelector("#ns-input")?.focus();
    } catch (error) {
      PassportBar.forget();
      PassportBar.render("error", `Could not link that passport: ${PassportBar.plain(error.message)}`);
      input.focus();
    } finally {
      engine.onLinkRequired = previous;
    }
  }

  static unlink() {
    PassportBar.forget();
    PassportBar.clearTailored();
    PassportBar.options.onReset?.();
    PassportBar.render("none", "Unlinked. Here's your passport back: this shop no longer knows its address.");
    PassportBar.$("#passport-url").focus();
  }

  /** The assistant wanted the passport, but none is linked. */
  static nudge() {
    const root = PassportBar.root;
    root.classList.remove("pb-nudge");
    void root.offsetWidth;
    root.classList.add("pb-nudge");
    PassportBar.$("#passport-status").textContent = "The assistant asked for your passport. Show me one to get suggestions that fit you.";
  }

  /**
   * Watch the chat for the runtime's consent card and its "open the partner's window"
   * card. For the linked passport, the officer asks the same question at the desk and
   * answers the runtime's card with the visitor's own click.
   */
  static watchChat() {
    const attach = () => {
      const msgs = document.querySelector("#ns-msgs");
      if (!msgs) return false;
      new MutationObserver(() => PassportBar.scan()).observe(msgs, { childList: true, subtree: true });
      return true;
    };
    if (!attach()) {
      const timer = setInterval(() => { if (attach()) clearInterval(timer); }, 300);
    }
  }

  static scan() {
    const passport = PassportBar.current();
    const host = passport ? PassportBar.host(passport) : "";
    const cards = [...document.querySelectorAll("#ns-msgs .ns-consent")].filter((c) => c.querySelector(".ns-consent-actions"));
    const card = cards.find((c) => host && c.textContent.includes(host));
    if (!card) {
      const open = PassportBar.pending;
      if (open && (!open.isConnected || !open.querySelector(".ns-consent-actions"))) PassportBar.settle();
      return;
    }
    if (PassportBar.pending === card) return;
    PassportBar.pending = card;
    card.classList.add("at-desk");
    if (card.classList.contains("ns-action-window")) PassportBar.askWindow(card, host);
    else PassportBar.askConsent(card, host);
  }

  static askConsent(card, host) {
    const request = card.querySelector(".ns-consent-req")?.textContent || "";
    PassportBar.say(`The assistant would like to ask your passport at ${host}:`, request);
    PassportBar.actions([
      { text: "Show my passport", desk: "allow", run: () => card.querySelector('[data-d="allow"]')?.click() },
      { text: "Not now", desk: "decline", ghost: true, run: () => card.querySelector('[data-d="decline"]')?.click() },
    ]);
  }

  static askWindow(card, host) {
    PassportBar.say(`Please open your passport at ${host}, tick what you declare, and it gets this shop's stamp.`);
    PassportBar.actions([
      // The runtime's own button opens the window, inside this click.
      { text: "Open my passport", desk: "open", run: () => card.querySelector('[data-d="open"]')?.click() },
      { text: "Cancel", desk: "cancel", ghost: true, run: () => card.querySelector('[data-d="cancel"]')?.click() },
    ]);
  }

  static actions(list) {
    const box = PassportBar.$("#desk-actions");
    box.replaceChildren(...list.map((a) => {
      const b = document.createElement("button");
      b.type = "button";
      b.className = `btn${a.ghost ? " secondary" : ""}`;
      b.dataset.desk = a.desk;
      b.textContent = a.text;
      b.addEventListener("click", () => { a.run(); PassportBar.scan(); });
      return b;
    }));
    box.hidden = false;
    PassportBar.root.classList.add("desk-asking");
    PassportBar.root.scrollIntoView({ block: "nearest", behavior: "smooth" });
    const active = document.activeElement;
    if (!active || active === document.body || active.closest("#agent-app")) box.querySelector("button").focus();
  }

  /** The runtime card was answered: back to the normal desk. */
  static settle() {
    PassportBar.pending = null;
    PassportBar.$("#desk-actions").hidden = true;
    PassportBar.root.classList.remove("desk-asking");
    if (PassportBar.root.dataset.state === "linked") {
      PassportBar.say(`Thank you. Whatever you declare in your passport is all ${PassportBar.options.shop} will know.`);
    }
  }

  static showTailored(chips) {
    const box = PassportBar.$("#pb-tailored");
    const list = PassportBar.$("#pb-chips");
    list.replaceChildren(...chips.map((chip) => {
      const li = document.createElement("li");
      li.className = `chip ${chip.tone || ""}`;
      li.textContent = chip.text;
      return li;
    }));
    box.hidden = !chips.length;
    if (chips.length) {
      PassportBar.say(`Stamped and cleared! Enjoy ${PassportBar.options.shop}. The shop is now sorted around what you declared.`);
      PassportBar.root.classList.remove("pb-stamped");
      void PassportBar.root.offsetWidth;
      PassportBar.root.classList.add("pb-stamped");
    }
  }

  static clearTailored() {
    if (PassportBar.root) PassportBar.$("#pb-tailored").hidden = true;
  }

  /** A passport link opened this page with #passport=<network URL>. */
  static invitation() {
    const match = /(?:^#|&)passport=([^&]+)/.exec(location.hash);
    if (!match) return "";
    history.replaceState(null, "", location.pathname + location.search);
    try { return new URL(decodeURIComponent(match[1])).href; } catch { return ""; }
  }

  static current() {
    const { engine } = PassportBar;
    const top = engine.top;
    return engine._storedLink(top.base, top.network.name, PassportBar.SLOT) || "";
  }

  /**
   * The runtime accepts any agent network. Refuse one that is not an Agent Passport,
   * such as a shop's own address, before the assistant ever calls it.
   */
  static async checkIsPassport(url) {
    const network = new URL(url);
    const name = network.pathname.split("/").pop();
    const manifest = await fetch(new URL("agent-manifest.json", network), { cache: "no-store" }).then((r) => r.json());
    const entry = (manifest.networks || []).find((n) => n.name === name);
    if (!entry || !(entry.tags || []).includes("agent-passport")) {
      throw new Error("that address is an agent site, but not an Agent Passport.");
    }
  }

  /** Remove the binding from this browser and this tab. */
  static forget() {
    const { engine } = PassportBar;
    const top = engine.top;
    const stored = PassportBar.current() || top.network.links?.[PassportBar.SLOT] || "";
    if (top.network.links) top.network.links[PassportBar.SLOT] = "";
    try { localStorage.removeItem(engine._linkKey(top.base, top.network.name, PassportBar.SLOT)); } catch { /* storage off */ }
    if (stored) {
      try {
        const origin = new URL(stored).origin;
        engine.runtimeAllowedPeers.delete(origin);
        engine.consent?.delete(origin);
      } catch { /* not a URL */ }
    }
  }

  static host(url) {
    try { return new URL(url).host; } catch { return "your passport"; }
  }

  static plain(message) {
    const text = String(message || "unknown error");
    if (/Failed to fetch|NetworkError|Load failed/i.test(text)) return "the address did not answer. Check it and try again.";
    return text.replace(/nsDeploy /g, "");
  }
}

/**
 * The welcome at the shop's entrance, once per visit (tab): the officer asks for a
 * passport. "Just browsing" lets the visitor in without one.
 */
class Arrival {
  static open(desk) {
    const key = `ap-arrived:${location.origin}`;
    try { if (sessionStorage.getItem(key)) return; sessionStorage.setItem(key, "1"); } catch { return; }
    const { shop, officer } = desk.options;
    const linked = !!desk.current();
    const dialog = document.createElement("dialog");
    dialog.className = "arrival";
    dialog.setAttribute("aria-labelledby", "arrival-title");
    dialog.innerHTML = `
      <div class="arrival-officer" aria-hidden="true">${OFFICER_SVG}</div>
      <p class="eyebrow">Border of</p>
      <h2 id="arrival-title"></h2>
      <p class="arrival-line"></p>
      <div class="arrival-actions">
        <button type="button" class="btn" data-arrival="show"></button>
        <button type="button" class="btn secondary" data-arrival="browse">Just browsing</button>
      </div>
      <p class="muted small arrival-note">Your passport stays on your device. The shop learns only what you tick, one question at a time.</p>`;
    dialog.querySelector("#arrival-title").textContent = shop;
    dialog.querySelector(".arrival-line").textContent = linked
      ? `Welcome back! ${officer} here. Your passport is already checked, so you may walk right in.`
      : `Namaste! I'm ${officer}. Passport, please? Show me your Agent Passport and the assistant can fit this shop around you, with your OK every time.`;
    const show = dialog.querySelector('[data-arrival="show"]');
    show.textContent = linked ? "Enter the shop" : "Show my passport";
    show.addEventListener("click", () => {
      dialog.close();
      if (linked) return;
      if (desk.$("#passport-url").value.trim()) desk.link();
      else desk.$("#passport-url").focus();
    });
    dialog.querySelector('[data-arrival="browse"]').addEventListener("click", () => dialog.close());
    dialog.addEventListener("close", () => dialog.remove());
    document.body.append(dialog);
    dialog.showModal();
    show.focus();
  }
}
