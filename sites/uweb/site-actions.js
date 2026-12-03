// Actions for Uweb's own page, where the visitor talks to their own Uweb. Not shared with
// other sites: bridge/bridge-actions.js shares only lend_style.
import { UwebStore } from "./uweb-store.js";
import { describe } from "./osp/profile.js";
import { Studio } from "./studio.js";

export const registerActions = (actions) => {
  actions.register({
    name: "get_style",
    description: "Read the visitor's own style on this page: its name, the words it came from, what it means in plain words, and which sites wore it and what they refused. Changes nothing.",
    effect: "read",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
    execute: () => {
      const { profile, lent } = UwebStore.read();
      return {
        ok: true,
        style: profile ? { name: profile.name, words: profile.words, traits: describe(profile) } : null,
        worn_by: lent.slice(0, 10).map((e) => ({ site: e.site, at: e.at, style: e.style, declined: !!e.declined, refused: e.refused || 0 })),
      };
    },
  });
  actions.register({
    name: "restyle",
    description: "Change the visitor's style from plain words, such as \"dark, cosy, like a 90s game\" or \"make it calmer\". mode new starts a fresh style; mode tweak changes the current one. Returns the new style and what each word changed. The visitor can undo it on the page.",
    effect: "write",
    inputSchema: {
      type: "object", additionalProperties: false, required: ["words"],
      properties: {
        words: { type: "string", maxLength: 200, description: "The visitor's own words about how the web should look or feel." },
        mode: { type: "string", enum: ["new", "tweak"], description: "new: a fresh style. tweak: change the current style." },
      },
    },
    execute: (args) => {
      const result = Studio.make(args.words, args.mode ? { tweak: args.mode === "tweak" } : {});
      if (!result) return { ok: false, reason: "No words to work from." };
      return { ok: true, style: result.profile.name, traits: describe(result.profile), understood: result.notes };
    },
  });
};
