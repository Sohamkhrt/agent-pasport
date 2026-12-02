// Mounts the assistant and the "Connect passport" control. Spike version: the full
// dialog and consent handling from the agentify-website template comes in week 3.

const SLOT = "visitor_passport";

export class AssistantMount {
  static engine = null;

  static async start() {
    const status = document.querySelector("#assistant-status");
    const siteBase = new URL("./", import.meta.url).href;
    try {
      const { boot } = await import("./runtime/index.js");
      const booted = await boot("#agent-app", {
        originUrl: siteBase,
        sandboxWorkerUrl: new URL("runtime/sandbox-worker.js", siteBase).href,
      });
      AssistantMount.engine = booted.engine;
      status.textContent = "Assistant connected to this page.";
      PassportLink.wire(booted.engine);
      return booted.engine;
    } catch (error) {
      status.textContent = "The assistant could not load. You can still use the page directly.";
      console.error("Assistant startup failed", error);
      return null;
    }
  }
}

/**
 * Binds the network's visitor_passport link slot to the visitor's own passport, in this
 * browser only. This is the spec's caller-owned binding (§3.3): it is stored in this
 * origin's localStorage, the published links.json is never changed, and the runtime
 * adds the passport's origin to this tab's allowed peers. The runtime still shows its
 * consent card before it contacts the passport.
 */
export class PassportLink {
  static wire(engine) {
    const input = document.querySelector("#passport-url");
    const button = document.querySelector("#passport-connect-btn");
    const status = document.querySelector("#passport-status");
    const top = engine.top;
    const current = engine._storedLink(top.base, top.network.name, SLOT);
    if (current) {
      input.value = current;
      status.textContent = "Passport connected.";
    }
    button.addEventListener("click", async () => {
      try {
        // The runtime's own resolver: it checks the URL, fetches the passport's public
        // manifest, picks the exact network, allows its origin and stores the link.
        engine.top.network.links[SLOT] = "";
        localStorage.removeItem(engine._linkKey(top.base, top.network.name, SLOT));
        const previous = engine.onLinkRequired;
        engine.onLinkRequired = async () => input.value.trim();
        try {
          await engine.resolveLink(SLOT, top.network, top.base, null);
        } finally {
          engine.onLinkRequired = previous;
        }
        status.textContent = "Passport connected.";
      } catch (error) {
        status.textContent = `Could not connect: ${error.message}`;
      }
    });
  }
}

if (typeof window !== "undefined") {
  await AssistantMount.start();
}
