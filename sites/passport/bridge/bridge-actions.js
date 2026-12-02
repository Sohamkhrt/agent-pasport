// What the passport shares with other agent sites: one write, share_needs, which opens
// the passport's own window. Nothing else, so no site can read the facts silently.
import { ShareWindow } from "./share-window.js";

export const registerActions = (actions) => {
  actions.register(ShareWindow.definition());
};
