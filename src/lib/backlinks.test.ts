import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, it } from "node:test";
import { REPORT_COUNTIES, countyTakeaways } from "@/content/market-report";
import {
  OUTREACH_FOOTER,
  buildDisavowFile,
  countyDataPitch,
  findLinkTo,
  judgeReferringDomains,
  keepHandFilledColumns,
  parseCsv,
  prospectsCsv,
  rankProspects,
  registrableDomain,
  type BacklinkRow,
  type GapRow,
  type ProspectRule,
} from "@/lib/backlinks";

const DIR = join(process.cwd(), "ops/backlinks");

function link(domain: string, spam: number, anchor = "ypnus.com", path = "/page"): BacklinkRow {
  return { domain_from: domain, url_from: `https://${domain}${path}`, url_to: "https://ypnus.com/", anchor, dofollow: true, first_seen: null, spam_score: spam };
}

describe("registrableDomain", () => {
  it("drops subdomains but keeps three labels where the suffix is open to anyone", () => {
    assert.equal(registrableDomain("expert-portal.prepaidgiftbalance.online"), "prepaidgiftbalance.online");
    assert.equal(registrableDomain("www.saashub.com"), "saashub.com");
    assert.equal(registrableDomain("ggmap.us.com"), "ggmap.us.com");
    assert.equal(registrableDomain("a.b.example.co.uk"), "example.co.uk");
    assert.equal(registrableDomain("example.com"), "example.com");
  });
});

describe("judgeReferringDomains", () => {
  const keep = new Set(["saashub.com"]);

  it("disavows link sellers by their wording, whatever the score", () => {
    const [v] = judgeReferringDomains([link("quiet.shop", 10, "High Quality Dofollow Backlinks DA 50 Premium PBN Network")], keep);
    assert.equal(v.verdict, "disavow");
  });

  it("reads the wording in the page address too", () => {
    const [v] = judgeReferringDomains([link("leon.agency", 45, "ypnus.com", "/increase-backlinks-da-ahrefs-dr")], keep);
    assert.equal(v.verdict, "disavow");
  });

  it("judges an address it cannot decode instead of stopping", () => {
    const verdicts = judgeReferringDomains(
      [link("cafe.example", 5, "ypnus.com", "/caf%E9.html"), link("sale.example", 5, "ypnus.com", "/100%-buy-backlinks%E9")],
      new Set(),
    );
    assert.deepEqual(verdicts.map((v) => [v.domain, v.verdict]), [["cafe.example", "keep"], ["sale.example", "disavow"]]);
  });

  it("disavows on a high score, asks a person in the middle and keeps the rest", () => {
    const byDomain = Object.fromEntries(
      judgeReferringDomains([link("bad.xyz", 70), link("unsure.eu", 50), link("fine.org", 5)], keep).map((v) => [v.domain, v.verdict]),
    );
    assert.deepEqual(byDomain, { "bad.xyz": "disavow", "unsure.eu": "review", "fine.org": "keep" });
  });

  it("never disavows a domain on the keep list", () => {
    const [v] = judgeReferringDomains([link("www.saashub.com", 95, "Buy backlinks cheap")], keep);
    assert.equal(v.verdict, "keep");
  });

  it("judges a site once, by its worst link", () => {
    const verdicts = judgeReferringDomains([link("a.spam.shop", 10), link("b.spam.shop", 80)], keep);
    assert.equal(verdicts.length, 1);
    assert.deepEqual([verdicts[0].domain, verdicts[0].verdict, verdicts[0].links], ["spam.shop", "disavow", 2]);
  });
});

describe("buildDisavowFile", () => {
  it("writes Google's format: comments and one domain: line per site", () => {
    const file = buildDisavowFile(judgeReferringDomains([link("bad.xyz", 70), link("unsure.eu", 50), link("fine.org", 5)], new Set()), "2026-12-06");
    const lines = file.split("\n").filter((line) => line && !line.startsWith("#"));
    assert.deepEqual(lines, ["domain:bad.xyz"]);
    assert.match(file, /# unsure\.eu/);
    assert.doesNotMatch(file, /fine\.org/);
  });

  it("matches the file checked in for the newest snapshot, and leaves real listings out", () => {
    const newest = readdirSync(join(DIR, "snapshots")).filter((name) => name.startsWith("backlinks-")).sort().pop()!;
    const rows = (JSON.parse(readFileSync(join(DIR, "snapshots", newest), "utf8")) as { backlinks: BacklinkRow[] }).backlinks;
    const keep = new Set(
      readFileSync(join(DIR, "keep.txt"), "utf8").split("\n").map((line) => line.replace(/#.*$/, "").trim()).filter(Boolean),
    );
    const file = buildDisavowFile(judgeReferringDomains(rows, keep), newest.slice("backlinks-".length, -".json".length));
    assert.equal(readFileSync(join(DIR, "disavow.txt"), "utf8"), file, 'run "npm run backlinks -- disavow"');
    for (const domain of keep) assert.doesNotMatch(file, new RegExp(`^domain:${domain.replace(/\./g, "\\.")}$`, "m"));
    for (const line of file.split("\n")) assert.ok(!line || line.startsWith("#") || /^domain:[a-z0-9.-]+\.[a-z]{2,}$/.test(line), line);
  });
});

describe("rankProspects", () => {
  const gap: GapRow[] = [
    { domain: "press.com", domain_rank: 500, spam_score: 2, competitor_count: 6, earned: false },
    { domain: "profile.com", domain_rank: 300, spam_score: 2, competitor_count: 3, earned: false },
    { domain: "junk.info", domain_rank: 900, spam_score: 2, competitor_count: 8, earned: false },
    { domain: "unknown.io", domain_rank: 400, spam_score: 2, competitor_count: 4, earned: false },
    { domain: "have.com", domain_rank: 700, spam_score: 2, competitor_count: 9, earned: true },
  ];
  const rules: Record<string, ProspectRule> = {
    "press.com": { tier: "press", action: "Offer a quote." },
    "profile.com": { tier: "profile", action: "Create the profile.", target: "https://ypnus.com/" },
    "junk.info": { tier: "skip", action: "No action." },
  };

  it("puts free profiles first, unknown sites after the ones with a plan, and skips last", () => {
    assert.deepEqual(rankProspects(gap, rules).map((p) => p.domain), ["profile.com", "press.com", "unknown.io", "junk.info"]);
  });

  it("leaves skips and links already earned out of the work queue", () => {
    const csv = prospectsCsv(rankProspects(gap, rules));
    assert.doesNotMatch(csv, /junk\.info|have\.com/);
    assert.equal(csv.trim().split("\n").length, 4);
  });

  it("keeps what was filled in by hand when the queue is rebuilt, including a note that runs over two lines", () => {
    const fresh = prospectsCsv(rankProspects(gap, rules));
    const [header, first, ...rest] = fresh.trimEnd().split("\n");
    const edited = [header, first.replace(/,,,,$/, ',submitted,2026-12-10,https://profile.com/ypn-usa,"Asked for a logo, then\r\nsaid ""live next week"""'), ...rest].join("\n");
    const rebuilt = keepHandFilledColumns(fresh, edited);
    const row = parseCsv(rebuilt).find((cells) => cells[1] === "profile.com")!;
    assert.deepEqual(row.slice(9), ["submitted", "2026-12-10", "https://profile.com/ypn-usa", 'Asked for a logo, then\r\nsaid "live next week"']);
    assert.equal(parseCsv(rebuilt).length, parseCsv(fresh).length);
    assert.equal(keepHandFilledColumns(rebuilt, rebuilt), rebuilt);
    assert.equal(keepHandFilledColumns(fresh, ""), fresh);
  });

  it("has a rule for every domain in the newest link gap", () => {
    const newest = readdirSync(join(DIR, "snapshots")).filter((name) => name.startsWith("link-gap-")).sort().pop()!;
    const rows = (JSON.parse(readFileSync(join(DIR, "snapshots", newest), "utf8")) as { gap: GapRow[] }).gap;
    const written = JSON.parse(readFileSync(join(DIR, "rules.json"), "utf8")) as Record<string, ProspectRule>;
    assert.deepEqual(rows.filter((row) => !written[row.domain]).map((row) => row.domain), []);
    for (const rule of Object.values(written)) {
      if (rule.target) assert.match(rule.target, /^https:\/\/ypnus\.com\//);
    }
  });
});

describe("countyDataPitch", () => {
  it("quotes only numbers the county page shows, discloses the founder and carries the footer", () => {
    for (const county of REPORT_COUNTIES) {
      const pitch = countyDataPitch(county, "https://ypnus.com");
      assert.equal(pitch.url, `https://ypnus.com/research/${county.slug}`);
      const facts = countyTakeaways(county).slice(0, 3);
      for (const fact of facts) assert.ok(pitch.body.includes(fact), fact);
      assert.match(pitch.body, /I'm the founder of YPN USA/);
      assert.ok(pitch.body.endsWith(OUTREACH_FOOTER));
      assert.doesNotMatch(pitch.body, /\b(?:best|#1|guarantee|rank)/i);
    }
  });
});

describe("findLinkTo", () => {
  it("finds a followed link and its anchor text", () => {
    const result = findLinkTo('<p><a class="x" href="https://www.ypnus.com/check-zip">ZIP <b>check</b></a></p>', "ypnus.com");
    assert.deepEqual(result, { found: true, href: "https://www.ypnus.com/check-zip", rel: "", nofollow: false, anchor: "ZIP check" });
  });

  it("reports nofollow, sponsored and ugc links as not passing credit", () => {
    for (const rel of ["nofollow", "noopener sponsored", "ugc"]) {
      assert.equal(findLinkTo(`<a rel="${rel}" href='https://ypnus.com/'>x</a>`, "ypnus.com").nofollow, true, rel);
    }
  });

  it("ignores links to other sites and look-alike hosts", () => {
    assert.equal(findLinkTo('<a href="https://notypnus.com/">a</a><a href="https://ypnus.com.evil.io/">b</a><a href="/check-zip">c</a>', "ypnus.com").found, false);
  });
});
