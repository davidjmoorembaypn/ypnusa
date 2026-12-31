import { getSession } from "@/lib/auth";
import { officerForEmail } from "@/lib/cerebro-queue";
import { isPaidEntitlement, resolveEntitlement } from "@/lib/entitlements";
import { isRecord, jsonError, jsonOk, logApiError, parseJsonBodyLimited } from "@/lib/http";
import { draftLetter, issueLetter } from "@/lib/prequal-letter";
import { rateLimit } from "@/lib/rate-limit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * POST { step: "draft" | "issue", leadId, terms, text?, reviewed?, draftedAt? }: the signed-in loan officer's
 * prequalification letter for one of their own borrowers. Drafting saves nothing. Issuing records
 * the officer's final wording. Neither sends anything to the borrower.
 */
export async function POST(request: Request) {
  const session = await getSession();
  if (!session) return jsonError("Sign in first.", 401, "UNAUTHENTICATED");
  const limited = rateLimit(`prequal-letters:${session.sub}`, 30, 60_000);
  if (!limited.ok) return jsonError("Too many tries. Wait a moment and try again.", 429, "RATE_LIMITED", { headers: { "Retry-After": String(limited.retryAfter) } });
  if (session.role !== "admin" && !isPaidEntitlement(resolveEntitlement(session))) return jsonError("Prequalification letters are part of the paid plans.", 403, "UPGRADE_REQUIRED");
  const officer = officerForEmail(session.email);
  if (!officer) return jsonError("Finish your loan officer profile first.", 409, "NO_PROFILE");
  const body = await parseJsonBodyLimited(request, 20_000);
  if (!body.ok || !isRecord(body.data) || typeof body.data.leadId !== "string") return jsonError("Check the form and try again.", 400, "INVALID");
  const { step, leadId, terms, text, reviewed, draftedAt } = body.data;
  try {
    if (step === "draft") {
      const draft = draftLetter(officer, leadId, terms);
      return draft.ok ? jsonOk({ text: draft.text, draftedAt: draft.draftedAt }) : jsonError(draft.problems.join(" "), draft.status, "NOT_DRAFTED");
    }
    if (step === "issue") {
      const issued = issueLetter({ officer, leadId, terms, text, reviewed, draftedAt });
      return issued.ok ? jsonOk({ id: issued.id }) : jsonError(issued.problems.join(" "), issued.status, "NOT_ISSUED");
    }
    return jsonError("Check the form and try again.", 400, "INVALID");
  } catch (cause) {
    logApiError("/api/prequal-letters POST", cause);
    return jsonError("That didn't save. Please try again.", 503, "NOT_SAVED");
  }
}
