import { NextResponse } from "next/server";
import { clientKey, enforceRateLimit, rateLimit } from "@/lib/rate-limit";
import { getSession } from "@/lib/auth";
import { generateMarketingTool, marketingToolDisclosureSection, parseMarketingToolInput } from "@/lib/marketing-tools";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const limited = enforceRateLimit(request, {
    scope: "marketing-tools",
    limit: 8,
    windowMs: 60_000,
    message: "Too many generations. Please wait a minute and try again.",
  });
  if (limited) return limited;

  // Each call is a paid model generation, so the per-minute limit above is not enough on its
  // own: a signed-in officer gets an hourly allowance on their account, a visitor a smaller one
  // on their network address, and everyone together shares one ceiling.
  const session = await getSession().catch(() => null);
  const hourly = session
    ? rateLimit(`marketing-tools-user:${session.sub}`, 30, 60 * 60_000)
    : rateLimit(`marketing-tools-visitor:${clientKey(request)}`, 6, 60 * 60_000);
  if (!hourly.ok) {
    return NextResponse.json(
      {
        ok: false,
        error: session
          ? "That's a lot of generations for one hour. Please try again shortly."
          : "You've used this hour's free generations. Sign in for more, or try again in an hour.",
      },
      { status: 429, headers: { "Retry-After": String(hourly.retryAfter) } },
    );
  }
  const overall = rateLimit("marketing-tools:all", 200, 60 * 60_000);
  if (!overall.ok) {
    return NextResponse.json(
      { ok: false, error: "This tool is busy right now. Please try again in a little while." },
      { status: 429, headers: { "Retry-After": String(overall.retryAfter) } },
    );
  }

  try {
    const input = parseMarketingToolInput(await request.json());
    const generated = await generateMarketingTool(input);
    const disclosures = marketingToolDisclosureSection(input, session?.email);
    const output = disclosures ? `${generated.trimEnd()}\n\n${disclosures}` : generated;
    return NextResponse.json({ ok: true, tool: input.tool, output });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unable to generate right now.";
    if (message === "AI_PROVIDER_NOT_CONFIGURED") {
      return NextResponse.json({ ok: false, error: "AI generation is temporarily unavailable." }, { status: 503 });
    }
    return NextResponse.json({ ok: false, error: message }, { status: 400 });
  }
}
