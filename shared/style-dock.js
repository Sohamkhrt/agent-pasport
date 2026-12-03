// The style dock: the small Uweb panel every demo site shows in its corner. It is how a
// visitor says "wear my style here", sees what the site agreed to, and takes it off.
//
// Linking binds the network's unbound link slot (visitor_style) to the visitor's own Uweb,
// in this browser only (spec §3.3 caller-owned binding, in this origin's localStorage).
// The site's links.json and closed peer policy never change. Consent stays the runtime's:
// the dock mirrors the runtime's consent card and its "open the partner's window" card,
// and answers them only with the visitor's own click (spec §3.2).
import { DEMO } from "./demo-config.js";
import { Wear } from "../osp/apply.js";
import { toast } from "./assistant-mount.js";

export const UWEB_MARK = `<svg viewBox="0 0 32 32" aria-hidden="true" focusable="false"><rect x="2" y="2" width="28" height="28" rx="9" fill="currentColor"/><path d="M10 9v8.2a6 6 0 0 0 12 0V9" fill="none" stroke="var(--dock-mark-ink, #fff)" stroke-width="3.2" stroke-linecap="round"/><circle cx="22" cy="23.5" r="2.2" fill="var(--dock-mark-ink, #fff)"/></svg>`;

export class StyleDock {
  static SLOT = "visitor_style";
  static ASK = "Wear my style here.";
  static pending = null;

  /**
   * :param engine: the runtime engine, or null when the assistant failed to load.
   * :param options: site (display name), openChat() (shows the assistant drawer).
   */
  static mount(engine, options = {}) {
    StyleDock.engine = engine;
    StyleDock.options = options;
    const root = document.createElement("section");
    root.className = "dock";
    root.id = "style-dock";
    root.setAttribute("aria-label", "Your style, from Uweb");
    // On phones the chat button sits just above the dock, so it tracks the dock's height.
    new ResizeObserver(() => document.documentElement.style.setProperty("--dock-h", `${root.offsetHeight}px`)).observe(root);
    root.innerHTML = `
      <div class="dock-face">
        <span class="dock-mark">${UWEB_MARK}</span>
        <p class="dock-text"><strong id="dock-title"></strong><span id="dock-detail"></span></p>
      </div>
      <div class="dock-actions" id="dock-actions"></div>
      <div class="dock-report" id="dock-report" hidden>
        <p class="dock-report-h">What ${options.site} agreed to</p>
        <ul class="dock-granted" id="dock-granted"></ul>
        <div id="dock-refused-wrap" hidden>
          <p class="dock-report-h">What it said no to</p>
          <ul class="dock-refused" id="dock-refused"></ul>
        </div>
        <p class="dock-context" id="dock-context" hidden></p>
        <p class="dock-context" id="dock-choice" hidden></p>
      </div>`;
    document.body.append(root);
    StyleDock.root = root;
    document.addEventListener("osp:change", () => StyleDock.render());
    if (!engine) {
      StyleDock.say("Uweb can't reach this site's assistant", "The page still works in its own look.");
      return;
    }
    // When the assistant asks for an unlinked Uweb, it carries on without one; the dock
    // links it on the visitor's click instead of the runtime's developer-facing URL prompt.
    engine.onLinkRequired = async () => null;
    StyleDock.watchChat();
    StyleDock.render();
  }

  static $(selector) { return StyleDock.root.querySelector(selector); }

  static say(title, detail = "") {
    StyleDock.$("#dock-title").textContent = title;
    StyleDock.$("#dock-detail").textContent = detail;
  }

  static actions(list) {
    StyleDock.$("#dock-actions").replaceChildren(...list.map((a) => {
      const b = document.createElement("button");
      b.type = "button";
      b.className = `btn small${a.quiet ? " secondary" : ""}`;
      b.dataset.dock = a.id;
      b.textContent = a.text;
      b.addEventListener("click", () => a.run());
      return b;
    }));
  }

  /** The resting state: wearing a style, or not yet. */
  static render() {
    if (StyleDock.pending) return;
    const worn = Wear.current();
    const report = StyleDock.$("#dock-report");
    StyleDock.root.dataset.state = worn ? "wearing" : "own";
    if (!worn) {
      StyleDock.say(`You're seeing ${StyleDock.options.site}'s own look`, "Your Uweb can ask this site to wear your style.");
      StyleDock.actions([{ id: "wear", text: "Wear my style", run: () => StyleDock.wear() }]);
      report.hidden = true;
      return;
    }
    const refusedCount = worn.refused?.length || 0;
    StyleDock.say(`Wearing ${worn.style}`, `${worn.granted?.length || 0} changes${refusedCount ? `, ${refusedCount} refused` : ""}. Saved on this site only.`);
    StyleDock.actions([
      { id: "details", text: report.hidden ? "What changed" : "Hide details", quiet: true, run: () => { report.hidden = !report.hidden; StyleDock.render(); } },
      { id: "again", text: "Ask again", quiet: true, run: () => StyleDock.wear() },
      { id: "off", text: "Take it off", quiet: true, run: () => { Wear.reset(); toast(`Back to ${StyleDock.options.site}'s own look`); } },
    ]);
    StyleDock.$("#dock-granted").replaceChildren(...(worn.granted || []).map((g) => Object.assign(document.createElement("li"), { textContent: g })));
    StyleDock.$("#dock-refused").replaceChildren(...(worn.refused || []).map((r) => {
      const li = document.createElement("li");
      const asked = document.createElement("strong");
      asked.textContent = `You asked: ${r.asked}.`;
      li.append(asked, ` ${r.why}. So: ${r.instead}.`);
      return li;
    }));
    StyleDock.$("#dock-refused-wrap").hidden = !refusedCount;
    const ctx = StyleDock.$("#dock-context");
    ctx.hidden = !worn.context?.length;
    ctx.textContent = worn.context?.length ? `Context rules from your Uweb: ${worn.context.join(", ")}.` : "";
    const choice = StyleDock.$("#dock-choice");
    const c = worn.siteChoice;
    choice.hidden = !c?.changes?.length;
    choice.textContent = c?.changes?.length ? `${StyleDock.options.site}'s own agent also ${c.changes.join(", ")}${c.why ? `: ${c.why}` : ""}.` : "";
  }

  /** "Wear my style": link this site's slot to the visitor's Uweb, then ask the assistant. */
  static async wear() {
    const { engine } = StyleDock;
    StyleDock.say("Connecting to your Uweb…");
    try {
      if (!StyleDock.current()) await StyleDock.link(DEMO.uweb.network);
    } catch (error) {
      StyleDock.say("Couldn't reach your Uweb", StyleDock.plain(error.message));
      return;
    }
    StyleDock.options.openChat?.();
    const input = document.querySelector("#ns-input");
    if (!input || !engine) return;
    input.value = StyleDock.ASK;
    input.dispatchEvent(new Event("input", { bubbles: true }));
    document.querySelector("#ns-send")?.click();
    StyleDock.say("Asking your Uweb…", `${StyleDock.options.site}'s assistant is contacting it.`);
  }

  static async link(url) {
    const { engine } = StyleDock;
    const top = engine.top;
    const previous = engine.onLinkRequired;
    try {
      StyleDock.forget();
      // The runtime's own resolver checks the URL, fetches Uweb's public manifest, picks the
      // exact network, allows its origin for this tab and stores the link in this browser.
      engine.onLinkRequired = async () => url;
      const linked = await engine.resolveLink(StyleDock.SLOT, top.network, top.base, null);
      if (!linked) throw new Error("No Uweb network at that address.");
      return linked;
    } finally {
      engine.onLinkRequired = previous;
    }
  }

  static current() {
    const { engine } = StyleDock;
    const top = engine.top;
    return engine._storedLink(top.base, top.network.name, StyleDock.SLOT) || "";
  }

  static forget() {
    const { engine } = StyleDock;
    const top = engine.top;
    if (top.network.links) top.network.links[StyleDock.SLOT] = "";
    try { localStorage.removeItem(engine._linkKey(top.base, top.network.name, StyleDock.SLOT)); } catch { /* storage off */ }
  }

  /** Mirror the runtime's consent and window cards for the linked Uweb in the dock. */
  static watchChat() {
    const attach = () => {
      const msgs = document.querySelector("#ns-msgs");
      if (!msgs) return false;
      new MutationObserver(() => StyleDock.scan()).observe(msgs, { childList: true, subtree: true });
      return true;
    };
    if (!attach()) {
      const timer = setInterval(() => { if (attach()) clearInterval(timer); }, 300);
    }
  }

  static scan() {
    const linked = StyleDock.current();
    const host = linked ? new URL(linked).host : "";
    const cards = [...document.querySelectorAll("#ns-msgs .ns-consent")].filter((c) => c.querySelector(".ns-consent-actions"));
    const card = cards.find((c) => host && c.textContent.includes(host));
    if (!card) {
      if (StyleDock.pending && (!StyleDock.pending.isConnected || !StyleDock.pending.querySelector(".ns-consent-actions"))) {
        StyleDock.pending = null;
        StyleDock.root.classList.remove("dock-asking");
        if (!Wear.current()) StyleDock.say("Waiting for your Uweb…", "Lend your style in its window.");
        else StyleDock.render();
      }
      return;
    }
    if (StyleDock.pending === card) return;
    StyleDock.pending = card;
    StyleDock.root.classList.add("dock-asking");
    const press = (d) => () => { card.querySelector(`[data-d="${d}"]`)?.click(); StyleDock.scan(); };
    if (card.classList.contains("ns-action-window")) {
      StyleDock.say("Open your Uweb to lend your style", `It opens on ${host}. ${StyleDock.options.site} never sees your Uweb page.`);
      // The runtime's own button opens the window, inside this click.
      StyleDock.actions([{ id: "open", text: "Open my Uweb", run: press("open") }, { id: "cancel", text: "Cancel", quiet: true, run: press("cancel") }]);
    } else {
      StyleDock.say(`${StyleDock.options.site} wants to ask your Uweb for your style`, `Your Uweb lives at ${host}.`);
      StyleDock.actions([{ id: "allow", text: "Allow", run: press("allow") }, { id: "decline", text: "Not now", quiet: true, run: press("decline") }]);
    }
    const active = document.activeElement;
    if (!active || active === document.body || active.closest("#agent-app")) StyleDock.$("#dock-actions button")?.focus();
  }

  static plain(message) {
    const text = String(message || "unknown error");
    if (/Failed to fetch|NetworkError|Load failed/i.test(text)) return "Its address did not answer.";
    return text.replace(/nsDeploy /g, "");
  }
}
