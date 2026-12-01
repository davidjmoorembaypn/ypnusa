import { readAgentOnboarding, readDb, writeDb } from "@/lib/db";
import { readLocalListings } from "@/lib/local-listings";
import type { WebsiteSeoCheckRecord } from "@/lib/types";
import type { OfficerSiteContext, SeoCheck, SeoReport } from "./analyze";

/**
 * Loan-officer side of the website SEO checker: which details we check their site against,
 * the last report they ran, and what each plan sees.
 */

/** Copy-paste fixes everyone gets as a sample; the rest are part of the paid plans. */
export const FREE_SNIPPET_IDS: ReadonlySet<string> = new Set(["title", "description"]);

export interface PresentedCheck extends SeoCheck {
  /** True when a paste-ready fix exists but is part of a paid plan. */
  snippetLocked?: boolean;
}

export interface PresentedReport extends Omit<SeoReport, "checks"> {
  checks: PresentedCheck[];
  checkedAt: string;
}

const US_STATES = new Set(
  ("AL AK AZ AR CA CO CT DE DC FL GA HI ID IL IN IA KS KY LA ME MD MA MI MN MS MO MT NE NV NH NJ NM NY NC ND OH OK OR PA PR " +
    "RI SC SD TN TX UT VT VA WA WV WI WY").split(" "),
);

/** Cleans a city and state typed in the form. Returns only what is valid. */
export function cleanPlace(city: unknown, state: unknown): { city?: string; state?: string } {
  const out: { city?: string; state?: string } = {};
  if (typeof city === "string") {
    const c = city.replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim().slice(0, 60);
    if (c.length >= 2 && /^\p{L}[\p{L}\p{M} .'’-]*$/u.test(c)) out.city = c;
  }
  if (typeof state === "string") {
    const s = state.trim().toUpperCase();
    if (US_STATES.has(s)) out.state = s;
  }
  return out;
}

/** The officer's profile and listing address, plus any city/state they typed in the form. */
export function contextForUser(userId: string, place: { city?: string; state?: string } = {}): OfficerSiteContext {
  const profile = readAgentOnboarding(userId)?.officerProfile;
  const listings = readLocalListings(userId);
  const address = listings?.address;
  const ctx: OfficerSiteContext = {};
  if (profile) {
    ctx.fullName = profile.fullName || undefined;
    ctx.nmlsId = profile.nmlsId || undefined;
    ctx.phone = profile.phone || undefined;
    ctx.company = profile.company || undefined;
    ctx.companyNmlsId = profile.companyNmlsId || undefined;
    ctx.equalHousing = profile.equalHousing;
  }
  // A typed city wins over the listing address; the street is used only when it is shown publicly.
  const typedCity = place.city;
  if (typedCity) {
    ctx.city = typedCity;
    ctx.state = place.state;
  } else if (address) {
    ctx.city = address.city;
    ctx.state = address.state;
    ctx.zip = address.zip;
    if (!listings?.hideAddress) ctx.street = address.street2 ? `${address.street}, ${address.street2}` : address.street;
  } else if (place.state) {
    ctx.state = place.state;
  }
  for (const key of Object.keys(ctx) as (keyof OfficerSiteContext)[]) if (ctx[key] === undefined) delete ctx[key];
  return ctx;
}

/** Hides the paid copy-paste fixes from the Free plan, keeping the title and description as a sample. */
export function presentReport(report: SeoReport, paid: boolean, checkedAt: string): PresentedReport {
  const checks: PresentedCheck[] = report.checks.map((check) => {
    if (paid || !check.snippet || FREE_SNIPPET_IDS.has(check.id)) return check;
    const { snippet, ...rest } = check;
    void snippet;
    return { ...rest, snippetLocked: true };
  });
  return { ...report, checks, checkedAt };
}

/** The public free check shows no copy-paste code at all. */
export function presentPublicReport(report: SeoReport, checkedAt: string): PresentedReport {
  return {
    ...report,
    checks: report.checks.map((check) => {
      if (!check.snippet) return check;
      const { snippet, ...rest } = check;
      void snippet;
      return { ...rest, snippetLocked: true };
    }),
    checkedAt,
  };
}

export function readLastWebsiteCheck(userId: string): WebsiteSeoCheckRecord | null {
  return readDb().websiteSeoChecks.find((record) => record.userId === userId) ?? null;
}

export function saveWebsiteCheck(
  userId: string,
  input: { url: string; city?: string; state?: string; report: SeoReport },
  now = new Date().toISOString(),
): WebsiteSeoCheckRecord {
  const record: WebsiteSeoCheckRecord = {
    userId,
    url: input.url,
    ...(input.city ? { city: input.city } : {}),
    ...(input.state ? { state: input.state } : {}),
    score: input.report.score,
    checkedAt: now,
    report: input.report,
  };
  writeDb((db) => {
    db.websiteSeoChecks = db.websiteSeoChecks.filter((item) => item.userId !== userId);
    db.websiteSeoChecks.push(record);
  });
  return record;
}

/** Narrow check that a stored report has the shape we expect before showing it. */
export function storedReport(record: WebsiteSeoCheckRecord | null): SeoReport | null {
  const report = record?.report as SeoReport | undefined;
  if (!report || typeof report !== "object" || !Array.isArray(report.checks) || typeof report.score !== "number") return null;
  return report;
}
