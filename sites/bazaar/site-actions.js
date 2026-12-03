// Bazaar Lane's operations, exposed to its assistant as website_* tools.
import { Shop } from "./script.js";
import { CATALOGUE } from "./catalogue.js";
import { checkPlan, planSchema } from "./osp/plan.js";
import { Wear } from "./osp/apply.js";

const BRAND = "#c2410c";

// The public contract is the source of truth for both the checks and the action's schema.
const CONTRACT = await fetch(new URL("./style-contract.json", import.meta.url), { cache: "no-store" }).then((r) => r.json());
const contract = async () => CONTRACT;

export const registerActions = (actions) => {
  actions.register({
    name: "get_catalogue",
    description: "Read Bazaar Lane's products (name, category, price in rupees, old price when on offer, rating) and the visitor's basket. Changes nothing.",
    effect: "read",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
    execute: () => ({ ok: true, catalogue: CATALOGUE.map(({ id, name, category, price, was, rating, blurb }) => ({ id, name, category, price, was, rating, blurb })), basket: Shop.summary() }),
  });
  actions.register({
    name: "add_to_basket",
    description: "Add a product to the visitor's basket by its id from get_catalogue. Only when the visitor asks. The visitor can remove it.",
    effect: "write",
    inputSchema: {
      type: "object", additionalProperties: false, required: ["id"],
      properties: { id: { type: "string", maxLength: 40 }, qty: { type: "integer", minimum: 1, maximum: 10 } },
    },
    execute: (args) => Shop.add(args.id, args.qty || 1),
  });
  actions.register({
    name: "get_style_contract",
    description: "Read Bazaar Lane's public style contract (Open Style Protocol 0.1): which tokens a visitor's style may change, the layout variants and the moods each suits, which regions may be hidden or folded, the key controls, and what is locked and why. Changes nothing.",
    effect: "read",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
    execute: async () => ({ ok: true, contract: await contract(), wearing: Wear.current()?.style || null }),
  });
  actions.register({
    name: "apply_style_plan",
    description: "Put on the visitor's style: pass the style plan JSON their Uweb returned, unchanged. Bazaar Lane checks every value against its own style contract, keeps what is locked, fixes anything that would be hard to read, then repaints the page. Returns what it granted and what it refused, with reasons. The visitor can take it off on the page.",
    effect: "write",
    inputSchema: {
      type: "object", additionalProperties: false, required: ["plan"],
      properties: { plan: { ...planSchema(CONTRACT), description: "The style plan from the visitor's Uweb (Open Style Protocol 0.1)." } },
    },
    execute: async (args) => {
      const result = checkPlan(args.plan, await contract(), { brand: BRAND });
      if (!Object.keys(result.applied.vars).length && Object.keys(result.applied.attrs).length <= 1) {
        return { ok: false, reason: "That plan had nothing Bazaar Lane can wear." };
      }
      Wear.paint(result);
      return { ok: true, style: result.style, granted: result.granted, refused: result.refused, context: result.context };
    },
  });
};
