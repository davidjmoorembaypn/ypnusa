import type { BorrowerLeadRecord, DbShape } from "./types";

/**
 * A borrower's message that may be an opt-out pauses what Cerebro sends on its own
 * (src/lib/opt-out.ts). Queued follow-ups are cancelled with one of these reasons, so that only
 * they come back when the loan officer resumes.
 */
export const PAUSED_ON_MESSAGE = "Cancelled: sent a message that may be asking us to stop.";
export const PAUSED_AT_SEND = "Cancelled: the borrower may have asked us to stop. Read their message first.";

/**
 * Ends the pause and puts back the follow-ups it cancelled. Each one still has to pass every check
 * at send time (consent, STOP, quiet hours, loan stage, booked calls, too late to send).
 */
export function resumeLeadOutreach(db: DbShape, lead: BorrowerLeadRecord): void {
  if (!lead.outreachPausedAt) return;
  delete lead.outreachPausedAt;
  for (const job of db.followUps) {
    if (job.borrowerLeadId !== lead.id || job.status !== "cancelled") continue;
    if (job.lastError !== PAUSED_ON_MESSAGE && job.lastError !== PAUSED_AT_SEND) continue;
    job.status = "pending";
    delete job.lastError;
  }
}
