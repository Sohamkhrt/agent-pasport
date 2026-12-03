// Kurta Ghar page logic. The page's own buttons and the assistant's site actions both
// call App.page, so the rules for what fits a visitor live in one place.

export const SIZES = ["S", "M", "L", "XL", "XXL"];

export const CATALOG = [
  { id: "indigo-block", name: "Indigo Block-Print Kurta", colour: "indigo", hex: "#2f3f8f", fabric: "Cotton", price: 1290, stock: { S: 2, M: 4, L: 3, XL: 1, XXL: 0 } },
  { id: "maroon-chanderi", name: "Maroon Chanderi Kurta", colour: "maroon", hex: "#7a1f2b", fabric: "Chanderi silk", price: 2450, stock: { S: 1, M: 2, L: 0, XL: 2, XXL: 1 } },
  { id: "mustard-khadi", name: "Mustard Khadi Kurta", colour: "mustard", hex: "#c99a1e", fabric: "Khadi", price: 1150, stock: { S: 3, M: 3, L: 2, XL: 2, XXL: 2 } },
  { id: "white-chikan", name: "White Chikankari Kurta", colour: "white", hex: "#f3efe6", fabric: "Cotton", price: 1690, stock: { S: 0, M: 3, L: 4, XL: 2, XXL: 1 } },
  { id: "black-linen", name: "Black Linen Kurta", colour: "black", hex: "#23222a", fabric: "Linen", price: 1890, stock: { S: 2, M: 2, L: 2, XL: 0, XXL: 0 } },
  { id: "teal-ikat", name: "Teal Ikat Kurta", colour: "teal", hex: "#167a7a", fabric: "Handloom cotton", price: 1490, stock: { S: 1, M: 0, L: 3, XL: 3, XXL: 2 } },
  { id: "rust-mangalgiri", name: "Rust Mangalgiri Kurta", colour: "rust", hex: "#b4501f", fabric: "Mangalgiri cotton", price: 990, stock: { S: 2, M: 2, L: 0, XL: 1, XXL: 0 } },
  { id: "indigo-shibori", name: "Indigo Shibori Kurta", colour: "indigo", hex: "#33508f", fabric: "Cotton", price: 1590, stock: { S: 0, M: 1, L: 2, XL: 2, XXL: 1 } },
];

const KURTA_PATH = "M38 8c3 4 8 6 12 6s9-2 12-6l14 6 14 18-12 8-8-8v60H30V32l-8 8-12-8 14-18z";

export class KurtaPage {
  constructor() {
    this.cart = new Map();
    this.version = 0;
    this.preferences = null;
    this.selected = {};
    this.orders = 0;
  }

  catalogIds() {
    return CATALOG.map((item) => item.id);
  }

  fit(item, prefs = this.preferences) {
    if (!prefs) return { ok: true, reasons: [], liked: false };
    const reasons = [];
    if (prefs.size && !(item.stock[prefs.size] > 0)) reasons.push(`No ${prefs.size} in stock`);
    if (prefs.max_price && item.price > prefs.max_price) reasons.push(`Over ₹${prefs.max_price}`);
    const avoid = (prefs.avoid_colours || []).map((c) => c.toLowerCase());
    if (avoid.includes(item.colour)) reasons.push(`You avoid ${item.colour}`);
    const liked = (prefs.colours || []).map((c) => c.toLowerCase()).includes(item.colour);
    return { ok: reasons.length === 0, reasons, liked };
  }

  getState() {
    return {
      ok: true,
      catalog: CATALOG.map(({ hex, ...item }) => ({ ...item, fits: this.fit(item) })),
      preferences: this.preferences,
      cart: this.cartLines(),
      total: this.total(),
      version: this.version,
    };
  }

  applyPreferences(prefs) {
    const clean = {};
    const size = String(prefs.size || "").toUpperCase().trim();
    if (SIZES.includes(size)) clean.size = size;
    for (const key of ["colours", "avoid_colours"]) {
      const list = (prefs[key] || []).map((x) => String(x).toLowerCase().trim()).filter(Boolean);
      if (list.length) clean[key] = list;
    }
    if (Number(prefs.max_price) > 0) clean.max_price = Math.round(Number(prefs.max_price));
    if (prefs.language) clean.language = String(prefs.language);
    this.preferences = Object.keys(clean).length ? clean : null;
    this.version += 1;
    this.render({ animate: true });
    this.emit();
    const fits = this.sorted().filter((r) => r.fit.ok).map((r) => `${r.item.name} ₹${r.item.price}${r.fit.liked ? " (your colour)" : ""}`);
    return { ...this.getState(), summary: `${fits.length} of ${CATALOG.length} kurtas fit: ${fits.join(", ") || "none"}.` };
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

  sorted() {
    return CATALOG.map((item) => ({ item, fit: this.fit(item) }))
      .sort((a, b) => (Number(b.fit.ok) - Number(a.fit.ok)) || (Number(b.fit.liked) - Number(a.fit.liked)));
  }

  addItem(id, size, quantity = 1) {
    const item = CATALOG.find((k) => k.id === id);
    if (!item) return { ok: false, reason: `No kurta called ${id}.` };
    size = String(size || this.preferences?.size || "").toUpperCase();
    if (!SIZES.includes(size)) return { ok: false, reason: "Choose a size first: S, M, L, XL or XXL." };
    if (!(item.stock[size] > 0)) return { ok: false, reason: `${item.name} is out of stock in ${size}.` };
    const key = `${id}:${size}`;
    this.cart.set(key, (this.cart.get(key) || 0) + quantity);
    this.version += 1;
    this.render();
    return { ...this.getState(), added: `${quantity} × ${item.name} (${size})` };
  }

  setQuantity(key, quantity) {
    if (quantity <= 0) this.cart.delete(key);
    else this.cart.set(key, quantity);
    this.version += 1;
    this.render();
  }

  cartLines() {
    return [...this.cart].map(([key, quantity]) => {
      const [id, size] = key.split(":");
      const item = CATALOG.find((k) => k.id === id);
      return { id, size, name: item.name, quantity, price: item.price, line_total: item.price * quantity };
    });
  }

  total() {
    return this.cartLines().reduce((sum, line) => sum + line.line_total, 0);
  }

  checkOrder() {
    if (!this.cart.size) return { ok: false, reason: "The bag is empty. Add a kurta first." };
    return { ok: true, items: this.cartLines().map((l) => `${l.quantity} × ${l.name} (${l.size})`).join(", "), total: `₹${this.total()}` };
  }

  placeOrder() {
    const check = this.checkOrder();
    if (!check.ok) return check;
    this.orders += 1;
    const placed = { ok: true, order: `KG-${2200 + this.orders}`, items: check.items, total: check.total, note: "Demo shop: nothing is charged and nothing is shipped." };
    this.cart.clear();
    this.version += 1;
    this.render();
    if (typeof document !== "undefined") document.dispatchEvent(new CustomEvent("shop:order", { detail: placed }));
    return placed;
  }

  // ---- rendering ----

  render({ animate = false } = {}) {
    if (typeof document === "undefined") return;
    const update = () => { this.renderCatalog(); this.renderCart(); };
    if (animate && document.startViewTransition && !matchMedia("(prefers-reduced-motion: reduce)").matches) document.startViewTransition(update);
    else update();
  }

  renderCatalog() {
    const root = document.querySelector("#menu");
    if (!root) return;
    const rows = this.sorted();
    const good = rows.filter((r) => r.fit.ok);
    const bad = rows.filter((r) => !r.fit.ok);
    const count = document.querySelector("#menu-count");
    if (count) count.textContent = this.preferences ? `${good.length} of ${CATALOG.length} fit you` : `${CATALOG.length} kurtas`;
    const groups = [this.group(this.preferences ? "Fits you" : "", good, "fits")];
    if (bad.length) groups.push(this.group("Not for you", bad, "clash"));
    root.replaceChildren(...groups);
  }

  group(title, rows, kind) {
    const section = document.createElement("div");
    section.className = `menu-group ${kind}`;
    if (title) section.append(Object.assign(document.createElement("h3"), { className: "menu-group-title", textContent: `${title} (${rows.length})` }));
    if (!rows.length) section.append(Object.assign(document.createElement("p"), { className: "menu-empty", textContent: "Nothing in stock fits everything you shared. Try Show everything, or ask the assistant for the closest match." }));
    const list = document.createElement("ul");
    list.className = "menu-grid";
    list.append(...rows.map(({ item, fit }) => this.card(item, fit)));
    section.append(list);
    return section;
  }

  card(item, fit) {
    const li = document.createElement("li");
    li.className = `kurta${fit.ok ? "" : " greyed"}${this.preferences && fit.ok ? " fits" : ""}`;
    li.dataset.id = item.id;
    li.style.viewTransitionName = `kurta-${item.id}`;
    const size = this.selected[item.id] || this.preferences?.size || "";
    li.innerHTML = `
      <div class="kurta-art" aria-hidden="true"><svg viewBox="0 0 100 100"><path d="${KURTA_PATH}" fill="${item.hex}" stroke="rgba(0,0,0,.18)" stroke-width="1.5"/><path d="M50 14v28" stroke="rgba(255,255,255,.55)" stroke-width="1.5" stroke-dasharray="2 3"/></svg></div>
      <div class="kurta-body">
        <div class="dish-top"><h3 class="dish-name"></h3><span class="dish-price"></span></div>
        <p class="dish-desc"></p>
        <fieldset class="sizes"><legend class="visually-hidden"></legend></fieldset>
        <div class="dish-foot"><span class="fit"></span><div class="qty"></div></div>
      </div>`;
    li.querySelector(".dish-name").textContent = item.name;
    li.querySelector(".dish-price").textContent = `₹${item.price.toLocaleString("en-IN")}`;
    li.querySelector(".dish-desc").textContent = `${item.fabric} · ${item.colour}`;
    const sizes = li.querySelector(".sizes");
    sizes.querySelector("legend").textContent = `Size for ${item.name}`;
    for (const s of SIZES) {
      const label = document.createElement("label");
      label.className = "size";
      const input = Object.assign(document.createElement("input"), { type: "radio", name: `size-${item.id}`, value: s, checked: s === size, disabled: !(item.stock[s] > 0) });
      input.addEventListener("change", () => { this.selected[item.id] = s; this.render(); });
      const span = Object.assign(document.createElement("span"), { textContent: s });
      if (!(item.stock[s] > 0)) span.title = "Out of stock";
      label.append(input, span);
      sizes.append(label);
    }
    const fitEl = li.querySelector(".fit");
    if (this.preferences) {
      fitEl.className = `fit chip ${fit.ok ? "ok" : "bad"}`;
      fitEl.textContent = fit.ok ? (fit.liked ? "★ Your colour, your size" : "✓ Fits you") : fit.reasons.join(" · ");
    }
    const add = document.createElement("button");
    add.type = "button";
    add.className = "btn small";
    add.textContent = "Add to bag";
    add.disabled = !(size && item.stock[size] > 0);
    add.setAttribute("aria-label", size ? `Add ${item.name}, size ${size}, to bag` : `Choose a size for ${item.name} first`);
    add.addEventListener("click", () => this.addItem(item.id, size, 1));
    li.querySelector(".qty").append(add);
    return li;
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
      li.innerHTML = "<span></span><strong></strong>";
      li.querySelector("span").textContent = `${line.quantity} × ${line.name} (${line.size})`;
      li.querySelector("strong").textContent = `₹${line.line_total.toLocaleString("en-IN")}`;
      return li;
    }));
    document.querySelector("#cart-empty").hidden = lines.length > 0;
    document.querySelector("#cart-total").textContent = `₹${this.total().toLocaleString("en-IN")}`;
    document.querySelector("#cart-order").disabled = !lines.length;
  }
}

export class App {
  static page = new KurtaPage();
}

if (typeof document !== "undefined") {
  App.page.render();
}
