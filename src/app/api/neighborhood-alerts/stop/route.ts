import { NextResponse } from "next/server";
import { logApiError } from "@/lib/http";
import { answerWatch, watchFromLink } from "@/lib/neighborhood-alerts";

export const runtime = "nodejs";

/** One-click stop (RFC 8058): Gmail and Yahoo POST here from the List-Unsubscribe header. It can only stop, never sign up. */
export async function POST(request: Request) {
  const url = new URL(request.url);
  const watch = watchFromLink(url.searchParams.get("w"), url.searchParams.get("t"));
  if (!watch) return NextResponse.json({ ok: false }, { status: 400 });
  try {
    answerWatch(watch.id, "stop");
    return NextResponse.json({ ok: true });
  } catch (error) {
    logApiError("/api/neighborhood-alerts/stop", error);
    return NextResponse.json({ ok: false }, { status: 503, headers: { "Retry-After": "60" } });
  }
}
