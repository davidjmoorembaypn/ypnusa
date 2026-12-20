import assert from "node:assert/strict";
import test from "node:test";
import { ALL_BLOG_POSTS } from "@/content/blog-all";
import { COMPARE_PAGES } from "@/content/compare-pages";
import { LOAN_OFFICER_MARKETS } from "@/content/hot-markets";
import { METRO_AREAS, isMetroAreaIndexable, metroAreaPath } from "@/content/metro-areas";
import { WP_LOAN_TYPE_PAGES, WP_MARKET_PAGES } from "@/content/wp-import";
import { MAX_CONTEXTUAL_LINKS, cityGuideLinks, comparisonLinks, loanTypeLinks, metroReportLinks, nearbyMarketLinks, type ContextualLink } from "./contextual-links";

const known = new Set([
  ...METRO_AREAS.filter(isMetroAreaIndexable).map(metroAreaPath),
  ...LOAN_OFFICER_MARKETS.map((m) => `/loan-officers/${m.slug}`),
  ...WP_MARKET_PAGES.map((p) => `/markets/${p.slug}`),
  ...WP_LOAN_TYPE_PAGES.map((p) => `/loan-types/${p.slug}`),
  "/loan-types",
  "/pricing",
  "/roi",
  "/tools/loan-officer-income-calculator",
  ...ALL_BLOG_POSTS.map((post) => `/blog/${post.slug}`),
]);

const groups: Array<[string, ContextualLink[], number]> = [
  ...METRO_AREAS.map((m): [string, ContextualLink[], number] => [metroAreaPath(m), metroReportLinks(m), 4]),
  ...WP_MARKET_PAGES.map((p): [string, ContextualLink[], number] => [`/markets/${p.slug}`, cityGuideLinks(p.slug), 2]),
  ...WP_LOAN_TYPE_PAGES.map((p): [string, ContextualLink[], number] => [`/loan-types/${p.slug}`, loanTypeLinks(p.slug), 3]),
  ...LOAN_OFFICER_MARKETS.map((m): [string, ContextualLink[], number] => [`/loan-officers/${m.slug}`, nearbyMarketLinks(m), 0]),
  [COMPARE_PAGES[0].path, comparisonLinks(), 3],
];

test("related links go to pages that exist, never to the page itself, never twice, and stay within the limit", () => {
  for (const [path, links, min] of groups) {
    const hrefs = links.map((l) => l.href);
    assert.ok(hrefs.length >= min && hrefs.length <= MAX_CONTEXTUAL_LINKS, `${path}: ${hrefs.length} links`);
    assert.equal(new Set(hrefs).size, hrefs.length, `${path} repeats a link`);
    assert.ok(!hrefs.includes(path), `${path} links to itself`);
    for (const l of links) {
      assert.ok(known.has(l.href), `${path} -> ${l.href}`);
      assert.ok(l.label.length >= 8 && !/undefined|NaN/.test(l.label), `${path}: "${l.label}"`);
    }
  }
});

test("Central Valley city pages link to real neighbors", () => {
  const ceres = LOAN_OFFICER_MARKETS.find((m) => m.slug === "ceres-ca")!;
  assert.ok(nearbyMarketLinks(ceres).some((l) => l.href === "/loan-officers/turlock-ca"));
});
