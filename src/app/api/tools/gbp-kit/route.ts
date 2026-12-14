import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { generateGbpKit, parseGbpKitInput } from "@/lib/gbp-kit";
import { enforceRateLimit, rateLimit, rateLimitHasRoom } from "@/lib/rate-limit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Google Business Profile kit drafts for a signed-in loan officer (/dashboard/google-profile).
 * Body: { kind, businessName, market, ... }. Returns a draft to copy; nothing is sent to Google
 * and a pasted review is not stored.
 */
export async function POST(request: Request) {
  const session = await getSession().catch(() => null);
  if (!session) return NextResponse.json({ ok: false, error: "Sign in to use this tool." }, { status: 401 });

  const limited = enforceRateLimit(request, {
    scope: "gbp-kit",
    limit: 8,
    windowMs: 60_000,
    message: "Too many drafts at once. Please wait a minute and try again.",
  });
  if (limited) return limited;

  // Each draft is a paid model call: an hourly allowance per account, and one shared ceiling.
  const ownKey = `gbp-kit-user:${session.sub}`;
  const own = rateLimitHasRoom(ownKey, 40);
  const overall = rateLimitHasRoom("gbp-kit:all", 300);
  if (!own.ok || !overall.ok) {
    return NextResponse.json(
      { ok: false, error: "That's a lot of drafts for one hour. Please try again shortly." },
      { status: 429, headers: { "Retry-After": String(Math.max(own.retryAfter, overall.retryAfter)) } },
    );
  }
  rateLimit(ownKey, 40, 60 * 60_000);
  rateLimit("gbp-kit:all", 300, 60 * 60_000);

  try {
    const input = parseGbpKitInput(await request.json());
    return NextResponse.json({ ok: true, ...(await generateGbpKit(input)) });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unable to write a draft right now.";
    if (message === "AI_PROVIDER_NOT_CONFIGURED") {
      return NextResponse.json({ ok: false, error: "Drafting is temporarily unavailable." }, { status: 503 });
    }
    return NextResponse.json({ ok: false, error: message }, { status: 400 });
  }
}
