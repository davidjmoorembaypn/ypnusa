/**
 * Daily link engine. See docs/LINK_ENGINE.md.
 *
 *   tsx scripts/link-engine.ts <output folder> [--trial]
 *
 * Reads ops/link-engine/config.json and the state left by the last run in <output folder>, reads a
 * small number of public pages, and writes latest.md, latest.json, state.json and reports/<date>.md
 * there. --trial does a short run. It obeys robots.txt, waits between requests to the same site,
 * and never submits a form, posts or emails.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import {
  chanceKey,
  checkListing,
  dayNumber,
  externalLinks,
  isPublicWebUrl,
  linkState,
  linksToCheck,
  pageTitleOf,
  readSitemap,
  reportMarkdown,
  rivalsListed,
  robotsAllows,
  storyDraft,
  storyForDay,
  topicFor,
  type Chance,
  type DailyReport,
  type EngineTopic,
  type ListingCheck,
} from "@/lib/link-engine";
import { registrableDomain } from "@/lib/backlinks";

interface Config {
  limits: { pagesPerDay: number; pagesPerHost: number; linksPerDay: number; sitemapsPerDay: number; rescanAfterDays: number };
  pages: string[];
  sites: string[];
  ownHosts: string[];
  rivals: string[];
  topics: EngineTopic[];
  listings: Array<{ name: string; url: string; expect: string[] }>;
}

interface State {
  startDate: string;
  /** Page address -> day it was last read. */
  pages: Record<string, string>;
  chances: Chance[];
}

const [outDir, flag] = process.argv.slice(2);
if (!outDir) {
  console.error("Usage: tsx scripts/link-engine.ts <output folder> [--trial]");
  process.exit(1);
}
const trial = flag === "--trial";
const config = JSON.parse(readFileSync(join(process.cwd(), "ops/link-engine/config.json"), "utf8")) as Config;
const limits = trial ? { ...config.limits, pagesPerDay: 24, linksPerDay: 150, sitemapsPerDay: 6 } : config.limits;
const today = new Date().toISOString().slice(0, 10);

const USER_AGENT = "Mozilla/5.0 (compatible; link-check)";
const MAX_BYTES = 3_000_000;
const HOST_DELAY_MS = 2_500;

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
const nextSlot = new Map<string, number>();
/** Spaces out requests to one site. */
async function waitTurn(host: string) {
  const now = Date.now();
  const at = Math.max(now, nextSlot.get(host) ?? 0);
  nextSlot.set(host, at + HOST_DELAY_MS);
  if (at > now) await sleep(at - now);
}

interface Fetched {
  status?: number;
  errorCode?: string;
  text: string;
}

async function request(url: string, method: "GET" | "HEAD" = "GET"): Promise<Fetched> {
  let current = url;
  try {
    for (let hop = 0; hop < 6; hop++) {
      if (!isPublicWebUrl(current)) return { errorCode: "NOT_PUBLIC", text: "" };
      await waitTurn(new URL(current).hostname);
      const response = await fetch(current, {
        method,
        redirect: "manual",
        headers: { "user-agent": USER_AGENT, accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8" },
        signal: AbortSignal.timeout(20_000),
      });
      const location = response.headers.get("location");
      if (response.status >= 300 && response.status < 400 && location) {
        await response.body?.cancel();
        current = new URL(location, current).href;
        continue;
      }
      if (method === "HEAD" || !/html|xml|text/i.test(response.headers.get("content-type") ?? "")) {
        await response.body?.cancel();
        return { status: response.status, text: "" };
      }
      return { status: response.status, text: await readLimited(response) };
    }
    return { errorCode: "TOO_MANY_REDIRECTS", text: "" };
  } catch (error) {
    const cause = (error as { cause?: { code?: string } }).cause;
    return { errorCode: cause?.code ?? (error instanceof Error ? error.name : "ERROR"), text: "" };
  }
}

async function readLimited(response: Response): Promise<string> {
  if (!response.body) return "";
  const chunks: Uint8Array[] = [];
  let size = 0;
  for await (const chunk of response.body as unknown as AsyncIterable<Uint8Array>) {
    chunks.push(chunk);
    size += chunk.length;
    if (size > MAX_BYTES) break;
  }
  return Buffer.concat(chunks).toString("utf8");
}

const robotsCache = new Map<string, Promise<string>>();
/** A site whose robots.txt cannot be read because of a server error is left alone, as Google does. */
async function allowed(url: string): Promise<boolean> {
  const { origin, pathname, search } = new URL(url);
  if (!robotsCache.has(origin)) {
    robotsCache.set(
      origin,
      request(`${origin}/robots.txt`).then((r) => {
        if (r.status === 200) return r.text;
        return r.status && r.status < 500 && r.status !== 429 ? "" : "User-agent: *\nDisallow: /";
      }),
    );
  }
  return robotsAllows(await robotsCache.get(origin)!, `${pathname}${search}`);
}

async function inParallel<T>(items: readonly T[], workers: number, run: (item: T) => Promise<void>) {
  const queue = [...items];
  await Promise.all(Array.from({ length: workers }, async () => {
    for (let item = queue.shift(); item !== undefined; item = queue.shift()) await run(item);
  }));
}

const problems: string[] = [];

/** On-topic article addresses from a site's own sitemap. */
async function discover(site: string, budget: { left: number }): Promise<string[]> {
  const robots = await request(`${site}/robots.txt`);
  const listed = [...robots.text.matchAll(/^\s*sitemap\s*:\s*(\S+)/gim)].map((m) => m[1]).filter(isPublicWebUrl);
  const queue = listed.length ? listed : [`${site}/sitemap.xml`];
  const found: string[] = [];
  for (let i = 0; i < queue.length && i < 5 && budget.left > 0; i++) {
    if (!(await allowed(queue[i]))) continue;
    budget.left--;
    const response = await request(queue[i]);
    if (response.status !== 200) {
      problems.push(`${queue[i]}: ${response.status ?? response.errorCode}`);
      continue;
    }
    const map = readSitemap(response.text);
    // Post and article sitemaps first: tag, author and image maps hold no articles.
    if (map.index) queue.push(...map.urls.filter((u) => /post|blog|article|page|news/i.test(u) && !/image|video|tag|categor|author/i.test(u)));
    else found.push(...map.urls);
  }
  const host = registrableDomain(new URL(site).hostname);
  return found.filter((url) => registrableDomain(new URL(url).hostname) === host && topicFor(new URL(url).pathname, config.topics) !== null);
}

async function main() {
  const statePath = join(outDir, "state.json");
  const state: State = existsSync(statePath)
    ? (JSON.parse(readFileSync(statePath, "utf8")) as State)
    : { startDate: today, pages: {}, chances: [] };
  const due = (url: string) => !state.pages[url] || dayNumber(today) - dayNumber(state.pages[url]) >= limits.rescanAfterDays;

  // 1. Pick today's pages: hand-picked ones first, then articles from a few sites, in rotation.
  const pages = config.pages.filter(due).slice(0, limits.pagesPerDay);
  const budget = { left: limits.sitemapsPerDay };
  const offset = dayNumber(today) % config.sites.length;
  for (const site of [...config.sites.slice(offset), ...config.sites.slice(0, offset)]) {
    if (budget.left <= 0 || pages.length >= limits.pagesPerDay) break;
    const fresh = (await discover(site, budget)).filter((url) => due(url) && !pages.includes(url));
    pages.push(...fresh.slice(0, Math.min(limits.pagesPerHost, limits.pagesPerDay - pages.length)));
  }

  // 2. Read them and collect the links worth testing.
  const known = new Set(state.chances.map(chanceKey));
  const newChances: Chance[] = [];
  const add = (chance: Chance) => {
    if (known.has(chanceKey(chance))) return;
    known.add(chanceKey(chance));
    newChances.push(chance);
  };
  const toTest: Array<{ page: string; title: string; url: string; anchor: string; topic: EngineTopic; match: Chance["match"] }> = [];
  let pagesRead = 0;
  await inParallel(pages, 6, async (page) => {
    if (!(await allowed(page))) {
      problems.push(`${page}: robots.txt says no`);
      return;
    }
    const response = await request(page);
    if (response.status !== 200 || !response.text) {
      problems.push(`${page}: ${response.status ?? response.errorCode}`);
      return;
    }
    pagesRead++;
    state.pages[page] = today;
    const title = pageTitleOf(response.text);
    const links = externalLinks(response.text, page);
    const ownSite = registrableDomain(new URL(page).hostname);
    if (!config.rivals.includes(ownSite)) {
      const rivals = rivalsListed(links, config.rivals, config.ownHosts);
      if (rivals.length) {
        const topic = topicFor(`${title} ${new URL(page).pathname}`, config.topics);
        add({ kind: "rival-listed", page, pageTitle: title, link: rivals[0].url, anchor: rivals.map((r) => registrableDomain(new URL(r.url).hostname)).join(", "), topic: topic?.name ?? "Loan officer tools", target: topic?.target ?? "/", match: "page", firstSeen: today });
      }
    }
    const pageTopic = topicFor(`${title} ${new URL(page).pathname}`, config.topics);
    for (const link of linksToCheck(links, config.topics, pageTopic)) toTest.push({ page, title, ...link });
  });

  // 3. Test those links. A "gone" answer is asked for twice before it counts.
  toTest.sort((a, b) => Number(b.match === "link") - Number(a.match === "link"));
  const addresses = [...new Set(toTest.map((t) => t.url))].slice(0, limits.linksPerDay);
  const dead = new Set<string>();
  await inParallel(addresses, 10, async (url) => {
    if (linkState(await request(url, "HEAD")) === "alive") return;
    if (linkState(await request(url)) !== "dead") return;
    await sleep(5_000);
    if (linkState(await request(url)) === "dead") dead.add(url);
  });
  for (const t of toTest) {
    if (dead.has(t.url)) add({ kind: "dead-link", page: t.page, pageTitle: t.title, link: t.url, anchor: t.anchor, topic: t.topic.name, target: t.topic.target, match: t.match, firstSeen: today });
  }

  // 4. Listings that already exist.
  const listings: ListingCheck[] = [];
  for (const listing of config.listings) {
    if (!(await allowed(listing.url))) {
      listings.push({ name: listing.name, url: listing.url, state: "could-not-read", note: "robots.txt says no" });
      continue;
    }
    const response = await request(listing.url);
    listings.push(
      response.status === 200 && response.text
        ? checkListing(listing, response.text)
        : { name: listing.name, url: listing.url, state: "could-not-read", note: `HTTP ${response.status ?? response.errorCode}` },
    );
  }

  state.chances = [...state.chances, ...newChances];
  const report: DailyReport = {
    date: today,
    pagesRead,
    linksChecked: addresses.length,
    newChances,
    openChances: state.chances.length,
    listings,
    story: storyDraft(storyForDay(today, state.startDate)),
    problems,
  };
  mkdirSync(join(outDir, "reports"), { recursive: true });
  const markdown = reportMarkdown(report);
  writeFileSync(join(outDir, "latest.md"), markdown);
  writeFileSync(join(outDir, "reports", `${today}.md`), markdown);
  writeFileSync(join(outDir, "latest.json"), `${JSON.stringify(report, null, 2)}\n`);
  writeFileSync(statePath, `${JSON.stringify(state, null, 1)}\n`);
  console.log(markdown);
  // Nothing readable at all means the engine is broken, not that the web is quiet.
  if (pages.length > 0 && pagesRead === 0) throw new Error("No page could be read today.");
}

main().then(() => process.exit(0)).catch((error) => {
  console.error(error);
  process.exit(1);
});
