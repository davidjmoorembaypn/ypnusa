import assert from "node:assert/strict";
import { beforeEach, describe, it } from "node:test";
import { analyzeWebsite, linkSample, suggestedSchema, suggestedTitle, type OfficerSiteContext } from "./analyze";
import { presentPublicReport, presentReport, cleanPlace } from "./officer";
import { isBlockedAddress, normalizeWebsiteUrl, safeFetch, SafeFetchError, type SafeResponse } from "./safe-fetch";
import { clearWebsiteCheckCache, robotsBlocksAll, runWebsiteCheck, WebsiteCheckError } from "./run";

const CTX: OfficerSiteContext = {
  fullName: "Maria Lopez",
  nmlsId: "123456",
  phone: "5595551234",
  company: "Valley Home Loans",
  companyNmlsId: "7890",
  city: "Fresno",
  state: "CA",
  zip: "93720",
};

const GOOD_HTML = `<!doctype html><html lang="en"><head>
<title>Maria Lopez | Mortgage Loan Officer in Fresno, CA</title>
<meta name="description" content="Maria Lopez is a mortgage loan officer in Fresno, CA helping home buyers and homeowners with purchase and refinance loans. NMLS #123456.">
<meta name="viewport" content="width=device-width, initial-scale=1">
<link rel="canonical" href="https://marialopez.com/">
<meta property="og:title" content="Maria Lopez"><meta property="og:image" content="https://marialopez.com/me.jpg">
<script type="application/ld+json">{"@context":"https://schema.org","@graph":[{"@type":"FinancialService","name":"Maria Lopez"},{"@type":"FAQPage","mainEntity":[]}]}</script>
</head><body>
<h1>Mortgage loan officer in Fresno</h1>
<p>${"Helping home buyers in Fresno and nearby towns with purchase and refinance loans. ".repeat(30)}</p>
<img src="/me.jpg" alt="Maria Lopez">
<a href="tel:+15595551234">(559) 555-1234</a>
<a href="https://maps.app.goo.gl/abc">Find me on Google</a>
<footer>Maria Lopez | NMLS #123456. Equal Housing Opportunity</footer>
</body></html>`;

const BARE_HTML = `<html><head><title>Home</title></head><body><h1>Welcome</h1><h1>Hi</h1><img src="a.jpg"><img src="b.jpg"><p>Call us.</p></body></html>`;

function analyze(html: string, ctx: OfficerSiteContext = CTX, finalUrl = "https://marialopez.com/") {
  return analyzeWebsite({ requestedUrl: finalUrl, finalUrl, status: 200, headers: {}, html, context: ctx, pageSpeed: { score: 95, lcpSeconds: 1.8 } });
}

describe("normalizeWebsiteUrl", () => {
  it("adds https and accepts ordinary addresses", () => {
    assert.equal(normalizeWebsiteUrl("marialopez.com")?.toString(), "https://marialopez.com/");
    assert.equal(normalizeWebsiteUrl(" http://www.example.org/about#x ")?.toString(), "http://www.example.org/about");
  });
  it("refuses IP addresses, local names, odd ports, credentials and other schemes", () => {
    for (const bad of [
      "http://127.0.0.1",
      "169.254.169.254",
      "http://[::1]/",
      "localhost:3000",
      "https://intranet.local",
      "https://example.com:8080",
      "https://user:pw@example.com",
      "ftp://example.com",
      "file:///etc/passwd",
      "javascript:alert(1)",
      "no-dot",
      "",
    ]) {
      assert.equal(normalizeWebsiteUrl(bad), null, bad);
    }
  });
});

describe("isBlockedAddress", () => {
  it("blocks private, loopback, metadata and mapped addresses", () => {
    for (const ip of ["10.0.0.5", "127.0.0.1", "169.254.169.254", "172.16.3.4", "192.168.1.1", "100.64.0.1", "0.0.0.0", "::1", "fd00::1", "fe80::1", "::ffff:127.0.0.1", "::ffff:10.0.0.1"]) {
      assert.equal(isBlockedAddress(ip), true, ip);
    }
  });
  it("allows public addresses", () => {
    for (const ip of ["8.8.8.8", "18.220.104.91", "2607:f8b0:4005:80a::200e", "172.32.0.1"]) {
      assert.equal(isBlockedAddress(ip), false, ip);
    }
  });
});

describe("safeFetch redirects", () => {
  it("refuses a redirect to a private address", async () => {
    await assert.rejects(
      safeFetch("https://example.com/", {
        requestImpl: async () => ({ status: 302, headers: { location: "http://169.254.169.254/latest/meta-data" }, body: "" }),
      }),
      (error: unknown) => error instanceof SafeFetchError && error.code === "BLOCKED_ADDRESS",
    );
  });
  it("stops after too many redirects", async () => {
    let n = 0;
    await assert.rejects(
      safeFetch("https://example.com/", {
        requestImpl: async () => ({ status: 301, headers: { location: `https://example.com/${++n}` }, body: "" }),
      }),
      (error: unknown) => error instanceof SafeFetchError && error.code === "TOO_MANY_REDIRECTS",
    );
  });
  it("follows a normal redirect", async () => {
    const res = await safeFetch("example.com", {
      requestImpl: async (url) =>
        url.hostname === "example.com"
          ? { status: 301, headers: { location: "https://www.example.com/" } as Record<string, string>, body: "" }
          : { status: 200, headers: { "content-type": "text/html" } as Record<string, string>, body: "<html></html>" },
    });
    assert.equal(res.url, "https://www.example.com/");
    assert.deepEqual(res.chain, ["https://example.com/", "https://www.example.com/"]);
  });
});

describe("analyzeWebsite", () => {
  it("scores a well-built loan officer page highly with nothing to fix", () => {
    const report = analyze(GOOD_HTML);
    assert.equal(report.counts.fail, 0, JSON.stringify(report.checks.filter((c) => c.status === "fail")));
    assert.ok(report.score >= 95, `score ${report.score}`);
    assert.equal(report.grade, "Strong");
  });

  it("finds the common problems on a bare page and offers fixes built from the profile", () => {
    const report = analyze(BARE_HTML, CTX, "http://example.com/");
    const byId = Object.fromEntries(report.checks.map((c) => [c.id, c]));
    assert.equal(byId.https.status, "fail");
    assert.equal(byId.title.status, "fail");
    assert.equal(byId.description.status, "fail");
    assert.equal(byId.h1.status, "warn");
    assert.equal(byId.mobile.status, "fail");
    assert.equal(byId.nmls.status, "fail");
    assert.equal(byId.phone.status, "fail");
    assert.equal(byId.schema.status, "fail");
    assert.equal(byId["alt-text"].status, "fail");
    assert.equal(byId["local-keywords"].status, "fail");
    assert.ok(report.score < 40, `score ${report.score}`);
    assert.equal(report.grade, "Needs work");
    assert.match(byId.title.snippet?.code ?? "", /Maria Lopez \| Mortgage Loan Officer in Fresno, CA/);
    assert.match(byId.nmls.snippet?.code ?? "", /NMLS #123456/);
    assert.match(byId.phone.snippet?.code ?? "", /tel:\+15595551234/);
    // Fails come first.
    assert.equal(report.checks[0].status, "fail");
  });

  it("flags an NMLS ID that doesn't match the profile and a noindex page", () => {
    const html = GOOD_HTML.replace(/NMLS #123456\./g, "NMLS #999999.").replace("<head>", '<head><meta name="robots" content="noindex">');
    const byId = Object.fromEntries(analyze(html).checks.map((c) => [c.id, c]));
    assert.equal(byId.nmls.status, "fail");
    assert.match(byId.nmls.found, /999999/);
    assert.equal(byId.indexable.status, "fail");
  });

  it("skips speed when Google's test didn't answer, without counting it", () => {
    const report = analyzeWebsite({ requestedUrl: "https://a.com/", finalUrl: "https://a.com/", status: 200, headers: {}, html: GOOD_HTML, context: CTX, pageSpeed: null });
    assert.equal(report.checks.find((c) => c.id === "speed")?.status, "skip");
    assert.ok(report.score >= 95);
  });

  it("falls back to our own speed measurement when Google's test is unavailable", () => {
    const base = { requestedUrl: "https://a.com/", finalUrl: "https://a.com/", status: 200, headers: {}, html: GOOD_HTML, context: CTX, pageSpeed: null };
    assert.equal(analyzeWebsite({ ...base, timing: { ms: 400, bytes: 50_000 } }).checks.find((c) => c.id === "speed")?.status, "pass");
    assert.equal(analyzeWebsite({ ...base, timing: { ms: 4_000, bytes: 50_000 } }).checks.find((c) => c.id === "speed")?.status, "fail");
  });

  it("skips the city check when no city is known", () => {
    const report = analyze(GOOD_HTML, { nmlsId: "123456" });
    assert.equal(report.checks.find((c) => c.id === "local-keywords")?.status, "skip");
    assert.equal(report.checks.find((c) => c.id === "name"), undefined);
  });

  it("reports broken links and a robots.txt that blocks everything", () => {
    const report = analyzeWebsite({
      requestedUrl: "https://a.com/",
      finalUrl: "https://a.com/",
      status: 200,
      headers: {},
      html: GOOD_HTML,
      context: CTX,
      extras: {
        robotsTxt: { found: true, blocksAll: true },
        sitemap: { found: false },
        links: { checked: 5, broken: [{ url: "https://a.com/old", status: 404 }] },
      },
    });
    const byId = Object.fromEntries(report.checks.map((c) => [c.id, c]));
    assert.equal(byId["crawl-files"].status, "fail");
    assert.equal(byId["broken-links"].status, "warn");
    assert.match(byId["broken-links"].found, /a\.com\/old \(404\)/);
  });
});

describe("suggested fixes", () => {
  it("keeps the suggested title within 65 characters", () => {
    const title = suggestedTitle({ ...CTX, fullName: "Alexandria Montgomery-Washington", city: "Rancho Santa Margarita" });
    assert.ok(title && title.length <= 65, title);
  });
  it("writes valid JSON-LD with only the officer's own details", () => {
    const code = suggestedSchema(CTX, "https://marialopez.com/about") ?? "";
    const json = JSON.parse(code.replace(/^<script[^>]*>/, "").replace(/<\/script>$/, ""));
    const [business, person] = json["@graph"];
    assert.equal(business["@type"], "FinancialService");
    assert.equal(business.telephone, "+1-559-555-1234");
    assert.equal(business.address.addressLocality, "Fresno");
    assert.equal(person.identifier.value, "123456");
    assert.equal(person.worksFor.identifier.value, "7890");
    assert.doesNotMatch(code, /rate|apr|guarantee/i);
  });
  it("returns nothing when the name is unknown", () => {
    assert.equal(suggestedSchema({}, "https://a.com"), undefined);
    assert.equal(suggestedTitle({}), undefined);
  });
});

describe("plans", () => {
  it("shows the Free plan only the title and description fixes, and the public tool none", () => {
    const report = analyze(BARE_HTML);
    const free = presentReport(report, false, "2026-12-01T00:00:00.000Z");
    const paid = presentReport(report, true, "2026-12-01T00:00:00.000Z");
    const pub = presentPublicReport(report, "2026-12-01T00:00:00.000Z");
    const freeSchema = free.checks.find((c) => c.id === "schema")!;
    assert.equal(freeSchema.snippet, undefined);
    assert.equal(freeSchema.snippetLocked, true);
    assert.ok(free.checks.find((c) => c.id === "title")?.snippet);
    assert.ok(paid.checks.find((c) => c.id === "schema")?.snippet);
    assert.ok(pub.checks.every((c) => !c.snippet));
  });
  it("cleans the typed city and state", () => {
    assert.deepEqual(cleanPlace(" Fresno ", "ca"), { city: "Fresno", state: "CA" });
    assert.deepEqual(cleanPlace("<script>", "ZZ"), {});
  });
});

describe("helpers", () => {
  it("detects a robots.txt that blocks every crawler", () => {
    assert.equal(robotsBlocksAll("User-agent: *\nDisallow: /"), true);
    assert.equal(robotsBlocksAll("User-agent: *\nDisallow: /wp-admin/\nSitemap: https://a.com/sitemap.xml"), false);
    assert.equal(robotsBlocksAll("User-agent: BadBot\nDisallow: /\n\nUser-agent: *\nDisallow:"), false);
  });
  it("samples same-site links only, once each", () => {
    const html = `<a href="/about">a</a><a href="/about">dup</a><a href="https://other.com/x">x</a><a href="mailto:a@b.c">m</a><a href="/doc.pdf">p</a><a href="https://www.a.com/contact#top">c</a>`;
    assert.deepEqual(linkSample(html, "https://a.com/"), ["https://a.com/about", "https://www.a.com/contact"]);
  });
});

describe("runWebsiteCheck", () => {
  beforeEach(() => clearWebsiteCheckCache());

  it("runs the full check with fake network calls", async () => {
    const fetchPage: typeof safeFetch = async (input, options): Promise<SafeResponse> => {
      const url = String(input);
      if (url.endsWith("/robots.txt")) return { url, status: 200, headers: {}, body: "User-agent: *\nDisallow:\nSitemap: https://marialopez.com/sitemap.xml", chain: [url], ms: 1 };
      if (url.endsWith("/sitemap.xml")) return { url, status: 200, headers: {}, body: "<urlset></urlset>", chain: [url], ms: 1 };
      if (options?.method === "HEAD") return { url, status: url.includes("old") ? 404 : 200, headers: {}, body: "", chain: [url], ms: 1 };
      const html = GOOD_HTML.replace("</footer>", '</footer><a href="/old-page">old</a><a href="/about">about</a>');
      return { url: "https://marialopez.com/", status: 200, headers: { "content-type": "text/html; charset=utf-8" }, body: html, chain: [url], ms: 5 };
    };
    const report = await runWebsiteCheck("marialopez.com", { mode: "full", context: CTX }, { fetchPage, pageSpeed: async () => ({ score: 72 }) });
    const byId = Object.fromEntries(report.checks.map((c) => [c.id, c]));
    assert.equal(byId.speed.status, "warn");
    assert.equal(byId["crawl-files"].status, "pass");
    assert.equal(byId["broken-links"].status, "warn");
    assert.match(byId["broken-links"].found, /old-page/);
  });

  it("gives a plain-words error for a site that doesn't exist", async () => {
    await assert.rejects(
      runWebsiteCheck("no-such-site.example", { mode: "light" }, {
        fetchPage: async () => {
          throw new SafeFetchError("x", "DNS_FAILED");
        },
        pageSpeed: async () => null,
      }),
      (error: unknown) => error instanceof WebsiteCheckError && /couldn't find that website/.test(error.message),
    );
  });

  it("refuses a private address before any request", async () => {
    let called = false;
    await assert.rejects(
      runWebsiteCheck("http://10.0.0.1/", { mode: "light" }, {
        fetchPage: async () => {
          called = true;
          throw new Error("should not be called");
        },
      }),
      (error: unknown) => error instanceof WebsiteCheckError && error.code === "INVALID_URL",
    );
    assert.equal(called, false);
  });
});
