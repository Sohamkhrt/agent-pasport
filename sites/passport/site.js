// The passport page: a facts editor, the disclosure log, and the passport's own chat.
import { PassportStore, SAMPLE } from "./passport-store.js";

class Editor {
  static wire() {
    const area = document.querySelector("#facts");
    const status = document.querySelector("#save-status");
    area.value = JSON.stringify(PassportStore.facts(), null, 2);
    document.querySelector("#network-url").textContent = new URL("agent_passport", location.href).href;
    document.querySelector("#save").addEventListener("click", () => {
      try {
        PassportStore.saveFacts(JSON.parse(area.value || "{}"));
        status.textContent = "Saved on this device.";
      } catch (error) {
        status.textContent = `Not saved: ${error.message}`;
      }
    });
    document.querySelector("#sample").addEventListener("click", () => {
      area.value = JSON.stringify(SAMPLE, null, 2);
    });
    document.querySelector("#clear").addEventListener("click", () => {
      PassportStore.clear();
      area.value = "{}";
      Editor.renderLog();
      status.textContent = "Deleted.";
    });
    Editor.renderLog();
    window.addEventListener("storage", Editor.renderLog);
  }

  static renderLog() {
    const list = document.querySelector("#log");
    const log = PassportStore.read().log || [];
    list.replaceChildren(...log.map((entry) => {
      const li = document.createElement("li");
      li.textContent = `${entry.at}: ${entry.site} got ${entry.keys.length ? entry.keys.join(", ") : "nothing"}`;
      return li;
    }));
  }
}

async function startAssistant() {
  const status = document.querySelector("#assistant-status");
  const siteBase = new URL("./", import.meta.url).href;
  try {
    const { boot } = await import("./runtime/index.js");
    await boot("#agent-app", {
      originUrl: siteBase,
      sandboxWorkerUrl: new URL("runtime/sandbox-worker.js", siteBase).href,
    });
    status.textContent = "Assistant connected.";
  } catch (error) {
    status.textContent = "The assistant could not load. The editor still works.";
    console.error("Assistant startup failed", error);
  }
}

if (typeof window !== "undefined") {
  Editor.wire();
  await startAssistant();
}
