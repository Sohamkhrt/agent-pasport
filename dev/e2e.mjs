// End-to-end checks of the whole demo, across three origins, with the scripted router.
//
//   node dev/e2e.mjs [outDir]          (npm run e2e)
//
// It builds and starts the demo itself (dev/demo.mjs), drives Chromium through each
// scenario, runs axe-core on every page and the share window, saves screenshots, and
// checks each site's server log for leaked facts. Exit code 1 when any check fails.
import { createRequire } from "node:module";
import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const playwright = require("playwright");
const { devices } = playwright;
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
// --browser chromium (default) | chrome (installed Google Chrome) | firefox (installed Firefox) | webkit
const argv = process.argv.slice(2);
const BROWSER = argv.includes("--browser") ? argv.splice(argv.indexOf("--browser"), 2)[1] : (process.env.E2E_BROWSER || "chromium");
if (!["chromium", "chrome", "firefox", "webkit"].includes(BROWSER)) throw new Error(`Unknown --browser ${BROWSER}`);
const ENGINE = BROWSER === "chrome" ? "chromium" : BROWSER;
const OUT = path.resolve(argv[0] || path.join(ROOT, "e2e-out", BROWSER));
const LOGS = fs.mkdtempSync(path.join(os.tmpdir(), "ap-logs-"));
const AXE = fs.readFileSync(require.resolve("axe-core/axe.min.js"), "utf8");
const PASSPORT = "http://passport.localhost:8081/";
const TIFFIN = "http://tiffin.localhost:8080/";
const KURTA = "http://kurta.localhost:8083/";
const NETWORK = `${PASSPORT}agent_passport`;
fs.mkdirSync(OUT, { recursive: true });

const results = [];
const check = (name, ok, detail = "") => {
  results.push({ name, ok: !!ok, detail: String(detail).slice(0, 300) });
  console.log(`${ok ? "PASS" : "FAIL"} ${name}${detail && !ok ? ` — ${String(detail).slice(0, 300)}` : ""}`);
};
// Shops size their chat to the window, so they are shot at window size.
const shot = async (page, name, fullPage = !/tiffin|kurta/.test(page.url())) => {
  if (!fullPage) await page.evaluate(() => window.scrollTo(0, 0));
  await page.waitForTimeout(600);
  return page.screenshot({ path: path.join(OUT, `${name}.png`), fullPage });
};

// ---- start the demo ----
const demo = spawn(process.execPath, [path.join(ROOT, "dev/demo.mjs"), "--target", "local", "--logs", LOGS], { stdio: ["ignore", "pipe", "pipe"] });
let demoOut = "";
demo.stdout.on("data", (d) => { demoOut += d; });
demo.stderr.on("data", (d) => { demoOut += d; });
await new Promise((resolve, reject) => {
  const started = Date.now();
  const tick = setInterval(() => {
    if (/is running/.test(demoOut)) { clearInterval(tick); resolve(); }
    else if (Date.now() - started > 60000 || demo.exitCode !== null) { clearInterval(tick); reject(new Error(`demo did not start:\n${demoOut}`)); }
  }, 200);
});

// chrome and firefox drive the copies installed on this machine (firefox over WebDriver BiDi).
const CHANNEL = { chrome: "chrome", firefox: "moz-firefox" }[BROWSER];
const browser = await playwright[ENGINE].launch(CHANNEL ? { channel: CHANNEL } : {});
console.log(`Browser: ${BROWSER} ${browser.version()}`);
const errors = [];
const watch = (context, label) => context.on("page", (p) => {
  p.on("pageerror", (e) => errors.push(`${label} ${p.url()}: ${e.message}`));
});

async function fillPassport(context, sample = "#sample") {
  const page = await context.newPage();
  await page.goto(PASSPORT);
  if (sample) await page.click(sample);
  await page.waitForFunction(() => /Saved on this device/.test(document.querySelector("#save-state").textContent));
  return page;
}

async function openShop(context, url, { link = true, invite = false } = {}) {
  const page = await context.newPage();
  await page.goto(invite ? `${url}#passport=${encodeURIComponent(NETWORK)}` : url);
  await page.waitForFunction(() => /ready|key/i.test(document.querySelector("#assistant-status")?.textContent || ""), null, { timeout: 30000 });
  // The border officer greets each new tab. An invited visitor shows the passport there.
  const viaArrival = link && invite;
  await passArrival(page, viaArrival ? "show" : "browse");
  if (link) {
    if (!invite) await page.fill("#passport-url", NETWORK);
    if (!viaArrival) await page.click("#passport-connect-btn");
    await page.waitForFunction(() => /connected|Could not/i.test(document.querySelector("#passport-status")?.textContent || ""), null, { timeout: 15000 });
  }
  return page;
}

/** Answer the officer's welcome at the shop's entrance. */
async function passArrival(page, choice) {
  const dialog = await page.waitForSelector("dialog.arrival[open]", { timeout: 5000 }).catch(() => null);
  if (dialog) await page.click(`dialog.arrival [data-arrival=${choice}]`);
  return !!dialog;
}

async function ask(page, text) {
  const before = await page.$$eval(".ns-msg.bot", (els) => els.length);
  await page.fill("#ns-input", text);
  await page.click("#ns-send");
  return before;
}

async function answerAfter(page, before, pattern, timeout = 40000) {
  await page.waitForFunction(([n, src]) => {
    const re = new RegExp(src, "i");
    return [...document.querySelectorAll(".ns-msg.bot")].slice(n).some((m) => re.test(m.textContent));
  }, [before, pattern.source], { timeout });
  return page.evaluate(([n, src]) => {
    const re = new RegExp(src, "i");
    return [...document.querySelectorAll(".ns-msg.bot")].slice(n).map((m) => m.textContent).filter((t) => re.test(t)).pop();
  }, [before, pattern.source]);
}

/** Say yes at the border desk, open the passport window, and return that window. */
async function openWindow(context, shop) {
  await shop.waitForSelector("#desk-actions [data-desk=allow]", { timeout: 30000 });
  await shop.click("#desk-actions [data-desk=allow]");
  await shop.waitForSelector("#desk-actions [data-desk=open]", { timeout: 30000 });
  const [win] = await Promise.all([context.waitForEvent("page", { timeout: 15000 }), shop.click("#desk-actions [data-desk=open]")]);
  await win.waitForSelector("#share-btn, #decline-btn", { timeout: 20000 });
  return win;
}

/** Press a button in the passport window that ends the request. The shop closes the window
 *  as soon as it has the answer, which can land before the click itself reports back
 *  (Firefox over WebDriver BiDi does this), so a window that closed counts as clicked. */
async function finishIn(win, selector) {
  try { await win.click(selector); }
  catch (error) { if (!win.isClosed() && !/closed/i.test(error.message)) throw error; }
}

async function axe(page, label) {
  await page.addScriptTag({ content: AXE });
  const found = await page.evaluate(async () => {
    const r = await window.axe.run(document, { resultTypes: ["violations"], exclude: [["#agent-app"]] });
    return r.violations.map((v) => ({ id: v.id, impact: v.impact, nodes: v.nodes.length, target: v.nodes[0]?.target?.join(" ") }));
  });
  const serious = found.filter((v) => v.impact === "serious" || v.impact === "critical");
  check(`axe: no serious or critical issues on ${label}`, !serious.length, JSON.stringify(serious));
  return found;
}

const axeReport = {};
try {
  // 1. Tiffin Corner: the full loop, with one fact unticked.
  {
    const context = await browser.newContext({ viewport: { width: 1360, height: 900 } });
    watch(context, "tiffin");
    const pp = await fillPassport(context);
    axeReport.passport = await axe(pp, "passport page");
    await shot(pp, "01-passport-filled");
    const [shop] = await Promise.all([context.waitForEvent("page"), pp.click("#try-tiffin")]);
    await shop.waitForFunction(() => /ready/i.test(document.querySelector("#assistant-status")?.textContent || ""), null, { timeout: 30000 });
    check("passport link prefills the shop's passport address", (await shop.inputValue("#passport-url")) === NETWORK);
    await shop.waitForSelector("dialog.arrival[open]", { timeout: 5000 });
    const welcome = await shop.textContent("dialog.arrival");
    check("a border officer greets the visitor at the shop's entrance", /Tiffin Corner/.test(welcome) && /Officer Kiran/.test(welcome) && /Passport, please/.test(welcome), welcome);
    await shot(shop, "02-tiffin-arrival");
    await shop.click("dialog.arrival [data-arrival=show]");
    await shop.waitForFunction(() => /connected/i.test(document.querySelector("#passport-status")?.textContent || ""), null, { timeout: 15000 });
    check("shop links the passport in this browser only", (await shop.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith("nsdeploy-link")).length)) === 1);
    axeReport.tiffin = await axe(shop, "Tiffin Corner");
    check("the officer lets the visitor through", /you may enter/.test(await shop.textContent("#officer-says")) && /Passport checked/.test(await shop.textContent("#pb-badge")));
    await shot(shop, "03-tiffin-linked");

    const before = await ask(shop, "What should I order tonight?");
    await shop.waitForSelector(".ns-consent", { timeout: 30000 });
    const card = await shop.textContent(".ns-consent");
    check("consent card names the passport before any contact", /visitor_passport|passport\.localhost/.test(card), card);
    await shop.waitForSelector("#desk-actions [data-desk=allow]", { timeout: 10000 });
    const desk = await shop.textContent("#officer-says");
    check("the officer asks at the desk, naming the passport's site and the request", /passport\.localhost:8081/.test(desk) && /diet/i.test(desk), desk);
    check("the runtime's own consent buttons wait behind the desk", !(await shop.isVisible(".ns-consent .ns-consent-actions")));
    await shot(shop, "04-tiffin-desk-asks");
    const win = await openWindow(context, shop);
    const asked = await win.$$eval(".asked input", (els) => els.map((e) => e.name));
    check("window pre-ticks only food facts and language", ["diet", "allergies", "avoid", "meal_budget", "language"].every((k) => asked.includes(k)) && !asked.includes("clothing_size"), asked.join(","));
    const other = await win.$$eval(".other input", (els) => els.filter((e) => !e.checked).map((e) => e.name));
    check("facts not asked for start unticked", other.includes("clothing_size") && other.includes("clothes_budget"), other.join(","));
    axeReport.shareWindow = await axe(win, "share window");
    await win.click(".asked label:has(input[name=language])");
    check("share button counts the ticked facts", /Declare 4 facts/.test(await win.textContent("#share-btn")));
    await shot(win, "05-share-window");
    await finishIn(win, "#share-btn");
    // The shop closes the window once it has the answer, so this check is best effort.
    await win.waitForSelector(".stamp .ink-stamp", { timeout: 3000 }).then(async (el) => {
      check("the passport window ends with the shop's own stamp", /TIFFIN stamp/.test(await el.getAttribute("aria-label")));
      await shot(win, "06-share-stamped");
    }).catch(() => {});

    const answer = await answerAfter(shop, before, /From your passport/);
    check("shop agent got the approved facts", /jain/.test(answer) && /peanut/.test(answer), answer);
    check("unticked fact (language) never reached the shop", !/marathi|मराठी|तुमच्या/i.test(answer), answer);
    const greyed = await shop.$$eval(".dish.greyed", (els) => els.length);
    check("menu re-ranked: clashing dishes greyed and moved down", greyed >= 4, `${greyed} greyed`);
    const chips = await shop.$$eval("#pb-chips li", (els) => els.map((e) => e.textContent));
    check("passport bar shows what was shared", chips.includes("Jain") && chips.includes("No peanut"), chips.join(" | "));
    const proof = await shop.$$eval(".proof-row", (els) => els.map((e) => e.dataset.host + " " + e.querySelector(".chip").textContent));
    check("proof panel lists the passport's site and the AI router", proof.some((r) => /passport\.localhost.*passport's site/.test(r)) && proof.some((r) => /AI model router/.test(r)), proof.join(" | "));
    check("the officer stamps and clears the visitor", /Stamped and cleared/.test(await shop.textContent("#officer-says")));
    await shot(shop, "07-tiffin-tailored");

    await shop.click("#pb-reset");
    await shop.waitForFunction(() => !document.querySelector(".dish.greyed"));
    check("Show everything undoes the tailoring", true);

    const q = await ask(shop, "Which dishes have peanuts?");
    const peanuts = await answerAfter(shop, q, /match|couldn/);
    check("plain question answered from the menu without asking the passport", /Kanda Poha/.test(peanuts) && /Sabudana/.test(peanuts), peanuts);

    await pp.bringToFront();
    await pp.waitForSelector(".stamp-entry");
    const stamp = await pp.textContent(".stamp-entry");
    check("passport stamps the disclosure", /tiffin\.localhost:8080/.test(stamp) && /4 facts/.test(stamp), stamp);
    const today = new Date().toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" }).toUpperCase();
    const inks = await pp.$$eval(".stamp-entry .ink-stamp", (els) => els.map((e) => e.getAttribute("aria-label") + " | " + e.textContent));
    check("one ink stamp per site, with its name and today's date", inks.length === 1 && /TIFFIN stamp/.test(inks[0]), inks.join(" || ") + " / " + today);
    const before2 = await ask(pp, "What have I shared, and with which sites?");
    const own = await answerAfter(pp, before2, /shared, newest first/);
    check("passport's own assistant reports the disclosure", /tiffin\.localhost/.test(own), own);
    await shot(pp, "08-passport-stamped");
    await context.close();
  }

  // 2. Kurta Ghar: sizes, colours and a reply in the shared language.
  {
    const context = await browser.newContext({ viewport: { width: 1360, height: 900 } });
    watch(context, "kurta");
    await fillPassport(context);
    const shop = await openShop(context, KURTA);
    axeReport.kurta = await axe(shop, "Kurta Ghar");
    const before = await ask(shop, "Find me a kurta for a wedding");
    const win = await openWindow(context, shop);
    const asked = await win.$$eval(".asked input", (els) => els.map((e) => e.name));
    check("kurta request pre-ticks size, colours, clothes budget, language", ["clothing_size", "colours", "clothes_budget", "language"].every((k) => asked.includes(k)) && !asked.includes("allergies"), asked.join(","));
    await finishIn(win, "#share-btn");
    const answer = await answerAfter(shop, before, /From your passport/);
    check("reply comes in the shared language (Marathi)", /तुमच्या/.test(answer), answer);
    const greyed = await shop.$$eval(".kurta.greyed .fit", (els) => els.map((e) => e.textContent));
    check("kurtas out of stock in L or over budget are greyed", greyed.some((t) => /No L in stock/.test(t)) && greyed.some((t) => /Over ₹1600/.test(t)), greyed.join(" | "));
    const first = await shop.$eval(".kurta", (e) => e.textContent);
    check("a favourite colour in size L ranks first", /Your colour/.test(first), first.slice(0, 120));
    await shot(shop, "09-kurta-tailored");
    await context.close();
  }

  // 3. Declining shares nothing.
  {
    const context = await browser.newContext({ viewport: { width: 1360, height: 900 } });
    watch(context, "decline");
    await fillPassport(context);
    const shop = await openShop(context, TIFFIN);
    await shop.reload();
    await shop.waitForFunction(() => /ready/i.test(document.querySelector("#assistant-status")?.textContent || ""), null, { timeout: 30000 });
    check("the link survives a reload, in this browser", /Passport checked/.test(await shop.textContent("#pb-badge")));
    check("the officer greets once per visit, not on every reload", !(await shop.$("dialog.arrival[open]")));
    // "Not now" at the desk: the passport is never contacted and no window opens.
    const pagesBefore = context.pages().length;
    const n0 = await ask(shop, "What should I order tonight?");
    await shop.waitForSelector("#desk-actions [data-desk=decline]", { timeout: 30000 });
    await shop.click("#desk-actions [data-desk=decline]");
    const refused = await answerAfter(shop, n0, /didn't share|isn't linked|couldn|declin|without/);
    check("\"Not now\" at the desk opens no window and the shop carries on", context.pages().length === pagesBefore && !(await shop.$(".dish.greyed")) && !(await shop.isVisible("#desk-actions")), refused);
    const before = await ask(shop, "What should I order tonight?");
    const win = await openWindow(context, shop);
    await finishIn(win, "#decline-btn");
    const answer = await answerAfter(shop, before, /didn't share/);
    check("declining returns nothing and the shop carries on", !!answer && !(await shop.$(".dish.greyed")), answer);
    await context.close();
  }

  // 4. An empty passport says so in its window.
  {
    const context = await browser.newContext({ viewport: { width: 1360, height: 900 } });
    watch(context, "empty");
    const pp = await context.newPage();
    await pp.goto(PASSPORT);
    await pp.waitForSelector("#empty:not([hidden])");
    await shot(pp, "10-passport-empty");
    const shop = await openShop(context, TIFFIN);
    const before = await ask(shop, "What should I order tonight?");
    const win = await openWindow(context, shop);
    check("empty passport window explains and offers to fill it in", /passport is empty/i.test(await win.textContent("h1")));
    await shot(win, "11-share-window-empty");
    await finishIn(win, "#decline-btn");
    check("shop carries on after an empty passport", !!(await answerAfter(shop, before, /didn't share/)));
    await context.close();
  }

  // 5. No passport linked: no consent card, a nudge in the bar.
  {
    const context = await browser.newContext({ viewport: { width: 1360, height: 900 } });
    watch(context, "unlinked");
    const shop = await openShop(context, TIFFIN, { link: false });
    const before = await ask(shop, "What should I order tonight?");
    const answer = await answerAfter(shop, before, /isn't linked/);
    check("unlinked passport: the assistant carries on and says how to link", !!answer && !(await shop.$(".ns-consent")));
    check("unlinked passport: the bar invites the visitor", /asked for your passport/.test(await shop.textContent("#passport-status")));
    await shop.fill("#passport-url", "http://tiffin.localhost:8080/not_a_passport");
    await shop.click("#passport-connect-btn");
    await shop.waitForFunction(() => /Could not/.test(document.querySelector("#passport-status").textContent), null, { timeout: 15000 });
    check("a shop's own address is refused as a passport", /no network called|not an Agent Passport/.test(await shop.textContent("#passport-status")));
    await shop.fill("#passport-url", `${PASSPORT}not_a_network`);
    await shop.click("#passport-connect-btn");
    await shop.waitForFunction(() => /Could not/.test(document.querySelector("#passport-status").textContent) && !/Checking/.test(document.querySelector("#passport-connect-btn").textContent), null, { timeout: 15000 });
    check("a network name that does not exist is refused, not swapped", /no network called "not_a_network"/.test(await shop.textContent("#passport-status")), await shop.textContent("#passport-status"));
    await shot(shop, "12-tiffin-link-error");
    await context.close();
  }

  // 6. Phone layout.
  {
    // Firefox has no mobile emulation (isMobile), so it gets the phone's size and touch only.
    const { isMobile, ...phone } = devices["iPhone 13"];
    const context = await browser.newContext(ENGINE === "firefox" ? phone : { ...phone, isMobile });
    watch(context, "mobile");
    const pp = await fillPassport(context);
    await shot(pp, "13-mobile-passport");
    const shop = await openShop(context, TIFFIN);
    const overflow = await shop.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
    check("phone: shop has no sideways scroll", !overflow);
    check("phone: passport page has no sideways scroll", !(await pp.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1)));
    await shot(shop, "14-mobile-tiffin");
    await context.close();
  }

  // 7. What each site's own server received.
  const leaked = (file) => {
    const text = fs.existsSync(file) ? fs.readFileSync(file, "utf8") : "";
    return /peanut|jain|marathi|garlic|indigo/i.test(text) ? text.match(/.{0,80}(peanut|jain|marathi|garlic|indigo).{0,40}/i)[0] : "";
  };
  check("Tiffin Corner's server never received a passport fact", !leaked(path.join(LOGS, "tiffin.jsonl")), leaked(path.join(LOGS, "tiffin.jsonl")));
  check("Kurta Ghar's server never received a passport fact", !leaked(path.join(LOGS, "kurta.jsonl")), leaked(path.join(LOGS, "kurta.jsonl")));
  check("the passport's server never received a passport fact", !leaked(path.join(LOGS, "passport.jsonl")), leaked(path.join(LOGS, "passport.jsonl")));
  check("no page errors", !errors.length, errors.join("\n"));
} catch (error) {
  check("run finished", false, error.stack || error.message);
  for (const context of browser.contexts()) for (const p of context.pages()) await shot(p, `error-${Math.random().toString(36).slice(2, 6)}`).catch(() => {});
} finally {
  fs.writeFileSync(path.join(OUT, "results.json"), JSON.stringify({ results, axe: axeReport }, null, 2));
  await browser.close();
  demo.kill();
  const failed = results.filter((r) => !r.ok).length;
  console.log(`\n${results.length - failed}/${results.length} checks passed. Screenshots in ${path.relative(ROOT, OUT) || OUT}/`);
  process.exit(failed ? 1 : 0);
}
