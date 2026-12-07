import { generateId } from "./id";
import type { BorrowerLeadRecord, CerebroQueuedActionRecord, LoanOfficerRecord } from "./types";

/**
 * Review requests: when a loan officer moves a borrower to Closed, Cerebro drafts a short thank-you
 * that asks for a review on the officer's own review page (Google, Zillow, Experience.com...).
 *
 * It is only a draft. It waits in the officer's approval queue (/dashboard/approvals) and goes out
 * only when they approve it, through the same consent, opt-out and compliance checks as every
 * other Cerebro email. Nothing is offered for a review.
 */

export const MAX_REVIEW_URL = 300;

/**
 * The officer's review page as typed: "" or null clears it, anything else must be a plain
 * https link. Returns undefined when it isn't a usable link.
 */
export function cleanReviewUrl(value: unknown): string | null | undefined {
  if (value === null) return null;
  if (typeof value !== "string") return undefined;
  const trimmed = value.trim();
  if (!trimmed) return null;
  if (trimmed.length > MAX_REVIEW_URL || /\s/.test(trimmed)) return undefined;
  try {
    const url = new URL(trimmed);
    if (url.protocol !== "https:" || !url.hostname.includes(".") || url.username || url.password) return undefined;
    return url.toString();
  } catch {
    return undefined;
  }
}

export function reviewRequestSubject(officer: Pick<LoanOfficerRecord, "name">): string {
  return `Congratulations, and a quick favor from ${officer.name}`;
}

export function reviewRequestBody(lead: Pick<BorrowerLeadRecord, "answers">, officer: Pick<LoanOfficerRecord, "name">, reviewUrl: string): string {
  const first = lead.answers.name?.trim().split(/\s+/)[0] || "there";
  const officerFirst = officer.name.trim().split(/\s+/)[0] || officer.name;
  return [
    `Hi ${first},`,
    "",
    "Congratulations on closing on your new home. It was a pleasure working with you.",
    "",
    "If you have a minute, would you leave a short review of your experience? It helps other families find the right help with their home loan.",
    "",
    reviewUrl,
    "",
    "Thank you,",
    officerFirst,
  ].join("\n");
}

/**
 * The review-request draft for a borrower who just closed, or nothing when the officer has no
 * review page, the borrower gave no email, or one was already drafted for them.
 */
export function reviewRequestFor(
  lead: BorrowerLeadRecord,
  officer: LoanOfficerRecord | undefined,
  existing: Pick<CerebroQueuedActionRecord, "borrowerLeadId" | "kind">[],
  now: Date = new Date(),
): CerebroQueuedActionRecord | undefined {
  const reviewUrl = officer?.reviewUrl ? cleanReviewUrl(officer.reviewUrl) : undefined;
  if (!officer || !reviewUrl) return undefined;
  if (!lead.answers.email?.trim()) return undefined;
  if (existing.some((item) => item.borrowerLeadId === lead.id && item.kind === "review_request_draft")) return undefined;
  const stamp = now.toISOString();
  return {
    id: generateId("cba"),
    createdAt: stamp,
    updatedAt: stamp,
    loId: lead.assignedLoId,
    borrowerLeadId: lead.id,
    kind: "review_request_draft",
    status: "awaiting_approval",
    channel: "email",
    subject: reviewRequestSubject(officer),
    body: reviewRequestBody(lead, officer, reviewUrl),
    source: "stage_change",
  };
}
