import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { BLOG_EXTRA_LINKS } from "@/content/blog-silo-links";
import { INDEXABLE_POSTS, getRelatedPosts } from "@/lib/seo/clusters";
import { blogIndexJsonLd } from "@/lib/seo/blog-index-schema";

const indexable = new Map(INDEXABLE_POSTS.map((p) => [p.slug, p]));
const hrefs = Object.entries(BLOG_EXTRA_LINKS).flatMap(([slug, { links }]) => links.map((l) => ({ slug, ...l })));
const blogHrefs = hrefs.filter((l) => l.href.startsWith("/blog/"));

describe("related-guide links on blog posts", () => {
  it("use clean no-slash paths on this site, with no query, hash or .html", () => {
    for (const l of hrefs) {
      assert.match(l.href, /^\/[a-z0-9][a-z0-9/_-]*[a-z0-9]$/, `${l.slug} -> ${l.href}`);
      assert.ok(!l.href.endsWith("/") && !l.href.includes(".html"), `${l.slug} -> ${l.href}`);
    }
  });

  it("go from an indexable post to a different indexable post (never a redirecting slug)", () => {
    assert.ok(blogHrefs.length >= 8, "the related-guide links exist");
    for (const l of blogHrefs) {
      assert.ok(indexable.has(l.slug), `${l.slug} is not an indexable source`);
      assert.ok(indexable.has(l.href.slice("/blog/".length)), `${l.slug} -> ${l.href} is not indexable`);
      assert.notEqual(l.href, `/blog/${l.slug}`, `${l.slug} links to itself`);
    }
  });

  it("do not repeat a post the page already lists under related posts", () => {
    for (const l of blogHrefs) {
      const related = getRelatedPosts(l.slug, 5).map((p) => `/blog/${p.slug}`);
      assert.ok(!related.includes(l.href), `${l.slug} already shows ${l.href} as a related post`);
    }
  });

  it("vary the anchor text: no two links to one page share wording, and none copies the page title", () => {
    const byTarget = new Map<string, string[]>();
    for (const l of blogHrefs) {
      const label = l.label.trim().toLowerCase();
      const title = indexable.get(l.href.slice("/blog/".length))!.title.trim().toLowerCase();
      assert.notEqual(label, title, `${l.slug} uses the target's exact title as its anchor`);
      assert.ok(label.length >= 12 && label.length <= 90, `${l.slug} anchor length: ${l.label}`);
      byTarget.set(l.href, [...(byTarget.get(l.href) ?? []), label]);
    }
    for (const [href, labels] of byTarget) assert.equal(new Set(labels).size, labels.length, `${href} has repeated anchors`);
  });
});

describe("blog index schema", () => {
  const schema = blogIndexJsonLd(INDEXABLE_POSTS);
  const json = JSON.stringify(schema);

  it("lists exactly the posts the page prints, in order, once each", () => {
    const items = schema.mainEntity.itemListElement;
    assert.equal(items.length, INDEXABLE_POSTS.length);
    assert.equal(schema.mainEntity.numberOfItems, INDEXABLE_POSTS.length);
    items.forEach((item, i) => {
      assert.equal(item.position, i + 1);
      assert.equal(item.url, `https://ypnus.com/blog/${INDEXABLE_POSTS[i].slug}`);
      assert.equal(item.name, INDEXABLE_POSTS[i].title);
    });
    assert.equal(new Set(items.map((i) => i.url)).size, items.length);
  });

  it("uses only clean https://ypnus.com URLs without a trailing slash", () => {
    const urls = (json.match(/https?:\/\/[^"]+/g) ?? []).filter((u) => u !== "https://schema.org");
    assert.ok(urls.length > 100);
    for (const u of urls) {
      assert.ok(u.startsWith("https://ypnus.com"), u);
      const path = u.split("#")[0]; // "https://ypnus.com/#website" is the site's own id, not a page URL
      assert.ok(!path.endsWith("/") || path === "https://ypnus.com/", u);
      assert.ok(!u.includes(".html"), u);
    }
  });

  it("makes no ratings, reviews or offers", () => {
    assert.doesNotMatch(json, /aggregateRating|"review"|ratingValue|reviewCount|"Offer"/);
  });
});
