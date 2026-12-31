import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { isRecord, jsonError, jsonOk, logApiError, parseJsonBody } from "@/lib/http";
import {
  listingDetailsForUser,
  normalizeDoneIds,
  readLocalListings,
  saveLocalListings,
  validateListingsAddress,
} from "@/lib/local-listings";
import { buildListingPacks, packFactsForUser } from "@/lib/listing-packs";
import { rateLimit } from "@/lib/rate-limit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Cerebro's filled-in answers for every site, or null until the profile has a name, NMLS ID and phone. */
function packsFor(userId: string, listings: ReturnType<typeof readLocalListings>) {
  const facts = packFactsForUser(userId, listings);
  return facts ? buildListingPacks(facts, listings?.done ?? []) : null;
}

/** The signed-in loan officer's free listings checklist: their listing address and which sites are done. */
export async function GET() {
  const session = await getSession();
  if (!session) return jsonError("Authentication required.", 401, "UNAUTHORIZED");
  const listings = readLocalListings(session.sub);
  return jsonOk({ listings, details: listingDetailsForUser(session.sub, listings), packs: packsFor(session.sub, listings) });
}

/**
 * Saves the checklist. Body: { address?, hideAddress?, done?, waiting? }. Each part is optional and
 * only the parts sent are changed. Nothing is sent to any directory.
 */
export async function POST(request: Request) {
  const session = await getSession();
  if (!session) return jsonError("Authentication required.", 401, "UNAUTHORIZED");

  const limited = rateLimit(`local-listings:${session.sub}`, 60, 60_000);
  if (!limited.ok) {
    return jsonError("Too many requests. Please wait a moment and try again.", 429, "RATE_LIMITED", {
      headers: { "Retry-After": String(limited.retryAfter) },
    });
  }

  try {
    const parsed = await parseJsonBody(request);
    if (!parsed.ok || !isRecord(parsed.data)) return jsonError("Invalid listings data.", 400, "INVALID_BODY");
    const body = parsed.data;

    const update: Parameters<typeof saveLocalListings>[1] = {};
    if ("address" in body) {
      if (!isRecord(body.address)) return jsonError("Invalid address.", 400, "INVALID_ADDRESS");
      const checked = validateListingsAddress(body.address);
      if (!checked.ok) {
        return NextResponse.json(
          { ok: false, error: checked.error, code: "INVALID_ADDRESS", field: checked.field },
          { status: 400 },
        );
      }
      update.address = checked.address;
    }
    if ("hideAddress" in body) {
      if (typeof body.hideAddress !== "boolean") return jsonError("Invalid address setting.", 400, "INVALID_BODY");
      update.hideAddress = body.hideAddress;
    }
    if ("done" in body) {
      if (!Array.isArray(body.done)) return jsonError("Invalid checklist.", 400, "INVALID_BODY");
      update.done = normalizeDoneIds(body.done);
    }
    if ("waiting" in body) {
      if (!Array.isArray(body.waiting)) return jsonError("Invalid checklist.", 400, "INVALID_BODY");
      update.waiting = normalizeDoneIds(body.waiting);
    }
    if (!Object.keys(update).length) {
      return jsonError("Nothing to save.", 400, "INVALID_BODY");
    }

    const listings = saveLocalListings(session.sub, update);
    return jsonOk({ listings, details: listingDetailsForUser(session.sub, listings), packs: packsFor(session.sub, listings) });
  } catch (error) {
    logApiError("local-listings", error);
    return jsonError("We couldn't save that. Please try again.", 500, "SAVE_FAILED");
  }
}
