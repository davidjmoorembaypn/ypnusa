import assert from "node:assert/strict";
import { it } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { WpMarketDirectory } from "@/components/wp-market-directory";
import { WP_MARKET_PAGES, WP_TOP_PAGES } from "@/content/wp-import";
import { prepareWpHtml } from "@/lib/wp-html";

it("renders direct city links and gives visitors a way to check a ZIP code first", () => {
  const directory = renderToStaticMarkup(createElement(WpMarketDirectory));
  assert.match(directory, /href="\/check-zip"[^>]*>Check your ZIP code<\/a>/);
  assert.match(directory, /href="\/markets\/metro"/);
  for (const { slug } of WP_MARKET_PAGES) {
    assert.ok(directory.includes(`href="/markets/${slug}"`), slug);
  }
  assert.match(directory, />Hartford, CT<\/a>/);
});

it("keeps the Markets H1 and search title distinct and explains territory terms", () => {
  const page = WP_TOP_PAGES.find((item) => item.slug === "markets");
  assert.ok(page);
  assert.equal(page.title, "Mortgage Markets for Loan Officers");
  assert.equal(page.seoTitle, "Mortgage Markets for Loan Officers | YPN USA");

  const { html } = prepareWpHtml(page.html, true);
  assert.doesNotMatch(html, /<h1\b|leads-in-\{city\}|greater exclusive territory|primary three ZIP/i);
  assert.match(html, /Live lead delivery starts with a paid subscription/);
  assert.match(html, /ZIP code locks at your first payment/);
  assert.match(html, /Each paid plan includes one ZIP code exclusive within YPN USA/);
  assert.match(html, /additional ZIP codes available as paid add-ons/);
});
