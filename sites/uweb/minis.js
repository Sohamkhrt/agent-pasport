// The preview wall: four tiny everyday sites, each with its own default look and its own
// style contract, wearing the visitor's style through the same protocol as real sites.
import { composePlan, checkPlan } from "./osp/plan.js";
import { paintScope } from "./own-style.js";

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
      <div class="m-bar"><b class="m-logo">Shop</b><span class="m-search"></span><span class="m-pill" data-osp-control="pay">Pay</span></div>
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
      <div class="m-tiles">${["AK", "RM", "SN", "JP"].map((n, i) => `<span class="m-tile${i === 0 ? " m-speaker" : ""}"><span class="m-face">${n}</span></span>`).join("")}</div>
      <div class="m-react" data-osp-region="reactions"><span>👏</span><span>🎉</span><span>❤️</span></div>
      <div class="m-controls"><span class="m-ctl"></span><span class="m-ctl"></span><span class="m-leave" data-osp-control="leave">Leave</span></div>`,
  },
  {
    id: "sheet", title: "A spreadsheet", host: "sheet.example",
    contract: {
      site: "A spreadsheet", kind: "sheet",
      fonts: { body: { refuse: ["pixel", "terminal", "serif"], instead: "mono", why: "numbers must line up in columns" } },
      variants: { rows: { label: "Row height", default: "normal", options: { normal: ["compact"], roomy: ["airy", "readable", "calm", "plain"] } } },
      regions: { toolbar: { label: "Toolbar", role: "chrome", allow: ["collapse"], instead: { op: "collapse", text: "folded it" } } },
    },
    html: `
      <div class="m-toolbar" data-osp-region="toolbar"><span></span><span></span><span></span><span></span><span></span></div>
      <table class="m-grid"><tbody>${[["Month", "Spend", "Saved"], ["Oct", "18,200", "4,100"], ["Nov", "16,950", "5,300"], ["Dec", "21,400", "2,800"]].map((r, i) => `<tr>${r.map((c) => (i ? `<td>${c}</td>` : `<th>${c}</th>`)).join("")}</tr>`).join("")}</tbody></table>`,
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
      <div class="m-player"><span class="m-cover"><span class="m-hole"></span></span>
      <div class="m-track"><b>Night drive</b><span>Loop Radio</span><span class="m-progress"><i></i></span>
      <span class="m-play" data-osp-control="play">▶</span></div></div>
      <div class="m-vis" data-osp-region="visualiser">${Array.from({ length: 16 }, (_, i) => `<i style="--h:${[30, 70, 45, 90, 60, 35, 80, 50, 65, 40, 85, 55, 30, 75, 45, 60][i]}%"></i>`).join("")}</div>`,
  },
];

export function buildWall(root) {
  root.innerHTML = MINIS.map((m) => `
    <figure class="mini" data-mini="${m.id}">
      <div class="mini-chrome"><span class="dots" aria-hidden="true"><i></i><i></i><i></i></span><span class="mini-host">${m.host}</span></div>
      <div class="mini-page osp-scope mini-${m.id}" aria-hidden="true">${m.html}</div>
      <figcaption class="mini-note"><b>${m.title}</b> <span class="mini-what"></span></figcaption>
    </figure>`).join("");
}

/** Dress every preview in the profile (or back to their own looks with null). */
export function dressWall(root, profile) {
  for (const m of MINIS) {
    const fig = root.querySelector(`[data-mini="${m.id}"]`);
    if (!fig) continue;
    const page = fig.querySelector(".mini-page");
    const note = fig.querySelector(".mini-what");
    if (!profile) { paintScope(page, null); note.textContent = "in its own look"; continue; }
    const result = checkPlan(composePlan(profile, m.contract), m.contract);
    paintScope(page, result.applied);
    const changes = result.granted.filter((g) => g !== "your colours").slice(0, 2).join(", ");
    note.textContent = result.refused.length ? `${changes}. Said no to ${result.refused[0].asked}.` : changes;
  }
}
