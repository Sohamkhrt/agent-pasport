// What Uweb shares with other agentic sites: one write, lend_style, which opens Uweb's own
// window. Nothing else, so no site can read the visitor's style silently.
import { LendWindow } from "./lend-window.js";

export const registerActions = (actions) => {
  actions.register(LendWindow.definition());
};
