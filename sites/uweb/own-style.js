// Uweb wears your style itself: its own contract allows every token.
import { composePlan, checkPlan } from "./osp/plan.js";
import { Wear } from "./osp/apply.js";

export const UWEB_CONTRACT = { osp: "0.1", site: "Uweb", kind: "studio" };

export function wearOwn(profile, { animate = true } = {}) {
  if (!profile) { Wear.reset({ animate }); return; }
  Wear.paint(checkPlan(composePlan(profile, UWEB_CONTRACT), UWEB_CONTRACT), { animate });
}

/** Paint a checked style onto one element only (a preview), not the whole page. */
export function paintScope(el, applied) {
  for (const name of [...el.getAttributeNames()]) {
    if (/^data-(osp|v-|c-)/.test(name) && name !== "data-osp-region") el.removeAttribute(name);
  }
  for (const prop of [...el.style]) if (prop.startsWith("--")) el.style.removeProperty(prop);
  if (!applied) return;
  for (const [k, v] of Object.entries(applied.vars)) el.style.setProperty(k, v);
  for (const [k, v] of Object.entries(applied.attrs)) el.setAttribute(k, v);
  el.querySelectorAll("[data-osp-region]").forEach((r) => {
    const op = applied.regions[r.dataset.ospRegion];
    if (op) r.setAttribute("data-osp-op", op); else r.removeAttribute("data-osp-op");
  });
  el.querySelectorAll("[data-osp-control]").forEach((c) => {
    const name = c.dataset.ospControl;
    if (applied.attrs[`data-c-${name}`] === "accent") {
      c.setAttribute("data-osp-tone", "accent");
      c.style.setProperty("--c-ink", applied.vars[`--c-${name}-ink`]);
    } else {
      c.removeAttribute("data-osp-tone");
    }
  });
}
