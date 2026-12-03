// Actions for the passport's own page, where the visitor chats with their own passport.
// Not shared with other sites: bridge/bridge-actions.js shares only share_needs.
import { PassportStore, LABELS } from "./passport-store.js";

export const registerActions = (actions) => {
  actions.register({
    name: "get_passport",
    description: "Read the visitor's own passport on this page: each profile's saved facts, which profile is active, and the log of which site asked, when, and which facts it got. Changes nothing.",
    effect: "read",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
    execute: () => {
      const data = PassportStore.read();
      return {
        ok: true,
        active_profile: PassportStore.active(data).name,
        profiles: data.profiles.map((p) => ({ name: p.name, facts: p.facts })),
        shared_log: data.log.slice(0, 20).map((e) => ({ at: e.at, site: e.site, profile: e.profile, shared: e.keys.map((k) => LABELS[k] || k), request: e.request })),
      };
    },
  });
};
