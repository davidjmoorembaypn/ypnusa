import { generateId } from "@/lib/id";
import { isoWeek } from "@/lib/iso-week";
import { readDb, writeDb, saveCerebroAction } from "@/lib/db";
import { WEEKLY_MARKETING_LEAD_PREFIX } from "@/lib/cerebro-queue";
import { isDemoOfficer } from "@/lib/crm";
import { isLiveSubscription } from "@/lib/subscription-live";
import { checkMarketingCompliance } from "@/lib/ai/marketing-compliance";
import { complianceOfficerOf } from "@/lib/ai/follow-up-tools";
import { withMarketingDisclosures } from "@/lib/compliance/guardrails";
import { weeklyCopyFor } from "@/lib/weekly-copy";
import type { CerebroQueuedActionRecord, LoanOfficerRecord } from "@/lib/types";

/**
 * Weekly per-officer marketing run: once a week, Cerebro drafts a small
 * marketing kit for each paid loan officer and drops the drafts into their
 * approval queue. Nothing is sent automatically — the officer reviews and
 * approves from /dashboard/approvals.
 *
 * What it drafts (one of each, capped at MAX_DRAFTS_PER_RUN per officer):
 *   1. A Facebook/Instagram social post (home-buying tips, local market)
 *   2. A short nurture email for prospects who have gone quiet
 *
 * Off unless CEREBRO_WEEKLY_RUN_ENABLED=true in app.env.
 *
 * Who gets it: every officer on a live paid subscription who has not had a
 * run this ISO calendar week (Mon–Sun). Demo officers are skipped.
 *
 * Compliance: every draft is run through checkMarketingCompliance before it
 * is queued, and then gets the officer's own disclosure lines. A draft that fails is dropped silently for this run; the next
 * weekly run tries again.
 */

export function cerebroWeeklyRunEnabled(env: NodeJS.ProcessEnv = process.env): boolean {
  return env.CEREBRO_WEEKLY_RUN_ENABLED?.trim().toLowerCase() === "true";
}

const MAX_DRAFTS_PER_RUN = 2;

function eligibleOfficers(now: Date): LoanOfficerRecord[] {
  const db = readDb();
  const week = isoWeek(now);
  const paidIds = new Set(
    db.revenueSubscriptions
      .filter((sub) => isLiveSubscription(sub, now.getTime()))
      .map((sub) => sub.ownerLoId)
      .filter((id): id is string => Boolean(id)),
  );
  return db.loanOfficers.filter(
    (officer) =>
      !isDemoOfficer(officer) &&
      paidIds.has(officer.id) &&
      officer.email?.includes("@") &&
      officer.lastWeeklyRunOn !== week,
  );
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
    // One borrower topic a week, written for both places (src/lib/weekly-copy.ts).
    const copy = weeklyCopyFor(officer.id, now);

    const allDrafts: Array<{ kind: "social" | "email" }> = [{ kind: "social" }, { kind: "email" }];
    const drafts = allDrafts.slice(0, MAX_DRAFTS_PER_RUN);

    for (const draft of drafts) {
      try {
        let subject: string;
        let body: string;

        if (draft.kind === "social") {
          subject = copy.topic;
          body = copy.social;
        } else {
          subject = copy.email.subject;
          body = copy.email.body;
        }

        // Compliance check — drop silently on fail (re-tried next week).
        const problems = checkMarketingCompliance({ fields: { draft: body }, nmlsId: officer.nmlsId });
        if (problems.length > 0) {
          summary.draftsDropped += 1;
          continue;
        }

        // Only now add the officer's own disclosure lines (name and NMLS ID, company NMLS ID,
        // state lines, Equal Housing). They go on after the check, which is there to catch an
        // NMLS number the copy made up, and would reject the company's real one.
        body = withMarketingDisclosures(body, complianceOfficerOf(officer), draft.kind === "social" ? "social_caption" : "email").text;

        const action: CerebroQueuedActionRecord = {
          id: generateId("act"),
          createdAt: now.toISOString(),
          updatedAt: now.toISOString(),
          loId: officer.id,
          borrowerLeadId: `${WEEKLY_MARKETING_LEAD_PREFIX}${week}`,
          kind: draft.kind === "social" ? "social_post_draft" : "marketing_email_draft",
          status: "awaiting_approval",
          channel: draft.kind === "social" ? "social" : "email",
          source: "follow_up_run",
          subject,
          body,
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
      writeDb((db) => {
        const record = db.loanOfficers.find((o) => o.id === officer.id);
        if (record) record.lastWeeklyRunOn = week;
      });
      summary.officers += 1;
    }
  }

  return summary;
}
