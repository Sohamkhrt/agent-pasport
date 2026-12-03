// The preview wall: a tiny copy of each demo site, in that site's own default look, wearing
// the visitor's style under that site's real style contract (copied here by the build, so
// the preview says yes and no exactly where the real site will).
import { composePlan, checkPlan } from "./osp/plan.js";
import { paintScope } from "./own-style.js";
import { DEMO } from "./kit/demo-config.js";

/** Which real site each preview stands for. */
const SITE_OF = { shop: "bazaar", call: "huddle", music: "loop" };
const CONTRACTS = Object.fromEntries(await Promise.all(Object.values(SITE_OF).map(async (id) => {
  const r = await fetch(new URL(`./contracts/${id}.json`, import.meta.url), { cache: "no-store" });
  return [id, r.ok ? await r.json() : null];
})));

export const MINIS = [
  {
    id: "shop", title: "A shop", host: "shop.example",
    contract: {
      site: "A shop", kind: "shop",
      fonts: { body: { refuse: ["pixel", "terminal"], instead: "grotesk", why: "prices must stay easy to read" } },
      variants: { catalogue: { label: "Product layout", default: "grid", options: { grid: ["compact", "bold"], list: ["airy", "readable", "calm", "plain", "focus"], shelf: ["cosy", "playful", "retro", "lively", "warm", "bevel"] } } },
      regions: { promo: { label: "Promo banner", role: "distraction", allow: ["hide", "collapse"] } },
      controls: { pay: { label: "Pay button", tones: ["brand", "accent"] } },
    },
    html: `
      <div class="m-bar"><b class="m-logo">Bazaar Lane</b><span class="m-search"></span><span class="m-pill" data-osp-control="pay">Pay</span></div>
      <div class="m-promo" data-osp-region="promo">Winter sale: 20% off</div>
      <ul class="m-items">${["#a", "#b", "#a", "#b"].map((_, i) => `<li class="m-item osp-raised"><span class="m-art m-art${i % 2}"></span><b>Item ${i + 1}</b><span>₹${[549, 1799, 349, 2499][i]}</span></li>`).join("")}</ul>`,
  },
  {
    id: "call", title: "A video call", host: "call.example",
    contract: {
      site: "A video call", kind: "call",
      variants: { tiles: { label: "Tile layout", default: "grid", options: { grid: ["compact"], speaker: ["focus", "calm", "plain", "airy"], strip: ["playful", "retro", "lively"] } } },
      regions: { reactions: { label: "Reactions bar", role: "distraction", allow: ["hide"] } },
      controls: { leave: { label: "Leave button", tones: ["brand"], why: "Leave stays red so everyone can find it" } },
    },
    html: `
      <div class="m-callbar"><b class="m-logo">Huddle</b><span class="m-rec" data-osp-region="recording">● Rec</span></div>
      <div class="m-tiles">${["AK", "RM", "SN", "JP"].map((n, i) => `<span class="m-tile${i === 0 ? " m-speaker" : ""}"><span class="m-face">${n}</span></span>`).join("")}</div>
      <div class="m-react" data-osp-region="reactions"><span>👏</span><span>🎉</span><span>❤️</span></div>
      <div class="m-controls"><span class="m-ctl"></span><span class="m-ctl"></span><span class="m-leave" data-osp-control="leave">Leave</span></div>`,
  },
  {
    id: "music", title: "A music player", host: "music.example",
    contract: {
      site: "A music player", kind: "music",
      variants: { player: { label: "Player layout", default: "art", options: { art: ["bold", "lively"], vinyl: ["retro", "cosy", "warm", "playful"], minimal: ["calm", "focus", "plain", "readable"] } } },
      regions: { visualiser: { label: "Visualiser", role: "distraction", allow: ["hide"] } },
      controls: { play: { label: "Play button", tones: ["brand", "accent"] } },
    },
    html: `
      <div class="m-upsell" data-osp-region="upsell">Loop Plus: no ads</div>
      <div class="m-player"><span class="m-cover"><span class="m-hole"></span></span>
      <div class="m-track"><b>Night Drive</b><span data-osp-region="credits">Mira Sol</span><span class="m-progress"><i></i></span>
      <span class="m-play" data-osp-control="play">▶</span></div></div>
      <div class="m-vis" data-osp-region="visualiser">${Array.from({ length: 16 }, (_, i) => `<i style="--h:${[30, 70, 45, 90, 60, 35, 80, 50, 65, 40, 85, 55, 30, 75, 45, 60][i]}%"></i>`).join("")}</div>`,
  },
];

/** The site a preview stands for: its name, address and contract. */
function siteOf(m) {
  const id = SITE_OF[m.id];
  const site = DEMO.sites.find((x) => x.id === id) || {};
  return { name: site.name || m.title, url: site.url || "#", host: site.url ? new URL(site.url).host : m.host, contract: CONTRACTS[id] || m.contract };
}

export function buildWall(root) {
  root.innerHTML = MINIS.map((m) => {
    const site = siteOf(m);
    return `
    <figure class="mini" data-mini="${m.id}">
      <div class="mini-chrome"><span class="dots" aria-hidden="true"><i></i><i></i><i></i></span><span class="mini-host">${site.host}</span></div>
      <div class="mini-page osp-scope mini-${m.id}" aria-hidden="true">${m.html}</div>
      <figcaption class="mini-note"><a href="${site.url}" target="_blank" rel="noopener"><b>${site.name}</b></a> <span class="mini-what"></span></figcaption>
    </figure>`;
  }).join("");
}

/** Dress every preview in the profile (or back to their own looks with null). */
export function dressWall(root, profile) {
  for (const m of MINIS) {
    const fig = root.querySelector(`[data-mini="${m.id}"]`);
    if (!fig) continue;
    const page = fig.querySelector(".mini-page");
    const note = fig.querySelector(".mini-what");
    if (!profile) { paintScope(page, null); note.textContent = "in its own look"; continue; }
    const { contract } = siteOf(m);
    const result = checkPlan(composePlan(profile, contract), contract);
    paintScope(page, result.applied);
    const changes = result.granted.filter((g) => g !== "your colours").slice(0, 2).join(", ");
    note.textContent = result.refused.length ? `${changes}. Said no to ${result.refused[0].asked}.` : changes;
  }
}
