// Unit tests for the Open Style Protocol core: words to profile, context rules,
// plan composition on Uweb's side and the site's checks.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { compile, effective, normalize, describe, PRESETS, isTweak } from "../osp/profile.js";
import { composePlan, checkPlan, planSchema, normalizeContract } from "../osp/plan.js";
import { contrast, ensureContrast } from "../osp/color.js";
import { checkSchema, validateData } from "../vendor/agentify-website/runtime/actions.js";

const BAZAAR = JSON.parse(fs.readFileSync(new URL("../sites/bazaar/style-contract.json", import.meta.url)));
const NOON = new Date(2026, 11, 3, 12, 0);
const LATE = new Date(2026, 11, 3, 23, 30);

test("plain words pick a preset and say why", () => {
  const { profile, notes } = compile("90s arcade");
  assert.equal(profile.name, "Night arcade");
  assert.equal(profile.type.display, "pixel");
  assert.ok(notes.some((n) => /Night arcade/.test(n.means)));
});

test("unknown words keep a valid default and say so", () => {
  const { profile, notes } = compile("zzzz");
  assert.ok(profile.palette.ground);
  assert.match(notes[0].means, /no style words/);
});

test("a tweak changes the current style instead of starting over", () => {
  const base = compile("90s arcade").profile;
  assert.ok(isTweak("make it calmer"));
  assert.ok(isTweak("I'm tired"));
  const { profile } = compile("make it calmer", { base });
  assert.equal(profile.type.display, "pixel");
  assert.equal(profile.texture, "flat");
  assert.match(profile.name, /^Night arcade \(/);
});

test("colour words set the accent", () => {
  const a = compile("forest").profile, b = compile("forest teal").profile;
  assert.notEqual(a.palette.accent, b.palette.accent);
});

test("every preset's palette reads: ink 7:1, muted and accent meet their minimums", () => {
  for (const preset of PRESETS) {
    const { profile: p } = compile(preset.words[0]);
    assert.ok(contrast(p.palette.ink, p.palette.ground) >= 7, `${preset.id} ink`);
    assert.ok(contrast(p.palette.muted, p.palette.ground) >= 4.5, `${preset.id} muted`);
    assert.ok(contrast(p.palette.accent, p.palette.ground) >= 3, `${preset.id} accent`);
  }
});

test("ensureContrast keeps the hue and reaches the target", () => {
  const fixed = ensureContrast("#777777", "#808080", 4.5);
  assert.ok(contrast(fixed, "#808080") >= 4.5);
});

test("normalize rejects junk from storage or an agent", () => {
  const p = normalize({ density: "huge", type: { display: "comic", scale: 9 }, seed: { hue: 900 }, __proto__: { x: 1 } });
  assert.equal(p.density, "cosy");
  assert.notEqual(p.type.display, "comic");
  assert.equal(p.type.scale, 1.4);
  assert.ok(p.seed.hue < 360);
  assert.ok(describe(p).length > 4);
});

test("late night dims and stops motion; noon does not", () => {
  const base = compile("90s arcade").profile;
  assert.equal(effective(base, { now: NOON }).profile.dim, 0);
  const late = effective(base, { now: LATE });
  assert.ok(late.profile.dim > 0);
  assert.equal(late.profile.motion, "none");
  assert.ok(late.notes.length);
});

test("calls hide distractions", () => {
  const base = compile("90s arcade").profile;
  assert.equal(effective(base, { now: NOON, kind: "call" }).profile.access.hideDistractions, true);
});

test("composePlan picks the variant that suits the style", () => {
  assert.equal(composePlan(compile("90s arcade").profile, BAZAAR, { now: NOON }).variants.catalogue, "shelf");
  assert.equal(composePlan(compile("dyslexia friendly").profile, BAZAAR, { now: NOON }).variants.catalogue, "list");
});

test("a calm plan hides distractions and asks for chrome; Bazaar refuses the name with a reason", () => {
  const plan = composePlan(compile("calm").profile, BAZAAR, { now: NOON });
  assert.equal(plan.regions.ticker, "hide");
  assert.equal(plan.regions.brand, "hide");
  const r = checkPlan(plan, BAZAAR, { brand: "#c2410c" });
  assert.equal(r.applied.regions.ticker, "hide");
  assert.equal(r.applied.regions.brand, undefined);
  assert.equal(r.applied.attrs["data-v-header"], "slim");
  assert.equal(r.applied.regions.categories, "collapse");
  const brand = r.refused.find((x) => /name/i.test(x.asked));
  assert.match(brand.why, /which shop/);
});

test("Bazaar refuses a pixel body font and swaps in a readable one", () => {
  const plan = composePlan(compile("90s arcade").profile, BAZAAR, { now: NOON });
  plan.font.body = "pixel";
  const r = checkPlan(plan, BAZAAR);
  assert.equal(r.applied.attrs["data-osp-body"], "grotesk");
  assert.ok(r.refused.some((x) => /body text/.test(x.asked)));
});

test("the site fixes low-contrast colours itself", () => {
  const plan = composePlan(compile("90s arcade").profile, BAZAAR, { now: NOON });
  plan.palette.ink = plan.palette.ground;
  const r = checkPlan(plan, BAZAAR);
  assert.ok(contrast(r.applied.vars["--ink"], r.applied.vars["--ground"]) >= 4.5);
  assert.ok(r.refused.some((x) => /ink colour/.test(x.asked)));
});

test("unknown layouts and regions are refused or ignored, never painted", () => {
  const r = checkPlan({ variants: { catalogue: "carousel" }, regions: { prices: "hide" } }, BAZAAR);
  assert.equal(r.applied.attrs["data-v-catalogue"], undefined);
  assert.equal(r.applied.regions.prices, undefined);
  assert.ok(r.refused.some((x) => /carousel/.test(x.asked)));
});

test("planSchema is a valid action schema and accepts a real plan", () => {
  const schema = planSchema(BAZAAR);
  checkSchema(schema);
  const plan = composePlan(compile("90s arcade").profile, BAZAAR, { now: LATE });
  validateData(schema, JSON.parse(JSON.stringify(plan)));
  assert.throws(() => validateData(schema, { ...plan, script: "alert(1)" }));
  assert.throws(() => validateData(schema, { ...plan, variants: { catalogue: "carousel" } }));
});

test("normalizeContract survives an empty contract", () => {
  const c = normalizeContract(null);
  assert.equal(c.minContrast, 4.5);
  assert.deepEqual(checkPlan({}, null).granted, []);
});

const HUDDLE = JSON.parse(fs.readFileSync(new URL("../sites/huddle/style-contract.json", import.meta.url)));
const LOOP = JSON.parse(fs.readFileSync(new URL("../sites/loop/style-contract.json", import.meta.url)));

test("each site picks its own layout for the same style", () => {
  const arcade = compile("90s arcade").profile, calm = compile("calm").profile;
  assert.equal(composePlan(arcade, HUDDLE, { now: NOON }).variants.tiles, "strip");
  assert.equal(composePlan(arcade, LOOP, { now: NOON }).variants.player, "vinyl");
  assert.equal(composePlan(calm, HUDDLE, { now: NOON }).variants.tiles, "speaker");
  assert.equal(composePlan(calm, LOOP, { now: NOON }).variants.player, "minimal");
});

test("on a call, distractions go but the recording light and red Leave stay", () => {
  const plan = composePlan(compile("90s arcade").profile, HUDDLE, { now: NOON });
  assert.ok(plan.context.includes("On calls"));
  const r = checkPlan(plan, HUDDLE, { brand: "#d92d20" });
  assert.equal(r.applied.regions.reactions, "hide");
  assert.equal(r.applied.regions.sidechat, "hide");
  assert.equal(r.applied.regions.recording, undefined);
  assert.equal(r.applied.attrs["data-c-leave"], undefined);
  assert.ok(r.refused.some((x) => /recording/.test(x.asked) && /recorded/.test(x.why)));
  assert.ok(r.refused.some((x) => /Leave/.test(x.asked) && /Huddle's own colour/.test(x.instead)));
});

test("Loop Radio hides the upsell for a calm style but keeps the credits", () => {
  const r = checkPlan(composePlan(compile("calm").profile, LOOP, { now: NOON }), LOOP);
  assert.equal(r.applied.regions.upsell, "hide");
  assert.equal(r.applied.regions.credits, undefined);
  assert.ok(r.refused.some((x) => /credits/.test(x.asked)));
});

test("every site's contract gives a valid action schema", () => {
  for (const c of [BAZAAR, HUDDLE, LOOP]) checkSchema(planSchema(c));
});

test("a model's choices become a style, and bad values are dropped", async () => {
  const { choiceSchema, applyChoices } = await import("../osp/profile.js");
  checkSchema(choiceSchema());
  checkSchema(choiceSchema({ forVisit: true }));
  const choices = { mode: "dark", hue: 210, accentHue: 30, display: "serif", body: "hyperlegible", density: "airy", motion: "calm", readable: true, name: "Monsoon Sunday", notes: [{ word: "rainy", means: "a blue-grey ground" }] };
  validateData(choiceSchema(), choices);
  const { profile, notes } = applyChoices(null, choices);
  assert.equal(profile.name, "Monsoon Sunday");
  assert.equal(profile.seed.mode, "dark");
  assert.equal(profile.type.body, "hyperlegible");
  assert.equal(profile.access.minContrast, 7);
  assert.ok(contrast(profile.palette.ink, profile.palette.ground) >= 7);
  assert.equal(notes[0].word, "rainy");
  const bad = applyChoices(profile, { display: "comic", density: "huge", hue: "blue", body: "pixel", name: "" }).profile;
  assert.equal(bad.type.display, profile.type.display);
  assert.equal(bad.type.body, "hyperlegible");
  assert.equal(bad.density, "airy");
  assert.equal(bad.name, "Monsoon Sunday");
});

test("a site's own choice can only pick its layouts and hide more", async () => {
  const { adjustSchema, adjustPlan } = await import("../osp/plan.js");
  for (const c of [BAZAAR, HUDDLE, LOOP]) checkSchema(adjustSchema(c));
  const plan = composePlan(compile("90s arcade").profile, HUDDLE, { now: NOON });
  plan.regions.sidechat = "hide";
  const { plan: out, changes, why } = adjustPlan(plan, {
    variants: { tiles: "speaker", nope: "x" },
    regions: { sidechat: "collapse", reactions: "hide", recording: "hide" },
    why: "you said you're tired",
  }, HUDDLE);
  assert.equal(out.variants.tiles, "speaker");
  assert.equal(out.variants.nope, undefined);
  assert.equal(out.regions.sidechat, "hide");
  assert.ok(!changes.some((c) => /recording/i.test(c)));
  assert.ok(changes.some((c) => /speaker/.test(c)));
  assert.equal(why, "you said you're tired");
  const r = checkPlan(out, HUDDLE, { brand: "#d92d20" });
  assert.equal(r.applied.regions.recording, undefined);
});
