// End-to-end checks of the Uweb demo across two origins, with the scripted router.
//
//   node dev/e2e.mjs [outDir] [--browser chromium|chrome|firefox|webkit]   (npm run e2e)
//
// It builds and starts the demo itself (dev/demo.mjs), drives a browser through each
// scenario, runs axe-core on every page and the lend window, saves screenshots, and checks
// Bazaar Lane's server log for the visitor's own words. Exit code 1 when any check fails.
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
const argv = process.argv.slice(2);
const BROWSER = argv.includes("--browser") ? argv.splice(argv.indexOf("--browser"), 2)[1] : (process.env.E2E_BROWSER || "chromium");
if (!["chromium", "chrome", "firefox", "webkit"].includes(BROWSER)) throw new Error(`Unknown --browser ${BROWSER}`);
const ENGINE = BROWSER === "chrome" ? "chromium" : BROWSER;
const OUT = path.resolve(argv[0] || path.join(ROOT, "e2e-out", BROWSER));
const LOGS = fs.mkdtempSync(path.join(os.tmpdir(), "uweb-logs-"));
const AXE = fs.readFileSync(require.resolve("axe-core/axe.min.js"), "utf8");
const UWEB = "http://uweb.localhost:8081/";
const BAZAAR = "http://bazaar.localhost:8080/";
const HUDDLE = "http://huddle.localhost:8082/";
const LOOP = "http://loopradio.localhost:8083/";
const WORDS = "dark, cosy, like a 90s game";
fs.mkdirSync(OUT, { recursive: true });

const results = [];
const check = (name, ok, detail = "") => {
  results.push({ name, ok: !!ok, detail: String(detail).slice(0, 300) });
  console.log(`${ok ? "PASS" : "FAIL"} ${name}${detail && !ok ? ` — ${String(detail).slice(0, 300)}` : ""}`);
};
const shot = async (page, name, fullPage = false) => {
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
// E2E_EXECUTABLE points at a browser binary when the pinned Playwright has none downloaded.
const browser = await playwright[ENGINE].launch(CHANNEL ? { channel: CHANNEL } : process.env.E2E_EXECUTABLE ? { executablePath: process.env.E2E_EXECUTABLE } : {});
console.log(`Browser: ${BROWSER} ${browser.version()}`);
const errors = [];
const watch = (context, label) => context.on("page", (p) => {
  p.on("pageerror", (e) => errors.push(`${label} ${p.url()}: ${e.message}`));
});

async function makeStyle(context, words = WORDS) {
  const page = await context.newPage();
  await page.goto(UWEB);
  await page.fill("#words", words);
  await page.click("#make");
  await page.waitForFunction(() => document.querySelector("#style-name").textContent !== "No style yet");
  return page;
}

async function openShop(context, url = BAZAAR) {
  const page = await context.newPage();
  await page.goto(url);
  await ready(page);
  return page;
}

async function ready(page) {
  await page.waitForFunction(() => /ready|key/i.test(document.querySelector("#assistant-status")?.textContent || ""), null, { timeout: 30000 });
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

/** Answer the corner panel's consent (if it asks) and open the Uweb window. */
async function openLend(context, shop) {
  await shop.waitForSelector('[data-dock="allow"], [data-dock="open"]', { timeout: 30000 });
  if (await shop.$('[data-dock="allow"]')) {
    await shop.click('[data-dock="allow"]');
    await shop.waitForSelector('[data-dock="open"]', { timeout: 30000 });
  }
  const [win] = await Promise.all([context.waitForEvent("page", { timeout: 15000 }), shop.click('[data-dock="open"]')]);
  await win.waitForSelector("#lend-btn, #decline-btn", { timeout: 20000 });
  return win;
}

/** Press a button that ends the request. The shop may close the window before the click
 *  reports back, so a window that closed counts as clicked. */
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

const attr = (page, name) => page.evaluate((n) => document.documentElement.getAttribute(n), name);
const shown = (page, sel) => page.evaluate((s) => { const el = document.querySelector(s); return !!el && getComputedStyle(el).display !== "none" && el.getBoundingClientRect().height > 0; }, sel);
const axeReport = {};

try {
  // 1. Each site's own look, before any style exists.
  {
    const context = await browser.newContext({ viewport: { width: 1360, height: 900 } });
    watch(context, "own");
    const shop = await openShop(context);
    check("Bazaar Lane starts in its own look", (await attr(shop, "data-osp")) !== "on");
    check("Bazaar Lane publishes its style contract in the agent manifest", await shop.evaluate(async () => !!(await (await fetch("/agent-manifest.json")).json()).open_style?.contract?.regions));
    await shot(shop, "01-bazaar-own");
    axeReport.bazaar = await axe(shop, "Bazaar Lane");
    const uw = await context.newPage();
    await uw.goto(UWEB);
    await shot(uw, "02-uweb-empty");
    axeReport.uweb = await axe(uw, "Uweb (no style)");
    // Asking before any style exists ends politely.
    await shop.bringToFront();
    await shop.click('[data-dock="wear"]');
    const win = await openLend(context, shop);
    check("lend window says no style exists yet", /haven't made a style/i.test(await win.textContent("h1")));
    await finishIn(win, "#decline-btn");
    await shop.waitForFunction(() => /didn't lend|chose not/i.test(document.querySelector("#ns-msgs")?.textContent || ""), null, { timeout: 30000 });
    check("shop stays in its own look when nothing is lent", (await attr(shop, "data-osp")) !== "on");
    await context.close();
  }

  // 2. Make a style, wear it on Bazaar Lane, look at the report, take it off.
  {
    const context = await browser.newContext({ viewport: { width: 1360, height: 900 } });
    watch(context, "wear");
    const uw = await makeStyle(context);
    check("Uweb turns plain words into a named style", /Night arcade/.test(await uw.textContent("#style-name")), await uw.textContent("#style-name"));
    check("Uweb says how it read the words", (await uw.$$("#understood li")).length >= 2);
    check("the studio wears the new style itself", (await attr(uw, "data-osp-display")) === "pixel");
    check("the Huddle preview hides its reactions, as the real call does", (await uw.getAttribute('[data-mini="call"] [data-osp-region="reactions"]', "data-osp-op")) === "hide");
    check("the wall previews the three demo sites", (await uw.$$("#wall [data-mini]")).length === 3 && /Huddle/.test(await uw.textContent("#wall")), (await uw.$$("#wall [data-mini]")).length);
    await shot(uw, "03-uweb-arcade");
    await shot(uw, "03b-uweb-arcade-full", true);
    axeReport.uwebStyled = await axe(uw, "Uweb (Night arcade)");

    const shop = await openShop(context);
    await shop.click('[data-dock="wear"]');
    const win = await openLend(context, shop);
    check("lend window names the style and the site", /Night arcade/.test(await win.textContent("h1")) && /Bazaar Lane/.test(await win.textContent(".lend-eyebrow")));
    check("lend window previews what the site will change", (await win.$$(".lend-granted li")).length >= 3);
    await shot(win, "04-lend-window", true);
    axeReport.lendWindow = await axe(win, "lend window");
    await finishIn(win, "#lend-btn");
    await shop.waitForFunction(() => document.documentElement.getAttribute("data-osp") === "on", null, { timeout: 30000 });
    const said = await answerAfter(shop, 0, /now wearing/);
    check("Bazaar's assistant says what it changed", /Night arcade/.test(said) && /shelf/i.test(said), said);
    check("Bazaar repaints with pixel headings", (await attr(shop, "data-osp-display")) === "pixel");
    check("Bazaar keeps its body text readable (no pixel body)", (await attr(shop, "data-osp-body")) !== "pixel");
    check("Bazaar picks the shelf layout for a playful style", (await attr(shop, "data-v-catalogue")) === "shelf");
    check("Pay button wears the visitor's accent", (await attr(shop, "data-c-pay")) === "accent");
    check("prices stay on screen", await shown(shop, ".item-price"));
    await shot(shop, "05-bazaar-arcade");
    axeReport.bazaarStyled = await axe(shop, "Bazaar Lane (Night arcade)");

    // The style survives a reload, painted before first paint.
    await shop.reload();
    check("the worn style survives a reload", (await attr(shop, "data-osp")) === "on");
    await ready(shop);
    await shop.click('[data-dock="off"]');
    await shop.waitForFunction(() => document.documentElement.getAttribute("data-osp") !== "on");
    check("Take it off returns the shop's own look", true);
    await shop.reload();
    check("taking it off sticks after a reload", (await attr(shop, "data-osp")) !== "on");

    // Not this time: nothing changes.
    await ready(shop);
    await shop.click('[data-dock="wear"]');
    const again = await openLend(context, shop);
    await finishIn(again, "#decline-btn");
    await answerAfter(shop, 0, /didn't lend|chose not/);
    check("declining leaves the shop's own look", (await attr(shop, "data-osp")) !== "on");

    // Uweb remembers who wore it, and its own assistant can answer and tweak.
    await uw.bringToFront();
    await uw.reload();
    await uw.waitForFunction(() => document.querySelectorAll("#lent-log li").length >= 2, null, { timeout: 10000 });
    check("Uweb logs each lend and each decline", /Bazaar Lane/.test(await uw.textContent("#lent-log")));
    await uw.click("#chat-toggle");
    await ready(uw);
    let n = await ask(uw, "Which sites have worn my style?");
    const log = await answerAfter(uw, n, /Bazaar Lane/);
    check("Uweb's assistant reports where the style was worn", /wore/.test(log), log);
    n = await ask(uw, "make it calmer");
    const tweak = await answerAfter(uw, n, /Your style is now/);
    check("Uweb's assistant tweaks the style from plain words", /Night arcade \(/.test(tweak), tweak);
    check("the tweak shows in the studio", /\(/.test(await uw.textContent("#style-name")));
    await shot(uw, "06-uweb-tweaked");
    await context.close();
  }

  // 3. A calm visit: extra words ask to hide the noise; the shop says what it keeps and why.
  {
    const context = await browser.newContext({ viewport: { width: 1360, height: 900 } });
    watch(context, "calm");
    await makeStyle(context);
    const shop = await openShop(context);
    await shop.click('[data-dock="wear"]');
    await finishIn(await openLend(context, shop), "#lend-btn");
    await answerAfter(shop, 0, /now wearing/);
    // A fresh window would ask the corner panel; here the chat asks again with extra words.
    if ((await shop.getAttribute("#chat-toggle", "aria-expanded")) !== "true") await shop.click("#chat-toggle");
    const n = await ask(shop, "Wear my style but calm, I'm tired");
    const win = await openLend(context, shop);
    check("lend window shows the visit-only tweak", await win.isVisible(".lend-tweak"));
    check("lend window lists what the site will keep", await win.isVisible(".lend-refused-wrap"));
    await shot(win, "07-lend-window-calm", true);
    await finishIn(win, "#lend-btn");
    const said = await answerAfter(shop, n, /now wearing/);
    check("the shop explains each refusal", /said no because/.test(said), said);
    check("distractions are hidden", !(await shown(shop, '[data-osp-region="ticker"]')) && !(await shown(shop, '[data-osp-region="promo"]')));
    check("the shop's name stays (slim header instead)", (await shown(shop, '[data-osp-region="brand"]')) && (await attr(shop, "data-v-header")) === "slim");
    check("the category bar folds instead of hiding", await shown(shop, '[data-osp-region="categories"]'));
    await shot(shop, "08-bazaar-calm");
    await context.close();
  }

  // 4. The same style on a video call and a music player: each site makes its own choices.
  {
    const context = await browser.newContext({ viewport: { width: 1360, height: 900 } });
    watch(context, "sites");
    const uw = await makeStyle(context);
    check("Uweb lists all three sites to wear it on", (await uw.$$("#sites li")).length === 3, (await uw.$$("#sites li")).length);
    for (const [url, label, n] of [[HUDDLE, "Huddle", 11], [LOOP, "Loop Radio", 13]]) {
      const slug = label.replace(" ", "-").toLowerCase();
      const page = await openShop(context, url);
      await shot(page, `${n}-${slug}-own`);
      axeReport[label] = await axe(page, `${label} (own look)`);
      await page.click('[data-dock="wear"]');
      await finishIn(await openLend(context, page), "#lend-btn");
      await page.waitForFunction(() => document.documentElement.getAttribute("data-osp") === "on", null, { timeout: 30000 });
      const said = await answerAfter(page, 0, /now wearing/);
      check(`${label} says what it changed`, /Night arcade/.test(said), said);
      if (label === "Huddle") {
        check("Huddle picks the photo-strip tiles for a playful style", (await attr(page, "data-v-tiles")) === "strip");
        check("on a call, Uweb's call rule hides the floating reactions and side chat", !(await shown(page, '[data-osp-region="reactions"]')) && !(await shown(page, '[data-osp-region="sidechat"]')));
        check("Huddle keeps the recording light, and says why", (await shown(page, '[data-osp-region="recording"]')) && /recorded/.test(said), said);
        check("Huddle keeps Leave red, and says why", (await attr(page, "data-c-leave")) !== "accent" && /Leave stays red/.test(said));
        check("Huddle names stay readable on the strip", await shown(page, ".tile .tag-name"));
      } else {
        check("Loop Radio picks the vinyl player for a retro style", (await attr(page, "data-v-player")) === "vinyl");
        check("Loop Radio's Play button wears the accent", (await attr(page, "data-c-play")) === "accent");
        check("artist credits stay on screen", await shown(page, '[data-osp-region="credits"]'));
      }
      check(`${label} has no sideways scroll`, !(await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1)));
      await shot(page, `${n + 1}-${slug}-arcade`);
      axeReport[`${label}Styled`] = await axe(page, `${label} (Night arcade)`);
    }
    // Calm on Loop Radio: the upsell goes, the credits stay.
    const loop = context.pages().find((p) => p.url().startsWith(LOOP));
    if ((await loop.getAttribute("#chat-toggle", "aria-expanded")) !== "true") await loop.click("#chat-toggle");
    const before = await ask(loop, "Wear my style but calm, I'm tired");
    await finishIn(await openLend(context, loop), "#lend-btn");
    const calm = await answerAfter(loop, before, /now wearing/);
    check("calm on Loop Radio hides the Loop Plus banner", !(await shown(loop, '[data-osp-region="upsell"]')));
    check("calm on Loop Radio keeps the artist credits, and says why", (await shown(loop, '[data-osp-region="credits"]')) && /credited/.test(calm), calm);
    check("calm on Loop Radio stops the motion (the record stops spinning)", (await attr(loop, "data-osp-motion")) === "none");
    await shot(loop, "15-loop-radio-calm");
    await context.close();
  }

  // 5. Phone layout.
  {
    // Firefox has no mobile emulation (isMobile), so it gets the phone's size and touch only.
    const { isMobile, ...phone } = devices["iPhone 13"];
    const context = await browser.newContext(ENGINE === "firefox" ? phone : { ...phone, isMobile });
    watch(context, "mobile");
    const uw = await makeStyle(context);
    check("phone: Uweb has no sideways scroll", !(await uw.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1)));
    await shot(uw, "09-mobile-uweb");
    const shop = await openShop(context);
    check("phone: Bazaar Lane has no sideways scroll", !(await shop.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1)));
    await shot(shop, "10-mobile-bazaar");
    for (const [url, name] of [[HUDDLE, "huddle"], [LOOP, "loop-radio"]]) {
      const page = await openShop(context, url);
      check(`phone: ${name} has no sideways scroll`, !(await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1)));
      await shot(page, `10-mobile-${name}`);
    }
    await context.close();
  }

  // 7. The real-model path. A visitor types a key into a page's own AI model settings; the
  //    page then calls the provider (Otari here) with it. This run routes the provider's
  //    address to the scripted router, which, when a key arrives, also fills the
  //    model-driven fields: the style from fuzzy words, the visit tweak and the site's choice.
  {
    const KEY = "otk_e2e-not-a-real-key-5c1d";
    const context = await browser.newContext({ viewport: { width: 1360, height: 900 } });
    watch(context, "real model");
    let providerCalls = 0;
    await context.route("https://api.otari.ai/**", async (route) => {
      providerCalls += 1;
      const url = new URL(route.request().url());
      const response = await route.fetch({ url: `http://127.0.0.1:9000/v1${url.pathname.replace(/^\/api\/v1/, "")}` });
      await route.fulfill({ response });
    });
    const useKey = async (page) => {
      if ((await page.getAttribute("#chat-toggle", "aria-expanded")) !== "true") await page.click("#chat-toggle");
      await ready(page);
      await page.evaluate(() => { for (const d of document.querySelectorAll("#agent-app details")) d.open = true; });
      await page.fill("#ns-key", KEY);
      await Promise.all([page.waitForEvent("load"), page.click("#ns-apply")]);
      await ready(page);
      await page.click("#chat-toggle");
    };
    const uw = await context.newPage();
    await uw.goto(UWEB);
    await useKey(uw);
    check("a key typed into AI model settings stays out of the address bar", !uw.url().includes(KEY));
    check("the demo ribbon says a real model is in use", /AI model in your settings/.test(await uw.textContent("#demo-ribbon")));
    await uw.fill("#words", "like a rainy Sunday in Mumbai");
    await uw.click("#make");
    await uw.waitForFunction(() => /Monsoon/.test(document.querySelector("#style-name").textContent), null, { timeout: 40000 });
    check("with a real model, fuzzy words become a style the model named", /Monsoon Sunday/.test(await uw.textContent("#style-name")));
    check("Uweb says the model read the words", /your AI/i.test(await uw.textContent("#understood-h")) && /rain/i.test(await uw.textContent("#understood")));
    check("the model's style stays readable (body text is not pixel)", (await attr(uw, "data-osp-body")) !== "pixel");
    await shot(uw, "15-uweb-real-model");

    const shop = await openShop(context);
    await useKey(shop);
    await shop.click('[data-dock="wear"]');
    await finishIn(await openLend(context, shop), "#lend-btn");
    await answerAfter(shop, 0, /now wearing/);
    const n = await ask(shop, "Wear my style but calm, I'm tired");
    const win = await openLend(context, shop);
    check("the model's visit tweak shows in Uweb's window before lending", await win.isVisible(".lend-tweak") && /for this visit/.test(await win.textContent("h1")), await win.textContent("h1"));
    await shot(win, "16-lend-window-real-model", true);
    await finishIn(win, "#lend-btn");
    const said = await answerAfter(shop, n, /now wearing/);
    check("Bazaar's own agent makes its own choice for the visit, and says why", /own choice/.test(said) && /tired/.test(said), said);
    check("the corner panel lists Bazaar's own choice", await shop.evaluate(() => { const el = document.querySelector("#dock-choice"); return !!el && !el.hidden && /own agent also/.test(el.textContent); }));
    check("the site's choice hides its own noise", !(await shown(shop, '[data-osp-region="ticker"]')));
    check("prices still stay on screen", await shown(shop, ".item-price"));
    await shot(shop, "17-bazaar-real-model");
    check("the pages called the provider, not the site's own router", providerCalls > 0, providerCalls);
    await context.close();
    const routed = fs.readFileSync(path.join(LOGS, "router.jsonl"), "utf8");
    check("the provider received the visitor's key", routed.split("\n").some((l) => /"keyed":true/.test(l)));
    const leaked = fs.readdirSync(LOGS).filter((f) => fs.readFileSync(path.join(LOGS, f), "utf8").includes(KEY));
    check("the key never reaches any site's server or any log", !leaked.length, leaked.join(", "));
  }

  // 6. Bazaar Lane's own server never sees the words the visitor described their style with.
  const file = path.join(LOGS, "bazaar.jsonl");
  const text = fs.existsSync(file) ? fs.readFileSync(file, "utf8") : "";
  check("Bazaar Lane's server never received the visitor's style words", !/90s game|I'm tired/i.test(text));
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
