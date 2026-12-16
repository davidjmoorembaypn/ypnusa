import type { BorrowerLeadRecord, LoanOfficerRecord } from "../types";
import type { LeadSignal, LeadSignalType } from "./signals";

/**
 * The words of the lead agent: the reason an officer sees for a pick, and the email draft that
 * waits for their approval. Fixed wording, no AI model, so every draft can be read here.
 *
 * A draft quotes no rate, payment, home value or saving, makes no promise and gives no advice.
 * It only invites a reply. Nothing here reads a ZIP code, age, family or any protected trait.
 */

const DAY_MS = 24 * 60 * 60 * 1000;

function daysAgoWords(at: number, now: number): string {
  const days = Math.max(0, Math.floor((now - at) / DAY_MS));
  if (days === 0) return "today";
  return days === 1 ? "1 day ago" : `${days} days ago`;
}

function milestoneWords(detail: string | undefined): string {
  if (detail === "6mo") return "about six months";
  const years = Number(detail?.replace("yr", ""));
  if (!Number.isFinite(years) || years < 1) return "some time";
  return years === 1 ? "a year" : `${years} years`;
}

/** What happened, in plain words for the officer. Never names the borrower. */
export function signalReason(signal: LeadSignal | undefined, now: Date): string {
  if (!signal) return "Readiness is high and no contact is recorded this week";
  const at = Date.parse(signal.occurredAt);
  const when = daysAgoWords(at, now.getTime());
  switch (signal.type) {
    case "asked_for_prequal":
      return `Asked for a prequalification ${when}`;
    case "asked_for_rates":
      return `Signed up for rate alerts ${when}`;
    case "returned":
      return `Came back to the chat ${when} after going quiet`;
    case "booked":
      return `Booked a call ${when}`;
    case "missed_call":
      return `A booked call's time passed ${when} and no contact is recorded since`;
    case "gone_quiet":
      // The signal is dated the day the week of silence was up.
      return `Quiet for ${Math.floor((now.getTime() - at) / DAY_MS) + 7} days with no contact recorded`;
    case "loan_milestone":
      return `Loan closed ${milestoneWords(signal.detail)} ago`;
  }
}

export interface LeadPickDraft {
  subject: string;
  body: string;
}

const firstWord = (text: string | undefined, fallback: string) => text?.trim().split(/\s+/)[0] || fallback;

const DRAFT_TEXT: Partial<Record<LeadSignalType, { subject: string; lines: string[] }>> = {
  asked_for_prequal: {
    subject: "Your prequalification request",
    lines: [
      "Thank you for asking about a prequalification. I would be glad to help you get started.",
      "Reply to this email with a good time for a short call and I will walk you through the next steps.",
    ],
  },
  asked_for_rates: {
    subject: "Following up on your rate alerts",
    lines: [
      "Thank you for signing up for rate alerts. If you would like to talk through your options, I am happy to help.",
      "Reply to this email with a good time for a short call.",
    ],
  },
  returned: {
    subject: "Good to hear from you again",
    lines: [
      "Thank you for getting back in touch.",
      "If you have questions about buying or refinancing, reply to this email and I will help, or tell me a good time for a short call.",
    ],
  },
  missed_call: {
    subject: "Sorry we missed each other",
    lines: ["I am sorry we did not connect for our call.", "Reply to this email with a time that works for you and I will call you then."],
  },
};

/** The email for one pick, signed by the officer. `signal` is the event behind the pick, if any. */
export function leadPickDraft(lead: Pick<BorrowerLeadRecord, "answers">, officer: Pick<LoanOfficerRecord, "name">, signal: LeadSignalType | undefined): LeadPickDraft {
  const text = (signal && DRAFT_TEXT[signal]) || {
    subject: `Checking in from ${officer.name}`,
    lines: [
      "I wanted to check in and see where things stand for you.",
      "If you are still thinking about a home loan, reply to this email with any questions or a good time for a short call. If the timing is not right, that is fine too.",
    ],
  };
  const body = [`Hi ${firstWord(lead.answers.name, "there")},`, ...text.lines, "Thank you,"].join("\n\n");
  return { subject: text.subject, body: `${body}\n${firstWord(officer.name, officer.name)}` };
}
