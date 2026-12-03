// The "Agent Passport" bar a shop puts on its page. It binds the network's unbound
// link slot (visitor_passport) to the visitor's own passport, in this browser only:
// spec §3.3 caller-owned binding. The binding lives in this origin's localStorage, the
// shop's published links.json and closed peer policy never change, and the runtime still
// asks with its consent card before it contacts the passport.
import { DEMO } from "./demo-config.js";

export const PASSPORT_ICON = `<svg viewBox="0 0 32 32" aria-hidden="true" focusable="false"><rect x="5" y="3" width="22" height="26" rx="3.5" fill="currentColor"/><circle cx="16" cy="14" r="6" fill="none" stroke="#fff" stroke-width="1.6"/><path d="M10 14h12M16 8c-2.4 3.4-2.4 8.6 0 12M16 8c2.4 3.4 2.4 8.6 0 12" fill="none" stroke="#fff" stroke-width="1.3"/><rect x="11" y="23" width="10" height="1.8" rx=".9" fill="#fff"/></svg>`;

export class PassportBar {
  static SLOT = "visitor_passport";

  /**
   * :param engine: The runtime engine, or null when the assistant failed to load.
   * :param options: onReset() to clear the tailoring, shown as "Show everything".
   */
  static mount(engine, options = {}) {
    const root = document.querySelector("#passport-bar");
    if (!root) return;
    PassportBar.root = root;
    PassportBar.engine = engine;
    PassportBar.options = options;
    root.innerHTML = `
      <div class="pb-icon">${PASSPORT_ICON}</div>
      <div class="pb-body">
        <div class="pb-head">
          <h2 id="pb-title">Your Agent Passport</h2>
          <span class="chip plain pb-badge" id="pb-badge">Not linked</span>
        </div>
        <p class="pb-text" id="pb-text"></p>
        <form class="pb-form" id="pb-form" novalidate>
          <label class="visually-hidden" for="passport-url">Your passport's address</label>
          <input id="passport-url" type="url" inputmode="url" autocomplete="url" spellcheck="false" placeholder="https://your-passport.example/agent_passport">
          <button id="passport-connect-btn" class="btn" type="submit">Link passport</button>
        </form>
        <p class="pb-status" id="passport-status" role="status" aria-live="polite"></p>
        <div class="pb-tailored" id="pb-tailored" hidden>
          <p class="pb-tailored-title">Tailored to what you shared</p>
          <ul class="chips" id="pb-chips"></ul>
          <button type="button" class="btn ghost small" id="pb-reset">Show everything</button>
        </div>
        <div class="pb-links">
          <a id="pb-make" href="${DEMO.passport.home}" target="_blank" rel="noopener">No passport yet? Make one in a minute</a>
          <button type="button" class="btn ghost small" id="pb-unlink" hidden>Unlink</button>
        </div>
      </div>`;
    root.setAttribute("aria-labelledby", "pb-title");
    PassportBar.$("#pb-form").addEventListener("submit", (event) => { event.preventDefault(); PassportBar.link(); });
    PassportBar.$("#pb-unlink").addEventListener("click", () => PassportBar.unlink());
    PassportBar.$("#pb-reset").addEventListener("click", () => options.onReset?.());

    if (!engine) {
      PassportBar.render("off");
      return;
    }
    // When the assistant asks for an unlinked passport, it continues without one and the
    // bar invites the visitor, instead of the runtime's developer-facing URL prompt.
    engine.onLinkRequired = async () => {
      PassportBar.nudge();
      return null;
    };
    const invited = PassportBar.invitation();
    const current = PassportBar.current();
    if (current) {
      PassportBar.$("#passport-url").value = current;
      PassportBar.render("linked", "Passport connected.");
    } else if (invited) {
      PassportBar.$("#passport-url").value = invited;
      PassportBar.render("invited");
    } else {
      PassportBar.$("#passport-url").value = DEMO.target === "prod" ? "" : DEMO.passport.network;
      PassportBar.render("none");
    }
  }

  static $(selector) { return PassportBar.root.querySelector(selector); }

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

  static render(state, detail = "") {
    const root = PassportBar.root;
    root.dataset.state = state;
    const text = PassportBar.$("#pb-text");
    const badge = PassportBar.$("#pb-badge");
    const status = PassportBar.$("#passport-status");
    const linked = state === "linked";
    PassportBar.$("#pb-form").hidden = linked || state === "off";
    PassportBar.$("#pb-unlink").hidden = !linked;
    PassportBar.$("#pb-make").hidden = linked;
    badge.className = `chip pb-badge ${linked ? "ok" : state === "error" ? "bad" : "plain"}`;
    badge.textContent = linked ? "Linked" : state === "connecting" ? "Linking…" : "Not linked";
    const button = PassportBar.$("#passport-connect-btn");
    button.disabled = state === "connecting";
    button.textContent = state === "connecting" ? "Checking…" : "Link passport";
    if (state === "off") {
      text.textContent = "The assistant could not load, so it cannot ask your passport. You can still use this page by hand.";
    } else if (linked) {
      const host = PassportBar.host(PassportBar.current());
      text.textContent = `Linked to ${host}, in this browser only. The assistant asks it before suggesting anything, and you approve each answer in your passport's own window.`;
      status.textContent = detail;
    } else if (state === "invited") {
      text.textContent = "Your passport sent you here. Link it, and this shop's assistant can ask what you need. You approve every answer.";
      status.textContent = "";
      PassportBar.root.classList.add("pb-glow");
    } else if (state === "error") {
      text.textContent = "Shop with your own needs. Link your passport and this shop's assistant can ask it what you need. You approve every answer.";
      status.textContent = detail;
    } else if (state !== "connecting") {
      text.textContent = "Shop with your own needs. Link your passport and this shop's assistant can ask it what you need. You approve every answer.";
      status.textContent = detail;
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
      // back to a site's only network; the bar does not.
      const typed = new URL(value).pathname.split("/").filter(Boolean).pop();
      const resolved = new URL(linked).pathname.split("/").filter(Boolean).pop();
      if (typed && !new URL(value).pathname.endsWith("/") && typed !== resolved) {
        throw new Error(`there is no network called "${typed}" at that address.`);
      }
      await PassportBar.checkIsPassport(linked);
      PassportBar.root.classList.remove("pb-glow");
      PassportBar.render("linked", "Passport connected. Ask the assistant anything.");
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
    PassportBar.render("none", "Unlinked. This shop no longer knows your passport's address.");
    PassportBar.$("#passport-url").focus();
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

  /** The assistant wanted the passport, but none is linked. */
  static nudge() {
    const root = PassportBar.root;
    root.classList.remove("pb-nudge");
    void root.offsetWidth;
    root.classList.add("pb-nudge");
    PassportBar.$("#passport-status").textContent = "The assistant asked for your passport. Link one to get suggestions that fit you.";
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
    if (chips.length) PassportBar.$("#passport-status").textContent = "";
  }

  static clearTailored() {
    if (PassportBar.root) PassportBar.$("#pb-tailored").hidden = true;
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
