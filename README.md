# Agent Passport

Bring your own agent to any agentic website. You keep a small passport agent that knows
your needs (diet, allergies, budget, language, sizes). A shop that adds one link slot asks
your passport what you need, you approve the answer in the passport's own window, and the
shop gets only what you ticked.

An entry for the [Open Agentic Web Challenge](https://cognizant-agenticweb.devpost.com/),
built on the [Worldwide Agentic Web MVP spec](https://github.com/cognizant-ai-labs/agentic-web/blob/main/docs/worldwide_agentic_web_mvp_spec.md)
and the stock browser runtime from its `agentify-website` skill.

> Status: **week-1 spike**. The full loop works end to end with a scripted model. The UI is
> deliberately rough.

## How it works

1. The shop's network declares an unbound link slot, `visitor_passport` (`link_slots`
   in `sites/tiffin/tiffin_corner.hocon`).
2. **Connect passport** on the shop's page binds the slot to the visitor's passport URL,
   in that browser only (spec §3.3, caller-owned binding). The runtime stores it in the
   shop origin's `localStorage` and allows the passport's origin for this tab. The
   shop's published `links.json` and its closed peer policy do not change.
3. The shop's agent calls `visitor_passport`. The runtime shows its consent card first,
   then fetches the passport's public network and runs it in the shop's tab, on the
   caller's router.
4. The passport's only shared action, `share_needs`, opens a window on the passport's own
   origin. That window can read the visitor's facts (first-party storage), shows only the
   ones relevant to the request, and lets the visitor untick any.
5. Only the ticked facts return to the shop's agent, which re-ranks the menu through the
   shop's own site actions.

The passport's network file is public (spec §1.1), so it holds rules only. The facts live
in the passport origin's `localStorage` on the visitor's device.

## Layout

| Path | What |
| --- | --- |
| `sites/passport/` | The passport site: facts editor, disclosure log, `agent_passport` network, `bridge/share-window.js` |
| `sites/tiffin/` | Tiffin Corner, a toy shop with the `visitor_passport` slot and a Connect passport control |
| `sites/*/runtime/` | The skill's browser runtime, copied unchanged (Apache 2.0, see its `LICENSE.txt`) |
| `dev/fake-llm.mjs` | A scripted OpenAI-compatible router, so the loop can be tested without a key |
| `dev/e2e-spike.mjs` | Playwright check of the whole loop across two origins |

## Run the spike locally

Needs Node 22+ and a clone of [cognizant-ai-labs/agentic-web](https://github.com/cognizant-ai-labs/agentic-web)
for the skill's build and serve scripts (`SKILL` below).

```shell
SKILL=../agentic-web/skills/agentify-website
node $SKILL/scripts/build_network.mjs sites/tiffin/tiffin_corner.hocon --manifest sites/tiffin/agent-manifest.json
node $SKILL/scripts/build_network.mjs sites/passport/agent_passport.hocon --manifest sites/passport/agent-manifest.json

node dev/fake-llm.mjs --port 9000 --log /tmp/llm.jsonl &
node $SKILL/scripts/serve_site.mjs sites/tiffin --port 8080 --open-as 127.0.0.1 --log /tmp/tiffin.jsonl &
node $SKILL/scripts/serve_site.mjs sites/passport --port 8081 --open-as localhost &

TIFFIN_LOG=/tmp/tiffin.jsonl node dev/e2e-spike.mjs ./e2e-out
```

The two sites must use different host names (`127.0.0.1` and `localhost`), as the
skill's linking guide explains. Both manifests point at the fake router as a
publisher-funded default; switch `llm_router` to a real provider to try a real model.

## Known limits (spike)

- With a publisher-funded router, the shop's prompts, including shared facts, reach a
  router the shop controls. Full privacy needs the visitor's own key (BYOK).
- The shop's own page code runs in the same tab and could read what was shared. The
  passport limits this by sharing the minimum per request; it cannot prevent it.
- `share_needs` uses `callerOrigins: ["*"]`. The skill's guide advises exact origins for
  writes; here the passport window itself is the consent step.
- The Connect control calls the runtime's own `resolveLink` from the page (`sites/tiffin/site.js`).
