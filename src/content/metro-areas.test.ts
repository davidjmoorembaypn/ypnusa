import { test } from "node:test";
import assert from "node:assert/strict";
import { METRO_AREA_HMDA, METRO_AREA_META } from "@/content/metro-areas-data";
import {
  METRO_AREAS,
  UNIQUENESS_THRESHOLD,
  applications,
  indexableMetroAreaSlugs,
  maxSimilarity,
  metroAreaDescription,
  metroAreaFindings,
  metroAreaPageText,
  metroAreaPlays,
  metroAreaTitle,
  statsFor,
} from "@/content/metro-areas";
import { metroAreaForZip, metroAreaZips } from "@/lib/metro-area-zips";

test("there are exactly 100 metro areas with unique codes and slugs", () => {
  assert.equal(METRO_AREA_META.length, 100);
  assert.equal(new Set(METRO_AREA_META.map((m) => m.code)).size, 100);
  assert.equal(new Set(METRO_AREA_META.map((m) => m.slug)).size, 100);
  for (const m of METRO_AREA_META) assert.ok(METRO_AREA_HMDA[m.code], `no data for ${m.code}`);
});

test("loan types and purposes add up to originations for every metro", () => {
  for (const m of METRO_AREA_META) {
    const d = METRO_AREA_HMDA[m.code].y2024;
    const n = d.actions.originated.count;
    const types = Object.values(d.loanTypes).reduce((s, x) => s + x.count, 0);
    const purposes = Object.values(d.purposes).reduce((s, x) => s + x.count, 0);
    assert.equal(types, n, `${m.slug} loan types`);
    assert.equal(purposes, n, `${m.slug} purposes`);
    assert.ok(n > 10000, `${m.slug} has ${n} loans`);
    assert.ok(applications(d.actions) > n, `${m.slug} applications`);
  }
});

test("ranks run 1..100 by originations", () => {
  METRO_AREAS.forEach((m, i) => {
    assert.equal(m.rank, i + 1);
    if (i) assert.ok(statsFor(METRO_AREAS[i - 1]).originations >= statsFor(m).originations);
  });
});

test("titles and descriptions fit search results and use house style", () => {
  for (const m of METRO_AREAS) {
    assert.ok(metroAreaTitle(m).length <= 60, metroAreaTitle(m));
    const text = `${metroAreaTitle(m)} ${metroAreaDescription(m)} ${metroAreaPageText(m)}`;
    assert.doesNotMatch(text, /Young Professional/i);
    assert.doesNotMatch(text, /\bZIP\b(?! code)/, `bare ZIP in ${m.slug}`);
    assert.doesNotMatch(text, /NaN|undefined|Infinity/, m.slug);
  }
});

test("every page has four findings and three distinct plays", () => {
  for (const m of METRO_AREAS) {
    assert.equal(metroAreaFindings(m).length, 4, m.slug);
    const plays = metroAreaPlays(m);
    assert.equal(plays.length, 3, m.slug);
    assert.equal(new Set(plays.map((p) => p.title)).size, 3, m.slug);
  }
});

test("page text is unique: no two metros share more than the threshold of 5-word shingles", () => {
  const scores = METRO_AREAS.map((m) => ({ slug: m.slug, ...maxSimilarity(m) }));
  const worst = scores.reduce((a, b) => (b.score > a.score ? b : a));
  assert.ok(worst.score <= UNIQUENESS_THRESHOLD, `${worst.slug} vs ${worst.other}: ${worst.score}`);
  assert.equal(indexableMetroAreaSlugs().size, 100);
});

test("ZIP code links go both ways", () => {
  const houston = METRO_AREAS.find((m) => m.slug === "houston-tx")!;
  const zips = metroAreaZips(houston);
  assert.ok(zips.length > 10);
  for (const z of zips) assert.equal(metroAreaForZip(z)?.slug, "houston-tx");
  assert.equal(metroAreaForZip({ city: "Wilmington", state: "NC" })?.slug, "wilmington-nc");
  assert.equal(metroAreaForZip({ city: "Wilmington", state: "DE" })?.slug, "wilmington-de");
  assert.equal(metroAreaForZip({ city: "Nowhere", state: "TX" }), undefined);
});

test("metroAreasMentionedIn finds clear city names and skips ambiguous ones without a state", async () => {
  const { metroAreasMentionedIn } = await import("@/content/metro-areas");
  const slugs = (t: string) => metroAreasMentionedIn(t).map((m) => m.slug);
  assert.deepEqual(slugs("<p>Buyers left Phoenix, AZ for Fresno. Fresno prices rose.</p>"), ["phoenix-az", "fresno-ca"]);
  assert.deepEqual(slugs("If a paragraph could be copied onto a Miami site, delete it."), []);
  assert.deepEqual(slugs("Portland and Columbus are growing."), []);
  assert.deepEqual(slugs("Leads in Portland, OR and Columbus, OH"), ["portland-or", "columbus-oh"]);
  assert.deepEqual(slugs("Leads in Washington, DC"), ["washington-dc"]);
  assert.equal(metroAreasMentionedIn("Houston, TX Dallas, TX Austin, TX Denver, CO Tampa, FL").length, 4);
  assert.deepEqual(slugs("<a href=\"/x\" title=\"Fresno\">a link</a>"), []);
});

test("one page per focus city carries the sales title, within search limits", async () => {
  const { FOCUS_CITY_PAGES, FOCUS_METRO_SLUGS, focusDescription, focusTitle, metroLocalNotes } = await import("@/content/metro-focus");
  const { WP_MARKET_PAGES } = await import("@/content/wp-import");
  assert.equal(FOCUS_METRO_SLUGS.size + Object.keys(FOCUS_CITY_PAGES).length, 51); // the owner's 50, plus Fresno
  for (const slug of FOCUS_METRO_SLUGS) {
    const m = METRO_AREAS.find((x) => x.slug === slug);
    assert.ok(m, slug);
    assert.ok(!(slug in FOCUS_CITY_PAGES), slug);
    assert.ok(!WP_MARKET_PAGES.some((p) => p.slug === slug), `${slug} also has a city guide`);
    assert.match(metroAreaTitle(m), /^Exclusive Mortgage Leads/);
    assert.ok(metroAreaDescription(m).length <= 155, metroAreaDescription(m));
    assert.equal(metroLocalNotes(m).length, 2, `${slug} needs local notes`);
  }
  for (const [slug, place] of Object.entries(FOCUS_CITY_PAGES)) {
    assert.ok(WP_MARKET_PAGES.some((p) => p.slug === slug), slug);
    assert.ok(focusTitle(place).length <= 60 && focusDescription(place).length <= 155, slug);
    const m = METRO_AREAS.find((x) => x.slug === slug);
    if (m) assert.doesNotMatch(metroAreaTitle(m), /Exclusive/);
  }
});

test("local notes are written for one place, not copied between metros", async () => {
  const { metroLocalNotes } = await import("@/content/metro-focus");
  const { jaccard, shingles } = await import("@/content/metro-areas");
  const notes = METRO_AREAS.map((m) => ({ slug: m.slug, set: shingles(metroLocalNotes(m).join(" ")) })).filter((n) => n.set.size);
  for (const a of notes) for (const b of notes) if (a.slug < b.slug) assert.ok(jaccard(a.set, b.set) < 0.05, `${a.slug} and ${b.slug}`);
});
