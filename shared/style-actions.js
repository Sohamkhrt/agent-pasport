// The two Open Style Protocol actions every wearing site registers: read its public
// contract, and put on a visitor's style plan after checking it against that contract.
import { checkPlan, planSchema } from "../osp/plan.js";
import { Wear } from "../osp/apply.js";

/**
 * :param actions: the runtime's action registry.
 * :param options: site (its name), brand (its own colour, named in refusals) and contract
 *   (its parsed style-contract.json, which also gives apply_style_plan its input schema).
 */
export function registerStyleActions(actions, { site, brand, contract }) {
  actions.register({
    name: "get_style_contract",
    description: `Read ${site}'s public style contract (Open Style Protocol 0.1): which tokens a visitor's style may change, the layout variants and the moods each suits, which regions may be hidden or folded, the key controls, and what is locked and why. Changes nothing.`,
    effect: "read",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
    execute: () => ({ ok: true, contract, wearing: Wear.current()?.style || null }),
  });
  actions.register({
    name: "apply_style_plan",
    description: `Put on the visitor's style: pass the style plan JSON their Uweb returned, unchanged. ${site} checks every value against its own style contract, keeps what is locked, fixes anything that would be hard to read, then repaints the page. Returns what it granted and what it refused, with reasons. The visitor can take it off on the page.`,
    effect: "write",
    inputSchema: {
      type: "object", additionalProperties: false, required: ["plan"],
      properties: { plan: { ...planSchema(contract), description: "The style plan from the visitor's Uweb (Open Style Protocol 0.1)." } },
    },
    execute: (args) => {
      const result = checkPlan(args.plan, contract, { brand });
      if (!Object.keys(result.applied.vars).length && Object.keys(result.applied.attrs).length <= 1) {
        return { ok: false, reason: `That plan had nothing ${site} can wear.` };
      }
      Wear.paint(result);
      return { ok: true, style: result.style, granted: result.granted, refused: result.refused, context: result.context };
    },
  });
}

/** Load a site's own contract, next to its page. */
export async function loadContract(base) {
  return fetch(new URL("./style-contract.json", base), { cache: "no-store" }).then((r) => r.json());
}
