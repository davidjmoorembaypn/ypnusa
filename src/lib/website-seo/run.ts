import {
  analyzeWebsite,
  linkSample,
  type FullCheckExtras,
  type OfficerSiteContext,
  type PageSpeedResult,
  type SeoReport,
} from "./analyze";
import { normalizeWebsiteUrl, safeFetch, SafeFetchError, type SafeFetchOptions } from "./safe-fetch";

/**
 * Runs a website SEO check for a loan officer's own site, using free sources only:
 * - the page itself, fetched by ypnus.com through the SSRF-safe fetcher;
 * - Google's free PageSpeed Insights API for mobile speed (an optional PAGESPEED_API_KEY raises
 *   Google's free daily quota; without it the shared free quota is used);
 * - for the full check, robots.txt, the sitemap and up to 12 links on the page.
 *
 * Results are cached for 15 minutes per address so repeated clicks don't hammer anyone's site.
 */

export type CheckMode = "light" | "full";

export class WebsiteCheckError extends Error {
  constructor(message: string, readonly code: string) {
    super(message);
    this.name = "WebsiteCheckError";
  }
}

export interface RunDeps {
  fetchPage?: typeof safeFetch;
  pageSpeed?: (url: string) => Promise<PageSpeedResult | null>;
  now?: () => number;
}

const CACHE_TTL_MS = 15 * 60_000;
const cache = new Map<string, { at: number; report: SeoReport }>();

function cacheKey(url: string, mode: CheckMode, context: OfficerSiteContext | undefined): string {
  return JSON.stringify([url, mode, context ?? {}]);
}

/** Clears cached reports (tests). */
export function clearWebsiteCheckCache(): void {
  cache.clear();
}

/** Google PageSpeed Insights (free). Returns null when it can't answer in time. */
export async function fetchPageSpeed(url: string, timeoutMs = 32_000): Promise<PageSpeedResult | null> {
  const api = new URL("https://www.googleapis.com/pagespeedonline/v5/runPagespeed");
  api.searchParams.set("url", url);
  api.searchParams.set("strategy", "mobile");
  api.searchParams.set("category", "performance");
  const key = process.env.PAGESPEED_API_KEY?.trim() || process.env.GOOGLE_PAGESPEED_API_KEY?.trim();
  if (key) api.searchParams.set("key", key);
  try {
    const res = await fetch(api, { signal: AbortSignal.timeout(timeoutMs), cache: "no-store" });
    if (!res.ok) return null;
    const data = (await res.json()) as {
      lighthouseResult?: {
        categories?: { performance?: { score?: number | null } };
        audits?: { "largest-contentful-paint"?: { numericValue?: number } };
      };
    };
    const raw = data.lighthouseResult?.categories?.performance?.score;
    if (typeof raw !== "number" || !Number.isFinite(raw)) return null;
    const lcpMs = data.lighthouseResult?.audits?.["largest-contentful-paint"]?.numericValue;
    return {
      score: Math.round(raw * 100),
      lcpSeconds: typeof lcpMs === "number" && Number.isFinite(lcpMs) ? Math.round(lcpMs / 100) / 10 : undefined,
    };
  } catch {
    return null;
  }
}

/** True when robots.txt shuts out every crawler from the whole site. */
export function robotsBlocksAll(robots: string): boolean {
  let inStarGroup = false;
  let lastWasAgent = false;
  for (const rawLine of robots.split(/\r?\n/)) {
    const line = rawLine.replace(/#.*/, "").trim();
    if (!line) continue;
    const [field, ...rest] = line.split(":");
    const key = field.trim().toLowerCase();
    const value = rest.join(":").trim();
    if (key === "user-agent") {
      inStarGroup = lastWasAgent ? inStarGroup || value === "*" : value === "*";
      lastWasAgent = true;
      continue;
    }
    lastWasAgent = false;
    if (inStarGroup && key === "disallow" && value === "/") return true;
  }
  return false;
}

/**
 * True when robots.txt shuts our checker out of the home page: the group for our user agent
 * ("YPNUSA-SiteCheck") if there is one, otherwise the "*" group, says "Disallow: /".
 */
export function robotsDisallowsChecker(robots: string, token = "ypnusa-sitecheck"): boolean {
  const groups: { agents: string[]; disallowRoot: boolean }[] = [];
  let current: { agents: string[]; disallowRoot: boolean } | null = null;
  let lastWasAgent = false;
  for (const rawLine of robots.split(/\r?\n/)) {
    const line = rawLine.replace(/#.*/, "").trim();
    if (!line) continue;
    const [field, ...rest] = line.split(":");
    const key = field.trim().toLowerCase();
    const value = rest.join(":").trim();
    if (key === "user-agent") {
      if (!lastWasAgent || !current) {
        current = { agents: [], disallowRoot: false };
        groups.push(current);
      }
      current.agents.push(value.toLowerCase());
      lastWasAgent = true;
      continue;
    }
    lastWasAgent = false;
    if (current && key === "disallow" && value === "/") current.disallowRoot = true;
  }
  const mine = groups.find((g) => g.agents.some((a) => a !== "*" && token.includes(a)));
  const star = groups.find((g) => g.agents.includes("*"));
  return Boolean((mine ?? star)?.disallowRoot);
}

/** Polite check before reading someone else's site: does its robots.txt let us read the home page? */
export async function robotsAllowsChecker(url: string, fetchPage: typeof safeFetch = safeFetch): Promise<boolean> {
  const parsed = normalizeWebsiteUrl(url);
  if (!parsed) return false;
  try {
    const res = await fetchPage(`${parsed.origin}/robots.txt`, { timeoutMs: 6_000, maxBytes: 500_000 });
    if (res.status !== 200 || /<html/i.test(res.body)) return true;
    return !robotsDisallowsChecker(res.body);
  } catch {
    // No robots.txt we can read: the web's convention is that reading is allowed.
    return true;
  }
}

async function fullExtras(finalUrl: string, html: string, fetchPage: typeof safeFetch): Promise<FullCheckExtras> {
  const origin = new URL(finalUrl).origin;
  const small: SafeFetchOptions = { timeoutMs: 8_000, maxBytes: 1_000_000 };

  const robotsPromise = fetchPage(`${origin}/robots.txt`, small).catch(() => null);
  const links = linkSample(html, finalUrl, 12);
  const linkResults = new Array<{ url: string; status: number | string } | null>(links.length).fill(null);
  let next = 0;
  const worker = async () => {
    while (next < links.length) {
      const i = next++;
      const url = links[i];
      try {
        let res = await fetchPage(url, { method: "HEAD", timeoutMs: 6_000, maxBytes: 200_000 });
        if (res.status === 405 || res.status === 501) res = await fetchPage(url, { timeoutMs: 6_000, maxBytes: 1_000_000 });
        // 401/403/429 mean "not for robots", not broken.
        if (res.status >= 400 && ![401, 403, 429].includes(res.status)) linkResults[i] = { url, status: res.status };
      } catch (error) {
        if (error instanceof SafeFetchError && (error.code === "DNS_FAILED" || error.code === "TOO_MANY_REDIRECTS")) {
          linkResults[i] = { url, status: error.code === "DNS_FAILED" ? "no such site" : "redirect loop" };
        }
        // Timeouts and blocked addresses are not counted as broken: we can't tell.
      }
    }
  };
  const linksPromise = Promise.all(Array.from({ length: Math.min(4, links.length) }, worker));

  const robots = await robotsPromise;
  const robotsText = robots && robots.status === 200 && !/<html/i.test(robots.body) ? robots.body : "";
  const sitemapCandidates = [
    ...[...robotsText.matchAll(/^\s*sitemap:\s*(\S+)/gim)].map((m) => m[1]),
    `${origin}/sitemap.xml`,
    `${origin}/sitemap_index.xml`,
    `${origin}/wp-sitemap.xml`,
  ].slice(0, 4);
  let sitemap: FullCheckExtras["sitemap"] = { found: false };
  for (const candidate of sitemapCandidates) {
    try {
      const res = await fetchPage(candidate, small);
      if (res.status === 200 && /<(urlset|sitemapindex)\b/i.test(res.body)) {
        sitemap = { found: true, url: res.url };
        break;
      }
    } catch {
      // Try the next one.
    }
  }
  await linksPromise;
  return {
    robotsTxt: { found: Boolean(robotsText), blocksAll: robotsText ? robotsBlocksAll(robotsText) : false },
    sitemap,
    links: { checked: links.length, broken: linkResults.filter((r): r is { url: string; status: number | string } => r !== null) },
  };
}

/** Resolves to undefined if the work isn't done in time, so a slow site can't stall the whole check. */
function withDeadline<T>(work: Promise<T>, ms: number): Promise<T | undefined> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => resolve(undefined), ms);
    work.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (error) => {
        clearTimeout(timer);
        reject(error);
      },
    );
  });
}

function friendlyError(error: unknown): WebsiteCheckError {
  if (error instanceof SafeFetchError) {
    const messages: Record<SafeFetchError["code"], string> = {
      INVALID_URL: "Enter your website address, for example yourname.com.",
      BLOCKED_ADDRESS: "We can only check public websites.",
      DNS_FAILED: "We couldn't find that website. Check the spelling of the address.",
      TIMEOUT: "Your website took too long to answer. Check that it opens in your browser, then try again.",
      TOO_LARGE: "That page is too large for us to check.",
      TOO_MANY_REDIRECTS: "That address keeps redirecting, so we couldn't load the page.",
      NETWORK: "We couldn't connect to your website. Check that it opens in your browser, then try again.",
    };
    return new WebsiteCheckError(messages[error.code], error.code);
  }
  return new WebsiteCheckError("Something went wrong checking that website. Please try again.", "CHECK_FAILED");
}

/**
 * Checks one page. `light` is the free public check (the page and mobile speed); `full` adds the
 * sitemap, robots.txt and broken-link checks.
 */
export async function runWebsiteCheck(
  rawUrl: string,
  options: { mode: CheckMode; context?: OfficerSiteContext },
  deps: RunDeps = {},
): Promise<SeoReport> {
  const fetchPage = deps.fetchPage ?? safeFetch;
  const pageSpeed = deps.pageSpeed ?? fetchPageSpeed;
  const now = deps.now ?? Date.now;

  const typedScheme = /^[a-z][a-z0-9+.-]*:\/\//i.test(rawUrl.trim());
  const url = normalizeWebsiteUrl(rawUrl);
  if (!url) throw new WebsiteCheckError("Enter your website address, for example yourname.com.", "INVALID_URL");

  const key = cacheKey(url.toString(), options.mode, options.context);
  const cached = cache.get(key);
  if (cached && now() - cached.at < CACHE_TTL_MS) return cached.report;

  let page;
  try {
    page = await fetchPage(url, { timeoutMs: 10_000 });
  } catch (error) {
    // People often type "mysite.com" for a site with no HTTPS: try http:// once.
    const retryable = error instanceof SafeFetchError && (error.code === "NETWORK" || error.code === "TIMEOUT");
    if (!typedScheme && url.protocol === "https:" && retryable) {
      const plain = new URL(url);
      plain.protocol = "http:";
      try {
        page = await fetchPage(plain, { timeoutMs: 8_000 });
      } catch (second) {
        throw friendlyError(second);
      }
    } else {
      throw friendlyError(error);
    }
  }

  const contentType = page.headers["content-type"] ?? "";
  if (contentType && !/html|xml/i.test(contentType)) {
    throw new WebsiteCheckError("That address isn't a web page. Enter the address of your website's home page.", "NOT_HTML");
  }

  const [speed, extras] = await Promise.all([
    pageSpeed(page.url),
    options.mode === "full" && page.status < 400
      ? withDeadline(fullExtras(page.url, page.body, fetchPage), 28_000).catch(() => undefined)
      : Promise.resolve(undefined),
  ]);

  const report = analyzeWebsite({
    requestedUrl: url.toString(),
    finalUrl: page.url,
    status: page.status,
    headers: page.headers,
    html: page.body,
    context: options.context,
    pageSpeed: speed,
    extras,
    timing: { ms: page.ms, bytes: Buffer.byteLength(page.body) },
  });

  if (cache.size > 300) {
    for (const [k, v] of cache) if (now() - v.at >= CACHE_TTL_MS) cache.delete(k);
    if (cache.size > 300) cache.clear();
  }
  cache.set(key, { at: now(), report });
  return report;
}
