// "Where did my data go?" Every request this tab has made, grouped by site, live. It
// reads the browser's own Resource Timing entries, so it shows what actually left the
// tab, not what the page claims. The passport's approval window is a separate tab on the
// passport's own site and is not listed here.
import { DEMO } from "./demo-config.js";

export class ProofPanel {
  static mount(selector = "#proof") {
    const root = document.querySelector(selector);
    if (!root || typeof PerformanceObserver === "undefined") return;
    ProofPanel.root = root;
    ProofPanel.hosts = new Map();
    root.innerHTML = `
      <h2 id="proof-title">Where your data went</h2>
      <p class="muted small">Every request this tab made, live from the browser's own network timing. Your passport's approval window runs on its own site, not in this tab.</p>
      <ul class="proof-list" id="proof-list" aria-live="polite"></ul>`;
    root.setAttribute("aria-labelledby", "proof-title");
    const observer = new PerformanceObserver((list) => ProofPanel.add(list.getEntries()));
    observer.observe({ type: "resource", buffered: true });
    ProofPanel.add(performance.getEntriesByType("navigation"));
  }

  static add(entries) {
    for (const entry of entries) {
      let url;
      try { url = new URL(entry.name); } catch { continue; }
      if (!/^https?:$/.test(url.protocol)) continue;
      const key = url.origin;
      const row = ProofPanel.hosts.get(key) || { origin: key, host: url.host, count: 0, files: new Set(), llm: 0 };
      row.count += 1;
      if (/\/chat\/completions$/.test(url.pathname)) row.llm += 1;
      else row.files.add(url.pathname.split("/").pop() || "/");
      ProofPanel.hosts.set(key, row);
    }
    ProofPanel.render();
  }

  static describe(row) {
    const passport = new URL(DEMO.passport.home).origin;
    if (row.llm) {
      return {
        tone: "warn",
        role: "AI model router",
        what: DEMO.scripted
          ? `${row.llm} chat request${row.llm === 1 ? "" : "s"} to the demo's scripted router. Your chat, including any facts you approved, goes here. With your own key it goes to your provider instead.`
          : `${row.llm} chat request${row.llm === 1 ? "" : "s"} to the AI provider you chose. Your chat, including any facts you approved, goes here.`,
      };
    }
    if (row.origin === location.origin) {
      return { tone: "ok", role: "This shop's server", what: `Served this page's files only (${row.count}). Your passport facts never reach it.` };
    }
    if (row.origin === passport) {
      return { tone: "ok", role: "Your passport's site", what: `Read its public rules (${[...row.files].filter((f) => /json|html|js$/.test(f)).slice(0, 3).join(", ")}…). Nothing about you was sent.` };
    }
    return { tone: "plain", role: "Other site", what: `${row.count} request${row.count === 1 ? "" : "s"}.` };
  }

  static render() {
    const list = ProofPanel.root.querySelector("#proof-list");
    const rows = [...ProofPanel.hosts.values()].sort((a, b) => (b.llm - a.llm) || a.host.localeCompare(b.host));
    list.replaceChildren(...rows.map((row) => {
      const info = ProofPanel.describe(row);
      const li = document.createElement("li");
      li.className = `proof-row ${info.tone}`;
      li.dataset.host = row.host;
      li.innerHTML = `<div class="proof-host"><code></code><span class="chip ${info.tone}"></span></div><p class="small"></p>`;
      li.querySelector("code").textContent = row.host;
      li.querySelector(".chip").textContent = info.role;
      li.querySelector("p").textContent = info.what;
      return li;
    }));
  }
}
