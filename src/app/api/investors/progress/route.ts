import { SEED_STATUS, TRACKER_UNAVAILABLE } from "@/content/investors";
import { jsonError, jsonOk } from "@/lib/http";
import { getInvestorProgress, PROGRESS_CACHE_SECONDS } from "@/lib/investor-progress";
import { enforceRateLimit } from "@/lib/rate-limit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** GET /api/investors/progress: the numbers in the /investors progress tracker. Read-only, totals only. */
export async function GET(request: Request) {
  const limited = enforceRateLimit(request, { scope: "investors-progress", limit: 60, message: "Too many requests. Please wait a minute and try again." });
  if (limited) return limited;
  const progress = getInvestorProgress();
  if (!progress) return jsonError(TRACKER_UNAVAILABLE, 503, "TRACKER_UNAVAILABLE", { headers: { "Cache-Control": "no-store" } });
  return jsonOk({ ...progress, seedAllocationStatus: SEED_STATUS }, { headers: { "Cache-Control": `public, max-age=${PROGRESS_CACHE_SECONDS}` } });
}
