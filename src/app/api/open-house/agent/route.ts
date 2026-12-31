import { NextResponse } from "next/server";
import { logApiError } from "@/lib/http";
import { agentFromLink, answerAsAgent } from "@/lib/partner-agents";

export const runtime = "nodejs";

/** One-click stop (RFC 8058): Gmail and Yahoo POST here from the List-Unsubscribe header. It can only stop, never sign up. */
export async function POST(request: Request) {
  const url = new URL(request.url);
  const agent = agentFromLink(url.searchParams.get("a"), url.searchParams.get("t"));
  if (!agent) return NextResponse.json({ ok: false }, { status: 400 });
  try {
    answerAsAgent(agent.id, "stop");
    return NextResponse.json({ ok: true });
  } catch (error) {
    logApiError("/api/open-house/agent", error);
    return NextResponse.json({ ok: false }, { status: 503, headers: { "Retry-After": "60" } });
  }
}
