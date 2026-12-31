import { draftOnboardingRecord } from "@/lib/agent-onboarding";
import { readDb, writeDb } from "@/lib/db";
import type { ZipPageSettings } from "@/lib/types";

/**
 * What a loan officer chooses to show on the ZIP code pages they hold and on their own page: their
 * Google reviews, and the monthly payment estimate.
 *
 * Google reviews are shown Google's own way, for two reasons. Google's Places API is a paid service
 * past a small free amount and its terms forbid keeping a copy of ratings or reviews, which a cached
 * page would do (developers.google.com/maps/documentation/places/web-service/policies, read Dec 31
 * 2026). And a rating someone types in can be wrong or out of date. So the officer gives us the link
 * to their profile and, if they like, the "Embed a map" code Google Maps gives every business: a free
 * card, served by Google, with the live star rating and review count. Nothing from it is stored here.
 *
 * With neither, the block does not exist. It never shows a placeholder, a sample or a made-up score.
 */

const REVIEW_HOSTS: ReadonlyArray<{ host: RegExp; path: RegExp }> = [
  // The short links from "Ask for reviews" and "Share".
  { host: /^g\.page$/, path: /^\/(?:r\/)?[\w-]{3,}/ },
  { host: /^maps\.app\.goo\.gl$/, path: /^\/\w{5,}/ },
  { host: /^share\.google$/, path: /^\/\w{5,}/ },
  { host: /^goo\.gl$/, path: /^\/maps\/\w{5,}/ },
  // The full addresses.
  { host: /^(?:www\.)?google\.com$/, path: /^\/maps\/(?:place\/|@|\?cid=)|^\/maps\?/ },
  { host: /^maps\.google\.com$/, path: /^\/(?:maps)?\?(?:.*&)?cid=\d+/ },
  { host: /^search\.google\.com$/, path: /^\/local\/(?:reviews|writereview)\?placeid=[\w-]{10,}/ },
];

function httpsUrl(value: string): URL | null {
  try {
    const url = new URL(/^https?:\/\//i.test(value) ? value : `https://${value}`);
    if (url.username || url.password || url.port) return null;
    url.protocol = "https:";
    return url;
  } catch {
    return null;
  }
}

/** A link to a business on Google, or null for anything else. */
export function cleanReviewsLink(value: unknown): string | null {
  if (typeof value !== "string" || !value.trim() || value.length > 2_000 || /\s/.test(value.trim())) return null;
  const url = httpsUrl(value.trim());
  if (!url) return null;
  const rest = `${url.pathname}${url.search}`;
  return REVIEW_HOSTS.some(({ host, path }) => host.test(url.hostname) && path.test(rest)) ? url.toString() : null;
}

/** The address inside Google's "Embed a map" code (or the address alone). Only Google's own embed page, nothing else from the code. */
export function cleanMapEmbed(value: unknown): string | null {
  if (typeof value !== "string" || !value.trim() || value.length > 5_000) return null;
  const src = /src\s*=\s*["']([^"']+)["']/i.exec(value)?.[1] ?? value.trim();
  const url = httpsUrl(src.replace(/&amp;/g, "&"));
  if (!url || url.hostname !== "www.google.com" || url.pathname !== "/maps/embed") return null;
  const pb = url.searchParams.get("pb");
  // "!1m18!1m12…": Google's own packed format. A place, unlike a bare area, has a "!2s<name>" part.
  if (!pb || !/^!1m\d+!/.test(pb) || pb.length > 3_000) return null;
  return `https://www.google.com/maps/embed?pb=${encodeURIComponent(pb)}`;
}

export type ZipPageField = "reviewsUrl" | "mapEmbed" | "ownProfile";
export type ZipPageInput = { ok: true; value: Omit<ZipPageSettings, "updatedAt"> } | { ok: false; field: ZipPageField; error: string };

export function parseZipPageSettings(input: Record<string, unknown>): ZipPageInput {
  const typed = (value: unknown) => typeof value === "string" && value.trim() !== "";
  const reviewsUrl = cleanReviewsLink(input.reviewsUrl);
  if (typed(input.reviewsUrl) && !reviewsUrl) {
    return { ok: false, field: "reviewsUrl", error: "That isn't a link to a business on Google. Open your profile in Google Maps, press Share and copy the link." };
  }
  const mapEmbedUrl = cleanMapEmbed(input.mapEmbed);
  if (typed(input.mapEmbed) && !mapEmbedUrl) {
    return { ok: false, field: "mapEmbed", error: "That isn't Google's map code. In Google Maps press Share, then Embed a map, then Copy HTML." };
  }
  if ((reviewsUrl || mapEmbedUrl) && input.ownProfile !== true) {
    return { ok: false, field: "ownProfile", error: "Tick the box to say this is your own Google profile." };
  }
  return { ok: true, value: { ...(reviewsUrl ? { reviewsUrl } : {}), ...(mapEmbedUrl ? { mapEmbedUrl } : {}), ...(input.paymentEstimate === true ? { paymentEstimate: true as const } : {}), ...(input.hideFromAlerts === true ? { hideFromAlerts: true as const } : {}) } };
}

export function zipPageSettings(userId: string): ZipPageSettings | undefined {
  return readDb().agentOnboarding.find((record) => record.userId === userId)?.zipPage;
}

export function saveZipPageSettings(userId: string, email: string, value: Omit<ZipPageSettings, "updatedAt">, now: Date = new Date()): void {
  const updatedAt = now.toISOString();
  writeDb((db) => {
    let record = db.agentOnboarding.find((item) => item.userId === userId);
    if (!record) {
      record = draftOnboardingRecord(userId, email, updatedAt);
      db.agentOnboarding.push(record);
    }
    record.zipPage = { ...value, updatedAt };
  });
}
