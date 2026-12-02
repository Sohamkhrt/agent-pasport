// Tiffin Corner page logic. The page's own buttons and the assistant's site actions
// both call App.page, so they share one set of rules.

const MENU = [
  { id: "jain-thali", name: "Jain Thali", price: 260, tags: ["jain", "veg"], allergens: [] },
  { id: "peanut-poha", name: "Kanda Poha with peanuts", price: 90, tags: ["veg"], allergens: ["peanut"], contains: ["onion"] },
  { id: "sabudana-khichdi", name: "Sabudana Khichdi", price: 120, tags: ["jain", "veg", "fasting"], allergens: ["peanut"] },
  { id: "paneer-tikka", name: "Paneer Tikka Platter", price: 340, tags: ["veg"], allergens: ["dairy"], contains: ["onion", "garlic"] },
  { id: "dal-khichdi", name: "Moong Dal Khichdi", price: 150, tags: ["jain", "veg"], allergens: [] },
  { id: "misal-pav", name: "Misal Pav", price: 140, tags: ["veg"], allergens: [], contains: ["onion", "garlic"] },
];

class TiffinPage {
  constructor() {
    this.cart = [];
    this.version = 0;
    this.preferences = null;
  }

  catalogIds() {
    return MENU.map((item) => item.id);
  }

  /** Whether a dish fits the applied preferences, with the reason when it does not. */
  fit(item) {
    const p = this.preferences;
    if (!p) return { ok: true };
    const avoid = new Set([...(p.allergies || []), ...(p.avoid || [])].map((x) => String(x).toLowerCase()));
    const clash = [...item.allergens, ...(item.contains || [])].find((x) => avoid.has(x));
    if (clash) return { ok: false, reason: `contains ${clash}` };
    if (p.diet === "jain" && !item.tags.includes("jain")) return { ok: false, reason: "not Jain" };
    if (p.max_price && item.price > p.max_price) return { ok: false, reason: `over ₹${p.max_price}` };
    return { ok: true };
  }

  getState() {
    return {
      ok: true,
      menu: MENU.map((item) => ({ ...item, fits: this.fit(item) })),
      preferences: this.preferences,
      cart: this.cart,
      version: this.version,
    };
  }

  applyPreferences(prefs) {
    this.preferences = { ...prefs };
    this.version += 1;
    this.render();
    return this.getState();
  }

  addItem(id, quantity) {
    if (!this.catalogIds().includes(id)) return { ok: false, reason: `No dish called ${id}.` };
    this.cart.push({ id, quantity });
    this.version += 1;
    this.render();
    return this.getState();
  }

  render() {
    if (typeof document === "undefined") return;
    const list = document.querySelector("#menu");
    if (!list) return;
    const rows = MENU.map((item) => ({ item, fit: this.fit(item) }))
      .sort((a, b) => Number(b.fit.ok) - Number(a.fit.ok));
    list.replaceChildren(...rows.map(({ item, fit }) => {
      const li = document.createElement("li");
      li.dataset.id = item.id;
      li.className = fit.ok ? "dish" : "dish greyed";
      li.textContent = `${item.name} · ₹${item.price}${fit.ok ? "" : ` (${fit.reason})`}`;
      const add = document.createElement("button");
      add.textContent = "Add";
      add.addEventListener("click", () => this.addItem(item.id, 1));
      li.append(" ", add);
      return li;
    }));
    const cart = document.querySelector("#cart");
    if (cart) cart.textContent = this.cart.length ? this.cart.map((c) => `${c.quantity} × ${c.id}`).join(", ") : "Empty";
  }
}

export class App {
  static page = new TiffinPage();
}

if (typeof document !== "undefined") {
  App.page.render();
}
