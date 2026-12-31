import { revalidatePath } from "next/cache";
import { getSession } from "@/lib/auth";
import { isRecord, jsonError, jsonOk, logApiError, parseJsonBodyLimited } from "@/lib/http";
import { openHousePath, openHousesFor, parseOpenHouse, removeOpenHouse, saveOpenHouse } from "@/lib/open-house";
import { requireFeatureOrError } from "@/lib/plan-features";
import { rateLimit } from "@/lib/rate-limit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** The signed-in loan officer's own open houses. The account always comes from the session. */

const NOT_SAVED = "That didn't save. Please try again.";

async function signedIn() {
  const session = await getSession();
  if (!session) return { error: jsonError("Sign in first.", 401, "UNAUTHENTICATED") };
  const limited = rateLimit(`open-house:${session.sub}`, 30, 60_000);
  if (!limited.ok) return { error: jsonError("Too many tries. Wait a moment and try again.", 429, "RATE_LIMITED", { headers: { "Retry-After": String(limited.retryAfter) } }) };
  return { session };
}

/** POST { id?, ...details }: saves a new open house, or updates one. */
export async function POST(request: Request) {
  const { session, error } = await signedIn();
  if (error) return error;
  const upgrade = requireFeatureOrError(session, "open_house_kit");
  if (upgrade) return upgrade;
  const body = await parseJsonBodyLimited(request, 5_000);
  if (!body.ok || !isRecord(body.data)) return jsonError("Check the form and try again.", 400, "INVALID");
  const parsed = parseOpenHouse(body.data);
  if (!parsed.ok) return jsonError(parsed.error, 400, "INVALID");
  try {
    const saved = saveOpenHouse(session.sub, parsed.input, typeof body.data.id === "string" ? body.data.id : undefined);
    if (!saved.ok) return saved.reason === "full" ? jsonError("Your list is full. Remove an old open house first.", 409, "FULL") : jsonError("That open house isn't on your list.", 404, "NOT_FOUND");
    revalidatePath(openHousePath(saved.home));
    return jsonOk({ id: saved.home.id });
  } catch (cause) {
    logApiError("/api/open-house POST", cause);
    return jsonError(NOT_SAVED, 503, "NOT_SAVED");
  }
}

/** DELETE { id }: takes the page down. Works on any plan. */
export async function DELETE(request: Request) {
  const { session, error } = await signedIn();
  if (error) return error;
  const body = await parseJsonBodyLimited(request, 1_000);
  const id = body.ok && isRecord(body.data) && typeof body.data.id === "string" ? body.data.id : "";
  const home = openHousesFor(session.sub).find((item) => item.id === id);
  if (!home) return jsonError("That open house isn't on your list.", 404, "NOT_FOUND");
  try {
    removeOpenHouse(session.sub, id);
    revalidatePath(openHousePath(home));
    return jsonOk({});
  } catch (cause) {
    logApiError("/api/open-house DELETE", cause);
    return jsonError(NOT_SAVED, 503, "NOT_SAVED");
  }
}
