import { checkMarketingCompliance } from "@/lib/ai/marketing-compliance";
import { APPROVAL_ONLY_KINDS, AUTO_SEND_KINDS, cerebroTextsIt, isBeingSent } from "@/lib/cerebro-dispatch";
import { listCerebroActions, readDb, saveCerebroAction } from "@/lib/db";
import type { CerebroQueuedActionRecord, LoanOfficerRecord } from "@/lib/types";

/**
 * A loan officer's approval queue: what Cerebro drafted and is waiting on them for. One place for
 * the rules, used by the dashboard page (/dashboard/approvals) and by Cerebro's chat tools, so
 * both decide an item the same way.
 */

export const MAX_EDITED_BODY = 2000;
export const MAX_EDITED_SUBJECT = 200;

export const QUEUE_KIND_LABEL: Record<CerebroQueuedActionRecord["kind"], string> = {
  callback_request: "Callback request",
  follow_up_draft: "First reply",
  nudge_draft: "Check-in",
  rate_alert_draft: "Rate alert",
  prequal_request: "Prequalification request",
  prequal_letter_draft: "Prequalification letter",
  review_request_draft: "Review request",
  past_client_checkin_draft: "Past client check-in",
  lead_pick_draft: "Cerebro's pick",
  social_post_draft: "Weekly social post",
  marketing_email_draft: "Weekly email to past prospects",
};

/**
 * Cerebro's weekly marketing drafts (src/lib/cerebro-weekly-run.ts) belong to no borrower: they are
 * copy for the officer to post or send themselves. Older ones were queued as first replies with a
 * placeholder lead id, so they are recognised by that id too.
 */
export const WEEKLY_MARKETING_LEAD_PREFIX = "weekly-marketing-";

export function isMarketingDraft(action: Pick<CerebroQueuedActionRecord, "kind"> & { borrowerLeadId?: string }): boolean {
  return (
    action.kind === "social_post_draft" ||
    action.kind === "marketing_email_draft" ||
    Boolean(action.borrowerLeadId?.startsWith(WEEKLY_MARKETING_LEAD_PREFIX))
  );
}

export interface QueueItem {
  id: string;
  kind: CerebroQueuedActionRecord["kind"];
  borrowerLeadId: string;
  borrower: string;
  channel: CerebroQueuedActionRecord["channel"];
  preferredWindow?: string;
  /** Why it is waiting, in plain words, when Cerebro sent it back. */
  needsYou?: string;
  /** On one of Cerebro's lead picks: why this borrower was picked. A note, not a problem to fix. */
  pickReason?: string;
  subject?: string;
  body: string;
  createdAt: string;
  /** Changes whenever the draft does. Sent back with a decision so an unseen rewrite is never approved. */
  version: string;
  /** True when approving makes Cerebro email it; false when the officer sends it themselves. */
  cerebroSends: boolean;
}

export interface SentItem {
  borrower: string;
  kind: CerebroQueuedActionRecord["kind"];
  subject?: string;
  sentAt?: string;
}

export interface QueueView {
  replyMode: "live" | "approve";
  waiting: QueueItem[];
  recentlySent: SentItem[];
  /** Approved or automatic items waiting on something that clears by itself (quiet hours, no provider). */
  waitingToSend: number;
}

/** Cerebro sends these itself (emails always, texts when texting is set up); every other kind is handed to the officer. */
export function cerebroSendsIt(action: Pick<CerebroQueuedActionRecord, "kind" | "channel"> & { borrowerLeadId?: string; createdAt?: string }): boolean {
  if (isMarketingDraft(action)) return false;
  if (!(AUTO_SEND_KINDS.has(action.kind) || APPROVAL_ONLY_KINDS.has(action.kind))) return false;
  return action.channel === "email" || cerebroTextsIt(action);
}

/**
 * Waiting on the officer: anything awaiting their approval, plus a text or call script that
 * Cerebro put on hold because it cannot send those. Without the second part such a script would
 * sit on hold for good and the borrower would never hear back.
 */
export function needsOfficer(action: Pick<CerebroQueuedActionRecord, "status" | "channel" | "approvedAt">): boolean {
  if (action.status === "awaiting_approval") return true;
  return action.status === "held" && action.channel !== "email" && !action.approvedAt;
}

export function officerForEmail(email: string | undefined): LoanOfficerRecord | undefined {
  const wanted = email?.trim().toLowerCase();
  if (!wanted) return undefined;
  return readDb().loanOfficers.find((officer) => officer.email.trim().toLowerCase() === wanted);
}

export function queueViewFor(officer: LoanOfficerRecord, now = new Date()): QueueView {
  const leads = new Map(readDb().borrowerLeads.map((lead) => [lead.id, lead]));
  const borrower = (id: string) => (id.startsWith(WEEKLY_MARKETING_LEAD_PREFIX) ? "your marketing" : (leads.get(id)?.answers.name ?? "Unnamed lead"));
  const mine = listCerebroActions(officer.id);
  return {
    replyMode: officer.cerebroReplyMode === "approve" ? "approve" : "live",
    waiting: mine
      // An item Cerebro is emailing right now isn't the officer's to decide any more.
      .filter((action) => needsOfficer(action) && !isBeingSent(action, now))
      .slice(-20)
      .map((action) => ({
        id: action.id,
        // An older weekly post was queued as a first reply: show it as what it is.
        kind: isMarketingDraft(action) && action.kind === "follow_up_draft" ? "social_post_draft" : action.kind,
        borrowerLeadId: action.borrowerLeadId,
        borrower: borrower(action.borrowerLeadId),
        channel: action.channel,
        preferredWindow: action.preferredWindow,
        // On an item held because Cerebro cannot send it, the hold note is not something to fix.
        needsYou: action.status === "awaiting_approval" ? action.holdReason : undefined,
        pickReason: action.pickReason,
        subject: action.subject,
        body: action.body,
        createdAt: action.createdAt,
        version: action.updatedAt,
        cerebroSends: cerebroSendsIt(action),
      })),
    recentlySent: mine
      .filter((action) => action.status === "sent")
      .slice(-10)
      .map((action) => ({ borrower: borrower(action.borrowerLeadId), kind: action.kind, subject: action.subject, sentAt: action.sentAt })),
    waitingToSend: mine.filter((action) => action.status === "held" && !needsOfficer(action)).length,
  };
}

export type QueueDecision = "approve" | "dismiss";

export type QueueDecisionResult =
  | { ok: true; decision: QueueDecision; cerebroSends: boolean; finalText: string }
  | { ok: false; code: "NOT_FOUND" }
  | { ok: false; code: "ALREADY_DECIDED"; status: CerebroQueuedActionRecord["status"] }
  /** Cerebro is emailing it right now (live replies), so it can no longer be stopped or edited. Nothing changed. */
  | { ok: false; code: "SENDING" }
  /** The draft was rewritten after the officer's page loaded (a borrower changed their request). Nothing changed. */
  | { ok: false; code: "CHANGED" }
  /** The wording breaks an advertising rule, so it was not approved. Nothing changed. */
  | { ok: false; code: "NEEDS_CHANGES"; problems: string[] };

/**
 * Approves or dismisses one waiting item in this officer's own queue. An item in another
 * officer's queue is reported as not found.
 *
 * An email Cerebro will send is checked against the advertising rules here, with the officer's
 * edit applied, so they hear about a problem now instead of having the item come back five
 * minutes later. The send itself repeats that check, plus consent and licensing
 * (decideDispatch). Kinds the officer sends from their own phone or email are not checked: a
 * prequalification letter, for one, has to state amounts.
 */
export function decideQueuedAction(input: {
  officer: LoanOfficerRecord;
  actionId: string;
  decision: QueueDecision;
  editedBody?: string;
  /** New subject line for an email. Ignored for an item that has no subject. */
  editedSubject?: string;
  /** The `version` the officer was looking at. When given and out of date, nothing is decided. */
  seenVersion?: string;
  /** Where the officer decided it. Recorded on the item. */
  via?: "dashboard" | "cerebro_chat";
  now?: Date;
}): QueueDecisionResult {
  const action = listCerebroActions(input.officer.id).find((item) => item.id === input.actionId);
  if (!action) return { ok: false, code: "NOT_FOUND" };
  if (isBeingSent(action, input.now ?? new Date())) return { ok: false, code: "SENDING" };
  if (!needsOfficer(action)) return { ok: false, code: "ALREADY_DECIDED", status: action.status };
  if (input.seenVersion !== undefined && input.seenVersion !== action.updatedAt) return { ok: false, code: "CHANGED" };

  const edited = input.editedBody?.trim().slice(0, MAX_EDITED_BODY);
  const body = edited ? edited : action.body;
  const editedSubject = input.editedSubject?.replace(/\s+/g, " ").trim().slice(0, MAX_EDITED_SUBJECT);
  const subject = action.subject !== undefined && editedSubject ? editedSubject : action.subject;
  const cerebroSends = input.decision === "approve" && cerebroSendsIt(action);
  if (cerebroSends) {
    const problems = checkMarketingCompliance({ fields: { message: `${subject ?? ""}\n${body}` }, nmlsId: input.officer.nmlsId, companyNmlsId: input.officer.companyNmlsId });
    if (problems.length) return { ok: false, code: "NEEDS_CHANGES", problems };
  }

  const stamp = (input.now ?? new Date()).toISOString();
  saveCerebroAction({
    ...action,
    status: input.decision === "approve" ? "approved" : "dismissed",
    body,
    ...(subject !== undefined ? { subject } : {}),
    ...(input.decision === "approve" ? { approvedAt: stamp } : {}),
    decidedBy: input.officer.id,
    decidedAt: stamp,
    decidedVia: input.via ?? "dashboard",
    // Keep Cerebro's wording the first time the officer changes it.
    ...(body !== action.body && action.originalBody === undefined ? { originalBody: action.body } : {}),
    ...(action.subject !== undefined && subject !== action.subject && action.originalSubject === undefined ? { originalSubject: action.subject } : {}),
    holdReason: undefined,
    sendingAt: undefined,
    updatedAt: stamp,
  });
  return { ok: true, decision: input.decision, cerebroSends, finalText: body };
}

const CSV_COLUMNS = [
  "id",
  "created",
  "kind",
  "channel",
  "status",
  "source",
  "borrower_lead_id",
  "decided_at",
  "decided_by",
  "decided_via",
  "approved_at",
  "sent_at",
  "edited_by_officer",
  "subject",
  "message",
  "original_subject",
  "original_message",
] as const;

/** One CSV cell: quoted, and never starting with a character a spreadsheet would run as a formula. */
function csvCell(value: string | undefined): string {
  const text = value ?? "";
  const safe = /^[=+\-@\t\r]/.test(text) ? `'${text}` : text;
  return `"${safe.replace(/"/g, '""')}"`;
}

/**
 * This officer's own Cerebro messages as a CSV file, oldest first: what was drafted, what went
 * out, who approved it and when, and Cerebro's wording when the officer changed it. It is the
 * record a branch manager or compliance reviewer asks for. It has no borrower contact details
 * (a borrower is named by lead id), but a message's own wording can include a first name.
 *
 * It is not an archive: the store keeps the newest MAX_CEREBRO_ACTIONS items across all officers
 * (src/lib/db.ts) and drops older ones, so the file covers recent activity only.
 */
export function messageLogCsv(officer: Pick<LoanOfficerRecord, "id">): string {
  const rows = listCerebroActions(officer.id)
    .slice()
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
    .map((item) =>
      [
        item.id,
        item.createdAt,
        QUEUE_KIND_LABEL[item.kind] ?? item.kind,
        item.channel,
        item.status,
        item.source,
        item.borrowerLeadId,
        item.decidedAt,
        item.decidedBy,
        item.decidedVia,
        item.approvedAt,
        item.sentAt,
        item.originalBody !== undefined || item.originalSubject !== undefined ? "yes" : "no",
        item.subject,
        item.body,
        item.originalSubject,
        item.originalBody,
      ]
        .map(csvCell)
        .join(","),
    );
  return [CSV_COLUMNS.join(","), ...rows].join("\r\n") + "\r\n";
}
