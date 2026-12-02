import { NextResponse } from "next/server";
import { runBorrowerDemo } from "@/lib/ai/borrower-demo";
import { isRecord, jsonError, logApiError, parseJsonBody } from "@/lib/http";
import { enforceRateLimit } from "@/lib/rate-limit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const REASON_MESSAGE: Record<string, { status: number; message: string }> = {
  invalid: { status: 400, message: "That message couldn't be sent. Try a shorter question." },
  too_many_turns: { status: 400, message: "That's the end of the live demo." },
  daily_cap: { status: 429, message: "The live demo is busy today. The sample conversations above show the same thing." },
  unavailable: { status: 503, message: "The live demo isn't answering right now. The sample conversations above show the same thing." },
};

/** "Try Cerebro live" on the homepage (src/lib/ai/borrower-demo.ts). Stores nothing. */
export async function POST(request: Request) {
  const burst = enforceRateLimit(request, {
    scope: "cerebro-demo-burst",
    limit: 6,
    windowMs: 10 * 60_000,
    message: "That's a lot of demo messages. Try again in a few minutes.",
  });
  if (burst) return burst;
  const daily = enforceRateLimit(request, {
    scope: "cerebro-demo-day",
    limit: 15,
    windowMs: 24 * 60 * 60_000,
    message: "You've reached today's live demo limit. Check your ZIP code to see what Cerebro can do for you.",
  });
  if (daily) return daily;

  try {
    const parsed = await parseJsonBody(request);
    if (!parsed.ok || !isRecord(parsed.data)) {
      return jsonError("Request body must be a JSON object.", 400, "INVALID_BODY");
    }
    const result = await runBorrowerDemo(parsed.data.messages);
    if (!result.ok) {
      const { status, message } = REASON_MESSAGE[result.reason];
      return jsonError(message, status, result.reason.toUpperCase());
    }
    return NextResponse.json({ ok: true, reply: result.reply, handoff: result.handoff, turnsLeft: result.turnsLeft });
  } catch (error) {
    logApiError("cerebro-demo", error);
    return jsonError("The live demo isn't answering right now.", 500, "DEMO_FAILED");
  }
}
