import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  INDEXABLE_POSTS,
  TOPIC_CLUSTERS,
  getClusterPosts,
  getPostCluster,
  getRelatedPosts,
  MIN_RELATED_INBOUND,
  isThinPost,
} from "./clusters";

describe("topic clusters", () => {
  it("assigns every indexable post to exactly one cluster", () => {
    const seen = new Set<string>();
    for (const cluster of TOPIC_CLUSTERS) {
      for (const post of getClusterPosts(cluster.slug)) {
        assert.ok(!seen.has(post.slug), `${post.slug} in two clusters`);
        seen.add(post.slug);
      }
    }
    assert.equal(seen.size, INDEXABLE_POSTS.length);
  });

  it("gives every cluster enough posts to justify a pillar page", () => {
    for (const cluster of TOPIC_CLUSTERS) {
      assert.ok(getClusterPosts(cluster.slug).length >= 5, `${cluster.slug} is too thin`);
    }
  });

  it("keeps pillar titles and descriptions inside SERP limits", () => {
    for (const c of TOPIC_CLUSTERS) {
      assert.ok(c.title.length <= 60, `${c.slug} title ${c.title.length}`);
      assert.ok(c.description.length <= 160, `${c.slug} description ${c.description.length}`);
    }
  });

  it("excludes thin migrated stubs", () => {
    assert.ok(isThinPost({ slug: "external-image-for-post-5", title: "x", html: "<img/>" }));
    assert.ok(!INDEXABLE_POSTS.some((p) => /^external-image/.test(p.slug)));
  });

  it("returns same-cluster related posts without the post itself", () => {
    const post = INDEXABLE_POSTS[0];
    const cluster = getPostCluster(post.slug);
    assert.ok(cluster);
    const related = getRelatedPosts(post.slug, 4);
    assert.ok(related.length > 0 && related.length <= 4);
    for (const r of related) {
      assert.notEqual(r.slug, post.slug);
      assert.equal(getPostCluster(r.slug)?.slug, cluster.slug);
    }
  });
});

describe("related posts spread the links around", () => {
  it("lists every clustered post as related on at least MIN_RELATED_INBOUND other posts", () => {
    const inbound = new Map<string, number>();
    for (const post of INDEXABLE_POSTS) {
      const related = getRelatedPosts(post.slug, 5);
      const slugs = related.map((r) => r.slug);
      assert.ok(related.length <= 5, `${post.slug} lists ${related.length}`);
      assert.equal(new Set(slugs).size, slugs.length, `${post.slug} lists a post twice`);
      assert.ok(!slugs.includes(post.slug), `${post.slug} lists itself`);
      for (const slug of slugs) inbound.set(slug, (inbound.get(slug) ?? 0) + 1);
    }
    const weak = INDEXABLE_POSTS.filter((p) => getPostCluster(p.slug) && (inbound.get(p.slug) ?? 0) < MIN_RELATED_INBOUND);
    assert.deepEqual(weak.map((p) => `${p.slug}: ${inbound.get(p.slug) ?? 0}`), []);
  });
});
