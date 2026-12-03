// Builds every demo site into dist/<target>/<site>/, ready to serve as static files.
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
import { SITES, WEARERS, target as getTarget } from "./sites.config.mjs";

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
  // The Open Style Protocol kit: profiles, plans, the page painter, kit.css and fonts.
  fs.cpSync(path.join(ROOT, "osp"), path.join(dest, "osp"), { recursive: true });
  fs.copyFileSync(path.join(VENDOR, "templates/assistant.css"), path.join(dest, "assistant.css"));

  const manifestFile = path.join(dest, "agent-manifest.json");
  const manifest = JSON.parse(fs.readFileSync(manifestFile, "utf8"));
  manifest.llm_router = { ...target.router };
  // Open Style Protocol: the site's public style contract travels inside its public
  // manifest, which every host already serves to other origins (spec §3.3 CORS). Uweb's
  // window reads it from there. style-contract.json stays as the readable source.
  const contractFile = path.join(dest, "style-contract.json");
  if (fs.existsSync(contractFile)) {
    manifest.open_style = { ...(manifest.open_style || {}), contract: JSON.parse(fs.readFileSync(contractFile, "utf8")) };
  }
  fs.writeFileSync(manifestFile, JSON.stringify(manifest, null, 2) + "\n");

  fs.writeFileSync(path.join(dest, "kit/demo-config.js"), demoConfig(id));
  // Uweb's preview wall dresses a tiny copy of each site under that site's real contract.
  if (id === "uweb") {
    fs.mkdirSync(path.join(dest, "contracts"), { recursive: true });
    for (const w of WEARERS) {
      const src = path.join(ROOT, "sites", SITES[w].folder, "style-contract.json");
      if (fs.existsSync(src)) fs.copyFileSync(src, path.join(dest, "contracts", `${w}.json`));
    }
  }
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
    uweb: {
      name: SITES.uweb.name,
      home: target.origins.uweb,
      network: new URL(SITES.uweb.network, target.origins.uweb).href,
    },
    sites: WEARERS.map((id) => ({ id, name: SITES[id].name, kind: SITES[id].kind, url: target.origins[id] })),
  };
  return `// Written by dev/build.mjs for the "${target.name}" target. Do not edit.\nexport const DEMO = ${JSON.stringify(config, null, 2)};\n`;
}
