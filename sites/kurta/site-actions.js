// Kurta Ghar's operations, exposed to the assistant as website_* tools.
import { App, SIZES } from "./script.js";

export const registerActions = (actions) => {
  actions.register({
    name: "get_catalog",
    description: "Read the kurtas: colour, fabric, price, stock by size, which fit the visitor's applied preferences, and the bag. Changes nothing.",
    effect: "read",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
    execute: () => App.page.getState(),
  });
  actions.register({
    name: "apply_preferences",
    description: "Re-rank the visible catalogue for what the visitor's passport shared: kurtas not in their size or over budget go grey and move down, their favourite colours move up. Pass only facts the passport shared. Returns which kurtas fit.",
    effect: "write",
    inputSchema: {
      type: "object",
      additionalProperties: false,
      properties: {
        size: { type: "string", enum: SIZES, description: "The passport's clothing_size." },
        colours: { type: "array", maxItems: 8, items: { type: "string", maxLength: 30 }, description: "Favourite colours." },
        avoid_colours: { type: "array", maxItems: 8, items: { type: "string", maxLength: 30 } },
        max_price: { type: "integer", minimum: 0, maximum: 1000000, description: "Most the visitor wants to pay, in rupees (the passport's clothes_budget)." },
        language: { type: "string", maxLength: 40 },
      },
    },
    execute: (args) => App.page.applyPreferences(args),
  });
  actions.register({
    name: "add_to_bag",
    description: "Add a kurta in one size to the visible bag. Call it only when the visitor asks.",
    effect: "write",
    inputSchema: {
      type: "object",
      additionalProperties: false,
      required: ["id", "size"],
      properties: {
        id: { type: "string", enum: App.page.catalogIds() },
        size: { type: "string", enum: SIZES },
        quantity: { type: "integer", minimum: 1, maximum: 5 },
      },
    },
    execute: (args) => App.page.addItem(args.id, args.size, args.quantity || 1),
  });
  actions.register({
    name: "place_order",
    description: "Place the order for everything in the bag. Call it only when the visitor asks to order. The visitor confirms in a dialog first. Demo shop: nothing is charged.",
    effect: "irreversible",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
    execute: () => App.page.placeOrder(),
  });
};
