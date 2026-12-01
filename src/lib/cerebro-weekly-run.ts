import { generateId } from "@/lib/id";
import { readDb, writeDb, saveCerebroAction } from "@/lib/db";
import { isDemoOfficer } from "@/lib/crm";
import { isLiveSubscription } from "@/lib/subscription-live";
import { runAgent } from "@/lib/agents/coreAgent";
import { checkMarketingCompliance } from "@/lib/ai/marketing-compliance";
import { GENERIC_MARKETING_DISCLOSURES } from "@/lib/compliance/guardrails";
import type { CerebroQueuedActionRecord, LoanOfficerRecord } from "@/lib/types";

/**
 * Weekly per-officer marketing run: once a week, Cerebro drafts a small
 * marketing kit for each paid loan officer and drops the drafts into their
 * approval queue. Nothing is sent automatically — the officer reviews and
 * approves from /dashboard/approvals.
 *
 * What it drafts (one of each, capped at MAX_DRAFTS_PER_RUN per officer):
 *   1. A Facebook/Instagram social post (home-buying tips, local market)
 *   2. A Google Business Profile update post
 *   3. A short nurture email for prospects who have gone quiet
 *
 * Off unless CEREBRO_WEEKLY_RUN_ENABLED=true in app.env.
 *
 * Who gets it: every officer on a live paid subscription who has not had a
 * run this ISO calendar week (Mon–Sun). Demo officers are skipped. Officers
 * with no entitlement snapshot are included (see notes in types.ts on the
 * snapshot gap — these are internal records, not visitor claims).
 *
 * Compliance: every draft is run through checkMarketingCompliance before it
 * is queued. A draft that fails is dropped silently for this run; the officer
 * is not spammed with error notices. The next weekly run tries again.
 *
 * Runs in the existing 5-minute automation timer loop — the ISO-week guard
 * makes it fire only once per officer per week regardless of how often the
 * timer calls it.
 */

export function cerebroWeeklyRunEnabled(env: NodeJS.ProcessEnv = process.env): boolean {
  return env.CEREBRO_WEEKLY_RUN_ENABLED?.trim().toLowerCase() === "true";
}

/** ISO week string for a date: "2026-W48". Weeks start Monday per ISO 8601. */
export function isoWeek(date: Date = new Date()): string {
  const d = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
  const day = d.getUTCDay() || 7; // Sun=0 → 7
  d.setUTCDate(d.getUTCDate() + 4 - day);
  const year = d.getUTCFullYear();
  const startOfYear = new Date(Date.UTC(year, 0, 1));
  const week = Math.ceil(((d.getTime() - startOfYear.getTime()) / 86400000 + 1) / 7);
  return `${year}-W${String(week).padStart(2, "0")}`;
}

/** Max draft items queued for one officer per weekly run. Keeps the queue readable. */
const MAX_DRAFTS_PER_RUN = 3;

/** Officers eligible for a weekly run this week. */
function eligibleOfficers(now: Date): LoanOfficerRecord[] {
  const db = readDb();
  const week = isoWeek(now);
  const paidIds = new Set(
    db.revenueSubscriptions
      .filter((sub) => isLiveSubscription(sub, now.getTime()))
      .map((sub) => sub.userId)
      .filter(Boolean),
  );
  return db.loanOfficers.filter(
    (officer) =>
      !isDemoOfficer(officer) &&
      paidIds.has(officer.id) &&
      officer.email?.includes("@") &&
      officer.lastWeeklyRunOn !== week,
  );
}

interface DraftSpec {
  kind: "social_post" | "gmb_post" | "nurture_email";
  goal: string;
  topic: string;
  channel: "facebook" | "email";
  audience: string;
}

function draftsFor(officer: LoanOfficerRecord): DraftSpec[] {
  const city = (officer as unknown as Record<string, unknown>).city as string | undefined;
  const location = city ? `in ${city}` : "in your area";
  const name = officer.name?.trim().split(/\s+/)[0] || "your loan officer";
  return [
    {
      kind: "social_post",
      goal: `Help local home buyers understand what to expect from the mortgage process`,
      topic: `A friendly tip about buying a home ${location} — what to do first, how to get pre-approved, or a common myth`,
      channel: "facebook",
      audience: "local home buyers and homeowners",
    },
    {
      kind: "gmb_post",
      goal: `Remind people searching for a loan officer ${location} that ${name} is local and available`,
      topic: `A short Google Business Profile update about helping buyers ${location} this week`,
      channel: "facebook", // unused for GBP but satisfies the type
      audience: "local home buyers",
    },
    {
      kind: "nurture_email",
      goal: `Re-engage a prospect who went quiet — no pressure, just a helpful check-in`,
      topic: `A short, warm email that asks if they are still thinking about buying or refinancing, and offers to answer any questions`,
      channel: "email",
      audience: "a prospect who expressed interest but has not responded recently",
    },
  ];
}

interface WeeklyRunSummary {
  officers: number;
  draftsQueued: number;
  draftsDropped: number;
}

export async function runCerebroWeeklyMarketing(
  now: Date = new Date(),
): Promise<WeeklyRunSummary> {
  const summary: WeeklyRunSummary = { officers: 0, draftsQueued: 0, draftsDropped: 0 };
  if (!cerebroWeeklyRunEnabled()) return summary;

  const week = isoWeek(now);
  const officers = eligibleOfficers(now);

  for (const officer of officers) {
    let queued = 0;
    const specs = draftsFor(officer).slice(0, MAX_DRAFTS_PER_RUN);

    for (const spec of specs) {
      try {
        let result;
        if (spec.kind === "gmb_post") {
          result = await runAgent({
            type: "gmb-post",
            profile: { name: officer.company || officer.name, city: undefined, services: [], keywords: [] },
            goal: "update",
          });
        } else {
          result = await runAgent({
            type: spec.kind === "nurture_email" ? "marketing-email" : "marketing-social-post",
            request: {
              brandVoice: "warm, plain-spoken, and factual",
              goal: spec.goal,
              audience: spec.audience,
              channel: spec.channel,
              topic: spec.topic,
            },
          });
        }

        if (!result.ok) {
          summary.draftsDropped += 1;
          continue;
        }

        // Pull the text out of the result — shape varies by task type.
        const data = result.data as Record<string, unknown>;
        const body =
          typeof data.body === "string"
            ? data.body
            : typeof data.content === "string"
              ? data.content
              : JSON.stringify(data);
        const subject =
          typeof data.subject === "string"
            ? data.subject
            : typeof data.headline === "string"
              ? data.headline
              : spec.kind === "nurture_email"
                ? "Checking in — still thinking about a home?"
                : "Your Cerebro marketing draft";

        // Compliance check — drop silently on fail (re-tried next week).
        const compliance = await checkMarketingCompliance(body, officer.nmlsId);
        if (!compliance.ok) {
          summary.draftsDropped += 1;
          continue;
        }

        const bodyWithDisclosures =
          spec.kind === "nurture_email"
            ? `${body}\n\n${GENERIC_MARKETING_DISCLOSURES}`
            : body;

        const action: CerebroQueuedActionRecord = {
          id: generateId(),
          createdAt: now.toISOString(),
          updatedAt: now.toISOString(),
          loId: officer.id,
          // Weekly marketing drafts are not tied to a specific borrower; use a
          // placeholder so the foreign key is never undefined.
          borrowerLeadId: `weekly-marketing-${week}`,
          kind: "follow_up_draft",
          status: "awaiting_approval",
          channel: spec.kind === "nurture_email" ? "email" : "email",
          subject,
          body: bodyWithDisclosures,
        };

        saveCerebroAction(action);
        queued += 1;
        summary.draftsQueued += 1;
      } catch (err) {
        console.error("[cerebro-weekly-run] draft failed", err instanceof Error ? err.message : err);
        summary.draftsDropped += 1;
      }
    }

    if (queued > 0) {
      // Mark this officer's weekly run done only when at least one draft landed.
      writeDb((db) => {
        const record = db.loanOfficers.find((o) => o.id === officer.id);
        if (record) record.lastWeeklyRunOn = week;
      });
      summary.officers += 1;
    }
  }

  return summary;
}
