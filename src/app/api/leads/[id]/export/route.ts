import { getSession } from "@/lib/auth";
import { parseDraftLoan, type DraftLoan } from "@/lib/handoff/draft-loan";
import { exportLead, type LeadExportFormat } from "@/lib/handoff/lead-export";
import { isRecord, jsonError, logApiError, parseJsonBodyLimited } from "@/lib/http";
import { requireFeatureOrError } from "@/lib/plan-features";
import { rateLimit } from "@/lib/rate-limit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Props = { params: Promise<{ id: string }> };

/** One of the signed-in officer's own leads as a file. The officer comes from the session. Another officer's lead reads as not found. */
async function sendFile({ params }: Props, read: () => Promise<{ format: LeadExportFormat; draft?: DraftLoan } | Response>): Promise<Response> {
  const session = await getSession();
  if (!session) return jsonError("Sign in to export a lead.", 401, "UNAUTHENTICATED");
  // The same paid feature as sending leads to a CRM.
  const upgrade = requireFeatureOrError(session, "calendar_and_crm");
  if (upgrade) return upgrade;
  const limited = rateLimit(`lead-export:${session.sub}`, 60, 60_000);
  if (!limited.ok) return jsonError("Too many exports at once. Wait a moment and try again.", 429, "RATE_LIMITED");
  try {
    const asked = await read();
    if (asked instanceof Response) return asked;
    const { id } = await params;
    const file = exportLead({ userId: session.sub, email: session.email, isAdmin: session.role === "admin" }, id, asked.format, new Date(), asked.draft);
    if (!file) return jsonError("That borrower isn't in your list.", 404, "NOT_FOUND");
    return new Response(file.body, {
      headers: {
        "Content-Type": file.contentType,
        "Content-Disposition": `attachment; filename="${file.filename}"`,
        "Cache-Control": "no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (error) {
    logApiError("/api/leads/[id]/export", error);
    return jsonError("Couldn't make that file. Try again.", 500, "EXPORT_FAILED");
  }
}

/** GET /api/leads/{id}/export?format=json|mismo: only what the borrower said. */
export async function GET(request: Request, props: Props) {
  return sendFile(props, async () => {
    const format = new URL(request.url).searchParams.get("format") ?? "json";
    return format === "json" || format === "mismo" ? { format } : jsonError("Pick json or mismo.", 400, "INVALID_FORMAT");
  });
}

/** POST { firstName, lastName, street, city, homeValueUsd, loanAmountUsd }: a draft MISMO 3.4 loan file. What the officer typed is not saved. */
export async function POST(request: Request, props: Props) {
  return sendFile(props, async () => {
    const body = await parseJsonBodyLimited(request, 4_000);
    if (!body.ok || !isRecord(body.data)) return jsonError("Please try again.", 400, "INVALID");
    const parsed = parseDraftLoan(body.data);
    return parsed.ok ? { format: "mismo", draft: parsed.draft } : jsonError(parsed.error, 400, "INVALID");
  });
}
