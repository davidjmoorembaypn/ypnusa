import { createHash, timingSafeEqual } from "node:crypto";
import { readDb } from "@/lib/db";
import { googleAdsConfig } from "@/lib/google-ads-config";

/**
 * The first payment after a trial, as a file Google Ads collects on a schedule (docs/GOOGLE_ADS.md).
 * The charge happens about 15 days after checkout with no browser open, so the Google tag cannot report it.
 *
 * Each row holds a click id, a time, an amount and Stripe's invoice id: no name, email or account.
 * Google drops a row it already has, so the same rows can be collected every day.
 */

/** The conversion action in Google Ads must have exactly this name. */
export const FIRST_PAYMENT_CONVERSION_NAME = "YPN first payment after trial";
export const UPLOAD_USERNAME = "google-ads";
/** Google refuses a conversion this long after its click, so older rows are no use. */
const MAX_AGE_MS = 90 * 24 * 60 * 60 * 1000;
const MIN_PASSWORD_LENGTH = 24;

/** The upload password, or null while the file is switched off. */
function uploadPassword(): string | null {
  const password = process.env.GOOGLE_ADS_UPLOAD_PASSWORD?.trim() ?? "";
  return googleAdsConfig() && password.length >= MIN_PASSWORD_LENGTH ? password : null;
}

export type UploadAccess = "off" | "denied" | "ok";

/** Checks the HTTP Basic sign-in Google Ads sends with each collection. */
export function uploadAccess(authorization: string | null): UploadAccess {
  const password = uploadPassword();
  if (!password) return "off";
  const encoded = /^Basic ([A-Za-z0-9+/=]{1,1000})$/i.exec(authorization ?? "")?.[1];
  if (!encoded) return "denied";
  const digest = (value: string) => createHash("sha256").update(value).digest();
  const given = digest(Buffer.from(encoded, "base64").toString("utf8"));
  return timingSafeEqual(given, digest(`${UPLOAD_USERNAME}:${password}`)) ? "ok" : "denied";
}

/** "2026-12-28 21:48:31+0000": one of the formats Google Ads lists, with the time zone spelled out. */
function googleTime(iso: string): string {
  return `${new Date(iso).toISOString().slice(0, 19).replace("T", " ")}+0000`;
}

/**
 * Only clicks with a gclid: Google documents that column alone for this kind of file, so a payment
 * whose click has just a gbraid or wbraid (some iPhone traffic) stays in our own records.
 */
export function firstPaymentsCsv(now = Date.now()): string {
  const rows = readDb()
    .adConversions.filter((item) => item.kind === "first_payment" && item.click?.gclid && now - Date.parse(item.recordedAt) <= MAX_AGE_MS)
    .map((item) =>
      [item.click!.gclid, FIRST_PAYMENT_CONVERSION_NAME, googleTime(item.recordedAt), (item.valueCents / 100).toFixed(2), item.currency, item.id].join(","),
    );
  return ["Google Click ID,Conversion Name,Conversion Time,Conversion Value,Conversion Currency,Order ID", ...rows].join("\r\n") + "\r\n";
}
