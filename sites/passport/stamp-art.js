// Ink stamps for the passport: one look per site, derived from its host name, so the same
// shop always stamps the same way. Returns SVG markup built only from escaped text.

const INKS = ["#1f4fa3", "#a4262c", "#1d7a4a", "#6b3fa0", "#b0601a", "#0f6d7a", "#7a1f5c"];
const SHAPES = ["circle", "rect", "hex", "oval"];

function hash(text) {
  let h = 2166136261;
  for (const ch of String(text)) h = Math.imul(h ^ ch.codePointAt(0), 16777619);
  return h >>> 0;
}

function esc(text) {
  return String(text).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
}

/** A short name for a site from its host: "tiffin.localhost:8080" -> "TIFFIN". */
export function siteName(host) {
  const name = String(host || "").split(":")[0].split(".").filter((p) => !/^(www|localhost|com|org|net|in|app|dev|io|netlify|pages|github)$/.test(p))[0] || host || "SITE";
  return name.replace(/[^a-z0-9-]/gi, " ").trim().toUpperCase().slice(0, 14) || "SITE";
}

/** How a site's stamp looks: ink, shape and tilt, the same every time. */
export function stampStyle(host) {
  const h = hash(host);
  return { ink: INKS[h % INKS.length], shape: SHAPES[(h >>> 4) % SHAPES.length], tilt: ((h >>> 8) % 17) - 8 };
}

/**
 * :param stamp: {host, date (Date or ISO), count (facts shared), declined}
 * :return: SVG markup, 160 x 120.
 */
export function stampSvg({ host, date, count = 0, declined = false }) {
  const { ink, shape, tilt } = stampStyle(host);
  const color = declined ? "#7d7a85" : ink;
  const d = new Date(date || Date.now());
  const day = d.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" }).toUpperCase();
  const name = esc(siteName(host));
  const mid = declined ? "NOTHING DECLARED" : `${count} DECLARED`;
  const id = `arc${hash(host + day) % 100000}`;
  const rough = `rough${hash(host) % 100000}`;
  let frame;
  if (shape === "circle") {
    frame = `<circle cx="80" cy="60" r="54" /><circle cx="80" cy="60" r="47" stroke-width="1.2"/>`;
  } else if (shape === "rect") {
    frame = `<rect x="10" y="14" width="140" height="92" rx="10"/><rect x="16" y="20" width="128" height="80" rx="6" stroke-width="1.2"/>`;
  } else if (shape === "hex") {
    frame = `<polygon points="30,12 130,12 154,60 130,108 30,108 6,60"/><polygon points="35,19 125,19 146,60 125,101 35,101 14,60" stroke-width="1.2"/>`;
  } else {
    frame = `<ellipse cx="80" cy="60" rx="72" ry="50"/><ellipse cx="80" cy="60" rx="65" ry="43" stroke-width="1.2"/>`;
  }
  const top = shape === "circle"
    ? `<path id="${id}" d="M 34 60 A 46 46 0 0 1 126 60" fill="none" stroke="none"/><text font-size="13" font-weight="800" letter-spacing="2" fill="${color}" stroke="none"><textPath href="#${id}" startOffset="50%" text-anchor="middle">${name}</textPath></text>`
    : `<text x="80" y="42" font-size="15" font-weight="800" letter-spacing="2" text-anchor="middle" fill="${color}" stroke="none">${name}</text>`;
  return `<svg class="ink-stamp" viewBox="0 0 160 120" role="img" aria-label="${esc(`${siteName(host)} stamp, ${day}, ${declined ? "nothing declared" : `${count} facts declared`}`)}">
  <g transform="rotate(${tilt} 80 60)" stroke="${color}" stroke-width="3" fill="none" opacity=".88" filter="url(#${rough})">
    <defs><filter id="${rough}"><feTurbulence type="fractalNoise" baseFrequency=".9" numOctaves="1" seed="${hash(host) % 50}"/><feDisplacementMap in="SourceGraphic" scale="1.6"/></filter></defs>
    ${frame}
    ${top}
    <text x="80" y="${shape === "circle" ? 66 : 64}" font-size="11.5" font-weight="700" text-anchor="middle" fill="${color}" stroke="none">${esc(day)}</text>
    <text x="80" y="${shape === "circle" ? 84 : 84}" font-size="${declined ? 8.5 : 10}" font-weight="800" letter-spacing="1" text-anchor="middle" fill="${color}" stroke="none">${esc(mid)}</text>
    <text x="80" y="${shape === "circle" ? 97 : 98}" font-size="7" letter-spacing="1.5" text-anchor="middle" fill="${color}" stroke="none">AGENT PASSPORT</text>
  </g>
</svg>`;
}

/**
 * Group the disclosure log into stamps: one per site per day, newest first, with every
 * fact that site got that day.
 */
export function stampsFromLog(log) {
  const byKey = new Map();
  for (const entry of log || []) {
    const day = String(entry.at || "").slice(0, 10);
    const key = `${entry.site}|${day}`;
    const stamp = byKey.get(key) || { host: entry.site, date: entry.at, day, keys: new Set(), asks: 0, declines: 0, profiles: new Set(), requests: [] };
    stamp.asks += 1;
    if (!entry.keys?.length) stamp.declines += 1;
    for (const k of entry.keys || []) stamp.keys.add(k);
    if (entry.profile) stamp.profiles.add(entry.profile);
    if (entry.request) stamp.requests.push(entry.request);
    byKey.set(key, stamp);
  }
  return [...byKey.values()].map((s) => ({ ...s, keys: [...s.keys], profiles: [...s.profiles], declined: s.keys.size === 0 }));
}
