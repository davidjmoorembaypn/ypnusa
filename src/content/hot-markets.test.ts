import test from "node:test";
import assert from "node:assert/strict";
import data from "@/content/hot-markets.json";
import { CA_CITY_MARKETS, CA_TOWN_MARKETS } from "@/content/california-city-markets";
import {
  CA_METRO_MARKETS,
  HOT_MARKETS,
  HOT_MARKET_POOL,
  LOAN_OFFICER_MARKETS,
  driverOf,
  getLoanOfficerMarket,
  hotMarketPageText,
  purposeGrowth,
  rankedByPurposeGrowth,
} from "@/content/hot-markets";
import { MLO_MARKETS } from "@/content/mlo-markets";
import { METRO_AREAS, getMetroArea, isMetroAreaIndexable, jaccard, metroAreaData, shingles } from "@/content/metro-areas";
import { allZipPlaces } from "@/lib/geo/zip-geo";

test("the list in hot-markets.json is the top 15 by purchase and refinance growth, in order", () => {
  const ranked = rankedByPurposeGrowth();
  assert.equal(ranked.length, HOT_MARKET_POOL);
  assert.deepEqual(
    data.markets.map((m) => m.metroSlug),
    ranked.slice(0, 15).map((r) => r.metro.slug),
  );
  assert.equal(HOT_MARKETS.length, 15);
  HOT_MARKETS.forEach((m, i) => assert.equal(m.hot?.rank, i + 1, m.slug));
});

test("every one of the 100 metros has 2025 counts that are plausible next to 2024", () => {
  assert.deepEqual(Object.keys(data.latestYearPurposes).sort(), METRO_AREAS.map((m) => m.code).sort());
  assert.equal(HOT_MARKET_POOL, 100);
  for (const m of METRO_AREAS) {
    const now = data.latestYearPurposes[m.code as keyof typeof data.latestYearPurposes];
    for (const n of [now.purchase, now.purchaseDollars, now.refinance, now.cashOutRefinance]) assert.ok(Number.isInteger(n) && n > 0, m.slug);
    // A redrawn area or a pasted wrong row shows up as a jump no real market makes in a year.
    const g = purposeGrowth(m)!;
    assert.ok(Math.abs(g.purchaseGrowth) <= 25, `${m.slug} purchase ${g.purchaseGrowth}`);
    assert.ok(g.growth > -25 && g.growth < 40, `${m.slug} total ${g.growth}`);
    assert.ok(g.avgPurchaseLoan > 100_000 && g.avgPurchaseLoan < 2_000_000, `${m.slug} avg ${g.avgPurchaseLoan}`);
    assert.ok(metroAreaData(m).y2024.purposes.purchase.count > 0, m.slug);
  }
});

test("copy never says purchases grew where they fell, and never quotes a share over 100%", () => {
  let fell = 0;
  for (const m of HOT_MARKETS) {
    const g = purposeGrowth(getMetroArea(m.slug)!)!;
    const text = hotMarketPageText(m);
    for (const share of text.matchAll(/(\d+)% of (?:the|these)/g)) assert.ok(Number(share[1]) <= 100, `${m.slug}: ${share[0]}`);
    if (g.purchaseNow > g.purchasePrev) continue;
    fell++;
    assert.equal(driverOf(g), "refinanceOnly", m.slug);
    assert.ok(m.hot!.purchaseGrowth <= 0, m.slug);
    assert.doesNotMatch(text, /both sides grew|supplied the rest|purchase loans (rose|grew|edged)|buyers carried|growing purchase/i, m.slug);
    assert.match(text, /slipped from|went the other way|fewer people bought/i, m.slug);
  }
  assert.ok(fell >= 1, "expected at least one top-15 market where purchase loans fell");
});

test("growth figures add up from the counts shown", () => {
  for (const m of HOT_MARKETS) {
    const h = m.hot!;
    assert.equal(h.loansNow, h.purchaseNow + h.refiNow, m.slug);
    assert.equal(h.growth, Math.round((h.loansNow / h.loansPrev - 1) * 1000) / 10, m.slug);
    assert.ok(h.growth > 0 && h.loansNow > h.loansPrev, m.slug);
  }
});

test("Visalia stays first and unranked; slugs are unique and the markets ZIP suggestions use are unchanged", () => {
  assert.equal(LOAN_OFFICER_MARKETS[0].slug, "visalia-ca");
  assert.equal(LOAN_OFFICER_MARKETS[0].hot, undefined);
  assert.equal(new Set(LOAN_OFFICER_MARKETS.map((m) => m.slug)).size, LOAN_OFFICER_MARKETS.length);
  assert.equal(LOAN_OFFICER_MARKETS.length, MLO_MARKETS.length + 15 + CA_METRO_MARKETS.length + CA_CITY_MARKETS.length + CA_TOWN_MARKETS.length);
  assert.ok(MLO_MARKETS.every((m) => !m.hot));
  assert.equal(getLoanOfficerMarket("san-jose-ca")?.city, "San Jose");
  assert.equal(getLoanOfficerMarket("lakewood-nj")?.city, "Lakewood");
  assert.equal(getLoanOfficerMarket("nowhere-zz"), undefined);
});

test("titles, descriptions, ZIP codes and links are valid for every market page", () => {
  const known = new Map(allZipPlaces().map((z) => [z.zip, z]));
  for (const m of HOT_MARKETS) {
    assert.ok(m.title.length <= 60, `${m.slug} title ${m.title.length}`);
    assert.ok(m.description.length <= 155, `${m.slug} description ${m.description.length}`);
    assert.ok(m.zipCodes.length >= 2, m.slug);
    assert.equal(new Set(m.zipCodes).size, m.zipCodes.length, m.slug);
    for (const zip of m.zipCodes) {
      assert.match(zip, /^\d{5}$/);
      assert.equal(known.get(zip)?.state, m.stateCode, `${m.slug} ${zip}`);
    }
    const metro = getMetroArea(m.slug);
    assert.ok(metro && isMetroAreaIndexable(metro), m.slug);
    assert.equal(m.hot!.metroPath, `/markets/metro/${m.slug}`);
    assert.ok(Math.abs(m.latitude) <= 90 && Math.abs(m.longitude) <= 180 && m.longitude < 0, m.slug);
    // Past loan counts only: never a promise of leads, rankings on Google or speed of sale.
    assert.doesNotMatch(hotMarketPageText(m), /guarantee|days on market|hottest|leads? (a|per) (month|week)/i, m.slug);
  }
});

test("market pages do not read as one template: no two share more than 30% of 5-word shingles", () => {
  let worst = { pair: "", score: 0 };
  for (const a of HOT_MARKETS) {
    for (const b of HOT_MARKETS) {
      if (a.slug >= b.slug) continue;
      const score = jaccard(shingles(hotMarketPageText(a)), shingles(hotMarketPageText(b)));
      if (score > worst.score) worst = { pair: `${a.slug} vs ${b.slug}`, score };
    }
  }
  assert.ok(worst.score <= 0.3, `${worst.pair}: ${worst.score}`);
});
