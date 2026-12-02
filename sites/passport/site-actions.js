// Actions for the passport's own page, where the visitor chats with their passport.
import { PassportStore } from "./passport-store.js";

export const registerActions = (actions) => {
  actions.register({
    name: "get_passport",
    description: "Read the visitor's own saved passport facts and the log of what was shared with which site. Only on the passport's own page.",
    effect: "read",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
    execute: () => ({ ok: true, ...PassportStore.read() }),
  });
};
