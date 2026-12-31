import { getSession } from "@/lib/auth";
import { isRecord, jsonError, jsonOk, logApiError, parseJsonBodyLimited } from "@/lib/http";
import { MAX_IMPORT_BYTES } from "@/lib/past-clients/import";
import { currentTextPermission, importPastClients, markPastClient, removePastClients, TEXT_NOTE, type PastClientMark } from "@/lib/past-clients/store";
import { requireFeatureOrError } from "@/lib/plan-features";
import { rateLimit } from "@/lib/rate-limit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** The signed-in loan officer's own past-client list. The account always comes from the session. Nothing here sends a message. */

const MARKS: readonly PastClientMark[] = ["contacted", "not_contacted", "do_not_contact"];
const NOT_SAVED = "That didn't save. Please try again.";

async function signedIn(action: string, limit: number) {
  const session = await getSession();
  if (!session) return { error: jsonError("Sign in first.", 401, "UNAUTHENTICATED") };
  const limited = rateLimit(`past-clients-${action}:${session.sub}`, limit, 60_000);
  if (!limited.ok) return { error: jsonError("Too many tries. Wait a moment and try again.", 429, "RATE_LIMITED", { headers: { "Retry-After": String(limited.retryAfter) } }) };
  return { session };
}

/** GET ?id=: may this client be texted right now? Asked when the officer presses "Open as a text". */
export async function GET(request: Request) {
  const { session, error } = await signedIn("text", 60);
  if (error) return error;
  const upgrade = requireFeatureOrError(session, "past_clients");
  if (upgrade) return upgrade;
  const permission = currentTextPermission({ userId: session.sub, email: session.email, isAdmin: session.role === "admin" }, new URL(request.url).searchParams.get("id") ?? "");
  if (!permission) return jsonError("That client isn't on your list.", 404, "NOT_FOUND");
  return jsonOk({ allowed: permission === "ok", note: TEXT_NOTE[permission] }, { headers: { "Cache-Control": "private, no-store" } });
}

/** POST { csv }: adds or updates clients from a CSV file's text. */
export async function POST(request: Request) {
  const { session, error } = await signedIn("import", 10);
  if (error) return error;
  const upgrade = requireFeatureOrError(session, "past_clients");
  if (upgrade) return upgrade;
  // JSON escaping can grow the text, so the body limit is higher than the file limit.
  const body = await parseJsonBodyLimited(request, MAX_IMPORT_BYTES * 2);
  if (!body.ok) return jsonError(body.code === "BODY_TOO_LARGE" ? "That file is too big. Split it and upload one part at a time." : body.error, body.code === "BODY_TOO_LARGE" ? 413 : 400, body.code);
  const csv = isRecord(body.data) && typeof body.data.csv === "string" ? body.data.csv : "";
  if (!csv.trim()) return jsonError("That file is empty.", 400, "EMPTY_FILE");
  if (Buffer.byteLength(csv) > MAX_IMPORT_BYTES) return jsonError("That file is too big. Split it and upload one part at a time.", 413, "BODY_TOO_LARGE");
  try {
    const outcome = importPastClients(session.sub, csv);
    if (outcome.missingColumns.includes("borrowerName")) return jsonError("We couldn't find a borrowerName column. Check the first row of your file, or start from the sample file.", 400, "NO_NAME_COLUMN");
    return jsonOk({ ...outcome, skipped: outcome.skipped.slice(0, 20), skippedCount: outcome.skipped.length, blanked: outcome.blanked.slice(0, 20), blankedCount: outcome.blanked.length });
  } catch (cause) {
    logApiError("/api/past-clients POST", cause);
    return jsonError(NOT_SAVED, 503, "NOT_SAVED");
  }
}

/** PATCH { id, mark } */
export async function PATCH(request: Request) {
  const { session, error } = await signedIn("mark", 120);
  if (error) return error;
  const body = await parseJsonBodyLimited(request, 2_000);
  const data = body.ok && isRecord(body.data) ? body.data : {};
  const mark = MARKS.find((item) => item === data.mark);
  if (typeof data.id !== "string" || !mark) return jsonError("Pick a client and what to mark.", 400, "INVALID");
  // Recording that someone asked to be left alone never depends on a plan.
  const upgrade = mark === "do_not_contact" ? null : requireFeatureOrError(session, "past_clients");
  if (upgrade) return upgrade;
  try {
    return markPastClient(session.sub, data.id, mark) ? jsonOk({}) : jsonError("That client isn't on your list.", 404, "NOT_FOUND");
  } catch (cause) {
    logApiError("/api/past-clients PATCH", cause);
    return jsonError(NOT_SAVED, 503, "NOT_SAVED");
  }
}

/** DELETE: removes the whole list. Works on any plan, so nobody's clients are kept against their wish. */
export async function DELETE() {
  const { session, error } = await signedIn("remove", 10);
  if (error) return error;
  try {
    return jsonOk({ removed: removePastClients(session.sub) });
  } catch (cause) {
    logApiError("/api/past-clients DELETE", cause);
    return jsonError(NOT_SAVED, 503, "NOT_SAVED");
  }
}
