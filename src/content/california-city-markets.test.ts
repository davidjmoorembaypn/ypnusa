import test from "node:test";
import assert from "node:assert/strict";
import { CA_CITY_MARKETS, CA_TOWN_MARKETS, MIN_CITY_POPULATION, MIN_TOWN_POPULATION, cityMarketFacts, cityMarketPageText } from "@/content/california-city-markets";
import { CA_METRO_MARKETS, HOT_MARKETS, HOT_MARKET_POOL, LOAN_OFFICER_MARKETS, driverOf, hotMarketPageText, purposeGrowth, rankedByPurposeGrowth } from "@/content/hot-markets";
import { REPORT_COUNTIES, countyReportPeriod, sharePercent } from "@/content/market-report";
import { MLO_MARKETS } from "@/content/mlo-markets";
import { getMetroArea, isMetroAreaIndexable, jaccard, shingles } from "@/content/metro-areas";
import { CA_CENTRAL_VALLEY } from "@/content/territories/ca-central-valley";
import { allZipPlaces } from "@/lib/geo/zip-geo";
import { estimateZipDemand } from "@/lib/zip-demand";
import { zipMarket } from "@/lib/zip-market";
import sitemap from "@/app/sitemap";

const PLACES = [...CA_CITY_MARKETS, ...CA_TOWN_MARKETS];
const listOf = (m: (typeof PLACES)[number]) => (cityMarketFacts(m)!.town ? CA_TOWN_MARKETS : CA_CITY_MARKETS);

const NEVER = /guarantee|days on market|hottest|leads? (a|per) (month|week)|search volume|\bDRE\b|\bAPR\b|interest rate|#1\b/i;

test("no city has two loan-officer pages", () => {
  const elsewhere = new Set([...MLO_MARKETS.map((m) => m.city), ...CA_CENTRAL_VALLEY.map((c) => c.city)]);
  for (const m of PLACES) assert.ok(!elsewhere.has(m.city), `${m.city} already has a loan-officer page`);
  for (const m of CA_METRO_MARKETS) assert.ok(!elsewhere.has(m.city) && !PLACES.some((c) => c.city === m.city), m.city);
  assert.equal(new Set(LOAN_OFFICER_MARKETS.map((m) => m.slug)).size, LOAN_OFFICER_MARKETS.length);
  assert.equal(CA_CITY_MARKETS.length, 19);
  assert.equal(CA_TOWN_MARKETS.length, 7);
  for (const m of CA_CITY_MARKETS) assert.equal(cityMarketFacts(m)!.town, false, m.slug);
  for (const m of CA_TOWN_MARKETS) assert.equal(cityMarketFacts(m)!.town, true, m.slug);
});

test("no county has more loan-officer city and town pages than there are ways to word its figures", () => {
  const perCounty = new Map<string, number>();
  for (const m of PLACES) perCounty.set(m.county!, (perCounty.get(m.county!) ?? 0) + 1);
  for (const [county, count] of perCounty) assert.ok(count <= 5, `${county}: ${count}`);
});

test("every figure on a city page is the Census or county report figure", () => {
  const known = new Map(allZipPlaces().map((z) => [z.zip, z]));
  for (const m of PLACES) {
    const f = cityMarketFacts(m)!;
    assert.ok(f.population >= (f.town ? MIN_TOWN_POPULATION : MIN_CITY_POPULATION), m.slug);
    if (f.town) assert.ok(f.population < MIN_CITY_POPULATION, m.slug);
    assert.equal(f.cityCount, listOf(m).length, m.slug);
    assert.equal(f.population, f.zipRows.reduce((sum, r) => sum + r.population, 0), m.slug);
    for (const row of f.zipRows) {
      assert.equal(known.get(row.zip)?.city, m.city, `${m.slug} ${row.zip}`);
      assert.equal(known.get(row.zip)?.state, "CA");
      assert.equal(row.population, estimateZipDemand(row.zip)?.population);
      assert.equal(row.homeValue, zipMarket(row.zip)?.medianHomeValue ?? null);
      assert.equal(row.ownerSharePct, zipMarket(row.zip)?.ownerSharePct ?? null);
      assert.equal(row.income, zipMarket(row.zip)?.medianHouseholdIncome ?? null);
    }
    // The page counts the city's ZIP codes, so the table must hold every one where anybody lives.
    const lived = [...known.values()].filter((z) => z.state === "CA" && z.city === m.city && (estimateZipDemand(z.zip)?.population ?? 0) > 0);
    assert.deepEqual(f.zipRows.map((r) => r.zip).sort(), lived.map((z) => z.zip).sort(), m.slug);
    const text = cityMarketPageText(m);
    const oneZip = /has just one ZIP code|sits in ZIP code|ZIP code [0-9]{5} covers|takes in all of them|ZIP code [0-9]{5} takes in [A-Z][a-z]+ and the country around it|'s ZIP code is [0-9]{5}|which is [A-Z][a-z]+ plus the land around it|and you get ZIP code [0-9]{5}/;
    if (f.zipRows.length === 1) assert.match(text, oneZip, m.slug);
    else {
      assert.doesNotMatch(text, oneZip, m.slug);
      assert.ok(text.includes(`${f.zipRows.length} ZIP codes`), m.slug);
    }
    for (const zip of m.zipCodes) assert.ok(f.zipRows.some((r) => r.zip === zip), `${m.slug} ${zip}`);
    const county = REPORT_COUNTIES.find((c) => c.name === m.county)!;
    assert.ok(county, m.slug);
    assert.equal(f.countyReportPath, `/research/${county.slug}`);
    const { now, before, year, previousYear } = countyReportPeriod(county);
    assert.equal(f.countyLoans, now.total.count);
    assert.equal(f.countyLoansPrev, before.total.count);
    assert.equal(f.year, year);
    assert.equal(f.previousYear, previousYear);
    assert.equal(f.fhaPct, sharePercent(now.loanTypes.fha.count, now.total.count));
    assert.equal(f.vaPct, sharePercent(now.loanTypes.va.count, now.total.count));
    assert.ok(f.homeValueRank >= 1 && f.homeValueRank <= listOf(m).length);
    // The rank is the page's place by Census home value among the pages of its own list.
    const higher = listOf(m).filter((o) => cityMarketFacts(o)!.zipRows[0].homeValue! > f.zipRows[0].homeValue!).length;
    assert.equal(f.homeValueRank, higher + 1, m.slug);
  }
  for (const group of [CA_CITY_MARKETS, CA_TOWN_MARKETS]) {
    const ranks = group.map((m) => cityMarketFacts(m)!.homeValueRank).sort((a, b) => a - b);
    assert.deepEqual(ranks, group.map((_, i) => i + 1));
  }
});

test("city copy says only what the figures support", () => {
  const vaShares = REPORT_COUNTIES.map((c) => {
    const { now } = countyReportPeriod(c);
    return { name: c.name, va: sharePercent(now.loanTypes.va.count, now.total.count) };
  });
  for (const m of PLACES) {
    const f = cityMarketFacts(m)!;
    const text = cityMarketPageText(m);
    assert.doesNotMatch(text, NEVER, m.slug);
    if (f.town) {
      // A ZIP code reaches past the town limits, so its head count is never given as the town's.
      assert.doesNotMatch(text, new RegExp(`(in|of) ${m.city}, [0-9,]+ people|[0-9,]+ people live in ${m.city}\\b|${m.city}('s| has) [0-9,]+ (people|residents)`), m.slug);
      assert.match(text, /country around it|outside the town limits|land around it|just outside town/, m.slug);
      assert.doesNotMatch(text, /Central Valley cities on this list|each city's/, m.slug);
      assert.ok(text.includes(`${CA_TOWN_MARKETS.length} smaller Central Valley towns on this list, going by each town's most populous ZIP code`), m.slug);
      if (f.zipRows.length === 1) assert.doesNotMatch(text, /most populous ZIP code(?! has| is)[^.]*\b(income|own)/, m.slug);
    } else assert.doesNotMatch(text, /smaller Central Valley towns|each town's/, m.slug);
    assert.doesNotMatch(text, /ZIP(?! codes?\b)/, `${m.slug}: "ZIP" without "code"`);
    assert.match(text, new RegExp(m.county!), m.slug);
    assert.ok(text.includes(f.countyChangePct >= 0 ? "up " : "down "), m.slug);
    if (/Buyers drive this county|Most of what closes in the county is a purchase/.test(text)) assert.ok(f.purchaseSharePct > 50, m.slug);
    if (/No other county in the Central Valley loan report has a VA share this high/.test(text)) {
      for (const other of vaShares) if (other.name !== m.county) assert.ok(other.va < f.vaPct, `${m.slug}: ${other.name} VA ${other.va}`);
    }
    if (/Central Valley cities on this list/.test(text)) assert.match(text, /going by each city's most populous ZIP code/, m.slug);
    if (/the highest of the/.test(text)) assert.equal(f.homeValueRank, 1, m.slug);
    if (/the lowest of the/.test(text)) assert.equal(f.homeValueRank, listOf(m).length, m.slug);
    const share = text.match(/About one county loan in every (\d+) was FHA/);
    if (share) assert.ok(Math.abs(100 / Number(share[1]) - f.fhaPct) < 4, m.slug);
  }
});

test("titles, descriptions and coordinates are valid for every new page", () => {
  for (const m of [...PLACES, ...CA_METRO_MARKETS]) {
    assert.ok(m.title.length <= 60, `${m.slug} title ${m.title.length}`);
    assert.ok(m.description.length <= 155, `${m.slug} description ${m.description.length}`);
    assert.ok(m.h1.length <= 95, `${m.slug} h1 ${m.h1.length}`);
    assert.ok(m.latitude > 32 && m.latitude < 42 && m.longitude < -114 && m.longitude > -125, m.slug);
    assert.ok(m.zipCodes.length >= 1 && m.zipCodes.length <= 6, m.slug);
    assert.match(m.slug, /^[a-z-]+-ca$/);
  }
});

test("the extra California metro pages state their real rank and never claim to be among the fastest-growing", () => {
  const ranked = rankedByPurposeGrowth();
  assert.deepEqual(CA_METRO_MARKETS.map((m) => m.slug), ["san-diego-ca", "los-angeles-ca", "sacramento-ca"]);
  for (const m of CA_METRO_MARKETS) {
    const rank = ranked.findIndex((r) => r.metro.slug === m.slug) + 1;
    assert.equal(m.hot?.rank, rank, m.slug);
    assert.ok(rank > HOT_MARKETS.length && rank <= HOT_MARKET_POOL / 2, m.slug);
    const metro = getMetroArea(m.slug)!;
    assert.ok(isMetroAreaIndexable(metro), m.slug);
    assert.equal(m.hot!.metroPath, `/markets/metro/${m.slug}`);
    const text = hotMarketPageText(m);
    assert.doesNotMatch(text, /fastest-growing|the fastest growth/i, m.slug);
    assert.doesNotMatch(text, NEVER, m.slug);
    assert.ok(m.hot!.growth > 0 && text.includes(`${m.hot!.growth}%`), m.slug);
    const g = purposeGrowth(metro)!;
    if (g.purchaseNow <= g.purchasePrev) {
      assert.equal(driverOf(g), "refinanceOnly", m.slug);
      assert.doesNotMatch(text, /both sides grew|supplied the rest|purchase loans (rose|grew|edged)|buyers carried/i, m.slug);
    }
  }
});

test("no two /loan-officers pages share more than 30% of their five-word runs", () => {
  const pages = [...HOT_MARKETS, ...CA_METRO_MARKETS, ...PLACES];
  let worst = { pair: "", score: 0 };
  for (const a of pages) {
    for (const b of pages) {
      if (a.slug >= b.slug) continue;
      const score = jaccard(shingles(cityMarketPageText(a)), shingles(cityMarketPageText(b)));
      if (score > worst.score) worst = { pair: `${a.slug} vs ${b.slug}`, score };
    }
  }
  assert.ok(worst.score <= 0.3, `${worst.pair}: ${worst.score}`);
});

test("every new page is in the sitemap once", () => {
  const urls = sitemap().map((entry) => entry.url);
  for (const m of [...PLACES, ...CA_METRO_MARKETS]) {
    assert.equal(urls.filter((u) => u.endsWith(`/loan-officers/${m.slug}`)).length, 1, m.slug);
  }
});
