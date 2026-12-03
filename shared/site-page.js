// Wires a demo site page: the assistant drawer, its toggle, the demo ribbon and the Uweb
// style dock. Each site's site.js passes its name and words.
import { AssistantMount } from "./assistant-mount.js";
import { StyleDock } from "./style-dock.js";
import { DEMO } from "./demo-config.js";

export async function startSite({ site, greeting, dialogs = {}, reviewDetails = () => ({}), dock = true }) {
  Ribbon.show();
  const drawer = document.querySelector("#assistant");
  const toggle = document.querySelector("#chat-toggle");
  const openChat = () => {
    drawer.setAttribute("data-open", "");
    toggle?.setAttribute("aria-expanded", "true");
  };
  const closeChat = () => {
    drawer.removeAttribute("data-open");
    toggle?.setAttribute("aria-expanded", "false");
    toggle?.focus();
  };
  toggle?.addEventListener("click", () => (drawer.hasAttribute("data-open") ? closeChat() : (openChat(), document.querySelector("#ns-input")?.focus())));
  drawer.querySelector("[data-close]")?.addEventListener("click", closeChat);
  document.addEventListener("keydown", (event) => { if (event.key === "Escape" && drawer.hasAttribute("data-open")) closeChat(); });
  const engine = await AssistantMount.start({ greeting, dialogs, reviewDetails });
  // The message list scrolls, so keyboard users need to be able to reach it.
  const msgs = document.querySelector("#ns-msgs");
  if (msgs && !msgs.hasAttribute("tabindex")) msgs.tabIndex = 0;
  if (dock) StyleDock.mount(engine, { site, openChat });
  return engine;
}

class Ribbon {
  static show() {
    const el = document.querySelector("#demo-ribbon");
    if (!el) return;
    const what = DEMO.self === "uweb" ? "The Uweb demo." : `A demo site for <a href="${DEMO.uweb.home}">Uweb</a>.`;
    el.innerHTML = `${what}${DEMO.scripted ? " Its assistant uses a scripted router, not a real AI model." : " Nothing is charged or delivered."}`;
    el.hidden = false;
  }
}
