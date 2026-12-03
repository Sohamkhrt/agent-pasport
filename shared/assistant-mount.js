// Mounts the agentify-website runtime in a page, after the skill's template site.js:
// a status line, a greeting, site-written confirmation dialogs for irreversible actions,
// and a focused, labelled consent card. Shared by every demo site.

import { DEMO } from "./demo-config.js";

export class AssistantMount {
  static engine = null;
  static options = { greeting: "", dialogs: {}, reviewDetails: () => ({}) };

  /**
   * Boot the runtime in #agent-app.
   * :param options: greeting (first chat message), dialogs (words for each irreversible
   *   action, by name) and reviewDetails(action, args) -> details | {refusal}.
   * :return: The engine, or null when the runtime could not load.
   */
  static async start(options = {}) {
    AssistantMount.options = { ...AssistantMount.options, ...options };
    const status = document.querySelector("#assistant-status");
    const siteBase = new URL("../", import.meta.url).href;
    try {
      const { boot } = await import("../runtime/index.js");
      const booted = await boot("#agent-app", {
        originUrl: siteBase,
        sandboxWorkerUrl: new URL("runtime/sandbox-worker.js", siteBase).href,
      });
      const engine = booted.engine;
      AssistantMount.engine = engine;
      AssistantMount.defaultReview = engine.onActionConfirm;
      engine.onActionConfirm = AssistantMount.review;
      AssistantMount.defaultConsent = engine.onConsent;
      engine.onConsent = AssistantMount.consent;
      const needsKey = !engine.mockLLM && (!engine.byokKey || engine.byokKey === "demo") && !AssistantMount.publisherFunded();
      AssistantMount.setStatus(needsKey
        ? "Add your AI provider key in AI model settings below to chat. It stays in this browser."
        : "Assistant ready.", needsKey ? "warn" : "ok");
      AssistantMount.greet();
      AssistantMount.addSuggestions();
      return engine;
    } catch (error) {
      AssistantMount.setStatus("The assistant could not load. Everything on this page still works by hand.", "bad");
      console.error("Assistant startup failed", error);
      return null;
    }
  }

  /** True when the chat runs on a real AI model (a visitor's key, or a site-paid one), not the scripted demo router. */
  static realModel() {
    const engine = AssistantMount.engine;
    if (!engine || engine.mockLLM) return false;
    // The visitor's own key always means a real model. The scripted demo router is
    // "publisher funded" too, but it only follows a script, so it doesn't count.
    if (engine.byokKey && engine.byokKey !== "demo" && !engine.publisherFundedLLM) return true;
    return !DEMO.scripted && AssistantMount.publisherFunded();
  }

  /** Send a message to the assistant as if typed, optionally opening the chat drawer. */
  static ask(text, { open = false } = {}) {
    const input = document.querySelector("#ns-input");
    if (!input) return false;
    if (open) document.querySelector("#chat-toggle[aria-expanded=false]")?.click();
    input.value = text;
    input.dispatchEvent(new Event("input", { bubbles: true }));
    document.querySelector("#ns-send")?.click();
    return true;
  }

  static publisherFunded() {
    return AssistantMount.engine?.publisherFundedLLM === true;
  }

  static setStatus(text, tone = "") {
    const status = document.querySelector("#assistant-status");
    if (!status) return;
    status.textContent = text;
    status.dataset.tone = tone;
  }

  static greet() {
    const first = document.querySelector("#ns-msgs .ns-msg.bot");
    if (first && AssistantMount.options.greeting) first.textContent = AssistantMount.options.greeting;
  }

  /** Buttons under the greeting that fill the chat box with a sample question. */
  static addSuggestions() {
    const list = document.querySelector("[data-suggestions]");
    const input = document.querySelector("#ns-input");
    if (!list || !input) return;
    for (const button of list.querySelectorAll("button")) {
      button.addEventListener("click", () => {
        input.value = button.textContent.trim();
        input.dispatchEvent(new Event("input", { bubbles: true }));
        document.querySelector("#ns-send")?.click();
      });
    }
  }

  static async review(items) {
    const { dialogs } = AssistantMount.options;
    const pageOrigin = location.origin;
    if (items.length > 1) {
      for (const item of items) {
        if (item.origin === pageOrigin && Object.hasOwn(dialogs, item.action)) {
          throw new Error(`Nothing ran. "${dialogs[item.action].confirm}" needs its own confirmation, so ask for it on its own.`);
        }
      }
    }
    let confirmed;
    const own = items.length === 1 && items[0].origin === pageOrigin;
    if (own && Object.hasOwn(dialogs, items[0].action)) {
      const content = AssistantMount.dialogContent(items[0]);
      if (content.refusal) throw new Error(content.refusal);
      confirmed = await new Promise((resolve) => AssistantMount.openDialog(content, resolve));
    } else {
      confirmed = await AssistantMount.defaultReview(items);
    }
    AssistantMount.keepFocusInChat();
    return confirmed;
  }

  static async consent(info) {
    const answer = AssistantMount.defaultConsent(info);
    AssistantMount.focusConsentCard();
    const decision = await answer;
    AssistantMount.keepFocusInChat();
    return decision;
  }

  static focusConsentCard() {
    const cards = document.querySelectorAll("#ns-msgs .ns-consent");
    const card = cards[cards.length - 1];
    const title = card?.querySelector(".ns-consent-title");
    if (!title) return;
    card.setAttribute("role", "group");
    card.setAttribute("aria-label", title.textContent);
    // On a site with the style dock, the dock asks the question and takes focus instead.
    if (document.querySelector("#style-dock")) return;
    const active = document.activeElement;
    if (active && active !== document.body && !active.closest("#agent-app")) return;
    title.tabIndex = -1;
    title.focus();
  }

  static dialogContent(item) {
    let details = {};
    try {
      details = AssistantMount.options.reviewDetails(item.action, item.arguments) || {};
    } catch (error) {
      console.error("Could not add details to the confirmation dialog", error);
    }
    const { refusal, ...shown } = details;
    return {
      ...AssistantMount.options.dialogs[item.action],
      details: shown,
      refusal,
      exact: `${item.action} on ${item.origin} (${item.effect})\n${JSON.stringify(item.arguments, null, 2)}`,
    };
  }

  static openDialog(content, resolve) {
    const dialog = document.createElement("dialog");
    dialog.className = "assistant-review";
    dialog.setAttribute("aria-labelledby", "assistant-review-title");
    const heading = document.createElement("h2");
    heading.id = "assistant-review-title";
    heading.textContent = content.title;
    heading.tabIndex = -1;
    heading.autofocus = true;
    const sentence = document.createElement("p");
    sentence.textContent = content.sentence;
    dialog.append(heading, sentence);
    const exact = document.createElement("details");
    const exactLabel = document.createElement("summary");
    exactLabel.textContent = "Technical details";
    const exactText = document.createElement("pre");
    exactText.textContent = content.exact;
    exact.append(exactLabel, exactText);
    const entries = Object.entries(content.details);
    if (entries.length) {
      const list = document.createElement("dl");
      for (const [label, value] of entries) {
        const term = document.createElement("dt");
        term.textContent = label;
        const description = document.createElement("dd");
        description.textContent = String(value);
        list.append(term, description);
      }
      dialog.append(list);
    } else {
      exact.open = true;
    }
    const actions = document.createElement("div");
    actions.className = "assistant-review-actions";
    const confirmButton = document.createElement("button");
    confirmButton.className = "btn";
    confirmButton.textContent = content.confirm;
    confirmButton.addEventListener("click", () => dialog.close("confirm"));
    const declineButton = document.createElement("button");
    declineButton.className = "btn secondary assistant-decline";
    declineButton.textContent = content.decline;
    declineButton.addEventListener("click", () => dialog.close("decline"));
    actions.append(confirmButton, declineButton);
    dialog.addEventListener("close", () => { dialog.remove(); resolve(dialog.returnValue === "confirm"); });
    dialog.append(exact, actions);
    document.body.append(dialog);
    dialog.showModal();
  }

  static keepFocusInChat() {
    if (document.activeElement === document.body || document.activeElement === null) {
      document.querySelector("#ns-input")?.focus();
    }
  }
}

/** A small toast at the bottom of the page, announced politely. */
export function toast(text) {
  let el = document.querySelector(".toast");
  if (!el) {
    el = document.createElement("div");
    el.className = "toast";
    el.setAttribute("role", "status");
    document.body.append(el);
  }
  el.textContent = text;
  el.classList.add("show");
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => el.classList.remove("show"), 2400);
}
