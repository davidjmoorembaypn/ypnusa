import { revalidatePath } from "next/cache";
import { getSession } from "@/lib/auth";
import { isRecord, jsonError, jsonOk, logApiError, parseJsonBodyLimited } from "@/lib/http";
import { officerPagePath, publicOfficerPageForUser } from "@/lib/officer-profile";
import { rateLimit } from "@/lib/rate-limit";
import { parseZipPageSettings, saveZipPageSettings } from "@/lib/zip-page-settings";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** POST { reviewsUrl?, mapEmbed?, ownProfile?, paymentEstimate?, hideFromAlerts? }: the signed-in officer's page settings. The account always comes from the session. */
export async function POST(request: Request) {
  const session = await getSession();
  if (!session) return jsonError("Sign in first.", 401, "UNAUTHENTICATED");
  const limited = rateLimit(`zip-page:${session.sub}`, 20, 60_000);
  if (!limited.ok) return jsonError("Too many tries. Wait a moment and try again.", 429, "RATE_LIMITED", { headers: { "Retry-After": String(limited.retryAfter) } });
  const body = await parseJsonBodyLimited(request, 10_000);
  if (!body.ok || !isRecord(body.data)) return jsonError("Check the form and try again.", 400, "INVALID");
  const parsed = parseZipPageSettings(body.data);
  if (!parsed.ok) return jsonError(parsed.error, 400, "INVALID");
  try {
    saveZipPageSettings(session.sub, session.email ?? "", parsed.value);
    const page = publicOfficerPageForUser(session.sub);
    // Their pages show the change at once instead of at the next hourly refresh.
    if (page) {
      revalidatePath(officerPagePath(page.slug));
      for (const zip of page.zips) {
        revalidatePath(`/zip/${zip}`);
        revalidatePath(`/es/zip/${zip}`);
      }
    }
    return jsonOk({});
  } catch (cause) {
    logApiError("/api/zip-page POST", cause);
    return jsonError("That didn't save. Please try again.", 503, "NOT_SAVED");
  }
}
