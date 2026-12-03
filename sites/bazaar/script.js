// Bazaar Lane's page: renders the catalogue, the trending row and the basket. The page is
// the same in every style; layouts and regions change only through the data-* attributes
// the Open Style Protocol sets on <html>.
import { CATALOGUE, TRENDING, art, rupees } from "./catalogue.js";

export class Shop {
  static basket = new Map();

  static start() {
    Shop.renderCatalogue();
    Shop.renderTrending();
    Shop.renderBasket();
    document.querySelector("#pay")?.addEventListener("click", Shop.pay);
    document.addEventListener("click", (event) => {
      const add = event.target.closest("[data-add]");
      if (add) Shop.add(add.dataset.add);
    });
  }

  static renderCatalogue() {
    const root = document.querySelector("#catalogue");
    const groups = [...new Set(CATALOGUE.map((p) => p.category))];
    root.innerHTML = groups.map((g) => `
      <section class="aisle" aria-labelledby="aisle-${g}">
        <h3 class="aisle-name" id="aisle-${g}">${g}</h3>
        <ul class="items">${CATALOGUE.filter((p) => p.category === g).map(Shop.card).join("")}</ul>
      </section>`).join("");
    document.querySelector("#product-count").textContent = `${CATALOGUE.length} products`;
  }

  static card(p) {
    const off = p.was ? Math.round((1 - p.price / p.was) * 100) : 0;
    return `
      <li class="item osp-raised" data-id="${p.id}">
        <div class="item-art">${art(p.art, "")}${off ? `<span class="badge">−${off}%</span>` : ""}</div>
        <div class="item-body">
          <h4 class="item-name">${p.name}</h4>
          <p class="item-blurb">${p.blurb}</p>
          <p class="item-rating" aria-label="Rated ${p.rating} out of 5"><span aria-hidden="true">★</span> ${p.rating}</p>
        </div>
        <p class="item-price"><strong>${rupees(p.price)}</strong>${p.was ? ` <s>${rupees(p.was)}</s>` : ""}</p>
        <button type="button" class="btn small add osp-raised" data-add="${p.id}" aria-label="Add ${p.name} to basket">Add</button>
      </li>`;
  }

  static renderTrending() {
    const list = document.querySelector("#trending-list");
    list.innerHTML = TRENDING.map((id) => CATALOGUE.find((p) => p.id === id)).map((p) => `
      <li class="trend"><span class="trend-art">${art(p.art, "")}</span><span><b>${p.name}</b><br>${rupees(p.price)}</span></li>`).join("");
  }

  static add(id, qty = 1) {
    const product = CATALOGUE.find((p) => p.id === id);
    if (!product) return { ok: false, reason: `No product called ${id}.` };
    Shop.basket.set(id, (Shop.basket.get(id) || 0) + qty);
    Shop.renderBasket();
    const pill = document.querySelector("#basket-count");
    pill?.classList.remove("bump");
    void pill?.offsetWidth;
    pill?.classList.add("bump");
    return { ok: true, added: product.name, basket: Shop.summary() };
  }

  static summary() {
    const lines = [...Shop.basket].map(([id, qty]) => {
      const p = CATALOGUE.find((x) => x.id === id);
      return { name: p.name, qty, price: p.price };
    });
    return { lines, total: lines.reduce((s, l) => s + l.qty * l.price, 0) };
  }

  static renderBasket() {
    const { lines, total } = Shop.summary();
    document.querySelector("#basket-lines").innerHTML = lines.map((l) => `<li><span>${l.qty} × ${l.name}</span><span>${rupees(l.qty * l.price)}</span></li>`).join("");
    document.querySelector("#basket-empty").hidden = lines.length > 0;
    document.querySelector("#basket-total").textContent = rupees(total);
    document.querySelector("#basket-count").textContent = String(lines.reduce((s, l) => s + l.qty, 0));
    document.querySelector("#pay").disabled = !lines.length;
  }

  static pay() {
    const note = document.querySelector("#basket-note");
    note.textContent = "This is a demo shop: nothing was charged, and nothing will be delivered.";
  }
}
