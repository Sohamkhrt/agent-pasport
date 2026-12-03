// The visitor's passport. It lives only in this origin's localStorage, on the visitor's
// device. Nothing here is published: the passport's network file holds rules only.

const KEY = "agent-passport-v2";
const LEGACY_KEY = "agent-passport-v1";

const FOOD = ["food", "eat", "menu", "dinner", "lunch", "breakfast", "restaurant", "order", "meal", "dish", "tiffin", "cook", "recipe", "grocer"];
const CLOTHES = ["cloth", "kurta", "shirt", "dress", "wear", "outfit", "fashion", "size", "fit", "saree", "garment"];
const BUDGET = ["budget", "price", "spend", "cost", "afford", "cheap"];

/** Every fact a passport can hold, in the order the editor and the window show them. */
export const FIELDS = [
  { key: "diet", label: "Diet", group: "Food", kind: "choice", options: ["vegetarian", "jain", "vegan", "eggetarian", "non-vegetarian"] },
  { key: "allergies", label: "Allergies", group: "Food", kind: "list", suggestions: ["peanut", "dairy", "gluten", "sesame", "soy", "tree nut", "shellfish"] },
  { key: "avoid", label: "Foods you avoid", group: "Food", kind: "list", suggestions: ["onion", "garlic", "potato", "mushroom", "egg", "coriander"] },
  { key: "meal_budget", label: "Meal budget", unit: "₹ per dish", group: "Food", kind: "number" },
  { key: "clothing_size", label: "Clothing size", group: "Clothes", kind: "choice", options: ["S", "M", "L", "XL", "XXL"] },
  { key: "colours", label: "Favourite colours", group: "Clothes", kind: "list", suggestions: ["indigo", "maroon", "mustard", "white", "black", "teal", "rust"] },
  { key: "clothes_budget", label: "Clothes budget", unit: "₹ per item", group: "Clothes", kind: "number" },
  { key: "language", label: "Reply language", group: "Everywhere", kind: "choice", options: ["English", "Hindi", "Marathi", "Tamil", "Telugu", "Bengali", "Gujarati", "Kannada"] },
];

export const LABELS = Object.fromEntries(FIELDS.map((f) => [f.key, f.label]));

/** Which facts a request is about. A shop asks in plain words; each rule must match a
 * word that starts with one of its stems (so "eat" matches "eating", not "great"). */
const TOPICS = {
  diet: [FOOD.concat(["diet", "veg", "jain"])],
  allergies: [FOOD.concat(["allerg", "medicine", "pharmacy"])],
  avoid: [FOOD.concat(["avoid", "ingredient"])],
  meal_budget: [FOOD, BUDGET],
  clothing_size: [CLOTHES],
  colours: [CLOTHES.concat(["colour", "color"])],
  clothes_budget: [CLOTHES, BUDGET],
  language: [["language", "reply", "speak", "translat"]],
};

export const SAMPLES = {
  asha: {
    name: "Asha",
    facts: { diet: "jain", allergies: ["peanut"], avoid: ["onion", "garlic"], meal_budget: 300, clothing_size: "L", colours: ["indigo", "mustard"], clothes_budget: 1600, language: "Marathi" },
  },
  rohan: {
    name: "Rohan",
    facts: { diet: "vegan", allergies: ["gluten"], meal_budget: 250, clothing_size: "M", colours: ["black", "teal"], clothes_budget: 2000, language: "English" },
  },
};

/** For tests and old links: the v1 sample, one flat facts object. */
export const SAMPLE = SAMPLES.asha.facts;

function uid() {
  return Math.random().toString(36).slice(2, 10);
}

export class PassportStore {
  static empty() {
    const id = uid();
    return { version: 2, activeId: id, profiles: [{ id, name: "Me", facts: {} }], log: [] };
  }

  static read() {
    try {
      const raw = localStorage.getItem(KEY);
      if (raw) return PassportStore.valid(JSON.parse(raw));
      const legacy = JSON.parse(localStorage.getItem(LEGACY_KEY) || "null");
      if (legacy) return PassportStore.migrate(legacy);
    } catch { /* unreadable: start fresh */ }
    return PassportStore.empty();
  }

  static valid(data) {
    if (!data || !Array.isArray(data.profiles) || !data.profiles.length) return PassportStore.empty();
    if (!data.profiles.some((p) => p.id === data.activeId)) data.activeId = data.profiles[0].id;
    data.log = Array.isArray(data.log) ? data.log : [];
    return data;
  }

  /** v1 kept one flat facts object with max_price and sizes. */
  static migrate(v1) {
    const data = PassportStore.empty();
    const f = { ...(v1.facts || {}) };
    if (f.max_price) { f.meal_budget = f.max_price; delete f.max_price; }
    if (f.sizes?.kurta) f.clothing_size = f.sizes.kurta;
    delete f.sizes;
    data.profiles[0].facts = PassportStore.clean(f);
    data.log = (v1.log || []).map((e) => ({ ...e, profile: "Me" }));
    return data;
  }

  static write(data) {
    localStorage.setItem(KEY, JSON.stringify(data));
    try { localStorage.removeItem(LEGACY_KEY); } catch { /* ignore */ }
  }

  static active(data = PassportStore.read()) {
    return data.profiles.find((p) => p.id === data.activeId) || data.profiles[0];
  }

  static facts(profileId) {
    const data = PassportStore.read();
    const profile = profileId ? data.profiles.find((p) => p.id === profileId) : PassportStore.active(data);
    return profile?.facts || {};
  }

  /** Drop empty values and unknown keys, and normalise lists and numbers. */
  static clean(facts) {
    const out = {};
    for (const field of FIELDS) {
      let value = facts[field.key];
      if (field.kind === "list") {
        value = (Array.isArray(value) ? value : String(value || "").split(","))
          .map((v) => String(v).trim().toLowerCase()).filter(Boolean);
        value = [...new Set(value)];
        if (value.length) out[field.key] = value;
      } else if (field.kind === "number") {
        const n = Math.round(Number(value));
        if (Number.isFinite(n) && n > 0) out[field.key] = n;
      } else if (value !== undefined && value !== null && String(value).trim()) {
        out[field.key] = String(value).trim();
      }
    }
    return out;
  }

  static saveFacts(facts, profileId) {
    const data = PassportStore.read();
    const profile = data.profiles.find((p) => p.id === (profileId || data.activeId)) || data.profiles[0];
    profile.facts = PassportStore.clean(facts);
    PassportStore.write(data);
    return profile.facts;
  }

  static addProfile(name, facts = {}) {
    const data = PassportStore.read();
    const id = uid();
    data.profiles.push({ id, name: String(name || "New profile").slice(0, 40), facts: PassportStore.clean(facts) });
    data.activeId = id;
    PassportStore.write(data);
    return id;
  }

  static renameProfile(id, name) {
    const data = PassportStore.read();
    const profile = data.profiles.find((p) => p.id === id);
    if (profile) profile.name = String(name || profile.name).trim().slice(0, 40) || profile.name;
    PassportStore.write(data);
  }

  static removeProfile(id) {
    const data = PassportStore.read();
    if (data.profiles.length <= 1) return false;
    data.profiles = data.profiles.filter((p) => p.id !== id);
    if (data.activeId === id) data.activeId = data.profiles[0].id;
    PassportStore.write(data);
    return true;
  }

  static setActive(id) {
    const data = PassportStore.read();
    if (data.profiles.some((p) => p.id === id)) data.activeId = id;
    PassportStore.write(data);
  }

  /** Load a sample persona into the active profile, renaming an untouched "Me". */
  static loadSample(which) {
    const sample = SAMPLES[which] || SAMPLES.asha;
    const data = PassportStore.read();
    const profile = PassportStore.active(data);
    profile.facts = PassportStore.clean(sample.facts);
    if (profile.name === "Me" || Object.values(SAMPLES).some((s) => s.name === profile.name)) profile.name = sample.name;
    PassportStore.write(data);
  }

  /** The keys a request is about, limited to facts this profile has. */
  static relevantKeys(request, facts = PassportStore.facts()) {
    const text = String(request || "").toLowerCase();
    return FIELDS.map((f) => f.key).filter((key) => key in facts
      && TOPICS[key].every((words) => words.some((word) => new RegExp(`\\b${word}`).test(text))));
  }

  static logDisclosure(entry) {
    const data = PassportStore.read();
    data.log = [{ at: new Date().toISOString(), ...entry }, ...data.log].slice(0, 100);
    PassportStore.write(data);
  }

  static clearLog() {
    const data = PassportStore.read();
    data.log = [];
    PassportStore.write(data);
  }

  static clear() {
    localStorage.removeItem(KEY);
    localStorage.removeItem(LEGACY_KEY);
  }
}

/** A fact's value in words, for the editor, the window and the log. */
export function showValue(key, value) {
  const field = FIELDS.find((f) => f.key === key);
  if (Array.isArray(value)) return value.join(", ");
  if (field?.kind === "number") return `₹${Number(value).toLocaleString("en-IN")}${field.unit ? ` ${field.unit.replace(/^₹ /, "")}` : ""}`;
  if (key === "diet") return String(value).charAt(0).toUpperCase() + String(value).slice(1);
  return String(value);
}
