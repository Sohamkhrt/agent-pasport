// Kurta Ghar: mounts the assistant, the passport bar and the proof panel.
import { App } from "./script.js";
import { startShop } from "./kit/shop-page.js";

export function chips(prefs) {
  const out = [];
  if (prefs.size) out.push({ text: `Size ${prefs.size}`, tone: "" });
  for (const c of prefs.colours || []) out.push({ text: `Loves ${c}`, tone: "ok" });
  for (const c of prefs.avoid_colours || []) out.push({ text: `No ${c}`, tone: "warn" });
  if (prefs.max_price) out.push({ text: `Up to ₹${prefs.max_price.toLocaleString("en-IN")}`, tone: "plain" });
  if (prefs.language) out.push({ text: `Replies in ${prefs.language}`, tone: "plain" });
  return out;
}

if (typeof window !== "undefined") {
  await startShop({
    page: App.page,
    shop: "Kurta Ghar",
    officer: "Officer Noor",
    greeting: "Welcome to Kurta Ghar! Show your Agent Passport at the border desk and I'll ask it for your size, colours and budget: you approve every answer.",
    dialogs: {
      place_order: {
        title: "Place this order?",
        sentence: "Kurta Ghar will place an order for the items below. This is a demo shop: nothing is charged or shipped.",
        confirm: "Place the order",
        decline: "Don't order",
      },
    },
    reviewDetails: (action) => {
      if (action !== "place_order") return {};
      const check = App.page.checkOrder();
      if (!check.ok) return { refusal: check.reason };
      return { Items: check.items, Total: check.total };
    },
    chips,
  });
}
