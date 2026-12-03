// The passport store: which facts a request is about, cleaning, profiles, migration.
import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";

const memory = new Map();
globalThis.localStorage = {
  getItem: (k) => (memory.has(k) ? memory.get(k) : null),
  setItem: (k, v) => memory.set(k, String(v)),
  removeItem: (k) => memory.delete(k),
};
const { PassportStore, SAMPLES, showValue } = await import("../sites/passport/passport-store.js");

beforeEach(() => memory.clear());

const TIFFIN = "Dinner at a veg restaurant: diet, allergies, foods to avoid, meal budget, language?";
const KURTA = "Clothes shopping for a kurta: clothing size, favourite colours, clothes budget, language?";

test("a food request is about food facts only", () => {
  const keys = PassportStore.relevantKeys(TIFFIN, SAMPLES.asha.facts);
  assert.deepEqual(keys, ["diet", "allergies", "avoid", "meal_budget", "language"]);
});

test("a clothes request is about clothes facts only", () => {
  const keys = PassportStore.relevantKeys(KURTA, SAMPLES.asha.facts);
  assert.deepEqual(keys, ["clothing_size", "colours", "clothes_budget", "language"]);
});

test("a budget fact needs both its subject and a budget word", () => {
  assert.deepEqual(PassportStore.relevantKeys("What's your budget?", SAMPLES.asha.facts), []);
  assert.ok(!PassportStore.relevantKeys("Dinner tonight", SAMPLES.asha.facts).includes("meal_budget"));
});

test("only facts the profile has are relevant", () => {
  assert.deepEqual(PassportStore.relevantKeys(TIFFIN, { diet: "jain" }), ["diet"]);
});

test("clean drops empty values and unknown keys, and normalises", () => {
  const clean = PassportStore.clean({ diet: " jain ", allergies: "Peanut, , peanut, Sesame", meal_budget: "299.6", clothes_budget: "-5", name: "Asha", colours: [] });
  assert.deepEqual(clean, { diet: "jain", allergies: ["peanut", "sesame"], meal_budget: 300 });
});

test("profiles: add, switch, rename and remove", () => {
  PassportStore.loadSample("asha");
  assert.equal(PassportStore.active().name, "Asha");
  const id = PassportStore.addProfile("Aai", { diet: "jain" });
  assert.equal(PassportStore.active().id, id);
  assert.deepEqual(PassportStore.facts(), { diet: "jain" });
  PassportStore.renameProfile(id, "Mother");
  assert.equal(PassportStore.active().name, "Mother");
  assert.ok(PassportStore.removeProfile(id));
  assert.equal(PassportStore.active().name, "Asha");
  assert.equal(PassportStore.removeProfile(PassportStore.active().id), false, "the last profile stays");
});

test("v1 passports migrate to profiles", () => {
  memory.set("agent-passport-v1", JSON.stringify({ facts: { diet: "jain", max_price: 300, sizes: { kurta: "L", shoe: "UK 9" } }, log: [{ site: "a", keys: ["diet"] }] }));
  const data = PassportStore.read();
  assert.deepEqual(data.profiles[0].facts, { diet: "jain", meal_budget: 300, clothing_size: "L" });
  assert.equal(data.log[0].site, "a");
});

test("a broken store starts fresh instead of failing", () => {
  memory.set("agent-passport-v2", "{not json");
  assert.equal(PassportStore.read().profiles.length, 1);
});

test("the log keeps which keys went where, newest first", () => {
  PassportStore.logDisclosure({ site: "one", keys: ["diet"] });
  PassportStore.logDisclosure({ site: "two", keys: [] });
  assert.deepEqual(PassportStore.read().log.map((e) => e.site), ["two", "one"]);
});

test("values read well", () => {
  assert.equal(showValue("meal_budget", 300), "₹300 per dish");
  assert.equal(showValue("allergies", ["peanut", "dairy"]), "peanut, dairy");
  assert.equal(showValue("diet", "jain"), "Jain");
});

test("stems match at the start of a word only", () => {
  assert.deepEqual(PassportStore.relevantKeys("A great seat by the window, language?", SAMPLES.asha.facts), ["language"]);
  assert.ok(PassportStore.relevantKeys("What do you like eating?", SAMPLES.asha.facts).includes("diet"));
});
