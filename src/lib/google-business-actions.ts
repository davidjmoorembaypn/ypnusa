import { complianceOfficerOf } from "@/lib/ai/follow-up-tools";
import { checkMarketingCompliance } from "@/lib/ai/marketing-compliance";
import { marketingDisclosures } from "@/lib/compliance/guardrails";
import {
  chooseGbpLocation,
  disconnectGbp,
  gbpPublishEnabled,
  listGbpLocations,
  listGbpReviews,
  publishGbpPost,
  publishGbpReviewReply,
  type GbpResult,
} from "@/lib/google-business";
import { MARKETING_SITE_URL } from "@/lib/site";
import type { LoanOfficerRecord } from "@/lib/types";

/**
 * What /api/google-profile does once it knows who is signed in. Kept out of the route so the
 * rules (off switch, tick box, compliance check) are tested without a browser session.
 */

export interface GbpActionAnswer {
  status: number;
  json: Record<string, unknown>;
}

const text = (value: unknown, max: number) => (typeof value === "string" ? value.slice(0, max) : "");
const refuse = (status: number, error: string): GbpActionAnswer => ({ status, json: { ok: false, error } });

/** These actions change what the public sees on Google: only this site's own pages may ask. */
export function gbpOriginAllowed(origin: string | null, requestUrl: string): boolean {
  if (!origin) return false;
  return origin === new URL(MARKETING_SITE_URL).origin || origin === new URL(requestUrl).origin;
}

/**
 * Problems in a draft about to go on Google. The officer's own licence lines (which the kit adds
 * to a post, and which carry real NMLS numbers) are set aside first, the same way the kit checks
 * only the words above them.
 */
export function gbpPublishProblems(draft: string, officer: LoanOfficerRecord): string[] {
  const own = new Set(marketingDisclosures(complianceOfficerOf(officer), "social_caption"));
  const words = draft
    .split("\n")
    .filter((line) => !own.has(line.trim()))
    .join("\n");
  return checkMarketingCompliance({ fields: { draft: words } }).map((problem) => problem.replace(/^draft:\s*/, ""));
}

export async function handleGbpAction(officer: LoanOfficerRecord | undefined, body: Record<string, unknown> | null): Promise<GbpActionAnswer> {
  const action = text(body?.action, 20);
  // Switched off: only "disconnect" exists, so a connection can always be removed.
  if (action !== "disconnect" && !gbpPublishEnabled()) return refuse(404, "Not available.");
  if (!officer) return refuse(400, "Finish your profile setup first.");

  if (action === "disconnect") {
    const outcome = await disconnectGbp(officer.id);
    if (!outcome.saved) return refuse(500, "We couldn't remove the connection just now. Try again in a minute.");
    return { status: 200, json: { ok: true, revokedAtGoogle: outcome.revokedAtGoogle } };
  }
  const answer = <T,>(result: GbpResult<T>, key: string): GbpActionAnswer =>
    result.ok ? { status: 200, json: { ok: true, [key]: result.value } } : refuse(400, result.error);

  if (action === "locations") return answer(await listGbpLocations(officer), "locations");
  if (action === "choose") return answer(await chooseGbpLocation(officer, text(body?.account, 80), text(body?.location, 80)), "chosen");
  if (action === "reviews") return answer(await listGbpReviews(officer), "reviews");

  if (action === "post" || action === "reply") {
    // The officer must have ticked "I have read this" for this exact text.
    if (body?.confirmed !== true) return refuse(400, "Tick the box to confirm you have read it.");
    const draft = text(body?.text, 5000);
    const problems = gbpPublishProblems(draft, officer);
    if (problems.length) return refuse(400, `Fix this before it goes on Google: ${problems[0]}`);
    // The profile named beside the tick box; refused if a different one has been chosen since.
    const shown = text(body?.target, 200);
    if (action === "post") return answer(await publishGbpPost(officer, shown, draft), "post");
    return answer(await publishGbpReviewReply(officer, shown, text(body?.reviewId, 220), draft), "reply");
  }
  return refuse(400, "Unknown action.");
}
