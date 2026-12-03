// The shops' own rules for what fits a visitor, used by both the page and the assistant.
import { test } from "node:test";
import assert from "node:assert/strict";
import { TiffinPage, MENU } from "../sites/tiffin/script.js";
import { KurtaPage, CATALOG } from "../sites/kurta/script.js";

const dish = (id) => MENU.find((d) => d.id === id);
const kurta = (id) => CATALOG.find((k) => k.id === id);

test("Tiffin: allergies and avoided foods grey a dish, with every reason", () => {
  const page = new TiffinPage();
  page.applyPreferences({ allergies: ["peanuts"], avoid: ["onion"] });
  assert.deepEqual(page.fit(dish("peanut-poha")).reasons, ["Has peanut", "Has onion"]);
  assert.ok(page.fit(dish("jain-thali")).ok);
});

test("Tiffin: Jain, vegan and budget rules", () => {
  const page = new TiffinPage();
  assert.deepEqual(page.fit(dish("misal-pav"), { diet: "jain" }).reasons, ["Not Jain"]);
  assert.ok(!page.fit(dish("jain-thali"), { diet: "vegan" }).ok, "dairy is not vegan");
  assert.ok(page.fit(dish("chana-masala"), { diet: "vegan" }).ok);
  assert.deepEqual(page.fit(dish("paneer-tikka"), { max_price: 300 }).reasons.at(-1), "Over ₹300");
});

test("Tiffin: Asha's facts leave three dishes, and the summary says so", () => {
  const page = new TiffinPage();
  const result = page.applyPreferences({ diet: "jain", allergies: ["peanut"], avoid: ["onion", "garlic"], max_price: 300 });
  assert.match(result.summary, /^3 of 8 dishes fit: Jain Thali, Moong Dal Khichdi, Methi Thepla Combo\.$/);
});

test("Tiffin: 'none' as a diet applies nothing, and clearing restores the menu", () => {
  const page = new TiffinPage();
  page.applyPreferences({ diet: "none" });
  assert.equal(page.preferences, null);
  page.applyPreferences({ max_price: 100 });
  page.clearPreferences();
  assert.ok(MENU.every((d) => page.fit(d).ok));
});

test("Tiffin: cart, order check and order", () => {
  const page = new TiffinPage();
  assert.equal(page.checkOrder().ok, false);
  assert.equal(page.addItem("nope").ok, false);
  page.addItem("jain-thali", 2);
  page.addItem("dal-khichdi", 1);
  assert.equal(page.total(), 670);
  const order = page.placeOrder();
  assert.equal(order.ok, true);
  assert.equal(order.total, "₹670");
  assert.equal(page.cart.size, 0);
});

test("Kurta: size stock, budget and colour", () => {
  const page = new KurtaPage();
  const prefs = { size: "L", colours: ["indigo"], max_price: 1600 };
  assert.deepEqual(page.fit(kurta("maroon-chanderi"), prefs).reasons, ["No L in stock", "Over ₹1600"]);
  assert.equal(page.fit(kurta("indigo-block"), prefs).liked, true);
  assert.deepEqual(page.fit(kurta("black-linen"), { avoid_colours: ["black"] }).reasons, ["You avoid black"]);
});

test("Kurta: favourite colours rank first among the kurtas that fit", () => {
  const page = new KurtaPage();
  page.applyPreferences({ size: "l", colours: ["Mustard"], max_price: 1600 });
  assert.equal(page.preferences.size, "L");
  assert.equal(page.sorted()[0].item.id, "mustard-khadi");
});

test("Kurta: adding needs a size in stock", () => {
  const page = new KurtaPage();
  assert.match(page.addItem("indigo-block").reason, /Choose a size/);
  assert.match(page.addItem("indigo-block", "XXL").reason, /out of stock/);
  assert.equal(page.addItem("indigo-block", "M").ok, true);
  assert.equal(page.cartLines()[0].size, "M");
});
