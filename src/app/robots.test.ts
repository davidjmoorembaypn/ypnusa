import { describe, it } from "node:test";
import assert from "node:assert/strict";
import robots, { AI_SEARCH_AGENTS, DISALLOWED_PATHS } from "./robots";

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
});
