// End-to-end spike check: a passport on one origin, a shop on another, the shop's agent
// asks the passport, the visitor approves in the passport's window, and the shop gets
// only the approved facts back.
//
// Needs: dev/fake-llm.mjs on :9000, the shop on http://127.0.0.1:8080 and the passport
// on http://localhost:8081 (see dev/README.md). Run: node dev/e2e-spike.mjs <outDir>
import { createRequire } from "node:module";
const { chromium } = createRequire(import.meta.url)("playwright");
import fs from "node:fs";
import path from "node:path";

const OUT = process.argv[2] || "./e2e-out";
const SHOP = "http://127.0.0.1:8080/";
const PASSPORT = "http://localhost:8081/";
const PASSPORT_NETWORK = "http://localhost:8081/agent_passport";
fs.mkdirSync(OUT, { recursive: true });

const results = [];
const check = (name, ok, detail = "") => {
  results.push({ name, ok: !!ok, detail });
  console.log(`${ok ? "PASS" : "FAIL"} ${name}${detail ? ` — ${detail}` : ""}`);
};

const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 1200, height: 1000 } });
const consoleLines = [];
context.on("page", (p) => p.on("console", (m) => consoleLines.push(`[${p.url()}] ${m.type()}: ${m.text()}`)));

try {
  // 1. The visitor fills in their passport on the passport's own origin.
  const pp = await context.newPage();
  await pp.goto(PASSPORT);
  await pp.click("#sample");
  await pp.click("#save");
  const saved = await pp.evaluate(() => localStorage.getItem("agent-passport-v1"));
  check("passport facts saved on the passport origin", saved && saved.includes("peanut"));

  // 2. The visitor opens the shop and links the passport.
  const shop = await context.newPage();
  await shop.goto(SHOP);
  await shop.waitForFunction(() => /connected/i.test(document.querySelector("#assistant-status")?.textContent || ""), null, { timeout: 20000 });
  await shop.fill("#passport-url", PASSPORT_NETWORK);
  await shop.click("#passport-connect-btn");
  await shop.waitForFunction(() => /connected|Could not/i.test(document.querySelector("#passport-status")?.textContent || ""), null, { timeout: 15000 });
  const linkStatus = await shop.textContent("#passport-status");
  check("shop links the passport in this browser", /Passport connected/.test(linkStatus), linkStatus);
  const shopStorage = await shop.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith("nsdeploy-link")));
  check("link stored only in the shop origin's localStorage", shopStorage.length === 1, shopStorage.join(", "));
  await shop.screenshot({ path: path.join(OUT, "1-shop-before.png"), fullPage: true });

  // 3. The visitor asks. Answer the consent card, then open the passport's window.
  await shop.fill("#ns-input", "What should I order tonight?");
  await shop.click("#ns-send");

  await shop.waitForSelector(".ns-consent [data-d=allow]", { timeout: 20000 });
  const cardText = await shop.textContent(".ns-consent");
  check("consent card names the passport before any contact", /visitor_passport|localhost:8081/.test(cardText), cardText.replace(/\s+/g, " ").slice(0, 160));
  await shop.screenshot({ path: path.join(OUT, "2-consent-card.png"), fullPage: true });
  await shop.click(".ns-consent [data-d=allow]");

  await shop.waitForSelector(".ns-action-window [data-d=open]", { timeout: 30000 });
  await shop.screenshot({ path: path.join(OUT, "3-open-passport-prompt.png"), fullPage: true });
  const [win] = await Promise.all([
    context.waitForEvent("page", { timeout: 15000 }),
    shop.click(".ns-action-window [data-d=open]"),
  ]);
  await win.waitForSelector("#share-btn", { timeout: 20000 });
  const winText = await win.textContent("main");
  check("passport window reads the saved facts (first-party storage)", /peanut/.test(winText), winText.replace(/\s+/g, " ").slice(0, 200));
  await win.screenshot({ path: path.join(OUT, "4-passport-window.png"), fullPage: true });
  // The visitor unticks the language: it should not reach the shop.
  const lang = await win.$("input[name=language]");
  if (lang && await lang.isChecked()) await lang.uncheck();
  await win.click("#share-btn");

  // 4. The shop's agent gets the approved facts and re-ranks the menu.
  await shop.waitForFunction(() => [...document.querySelectorAll(".ns-msg.bot")].some((m) => /From your passport|did not share/.test(m.textContent)), null, { timeout: 30000 });
  const answer = await shop.evaluate(() => [...document.querySelectorAll(".ns-msg.bot")].map((m) => m.textContent).filter((t) => /From your passport|did not share/.test(t)).pop());
  check("shop agent received the approved facts", /peanut/.test(answer) && /jain/.test(answer), answer.slice(0, 200));
  check("unticked fact (language) was not shared", !/Marathi/.test(answer));
  const greyed = await shop.$$eval(".dish.greyed", (els) => els.map((e) => e.textContent));
  check("menu re-ranked: clashing dishes greyed out", greyed.length >= 3, greyed.join(" | "));
  await shop.screenshot({ path: path.join(OUT, "5-shop-after.png"), fullPage: true });

  // 5. Privacy checks on what the shop's own web server saw.
  const shopLog = fs.readFileSync(process.env.TIFFIN_LOG || "/tmp/claude-0/pp/tiffin.jsonl", "utf8");
  check("shop web server never received the facts", !/peanut|jain|Marathi/i.test(shopLog));
  const disclosed = await pp.evaluate(() => JSON.parse(localStorage.getItem("agent-passport-v1")).log);
  check("passport logged the disclosure", disclosed?.[0]?.site === "127.0.0.1:8080", JSON.stringify(disclosed?.[0]));
} catch (error) {
  check("run finished", false, error.message);
  for (const p of context.pages()) await p.screenshot({ path: path.join(OUT, `error-${context.pages().indexOf(p)}.png`), fullPage: true }).catch(() => {});
} finally {
  fs.writeFileSync(path.join(OUT, "console.log"), consoleLines.join("\n"));
  fs.writeFileSync(path.join(OUT, "results.json"), JSON.stringify(results, null, 2));
  await browser.close();
  const failed = results.filter((r) => !r.ok).length;
  console.log(`\n${results.length - failed}/${results.length} checks passed`);
  process.exitCode = failed ? 1 : 0;
}
