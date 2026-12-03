// Where each demo site lives, per build target. The build writes these into each site's
// kit/demo-config.js and agent-manifest.json, so no origin is hard-coded in page code.
//
//   local  Scripted router (dev/fake-llm.mjs): no key, no network, repeatable demos.
//   byok   Same local origins, real models: each visitor types their own key in the
//          page's AI model settings. Keys stay in that browser.
//   prod   Public origins from dev/deploy.json (see README), real models via BYOK.
import fs from "node:fs";

// One host name per site, so each is its own origin. Chrome and Firefox resolve
// *.localhost to this machine.
const LOCAL_ORIGINS = {
  uweb: "http://uweb.localhost:8081/",
  bazaar: "http://bazaar.localhost:8080/",
  huddle: "http://huddle.localhost:8082/",
  loop: "http://loopradio.localhost:8083/",
};

const SCRIPTED_ROUTER = { base_url: "http://127.0.0.1:9000/v1", mock: false, publisher_funded: true, byok_router: "https://api.otari.ai/api/v1" };
const BYOK_ROUTER = { base_url: "https://api.otari.ai/api/v1", mock: false, byok_router: "https://api.otari.ai/api/v1" };

export const SITES = {
  uweb: { folder: "uweb", hocon: "uweb.hocon", network: "uweb", name: "Uweb", kind: "Your style" },
  bazaar: { folder: "bazaar", hocon: "bazaar_lane.hocon", network: "bazaar_lane", name: "Bazaar Lane", kind: "Shop" },
  huddle: { folder: "huddle", hocon: "huddle.hocon", network: "huddle", name: "Huddle", kind: "Video call" },
  loop: { folder: "loop", hocon: "loop_radio.hocon", network: "loop_radio", name: "Loop Radio", kind: "Music" },
};

/** The everyday sites that wear the visitor's style (everything but Uweb itself). */
export const WEARERS = Object.keys(SITES).filter((id) => id !== "uweb");

export function target(name) {
  if (name === "local") return { name, origins: LOCAL_ORIGINS, router: SCRIPTED_ROUTER, scripted: true };
  if (name === "byok") return { name, origins: LOCAL_ORIGINS, router: BYOK_ROUTER, scripted: false };
  if (name === "prod") {
    const file = new URL("./deploy.json", import.meta.url);
    if (!fs.existsSync(file)) throw new Error(`prod needs dev/deploy.json with {"origins": {${Object.keys(SITES).map((k) => `"${k}"`).join(", ")}}}. Copy dev/deploy.example.json.`);
    const { origins } = JSON.parse(fs.readFileSync(file, "utf8"));
    for (const key of Object.keys(SITES)) {
      if (!/^https:\/\/[^/]+\/(.*\/)?$/.test(origins?.[key] || "")) throw new Error(`deploy.json origins.${key} must be an https URL ending in /`);
    }
    return { name, origins, router: BYOK_ROUTER, scripted: false };
  }
  throw new Error(`Unknown target ${name}. Use local, byok or prod.`);
}
