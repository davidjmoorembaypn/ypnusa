import { revalidatePath } from "next/cache";
import { getSession } from "@/lib/auth";
import { cleanFlyerText } from "@/lib/flyer";
import { isRecord, jsonError, jsonOk, logApiError, parseJsonBodyLimited } from "@/lib/http";
import { cleanAgentEmail, inviteAgent, savePartnerAgent, type InviteOutcome } from "@/lib/partner-agents";
import { closePartnerPage, MAX_PARTNER_PAGES, openPartnerPage, partnerPagePath, partnersFor } from "@/lib/partner-pages";
import { requireFeatureOrError } from "@/lib/plan-features";
import { rateLimit } from "@/lib/rate-limit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** The signed-in loan officer's own shared pages. The account always comes from the session. */

const NOT_SAVED = "That didn't save. Please try again.";

async function signedIn() {
  const session = await getSession();
  if (!session) return { error: jsonError("Sign in first.", 401, "UNAUTHENTICATED") };
  const limited = rateLimit(`partners:${session.sub}`, 30, 60_000);
  if (!limited.ok) return { error: jsonError("Too many tries. Wait a moment and try again.", 429, "RATE_LIMITED", { headers: { "Retry-After": String(limited.retryAfter) } }) };
  return { session };
}

/** POST { name, email, company?, license?, zip }: makes the agent's page and asks them for their yes. It stays hidden until they give it. */
export async function POST(request: Request) {
  const { session, error } = await signedIn();
  if (error) return error;
  const upgrade = requireFeatureOrError(session, "open_house_kit");
  if (upgrade) return upgrade;
  const body = await parseJsonBodyLimited(request, 2_000);
  if (!body.ok || !isRecord(body.data)) return jsonError("Check the form and try again.", 400, "INVALID");
  const data = body.data;
  const text = (key: string, max: number) => cleanFlyerText(typeof data[key] === "string" ? (data[key] as string) : undefined, max);
  const name = text("name", 60);
  const email = cleanAgentEmail(data.email);
  if (!name) return jsonError("Enter the agent's name.", 400, "INVALID");
  if (!email) return jsonError("Check the agent's email address.", 400, "INVALID");
  const zip = typeof data.zip === "string" ? data.zip : "";
  try {
    // Checked before anyone is saved, so a full list or a wrong ZIP code leaves nothing behind.
    const pages = partnersFor(session.sub).filter((agent) => agent.pageSlug);
    if (pages.length >= MAX_PARTNER_PAGES && !pages.some((agent) => agent.email === email)) {
      return jsonError(`You can have ${MAX_PARTNER_PAGES} agent pages at a time. Take one down first.`, 409, "FULL");
    }
    const agent = savePartnerAgent(session.sub, { email, name, company: text("company", 60), license: text("license", 30) });
    if (!agent) return jsonError("Your list of agents is full.", 409, "FULL");
    const opened = openPartnerPage(session.sub, agent.id, zip);
    if (!opened.ok) return jsonError(opened.reason === "zip" ? "Pick one of your ZIP codes." : NOT_SAVED, 400, "INVALID");
    revalidatePath(partnerPagePath(opened.agent.pageSlug!));
    // The page is saved either way: a failed email is said on the screen, never as a failed save.
    const invite: InviteOutcome = await inviteAgent(agent.id, null).catch((cause) => { logApiError("/api/partners invite", cause); return "failed" as const; });
    return jsonOk({ invite });
  } catch (cause) {
    logApiError("/api/partners POST", cause);
    return jsonError(NOT_SAVED, 503, "NOT_SAVED");
  }
}

/** DELETE { id }: takes the agent's page down. Works on any plan. */
export async function DELETE(request: Request) {
  const { session, error } = await signedIn();
  if (error) return error;
  const body = await parseJsonBodyLimited(request, 1_000);
  const id = body.ok && isRecord(body.data) && typeof body.data.id === "string" ? body.data.id : "";
  try {
    const slug = closePartnerPage(session.sub, id);
    if (!slug) return jsonError("That page isn't on your list.", 404, "NOT_FOUND");
    revalidatePath(partnerPagePath(slug));
    return jsonOk({});
  } catch (cause) {
    logApiError("/api/partners DELETE", cause);
    return jsonError(NOT_SAVED, 503, "NOT_SAVED");
  }
}
