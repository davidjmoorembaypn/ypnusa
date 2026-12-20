import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { REPORT_COUNTIES, LATEST_YEAR, sharePercent, averageLoan } from "@/content/market-report";
import { INDEXABLE_POSTS } from "@/lib/seo/clusters";
import { TERRITORY_CITY_POSTS } from "@/content/territories/related-posts";
import { CA_CENTRAL_VALLEY, COUNTY_LIMITS } from "@/content/territories/ca-central-valley";
import {
  SPOKE_SLUGS,
  UNIQUENESS_THRESHOLD,
  allSpokePages,
  cityFacts,
  cityPage,
  cityPageText,
  claimHref,
  indexableSpokePaths,
  spokeSimilarity,
  spokePageText,
  territorySitemapPaths,
} from "@/lib/territories";
import { jaccard, shingles } from "@/content/metro-areas";
import { TERRITORIES_REVIEWED_ON, founderReviewedGuides, guideDate, spokeArticleJsonLd } from "@/components/territories/json-ld";
import { FOUNDER_ID, ORGANIZATION_ID } from "@/lib/seo";

// Fixed dates so the limit year under test is explicit.
const IN_2026 = new Date("2026-12-15T12:00:00-08:00");
const IN_2027 = new Date("2027-02-01T12:00:00-08:00");

/** Words these pages must never use: promises, lead counts, the retired company name, a DRE number. */
const BANNED = /guarantee|days on market|hottest|leads? (a|per) (month|week)|search volume|young professionals? network|\bDRE\b|pre-?approved in|you will (be approved|qualify)|\d(\.\d+)?% (rate|apr)/i;
const BARE_ZIP = /\bZIPs?\b(?! [Cc]odes?)/;

const cities = CA_CENTRAL_VALLEY;
const spokes = allSpokePages(IN_2026);
const county = (slug: string) => REPORT_COUNTIES.find((item) => item.slug === slug)!.years[LATEST_YEAR];

describe("territory cities", () => {
  it("covers the eleven Central Valley markets, each with real residential ZIP codes and a county with limits", () => {
    assert.deepEqual(cities.map((city) => city.slug), ["visalia", "clovis", "bakersfield", "modesto", "stockton", "merced", "kingsburg", "tulare", "dinuba", "reedley", "fresno"]);
    const seen = new Set<string>();
    for (const city of cities) {
      const facts = cityFacts(city, IN_2026);
      assert.ok(facts.zips.length >= 1 && facts.zips.length <= 5, city.slug);
      for (const zip of facts.zips) {
        assert.match(zip.zip, /^9[35]\d{3}$/);
        assert.ok(!seen.has(zip.zip), `ZIP code ${zip.zip} listed twice`);
        seen.add(zip.zip);
        assert.ok(zip.medianHomeValue > 100_000 && zip.population > 1_000);
      }
      assert.ok(COUNTY_LIMITS[city.countyFips], city.slug);
    }
  });

  it("switches loan limits with the calendar year and keeps San Joaquin's FHA limit above the floor", () => {
    const stockton = cities.find((city) => city.slug === "stockton")!;
    const modesto = cities.find((city) => city.slug === "modesto")!;
    assert.equal(cityFacts(stockton, IN_2026).limits.fha, 678_500);
    assert.equal(cityFacts(stockton, IN_2027).limits.fha, 678_500);
    assert.equal(cityFacts(modesto, IN_2026).limits.fha, 545_100);
    assert.equal(cityFacts(modesto, IN_2027).limits.fha, 556_010);
    assert.equal(cityFacts(modesto, IN_2027).limits.conforming, 855_400);
  });

  it("keeps the comparisons the copy makes true to the data", () => {
    const share = (slug: string, pick: (year: ReturnType<typeof county>) => number) => sharePercent(pick(county(slug)), county(slug).total.count);
    const others = (mine: string) => ["tulare-county-ca", "fresno-county-ca", "kern-county-ca", "stanislaus-county-ca", "san-joaquin-county-ca", "merced-county-ca"].filter((slug) => slug !== mine);
    const highest = (mine: string, value: (slug: string) => number) => others(mine).every((slug) => value(mine) > value(slug));
    // Visalia: highest FHA share and the sharpest rise. Bakersfield: most loans, highest VA share.
    assert.ok(highest("tulare-county-ca", (slug) => share(slug, (year) => year.loanTypes.fha.count)));
    assert.ok(highest("kern-county-ca", (slug) => county(slug).total.count));
    assert.ok(highest("kern-county-ca", (slug) => share(slug, (year) => year.loanTypes.va.count)));
    // Modesto: highest home improvement share. Stockton: largest purchase loans, most conventional.
    assert.ok(highest("stanislaus-county-ca", (slug) => share(slug, (year) => year.purposes.homeImprovement.count)));
    assert.ok(highest("san-joaquin-county-ca", (slug) => averageLoan(county(slug).purposes.purchase)));
    assert.ok(highest("san-joaquin-county-ca", (slug) => share(slug, (year) => year.loanTypes.conventional.count)));
    // Merced: the smallest. Clovis: its top ZIP code is above the FHA limit in both years.
    assert.ok(others("merced-county-ca").every((slug) => county(slug).total.count > county("merced-county-ca").total.count * 1.5));
    const clovis = cities.find((city) => city.slug === "clovis")!;
    for (const now of [IN_2026, IN_2027]) assert.ok(cityFacts(clovis, now).topZip.medianHomeValue > cityFacts(clovis, now).limits.fha);
    // Fresno: its top ZIP code (far north Fresno) is above the FHA limit too, and under the conforming limit.
    const fresno = cities.find((city) => city.slug === "fresno")!;
    for (const now of [IN_2026, IN_2027]) {
      const facts = cityFacts(fresno, now);
      assert.ok(facts.topZip.medianHomeValue > facts.limits.fha && facts.topZip.medianHomeValue < facts.limits.conforming);
      assert.ok(facts.lowZip.medianHomeValue < facts.limits.fha);
    }
    // Everywhere else the copy says the top ZIP code is under the FHA limit.
    for (const city of cities.filter((item) => item.slug !== "clovis" && item.slug !== "fresno")) {
      for (const now of [IN_2026, IN_2027]) assert.ok(cityFacts(city, now).topZip.medianHomeValue < cityFacts(city, now).limits.fha, city.slug);
    }
  });

  it("keeps the comparisons the Tulare, Dinuba and Reedley copy makes true to the data", () => {
    const town = (slug: string) => cities.find((city) => city.slug === slug)!;
    for (const now of [IN_2026, IN_2027]) {
      // One ZIP code each, so a single paid plan covers the town.
      for (const slug of ["tulare", "dinuba", "reedley"]) assert.equal(cityFacts(town(slug), now).zips.length, 1, slug);
      // Dinuba and Reedley: the same limits on both sides of the Tulare and Fresno county line.
      assert.deepEqual(cityFacts(town("dinuba"), now).limits, cityFacts(town("reedley"), now).limits);
    }
    // Dinuba and Reedley: the town's median home value is under the county's average purchase loan.
    assert.ok(cityFacts(town("dinuba"), IN_2026).topZip.medianHomeValue < averageLoan(county("tulare-county-ca").purposes.purchase));
    assert.ok(cityFacts(town("reedley"), IN_2026).topZip.medianHomeValue < averageLoan(county("fresno-county-ca").purposes.purchase));
    // Dinuba: also under the county's average FHA loan. Tulare: FHA is more than a quarter of county loans.
    assert.ok(cityFacts(town("dinuba"), IN_2026).topZip.medianHomeValue < averageLoan(county("tulare-county-ca").loanTypes.fha));
    assert.ok(sharePercent(county("tulare-county-ca").loanTypes.fha.count, county("tulare-county-ca").total.count) > 25);
    // Tulare: most homes are owner-occupied. Visalia has three ZIP codes on its page.
    assert.ok(cityFacts(town("tulare"), IN_2026).topZip.ownerSharePct > 50);
    assert.equal(town("visalia").zips.length, 3);
  });

  it("writes city pages with short titles, descriptions and clean copy, in both limit years", () => {
    for (const now of [IN_2026, IN_2027]) {
      const pages = cities.map((city) => cityPage(city, now));
      for (const page of pages) {
        assert.ok(page.title.length <= 58, `${page.title} (${page.title.length})`);
        assert.ok(page.description.length <= 155, `${page.path} description ${page.description.length}`);
        const text = cityPageText(page);
        assert.doesNotMatch(text, BANNED, page.path);
        assert.doesNotMatch(text, BARE_ZIP, page.path);
        assert.doesNotMatch(text, /[{}]/, page.path);
        assert.ok(page.faq.length >= 4);
      }
      for (const page of pages) {
        for (const other of pages) {
          if (other.path === page.path) continue;
          const score = jaccard(shingles(cityPageText(page)), shingles(cityPageText(other)));
          assert.ok(score <= UNIQUENESS_THRESHOLD, `${page.path} shares ${Math.round(score * 100)}% with ${other.path}`);
        }
      }
    }
  });

  it("sends ZIP code buttons to the live check with the ZIP code and city", () => {
    assert.equal(claimHref("93277", "visalia"), "/claim-territory?zip=93277&city=visalia");
  });
});

describe("territory guides", () => {
  it("has four guides per city, each long enough, with short titles and clean copy", () => {
    assert.equal(spokes.length, cities.length * SPOKE_SLUGS.length);
    assert.equal(new Set(spokes.map((page) => page.title)).size, spokes.length);
    for (const now of [IN_2026, IN_2027]) {
      for (const page of allSpokePages(now)) {
        assert.ok(page.title.length <= 58, `${page.title} (${page.title.length})`);
        assert.ok(page.description.length <= 155, `${page.path} description ${page.description.length}`);
        assert.ok(page.words >= 650, `${page.path} has ${page.words} words`);
        const text = spokePageText(page);
        assert.doesNotMatch(text, BANNED, page.path);
        assert.doesNotMatch(`${text} ${page.title} ${page.description}`, BARE_ZIP, page.path);
        assert.doesNotMatch(text, /[{}]|\$-|NaN|undefined/, page.path);
        assert.equal(page.sections.length, 5);
        const headings = page.sections.map((section) => section.heading);
        assert.equal(new Set(headings).size, headings.length, `${page.path} repeats a heading`);
        for (const heading of headings) assert.ok(heading.length >= 8 && heading.length <= 60 && !/[{}]/.test(heading), `${page.path}: "${heading}"`);
      }
    }
  });

  it("keeps every guide different enough from every other guide to be indexed", () => {
    for (const page of spokes) {
      const worst = spokeSimilarity(page, spokes);
      assert.ok(worst.score <= UNIQUENESS_THRESHOLD, `${page.path} shares ${Math.round(worst.score * 100)}% of its phrases with ${worst.other}`);
    }
    assert.equal(indexableSpokePaths().size, spokes.length);
  });

  it("puts the founder's byline and review date only on guides he has read", () => {
    for (const page of spokes) {
      const article = spokeArticleJsonLd(page);
      const awaiting = ["tulare", "dinuba", "reedley", "fresno"].includes(page.city.slug);
      assert.equal(founderReviewedGuides(page.city.slug), !awaiting, page.path);
      assert.equal(article.author["@id"], awaiting ? ORGANIZATION_ID : FOUNDER_ID, page.path);
      assert.equal(article.datePublished, awaiting ? "2026-12-16" : TERRITORIES_REVIEWED_ON, page.path);
      assert.equal(guideDate(page.city.slug), article.dateModified, page.path);
    }
  });

  it("lists all 57 addresses for the sitemap, once each", () => {
    const paths = territorySitemapPaths().map((entry) => entry.path);
    assert.equal(paths.length, 57);
    assert.equal(new Set(paths).size, 57);
    assert.ok(paths.includes("/territories/ca/kingsburg/zip-code-lead-economics"));
  });
});

describe("territory city pages link to real blog posts", () => {
  it("names only published, indexable posts for cities that have a page", () => {
    const cities = new Set(CA_CENTRAL_VALLEY.map((c) => c.slug));
    const posts = new Set(INDEXABLE_POSTS.map((p) => p.slug));
    for (const [city, slugs] of Object.entries(TERRITORY_CITY_POSTS)) {
      assert.ok(cities.has(city), `${city} has no territory page`);
      for (const slug of slugs) assert.ok(posts.has(slug), `${city}: ${slug} is not an indexable post`);
    }
  });
});
