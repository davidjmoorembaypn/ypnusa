import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { BLOG_EXTRA_LINKS } from "@/content/blog-silo-links";

/**
 * Audience silos (CLAUDE.md): loan officer pages (blog, /pricing, /claim-territory) and homeowner pages
 * (/mortgage-loans/*, /zip, city guides) never link into each other's calls to action.
 */
const HOMEOWNER_SOURCES = [
  "src/components/program-page.tsx",
  "src/components/niche-calculators/calculator-page.tsx",
  "src/content/niche-calculators.ts",
  "src/components/life-event-guide-page.tsx",
  "src/components/loan-limits/loan-limits-pages.tsx",
  "src/app/mortgage-loans/loan-limits/page.tsx",
  "src/app/mortgage-loans/loan-limits/lookup/page.tsx",
  "src/app/mortgage-loans/loan-limits/[state]/page.tsx",
];

test("homeowner pages carry no pricing or claim-territory links in their body", () => {
  for (const file of HOMEOWNER_SOURCES) {
    const text = readFileSync(file, "utf8");
    assert.doesNotMatch(text, /["'`]\/pricing["'`/?#]/, `${file} links to /pricing`);
    assert.doesNotMatch(text, /["'`]\/claim-territory["'`/?#]/, `${file} links to /claim-territory`);
  }
});

test("blog posts only get loan officer extra links, never borrower pages", () => {
  const borrower = /^\/(mortgage-loans|markets\/city|zip|mortgage-broker|self-employed-mortgage)(\/|$)/;
  for (const [slug, block] of Object.entries(BLOG_EXTRA_LINKS)) {
    for (const link of block.links) assert.doesNotMatch(link.href, borrower, `${slug} links to ${link.href}`);
  }
});

test("every blog post template renders a ZIP / plans call to action", () => {
  const page = readFileSync("src/app/blog/[slug]/page.tsx", "utf8");
  assert.match(page, /<StickyCtaBar source="blog_post"/);
  assert.match(readFileSync("src/components/sticky-cta-bar.tsx", "utf8"), /href="\/claim-territory"/);
  assert.match(page, /NextStepBlock/);
  assert.match(readFileSync("src/lib/cta/next-steps.ts", "utf8"), /href: "\/pricing"/);
});

test("the Cerebro launcher sits above the phone ZIP code bar on guide pages, not on its button", () => {
  assert.match(readFileSync("src/components/sticky-cta-bar.tsx", "utf8"), /<div data-sticky-cta-bar=""/);
  assert.match(
    readFileSync("src/app/globals.css", "utf8"),
    /:root:has\(\[data-sticky-cta-bar\]\) \{\s*--ypn-sticky-zip-bar: 4\.5rem;/,
  );
  assert.match(
    readFileSync("src/components/assistant/floating-assistant-widget.tsx", "utf8"),
    /bottom-\[calc\(var\(--ypn-sticky-zip-bar,0px\)/,
  );
});
