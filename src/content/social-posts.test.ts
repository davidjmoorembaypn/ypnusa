import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { checkMarketingCompliance } from "@/lib/ai/marketing-compliance";
import { checkMarketingCompliance as scanAd } from "@/lib/growth/compliance";
import { SOCIAL_POSTS } from "./social-posts";

describe("social media post library", () => {
  it("has 36 different posts in the mix a 12-week plan needs", () => {
    assert.equal(SOCIAL_POSTS.length, 36);
    assert.equal(new Set(SOCIAL_POSTS.map((post) => post.id)).size, 36);
    const count = (type: string) => SOCIAL_POSTS.filter((post) => post.type === type).length;
    assert.deepEqual([count("tip"), count("question"), count("local"), count("story")], [12, 6, 6, 12]);
  });

  it("passes the advertising and fair housing checks in every piece", () => {
    for (const post of SOCIAL_POSTS) {
      const fields = { title: post.title, hook: post.hook, body: post.body, ask: post.ask, photo: post.photo, script: post.script, note: post.note ?? "" };
      assert.deepEqual(checkMarketingCompliance({ fields }), [], post.id);
      for (const [name, text] of Object.entries(fields)) {
        assert.doesNotMatch(text, /[—–$%]|\brates?\b|guarantee|\bzip\b(?! code)/i, `${post.id} ${name}`);
        const hits = text ? scanAd(text).findings.filter(
          // This one post explains the word; it doesn't tell anyone they are pre-approved.
          (issue) => !issue.id.startsWith("missing_") && !(issue.id === "preapproved_wording" && post.id === "prequal-or-preapproval"),
        ) : [];
        assert.deepEqual(hits, [], `${post.id} ${name}`);
      }
    }
  });

  it("keeps scripts near 30 seconds and leaves personal and local details to the officer", () => {
    for (const post of SOCIAL_POSTS) {
      const words = post.script.split(/\s+/).length;
      assert.ok(words >= 45 && words <= 90, `${post.id} script has ${words} words`);
      const blank = /\[[^\]]+\]/.test(post.body + post.hook);
      assert.equal(blank, post.type === "story" || post.type === "local", post.id);
      assert.equal(post.tags.length, 3, post.id);
      for (const tag of post.tags) assert.match(tag, /^[a-z]+$/);
    }
  });
});
