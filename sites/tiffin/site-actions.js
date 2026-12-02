// Tiffin Corner's operations, exposed to the assistant as website_* tools.
import { App } from "./script.js";

class SiteActions {
  static registerActions(actions) {
    actions.register({
      name: "get_menu",
      description: "Read the menu with prices, allergens, which dishes fit the visitor's applied preferences, and the cart. Changes nothing.",
      effect: "read",
      inputSchema: { type: "object", properties: {}, additionalProperties: false },
      execute: () => App.page.getState(),
    });
    actions.register({
      name: "apply_preferences",
      description: "Re-rank the visible menu for the visitor's needs: dishes that clash go grey and move down. Call it after the visitor's passport answers. The visitor can change it on the page.",
      effect: "write",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        properties: {
          diet: { type: "string", description: "For example jain, vegan, none." },
          allergies: { type: "array", items: { type: "string" } },
          avoid: { type: "array", items: { type: "string" }, description: "Ingredients to avoid, such as onion or garlic." },
          max_price: { type: "integer", minimum: 0, description: "Most the visitor wants to pay per dish, in rupees." },
        },
      },
      execute: (args) => App.page.applyPreferences(args),
    });
    actions.register({
      name: "add_item",
      description: "Call it only when the visitor asks. Add a dish to the visible cart.",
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
  }
}

export const registerActions = SiteActions.registerActions;
