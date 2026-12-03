// Style contracts and style plans for the Open Style Protocol (OSP 0.1).
//
//   contract  A site's public promise: which tokens it lets visitors restyle, its layout
//             variants (each tagged with the moods it suits), its regions and what may
//             happen to each, its key controls, and what is locked.
//   plan      What the visitor's Uweb agent asks this site to wear: composePlan().
//   check     What the site actually paints, after checking every value against its own
//             contract: checkPlan(). It grants, adjusts or refuses each ask, with reasons.
import { VOCAB, FONT_NAMES, effective } from "./profile.js";
import { isHex, contrast, ensureContrast, bestLabel } from "./color.js";

/** A label mid-sentence: "Side chat" becomes "side chat", but "Loop Plus banner" keeps its name. */
const lower = (label) => {
  const text = String(label);
  return /[A-Z]/.test(text.slice(1)) ? text : text.charAt(0).toLowerCase() + text.slice(1);
};

const COLOURS = ["ground", "surface", "ink", "muted", "accent", "accent2", "line"];

export function normalizeContract(input) {
  const c = input && typeof input === "object" ? input : {};
  return {
    osp: String(c.osp || "0.1"),
    site: String(c.site || "This site"),
    kind: String(c.kind || "site"),
    minContrast: Number(c.minContrast) >= 7 ? 7 : 4.5,
    tokens: Array.isArray(c.tokens) ? c.tokens.map(String) : ["palette", "font.display", "font.body", "scale", "density", "shape", "texture", "motion"],
    fonts: c.fonts && typeof c.fonts === "object" ? c.fonts : {},
    variants: c.variants && typeof c.variants === "object" ? c.variants : {},
    regions: c.regions && typeof c.regions === "object" ? c.regions : {},
    controls: c.controls && typeof c.controls === "object" ? c.controls : {},
    locked: Array.isArray(c.locked) ? c.locked : [],
  };
}

/** The words that describe a profile, used to pick layout variants that suit it. */
export function tagsOf(profile) {
  const tags = new Set([profile.density, profile.shape, profile.texture, ...profile.mood.map((m) => m.toLowerCase())]);
  if (profile.motion === "none") tags.add("calm");
  if (profile.motion === "lively") tags.add("lively");
  if (profile.access.readable) tags.add("readable");
  if (profile.access.largeTargets) tags.add("plain");
  if (profile.access.hideDistractions) tags.add("focus");
  if (profile.texture === "scanline" || profile.type.display === "pixel") tags.add("retro");
  if (profile.seed.mode === "dark") tags.add("dark");
  return tags;
}

/**
 * The Uweb agent's side: what this visitor would like this site to wear.
 * :param profile: the visitor's style profile.
 * :param contract: the site's public style contract.
 * :param context: {now, request}: the time (for context rules) and any extra words.
 */
export function composePlan(profile, contractInput, { now = new Date() } = {}) {
  const contract = normalizeContract(contractInput);
  const { profile: p, notes } = effective(profile, { now, kind: contract.kind });
  const tags = tagsOf(p);
  const variants = {};
  for (const [name, spec] of Object.entries(contract.variants)) {
    const options = spec.options || {};
    let best = spec.default || Object.keys(options)[0], score = 0;
    for (const [option, suits] of Object.entries(options)) {
      const s = (suits || []).filter((t) => tags.has(t)).length;
      if (s > score) { best = option; score = s; }
    }
    variants[name] = best;
  }
  const regions = {};
  if (p.access.hideDistractions) {
    for (const [name, spec] of Object.entries(contract.regions)) {
      if (spec.role === "distraction") regions[name] = (spec.allow || []).includes("hide") ? "hide" : "collapse";
      // Calm styles ask to clear chrome too. The site may say no.
      if (spec.role === "chrome") regions[name] = "hide";
    }
  }
  const controls = {};
  for (const name of Object.keys(contract.controls)) {
    controls[name] = { tone: "accent", size: p.access.largeTargets ? "large" : "normal" };
  }
  return {
    osp: "0.1",
    style: p.name,
    for: contract.site,
    palette: { ...p.palette },
    font: { display: p.type.display, body: p.type.body },
    scale: p.type.scale,
    density: p.density,
    shape: p.shape,
    texture: p.texture,
    motion: p.motion,
    dim: p.dim || 0,
    readable: p.access.readable,
    largeTargets: p.access.largeTargets,
    variants,
    regions,
    controls,
    context: notes,
  };
}

/**
 * The site's side: check a plan against this site's contract before painting.
 * Never trusts the plan: every value is clamped to the vocabulary and the contract.
 * :return: {applied: {vars, attrs, regions}, granted: [text], refused: [{asked, why, instead}], style}
 */
export function checkPlan(planInput, contractInput, { brand = "#000000" } = {}) {
  const contract = normalizeContract(contractInput);
  const plan = planInput && typeof planInput === "object" ? planInput : {};
  const allows = (token) => contract.tokens.includes(token);
  const granted = [];
  const refused = [];
  const vars = {};
  const attrs = { "data-osp": "on" };
  const regions = {};

  // Colours: every pair people read is checked again here, with the site's own minimum.
  const pal = {};
  if (allows("palette") && plan.palette && typeof plan.palette === "object") {
    for (const key of COLOURS) if (isHex(plan.palette[key])) pal[key] = plan.palette[key].toLowerCase();
  }
  if (pal.ground && pal.ink) {
    const min = Math.max(contract.minContrast, 4.5);
    pal.surface ||= pal.ground;
    for (const [fg, bg, need] of [["ink", "ground", min], ["ink", "surface", min], ["muted", "ground", 4.5], ["accent", "ground", 3]]) {
      if (!pal[fg]) continue;
      if (contrast(pal[fg], pal[bg]) < need) {
        const fixed = ensureContrast(pal[fg], pal[bg], need);
        refused.push({ asked: `use ${pal[fg]} as the ${fg} colour`, why: `only ${contrast(pal[fg], pal[bg]).toFixed(1)}:1 on ${bg}; this site needs ${need}:1`, instead: `adjusted to ${fixed}` });
        pal[fg] = fixed;
      }
    }
    for (const [key, value] of Object.entries(pal)) vars[`--${key}`] = value;
    granted.push("your colours");
  }

  // Type.
  if (plan.font && typeof plan.font === "object") {
    for (const role of ["display", "body"]) {
      let family = plan.font[role];
      if (!allows(`font.${role}`) || !VOCAB.font.includes(family)) continue;
      const rule = contract.fonts[role] || {};
      if ((rule.refuse || []).includes(family)) {
        const instead = VOCAB.font.includes(rule.instead) ? rule.instead : "system";
        refused.push({ asked: `use ${FONT_NAMES[family]} for ${role === "body" ? "body text" : "headings"}`, why: rule.why || "not allowed here", instead: `${FONT_NAMES[instead]} instead` });
        family = instead;
      }
      attrs[`data-osp-${role}`] = family;
    }
    granted.push(`${FONT_NAMES[attrs["data-osp-display"]] || "your"} headings`);
  }
  if (allows("scale") && Number.isFinite(plan.scale)) vars["--scale"] = String(Math.min(1.4, Math.max(0.9, plan.scale)));
  for (const key of ["density", "shape", "texture", "motion"]) {
    if (allows(key) && VOCAB[key].includes(plan[key])) attrs[`data-osp-${key}`] = plan[key];
  }
  if (attrs["data-osp-density"]) granted.push(`${attrs["data-osp-density"]} spacing`);
  if (plan.readable === true) { attrs["data-osp-readable"] = "on"; granted.push("reading-friendly text"); }
  if (plan.largeTargets === true) { attrs["data-osp-large"] = "on"; granted.push("bigger buttons"); }
  if (Number.isFinite(plan.dim) && plan.dim > 0) vars["--dim"] = String(Math.min(0.3, plan.dim));

  // Layout variants.
  for (const [name, spec] of Object.entries(contract.variants)) {
    const asked = plan.variants?.[name];
    if (!asked) continue;
    if (Object.hasOwn(spec.options || {}, asked)) {
      attrs[`data-v-${name}`] = asked;
      if (asked !== spec.default) granted.push(`${asked} ${lower(spec.label || name)}`);
    } else {
      refused.push({ asked: `use the ${asked} ${lower(spec.label || name)}`, why: "this site has no such layout", instead: `kept ${spec.default}` });
    }
  }

  // Regions: hide or collapse only what the contract allows. Locked ones offer an alternative.
  for (const [name, action] of Object.entries(plan.regions || {})) {
    const spec = contract.regions[name];
    if (!spec) continue;
    if ((spec.allow || []).includes(action)) {
      regions[name] = action;
      granted.push(`${action === "hide" ? "hid" : "folded"} ${lower(spec.label || name)}`);
      continue;
    }
    const instead = spec.instead && typeof spec.instead === "object" ? spec.instead : null;
    if (instead?.variant && contract.variants[instead.variant[0]]?.options?.[instead.variant[1]] !== undefined) {
      attrs[`data-v-${instead.variant[0]}`] = instead.variant[1];
    }
    if (instead?.op && (spec.allow || []).includes(instead.op)) regions[name] = instead.op;
    refused.push({ asked: `${action} the ${lower(spec.label || name)}`, why: spec.locked || "the site keeps this", instead: instead?.text || "left as it is" });
  }

  // Key controls: the visitor's accent only if its label stays readable.
  for (const [name, ask] of Object.entries(plan.controls || {})) {
    const spec = contract.controls[name];
    if (!spec || !ask) continue;
    const label = String(spec.label || name);
    if (ask.tone === "accent" && (spec.tones || []).includes("accent") && pal.accent) {
      const ink = bestLabel(pal.accent, pal.ground || "#ffffff", pal.ink || "#000000", "#ffffff", "#000000");
      if (contrast(ink, pal.accent) >= 4.5) {
        attrs[`data-c-${name}`] = "accent";
        vars[`--c-${name}-ink`] = ink;
        granted.push(`${label} in your accent`);
      } else {
        refused.push({ asked: `put the ${label} in your accent`, why: `its label would only reach ${contrast(ink, pal.accent).toFixed(1)}:1`, instead: `kept the ${lower(label)} in the site's colour ${brand}` });
      }
    } else if (ask.tone === "accent") {
      refused.push({ asked: `put the ${label} in your accent`, why: spec.why || "this control keeps the site's colour", instead: `kept the ${lower(label)} in ${contract.site}'s own colour` });
    }
    if (ask.size === "large") attrs[`data-c-${name}-size`] = "large";
  }

  return {
    style: typeof plan.style === "string" ? plan.style.slice(0, 40) : "your style",
    applied: { vars, attrs, regions },
    granted: [...new Set(granted)],
    refused,
    context: Array.isArray(plan.context) ? plan.context.slice(0, 4).map(String) : [],
  };
}

/**
 * The JSON schema of a style plan for one site, built from that site's contract. A site
 * uses it as the input schema of its apply_style_plan action, so the runtime rejects any
 * field the protocol does not define before the site's own checks even run.
 */
export function planSchema(contractInput) {
  const contract = normalizeContract(contractInput);
  const hex = { type: "string", minLength: 7, maxLength: 7, description: "#rrggbb" };
  const word = (list) => ({ type: "string", enum: list });
  const objectOf = (props) => ({ type: "object", additionalProperties: false, properties: props });
  const variants = Object.fromEntries(Object.entries(contract.variants).map(([k, v]) => [k, word(Object.keys(v.options || {}))]));
  const regions = Object.fromEntries(Object.keys(contract.regions).map((k) => [k, word(["hide", "collapse"])]));
  const controls = Object.fromEntries(Object.keys(contract.controls).map((k) => [k, objectOf({ tone: word(["brand", "accent"]), size: word(["normal", "large"]) })]));
  return objectOf({
    osp: { type: "string", maxLength: 10 },
    style: { type: "string", maxLength: 60 },
    for: { type: "string", maxLength: 80 },
    palette: objectOf(Object.fromEntries(COLOURS.map((c) => [c, hex]))),
    font: objectOf({ display: word(VOCAB.font), body: word(VOCAB.font) }),
    scale: { type: "number", minimum: 0.9, maximum: 1.4 },
    density: word(VOCAB.density),
    shape: word(VOCAB.shape),
    texture: word(VOCAB.texture),
    motion: word(VOCAB.motion),
    dim: { type: "number", minimum: 0, maximum: 0.3 },
    readable: { type: "boolean" },
    largeTargets: { type: "boolean" },
    variants: objectOf(variants),
    regions: objectOf(regions),
    controls: objectOf(controls),
    context: { type: "array", maxItems: 6, items: { type: "string", maxLength: 60 } },
  });
}

/**
 * What a site's own agent may change in a visitor's plan, to fit what the visitor said on
 * this visit ("I'm on a small screen", "too busy"). Only the site's own layout variants,
 * and only more hiding or folding of regions: the site agent can never undo something the
 * visitor's plan asked for, and never touches colours or type. checkPlan() still rules.
 */
export function adjustSchema(contractInput) {
  const contract = normalizeContract(contractInput);
  const objectOf = (props) => ({ type: "object", additionalProperties: false, properties: props });
  const variants = Object.fromEntries(Object.entries(contract.variants).map(([k, v]) => [k, {
    type: "string", enum: Object.keys(v.options || {}),
    description: `${v.label || k}: ${Object.entries(v.options || {}).map(([o, tags]) => `${o} suits ${(tags || []).join(", ") || "anything"}`).join("; ")}.`,
  }]));
  const regions = Object.fromEntries(Object.entries(contract.regions).filter(([, v]) => (v.allow || []).length).map(([k, v]) => [k, {
    type: "string", enum: v.allow, description: `${v.label || k} (${v.role || "region"}).`,
  }]));
  return objectOf({
    variants: objectOf(variants),
    regions: objectOf(regions),
    why: { type: "string", maxLength: 200, description: "One short sentence, in the visitor's terms, on why this fits what they said." },
  });
}

/**
 * Apply a site agent's adjustment to a plan, within adjustSchema's limits.
 * :return: {plan, changes: [text], why}
 */
export function adjustPlan(planInput, adjust, contractInput) {
  const contract = normalizeContract(contractInput);
  const plan = JSON.parse(JSON.stringify(planInput && typeof planInput === "object" ? planInput : {}));
  const changes = [];
  if (!adjust || typeof adjust !== "object") return { plan, changes, why: "" };
  plan.variants = plan.variants && typeof plan.variants === "object" ? plan.variants : {};
  plan.regions = plan.regions && typeof plan.regions === "object" ? plan.regions : {};
  for (const [name, option] of Object.entries(adjust.variants || {})) {
    const spec = contract.variants[name];
    if (!spec || !Object.hasOwn(spec.options || {}, option) || plan.variants[name] === option) continue;
    plan.variants[name] = option;
    changes.push(`${option} ${lower(spec.label || name)}`);
  }
  for (const [name, op] of Object.entries(adjust.regions || {})) {
    const spec = contract.regions[name];
    if (!spec || !(spec.allow || []).includes(op)) continue;
    const had = plan.regions[name];
    // Only ever calmer: never turn a "hide" the visitor asked for into a "collapse".
    if (had === "hide" || had === op) continue;
    plan.regions[name] = op;
    changes.push(`${op === "hide" ? "hid" : "folded"} the ${lower(spec.label || name)}`);
  }
  return { plan, changes, why: typeof adjust.why === "string" ? adjust.why.slice(0, 200) : "" };
}
