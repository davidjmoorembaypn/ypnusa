#!/usr/bin/env node
/**
 * Post-deploy check of the /territories pages. Read-only: it only fetches pages.
 *
 *   BASE_URL=https://ypnus.com node scripts/verify-territories-seo.mjs
 *   BASE_URL=http://localhost:3000 node scripts/verify-territories-seo.mjs
 *
 * For each of the 37 routes it checks: status 200, title <= 60 characters, description <= 160,
 * canonical = https://ypnus.com<path>, exactly one h1, every JSON-LD block parses and has
 * @context plus a @type (or an @graph whose nodes all have one), the retired company name is
 * absent, and no DRE license number is shown. Then it checks sitemap.xml lists every indexable
 * route. Exits 1 on any failure.
 *
 * The DRE check matches the label followed by a number, so the number itself is never written
 * into this repository.
 */
const BASE_URL = (process.env.BASE_URL || "https://ypnus.com").replace(/\/$/, "");
const CANONICAL_ORIGIN = "https://ypnus.com";
const STATE = "ca";
const CITIES = ["visalia", "clovis", "bakersfield", "modesto", "stockton", "merced", "kingsburg"];
const SPOKES = ["mlo-market-share", "county-loan-limits", "realtor-referral-networking", "zip-code-lead-economics"];
const ROUTES = [
  "/territories",
  `/territories/${STATE}`,
  ...CITIES.map((city) => `/territories/${STATE}/${city}`),
  ...CITIES.flatMap((city) => SPOKES.map((spoke) => `/territories/${STATE}/${city}/${spoke}`)),
];

// Built from parts so this file does not itself contain the phrase it bans.
const RETIRED_NAME = new RegExp(["young", "professionals?", "network"].join("\\s+"), "i");
const DRE_NUMBER = /\b(?:DRE|BRE|CalBRE)\b[^<]{0,40}?#?\s*\d{6,9}/i;

const decode = (text) => text.replace(/&amp;/g, "&").replace(/&#x27;|&#39;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, "<").replace(/&gt;/g, ">");
const attr = (tag, name) => tag.match(new RegExp(`${name}="([^"]*)"`, "i"))?.[1];
const metaTag = (html, test) => (html.match(/<(?:meta|link)\b[^>]*>/gi) || []).find(test);

function jsonLdProblems(html) {
  const problems = [];
  const blocks = [...html.matchAll(/<script[^>]*type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/gi)];
  if (blocks.length === 0) problems.push("no JSON-LD");
  blocks.forEach((block, index) => {
    let data;
    try {
      data = JSON.parse(block[1]);
    } catch {
      problems.push(`JSON-LD block ${index + 1} does not parse`);
      return;
    }
    for (const node of Array.isArray(data) ? data : [data]) {
      if (!node["@context"]) problems.push(`JSON-LD block ${index + 1} has no @context`);
      const graph = node["@graph"];
      if (Array.isArray(graph)) {
        if (graph.some((item) => !item["@type"])) problems.push(`JSON-LD block ${index + 1} has an @graph node with no @type`);
      } else if (!node["@type"]) {
        problems.push(`JSON-LD block ${index + 1} has no @type`);
      }
    }
  });
  return { problems, types: blocks.length };
}

async function checkRoute(path) {
  const problems = [];
  let response;
  try {
    response = await fetch(`${BASE_URL}${path}`, { redirect: "manual", headers: { "user-agent": "territories-seo-check" } });
  } catch (error) {
    return { path, problems: [`fetch failed: ${error.message}`], noindex: false };
  }
  if (response.status !== 200) return { path, problems: [`status ${response.status}`], noindex: false };
  const html = await response.text();

  const title = decode(html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1]?.trim() ?? "");
  if (!title) problems.push("no title");
  else if (title.length > 60) problems.push(`title is ${title.length} characters`);

  const descriptionTag = metaTag(html, (tag) => /name="description"/i.test(tag));
  const description = decode(descriptionTag ? (attr(descriptionTag, "content") ?? "") : "");
  if (!description) problems.push("no meta description");
  else if (description.length > 160) problems.push(`description is ${description.length} characters`);

  const canonicalTag = metaTag(html, (tag) => /rel="canonical"/i.test(tag));
  const canonical = canonicalTag ? attr(canonicalTag, "href") : undefined;
  if (canonical !== `${CANONICAL_ORIGIN}${path}`) problems.push(`canonical is ${canonical ?? "missing"}`);

  const h1 = (html.match(/<h1[\s>]/gi) || []).length;
  if (h1 !== 1) problems.push(`${h1} h1 tags`);

  problems.push(...jsonLdProblems(html).problems);

  const visible = html.replace(/<script[\s\S]*?<\/script>/gi, (block) => (/ld\+json/i.test(block) ? block : " "));
  if (RETIRED_NAME.test(visible)) problems.push("retired company name found");
  if (DRE_NUMBER.test(visible)) problems.push("a DRE license number is shown");

  const robotsTag = metaTag(html, (tag) => /name="robots"/i.test(tag));
  const noindex = /noindex/i.test(robotsTag ?? "");
  return { path, problems, noindex, title: title.length, description: description.length };
}

const results = [];
for (const path of ROUTES) results.push(await checkRoute(path));

let sitemap = "";
try {
  sitemap = await (await fetch(`${BASE_URL}/sitemap.xml`)).text();
} catch (error) {
  console.log(`FAIL sitemap.xml: ${error.message}`);
}
for (const result of results) {
  if (result.noindex) {
    result.note = "noindex (left out of the sitemap on purpose)";
    continue;
  }
  if (sitemap && !sitemap.includes(`<loc>${CANONICAL_ORIGIN}${result.path}</loc>`)) result.problems.push("not in sitemap.xml");
}

let failed = 0;
for (const result of results) {
  const ok = result.problems.length === 0;
  if (!ok) failed += 1;
  console.log(`${ok ? "ok  " : "FAIL"} ${result.path}${ok ? ` (title ${result.title}, description ${result.description})` : `: ${result.problems.join("; ")}`}${result.note ? ` [${result.note}]` : ""}`);
}
console.log(`\n${results.length - failed} of ${results.length} routes passed against ${BASE_URL}.`);
process.exit(failed || !sitemap ? 1 : 0);
