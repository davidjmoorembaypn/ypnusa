import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import { GET as feed } from "@/app/feed.xml/route";
import sitemap from "@/app/sitemap";
import { PILLAR_POSTS } from "@/content/blog-pillars";
import { LINKABLE_ASSETS } from "@/content/linkable-assets";
import { ALL_MLO_TOOLS, OFFICIAL_TOOL_GROUPS } from "@/content/mlo-tools";
import { buildEmbedSnippet } from "@/lib/embed-branding";
import { BUNDLED_MONITOR, monitorCsv, monitorView, parseMonitor } from "@/lib/central-valley-monitor";
import { shareTargets } from "@/lib/share-links";

const PAGES: Record<string, { page: string; embed: string }> = {
  "/research/central-valley-housing-monitor": { page: "src/app/research/central-valley-housing-monitor/page.tsx", embed: "/embed/central-valley" },
  "/research/mortgage-denial-rates": { page: "src/app/research/mortgage-denial-rates/page.tsx", embed: "/embed/denial-rates" },
  "/tools/loan-officers": { page: "src/app/tools/loan-officers/page.tsx", embed: "/embed/loan-officer-tools" },
};

describe("linkable assets", () => {
  it("are in the sitemap and the feed", async () => {
    const urls = new Set((await sitemap()).map((e) => e.url));
    const xml = await feed().text();
    assert.equal(LINKABLE_ASSETS.length, Object.keys(PAGES).length);
    for (const { path } of LINKABLE_ASSETS) {
      assert.ok(urls.has(`https://ypnus.com${path}`), path);
      assert.ok(xml.includes(`<link href="https://ypnus.com${path}"/>`), path);
    }
  });

  it("have an embed, structured data, and no dark background", () => {
    for (const [path, { page, embed }] of Object.entries(PAGES)) {
      const source = readFileSync(page, "utf8");
      assert.match(source, /<ShareAndEmbed/, path);
      assert.match(source, /application\/ld\+json/, path);
      assert.doesNotMatch(source, /bg-\[#09081b\]|DarkPageShell/, path);
      assert.ok(readFileSync(`src/app${embed}/layout.tsx`, "utf8").includes("ypn-light"), embed);
    }
    assert.doesNotMatch(readFileSync("src/app/embed/page.tsx", "utf8"), /DarkPageShell|text-white\//);
  });

  it("each get a contextual link from at least two pillar guides, and every guide links one", () => {
    for (const { path } of LINKABLE_ASSETS) {
      const linking = PILLAR_POSTS.filter((p) => p.html.includes(`href="${path}"`));
      assert.ok(linking.length >= 2, `${path}: ${linking.length}`);
    }
    for (const p of PILLAR_POSTS) assert.ok(LINKABLE_ASSETS.some(({ path }) => p.html.includes(`href="${path}"`)), p.slug);
  });

  it("the embed code keeps its credit link nofollow", () => {
    const code = buildEmbedSnippet({ origin: "https://ypnus.com", path: "/embed/central-valley", height: 460, title: "T", creditPath: "/research/central-valley-housing-monitor", creditText: "Credit" });
    assert.match(code, /<iframe src="https:\/\/ypnus\.com\/embed\/central-valley"/);
    assert.match(code, /<a href="https:\/\/ypnus\.com\/research\/central-valley-housing-monitor" rel="nofollow">Credit<\/a>/);
  });
});

describe("Central Valley monitor", () => {
  it("adds up", () => {
    const view = monitorView(BUNDLED_MONITOR);
    assert.equal(view.rows.length, 8);
    assert.equal(view.trend.length, 13);
    assert.equal(view.trend.at(-1)?.homes, view.total.homes);
    assert.equal(view.trend[0].homes, view.total.homesYearAgo);
    assert.equal(view.total.single + view.total.multi, view.total.homes);
    const year = view.permitMonth.slice(0, 4);
    const byHand = Object.entries(BUNDLED_MONITOR.permits)
      .filter(([m]) => m.startsWith(year))
      .reduce((n, [, row]) => n + Object.values(row).reduce((a, p) => a + p[0] + p[1], 0), 0);
    assert.equal(view.total.ytd, byHand);
    const lines = monitorCsv(BUNDLED_MONITOR).trim().split("\r\n");
    assert.equal((lines.length - 1) % 8, 0);
    assert.ok(lines.every((l) => l.split(",").length === 7));
  });

  it("rejects a remote copy with a gap, a missing county or a silly number", () => {
    const copy = () => JSON.parse(JSON.stringify(BUNDLED_MONITOR));
    assert.ok(parseMonitor(copy()));
    assert.equal(parseMonitor(null), null);
    assert.equal(parseMonitor({ fetchedOn: "2026-12-26" }), null);
    const gap = copy();
    delete gap.permits[Object.keys(gap.permits)[3]];
    assert.equal(parseMonitor(gap), null);
    const county = copy();
    delete county.permits[Object.keys(county.permits)[0]]["06107"];
    assert.equal(parseMonitor(county), null);
    const text = copy();
    text.unemployment[Object.keys(text.unemployment)[0]]["06107"] = "<b>9</b>";
    assert.equal(parseMonitor(text), null);
  });
});

describe("free tools directory", () => {
  it("lists each tool once, over https, with a description", () => {
    assert.equal(new Set(ALL_MLO_TOOLS.map((t) => t.href)).size, ALL_MLO_TOOLS.length);
    for (const t of ALL_MLO_TOOLS) assert.ok(t.description.length > 20, t.name);
    for (const t of OFFICIAL_TOOL_GROUPS.flatMap((g) => g.tools)) assert.match(new URL(t.href).protocol + new URL(t.href).hostname, /^https:.+(\.gov|google\.com|nmlsconsumeraccess\.org)$/, t.name);
  });
  it("our own tools exist in the sitemap", async () => {
    const urls = new Set((await sitemap()).map((e) => e.url));
    for (const t of ALL_MLO_TOOLS.filter((x) => x.href.startsWith("/"))) assert.ok(urls.has(`https://ypnus.com${t.href}`), t.href);
  });
});

describe("share links", () => {
  it("encode the address and title", () => {
    for (const { href } of shareTargets("https://ypnus.com/a?b=1&c=2", "Rates & jobs")) assert.ok(!href.includes("&c=2") && !href.includes("Rates & jobs"), href);
  });
});
