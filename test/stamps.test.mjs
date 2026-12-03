// Passport stamps: one look per site, one stamp per site per day.
import { test } from "node:test";
import assert from "node:assert/strict";
import { siteName, stampStyle, stampSvg, stampsFromLog } from "../sites/passport/stamp-art.js";

test("a site's stamp name comes from its host", () => {
  assert.equal(siteName("tiffin.localhost:8080"), "TIFFIN");
  assert.equal(siteName("www.kurta-ghar.com"), "KURTA-GHAR");
});

test("the same site always stamps the same way, different sites differ", () => {
  assert.deepEqual(stampStyle("tiffin.localhost:8080"), stampStyle("tiffin.localhost:8080"));
  assert.notDeepEqual(stampStyle("tiffin.localhost:8080"), stampStyle("kurta.localhost:8083"));
});

test("stamp text is escaped", () => {
  const svg = stampSvg({ host: "<script>.example", date: "2026-12-03T10:00:00Z", count: 2 });
  assert.ok(!svg.includes("<script>"));
  assert.match(svg, /2 DECLARED/);
});

test("the log becomes one stamp per site per day, with every fact it got", () => {
  const stamps = stampsFromLog([
    { at: "2026-12-03T12:00:00Z", site: "tiffin.localhost:8080", keys: ["diet"] },
    { at: "2026-12-03T11:00:00Z", site: "tiffin.localhost:8080", keys: ["allergies", "diet"] },
    { at: "2026-12-03T10:00:00Z", site: "kurta.localhost:8083", keys: [] },
    { at: "2026-12-02T10:00:00Z", site: "tiffin.localhost:8080", keys: ["diet"] },
  ]);
  assert.equal(stamps.length, 3);
  assert.deepEqual(stamps[0].keys.sort(), ["allergies", "diet"]);
  assert.equal(stamps[0].asks, 2);
  assert.equal(stamps[1].declined, true);
});
