# Uweb

**The web, your way.** Describe how you want the web to feel in a few words, and every
site that speaks the Open Style Protocol redesigns itself to wear it.

Your Uweb is your own style agent. It lives on its own site and keeps your style on your
device. It turns plain words ("dark, cosy, like a 90s game") into a style, adapts it to
the moment (dimmer late at night, quieter on calls), and negotiates with each site's own
agent. The site checks every ask against its public style contract, grants what it can,
and says no where its rules say no, with a reason and an alternative. Readability is
guarded on both sides: every colour pair is checked for contrast before anything paints.

An entry for the [Open Agentic Web Challenge](https://cognizant-agenticweb.devpost.com/),
built on the [Worldwide Agentic Web MVP spec](https://github.com/cognizant-ai-labs/agentic-web/blob/main/docs/worldwide_agentic_web_mvp_spec.md)
and the stock browser runtime from its `agentify-website` skill (vendored unchanged).

| A shop in its own look | Your style, made from words | Uweb asks before lending |
| --- | --- | --- |
| ![Bazaar Lane](docs/screenshots/01-bazaar-own.png) | ![Uweb studio](docs/screenshots/03-uweb-arcade.png) | ![Lend window](docs/screenshots/04-lend-window.png) |
| **The same shop, wearing it** | **Calm: what the shop keeps, and why** | **Phone** |
| ![Bazaar in Night arcade](docs/screenshots/05-bazaar-arcade.png) | ![Calm visit](docs/screenshots/08-bazaar-calm.png) | ![Phone](docs/screenshots/10-mobile-bazaar.png) |
| **A video call in its own look** | **The call, wearing it** | **A music player, wearing it** |
| ![Huddle](docs/screenshots/11-huddle-own.png) | ![Huddle in Night arcade](docs/screenshots/12-huddle-arcade.png) | ![Loop Radio in Night arcade](docs/screenshots/14-loop-radio-arcade.png) |

## Try it in one minute

Needs Node 22+ and Chrome or Firefox (they resolve `*.localhost` to your machine).

```shell
npm install        # dev tools only: axe-core and Playwright, for the checks
npm run demo       # builds and serves all four sites, plus a scripted AI router
```

1. Open **http://uweb.localhost:8081/**, type *dark, cosy, like a 90s game* and press
   **Make my style**. The studio and its previews of the three demo sites change at once.
2. Open **Bazaar Lane** from **Wear it on real sites**. Press **Wear my style** in the
   corner panel, then **Allow** and **Open my Uweb**.
3. Uweb's window shows what Bazaar Lane says it will change. Press **Lend my style**.
   The shop redesigns itself: pixel headings, a shelf layout, your accent on Pay.
4. Ask the shop's assistant *Wear my style but calm, I'm tired*. Uweb asks the shop to
   hide its banners and its name; the shop hides the banners, keeps its name in a slim
   header, and says why.
5. Press **Take it off** to see the shop's own look again. Back on Uweb, ask *Which sites
   have worn my style?* or *make it calmer*.
6. Wear the same style on **Huddle** (a video call) and **Loop Radio** (a music player).
   Each makes its own choices: Huddle lays the tiles out as a photo strip, hides its
   floating reactions because you're on a call, and keeps its recording light and red
   Leave button, saying why. Loop Radio switches to a spinning vinyl player.

| Site | Address | Kind | What it always keeps |
| --- | --- | --- | --- |
| Uweb | http://uweb.localhost:8081/ | Your style agent | |
| Bazaar Lane | http://bazaar.localhost:8080/ | Shop | Prices, the Pay button, its name |
| Huddle | http://huddle.localhost:8082/ | Video call | The recording light, a red Leave button, mute and camera |
| Loop Radio | http://loopradio.localhost:8083/ | Music player | Artist and writer credits, the play controls |

## The Open Style Protocol (OSP 0.1)

A small, open layer on top of the spec, in three JSON documents. The code is in `osp/`.

| Document | Who writes it | What it says |
| --- | --- | --- |
| **Style profile** | Your Uweb, on your device | Palette seed, fonts, spacing, corners, texture, motion, moods, access needs, context rules |
| **Style contract** | Each site, published in `agent-manifest.json` under `open_style.contract` | Which tokens visitors may change, layout variants and the moods they suit, regions (distraction or chrome) and what may happen to each, key controls, what is locked and why |
| **Style plan** | Your Uweb, for one site and one moment | The palette, fonts and tokens to wear, the variants it picked, regions to hide or fold, control tones |

The site never trusts the plan. `checkPlan()` clamps every value to the shared vocabulary
and to its own contract, rechecks contrast at the site's own minimum, and returns what it
**granted**, what it **refused** (with the reason and what it did instead) and the CSS
variables and attributes it paints. A site only needs `osp/kit.css` and a few
`data-osp-region` and `data-osp-control` attributes; its own CSS keeps working.

## How it works

```
Bazaar Lane tab                                    Uweb (its own origin)
────────────────                                   ─────────────────────
bazaar_assistant ── visitor_style link slot ──►   uweb_agent (peer, in the shop's tab)
   │                                                  │ lend_style: bridge action, write
   │                                                  ▼
   │                                               Lend window on uweb.localhost
   │                                                 reads your style (first-party storage)
   │                                                 reads the shop's contract (manifest)
   │                                                 composePlan → preview → you press Lend
   │  ◄────────────── style plan (JSON only) ─────────┘
   ▼
apply_style_plan (site action) → checkPlan → paint → "here's what I changed, and what I kept"
```

- **Link slot and caller-owned binding.** The shop's network declares a `visitor_style`
  slot. The corner panel binds it to your Uweb in the shop's own browser storage, through
  the runtime's own link and consent steps. `links.json` is never changed.
- **A window, not an iframe.** Browsers partition storage inside cross-site iframes, so
  your Uweb lends its style through a window on its own origin (`confirmsInWindow`). The
  shop gets a plan for its own page, never your saved style.
- **Always lend** skips the question for one site next time; every lend and decline is
  logged on your Uweb page.

## Conformance

Against the MVP spec (Profile 0.3) and the challenge's submission requirements:

| Requirement | How it is met |
| --- | --- |
| Public `.json` network (spec §2, §3.3) | Each site publishes `agent-manifest.json`, `<network>.network.json`, `links.json` and discovery files, built by the skill's own `build_network.mjs` |
| Multi-agent network (§2.1, §6) | Each network has two agents: a front agent and a specialist (`style_keeper` on each wearing site, `style_tailor` on Uweb) |
| Browser runtime (§3.1) | The skill's stock runtime, vendored unchanged in `vendor/agentify-website/` |
| UI for people | Chat on every page, the Uweb studio, the lend window and the corner panel |
| LLM and key settings (§4) | The runtime's **AI model settings**: default router in the manifest, BYOK for Otari, Anthropic, OpenAI and others, keys kept in the browser. A real model reads fuzzy style words, tweaks a style for one visit and makes each site's own choice, within guardrails |
| Agents use the site | Registered site actions: `get_catalogue`, `add_to_basket` (Bazaar Lane); `get_meeting`, `set_devices` (Huddle); `get_queue`, `play` (Loop Radio); `get_style_contract`, `apply_style_plan` (all three); `get_style`, `restyle`, `lend_style` (Uweb) |
| Called by other agentic sites | Uweb is called from all three sites through a link slot and shares one bridge action |
| Consent before contact (§3.2) | The runtime's consent card (mirrored in the corner panel) names Uweb's origin before any contact |
| Caller-owned binding (§3.3) | The link lives in the shop origin's browser storage |
| CORS for public artifacts (§3.3) | `serve_site.mjs` locally; the build writes `_headers` for Netlify or Cloudflare Pages |
| HTTPS in production (§3.3) | `build:prod` refuses non-https origins |

The build reports two expected warnings per wearing site: `link_slots` (by design,
since the visitor chooses their own Uweb) and no `{partner_rules}` in its front agent
(its instructions carry rules written for a visitor's style agent instead of a partner).

## Pro-user by design

- **The visitor decides.** Nothing is lent without the window, unless you tick Always
  lend for that one site. Take it off works at any time and sticks.
- **The site keeps what matters.** Prices, the Pay button and the shop's name are locked
  in its contract. A site may refuse an ask, but must say why.
- **No tracking surface.** The shop gets a plan for one page, not your words or profile.
  The end-to-end test reads the shop server's request log and checks your words never
  reached it.

## A real AI model

The demo runs on a scripted router, so it works offline and the same way every time. Give
it your own key and every agent on every site runs on a real model instead.

```shell
npm run demo:byok
```

1. Open a site, press its chat button, and open **AI model settings** under the chat.
2. Paste your key. The page recognises it and fills in the provider and model:
   **Otari** (`otk_…`), **Anthropic** (`sk-ant-…`) or **OpenAI** (`sk-proj-…`). Google AI
   Studio, Groq and OpenRouter work too. Press **Save and start**.
3. Do the same on each site you use. Each site keeps its own key setup, in that browser.

Your key goes only from your browser to the provider. It is never in a URL, never sent to
a site's server and never logged; the end-to-end test checks every server log for it.
You can also try a real key on the plain demo (`npm run demo`): typing one into AI model
settings switches that tab from the scripted router to the provider.

**What the model does.** On Uweb, it reads fuzzy words the word rules don't know ("like a
rainy Sunday in Mumbai") and picks a style: a name, hues, fonts, spacing, corners,
texture, motion and access needs, and says how it read each word. When you lend your
style for one visit ("I'm tired"), it chooses a tweak for that visit only. On each site,
the site's own agent can make its own choice to fit what you said: one of its own layouts,
or hiding more of its own noise.

**Guardrails.** A model never writes colours or CSS.

- It picks only from closed word lists and bounded numbers (hues, not hex).
- Uweb rebuilds the palette from those choices and checks every colour pair for contrast.
  Pixel lettering is refused for body text.
- A site's own choice can only pick that site's layouts and hide or fold more. It can
  never undo something you asked for.
- The site's `checkPlan()` still rules on everything: locked parts stay, and every refusal
  comes with a reason.
- You see any visit tweak in Uweb's window before you lend.

On the plain demo without a key, the scripted router walks the same steps, using Uweb's word rules instead of a model.

## Hosting

Each site must be its own origin.

1. Copy `dev/deploy.example.json` to `dev/deploy.json` with `https://` origins.
2. `npm run build:prod` writes `dist/prod/<site>/`, static files only.
3. Publish each folder at its origin (for example, one Netlify site per folder). The
   `_headers` file in each folder allows the cross-origin fetches.

## Tests

```shell
npm test            # unit tests: words to style, context rules, plans, site checks, schema
npm run e2e         # builds, serves, and drives Chromium through every scenario
npm run e2e:firefox # the same against your installed Firefox
```

The end-to-end run covers: each site's own look, asking before a style exists, making a
style, the lend window, the shop repainting and explaining itself, reload, Take it off,
declining, Uweb's log and chat, the calm visit with refusals, the same style on Huddle and
Loop Radio with their own layouts and refusals, phone layouts, axe-core on every page, and
the shop server's request log. It also drives the real-model path: a key typed into AI
model settings, with the provider's address routed to the scripted router, checking that
the model's style, visit tweak and site choice all land, and that the key reaches no
server or log. If Playwright's own browser is not
downloaded, point `E2E_EXECUTABLE` at a Chromium binary.

## Layout

```
osp/           the Open Style Protocol: profile.js, plan.js, color.js, kit.css, fonts
sites/uweb/    your style agent: studio, preview wall, lend window (bridge/)
sites/bazaar/  a demo shop with a loud default look and a style contract
sites/huddle/  a demo video call (no camera or microphone is ever opened)
sites/loop/    a demo music player (no audio is played)
shared/        the corner panel (style-dock.js), the two OSP site actions, chat drawer
dev/           build, demo server, scripted router, end-to-end checks
vendor/        the spec's agentify-website runtime and build tools, unchanged
```

Fonts are self-hosted from Fontsource under the SIL Open Font License.
