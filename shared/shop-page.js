// Wires a demo shop page: assistant, border desk, proof panel, cart dialog and the
// "tailored to you" chips. Each shop's site.js passes its page object and words.
import { AssistantMount, toast } from "./assistant-mount.js";
import { PassportBar } from "./passport-bar.js";
import { ProofPanel } from "./proof-panel.js";
import { DEMO } from "./demo-config.js";

export async function startShop({ page, shop, officer, greeting, dialogs, reviewDetails, chips }) {
  DemoRibbon.show();
  ProofPanel.mount("#proof");
  Cart.wire(page);
  document.addEventListener("shop:preferences", (event) => {
    if (event.detail) {
      PassportBar.showTailored(chips(event.detail));
      toast("Re-ranked for what you shared");
    } else {
      PassportBar.clearTailored();
    }
  });
  const engine = await AssistantMount.start({ greeting, dialogs, reviewDetails });
  PassportBar.mount(engine, { shop, officer, onReset: () => page.clearPreferences() });
  return engine;
}

class DemoRibbon {
  static show() {
    const el = document.querySelector("#demo-ribbon");
    if (!el) return;
    const home = DEMO.passport.home;
    el.innerHTML = DEMO.scripted
      ? `A demo shop for <a href="${home}">Agent Passport</a>. Answers come from a scripted router, not a real AI model.`
      : `A demo shop for <a href="${home}">Agent Passport</a>. Nothing is charged or delivered.`;
    el.hidden = false;
  }
}

class Cart {
  static wire(page) {
    const dialog = document.querySelector("#cart-dialog");
    if (!dialog) return;
    document.querySelector("#cart-open")?.addEventListener("click", () => {
      document.querySelector("#cart-result").textContent = "";
      dialog.showModal();
    });
    dialog.querySelector("[data-close]")?.addEventListener("click", () => dialog.close());
    document.querySelector("#cart-order")?.addEventListener("click", () => {
      const result = page.placeOrder();
      document.querySelector("#cart-result").textContent = result.ok
        ? `Order ${result.order} placed: ${result.items}, ${result.total}. ${result.note}`
        : result.reason;
    });
    document.addEventListener("shop:order", (event) => toast(`Order ${event.detail.order} placed (demo)`));
  }
}
