import { createHash } from "node:crypto";
import { cookies, headers } from "next/headers";
import Stripe from "stripe";
import { findAccountByEmail, normalizeEmail } from "@/lib/accounts";
import { idOf, type InvoiceLike } from "@/lib/conversions";
import { readDb, writeDb } from "@/lib/db";
import { googleAdsConfig } from "@/lib/google-ads-config";
import {
  AD_CLICK_STORAGE_KEY,
  CLICK_ID_NAMES,
  parseAdClick,
  parseCheckoutReference,
  SIGNUP_VALUE_CENTS,
  type AdClick,
  type ConfirmedConversion,
} from "@/lib/googleAds";
import { logApiError } from "@/lib/http";
import { stripePlan, stripePlanFrom } from "@/lib/stripe-plans";
import type { AccountRecord, AdConversionRecord } from "@/lib/types";

/**
 * The server half of Google Ads conversion tracking (docs/GOOGLE_ADS.md): decides what counts, keeps
 * one record per conversion, and tells the browser what to send. The browser never names an amount
 * or an account itself. With Google Ads off, nothing here reads or writes anything.
 *
 * What counts:
 *  - a new free account, or a $0 trial checkout: one sign-up per account, $15;
 *  - a checkout that charged the card: a purchase, at the amount paid before sales tax;
 *  - a trial's first charge: no browser is open when it happens, so Google Ads collects it from us as a
 *    file (src/lib/ad-first-payments.ts).
 * A $0 trial is never a purchase. An extra ZIP code add-on is not a new plan and is not counted.
 *
 * Records live in the data file, like accounts and paymentConversions, whichever store holds the plans.
 */

const MAX_RECORDS = 5000;
/** How long after a conversion a browser may still be told to send it. */
const BROWSER_WINDOW_MS = 24 * 60 * 60 * 1000;

/** SHA-256 of an email the way Google matches it: trimmed, lowercased, and without the dots in a Gmail name. */
export function hashEmailForGoogle(raw: unknown): string | undefined {
  const email = normalizeEmail(raw);
  if (!email) return undefined;
  const at = email.lastIndexOf("@");
  const domain = email.slice(at + 1);
  const name = domain === "gmail.com" || domain === "googlemail.com" ? email.slice(0, at).replace(/\./g, "") : email.slice(0, at);
  return createHash("sha256").update(`${name}@${domain}`).digest("hex");
}

/** Bookkeeping must never fail a sign-in or a payment. */
function quietly<T>(where: string, run: () => T): T | null {
  if (!googleAdsConfig()) return null;
  try {
    return run();
  } catch (error) {
    logApiError(`ad-conversions ${where}`, error);
    return null;
  }
}

/** Adds the record, or fills in what an earlier one for the same conversion was missing. Never changes its value. */
function save(record: AdConversionRecord): AdConversionRecord {
  const defined = Object.fromEntries(Object.entries(record).filter(([, value]) => value !== undefined)) as unknown as AdConversionRecord;
  let stored = defined;
  writeDb((db) => {
    const index = db.adConversions.findIndex((item) => item.id === record.id);
    if (index >= 0) {
      // A newer ad click replaces an older one: it is the one that led to the later trial.
      stored = { ...defined, ...db.adConversions[index], ...(defined.click ? { click: defined.click } : {}) };
      db.adConversions[index] = stored;
      return;
    }
    db.adConversions.push(defined);
    if (db.adConversions.length > MAX_RECORDS) db.adConversions.splice(0, db.adConversions.length - MAX_RECORDS);
  });
  return stored;
}

/** The ad click cookie of the request being answered. */
export async function adClickFromRequest(): Promise<AdClick | null> {
  if (!googleAdsConfig()) return null;
  try {
    return parseAdClick((await cookies()).get(AD_CLICK_STORAGE_KEY)?.value);
  } catch {
    return null;
  }
}

/** The ad click saved with an emailed sign-in link, unless the browser opening it sends Global Privacy Control. */
export async function adClickFromLoginLink(click: AdClick | undefined): Promise<AdClick | null> {
  if (!click || !googleAdsConfig()) return null;
  try {
    return (await headers()).get("sec-gpc") === "1" ? null : click;
  } catch {
    return null;
  }
}

/** A brand-new free account. Admin accounts are ours, not customers. */
export function recordSignupConversion(account: AccountRecord): AdConversionRecord | null {
  return quietly("signup", () =>
    account.role === "admin"
      ? null
      : save({
          id: account.id,
          kind: "signup",
          recordedAt: new Date().toISOString(),
          valueCents: SIGNUP_VALUE_CENTS,
          currency: "USD",
          click: account.adClick,
          accountId: account.id,
          emailSha256: hashEmailForGoogle(account.email),
        }),
  );
}

/** A finished checkout, from Stripe's signed webhook or read straight from Stripe. Null when it does not count. */
export function recordCheckoutConversion(session: Stripe.Checkout.Session): AdConversionRecord | null {
  return quietly("checkout", () => {
    if (session.status && session.status !== "complete") return null;
    const plan = stripePlan(
      stripePlanFrom({ metadataPlan: session.metadata?.ypnus_plan, paymentLinkId: idOf(session.payment_link as string | { id: string } | null) }),
    );
    if (plan?.addon || !(plan || session.metadata?.ypnus_tier)) return null;

    const email = session.customer_details?.email ?? session.customer_email;
    const account = email ? findAccountByEmail(email) : null;
    const shared = {
      recordedAt: new Date().toISOString(),
      click: parseCheckoutReference(session.client_reference_id).click ?? account?.adClick,
      accountId: account?.id,
      stripeCustomerId: idOf(session.customer as string | { id: string } | null),
      stripeSubscriptionId: idOf(session.subscription as string | { id: string } | null),
      checkoutSessionId: session.id,
      emailSha256: hashEmailForGoogle(email),
    };
    const paidCents = (session.amount_total ?? 0) - (session.total_details?.amount_tax ?? 0);
    if (session.payment_status === "paid" && paidCents > 0) {
      return save({ ...shared, id: session.id, kind: "purchase", valueCents: paidCents, currency: (session.currency ?? "usd").toUpperCase() });
    }
    // Counted under the account, so a free account that later starts a trial is still one sign-up.
    if (session.payment_status === "no_payment_required" && account) {
      return save({ ...shared, id: account.id, kind: "signup", valueCents: SIGNUP_VALUE_CENTS, currency: "USD" });
    }
    return null;
  });
}

/** A trial's first charge: kept with the click that started the trial, for the file Google Ads collects. */
export function recordTrialFirstPayment(invoice: InvoiceLike): AdConversionRecord | null {
  return quietly("first payment", () => {
    const subscriptionId = idOf(invoice.parent?.subscription_details?.subscription) ?? idOf(invoice.subscription);
    // Sales tax is not revenue, so Google never sees it as value.
    const taxCents = invoice.total != null && invoice.total_excluding_tax != null ? invoice.total - invoice.total_excluding_tax : 0;
    const paidCents = invoice.amount_paid - taxCents;
    if (!subscriptionId || !invoice.id || !(paidCents > 0)) return null;
    const records = readDb().adConversions.filter((item) => item.stripeSubscriptionId === subscriptionId);
    const trial = records.find((item) => item.kind === "signup");
    if (!trial || records.some((item) => item.kind !== "signup" && item.id !== invoice.id)) return null;
    return save({
      id: invoice.id,
      kind: "first_payment",
      recordedAt: new Date().toISOString(),
      valueCents: paidCents,
      currency: invoice.currency.toUpperCase(),
      click: trial.click,
      accountId: trial.accountId,
      stripeCustomerId: trial.stripeCustomerId,
      stripeSubscriptionId: subscriptionId,
      emailSha256: trial.emailSha256,
    });
  });
}

/**
 * Writes the ad click onto the Stripe subscription's metadata, so it shows in the Stripe Dashboard.
 * Payment Links cannot carry it there themselves. Needs STRIPE_SECRET_KEY (writing subscriptions is
 * enough); without it, or if Stripe refuses, the click is still in our own record. Never throws.
 */
export async function copyAdClickToStripe(
  record: AdConversionRecord,
  options: { secretKey?: string; fetchImpl?: typeof fetch } = {},
): Promise<boolean> {
  const key = (options.secretKey ?? process.env.STRIPE_SECRET_KEY ?? "").trim();
  const subscriptionId = record.stripeSubscriptionId ?? "";
  if (!key || !record.click || !/^sub_[A-Za-z0-9]+$/.test(subscriptionId)) return false;
  const body = new URLSearchParams();
  for (const name of CLICK_ID_NAMES) if (record.click[name]) body.set(`metadata[${name}]`, record.click[name]);
  try {
    const response = await (options.fetchImpl ?? fetch)(`https://api.stripe.com/v1/subscriptions/${subscriptionId}`, {
      method: "POST",
      headers: { Authorization: `Bearer ${key}` },
      body,
      signal: AbortSignal.timeout(3000),
    });
    return response.ok;
  } catch (error) {
    logApiError("ad-conversions stripe metadata", error);
    return false;
  }
}

function forBrowser(record: AdConversionRecord, now: number): ConfirmedConversion | null {
  if (record.kind === "first_payment" || record.sentAt || now - Date.parse(record.recordedAt) > BROWSER_WINDOW_MS) return null;
  return {
    kind: record.kind,
    transactionId: record.id,
    value: record.valueCents / 100,
    currency: record.currency,
    emailSha256: record.emailSha256,
  };
}

export type ConversionAnswer = { status: "ready"; conversion: ConfirmedConversion } | { status: "pending" } | { status: "none" };

/** The conversion of a signed-in loan officer's new account. */
export function signupConversionFor(accountId: string, now = Date.now()): ConversionAnswer {
  if (!googleAdsConfig()) return { status: "none" };
  const record = readDb().adConversions.find((item) => item.id === accountId && item.kind === "signup");
  const conversion = record ? forBrowser(record, now) : null;
  return conversion ? { status: "ready", conversion } : { status: "none" };
}

const SESSION_ID = /^cs_(live|test)_[A-Za-z0-9]{10,200}$/;

export type RetrieveSession = (sessionId: string) => Promise<Stripe.Checkout.Session>;

function stripeRetriever(): RetrieveSession | null {
  const key = process.env.STRIPE_SECRET_KEY?.trim();
  if (!key) return null;
  const stripe = new Stripe(key, { timeout: 5000, maxNetworkRetries: 0 });
  return (sessionId) => stripe.checkout.sessions.retrieve(sessionId);
}

/**
 * The conversion of one checkout. Stripe's signed webhook has usually recorded it already; if not,
 * and STRIPE_SECRET_KEY can read checkouts, Stripe is asked directly. "pending" means ask again.
 */
export async function checkoutConversionFor(
  sessionId: unknown,
  options: { now?: number; retrieve?: RetrieveSession | null } = {},
): Promise<ConversionAnswer> {
  if (!googleAdsConfig() || typeof sessionId !== "string" || !SESSION_ID.test(sessionId)) return { status: "none" };
  const now = options.now ?? Date.now();
  let record = readDb().adConversions.find((item) => item.checkoutSessionId === sessionId) ?? null;
  if (!record) {
    const retrieve = options.retrieve === undefined ? stripeRetriever() : options.retrieve;
    if (!retrieve) return { status: "pending" };
    try {
      const session = await retrieve(sessionId);
      if (now - session.created * 1000 > BROWSER_WINDOW_MS) return { status: "none" };
      record = recordCheckoutConversion(session);
    } catch (error) {
      logApiError("ad-conversions retrieve", error);
    }
    if (!record) return { status: "pending" };
  }
  const conversion = forBrowser(record, now);
  return conversion ? { status: "ready", conversion } : { status: "none" };
}

/** The browser reports that Google's library sent it. Only fills in a missing time. */
export function markConversionSent(match: { accountId: string } | { sessionId: string }): void {
  quietly("sent", () => {
    const wanted = (item: AdConversionRecord) =>
      "accountId" in match ? item.id === match.accountId && item.kind === "signup" : item.checkoutSessionId === match.sessionId;
    if (!readDb().adConversions.some((item) => wanted(item) && !item.sentAt)) return;
    writeDb((db) => {
      const record = db.adConversions.find((item) => wanted(item) && !item.sentAt);
      if (record) record.sentAt = new Date().toISOString();
    });
  });
}
