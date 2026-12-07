import { describe, it } from "node:test";
import assert from "node:assert/strict";
import robots, { AI_SEARCH_AGENTS, DISALLOWED_PATHS } from "./robots";
import sitemap from "./sitemap";
import { GET as localSitemap } from "./local-seo-sitemap.xml/route";

describe("robots.txt", () => {
  const result = robots();
  const rules = Array.isArray(result.rules) ? result.rules : [result.rules];

  it("keeps the same disallows for every crawler group", () => {
    assert.equal(rules.length, 2);
    for (const rule of rules) {
      assert.equal(rule.allow, "/");
      assert.deepEqual(rule.disallow, DISALLOWED_PATHS);
    }
  });

  it("names the AI search agents in their own group", () => {
    assert.equal(rules[0].userAgent, "*");
    assert.deepEqual(rules[1].userAgent, AI_SEARCH_AGENTS);
  });

  it("never blocks public pages or the gone /wp-admin/ address", () => {
    for (const path of ["/", "/pricing", "/zip/93618", "/blog/", "/sms-opt-in", "/llms.txt", "/wp-admin/", "/.well-known/"]) {
      assert.ok(!DISALLOWED_PATHS.some((d) => path.startsWith(d)), path);
    }
  });

  it("lists both sitemaps on the canonical origin", () => {
    assert.deepEqual(result.sitemap, ["https://ypnus.com/sitemap.xml", "https://ypnus.com/local-seo-sitemap.xml"]);
  });

  it("lists public tools and cities exactly once across the sitemaps", async () => {
    const main = sitemap().map(({ url }) => url);
    const cities = [...(await localSitemap().text()).matchAll(/<loc>([^<]+)<\/loc>/g)].map((match) => match[1]);
    const all = [...main, ...cities];
    assert.equal(new Set(all).size, all.length);
    assert.ok(main.includes("https://ypnus.com/check-zip"));
    assert.ok(cities.includes("https://ypnus.com/mortgage-broker/fresno-ca"));
    assert.ok(cities.includes("https://ypnus.com/mortgage-broker/clovis-ca"));
  });
});
