import assert from "node:assert/strict";
import { test } from "node:test";
import { NextRequest } from "next/server";
import consolidated from "@/content/consolidated-pages.json";
import legacy from "@/content/legacy-redirects.json";
import { METRO_AREAS } from "@/content/metro-areas";
import { WP_MARKET_PAGES } from "@/content/wp-import";
import wp from "@/content/wp-import/redirects.json";
import { proxy } from "@/proxy";
import {
  INDEXABLE_STATE_MARKETS, STATE_MARKETS, nearbyStateMarkets, stateCityGuides, stateLoanMix, stateMarketDescription, stateMarketFacts, stateMarketPath, stateMarketTitle, stateSimilarity,
} from "./state-markets";

test("every state has one address that nothing else uses", () => {
  assert.equal(STATE_MARKETS.length, 50);
  const taken = new Set([
    "/markets/metro",
    ...WP_MARKET_PAGES.map((p) => `/markets/${p.slug}`),
    ...METRO_AREAS.map((m) => `/markets/${m.slug}`),
    ...[consolidated, legacy, wp].flatMap((map) => Object.keys(map)),
  ]);
  for (const s of STATE_MARKETS) for (const path of [stateMarketPath(s), `/markets/${s.code.toLowerCase()}`]) assert.ok(!taken.has(path), path);
});

test("each metro report sits under exactly one state, except Washington, DC", () => {
  for (const m of METRO_AREAS) {
    const own = STATE_MARKETS.filter((s) => s.metros.includes(m));
    if (m.slug === "washington-dc") assert.equal(own.length, 0);
    else assert.deepEqual(own.map((s) => s.code.toLowerCase()), [m.slug.endsWith("-pa") ? "pa" : m.slug.slice(-2)], m.slug);
  }
  for (const slug of ["california", "texas", "florida", "new-york"]) assert.ok(INDEXABLE_STATE_MARKETS.some((s) => s.slug === slug), slug);
});

test("only states with a metro report are in the sitemap", async () => {
  const { default: sitemap } = await import("@/app/sitemap");
  const listed = new Set(sitemap().map((e) => new URL(e.url).pathname));
  for (const s of STATE_MARKETS) assert.equal(listed.has(stateMarketPath(s)), s.metros.length > 0, s.slug);
});

test("titles and descriptions fit, and the numbers add up", () => {
  for (const s of STATE_MARKETS) {
    assert.ok(stateMarketTitle(s).length <= 60 && stateMarketDescription(s).length <= 155, s.slug);
    assert.doesNotMatch(stateMarketFacts(s).join(" "), /NaN|undefined|Infinity/, s.slug);
    assert.equal(nearbyStateMarkets(s).length, 4);
    const { originated, rows } = stateLoanMix(s);
    assert.equal(rows.slice(0, 4).reduce((n, [, r]) => n + r.count, 0), originated.count, s.slug);
  }
});

test("California links to Visalia and Clovis", () => {
  const labels = stateCityGuides(STATE_MARKETS.find((s) => s.code === "CA")!).map((g) => g.label);
  assert.ok(labels.includes("Visalia, CA") && labels.includes("Clovis, CA"), labels.join());
});

test("no two state pages share more than 30% of their facts' wording", () => {
  let worst = { pair: "", score: 0 };
  for (const a of INDEXABLE_STATE_MARKETS)
    for (const b of INDEXABLE_STATE_MARKETS) {
      if (a.slug >= b.slug) continue;
      const score = stateSimilarity(a, b);
      if (score > worst.score) worst = { pair: `${a.slug} and ${b.slug}`, score };
    }
  assert.ok(worst.score <= 0.3, `${worst.pair}: ${worst.score}`);
});

test("capital letters in a market address go to the one lowercase page", () => {
  const go = (path: string) => proxy(new NextRequest(`https://ypnus.com${path}`));
  assert.equal(go("/markets/California?zip=93618").status, 308);
  assert.equal(new URL(go("/markets/California?zip=93618").headers.get("location")!).href, "https://ypnus.com/markets/california?zip=93618");
  assert.equal(go("/markets/california").headers.get("location"), null);
});
