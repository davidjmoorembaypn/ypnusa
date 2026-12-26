import fs from "node:fs";
import { MRR_MILESTONE_DOLLARS } from "@/content/investors";
import { normalizeEmail, roleForEmail } from "@/lib/accounts";
import { dataFilePath, readDb, storageMode } from "@/lib/db";
import { logApiError } from "@/lib/http";
import { getPricingTier } from "@/lib/pricing";
import { claimHolderKey, isLiveSubscription } from "@/lib/subscription-live";
import { normalizeZip, paidLedgerClaimedZips } from "@/lib/territory";
import type { DbShape, RevenueSubscriptionRecord } from "@/lib/types";

/**
 * The public progress tracker on /investors: counts and totals only. Investors read these numbers,
 * so when a plan is in doubt it is left out rather than counted. Nothing here returns a name, an
 * email, a ZIP code or a payment detail.
 *
 * Deliberately not summarizeRevenuePulse (@/lib/revenue): that one adds guessed plans from demo requests.
 */
export interface ProgressCounts {
  payingSubscribers: number;
  /** Whole dollars, rounded down plan by plan ($99.99 counts as $99). */
  monthlyRevenueDollars: number;
  exclusiveZipCodesClaimed: number;
}

export interface InvestorProgress extends ProgressCounts {
  milestoneDollars: number;
  milestonePercent: number;
  /** When these numbers last changed (ISO), not when they were last read. */
  lastUpdated: string;
}

/**
 * The company's own test purchase (Dec 1 2026, refunded Dec 5, still active in Stripe). It is not a
 * customer, so neither it nor its ZIP code is counted. Plans under an ADMIN_EMAILS address aren't either.
 */
const COMPANY_TEST_PLAN_IDS: ReadonlySet<string> = new Set(["sub_075eefa9-20eb-4128-93c0-2fe9180df45e"]);

function isCompanyPlan(plan: RevenueSubscriptionRecord): boolean {
  const email = normalizeEmail(plan.ownerEmail);
  return COMPANY_TEST_PLAN_IDS.has(plan.id) || (email !== null && roleForEmail(email) === "admin");
}

export function countProgress(
  db: Pick<DbShape, "revenueSubscriptions" | "paymentConversions">,
  claimedZips: ReadonlySet<string>,
  now: number = Date.now(),
): ProgressCounts {
  const paidPlans = new Set(db.paymentConversions.filter((payment) => payment.amountPaidCents > 0).map((payment) => payment.stripeSubscriptionId));
  const live = db.revenueSubscriptions.filter((plan) => plan.source === "stripe_webhook" && plan.status === "active" && isLiveSubscription(plan, now));
  const paying = live.filter(
    (plan) =>
      !isCompanyPlan(plan) &&
      // "active" also covers a first payment that never went through, so look for the payment itself.
      // A ZIP code only locks on payment, and a prepaid plan (expiresAt) only exists once paid.
      (plan.claimedZips.length > 0 || Boolean(plan.expiresAt) || paidPlans.has(plan.stripeSubscriptionId ?? "")),
  );
  const customers = new Set(paying.filter((plan) => !plan.addon).map((plan) => normalizeEmail(plan.ownerEmail) ?? claimHolderKey(plan)));
  const monthlyRevenueDollars = paying
    .filter((plan) => !plan.expiresAt) // Paid once for several years: not monthly recurring revenue.
    .reduce((sum, plan) => sum + Math.floor((plan.monthlyPriceCents ?? getPricingTier(plan.tier).priceMonthlyCents) / 100), 0);

  const companyZips = new Set(live.filter(isCompanyPlan).flatMap((plan) => plan.claimedZips.map((zip) => normalizeZip(zip))));
  const exclusiveZipCodesClaimed = [...claimedZips].filter((zip) => !companyZips.has(zip)).length;
  return { payingSubscribers: customers.size, monthlyRevenueDollars, exclusiveZipCodesClaimed };
}

/** Remembers the numbers last shown and when they changed, in a small file beside the store. Throws if it can't be written. */
function lastChanged(counts: ProgressCounts, now: number): string {
  const file = dataFilePath("investor-progress.json");
  const key = [counts.payingSubscribers, counts.monthlyRevenueDollars, counts.exclusiveZipCodesClaimed].join("/");
  try {
    const saved = JSON.parse(fs.readFileSync(/*turbopackIgnore: true*/ file, "utf8")) as { key?: unknown; changedAt?: unknown };
    if (saved.key === key && typeof saved.changedAt === "string" && Number.isFinite(Date.parse(saved.changedAt))) return saved.changedAt;
  } catch {
    // No note yet, or an unreadable one: write a new one below.
  }
  const changedAt = new Date(now).toISOString();
  const tmp = `${file}.${process.pid}.tmp`;
  fs.writeFileSync(/*turbopackIgnore: true*/ tmp, JSON.stringify({ key, changedAt }));
  fs.renameSync(/*turbopackIgnore: true*/ tmp, file);
  return changedAt;
}

export const PROGRESS_CACHE_SECONDS = 60;
let cached: { at: number; value: InvestorProgress } | null = null;

/** The live numbers, at most a minute old, or null when they can't be read (never old or invented ones). */
export function getInvestorProgress(now: number = Date.now()): InvestorProgress | null {
  if (cached && now >= cached.at && now - cached.at < PROGRESS_CACHE_SECONDS * 1000) return cached.value;
  cached = null;
  try {
    const storage = storageMode();
    if (!storage.persistent || storage.error) return null;
    const counts = countProgress(readDb(), paidLedgerClaimedZips(), now);
    const value: InvestorProgress = {
      ...counts,
      milestoneDollars: MRR_MILESTONE_DOLLARS,
      milestonePercent: Math.min(100, Math.floor((counts.monthlyRevenueDollars / MRR_MILESTONE_DOLLARS) * 100)),
      lastUpdated: lastChanged(counts, now),
    };
    cached = { at: now, value };
    return value;
  } catch (error) {
    logApiError("investor-progress", error);
    return null;
  }
}
