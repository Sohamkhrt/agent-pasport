// Builds the three demo sites into dist/<target>/<site>/, ready to serve as static files.
//
//   node dev/build.mjs [--target local|byok|prod]
//
// For each site it copies the site's own sources, the vendored agentify-website runtime
// (unchanged), the shared kit (shared/ -> kit/) and the skill's assistant.css, writes the
// router and demo origins for the target, then runs the skill's build_network.mjs, which
// publishes <network>.network.json, the discovery files and the action bridge, and checks
// them. The build fails if any check fails.
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { SITES, target as getTarget } from "./sites.config.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const VENDOR = path.join(ROOT, "vendor/agentify-website");
const args = process.argv.slice(2);
const targetName = args.includes("--target") ? args[args.indexOf("--target") + 1] : "local";
const target = getTarget(targetName);
const OUT = path.join(ROOT, "dist", target.name);

fs.rmSync(OUT, { recursive: true, force: true });
let failed = false;

for (const [id, site] of Object.entries(SITES)) {
  const src = path.join(ROOT, "sites", site.folder);
  const dest = path.join(OUT, site.folder);
  fs.cpSync(src, dest, { recursive: true });
  fs.cpSync(path.join(VENDOR, "runtime"), path.join(dest, "runtime"), { recursive: true });
  fs.cpSync(path.join(ROOT, "shared"), path.join(dest, "kit"), { recursive: true });
  fs.copyFileSync(path.join(VENDOR, "templates/assistant.css"), path.join(dest, "assistant.css"));

  const manifestFile = path.join(dest, "agent-manifest.json");
  const manifest = JSON.parse(fs.readFileSync(manifestFile, "utf8"));
  manifest.llm_router = { ...target.router };
  fs.writeFileSync(manifestFile, JSON.stringify(manifest, null, 2) + "\n");

  fs.writeFileSync(path.join(dest, "kit/demo-config.js"), demoConfig(id));
  // Static hosts that read _headers (Netlify, Cloudflare Pages) then allow other origins
  // to fetch the public agent files, as spec §3.3 requires. GitHub Pages already does.
  fs.writeFileSync(path.join(dest, "_headers"), "/*\n  Access-Control-Allow-Origin: *\n");

  const result = spawnSync(process.execPath, [
    path.join(VENDOR, "scripts/build_network.mjs"),
    path.join(dest, site.hocon),
    "--manifest", manifestFile,
  ], { encoding: "utf8" });
  const output = `${result.stdout}${result.stderr}`.trim();
  console.log(`\n== ${site.name} (${target.origins[id]})\n${output}`);
  if (result.status !== 0) failed = true;
}

console.log(failed ? `\nBuild FAILED (${target.name}).` : `\nBuilt ${target.name} into ${path.relative(ROOT, OUT)}/`);
process.exitCode = failed ? 1 : 0;

function demoConfig(self) {
  const config = {
    target: target.name,
    scripted: target.scripted,
    self,
    passport: {
      name: SITES.passport.name,
      home: target.origins.passport,
      network: new URL(SITES.passport.network, target.origins.passport).href,
    },
    shops: ["tiffin", "kurta"].map((id) => ({
      id,
      name: SITES[id].name,
      kind: SITES[id].kind,
      emoji: SITES[id].emoji,
      url: target.origins[id],
    })),
  };
  return `// Written by dev/build.mjs for the "${target.name}" target. Do not edit.\nexport const DEMO = ${JSON.stringify(config, null, 2)};\n`;
}
