import { getSession } from "@/lib/auth";
import { classifyRisk } from "@/lib/ai/website-autopilot";
import { saveWebsiteAutopilotChange } from "@/lib/db";
import { isRecord, jsonError, jsonOk, parseJsonBody } from "@/lib/http";
import { generateId } from "@/lib/id";
import { rateLimit } from "@/lib/rate-limit";
import { AREA_CHANGE_TYPE, AREA_LABEL, validRewrite, type ReviewArea } from "@/lib/website-seo/autopilot-review";
import { contextForUser } from "@/lib/website-seo/officer";

/**
 * Saves rewrites the officer chose, so they wait in their website changes for approval (and for the
 * WordPress connection to publish, where it's set up). Body: { changes: [{ area, before, after, why }] }.
 * Each rewrite is checked again here; nothing is published.
 */

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const AREAS = new Set<ReviewArea>(["title", "description", "h1", "intro", "cta"]);

export async function POST(request: Request) {
  const session = await getSession();
  if (!session) return jsonError("Authentication required.", 401, "UNAUTHORIZED");
  const limited = rateLimit(`autopilot-keep:${session.sub}`, 30, 60 * 60_000);
  if (!limited.ok) return jsonError("Please try again shortly.", 429, "RATE_LIMITED", { headers: { "Retry-After": String(limited.retryAfter) } });

  const parsed = await parseJsonBody(request);
  if (!parsed.ok || !isRecord(parsed.data) || !Array.isArray(parsed.data.changes)) return jsonError("Invalid request.", 400, "INVALID_BODY");
  const nmlsId = contextForUser(session.sub).nmlsId;
  const now = new Date().toISOString();
  const saved: string[] = [];
  for (const item of parsed.data.changes.slice(0, 5)) {
    if (!isRecord(item)) continue;
    const area = item.area as ReviewArea;
    const after = typeof item.after === "string" ? item.after.trim() : "";
    if (!AREAS.has(area) || !validRewrite(area, after, nmlsId)) continue;
    const before = typeof item.before === "string" ? item.before.slice(0, 700) : "";
    const why = typeof item.why === "string" ? item.why.slice(0, 240) : "";
    const changeType = AREA_CHANGE_TYPE[area];
    const id = generateId("autopilot");
    saveWebsiteAutopilotChange({
      id,
      userId: session.sub,
      pageType: "landing_page",
      changeType,
      title: AREA_LABEL[area],
      beforeText: before || undefined,
      afterText: after,
      reason: why || "Chosen from your Website Autopilot review.",
      expectedBenefit: why || "Clearer page for visitors and Google.",
      riskLevel: classifyRisk(changeType, after),
      status: "needs_approval",
      autoApplied: false,
      requiresApproval: true,
      createdAt: now,
      updatedAt: now,
    });
    saved.push(id);
  }
  if (!saved.length) return jsonError("Nothing to save. Each change must pass the length and wording checks.", 400, "NOTHING_SAVED");
  return jsonOk({ saved: saved.length });
}
