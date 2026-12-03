// Tiffin Corner: mounts the assistant, the passport bar and the proof panel.
import { App } from "./script.js";
import { startShop } from "./kit/shop-page.js";

const LABELS = { jain: "Jain", vegan: "Vegan", vegetarian: "Vegetarian", eggetarian: "Eggetarian" };

/** The chips under "Tailored to what you shared". */
export function chips(prefs) {
  const out = [];
  if (prefs.diet) out.push({ text: LABELS[prefs.diet] || prefs.diet, tone: "" });
  for (const a of prefs.allergies || []) out.push({ text: `No ${a}`, tone: "bad" });
  for (const a of prefs.avoid || []) out.push({ text: `No ${a}`, tone: "warn" });
  if (prefs.max_price) out.push({ text: `Up to ₹${prefs.max_price}`, tone: "plain" });
  if (prefs.language) out.push({ text: `Replies in ${prefs.language}`, tone: "plain" });
  return out;
}

if (typeof window !== "undefined") {
  await startShop({
    page: App.page,
    shop: "Tiffin Corner",
    officer: "Officer Kiran",
    greeting: "Namaste! I can suggest dishes that fit you. Show your Agent Passport at the border desk and I'll ask it what you need: you approve every answer.",
    dialogs: {
      place_order: {
        title: "Place this order?",
        sentence: "Tiffin Corner will place an order for the items below. This is a demo shop: nothing is charged or delivered.",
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
