import { readDb } from "../db";
import type { LeadAgentRunRecord, LoanOfficerRecord } from "../types";
import { leadAgentEnabled, runLeadAgentForOfficer, todaysLeadRun } from "./run";

/**
 * The lead agent in the officer's Cerebro chat: "who should I contact today?" (todays_leads)
 * and "work my leads now" (work_my_leads). Both answer for the signed-in officer's own leads
 * only, with first names and no contact details, and both say so plainly when the feature is
 * not switched on. Paid plans only; the caller checks that.
 */

/** work_my_leads starts a new run at most this often. */
export const RUN_NOW_EVERY_MS = 60 * 60 * 1000;

export const LEADS_NOT_SWITCHED_ON = {
  error: "not_switched_on",
  note: "Cerebro's daily lead picks are not switched on for this site yet. Tell the officer that plainly. Do not make up a list; offer get_my_pipeline instead.",
};

function answer(officer: LoanOfficerRecord, run: LeadAgentRunRecord, extra: Record<string, unknown>) {
  const db = readDb();
  const firstName = new Map(db.borrowerLeads.filter((lead) => lead.assignedLoId === officer.id).map((lead) => [lead.id, lead.answers?.name?.trim().split(/\s+/)[0] || "A borrower"]));
  const waiting = db.cerebroActions.filter((item) => item.loId === officer.id && item.kind === "lead_pick_draft" && item.status === "awaiting_approval");
  return {
    ...extra,
    ranAt: run.createdAt,
    // Never call it machine learning or AI scoring while it is fixed points.
    score: run.scoreKind === "learned" ? "learned score" : "rule-based score",
    borrowersLookedAt: run.leadsLooked,
    picks: run.picks.map((pick) => {
      // The draft waiting for this borrower, even when an earlier run today wrote it.
      const draft = waiting.find((item) => item.borrowerLeadId === pick.leadId);
      return { borrower: firstName.get(pick.leadId) ?? "A borrower", reason: pick.reason, nextStep: pick.note, ...(draft ? { draftId: draft.id } : {}) };
    }),
    draftsWaiting: waiting.length,
    howToReply:
      "List each pick with its reason and next step, in this order. Say the score is the kind named in `score`. Nothing was sent: drafts wait on the Approvals page, and you approve one only when the officer tells you to (decide_queued_action with its draftId). Quote no rate or payment.",
  };
}

/** Today's picks for this officer; with `runNow`, makes a fresh run first (at most once an hour). */
export function leadsAnswerFor(officer: LoanOfficerRecord, now: Date = new Date(), runNow = false): Record<string, unknown> {
  if (!leadAgentEnabled()) return LEADS_NOT_SWITCHED_ON;
  const latest = todaysLeadRun(readDb(), officer, now);
  if (!runNow) {
    if (latest) return answer(officer, latest, {});
    return { picks: [], note: "No lead run yet today. Offer to run it now (work_my_leads)." };
  }
  // Any run counts, the morning one included, whichever side of midnight it fell on.
  const lastRun = readDb()
    .leadAgentRuns.filter((item) => item.officerId === officer.id)
    .at(-1);
  if (lastRun && now.getTime() - Date.parse(lastRun.createdAt) < RUN_NOW_EVERY_MS) {
    return answer(officer, lastRun, { ranNow: false, note: "Cerebro already ran in the last hour, so this is that list. It can run again an hour after the last run." });
  }
  const run = runLeadAgentForOfficer(officer.id, now, "chat");
  if (!run) return { error: "not_available", note: "The lead run is for loan officers on a live paid plan. Tell the officer plainly it could not run for their account." };
  return answer(officer, run, { ranNow: true });
}
