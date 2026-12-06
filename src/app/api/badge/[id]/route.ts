import { recordBadgeSeen } from "@/lib/db";
import { badgeHostFromReferer, badgeSvg } from "@/lib/marketing-kit";
import { rateLimit, clientKey } from "@/lib/rate-limit";
import { readLastWebsiteCheck } from "@/lib/website-seo/officer";
import { findOnboardingByShortId, publicOfficerPageFor, shortIdFromSlug } from "@/lib/officer-profile";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const HEADERS = {
  "Content-Type": "image/svg+xml; charset=utf-8",
  // Short cache: a new ZIP code or name shows up within the hour, and the Referer check
  // still sees a request now and then from each website.
  "Cache-Control": "public, max-age=3600",
  "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'; sandbox",
  "X-Content-Type-Options": "nosniff",
  "Cross-Origin-Resource-Policy": "cross-origin",
};

/**
 * The "Powered by YPN USA" badge image for a loan officer's own website, addressed by their
 * short id. Shows their name, NMLS ID and locked ZIP code. An unknown id gets the plain
 * Cerebro badge, never an error, so a pasted snippet never shows a broken image.
 *
 * When the request comes from an outside website, that website is noted on the officer's
 * marketing kit (once a day at most): it's how the dashboard knows the badge is up.
 */
function bareHost(host: string): string {
  return host.toLowerCase().replace(/^www\./, "");
}

/** The host of the website the officer last checked themselves, if any: their own site, in their words. */
function officerWebsiteHost(userId: string): string | null {
  const url = readLastWebsiteCheck(userId)?.url;
  if (!url) return null;
  try {
    return bareHost(new URL(/^https?:\/\//i.test(url) ? url : `https://${url}`).hostname);
  } catch {
    return null;
  }
}

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const shortId = shortIdFromSlug(id);
  const record = shortId ? findOnboardingByShortId(shortId) : null;
  const profile = record?.officerProfile ?? null;
  const page = publicOfficerPageFor(record);

  if (record) {
    const host = badgeHostFromReferer(request.headers.get("referer"));
    // A Referer header is whatever the caller sends. When the officer has told us their website,
    // only that site counts as a sighting; otherwise the first one is kept, at a bounded rate.
    const ownSite = host ? officerWebsiteHost(record.userId) : null;
    const accepted = host !== null && (ownSite === null || bareHost(host) === ownSite);
    if (host && accepted && rateLimit(`badge-seen:${clientKey(request)}`, 10, 60 * 60_000).ok) {
      try {
        recordBadgeSeen(record.userId, host, new Date(), { replace: ownSite !== null });
      } catch (error) {
        console.error("[badge] Unable to record badge sighting", error);
      }
    }
  }

  return new Response(badgeSvg({ profile, zip: page?.zips[0] }), { status: 200, headers: HEADERS });
}
