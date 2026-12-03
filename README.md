# Agent Passport

**Bring your own needs to any agentic website, and stamp every answer yourself.**

You keep a small passport on your own device: diet, allergies, foods you avoid, budgets,
clothing size, favourite colours, reply language. A shop that adds one link slot can have
its assistant *ask* your passport what you need. The answer is never automatic: your
passport opens its own window, shows exactly what was asked, and you tick what that shop
may learn. The shop's menu re-ranks around you, and the reply comes in your language.

Every shop has a border officer at its entrance. The officer greets you, checks your
passport and asks you, at the desk, before the shop's assistant may read anything. Every
border you cross stamps your passport: an ink stamp per site, with the date and exactly
what you declared, kept in a visa book on your own device.

An entry for the [Open Agentic Web Challenge](https://cognizant-agenticweb.devpost.com/),
built on the [Worldwide Agentic Web MVP spec](https://github.com/cognizant-ai-labs/agentic-web/blob/main/docs/worldwide_agentic_web_mvp_spec.md)
and the stock browser runtime from its `agentify-website` skill (vendored unchanged).

| The officer at the border | Asking at the desk | Its approval window |
| --- | --- | --- |
| ![Arrival](docs/screenshots/02-tiffin-arrival.png) | ![Border desk](docs/screenshots/04-tiffin-desk-asks.png) | ![Share window](docs/screenshots/05-share-window.png) |
| **A shop, stamped and tailored** | **Your stamps** | **Phone** |
| ![Tiffin Corner](docs/screenshots/07-tiffin-tailored.png) | ![Stamps](docs/screenshots/08-passport-stamped.png) | ![Phone](docs/screenshots/14-mobile-tiffin.png) |

## Try it in one minute

Needs Node 22+ and Chrome or Firefox (they resolve `*.localhost` to your machine).

```shell
npm install        # dev tools only: axe-core and Playwright, for the checks
npm run demo       # builds and serves all three sites, plus a scripted AI router
```

1. Open **http://passport.localhost:8081/** and press **Use Asha's sample**.
2. Under **Try it at a demo shop**, open **Tiffin Corner**. Officer Kiran asks for your
   passport: press **Show my passport**.
3. Ask *What should I order tonight?* The officer asks at the desk: press **Show my
   passport**, then **Open my passport**, untick anything you like, and press **Declare**.
4. Watch the menu re-rank, read **Where your data went**, then see the shop's ink stamp
   in your passport's visa book. Do the same at **Kurta Ghar**: same passport, different facts asked.

`npm run demo` needs no AI key: answers come from `dev/fake-llm.mjs`, a scripted router,
and every page says so. Everything else (link binding, consent card, cross-origin window,
selective disclosure, re-ranking) is the real runtime. For real models, see below.

## How it works

```
 Shop tab (tiffin.localhost)                         Passport (passport.localhost)
 ───────────────────────────                         ─────────────────────────────
 shop's assistant ── visitor_passport (link slot) ─►  public rules file, no facts
        │                 consent card first                 │
        │◄──── passport agent runs in the shop's tab ────────┘
        │          calls share_needs over the bridge
        │                          └────────────────────►  window on the passport's origin
        │                                                  reads facts from its own storage
        │◄──────────── only the ticked facts ─────────────  visitor ticks, stamps the log
 website_apply_preferences → page re-ranks
```

1. **A slot, not a partner.** Each shop's network declares an unbound link slot,
   `visitor_passport` (`link_slots` in `sites/tiffin/tiffin_corner.hocon`). The shop
   publishes no passport URL and keeps a closed peer policy.
2. **Caller-owned binding (spec §3.3).** Showing your passport at the border desk binds the slot to the visitor's
   passport in that browser only: the runtime's own `resolveLink` validates the address,
   allows its origin for the tab and stores it in the shop origin's `localStorage`. The
   desk also refuses agent sites that are not passports. Opening a shop from the passport
   page (`#passport=<url>`) fills the address in; linking still needs a click.
3. **Consent first, at the desk.** When the shop's agent calls `visitor_passport`, the
   runtime raises its consent card before any contact. The officer asks the same question
   at the border desk (the passport's origin and the request) and your click there answers
   the runtime's own card; "Not now" declines it. Only then does the runtime contact it, then fetches the passport's public network and runs
   it in the shop's tab on the shop's router.
4. **A window on the passport's own origin.** The passport shares one bridge action,
   `share_needs`. It is a "write", so it runs in a window on the passport's origin: a
   hidden frame would get partitioned storage and see nothing. The window pre-ticks only
   the facts the request is about (a food request never sees your clothing size), keeps
   the rest folded and off, lets you answer as another profile, and ends with the shop's
   own ink stamp. The visa book on the passport page draws one stamp per site per day from
   that log (`sites/passport/stamp-art.js`).
5. **Only what you ticked returns**, once, for that request. The shop's agent passes it to
   its own `website_apply_preferences`, which greys and sorts the page with reasons
   ("Has peanut", "No L in stock"), and the shop shows chips with **Show everything**.

The passport's `agent_passport.network.json` is public (spec §1.1), so it holds rules
only. Facts live in the passport origin's `localStorage` on the visitor's device.

## Conformance

Against the MVP spec (Profile 0.3) and the challenge's submission requirements:

| Requirement | How it is met |
| --- | --- |
| Public `.json` network (spec §2, §3.3) | Each site publishes `agent-manifest.json`, `<network>.network.json` (resolved, data-only Neuro SAN HOCON), `links.json` and discovery files, built by the skill's own `build_network.mjs` |
| Multi-agent network (§2.1, §6) | Every network has two agents: a front agent and a specialist (`menu_expert`, `rack_expert`, `disclosure_clerk`) |
| Browser runtime (§3.1) | The skill's stock runtime, vendored unchanged in `vendor/agentify-website/` |
| UI for people | Chat on every page, plus the passport editor and its approval window |
| LLM and key settings (§4) | The runtime's **AI model settings**: default router in the manifest, optional BYOK, keys kept in the browser |
| Agents use the site | Registered site actions (`get_menu`, `apply_preferences`, `add_item`, `place_order`, …); the irreversible one asks first |
| Called by other agentic sites | The passport is called from both shops through a link slot; it shares one bridge action |
| Consent before contact (§3.2) | The runtime's consent card names the passport's origin and request before any contact |
| Exact network match (§3.2) | The runtime resolves exact names; the border desk also refuses a typed name that does not exist rather than letting the link prompt fall back to another network |
| Caller-owned binding (§3.3) | The link lives in the shop origin's browser storage; `links.json` is never changed |
| CORS for public artifacts (§3.3) | `serve_site.mjs` locally; the build writes `_headers` for Netlify or Cloudflare Pages; GitHub Pages allows it by default |
| HTTPS in production (§3.3) | `build:prod` refuses non-https origins |

## What makes it a good citizen of the agentic web

- **Any shop can adopt it with one slot** and one `apply_preferences` action. Nothing in
  the runtime is patched; the shared kit (`shared/`) is optional page code.
- **No central server, no account.** Three static sites on three origins.
- **Proof, not promises.** Each shop shows *Where your data went*, built from the
  browser's own Resource Timing: the passport's site served public files only; the shop's
  server served page files only; the AI router got the chat. The end-to-end test also
  reads each server's request log and checks that no fact ever reached it.
- **Honest limits** are on the passport page itself (see below).

## Privacy model and limits

- Shared facts go into the shop assistant's prompt, so they reach the AI router that
  assistant uses. In the demo that is a publisher-funded router; with your own key
  (BYOK), it is your provider. Full privacy needs BYOK.
- The shop's own page code runs in the same tab as its assistant and could read what was
  shared. The passport limits this by sharing the minimum per request; it cannot prevent it.
- `share_needs` accepts calls from any origin (`callerOrigins: ["*"]`). The skill advises
  exact origins for writes; here the passport's window is the consent step, so any shop
  may *ask*, and only the visitor decides what it *gets*.
- The build reports four expected warnings: `link_slots` (by design; the bar replaces the
  runtime's URL prompt) and no `{partner_rules}` in the shop agents (they use
  `{passport_slot_rules}`, written for a visitor-owned passport instead of a partner shop).

## Real models (BYOK)

```shell
npm run demo:byok
```

Same three sites, with `llm_router` pointing at a real provider. Open **AI model settings**
under a shop's chat and add your own key there. Keys stay in that browser; never paste
them anywhere else. The networks use `alibaba/qwen3.8-flash`, the skill's default.

## Hosting

Each site must be its own origin (passport and shops must not share storage).

1. Copy `dev/deploy.example.json` to `dev/deploy.json` with three `https://` origins.
2. `npm run build:prod` writes `dist/prod/{passport,tiffin,kurta}/`, static files only.
3. Publish each folder at its origin. The simplest free path is three Netlify sites
   (drag each folder onto app.netlify.com/drop, or link the repo three times with a
   different publish folder). Pick the three site names first, since the build needs
   their addresses. The `_headers` file in each folder allows the cross-origin fetches.
4. The hosted sites use BYOK: visitors (and judges) add their own key in **AI model
   settings**. A keyless hosted default would need a server-side router you run and pay for.

## Tests

```shell
npm test        # unit tests: relevance rules, cleaning, profiles, migration, fit rules
npm run e2e          # builds, serves, and drives Playwright's Chromium through every scenario
npm run e2e:chrome   # the same, in the Google Chrome installed on this machine
npm run e2e:firefox  # the same, in the Firefox installed on this machine (WebDriver BiDi)
```

The end-to-end run (`dev/e2e.mjs`, 45 checks) covers both shops, an unticked fact that
must not arrive, declining, a link that survives a reload, an empty passport, no passport
linked, wrong addresses (a shop, a misspelt network name), the phone layout, axe-core on every page and the share window, and the three servers' request
logs, plus the border flow: the officer's welcome, asking at the desk, "Not now", and one ink stamp per site. Screenshots land in `e2e-out/<browser>/`; a copy is in `docs/screenshots/`.
All 45 pass in Chromium 158; the border-desk checks are new since the last Firefox run. For the default Chromium run, fetch its engine
once with `npx playwright install chromium`.

Checked in Chromium only so far. Firefox and Safari still need a manual pass (Safari needs
`*.localhost` mapped in `/etc/hosts`).

## Layout

| Path | What |
| --- | --- |
| `sites/passport/` | Passport page, `passport-store.js`, `agent_passport.hocon`, `bridge/share-window.js` |
| `sites/tiffin/`, `sites/kurta/` | The two demo shops: page logic, site actions, network, markup |
| `shared/` | Kit copied into each site as `kit/`: design tokens, assistant mount, border desk (officer, arrival, consent at the desk), proof panel |
| `vendor/agentify-website/` | The skill's runtime, scripts and templates, unchanged (see `VENDORED.md`) |
| `dev/` | `build.mjs`, `demo.mjs`, `e2e.mjs`, `fake-llm.mjs`, site origins per target |
| `test/` | Node unit tests |
| `docs/` | Screenshots and the demo video script |
