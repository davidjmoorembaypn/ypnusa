#!/usr/bin/env node
// Validates structured data and llms.txt against a running server.
//
//   BASE_URL=http://localhost:3000 node scripts/validate-seo.mjs
//
// Checks:
//   - /llms.txt exists, starts with an H1, and every link in it resolves
//   - every page listed in /sitemap.xml that returns 200 has JSON-LD that parses,
//     with a schema.org @context and an @type on every node
//   - no page carries a retired license number, and the footer disclosure line on the main pages
//     reads right (src/lib/founder-license.ts is the only place for the founder's numbers)
//   - every copy-paste embed code points at a widget that loads and may be framed; CSV files download
// Redirects and non-200 pages in the sitemap are skipped here (they are covered by the
// redirect tests); only the JSON-LD and llms.txt are judged.

const base = process.env.BASE_URL ?? "http://localhost:3000";
const concurrency = Number(process.env.CONCURRENCY ?? 8);
const canonicalOrigin = (process.env.CANONICAL_ORIGIN ?? "https://ypnus.com").replace(/\/$/, "");
const ALLOWED_PRICES = new Set([0, 99, 199, 299]);
const FORBIDDEN = [
  [/Young Professionals Network/i, '"Young Professionals Network"'],
  [/\$\s?29\.99/, "the retired $29.99 price"],
];
// The founder's license numbers taken off the site in Dec 2026. In two parts so this file does not contain them.
const RETIRED_LICENSE = new RegExp([["787", "257"], ["0185", "2847"]].map((parts) => parts.join("")).join("|"));
const errors = [];

async function get(path, { follow = false } = {}) {
  return fetch(new URL(path, base), {
    redirect: follow ? "follow" : "manual",
    signal: AbortSignal.timeout(30_000),
  });
}

// --- llms.txt ---------------------------------------------------------------------
async function checkLlms() {
  const res = await get("/llms.txt");
  if (res.status !== 200) {
    errors.push(`/llms.txt returned ${res.status}`);
    return;
  }
  const type = res.headers.get("content-type") ?? "";
  if (!/^text\/(plain|markdown)/i.test(type)) errors.push(`/llms.txt content-type is "${type}", expected text/plain or text/markdown`);
  const text = await res.text();
  if (!text.trimStart().startsWith("# ")) errors.push("llms.txt must start with an H1 ('# Name')");
  if (!/^>\s+\S/m.test(text)) errors.push("llms.txt should have a '> summary' blockquote under the H1");

  // Links may use the production origin; resolve them against the server under test.
  const links = new Set([...text.matchAll(/\]\(([^)\s]+)\)/g)].map((m) => m[1]));
  for (const link of links) {
    let url;
    try {
      url = new URL(link, base);
    } catch {
      errors.push(`llms.txt has an unparseable link: ${link}`);
      continue;
    }
    const res2 = await get(url.pathname + url.search, { follow: true }).catch((e) => ({ status: `error: ${e.message}` }));
    if (res2.status !== 200) errors.push(`llms.txt link ${link} -> ${res2.status}`);
  }
  console.log(`llms.txt: checked ${links.size} links.`);
}

// --- JSON-LD ----------------------------------------------------------------------
function checkNode(path, node, where = "") {
  if (!node || typeof node !== "object") {
    errors.push(`${path}: JSON-LD${where} is not an object`);
    return;
  }
  if (Array.isArray(node["@graph"])) {
    if (!String(node["@context"] ?? "").includes("schema.org")) errors.push(`${path}: @graph without a schema.org @context`);
    for (const member of node["@graph"]) checkNode(path, { "@context": node["@context"], ...member }, " (in @graph)");
    return;
  }
  if (!String(node["@context"] ?? "").includes("schema.org")) errors.push(`${path}: JSON-LD${where} has no schema.org @context`);
  if (!node["@type"]) errors.push(`${path}: JSON-LD${where} has no @type`);
}

let pagesChecked = 0;
let blocksChecked = 0;
async function checkPage(path) {
  let res;
  try {
    res = await get(path);
  } catch (e) {
    errors.push(`${path}: fetch failed (${e.message})`);
    return;
  }
  if (res.status !== 200) return;
  const html = await res.text();
  pagesChecked++;
  if (RETIRED_LICENSE.test(html)) errors.push(`${path}: shows a retired license number`);

  // Canonical: exactly one, self-referencing, on the canonical origin (https, no www, no trailing slash).
  const canonicals = [...html.matchAll(/<link[^>]*rel="canonical"[^>]*>/g)].map((m) => /href="([^"]*)"/.exec(m[0])?.[1]);
  const expected = `${canonicalOrigin}${path === "/" ? "" : path.replace(/\/$/, "")}`;
  if (canonicals.length !== 1) errors.push(`${path}: expected 1 canonical link, found ${canonicals.length}`);
  else if (canonicals[0] !== expected) errors.push(`${path}: canonical is ${canonicals[0]}, expected ${expected}`);

  // Words that must never appear in what search engines read: title, description, JSON-LD.
  const head = [
    /<title>([\s\S]*?)<\/title>/.exec(html)?.[1] ?? "",
    /<meta[^>]*name="description"[^>]*>/.exec(html)?.[0] ?? "",
  ];
  const blocks = [...html.matchAll(/<script[^>]*type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g)].map((m) => m[1]);
  for (const part of [...head, ...blocks]) {
    for (const [re, label] of FORBIDDEN) if (re.test(part)) errors.push(`${path}: metadata/JSON-LD mentions ${label}`);
  }

  for (const raw of blocks) {
    blocksChecked++;
    let data;
    try {
      data = JSON.parse(raw);
    } catch (e) {
      errors.push(`${path}: invalid JSON-LD (${e.message})`);
      continue;
    }
    for (const node of Array.isArray(data) ? data : [data]) {
      checkNode(path, node);
      checkOffers(path, node);
    }
  }
}

// Only the four public plans may be advertised: $0 Free, $99 Pro, $199 Growth, $299 Exclusive.
function checkOffers(path, node) {
  const members = Array.isArray(node?.["@graph"]) ? node["@graph"] : [node];
  for (const n of members) {
    const types = [].concat(n?.["@type"] ?? []);
    if (!types.includes("SoftwareApplication")) continue;
    for (const offer of [].concat(n.offers ?? [])) {
      const price = String(offer?.price ?? offer?.priceSpecification?.price ?? "");
      if (price && !ALLOWED_PRICES.has(Number(price))) errors.push(`${path}: SoftwareApplication offer price ${price} is not one of 0/99/199/299`);
    }
  }
}

async function checkJsonLd() {
  const res = await get("/sitemap.xml", { follow: true });
  if (res.status !== 200) {
    errors.push(`/sitemap.xml returned ${res.status}`);
    return;
  }
  const xml = await res.text();
  const paths = [...new Set([...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => new URL(m[1].trim()).pathname))];
  if (paths.length === 0) errors.push("/sitemap.xml lists no URLs");
  const queue = [...paths];
  await Promise.all(
    Array.from({ length: concurrency }, async () => {
      while (queue.length) await checkPage(queue.shift());
    }),
  );
  console.log(`JSON-LD: ${blocksChecked} blocks on ${pagesChecked} of ${paths.length} sitemap pages (the rest redirect or are not 200).`);
}

// --- Disclosures ----------------------------------------------------------------------
const DISCLOSURE_PAGES = ["/", "/pricing", "/investors", "/about", "/about-david-moore", "/licensing-disclosures", "/zip/93291", "/zip/93720", "/check-zip", "/contact"];
// The license part is there only once src/lib/founder-license.ts has a verified number.
const FOOTER_LINE = /David Jonathan Moore, MBA(?: · (?:NMLS|California DRE) #\d+)* · Equal Housing Opportunity · Marketing technology only — not a commitment to lend\./;
// "your name and NMLS #" is copy about the loan officer's own number, so only the founder's line counts.
const GAP = /· ?·|Moore, MBA[^.]{0,12}NMLS #(?!\d)|DRE #(?!\d)|\(\s*\)/;
const visibleText = (html) =>
  html
    .replace(/<(script|style)[\s\S]*?<\/\1>/g, "")
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(/<[^>]+>/g, " ")
    .replace(/&middot;|&#183;/g, "·")
    .replace(/&mdash;|&#8212;/g, "—")
    .replace(/\s+/g, " ")
    .replace(/ ([.,])/g, "$1");

async function checkDisclosures() {
  for (const path of DISCLOSURE_PAGES) {
    const res = await get(path, { follow: true });
    const html = await res.text();
    if (res.status !== 200) {
      errors.push(`${path} returned ${res.status}`);
      continue;
    }
    const text = visibleText(html);
    const footer = visibleText(/<footer[\s\S]*<\/footer>/.exec(html)?.[0] ?? "");
    if (RETIRED_LICENSE.test(html)) errors.push(`${path}: shows a retired license number`);
    if (GAP.test(text)) errors.push(`${path}: a gap where a license number was: "${text.slice(Math.max(0, text.search(GAP) - 40), text.search(GAP) + 25)}"`);
    const line = FOOTER_LINE.exec(footer)?.[0];
    if (!line) errors.push(`${path}: footer disclosure line is missing or reads wrong`);
    console.log(`${path}: ${res.status}, footer: ${line}`);
  }
  const feed = await get("/feed.xml");
  const xml = await feed.text();
  const items = xml.split("<entry>").length - 1;
  if (feed.status !== 200 || !xml.startsWith("<?xml") || !xml.trimEnd().endsWith("</feed>") || items < 10 || items !== xml.split("</entry>").length - 1) errors.push(`/feed.xml: status ${feed.status}, ${items} items`);
  if (RETIRED_LICENSE.test(xml)) errors.push("/feed.xml: shows a retired license number");
  console.log(`/feed.xml: ${feed.status}, ${items} items.`);
}

// --- Embeds and data downloads --------------------------------------------------------
// The copy-paste code on each page must point at a widget that loads, may be framed by any site,
// and keeps its credit link nofollow. Everything else must stay unframeable.
const EMBED_PAGES = ["/embed", "/research/mortgage-denial-rates", "/research/central-valley-housing-monitor", "/tools/loan-officers"];
const DOWNLOADS = ["/research/mortgage-denial-rates/data.csv", "/research/central-valley-housing-monitor/data.csv"];
const unescapeHtml = (v) => v.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#x27;|&#39;/g, "'").replace(/&amp;/g, "&");
const framers = (res) => /frame-ancestors ([^;]+)/.exec(res.headers.get("content-security-policy") ?? "")?.[1].trim();

async function checkEmbeds() {
  let checked = 0;
  for (const page of EMBED_PAGES) {
    const res = await get(page);
    const html = await res.text();
    if (res.status !== 200) errors.push(`${page} returned ${res.status}`);
    if (framers(res) !== "'none'") errors.push(`${page}: frame-ancestors is ${framers(res)}, expected 'none'`);
    const codes = [...html.matchAll(/<textarea[^>]*embed code[^>]*>([\s\S]*?)<\/textarea>/g)].map((m) => unescapeHtml(m[1]).trim());
    if (!codes.length) errors.push(`${page}: no embed code found`);
    for (const code of codes) {
      const src = /<iframe src="([^"]+)"/.exec(code)?.[1];
      if (!src || !src.startsWith(`${canonicalOrigin}/embed/`)) {
        errors.push(`${page}: embed code has no ypnus.com/embed address`);
        continue;
      }
      if (!/<a href="https:[^"]+" rel="nofollow">/.test(code)) errors.push(`${page}: ${src} credit link is not nofollow`);
      const widget = await get(new URL(src).pathname);
      const body = await widget.text();
      if (widget.status !== 200) errors.push(`${src} returned ${widget.status}`);
      if (framers(widget) !== "*") errors.push(`${src}: frame-ancestors is ${framers(widget)}, so other sites cannot show it`);
      if (widget.headers.get("x-frame-options")) errors.push(`${src}: sends X-Frame-Options`);
      if (!/<main/.test(body)) errors.push(`${src}: no content`);
      checked++;
    }
  }
  for (const path of DOWNLOADS) {
    const res = await get(path);
    const lines = (await res.text()).trim().split("\n").length;
    if (res.status !== 200 || !/^text\/csv/.test(res.headers.get("content-type") ?? "") || lines < 50) errors.push(`${path}: status ${res.status}, ${lines} lines`);
  }
  console.log(`Embeds: ${checked} copy-paste codes load and can be framed; ${DOWNLOADS.length} CSV downloads checked.`);
}

await checkLlms();
await checkJsonLd();
await checkDisclosures();
await checkEmbeds();

if (errors.length) {
  const shown = errors.slice(0, 100);
  console.error(`\n${errors.length} problem(s):\n- ${shown.join("\n- ")}`);
  if (errors.length > shown.length) console.error(`...and ${errors.length - shown.length} more`);
  process.exit(1);
}
console.log("SEO validation passed.");
