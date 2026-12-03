// Bazaar Lane's catalogue. Product art is drawn from these shapes in the site's own
// accent colours, so it changes with whatever style the page wears.
export const CATALOGUE = [
  { id: "mug", name: "Stoneware mug", category: "Kitchen", price: 549, was: 699, rating: 4.7, blurb: "Hand-thrown, 350 ml, speckled glaze.", art: "mug" },
  { id: "kettle", name: "Gooseneck kettle", category: "Kitchen", price: 2899, rating: 4.5, blurb: "1 litre, steady pour, matte steel.", art: "kettle" },
  { id: "teapot", name: "Cast-iron teapot", category: "Kitchen", price: 1899, rating: 4.8, blurb: "Keeps tea hot for an hour.", art: "teapot" },
  { id: "lamp", name: "Arc desk lamp", category: "Desk", price: 1799, was: 2249, rating: 4.6, blurb: "Warm LED, three brightness steps.", art: "lamp" },
  { id: "notebook", name: "Dot-grid notebook", category: "Desk", price: 349, rating: 4.9, blurb: "A5, 160 pages, lies flat.", art: "notebook" },
  { id: "headphones", name: "Studio headphones", category: "Desk", price: 3499, rating: 4.4, blurb: "Closed back, 30 hours of battery.", art: "headphones" },
  { id: "plant", name: "Snake plant", category: "Living", price: 699, rating: 4.7, blurb: "Hard to kill, in a clay pot.", art: "plant" },
  { id: "candle", name: "Cedar candle", category: "Living", price: 449, rating: 4.3, blurb: "40 hours, soy wax.", art: "candle" },
  { id: "clock", name: "Wall clock", category: "Living", price: 1299, rating: 4.2, blurb: "Silent sweep, 30 cm.", art: "clock" },
  { id: "backpack", name: "Roll-top backpack", category: "Outdoors", price: 2499, was: 2999, rating: 4.6, blurb: "Waterproof, 22 litres.", art: "backpack" },
  { id: "bottle", name: "Steel bottle", category: "Outdoors", price: 799, rating: 4.8, blurb: "Cold for 24 hours, 750 ml.", art: "bottle" },
  { id: "radio", name: "Pocket radio", category: "Outdoors", price: 1199, rating: 4.1, blurb: "FM and AM, wind-up charging.", art: "radio" },
];

export const TRENDING = ["lamp", "mug", "headphones", "backpack"];

const A = "var(--art-a)", B = "var(--art-b)", I = "var(--art-ink)";
const SHAPES = {
  mug: `<rect x="12" y="16" width="20" height="22" rx="3" fill="${A}"/><path d="M32 21h4a4 4 0 0 1 0 8h-4" fill="none" stroke="${A}" stroke-width="3"/><path d="M17 10c0 2 2 2 2 4M23 10c0 2 2 2 2 4" stroke="${I}" stroke-width="2" fill="none" stroke-linecap="round"/>`,
  kettle: `<path d="M14 38h22l-3-18H17z" fill="${A}"/><path d="M14 24 7 16" stroke="${B}" stroke-width="3" stroke-linecap="round"/><path d="M19 20c0-6 12-6 12 0" fill="none" stroke="${I}" stroke-width="3"/><rect x="22" y="12" width="6" height="3" rx="1.5" fill="${I}"/>`,
  teapot: `<ellipse cx="24" cy="28" rx="12" ry="10" fill="${A}"/><path d="M36 26l6-5M12 26c-4 0-5 6 0 6" stroke="${B}" stroke-width="3" fill="none" stroke-linecap="round"/><rect x="20" y="14" width="8" height="4" rx="2" fill="${I}"/>`,
  lamp: `<path d="M14 40h18" stroke="${I}" stroke-width="3" stroke-linecap="round"/><path d="M20 40V24l10-10" stroke="${B}" stroke-width="3" fill="none"/><path d="M26 8l12 6-8 8z" fill="${A}"/><circle cx="33" cy="22" r="3" fill="${A}" opacity=".5"/>`,
  notebook: `<rect x="13" y="8" width="22" height="32" rx="2" fill="${A}"/><path d="M13 8v32" stroke="${I}" stroke-width="4"/><g fill="${I}" opacity=".5"><circle cx="21" cy="16" r="1"/><circle cx="26" cy="16" r="1"/><circle cx="31" cy="16" r="1"/><circle cx="21" cy="21" r="1"/><circle cx="26" cy="21" r="1"/><circle cx="31" cy="21" r="1"/></g>`,
  headphones: `<path d="M10 30v-6a14 14 0 0 1 28 0v6" fill="none" stroke="${I}" stroke-width="3"/><rect x="8" y="27" width="8" height="13" rx="3" fill="${A}"/><rect x="32" y="27" width="8" height="13" rx="3" fill="${A}"/>`,
  plant: `<path d="M16 32h16l-2 9H18z" fill="${B}"/><path d="M24 32V12M24 32c-6-4-8-10-7-16M24 32c6-4 8-10 7-15" stroke="${A}" stroke-width="4" fill="none" stroke-linecap="round"/>`,
  candle: `<rect x="16" y="20" width="16" height="20" rx="2" fill="${A}"/><path d="M24 20v-4" stroke="${I}" stroke-width="2"/><path d="M24 7c3 3 3 6 0 8-3-2-3-5 0-8z" fill="${B}"/>`,
  clock: `<circle cx="24" cy="24" r="15" fill="${A}"/><circle cx="24" cy="24" r="11" fill="var(--art-bg)"/><path d="M24 16v8l5 4" stroke="${I}" stroke-width="2.5" fill="none" stroke-linecap="round"/>`,
  backpack: `<rect x="13" y="14" width="22" height="26" rx="5" fill="${A}"/><path d="M18 14v-3a6 6 0 0 1 12 0v3" fill="none" stroke="${I}" stroke-width="3"/><rect x="17" y="28" width="14" height="8" rx="2" fill="${B}"/>`,
  bottle: `<rect x="18" y="14" width="12" height="27" rx="5" fill="${A}"/><rect x="20" y="8" width="8" height="6" rx="1.5" fill="${I}"/><rect x="18" y="22" width="12" height="5" fill="${B}"/>`,
  radio: `<rect x="9" y="17" width="30" height="21" rx="4" fill="${A}"/><path d="M14 17 30 9" stroke="${I}" stroke-width="2.5" stroke-linecap="round"/><circle cx="18" cy="27.5" r="5" fill="${B}"/><path d="M28 24h6M28 28h6M28 32h6" stroke="${I}" stroke-width="2"/>`,
};

export function art(name, label = "") {
  const a11y = label ? `role="img" aria-label="${label}"` : 'aria-hidden="true"';
  return `<svg viewBox="0 0 48 48" class="art" ${a11y}>${SHAPES[name] || ""}</svg>`;
}

export function rupees(n) {
  return `₹${Number(n).toLocaleString("en-IN")}`;
}
