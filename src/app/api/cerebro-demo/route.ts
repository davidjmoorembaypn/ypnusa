import { NextResponse } from "next/server";
import { DEMO_MAX_TURNS, runBorrowerDemo } from "@/lib/ai/borrower-demo";
import { isRecord, jsonError, logApiError, parseJsonBodyLimited } from "@/lib/http";
import { enforceRateLimit } from "@/lib/rate-limit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Ten short messages fit many times over; anything larger is not a demo conversation. */
const MAX_BODY_BYTES = 64 * 1024;
const NO_STORE = { headers: { "Cache-Control": "no-store" } };

const REASON_MESSAGE: Record<string, { status: number; message: string }> = {
  invalid: { status: 400, message: "That message couldn't be sent. Try a shorter question." },
  too_many_turns: { status: 400, message: "That's the end of this conversation. Start a new one to try another borrower." },
  daily_cap: { status: 429, message: "The live demo is busy today. Tap one of the sample borrowers to see how it works." },
  unavailable: { status: 503, message: "The live demo isn't answering right now. Tap one of the sample borrowers to see how it works." },
};

/** "Try Cerebro live" on the homepage (src/lib/ai/borrower-demo.ts). Stores nothing. */
export async function POST(request: Request) {
  // About three full demos (DEMO_MAX_TURNS borrower messages each) per visitor per hour.
  const hourly = enforceRateLimit(request, {
    scope: "cerebro-demo-hour",
    limit: DEMO_MAX_TURNS * 3,
    windowMs: 60 * 60_000,
    message: "That's the live demo for this hour. Check your ZIP code above to see what Cerebro can do for you.",
  });
  if (hourly) return hourly;

  try {
    const parsed = await parseJsonBodyLimited(request, MAX_BODY_BYTES);
    if (!parsed.ok && parsed.code === "BODY_TOO_LARGE") return jsonError("That message is too long for the demo.", 413, "BODY_TOO_LARGE");
    if (!parsed.ok || !isRecord(parsed.data)) {
      return jsonError("Request body must be a JSON object.", 400, "INVALID_BODY");
    }
    const result = await runBorrowerDemo(parsed.data.messages);
    if (!result.ok) {
      const { status, message } = REASON_MESSAGE[result.reason];
      return jsonError(message, status, result.reason.toUpperCase());
    }
    // The drafted text is sent every time (empty when there is none that passed the checks), so
    // the page never keeps showing a draft from an earlier message.
    return NextResponse.json({ ok: true, reply: result.reply, handoff: result.handoff, followUp: result.followUp ?? "", turnsLeft: result.turnsLeft }, NO_STORE);
  } catch (error) {
    logApiError("cerebro-demo", error);
    return jsonError("The live demo isn't answering right now.", 500, "DEMO_FAILED");
  }
}
