import { landingPageType } from "@/lib/funnel-events";
import { googleAdsConfig, type GoogleAdsConfig } from "@/lib/google-ads-config";

/**
 * Google Ads conversion tracking, shared by the browser and the server. Reference: docs/GOOGLE_ADS.md.
 *
 * Everything here is off until all three public ids are set when the site is built, and it stays off
 * in a browser that sends the Global Privacy Control signal (the Privacy Policy promises that).
 */

/** What a free account or a $0 trial start is worth to Google Ads bidding, in cents. */
export const SIGNUP_VALUE_CENTS = 1500;

// ---------------------------------------------------------------------------
// Click ids
// ---------------------------------------------------------------------------

/** In the order Google prefers them. An offline upload accepts exactly one. */
export const CLICK_ID_NAMES = ["gclid", "gbraid", "wbraid"] as const;
export type ClickIdName = (typeof CLICK_ID_NAMES)[number];

/** The Google ad click that brought a visitor here. */
export interface AdClick {
  gclid?: string;
  gbraid?: string;
  wbraid?: string;
  /** When the click landed (ISO). Unknown for a click read back from a Stripe checkout. */
  clickedAt?: string;
}

export const AD_CLICK_STORAGE_KEY = "ypn_ad_click";
export const AD_CLICK_MAX_AGE_SECONDS = 90 * 24 * 60 * 60;
/** Stripe's client_reference_id takes 200 characters; the ZIP code and name in front use up to 13. */
const CLICK_ID = /^[A-Za-z0-9_-]{6,187}$/;

/** The click ids in a landing page's query string, or null when there are none. */
export function adClickFromParams(params: URLSearchParams, now: Date = new Date()): AdClick | null {
  const click: AdClick = {};
  for (const name of CLICK_ID_NAMES) {
    const value = params.get(name)?.trim();
    if (value && CLICK_ID.test(value)) click[name] = value;
  }
  return Object.keys(click).length > 0 ? { ...click, clickedAt: now.toISOString() } : null;
}

export function serializeAdClick(click: AdClick): string {
  const params = new URLSearchParams();
  for (const name of CLICK_ID_NAMES) if (click[name]) params.set(name, click[name]);
  if (click.clickedAt) params.set("t", String(Date.parse(click.clickedAt)));
  return params.toString();
}

/** Reads a stored click back; null when it is malformed or older than 90 days. */
export function parseAdClick(raw: string | null | undefined, now: Date = new Date()): AdClick | null {
  if (!raw || raw.length > 800) return null;
  const params = new URLSearchParams(raw);
  const time = Number(params.get("t"));
  const age = now.getTime() - time;
  if (!Number.isFinite(time) || time <= 0 || age > AD_CLICK_MAX_AGE_SECONDS * 1000 || age < -60_000) return null;
  return adClickFromParams(params, new Date(time));
}

// ---------------------------------------------------------------------------
// Carrying the click through a Stripe Payment Link
// ---------------------------------------------------------------------------

/**
 * Checkout runs on fixed Stripe Payment Links, which take no metadata per visitor. The one value a
 * link does carry is client_reference_id, already used for the chosen ZIP code, so an ad click rides
 * behind it: "93618_gclid_Cj0KCQ...". With no ZIP code it is "00000_gclid_...": five digits always
 * come first, so code that only reads a ZIP code from this value still gets the right one, or one
 * that does not exist, and never digits out of the click id.
 */
const NO_ZIP = "00000";
const REFERENCE = /^(\d{5})_(gclid|gbraid|wbraid)_([A-Za-z0-9_-]{6,187})$/;

/** Splits client_reference_id into the ZIP code and the ad click. A value without a click passes through as it is. */
export function parseCheckoutReference(raw: string | null | undefined): { zip?: string; click?: AdClick } {
  if (!raw) return {};
  const match = REFERENCE.exec(raw);
  if (!match) return { zip: raw };
  const [, zip, name, value] = match;
  return { ...(zip === NO_ZIP ? {} : { zip }), click: { [name as ClickIdName]: value } };
}

/** Adds the ad click to a Stripe Payment Link. Any other link, or an unexpected reference, is returned unchanged. */
export function withAdClick(href: string, click: AdClick | null): string {
  const name = CLICK_ID_NAMES.find((key) => click?.[key]);
  if (!click || !name) return href;
  let url: URL;
  try {
    url = new URL(href);
  } catch {
    return href;
  }
  if (url.protocol !== "https:" || url.hostname !== "buy.stripe.com") return href;
  const reference = url.searchParams.get("client_reference_id");
  if (reference && !/^\d{5}$/.test(reference)) return href;
  url.searchParams.set("client_reference_id", `${reference ?? NO_ZIP}_${name}_${click[name]}`);
  return url.toString();
}

// ---------------------------------------------------------------------------
// Browser
// ---------------------------------------------------------------------------

/** A conversion the server has confirmed, ready for the browser to send. */
export interface ConfirmedConversion {
  kind: "signup" | "purchase";
  /** Google Ads counts one conversion per transaction id. */
  transactionId: string;
  value: number;
  currency: string;
  /** SHA-256 of the normalized email, for enhanced conversions. */
  emailSha256?: string;
}

function privacySignalOn(): boolean {
  return (navigator as Navigator & { globalPrivacyControl?: boolean }).globalPrivacyControl === true;
}

/** The config when Google Ads may run in this browser, else null. */
export function browserGoogleAds(): GoogleAdsConfig | null {
  return typeof window !== "undefined" && !privacySignalOn() ? googleAdsConfig() : null;
}

/**
 * Same rule as Microsoft Clarity: public marketing pages only. Signed-in screens and the
 * borrower-facing loan officer pages (/lo/...) show borrower data and are never reported. The sign-in
 * page itself is included, because an ad can land there; /login/verify is not (its address holds a token).
 */
export function shouldTrackWithGoogleAds(pathname: string | null | undefined): boolean {
  return Boolean(pathname) && (pathname === "/login" || landingPageType(pathname!) !== null);
}

/**
 * Where an ad click in the address is remembered: the pages above, plus the signed-in screens an emailed
 * sign-in link opens. Never on borrower pages or embeds, whose visitors are not our customers.
 */
export function shouldKeepAdClick(pathname: string | null | undefined): boolean {
  return Boolean(pathname) && !/^\/(?:lo|open-house|embed)(?:\/|$)/.test(pathname!);
}

/** Keeps the newest ad click for 90 days: a first-party cookie, with localStorage as the fallback. */
export function captureAdClick(): void {
  if (!browserGoogleAds()) return;
  const click = adClickFromParams(new URLSearchParams(window.location.search));
  if (!click) return;
  const value = serializeAdClick(click);
  const secure = window.location.protocol === "https:" ? "; Secure" : "";
  document.cookie = `${AD_CLICK_STORAGE_KEY}=${encodeURIComponent(value)}; Max-Age=${AD_CLICK_MAX_AGE_SECONDS}; Path=/; SameSite=Lax${secure}`;
  try {
    window.localStorage.setItem(AD_CLICK_STORAGE_KEY, value);
  } catch {
    /** private browsing: the cookie is enough */
  }
}

export function readAdClick(): AdClick | null {
  if (!browserGoogleAds()) return null;
  const prefix = `${AD_CLICK_STORAGE_KEY}=`;
  const cookie = document.cookie.split("; ").find((part) => part.startsWith(prefix));
  try {
    const stored = cookie ? decodeURIComponent(cookie.slice(prefix.length)) : window.localStorage.getItem(AD_CLICK_STORAGE_KEY);
    return parseAdClick(stored);
  } catch {
    return null;
  }
}

type Gtag = NonNullable<Window["gtag"]>;

/** The page's gtag() queue, made here if the Analytics snippet has not run yet. The library replays it on load. */
function gtagQueue(): Gtag {
  if (!window.gtag) {
    const layer = (window.dataLayer = window.dataLayer ?? []);
    window.gtag = function gtag() {
      // The Google library only reads real `arguments` objects from this queue, not arrays.
      // eslint-disable-next-line prefer-rest-params
      layer.push(arguments);
    };
    window.gtag("js", new Date());
  }
  return window.gtag;
}

let configured = false;

/**
 * Tells the shared Google tag about the Google Ads account, once per page view. Kept in its own
 * group so the site's Analytics events do not go to Google Ads, and with ad personalization off:
 * the clicks are used to measure ads, not to build audiences.
 */
export function configureGoogleAds(pageView?: { pathname: string }): void {
  const config = browserGoogleAds();
  if (!config || (configured && !pageView)) return;
  gtagQueue()("config", config.id, {
    groups: "google_ads",
    allow_ad_personalization_signals: false,
    // The first page view reports the address as it is, so Google can read its click id from it.
    ...(configured && pageView ? { page_location: `${window.location.origin}${pageView.pathname}` } : {}),
  });
  configured = true;
}

const SENT_PREFIX = "ypn-ads-sent:";
const queuedHere = new Set<string>();

function alreadySent(transactionId: string): boolean {
  if (queuedHere.has(transactionId)) return true;
  try {
    return window.localStorage.getItem(SENT_PREFIX + transactionId) === "1";
  } catch {
    return false;
  }
}

/**
 * Sends one confirmed conversion. A reload sends nothing (localStorage), and Google drops a repeat of
 * the same transaction id. It is marked sent only when Google's library says so: a visitor who leaves
 * before that gets another chance on the next load. Returns false when there was nothing to send.
 */
export function sendConversion(conversion: ConfirmedConversion, onSent?: () => void): boolean {
  const config = browserGoogleAds();
  if (!config || alreadySent(conversion.transactionId)) return false;
  queuedHere.add(conversion.transactionId);
  configureGoogleAds();
  const gtag = gtagQueue();
  if (conversion.emailSha256) gtag("set", "user_data", { sha256_email_address: conversion.emailSha256 });
  const label = conversion.kind === "purchase" ? config.purchaseLabel : config.signupLabel;
  let done = false;
  gtag("event", "conversion", {
    send_to: `${config.id}/${label}`,
    value: conversion.value,
    currency: conversion.currency,
    transaction_id: conversion.transactionId,
    event_callback: () => {
      if (done) return;
      done = true;
      try {
        window.localStorage.setItem(SENT_PREFIX + conversion.transactionId, "1");
      } catch {
        /** private browsing: Google's transaction id check still applies */
      }
      onSent?.();
    },
  });
  return true;
}

/** Which conversion to ask the server about: a finished checkout, or the signed-in loan officer's new account. */
export type ConversionRequest = { type: "checkout"; sessionId: string } | { type: "signup" };

async function askServer(body: Record<string, unknown>): Promise<{ status?: string; conversion?: ConfirmedConversion } | null> {
  try {
    const response = await fetch("/api/google-ads/conversion", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
      keepalive: true,
    });
    return response.ok ? await response.json() : null;
  } catch {
    return null;
  }
}

/** Waits for the server to confirm the conversion (Stripe's webhook can land after the buyer does), then sends it. */
export async function reportConversion(request: ConversionRequest, options: { tries?: number; waitMs?: number; onSent?: () => void } = {}): Promise<boolean> {
  if (!browserGoogleAds()) return false;
  const tries = options.tries ?? 6;
  for (let attempt = 0; attempt < tries; attempt += 1) {
    if (attempt > 0) await new Promise((resolve) => setTimeout(resolve, options.waitMs ?? 1500));
    const answer = await askServer({ ...request });
    if (answer?.status === "ready" && answer.conversion) {
      return sendConversion(answer.conversion, () => {
        void askServer({ ...request, sent: true });
        options.onSent?.();
      });
    }
    if (answer?.status === "none") return false;
  }
  return false;
}
