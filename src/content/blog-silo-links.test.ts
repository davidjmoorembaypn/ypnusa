import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { BLOG_EXTRA_LINKS } from "@/content/blog-silo-links";
import { ALL_BLOG_POSTS } from "@/content/blog-all";
import { METRO_AREAS, metroAreaPath, isMetroAreaIndexable } from "@/content/metro-areas";
import { US_STATES } from "@/content/us-states";

const BORROWER_PATHS = /^\/(mortgage-loans|zip|markets\/city|embed\/intake)(\/|$)/;

describe("blog extra links", () => {
  const entries = Object.entries(BLOG_EXTRA_LINKS);

  it("belong to real posts", () => {
    for (const [slug] of entries) assert.ok(ALL_BLOG_POSTS.some((p) => p.slug === slug), slug);
  });

  it("stay on loan officer pages, never the borrower pages", () => {
    for (const [slug, { links }] of entries) {
      assert.ok(links.length >= 1 && links.length <= 3, slug);
      for (const l of links) assert.ok(!BORROWER_PATHS.test(l.href), `${slug} -> ${l.href}`);
    }
  });

  it("point at state and metro pages that exist", () => {
    const metros = new Set(METRO_AREAS.filter(isMetroAreaIndexable).map((m) => metroAreaPath(m)));
    const states = new Set(US_STATES.map((s) => `/markets/${s.slug}`));
    for (const [slug, { links }] of entries) {
      for (const l of links) {
        if (l.href.startsWith("/markets/metro/")) assert.ok(metros.has(l.href), `${slug} -> ${l.href}`);
        else if (l.href.startsWith("/markets/")) assert.ok(states.has(l.href), `${slug} -> ${l.href}`);
      }
    }
  });

  it("do not repeat a link a post already has in its own text", () => {
    for (const [slug, { links }] of entries) {
      const post = ALL_BLOG_POSTS.find((p) => p.slug === slug)!;
      const body = `${post.html} ${post.closingHtml ?? ""}`;
      for (const l of links) assert.ok(!body.includes(`href="${l.href}"`), `${slug} already links ${l.href}`);
    }
  });
});
