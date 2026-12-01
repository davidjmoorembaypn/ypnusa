import type { CheckStatus, SeoReport } from "./analyze";
import { runWebsiteCheck, robotsAllowsChecker, type RunDeps } from "./run";
import { normalizeWebsiteUrl, safeFetch } from "./safe-fetch";

/**
 * Local competitor check: compares the officer's site with up to 3 competitor websites they
 * name (usually the top loan officer sites Google shows for their city). Each competitor gets
 * the same light check, one page only, and only when its robots.txt lets our checker in.
 * The result lists what each competitor does better.
 *
 * There is no free, permitted way to read Google's results automatically, so the officer pastes
 * the addresses; the dashboard opens the Google search for their city in one tap to find them.
 */

export const MAX_COMPETITORS = 3;

/** Sites that are directories or lead sellers, not a loan officer's own website. */
const NOT_A_COMPETITOR = /(^|\.)(zillow|yelp|facebook|linkedin|instagram|nerdwallet|bankrate|lendingtree|realtor|redfin|trulia|google|youtube|indeed|bbb|yellowpages|nmlsconsumeraccess|experience\.com|mapquest|nextdoor)\./i;

export interface CompetitorResult {
  url: string;
  /** Null when the site couldn't be checked. */
  score: number | null;
  /** In plain words, why it couldn't be checked. */
  error?: string;
  /** Checks this competitor passes better than the officer's site. */
  betterAt: { id: string; label: string; theirs: string }[];
}

export interface CompetitorComparison {
  ownScore: number;
  competitors: CompetitorResult[];
  /** Checks where most competitors beat the officer, most common first. */
  topGaps: { id: string; label: string; count: number }[];
}

const RANK: Record<CheckStatus, number> = { pass: 2, warn: 1, fail: 0, skip: -1 };

/** Cleans what the officer typed: valid public addresses, not their own site, no directories, once each. */
export function cleanCompetitorUrls(raw: unknown, ownUrl?: string): { urls: string[]; rejected: string[] } {
  const list = Array.isArray(raw) ? raw : typeof raw === "string" ? raw.split(/[\s,]+/) : [];
  const ownHost = ownUrl ? normalizeWebsiteUrl(ownUrl)?.hostname.replace(/^www\./, "") : undefined;
  const seen = new Set<string>();
  const urls: string[] = [];
  const rejected: string[] = [];
  for (const item of list) {
    if (typeof item !== "string" || !item.trim()) continue;
    const url = normalizeWebsiteUrl(item);
    const host = url?.hostname.replace(/^www\./, "");
    if (!url || !host || host === ownHost || NOT_A_COMPETITOR.test(`${host}.`) || NOT_A_COMPETITOR.test(host)) {
      rejected.push(item.trim().slice(0, 100));
      continue;
    }
    if (seen.has(host)) continue;
    seen.add(host);
    urls.push(`${url.origin}/`);
    if (urls.length >= MAX_COMPETITORS) break;
  }
  return { urls, rejected };
}

/** The Google search an officer opens to find the top loan officer sites near them. */
export function competitorSearchUrl(city?: string, state?: string): string {
  const where = [city, state].filter(Boolean).join(", ");
  const q = where ? `mortgage loan officer ${where}` : "mortgage loan officer near me";
  return `https://www.google.com/search?q=${encodeURIComponent(q)}`;
}

export function compareReports(own: SeoReport, theirs: SeoReport): CompetitorResult["betterAt"] {
  const ownById = new Map(own.checks.map((c) => [c.id, c]));
  const better: CompetitorResult["betterAt"] = [];
  for (const check of theirs.checks) {
    const mine = ownById.get(check.id);
    if (!mine || mine.status === "skip" || check.status === "skip") continue;
    if (RANK[check.status] > RANK[mine.status]) better.push({ id: check.id, label: check.label, theirs: check.found });
  }
  return better;
}

export async function compareWithCompetitors(
  own: SeoReport,
  urls: string[],
  place: { city?: string; state?: string },
  deps: RunDeps & { robotsAllowed?: (url: string) => Promise<boolean> } = {},
): Promise<CompetitorComparison> {
  const allowed = deps.robotsAllowed ?? ((url: string) => robotsAllowsChecker(url, deps.fetchPage ?? safeFetch));
  const competitors = await Promise.all(
    urls.slice(0, MAX_COMPETITORS).map(async (url): Promise<CompetitorResult> => {
      try {
        if (!(await allowed(url))) {
          return { url, score: null, error: "This site asks automated tools not to read it, so we skipped it.", betterAt: [] };
        }
        // Light check, and no Google speed test, so competitors cost Google's free quota nothing.
        const report = await runWebsiteCheck(url, { mode: "light", context: place }, { ...deps, pageSpeed: async () => null });
        return { url: report.finalUrl, score: report.score, betterAt: compareReports(own, report) };
      } catch (error) {
        return { url, score: null, error: error instanceof Error ? error.message : "We couldn't check this site.", betterAt: [] };
      }
    }),
  );
  const counts = new Map<string, { label: string; count: number }>();
  for (const result of competitors) {
    for (const item of result.betterAt) {
      const entry = counts.get(item.id) ?? { label: item.label, count: 0 };
      entry.count += 1;
      counts.set(item.id, entry);
    }
  }
  const topGaps = [...counts.entries()]
    .map(([id, value]) => ({ id, ...value }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 5);
  return { ownScore: own.score, competitors, topGaps };
}
