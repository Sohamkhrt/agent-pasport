// Colour helpers for the Open Style Protocol: parsing, contrast (WCAG 2.x) and small,
// predictable adjustments. Pure functions, no DOM, so the same code runs in the visitor's
// Uweb window, in each site's page and in Node tests.

export function isHex(value) {
  return typeof value === "string" && /^#[0-9a-f]{6}$/i.test(value);
}

export function hexToRgb(hex) {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export function rgbToHex([r, g, b]) {
  return "#" + [r, g, b].map((v) => Math.round(Math.min(255, Math.max(0, v))).toString(16).padStart(2, "0")).join("");
}

/** h in degrees, s and l in 0..100. */
export function hsl(h, s, l) {
  h = ((h % 360) + 360) % 360;
  s = Math.min(100, Math.max(0, s)) / 100;
  l = Math.min(100, Math.max(0, l)) / 100;
  const k = (n) => (n + h / 30) % 12;
  const a = s * Math.min(l, 1 - l);
  const f = (n) => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
  return rgbToHex([f(0) * 255, f(8) * 255, f(4) * 255]);
}

export function toHsl(hex) {
  const [r, g, b] = hexToRgb(hex).map((v) => v / 255);
  const max = Math.max(r, g, b), min = Math.min(r, g, b);
  const l = (max + min) / 2;
  if (max === min) return [0, 0, l * 100];
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h;
  if (max === r) h = (g - b) / d + (g < b ? 6 : 0);
  else if (max === g) h = (b - r) / d + 2;
  else h = (r - g) / d + 4;
  return [h * 60, s * 100, l * 100];
}

export function luminance(hex) {
  const [r, g, b] = hexToRgb(hex).map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contrast(a, b) {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

export function mix(a, b, amount) {
  const x = hexToRgb(a), y = hexToRgb(b);
  return rgbToHex(x.map((v, i) => v + (y[i] - v) * amount));
}

export function isDark(hex) {
  return luminance(hex) < 0.2;
}

/**
 * Move fg's lightness away from bg until the pair reaches `min` contrast. Keeps the hue,
 * so a pink stays pink. Falls back to black or white when nothing in between passes.
 */
export function ensureContrast(fg, bg, min) {
  if (contrast(fg, bg) >= min) return fg;
  const [h, s, l] = toHsl(fg);
  const up = !isDark(bg) ? -1 : 1;
  for (let step = 1; step <= 100; step += 1) {
    const candidate = hsl(h, s, l + up * step);
    if (contrast(candidate, bg) >= min) return candidate;
  }
  return isDark(bg) ? "#ffffff" : "#000000";
}

/** The better label colour on a fill: whichever of the two candidates reads best. */
export function bestLabel(fill, ...candidates) {
  return candidates.reduce((best, c) => (contrast(c, fill) > contrast(best, fill) ? c : best));
}

export function round(n, places = 2) {
  const f = 10 ** places;
  return Math.round(n * f) / f;
}
