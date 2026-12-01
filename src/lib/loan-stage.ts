import type { CrmLeadRecord } from "./types";

/**
 * Loan stages a loan officer tracks for each borrower, in the order a loan moves through them.
 *
 * A lead's stage lives on its CRM lead record (`status`), the same field the CRM link already
 * updates (src/lib/integrations/crm/inbound.ts). An officer picking a stage on /dashboard/borrowers
 * stores the stage id; a CRM sending its own wording ("Contacted", "Won", "Funded") is mapped to the
 * nearest stage by loanStageOf, so either way the dashboard and the follow-up emails agree.
 *
 * Follow-up emails follow the stage (followUpsAllowed below):
 * - New lead and Contacted: the nurture emails and Cerebro's check-ins go out as before.
 * - Application through Clear to close: nurture stops. The borrower is working with the officer,
 *   so "book a call" emails would be out of place. Rate alerts the borrower asked for still go,
 *   and so do the in-contract emails (src/lib/in-contract-emails.ts).
 * - Closed and Lost: no automatic email at all.
 * Every consent, opt-out, quiet-hours and unsubscribe check stays exactly as it was; the stage
 * only ever removes sends, it never adds one.
 */

export const LOAN_STAGES = [
  "new_lead",
  "contacted",
  "application",
  "processing",
  "underwriting",
  "clear_to_close",
  "closed",
  "lost",
] as const;

export type LoanStage = (typeof LOAN_STAGES)[number];

export const LOAN_STAGE_LABEL: Record<LoanStage, string> = {
  new_lead: "New lead",
  contacted: "Contacted",
  application: "Application",
  processing: "Processing",
  underwriting: "Underwriting",
  clear_to_close: "Clear to close",
  closed: "Closed",
  lost: "Lost",
};

/** One line under each stage in the picker, in plain words. */
export const LOAN_STAGE_HINT: Record<LoanStage, string> = {
  new_lead: "Just came in. Cerebro's welcome emails go out.",
  contacted: "You've talked or emailed. Check-in emails keep going.",
  application: "Application started. Nurture emails stop; Cerebro sends a closing checklist.",
  processing: "File is with processing. Cerebro sends the borrower a status update.",
  underwriting: "File is with the underwriter. Cerebro sends the borrower a status update.",
  clear_to_close: "Approved, closing is scheduled. Cerebro tells the borrower what comes next.",
  closed: "Loan funded. No more automatic emails.",
  lost: "Not moving forward. No more automatic emails.",
};

export function isLoanStage(value: unknown): value is LoanStage {
  return typeof value === "string" && (LOAN_STAGES as readonly string[]).includes(value);
}

/**
 * The stage a stored status stands for. Stage ids map to themselves; anything else (the intake's
 * "new_ai_routed", or a CRM's own wording) maps by keyword; an empty or unknown status is a new
 * lead. Order matters: "not interested" is lost before "interest" could read as anything else,
 * and "clear to close" is checked before "closed".
 */
export function loanStageOf(status: string | undefined): LoanStage {
  const raw = (status ?? "").trim();
  if (isLoanStage(raw)) return raw;
  const text = raw.toLowerCase().replace(/[_-]+/g, " ");
  if (!text) return "new_lead";
  if (/\b(lost|dead|declined|denied|withdrawn|cancel+ed|not interested|do not contact|unsubscribed|disqualified)\b/.test(text)) return "lost";
  if (/\b(clear to close|ctc|cleared)\b/.test(text)) return "clear_to_close";
  if (/\b(closed|funded|won)\b/.test(text)) return "closed";
  if (/\b(underwriting|underwriter|conditional approval|approved)\b/.test(text)) return "underwriting";
  if (/\b(processing|processor|in process)\b/.test(text)) return "processing";
  if (/\b(application|applied|app|1003|in contract|under contract)\b/.test(text)) return "application";
  if (/\b(contacted|contact made|reached|spoke|talked|working|engaged|follow up|attempted)\b/.test(text)) return "contacted";
  return "new_lead";
}

/** Stages where the borrower is still deciding, so nurture and check-in emails may go out. */
const NURTURE_STAGES: ReadonlySet<LoanStage> = new Set(["new_lead", "contacted"]);
/** Stages where nothing automatic goes out. */
const NO_EMAIL_STAGES: ReadonlySet<LoanStage> = new Set(["closed", "lost"]);

/**
 * "nurture": drip and check-in emails that push toward a first conversation.
 * "requested": a message the borrower asked for themselves (a rate alert, the instant "we got
 * your request" reply).
 * "in_contract": the closing checklist and new-home list, only while the loan is in contract.
 */
export type FollowUpKind = "nurture" | "requested" | "in_contract";

/** Application through Clear to close. */
const IN_CONTRACT_STAGES: ReadonlySet<LoanStage> = new Set(["application", "processing", "underwriting", "clear_to_close"]);

export function isInContractStage(stage: LoanStage): boolean {
  return IN_CONTRACT_STAGES.has(stage);
}

/** Which rule a journey step follows. */
export function followUpKindForPlan(plan: string): FollowUpKind {
  if (plan.startsWith("immediate_")) return "requested";
  if (plan.startsWith("in_contract_")) return "in_contract";
  return "nurture";
}

/**
 * Whether an automatic email of this kind may go to a borrower at this stage. This is an extra
 * stop on top of the consent checks, never a reason to send.
 */
export function followUpsAllowed(stage: LoanStage, kind: FollowUpKind): boolean {
  if (NO_EMAIL_STAGES.has(stage)) return false;
  if (kind === "requested") return true;
  if (kind === "in_contract") return IN_CONTRACT_STAGES.has(stage);
  return NURTURE_STAGES.has(stage);
}

/** Why a follow-up was stopped by the stage, for the job's record and the officer's queue. */
export function stageStopReason(stage: LoanStage): string {
  return `the loan is at ${LOAN_STAGE_LABEL[stage]}`;
}

/** The stage of a borrower lead, from its CRM lead record (a lead with none is a new lead). */
export function stageForLead(crmLeads: readonly Pick<CrmLeadRecord, "borrowerLeadId" | "status">[], borrowerLeadId: string): LoanStage {
  return loanStageOf(crmLeads.find((item) => item.borrowerLeadId === borrowerLeadId)?.status);
}

const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;

/** A YYYY-MM-DD date that exists on the calendar, or undefined. */
export function parseFollowUpDate(value: unknown): string | undefined {
  if (typeof value !== "string" || !DATE_ONLY.test(value)) return undefined;
  const at = new Date(`${value}T00:00:00Z`);
  return Number.isFinite(at.getTime()) && at.toISOString().slice(0, 10) === value ? value : undefined;
}

/** Today's date, YYYY-MM-DD, in the given time zone (the officer's day, not the server's). */
export function todayIn(timeZone: string, now: Date = new Date()): string {
  try {
    const parts = new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(now);
    const get = (type: string) => parts.find((part) => part.type === type)?.value ?? "";
    return `${get("year")}-${get("month")}-${get("day")}`;
  } catch {
    return now.toISOString().slice(0, 10);
  }
}

export type FollowUpDue = "overdue" | "today" | "later";

export function followUpDue(followUpOn: string | undefined, today: string): FollowUpDue | undefined {
  if (!followUpOn) return undefined;
  if (followUpOn < today) return "overdue";
  if (followUpOn === today) return "today";
  return "later";
}
