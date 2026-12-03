// Style profiles for the Open Style Protocol (OSP 0.1).
//
// A profile is the visitor's personal style. It lives only on the visitor's Uweb origin.
// It is small and readable: a colour "seed" (from which a full, contrast-checked palette
// is derived), type, density, shape, texture, motion, mood words, access needs and
// per-context rules. compile() turns plain words ("dark, cosy, like a 90s game") into a
// profile with a list of what each word changed, so people can see what was understood.
import { hsl, ensureContrast, contrast, round } from "./color.js";

export const OSP_VERSION = "0.1";

/** The closed vocabulary. Sites map each value to CSS with osp/kit.css. */
export const VOCAB = {
  font: ["grotesk", "serif", "pixel", "terminal", "rounded", "mono", "hyperlegible", "lexend", "system"],
  density: ["compact", "cosy", "airy"],
  shape: ["sharp", "soft", "round", "bevel"],
  texture: ["flat", "grain", "paper", "scanline", "grid"],
  motion: ["none", "calm", "lively"],
};

export const FONT_NAMES = {
  grotesk: "Space Grotesk", serif: "Fraunces", pixel: "Silkscreen", terminal: "VT323", rounded: "Nunito",
  mono: "IBM Plex Mono", hyperlegible: "Atkinson Hyperlegible", lexend: "Lexend", system: "System UI",
};

const BASE = {
  osp: OSP_VERSION,
  name: "Studio",
  words: "",
  seed: { mode: "light", hue: 250, tint: 18, accentHue: 250, accentSat: 85, accent2Hue: 170 },
  type: { display: "grotesk", body: "grotesk", scale: 1 },
  density: "cosy",
  shape: "soft",
  texture: "flat",
  motion: "calm",
  mood: [],
  access: { minContrast: 4.5, readable: false, largeTargets: false, hideDistractions: false },
  contexts: [
    { label: "Late at night", when: { after: "22:30", before: "06:00" }, change: { dim: 0.12, motion: "none" } },
    { label: "On calls", when: { kind: "call" }, change: { hideDistractions: true } },
  ],
};

export const PRESETS = [
  {
    id: "night-arcade", name: "Night arcade", words: ["arcade", "90s", "game", "games", "gamer", "retro", "pixel", "8-bit", "console"],
    seed: { mode: "dark", hue: 262, tint: 42, accentHue: 330, accentSat: 95, accent2Hue: 168 },
    type: { display: "pixel", body: "grotesk", scale: 1 }, density: "cosy", shape: "bevel", texture: "scanline", motion: "lively", mood: ["playful", "retro"],
  },
  {
    id: "paper-ink", name: "Paper and ink", words: ["paper", "book", "books", "notebook", "newspaper", "classic", "literary", "serif", "old", "vintage", "library"],
    seed: { mode: "light", hue: 40, tint: 38, accentHue: 222, accentSat: 62, accent2Hue: 8 },
    type: { display: "serif", body: "serif", scale: 1.02 }, density: "airy", shape: "sharp", texture: "paper", motion: "calm", mood: ["classic"],
  },
  {
    id: "still-water", name: "Still water", words: ["calm", "calmer", "zen", "quiet", "peaceful", "relax", "relaxing", "tired", "sea", "ocean", "soft", "gentle", "spa"],
    seed: { mode: "light", hue: 192, tint: 26, accentHue: 198, accentSat: 48, accent2Hue: 150 },
    type: { display: "rounded", body: "grotesk", scale: 1.02 }, density: "airy", shape: "soft", texture: "flat", motion: "none", mood: ["calm"],
    access: { hideDistractions: true },
  },
  {
    id: "clear-reading", name: "Clear reading", words: ["dyslexia", "dyslexic", "readable", "legible", "reading", "easy"],
    seed: { mode: "light", hue: 48, tint: 45, accentHue: 228, accentSat: 70, accent2Hue: 160 },
    type: { display: "lexend", body: "lexend", scale: 1.08 }, density: "airy", shape: "soft", texture: "flat", motion: "none", mood: ["readable"],
    access: { minContrast: 7, readable: true, hideDistractions: true },
  },
  {
    id: "forest-cabin", name: "Forest cabin", words: ["cosy", "cozy", "forest", "cabin", "warm", "nature", "wood", "woods", "autumn", "fireplace"],
    seed: { mode: "dark", hue: 150, tint: 24, accentHue: 36, accentSat: 88, accent2Hue: 95 },
    type: { display: "serif", body: "grotesk", scale: 1.02 }, density: "cosy", shape: "round", texture: "grain", motion: "calm", mood: ["cosy", "warm"],
  },
  {
    id: "neon-city", name: "Neon city", words: ["neon", "cyber", "cyberpunk", "futuristic", "future", "hacker", "synthwave", "tokyo", "terminal"],
    seed: { mode: "dark", hue: 232, tint: 55, accentHue: 186, accentSat: 98, accent2Hue: 305 },
    type: { display: "mono", body: "grotesk", scale: 1 }, density: "compact", shape: "sharp", texture: "grid", motion: "lively", mood: ["bold"],
  },
  {
    id: "big-plain", name: "Big and plain", words: ["big", "bigger", "large", "plain", "simple", "elderly", "grandma", "grandpa", "vision"],
    seed: { mode: "light", hue: 218, tint: 12, accentHue: 220, accentSat: 85, accent2Hue: 150 },
    type: { display: "hyperlegible", body: "hyperlegible", scale: 1.25 }, density: "airy", shape: "soft", texture: "flat", motion: "none", mood: ["plain"],
    access: { minContrast: 7, largeTargets: true, hideDistractions: true },
  },
  {
    id: "sunny", name: "Sunny day", words: ["sunny", "happy", "playful", "fun", "cheerful", "summer", "bubbly", "joyful"],
    seed: { mode: "light", hue: 46, tint: 85, accentHue: 12, accentSat: 88, accent2Hue: 200 },
    type: { display: "rounded", body: "rounded", scale: 1.02 }, density: "cosy", shape: "round", texture: "flat", motion: "lively", mood: ["playful"],
  },
];

const HUES = {
  pink: 330, magenta: 305, red: 355, crimson: 350, orange: 25, amber: 38, gold: 45, yellow: 50, lime: 95, green: 140,
  mint: 155, emerald: 150, teal: 172, cyan: 188, sky: 200, blue: 220, navy: 225, indigo: 245, purple: 272, violet: 280, lavender: 262, lilac: 285,
};

/**
 * Modifiers run after the preset. Each has a pattern over the words and a change.
 * Order matters: later ones win.
 */
const MODIFIERS = [
  { test: /\b(dark|night|midnight|black|dim|moody)\b/, why: "dark ground", apply: (p) => { p.seed.mode = "dark"; } },
  { test: /\b(light|bright|white|daylight|airy and light)\b/, why: "light ground", apply: (p) => { p.seed.mode = "light"; } },
  { test: /\b(90s|nineties|pixel|8-bit|8 bit|retro game|old internet|geocities)\b/, why: "pixel headings, bevelled buttons", apply: (p) => { p.type.display = "pixel"; p.shape = "bevel"; } },
  { test: /\b(terminal|hacker|command line|crt)\b/, why: "terminal type, scanlines", apply: (p) => { p.type.display = "terminal"; p.texture = "scanline"; } },
  { test: /\b(cosy|cozy|warm|snug)\b/, why: "warmer, rounder, cosier", apply: (p) => { p.density = "cosy"; if (p.shape !== "bevel") p.shape = "round"; p.seed.hue = (p.seed.hue + 360 - 20) % 360; p.seed.tint = Math.max(p.seed.tint, 30); } },
  { test: /\b(calm|calmer|quiet|zen|tired|peaceful|relax\w*|gentle|slow)\b/, why: "no motion, fewer distractions, more space", apply: (p) => { p.motion = "none"; p.density = "airy"; p.access.hideDistractions = true; p.seed.accentSat = Math.min(p.seed.accentSat, 60); if (p.texture === "scanline" || p.texture === "grid") p.texture = "flat"; } },
  { test: /\b(minimal|clean|focus\w*|simple|declutter\w*|no clutter|no ads)\b/, why: "hide distractions, flat surfaces", apply: (p) => { p.access.hideDistractions = true; p.texture = "flat"; } },
  { test: /\b(dyslexi\w*|readable|easy to read|legible)\b/, why: "reading font, wider spacing, high contrast", apply: (p) => { p.access.readable = true; p.type.body = "lexend"; if (p.type.display === "pixel" || p.type.display === "terminal") p.type.display = "lexend"; p.access.minContrast = 7; } },
  { test: /\b(big text|bigger text|large text|big|bigger|larger|low vision|hard to see)\b/, why: "bigger text and buttons", apply: (p) => { p.type.scale = Math.max(p.type.scale, 1.22); p.access.largeTargets = true; } },
  { test: /\b(compact|dense|tight|more on screen)\b/, why: "compact density", apply: (p) => { p.density = "compact"; } },
  { test: /\b(spacious|roomy|airy|breathing room)\b/, why: "airy density", apply: (p) => { p.density = "airy"; } },
  { test: /\b(no animation|no motion|still|reduce motion)\b/, why: "no motion", apply: (p) => { p.motion = "none"; } },
  { test: /\b(lively|bouncy|animated|energetic)\b/, why: "lively motion", apply: (p) => { p.motion = "lively"; } },
  { test: /\b(round|rounded|bubbly|soft corners)\b/, why: "round corners", apply: (p) => { p.shape = "round"; } },
  { test: /\b(sharp|brutal\w*|square|boxy)\b/, why: "sharp corners", apply: (p) => { p.shape = "sharp"; } },
  { test: /\b(grain|grainy|film|analog|analogue)\b/, why: "film grain", apply: (p) => { p.texture = "grain"; } },
  { test: /\b(pastel|muted|soft colou?rs?)\b/, why: "softer colours", apply: (p) => { p.seed.accentSat = Math.min(p.seed.accentSat, 55); p.seed.tint = Math.min(p.seed.tint, 30); } },
  { test: /\b(vivid|saturated|loud|bold colou?rs?)\b/, why: "vivid colours", apply: (p) => { p.seed.accentSat = 98; } },
  { test: /\b(serif|bookish|elegant)\b/, why: "serif type", apply: (p) => { p.type.display = "serif"; } },
];

export function words(text) {
  return String(text || "").toLowerCase().replace(/['’]/g, "").replace(/[^a-z0-9\- ]+/g, " ").replace(/\s+/g, " ").trim();
}

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

/** Score each preset by how many of its words appear. */
export function pickPreset(text) {
  const list = words(text).split(/[\s-]+/);
  let best = null, score = 0;
  for (const preset of PRESETS) {
    const s = preset.words.filter((w) => list.includes(w) || (w.includes(" ") && words(text).includes(w))).length;
    if (s > score) { best = preset; score = s; }
  }
  return best;
}

export function fromPreset(preset) {
  const p = clone(BASE);
  if (!preset) return finish(p);
  p.name = preset.name;
  p.preset = preset.id;
  Object.assign(p.seed, preset.seed);
  Object.assign(p.type, preset.type);
  for (const key of ["density", "shape", "texture", "motion"]) if (preset[key]) p[key] = preset[key];
  p.mood = [...(preset.mood || [])];
  Object.assign(p.access, preset.access || {});
  return finish(p);
}

/** Words that ask to change the current style rather than start a new one. */
export function isTweak(text) {
  const w = words(text).replace(/^(please|ok|okay|hey)\s+/, "");
  return /\bmake (it|everything|this|things|them)\b/.test(w) || /^(more|less|a bit|a little|slightly|now|also|but|and|im|tone|turn)\b/.test(w);
}

/**
 * Plain words to a profile.
 * :param options: base (the current profile) and tweak (true: change the base instead of
 *   starting over; default: guessed from the words, e.g. "make it calmer").
 * :return: {profile, notes}: notes says what each recognised word changed.
 */
export function compile(text, { base = null, tweak = undefined } = {}) {
  const clean = words(text);
  const changing = base && (tweak ?? isTweak(text));
  const preset = changing ? null : pickPreset(clean);
  const notes = [];
  const p = preset ? fromPreset(preset) : base ? clone(base) : fromPreset(null);
  if (preset) notes.push({ word: preset.words.find((w) => clean.split(/[\s-]+/).includes(w)) || preset.name, means: `starts from "${preset.name}"` });
  for (const mod of MODIFIERS) {
    const hit = mod.test.exec(clean);
    if (!hit) continue;
    mod.apply(p);
    const same = notes.find((n) => n.word === hit[0]);
    if (same) same.means += `; ${mod.why}`;
    else notes.push({ word: hit[0], means: mod.why });
  }
  const colour = Object.keys(HUES).filter((c) => new RegExp(`\\b${c}\\b`).test(clean));
  if (colour[0]) { p.seed.accentHue = HUES[colour[0]]; notes.push({ word: colour[0], means: `${colour[0]} accent` }); }
  if (colour[1]) { p.seed.accent2Hue = HUES[colour[1]]; notes.push({ word: colour[1], means: `${colour[1]} second accent` }); }
  p.words = String(text || "").trim().slice(0, 140);
  if (!preset && !notes.length) notes.push({ word: clean || "(nothing)", means: "no style words I know yet; kept your current style" });
  p.name = changing ? tweakName(base.name, notes) : nameFor(p, preset, colour[0]);
  p.mood = [...new Set([...p.mood, ...notes.map((n) => n.word).filter((w) => w.length > 2 && w.length < 16)])].slice(0, 6);
  return { profile: finish(p), notes };
}

function tweakName(name, notes) {
  const root = String(name || "My style").replace(/ \(.*\)$/, "");
  const word = notes[0]?.word;
  return word ? `${root} (${word})` : root;
}

function nameFor(p, preset, colour) {
  const base = preset?.name || (p.seed.mode === "dark" ? "Night" : "Day");
  if (!colour) return base;
  return `${base}, ${colour}`;
}

/** Derive the palette from the seed and check every pair that people read. */
export function palette(seed, minContrast = 4.5) {
  const { mode, hue, tint, accentHue, accentSat, accent2Hue } = seed;
  const dark = mode === "dark";
  const ground = dark ? hsl(hue, tint * 0.6, 9) : hsl(hue, tint * 0.7, 95.5);
  const surface = dark ? hsl(hue, tint * 0.55, 14) : hsl(hue, tint * 0.5, 99);
  const line = dark ? hsl(hue, tint * 0.45, 26) : hsl(hue, tint * 0.4, 84);
  const ink = ensureContrast(dark ? hsl(hue, 18, 94) : hsl(hue, 35, 12), ground, Math.max(minContrast, 7));
  const muted = ensureContrast(dark ? hsl(hue, 14, 72) : hsl(hue, 14, 36), ground, Math.min(minContrast, 7));
  const accent = ensureContrast(dark ? hsl(accentHue, accentSat, 66) : hsl(accentHue, accentSat, 44), ground, 3);
  const accent2 = ensureContrast(dark ? hsl(accent2Hue, accentSat * 0.85, 60) : hsl(accent2Hue, accentSat * 0.85, 38), ground, 3);
  return { ground, surface, ink, muted, accent, accent2, line };
}

/** Fill in derived values and clamp everything to the vocabulary. */
export function finish(p) {
  p.osp = OSP_VERSION;
  p.type.scale = round(Math.min(1.4, Math.max(0.9, Number(p.type.scale) || 1)));
  for (const [key, list] of Object.entries({ density: VOCAB.density, shape: VOCAB.shape, texture: VOCAB.texture, motion: VOCAB.motion })) {
    if (!list.includes(p[key])) p[key] = BASE[key];
  }
  if (!VOCAB.font.includes(p.type.display)) p.type.display = BASE.type.display;
  if (!VOCAB.font.includes(p.type.body)) p.type.body = BASE.type.body;
  p.access.minContrast = p.access.minContrast >= 7 ? 7 : 4.5;
  p.palette = palette(p.seed, p.access.minContrast);
  return p;
}

/** Validate untrusted input (from storage or an agent) into a clean profile. */
export function normalize(input) {
  const p = clone(BASE);
  if (!input || typeof input !== "object") return finish(p);
  if (typeof input.name === "string") p.name = input.name.slice(0, 40);
  if (typeof input.words === "string") p.words = input.words.slice(0, 140);
  if (typeof input.preset === "string") p.preset = input.preset.slice(0, 40);
  if (input.seed && typeof input.seed === "object") {
    p.seed.mode = input.seed.mode === "dark" ? "dark" : "light";
    for (const key of ["hue", "accentHue", "accent2Hue"]) if (Number.isFinite(input.seed[key])) p.seed[key] = ((input.seed[key] % 360) + 360) % 360;
    for (const key of ["tint", "accentSat"]) if (Number.isFinite(input.seed[key])) p.seed[key] = Math.min(100, Math.max(0, input.seed[key]));
  }
  if (input.type && typeof input.type === "object") Object.assign(p.type, pick(input.type, ["display", "body", "scale"]));
  for (const key of ["density", "shape", "texture", "motion"]) if (typeof input[key] === "string") p[key] = input[key];
  if (Array.isArray(input.mood)) p.mood = input.mood.filter((m) => typeof m === "string").map((m) => m.slice(0, 20)).slice(0, 6);
  if (input.access && typeof input.access === "object") {
    p.access.minContrast = Number(input.access.minContrast) || 4.5;
    for (const key of ["readable", "largeTargets", "hideDistractions"]) p.access[key] = input.access[key] === true;
  }
  if (Array.isArray(input.contexts)) p.contexts = input.contexts.slice(0, 6);
  return finish(p);
}

function pick(obj, keys) {
  return Object.fromEntries(keys.filter((k) => k in obj).map((k) => [k, obj[k]]));
}

function minutes(hhmm) {
  const [h, m] = String(hhmm).split(":").map(Number);
  return h * 60 + (m || 0);
}

/**
 * The profile as it applies right now, on one kind of site, with notes for each
 * context rule that fired. `now` is a Date; `kind` is the site's kind from its contract.
 */
export function effective(profile, { now = new Date(), kind = "" } = {}) {
  const p = clone(profile);
  const notes = [];
  p.dim = 0;
  const t = now.getHours() * 60 + now.getMinutes();
  for (const rule of profile.contexts || []) {
    const w = rule.when || {};
    let on = true;
    if (w.kind && w.kind !== kind) on = false;
    if (w.after) {
      const a = minutes(w.after), b = minutes(w.before || "24:00");
      on = on && (a <= b ? t >= a && t < b : t >= a || t < b);
    }
    if (!on) continue;
    const c = rule.change || {};
    if (Number.isFinite(c.dim)) p.dim = Math.min(0.3, Math.max(0, c.dim));
    if (c.motion) p.motion = c.motion;
    if (c.hideDistractions) p.access.hideDistractions = true;
    if (c.density) p.density = c.density;
    notes.push(rule.label || "context rule");
  }
  return { profile: finish(p), notes };
}

export function describe(profile) {
  const f = FONT_NAMES;
  return [
    `${profile.seed.mode === "dark" ? "Dark" : "Light"} ground`,
    `${f[profile.type.display]} headings`,
    `${f[profile.type.body]} text`,
    `${profile.density} spacing`,
    `${profile.shape} corners`,
    profile.texture !== "flat" ? `${profile.texture} texture` : "flat surfaces",
    profile.motion === "none" ? "no motion" : `${profile.motion} motion`,
    profile.access.hideDistractions ? "hides distractions" : "",
    profile.access.readable ? "reading-friendly" : "",
    profile.access.largeTargets ? "big buttons" : "",
  ].filter(Boolean);
}

export { contrast };

/**
 * What an AI model may choose when it reads fuzzy words ("like a rainy Sunday in
 * Mumbai"). Every field is a closed word list or a bounded number: the model never
 * writes colours or CSS. Hues become a palette through palette(), which checks contrast,
 * so no choice can make text unreadable or break a site's layout.
 * :param options: forVisit true leaves out base and name (a lend-time tweak keeps the style).
 */
export function choiceSchema({ forVisit = false } = {}) {
  const word = (list, description) => ({ type: "string", enum: list, description });
  const angle = (description) => ({ type: "integer", minimum: 0, maximum: 359, description });
  const properties = {
    mode: word(["light", "dark"], "Light or dark ground."),
    hue: angle("Hue of the ground and surfaces, 0-359 (0 red, 30 orange, 50 yellow, 120 green, 190 teal, 220 blue, 270 purple, 320 pink)."),
    tint: { type: "integer", minimum: 0, maximum: 100, description: "How much colour the ground carries: 0 grey, 100 vivid." },
    accentHue: angle("Hue of the main accent (buttons, links)."),
    accent2Hue: angle("Hue of the second accent."),
    accentSat: { type: "integer", minimum: 20, maximum: 100, description: "Accent saturation: 20 muted, 100 neon." },
    display: word(VOCAB.font, "Heading font: grotesk, serif, pixel, terminal, rounded, mono, hyperlegible, lexend, system."),
    body: word(VOCAB.font, "Body text font. Prefer a readable one."),
    scale: { type: "number", minimum: 0.9, maximum: 1.4, description: "Text size, 1 is normal." },
    density: word(VOCAB.density, "Spacing."),
    shape: word(VOCAB.shape, "Corners."),
    texture: word(VOCAB.texture, "Surface texture."),
    motion: word(VOCAB.motion, "How much things move."),
    readable: { type: "boolean", description: "Reading-friendly text (dyslexia, tired eyes)." },
    largeTargets: { type: "boolean", description: "Bigger buttons." },
    hideDistractions: { type: "boolean", description: "Ask sites to hide banners, tickers and other noise." },
    notes: {
      type: "array", maxItems: 6, description: "How you read the words: one entry per word or phrase you used.",
      items: { type: "object", additionalProperties: false, required: ["word", "means"], properties: { word: { type: "string", maxLength: 40 }, means: { type: "string", maxLength: 90 } } },
    },
  };
  if (!forVisit) {
    properties.base = word(PRESETS.map((p) => p.id), "Optional preset to start from before your other choices.");
    properties.name = { type: "string", maxLength: 40, description: "A short, evocative name for the style." };
  }
  return { type: "object", additionalProperties: false, properties };
}

/**
 * Apply a model's choices to a profile. Untrusted input: every value is checked again,
 * unknown values are dropped, and normalize() rebuilds the palette with contrast checks.
 * :return: {profile, notes}
 */
export function applyChoices(profile, choices) {
  const c = choices && typeof choices === "object" ? choices : {};
  const preset = typeof c.base === "string" ? PRESETS.find((p) => p.id === c.base) : null;
  const p = preset ? fromPreset(preset) : clone(profile || fromPreset(null));
  const angle = (v) => (Number.isInteger(v) ? ((v % 360) + 360) % 360 : null);
  const pct = (v, lo = 0) => (Number.isFinite(v) ? Math.min(100, Math.max(lo, Math.round(v))) : null);
  if (c.mode === "light" || c.mode === "dark") p.seed.mode = c.mode;
  for (const key of ["hue", "accentHue", "accent2Hue"]) if (angle(c[key]) !== null) p.seed[key] = angle(c[key]);
  if (pct(c.tint) !== null) p.seed.tint = pct(c.tint);
  if (pct(c.accentSat, 20) !== null) p.seed.accentSat = pct(c.accentSat, 20);
  if (VOCAB.font.includes(c.display)) p.type.display = c.display;
  // Pixel lettering is for headings only: long text in it is hard to read.
  if (VOCAB.font.includes(c.body) && c.body !== "pixel") p.type.body = c.body;
  if (Number.isFinite(c.scale)) p.type.scale = c.scale;
  for (const key of ["density", "shape", "texture", "motion"]) if (VOCAB[key].includes(c[key])) p[key] = c[key];
  for (const key of ["readable", "largeTargets", "hideDistractions"]) if (typeof c[key] === "boolean") p.access[key] = c[key];
  if (c.readable === true) p.access.minContrast = 7;
  if (typeof c.name === "string" && c.name.trim()) p.name = c.name.trim().slice(0, 40);
  const notes = (Array.isArray(c.notes) ? c.notes : [])
    .filter((n) => n && typeof n.word === "string" && typeof n.means === "string")
    .slice(0, 6).map((n) => ({ word: n.word.slice(0, 40), means: n.means.slice(0, 90) }));
  p.mood = [...new Set([...(p.mood || []), ...notes.map((n) => n.word.toLowerCase()).filter((w) => w.length > 2 && w.length < 16)])].slice(0, 6);
  if (preset) p.preset = preset.id;
  return { profile: normalize(p), notes };
}
