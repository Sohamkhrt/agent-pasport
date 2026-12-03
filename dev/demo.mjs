// Builds the demo and serves it: the passport and two shops on three origins, plus the
// scripted router for the local target.
//
//   node dev/demo.mjs [--target local|byok] [--logs <dir>]
//
// Each server writes one JSON line per request to <dir>/<site>.jsonl (default
// .demo-logs/), so you can check what each site's server actually received.
import { spawn, spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { target as getTarget } from "./sites.config.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const args = process.argv.slice(2);
const opt = (name, fallback) => (args.includes(name) ? args[args.indexOf(name) + 1] : fallback);
const target = getTarget(opt("--target", "local"));
if (target.name === "prod") throw new Error("prod is for hosting. Use local or byok here.");
const LOGS = path.resolve(opt("--logs", path.join(ROOT, ".demo-logs")));
fs.mkdirSync(LOGS, { recursive: true });

const build = spawnSync(process.execPath, [path.join(ROOT, "dev/build.mjs"), "--target", target.name], { stdio: "inherit" });
if (build.status !== 0) process.exit(1);

const SERVE = path.join(ROOT, "vendor/agentify-website/scripts/serve_site.mjs");
const DIST = path.join(ROOT, "dist", target.name);
const children = [];
const run = (label, argv) => {
  const child = spawn(process.execPath, argv, { stdio: ["ignore", "pipe", "pipe"] });
  child.stdout.on("data", (d) => process.stdout.write(`[${label}] ${d}`));
  child.stderr.on("data", (d) => process.stderr.write(`[${label}] ${d}`));
  children.push(child);
};

if (target.scripted) run("router", [path.join(ROOT, "dev/fake-llm.mjs"), "--port", "9000", "--log", path.join(LOGS, "router.jsonl")]);
run("passport", [SERVE, path.join(DIST, "passport"), "--port", "8081", "--open-as", "passport.localhost", "--log", path.join(LOGS, "passport.jsonl")]);
run("tiffin", [SERVE, path.join(DIST, "tiffin"), "--port", "8080", "--open-as", "tiffin.localhost", "--log", path.join(LOGS, "tiffin.jsonl")]);
run("kurta", [SERVE, path.join(DIST, "kurta"), "--port", "8083", "--open-as", "kurta.localhost", "--log", path.join(LOGS, "kurta.jsonl")]);

setTimeout(() => {
  console.log(`\nAgent Passport demo (${target.name}) is running:
  Passport      ${target.origins.passport}
  Tiffin Corner ${target.origins.tiffin}
  Kurta Ghar    ${target.origins.kurta}
${target.scripted ? "  Router        http://127.0.0.1:9000/v1 (scripted, no key needed)\n" : "  Add your own AI key in each page's AI model settings.\n"}  Request logs  ${path.relative(ROOT, LOGS)}/
Press Ctrl+C to stop.`);
}, 800);

const stop = () => { for (const c of children) c.kill(); process.exit(0); };
process.on("SIGINT", stop);
process.on("SIGTERM", stop);
