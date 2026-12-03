// Tiffin Corner's operations, exposed to the assistant as website_* tools.
import { App } from "./script.js";

export const registerActions = (actions) => {
  actions.register({
    name: "get_menu",
    description: "Read the menu: prices, allergens, ingredients such as onion or garlic, which dishes fit the visitor's applied preferences, and the cart. Changes nothing.",
    effect: "read",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
    execute: () => App.page.getState(),
  });
  actions.register({
    name: "apply_preferences",
    description: "Re-rank the visible menu for what the visitor's passport shared: dishes that clash go grey and move down, with the reason. Pass only facts the passport shared. Returns which dishes fit. The visitor can undo it on the page.",
    effect: "write",
    inputSchema: {
      type: "object",
      additionalProperties: false,
      properties: {
        diet: { type: "string", maxLength: 40, description: "For example jain, vegan, vegetarian or none." },
        allergies: { type: "array", maxItems: 10, items: { type: "string", maxLength: 40 } },
        avoid: { type: "array", maxItems: 10, items: { type: "string", maxLength: 40 }, description: "Ingredients to avoid, such as onion or garlic." },
        max_price: { type: "integer", minimum: 0, maximum: 100000, description: "Most the visitor wants to pay per dish, in rupees (the passport's meal_budget)." },
        language: { type: "string", maxLength: 40, description: "The language the visitor wants replies in, shown on the page." },
      },
    },
    execute: (args) => App.page.applyPreferences(args),
  });
  actions.register({
    name: "add_item",
    description: "Add a dish to the visible cart. Call it only when the visitor asks.",
    effect: "write",
    inputSchema: {
      type: "object",
      additionalProperties: false,
      required: ["id", "quantity"],
      properties: {
        id: { type: "string", enum: App.page.catalogIds() },
        quantity: { type: "integer", minimum: 1, maximum: 20 },
      },
    },
    execute: (args) => App.page.addItem(args.id, args.quantity),
  });
  actions.register({
    name: "place_order",
    description: "Place the order for everything in the cart. Call it only when the visitor asks to order. The visitor confirms in a dialog first. Demo shop: nothing is charged.",
    effect: "irreversible",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
    execute: () => App.page.placeOrder(),
  });
};
