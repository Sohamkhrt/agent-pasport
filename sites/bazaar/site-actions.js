// Bazaar Lane's operations, exposed to its assistant as website_* tools.
import { Shop } from "./script.js";
import { CATALOGUE } from "./catalogue.js";
import { registerStyleActions, loadContract } from "./kit/style-actions.js";

const BRAND = "#c2410c";

// The public contract is the source of truth for both the checks and the action's schema.
const CONTRACT = await loadContract(import.meta.url);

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
  registerStyleActions(actions, { site: "Bazaar Lane", brand: BRAND, contract: CONTRACT });
};
