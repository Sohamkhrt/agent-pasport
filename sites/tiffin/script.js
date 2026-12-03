// Tiffin Corner page logic. The page's own buttons and the assistant's site actions both
// call App.page, so the rules for what fits a visitor live in one place.

export const MENU = [
  { id: "jain-thali", name: "Jain Thali", emoji: "🍱", price: 260, desc: "Dal, two sabzis, phulka, rice and kheer. Made without onion, garlic or root vegetables.", tags: ["jain"], allergens: ["dairy"], contains: [] },
  { id: "dal-khichdi", name: "Moong Dal Khichdi", emoji: "🥣", price: 150, desc: "Soft moong dal and rice with ghee and a side of papad.", tags: ["jain", "comfort"], allergens: ["dairy"], contains: [] },
  { id: "peanut-poha", name: "Kanda Poha", emoji: "🍚", price: 90, desc: "Flattened rice with onion, curry leaves and roasted peanuts.", tags: ["vegan"], allergens: ["peanut"], contains: ["onion"] },
  { id: "sabudana-khichdi", name: "Sabudana Khichdi", emoji: "🥜", price: 120, desc: "Tapioca pearls with crushed peanuts and green chilli. A fasting favourite.", tags: ["jain", "fasting"], allergens: ["peanut"], contains: ["potato"] },
  { id: "paneer-tikka", name: "Paneer Tikka Platter", emoji: "🍢", price: 340, desc: "Tandoor paneer, onion rings and mint chutney.", tags: [], allergens: ["dairy"], contains: ["onion", "garlic"] },
  { id: "misal-pav", name: "Misal Pav", emoji: "🌶️", price: 140, desc: "Spicy sprouts curry with farsan, onion and soft pav.", tags: ["vegan-option"], allergens: ["gluten"], contains: ["onion", "garlic"] },
  { id: "thepla-combo", name: "Methi Thepla Combo", emoji: "🫓", price: 180, desc: "Three methi theplas with chhundo and dahi.", tags: ["jain"], allergens: ["gluten", "dairy"], contains: [] },
  { id: "chana-masala", name: "Chana Masala Bowl", emoji: "🍛", price: 210, desc: "Chickpeas in tomato gravy with jeera rice. No dairy.", tags: ["vegan"], allergens: [], contains: ["onion", "garlic"] },
];

const TAG_LABELS = { jain: "Jain", vegan: "Vegan", fasting: "Fasting", comfort: "Comfort", "vegan-option": "Vegan on request" };

export class TiffinPage {
  constructor() {
    this.cart = new Map();
    this.version = 0;
    this.preferences = null;
    this.orders = 0;
  }

  catalogIds() {
    return MENU.map((item) => item.id);
  }

  /** Whether a dish fits the applied preferences, with every reason when it does not. */
  fit(item, prefs = this.preferences) {
    if (!prefs) return { ok: true, reasons: [] };
    const reasons = [];
    const avoid = [...(prefs.allergies || []), ...(prefs.avoid || [])].map((x) => String(x).toLowerCase().trim());
    for (const thing of [...item.allergens, ...item.contains]) {
      if (avoid.some((a) => a && (thing === a || thing.startsWith(a) || a.startsWith(thing)))) reasons.push(`Has ${thing}`);
    }
    const diet = String(prefs.diet || "").toLowerCase();
    if (diet === "jain" && !item.tags.includes("jain")) reasons.push("Not Jain");
    if (diet === "vegan" && (item.allergens.includes("dairy") || !/vegan/.test(item.tags.join(" ")))) reasons.push("Not vegan");
    if (prefs.max_price && item.price > prefs.max_price) reasons.push(`Over ₹${prefs.max_price}`);
    return { ok: reasons.length === 0, reasons: [...new Set(reasons)] };
  }

  getState() {
    return {
      ok: true,
      menu: MENU.map(({ emoji, ...item }) => ({ ...item, fits: this.fit(item) })),
      preferences: this.preferences,
      cart: this.cartLines(),
      total: this.total(),
      version: this.version,
    };
  }

  applyPreferences(prefs) {
    const clean = {};
    if (prefs.diet && !/^(none|any|no)$/i.test(prefs.diet)) clean.diet = String(prefs.diet).toLowerCase();
    for (const key of ["allergies", "avoid"]) {
      const list = (prefs[key] || []).map((x) => String(x).toLowerCase().trim()).filter(Boolean);
      if (list.length) clean[key] = list;
    }
    if (Number(prefs.max_price) > 0) clean.max_price = Math.round(Number(prefs.max_price));
    if (prefs.language) clean.language = String(prefs.language);
    this.preferences = Object.keys(clean).length ? clean : null;
    this.version += 1;
    this.render({ animate: true });
    this.emit();
    const fits = MENU.filter((item) => this.fit(item).ok).map((item) => item.name);
    return { ...this.getState(), summary: `${fits.length} of ${MENU.length} dishes fit: ${fits.join(", ") || "none"}.` };
  }

  clearPreferences() {
    this.preferences = null;
    this.version += 1;
    this.render({ animate: true });
    this.emit();
  }

  emit() {
    if (typeof document !== "undefined") document.dispatchEvent(new CustomEvent("shop:preferences", { detail: this.preferences }));
  }

  addItem(id, quantity = 1) {
    const item = MENU.find((dish) => dish.id === id);
    if (!item) return { ok: false, reason: `No dish called ${id}.` };
    this.cart.set(id, (this.cart.get(id) || 0) + quantity);
    this.version += 1;
    this.render();
    return { ...this.getState(), added: `${quantity} × ${item.name}` };
  }

  setQuantity(id, quantity) {
    if (quantity <= 0) this.cart.delete(id);
    else this.cart.set(id, quantity);
    this.version += 1;
    this.render();
  }

  cartLines() {
    return [...this.cart].map(([id, quantity]) => {
      const item = MENU.find((dish) => dish.id === id);
      return { id, name: item.name, quantity, price: item.price, line_total: item.price * quantity };
    });
  }

  total() {
    return this.cartLines().reduce((sum, line) => sum + line.line_total, 0);
  }

  /** The order check, shared by the page's button and the assistant's dialog. */
  checkOrder() {
    if (!this.cart.size) return { ok: false, reason: "The cart is empty. Add a dish first." };
    const lines = this.cartLines();
    return { ok: true, items: lines.map((l) => `${l.quantity} × ${l.name}`).join(", "), total: `₹${this.total()}` };
  }

  placeOrder() {
    const check = this.checkOrder();
    if (!check.ok) return check;
    this.orders += 1;
    const number = `TC-${1040 + this.orders}`;
    const placed = { ok: true, order: number, items: check.items, total: check.total, note: "Demo shop: nothing is charged and nothing is delivered." };
    this.cart.clear();
    this.version += 1;
    this.render();
    if (typeof document !== "undefined") document.dispatchEvent(new CustomEvent("shop:order", { detail: placed }));
    return placed;
  }

  // ---- rendering ----

  render({ animate = false } = {}) {
    if (typeof document === "undefined") return;
    const update = () => { this.renderMenu(); this.renderCart(); };
    if (animate && document.startViewTransition && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
      document.startViewTransition(update);
    } else {
      update();
    }
  }

  renderMenu() {
    const root = document.querySelector("#menu");
    if (!root) return;
    const rows = MENU.map((item) => ({ item, fit: this.fit(item) }));
    const good = rows.filter((r) => r.fit.ok);
    const bad = rows.filter((r) => !r.fit.ok);
    const heading = document.querySelector("#menu-count");
    if (heading) heading.textContent = this.preferences ? `${good.length} of ${MENU.length} fit you` : `${MENU.length} dishes`;
    const groups = [];
    groups.push(this.group(this.preferences ? "Fits you" : "", good, "fits"));
    if (bad.length) groups.push(this.group("Not for you today", bad, "clash"));
    root.replaceChildren(...groups);
  }

  group(title, rows, kind) {
    const section = document.createElement("div");
    section.className = `menu-group ${kind}`;
    if (title) {
      const h = document.createElement("h3");
      h.className = "menu-group-title";
      h.textContent = `${title} (${rows.length})`;
      section.append(h);
    }
    if (!rows.length) {
      const empty = document.createElement("p");
      empty.className = "menu-empty";
      empty.textContent = "Nothing on today's menu fits everything you shared. Try Show everything, or ask the assistant for the closest match.";
      section.append(empty);
    }
    const list = document.createElement("ul");
    list.className = "menu-grid";
    list.append(...rows.map(({ item, fit }) => this.card(item, fit)));
    section.append(list);
    return section;
  }

  card(item, fit) {
    const li = document.createElement("li");
    li.className = `dish${fit.ok ? "" : " greyed"}${this.preferences && fit.ok ? " fits" : ""}`;
    li.dataset.id = item.id;
    li.style.viewTransitionName = `dish-${item.id}`;
    const qty = this.cart.get(item.id) || 0;
    li.innerHTML = `
      <div class="dish-art" aria-hidden="true"></div>
      <div class="dish-body">
        <div class="dish-top">
          <h3 class="dish-name"><span class="veg-mark" role="img" title="Vegetarian" aria-label="Vegetarian"></span><span class="n"></span></h3>
          <span class="dish-price"></span>
        </div>
        <p class="dish-desc"></p>
        <ul class="chips dish-tags"></ul>
        <div class="dish-foot">
          <span class="fit"></span>
          <div class="qty"></div>
        </div>
      </div>`;
    li.querySelector(".dish-art").textContent = item.emoji;
    li.querySelector(".n").textContent = item.name;
    li.querySelector(".dish-price").textContent = `₹${item.price}`;
    li.querySelector(".dish-desc").textContent = item.desc;
    const tags = li.querySelector(".dish-tags");
    for (const tag of item.tags) tags.append(Object.assign(document.createElement("li"), { className: "chip plain", textContent: TAG_LABELS[tag] || tag }));
    for (const allergen of item.allergens) tags.append(Object.assign(document.createElement("li"), { className: "chip plain allergen", textContent: `Contains ${allergen}` }));
    const fitEl = li.querySelector(".fit");
    if (this.preferences) {
      fitEl.className = `fit chip ${fit.ok ? "ok" : "bad"}`;
      fitEl.textContent = fit.ok ? "✓ Fits you" : fit.reasons.join(" · ");
    }
    const qtyEl = li.querySelector(".qty");
    if (qty) {
      const minus = this.button("−", `Remove one ${item.name}`, () => this.setQuantity(item.id, qty - 1), "btn secondary small step");
      const count = Object.assign(document.createElement("span"), { className: "qty-n", textContent: String(qty) });
      count.setAttribute("aria-label", `${qty} in cart`);
      const plus = this.button("+", `Add one more ${item.name}`, () => this.setQuantity(item.id, qty + 1), "btn secondary small step");
      qtyEl.append(minus, count, plus);
    } else {
      qtyEl.append(this.button("Add", `Add ${item.name} to cart`, () => this.addItem(item.id, 1), "btn small"));
    }
    return li;
  }

  button(text, label, onClick, className) {
    const b = document.createElement("button");
    b.type = "button";
    b.className = className;
    b.textContent = text;
    b.setAttribute("aria-label", label);
    b.addEventListener("click", onClick);
    return b;
  }

  renderCart() {
    const count = [...this.cart.values()].reduce((a, b) => a + b, 0);
    const pill = document.querySelector("#cart-count");
    if (pill) pill.textContent = String(count);
    const list = document.querySelector("#cart-lines");
    if (!list) return;
    const lines = this.cartLines();
    list.replaceChildren(...lines.map((line) => {
      const li = document.createElement("li");
      li.innerHTML = `<span></span><strong></strong>`;
      li.querySelector("span").textContent = `${line.quantity} × ${line.name}`;
      li.querySelector("strong").textContent = `₹${line.line_total}`;
      return li;
    }));
    document.querySelector("#cart-empty").hidden = lines.length > 0;
    document.querySelector("#cart-total").textContent = `₹${this.total()}`;
    document.querySelector("#cart-order").disabled = !lines.length;
  }
}

export class App {
  static page = new TiffinPage();
}

if (typeof document !== "undefined") {
  App.page.render();
}
