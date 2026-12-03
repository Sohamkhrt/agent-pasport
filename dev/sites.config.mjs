// Where each demo site lives, per build target. The build writes these into each site's
// kit/demo-config.js and agent-manifest.json, so no origin is hard-coded in page code.
//
//   local  Scripted router (dev/fake-llm.mjs): no key, no network, repeatable demos.
//   byok   Same local origins, real models: each visitor types their own key in the
//          page's AI model settings. Keys stay in that browser.
//   prod   Public origins from dev/deploy.json (see README), real models via BYOK.
import fs from "node:fs";

// Three host names, so each site is its own origin and the runtime's key cookie never
// reaches another site. Chrome and Firefox resolve *.localhost to this machine.
const LOCAL_ORIGINS = {
  passport: "http://passport.localhost:8081/",
  tiffin: "http://tiffin.localhost:8080/",
  kurta: "http://kurta.localhost:8083/",
};

const SCRIPTED_ROUTER = { base_url: "http://127.0.0.1:9000/v1", mock: false, publisher_funded: true, byok_router: "https://api.otari.ai/api/v1" };
const BYOK_ROUTER = { base_url: "https://api.otari.ai/api/v1", mock: false, byok_router: "https://api.otari.ai/api/v1" };

export const SITES = {
  passport: { folder: "passport", hocon: "agent_passport.hocon", network: "agent_passport", name: "Agent Passport" },
  tiffin: { folder: "tiffin", hocon: "tiffin_corner.hocon", network: "tiffin_corner", name: "Tiffin Corner", kind: "Veg tiffins and thalis", emoji: "🍛" },
  kurta: { folder: "kurta", hocon: "kurta_ghar.hocon", network: "kurta_ghar", name: "Kurta Ghar", kind: "Handloom kurtas", emoji: "🧵" },
};

export function target(name) {
  if (name === "local") return { name, origins: LOCAL_ORIGINS, router: SCRIPTED_ROUTER, scripted: true };
  if (name === "byok") return { name, origins: LOCAL_ORIGINS, router: BYOK_ROUTER, scripted: false };
  if (name === "prod") {
    const file = new URL("./deploy.json", import.meta.url);
    if (!fs.existsSync(file)) throw new Error("prod needs dev/deploy.json with {\"origins\": {\"passport\", \"tiffin\", \"kurta\"}}. Copy dev/deploy.example.json.");
    const { origins } = JSON.parse(fs.readFileSync(file, "utf8"));
    for (const key of Object.keys(SITES)) {
      if (!/^https:\/\/[^/]+\/(.*\/)?$/.test(origins?.[key] || "")) throw new Error(`deploy.json origins.${key} must be an https URL ending in /`);
    }
    return { name, origins, router: BYOK_ROUTER, scripted: false };
  }
  throw new Error(`Unknown target ${name}. Use local, byok or prod.`);
}
