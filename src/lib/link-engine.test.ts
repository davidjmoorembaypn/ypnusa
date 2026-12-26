import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, it } from "node:test";
import sitemap from "@/app/sitemap";
import {
  STORY_ORDER,
  checkListing,
  cleanText,
  externalLinks,
  isPublicWebUrl,
  linkState,
  linksToCheck,
  readSitemap,
  reportMarkdown,
  rivalsListed,
  robotsAllows,
  storyDraft,
  storyForDay,
  topicFor,
  type EngineTopic,
} from "./link-engine";
import { FOUNDER_NMLS_PARENTHETICAL } from "./founder-license";

const config = JSON.parse(readFileSync(join(process.cwd(), "ops/link-engine/config.json"), "utf8")) as {
  topics: EngineTopic[];
  pages: string[];
  sites: string[];
  rivals: string[];
};

describe("config", () => {
  it("offers only pages that are in the sitemap", () => {
    const paths = new Set(sitemap().map((e) => new URL(e.url).pathname));
    for (const topic of config.topics) assert.ok(paths.has(topic.target), topic.target);
  });
  it("lists only public pages, each once", () => {
    const all = [...config.pages, ...config.sites];
    assert.ok(all.every(isPublicWebUrl));
    assert.equal(new Set(all).size, all.length);
  });
});

describe("reading pages", () => {
  it("collects links to other sites only, once each", () => {
    const html = `<a href="/own">a</a><a href="https://blog.site.com/x">same site</a>
      <a class="b" href='https://other.org/p#part'>Other <b>page</b></a><a href="https://other.org/p">again</a>
      <a href="mailto:a@b.co">m</a><a href="http://127.0.0.1/admin">ip</a><!-- <a href="https://hidden.org/">h</a> -->
      <script>var x = '<a href="https://script.org/">s</a>'</script>`;
    assert.deepEqual(externalLinks(html, "https://www.site.com/post"), [{ url: "https://other.org/p", anchor: "Other page" }]);
  });
  it("refuses private and odd addresses", () => {
    for (const url of ["http://localhost/x", "http://10.0.0.1/", "http://[::1]/", "ftp://a.com/", "https://u:p@a.com/", "https://a.com:8080/", "http://metadata.google.internal/", "javascript:alert(1)"]) {
      assert.equal(isPublicWebUrl(url), false, url);
    }
    assert.equal(isPublicWebUrl("https://guides.library.cornell.edu/usStatistics/housing"), true);
  });
  it("strips markup and table characters from other sites' text", () => {
    assert.equal(cleanText("Top | <b>10</b> `tools`\n[x](y) &amp; more"), "Top 10 tools x (y) & more");
    assert.equal(cleanText("a".repeat(200), 50).length, 50);
  });
  it("reads sitemaps and indexes", () => {
    assert.deepEqual(readSitemap("<urlset><url><loc>https://a.com/x</loc></url></urlset>"), { index: false, urls: ["https://a.com/x"] });
    assert.equal(readSitemap("<sitemapindex><sitemap><loc>https://a.com/s.xml</loc></sitemap></sitemapindex>").index, true);
  });
  it("matches topics on whole words", () => {
    const topics = [{ name: "Rules", target: "/r", words: ["trid"] }, { name: "Calc", target: "/c", words: ["mortgage calculator"] }];
    assert.equal(topicFor("a stride forward", topics), null);
    assert.equal(topicFor("/best-mortgage-calculators/", topics)?.name, "Calc");
  });
});

describe("robots.txt", () => {
  const robots = "User-agent: BadBot\nDisallow: /\n\nUser-agent: *\nDisallow: /private\nAllow: /private/ok\nDisallow: /*.pdf$";
  it("follows the general group, longest rule first", () => {
    assert.equal(robotsAllows(robots, "/blog"), true);
    assert.equal(robotsAllows(robots, "/private/x"), false);
    assert.equal(robotsAllows(robots, "/private/ok/1"), true);
    assert.equal(robotsAllows(robots, "/a.pdf"), false);
    assert.equal(robotsAllows(robots, "/a.pdf?x=1"), true);
    assert.equal(robotsAllows("User-agent: *\nDisallow: /", "/x"), false);
    assert.equal(robotsAllows("User-agent: a\nUser-agent: *\nDisallow: /x", "/x"), false);
    assert.equal(robotsAllows("", "/x"), true);
  });
});

describe("chances", () => {
  it("calls a link dead only when it is plainly gone", () => {
    assert.equal(linkState({ status: 404 }), "dead");
    assert.equal(linkState({ status: 410 }), "dead");
    assert.equal(linkState({ errorCode: "ENOTFOUND" }), "dead");
    for (const status of [401, 403, 429, 500, 503]) assert.equal(linkState({ status }), "unsure", String(status));
    assert.equal(linkState({ errorCode: "TimeoutError" }), "unsure");
    assert.equal(linkState({ status: 200 }), "alive");
  });
  it("tests on-topic links and skips social ones", () => {
    const links = [
      { url: "https://www.ffiec.gov/hmda/old.htm", anchor: "HMDA data" },
      { url: "https://www.facebook.com/hmda", anchor: "HMDA on Facebook" },
      { url: "https://recipes.com/soup", anchor: "Soup" },
    ];
    assert.deepEqual(linksToCheck(links, config.topics).map((l) => [l.url, l.topic.target]), [["https://www.ffiec.gov/hmda/old.htm", "/research/mortgage-denial-rates"]]);
    // On a page about one of our topics every content link is tested, marked for a person to judge.
    assert.deepEqual(linksToCheck([...links].reverse(), config.topics, config.topics[2]).map((l) => [l.anchor, l.match]), [["HMDA data", "link"], ["Soup", "page"]]);
  });
  it("needs two rivals and no ypnus.com link", () => {
    const link = (url: string) => ({ url, anchor: "" });
    const two = [link("https://bntouch.com/"), link("https://www.leadpops.com/x"), link("https://bntouch.com/y")];
    assert.equal(rivalsListed(two, config.rivals, ["ypnus.com"]).length, 2);
    assert.equal(rivalsListed(two.slice(0, 1), config.rivals, ["ypnus.com"]).length, 0);
    assert.equal(rivalsListed([...two, link("https://ypnus.com/")], config.rivals, ["ypnus.com"]).length, 0);
  });
});

describe("listings", () => {
  const listing = { name: "X", url: "https://x.com/ypn", expect: ["YPN USA", "Dinuba"] };
  it("tells a good listing from one with wrong details or no link", () => {
    const link = '<a rel="nofollow" href="https://ypnus.com/">site</a>';
    assert.equal(checkListing(listing, `<p>YPN USA, Dinuba</p>${link}`).state, "ok");
    assert.equal(checkListing(listing, `<p>YPN USA, Dinuba</p>${link}`).link?.nofollow, true);
    const wrong = checkListing(listing, `<p>YPN USA, Reedley</p>${link}`);
    assert.equal(wrong.state, "wrong-details");
    assert.deepEqual(wrong.missing, ["Dinuba"]);
    assert.equal(checkListing(listing, "<p>YPN USA, Dinuba</p>").state, "link-missing");
  });
});

describe("story of the day", () => {
  it("goes through all 100 metros before repeating", () => {
    const seen = new Set(Array.from({ length: 100 }, (_, i) => storyForDay(new Date(Date.UTC(2027, 0, 1 + i)).toISOString().slice(0, 10), "2027-01-01").code));
    assert.equal(seen.size, STORY_ORDER.length);
    assert.equal(storyForDay("2027-01-01", "2027-01-01").code, STORY_ORDER[0].code);
  });
  it("drafts an honest email with the opt-out line and no promises", () => {
    for (const row of STORY_ORDER) {
      const { subject, body } = storyDraft(row);
      assert.match(body, /\/research\/mortgage-denial-rates/);
      assert.match(body, /reply "no thanks"/);
      assert.ok(body.includes(`loan officer for 25+ years${FOUNDER_NMLS_PARENTHETICAL}.`));
      assert.doesNotMatch(`${subject} ${body}`, /DRE|guarantee|undefined|NaN|\bZIP\b(?! code)/);
    }
  });
  it("writes a report even on an empty day", () => {
    const md = reportMarkdown({ date: "2027-01-01", pagesRead: 0, linksChecked: 0, newChances: [], openChances: 0, listings: [], story: storyDraft(STORY_ORDER[0]), problems: [] });
    assert.match(md, /None today\./);
    assert.match(md, /Nothing was sent/);
  });
});
