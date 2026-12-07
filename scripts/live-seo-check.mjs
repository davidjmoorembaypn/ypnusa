// Check each sitemap advertised in robots.txt. Pass a local base URL to check a local build.
const base = new URL(process.argv[2] || "https://ypnus.com");
const canonicalOrigin = new URL(process.env.CANONICAL_ORIGIN || "https://ypnus.com").origin;
const problems = [];

function get(path) {
  return fetch(new URL(path, base), { redirect: "manual", signal: AbortSignal.timeout(30_000) });
}

async function readSitemaps() {
  const robots = await get("/robots.txt");
  if (!robots.ok) throw new Error(`/robots.txt returned ${robots.status}`);
  const directives = [...(await robots.text()).matchAll(/^Sitemap:\s*(\S+)\s*$/gim)];
  if (!directives.length) throw new Error("/robots.txt advertises no sitemaps");

  const urls = new Map();
  for (const [, value] of directives) {
    const sitemap = new URL(value);
    if (sitemap.origin !== canonicalOrigin) problems.push(`unexpected sitemap origin: ${sitemap}`);
    const res = await get(sitemap.pathname);
    if (!res.ok) {
      problems.push(`${sitemap.pathname} returned ${res.status}`);
      continue;
    }
    const locations = [...(await res.text()).matchAll(/<loc>([^<]+)<\/loc>/g)];
    if (!locations.length) problems.push(`${sitemap.pathname} lists no URLs`);
    for (const [, location] of locations) {
      const page = new URL(location.trim());
      if (page.origin !== canonicalOrigin || page.search || page.hash) {
        problems.push(`unexpected sitemap URL: ${page}`);
        continue;
      }
      if (urls.has(page.href)) problems.push(`duplicate URL: ${page} in ${urls.get(page.href)} and ${sitemap.pathname}`);
      urls.set(page.href, sitemap.pathname);
    }
  }
  return [...urls.keys()];
}

async function check(url) {
  try {
    const res = await get(new URL(url).pathname);
    if (res.status !== 200) {
      const redirectTo = res.headers.get("location");
      problems.push(`${res.status} ${url}${redirectTo ? ` -> ${redirectTo}` : ""}`);
      return;
    }
    const html = await res.text();
    const canonicals = [...html.matchAll(/<link\b(?=[^>]*\brel="canonical")(?=[^>]*\bhref="([^"]+)")[^>]*>/gi)];
    if (canonicals.length !== 1) problems.push(`${url}: expected one canonical, found ${canonicals.length}`);
    else if (new URL(canonicals[0][1], url).href !== url) problems.push(`${url}: canonical points to ${canonicals[0][1]}`);

    const robots = [...html.matchAll(/<meta\b(?=[^>]*\bname="(?:robots|googlebot)")(?=[^>]*\bcontent="([^"]+)")[^>]*>/gi)];
    if ([res.headers.get("x-robots-tag") ?? "", ...robots.map((m) => m[1])].some((value) => /\bnoindex\b/i.test(value))) {
      problems.push(`${url}: noindex URL appears in a sitemap`);
    }
  } catch (error) {
    problems.push(`fetch failed ${url}: ${error.message}`);
  }
}

const queue = await readSitemaps();
const total = queue.length;
await Promise.all(Array.from({ length: 6 }, async () => {
  while (queue.length) await check(queue.shift());
}));
console.log(`Checked ${total} URLs across the sitemaps advertised by ${base.origin}.`);
if (problems.length) {
  console.error(problems.join("\n"));
  process.exitCode = 1;
} else {
  console.log("No problems found.");
}
