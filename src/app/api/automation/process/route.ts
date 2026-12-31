import { runScheduledAutomation } from "@/lib/automation-run";
import { runExclusively, scheduledEmailsStopped } from "@/lib/email-schedule";
import { jsonError, jsonOk, logApiError, requireSecret } from "@/lib/http";
import { enforceRateLimit } from "@/lib/rate-limit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    const unauthorized = requireSecret(request);
    if (unauthorized) return unauthorized;

    const limited = enforceRateLimit(request, {
      scope: "automation",
      limit: 10,
      message: "Too many automation runs — please slow down and try again shortly.",
    });
    if (limited) return limited;

    if (scheduledEmailsStopped()) return jsonOk({ skipped: "Scheduled emails are switched off (YPN_EMAIL_SCHEDULE=off)." });
    // The site also runs this by itself every 5 minutes (src/lib/email-schedule.ts); two runs never overlap.
    const run = await runExclusively(runScheduledAutomation);
    return jsonOk(run.ran ? run.value : { skipped: "A scheduled run is already under way." });
  } catch (error) {
    logApiError("/api/automation/process", error);
    return jsonError("Automation processing failed.", 500, "AUTOMATION_PROCESS_FAILED");
  }
}
