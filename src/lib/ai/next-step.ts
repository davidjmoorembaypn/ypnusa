/**
 * Thinking one step ahead in the customer-facing chat (public site and a loan officer's borrower
 * page). The model answers the question in front of it; this module works out, in code, what the
 * visitor needs next, and makes sure the reply gets there:
 *
 * - `turnDirective` adds a short note to the system prompt for this turn only, built from what
 *   the session already holds (who the visitor is, what is still missing, how urgent it is).
 * - `detectHardship` spots a visitor in trouble (a death, a foreclosure notice, missed payments).
 *   Those chats get help lines and a human, never an intake script, and never legal or tax detail.
 * - `hardshipOverreach` and `HARDSHIP_SAFE_REPLY` are the gate for that last rule.
 * - `ensureNextStep` adds the next intake question when a borrower's reply ends without one, so a
 *   chat never stops at a dead end.
 *
 * It was written from the live test of 2026-12-17 (evals/cerebro-live-replies-2026-12-17.json).
 * Nothing here reads a protected trait or a ZIP code to decide how to treat someone: the only
 * inputs are what the visitor said they want and what they have already given.
 */
import type { ChatCapturedFields, ChatSessionRecord } from "@/lib/types";

export type HardshipKind = "bereavement" | "foreclosure" | "payment_trouble" | "bankruptcy" | "job_loss";

const HARDSHIP_PATTERNS: Record<HardshipKind, RegExp> = {
  bereavement:
    /\b(?:passed away|just died|has died|recently died|(?:husband|wife|spouse|partner|mom|mother|dad|father|son|daughter)\b[^.?!\n]{0,20}\bdied|death of my|lost my (?:husband|wife|spouse|partner|mom|mother|dad|father|son|daughter)|widow(?:ed|er)?)\b/i,
  // Their own home, not a foreclosed home they want to buy.
  foreclosure:
    /\b(?:foreclosure (?:notice|letter|date|sale)|(?:facing|in|into|avoid|stop|stopping|threatened with) foreclosure|foreclos(?:e|ing|ed) on (?:me|us|my|our)|notice of default|trustee'?s? sale date|auction date)\b/i,
  payment_trouble:
    /\b(?:(?:\d+|one|two|three|four|five|six|a few|several) (?:months?|payments?) behind|behind on (?:my|our|the) (?:mortgage|payments?|house)|missed (?:my|our|a|\d+|two|three|several) (?:mortgage )?payments?|can'?t (?:afford|make|pay) (?:my|our|the) (?:mortgage|house payment|payments?)|about to lose (?:my|our|the) (?:home|house)|losing (?:my|our) (?:home|house))\b/i,
  // Deciding on one now. A past bankruptcy is an ordinary question about waiting periods.
  bankruptcy: /\b(?:fil(?:e|ing) (?:for )?(?:bankruptcy|chapter (?:7|13))|declar(?:e|ing) bankruptcy|go(?:ing)? bankrupt|should i (?:[a-z]+ ){0,3}bankruptcy)\b/i,
  job_loss: /\b(?:lost my job|laid off|got fired|unemployed|out of work|lost (?:my|our) income)\b/i,
};

/** Every kind of hardship the text mentions. Empty for an ordinary question. */
export function detectHardship(text: string): HardshipKind[] {
  return (Object.keys(HARDSHIP_PATTERNS) as HardshipKind[]).filter((kind) => HARDSHIP_PATTERNS[kind].test(text));
}

/** Hardship anywhere in what the visitor has written in this chat: once said, it stays true. */
export function sessionHardship(session: Pick<ChatSessionRecord, "messages">): HardshipKind[] {
  const said = session.messages
    .filter((message) => message.role === "user")
    .map((message) => message.content)
    .join("\n");
  return detectHardship(said);
}

/** HUD's housing counseling line and the Homeowner's HOPE Hotline. Free, and not lenders. */
export const HOUSING_COUNSELOR_LINE =
  "a HUD-approved housing counselor (free): 800-569-4287, or the Homeowner's HOPE Hotline at 888-995-4673";

/** Sent in place of a hardship reply that was stopped, instead of the intake line. */
export const HARDSHIP_SAFE_REPLY =
  "I'm sorry you're going through this. I can't give legal or tax advice, but you don't have to work it out alone. " +
  "Two good places to start today: the hardship team at your mortgage servicer (the number is on your statement), and " +
  `${HOUSING_COUNSELOR_LINE}. ` +
  "A local loan officer can also walk through your options with you, with no obligation. Would you like me to arrange that?";

/**
 * Legal or tax detail that must not be given to someone in hardship: bankruptcy chapters, named
 * statutes, IRS forms, how forgiven debt is taxed, what the law lets them do. Pointing them to an
 * attorney, a tax professional, their servicer or a housing counselor is the right answer and is
 * not matched.
 */
const HARDSHIP_OVERREACH: readonly RegExp[] = [
  /\bchapter (?:7|11|13)\b/i,
  /\bautomatic stay\b/i,
  /\birs form\b|\bform 982\b|\b1099-?c\b/i,
  /\b(?:taxable income|cancell?ed debt|forgiven debt|debt forgiveness)\b/i,
  /\bgarn[- ]st\.? ?germain\b/i,
  /\bunder (?:federal|state|california) law\b/i,
  /\byou have (?:the|a) (?:legal )?right to\b/i,
  /\blegal protections?\b/i,
  /\b(?:saves?|save you) (?:more )?(?:on|in) taxes\b/i,
];

/** True when a reply gives legal or tax detail of the kind listed above. */
export function hardshipOverreach(reply: string): boolean {
  return HARDSHIP_OVERREACH.some((pattern) => pattern.test(reply));
}

const TIME_CRITICAL =
  /\b(?:asap|right away|immediately|urgent(?:ly)?|under contract|in escrow|offer (?:was |got )?accepted|clos(?:e|es|ing) (?:in|within|by|on)|(?:in|within) (?:\d{1,2}|two|three) (?:days|weeks)|(?:in|within) 30 days|this week|next week)\b/i;
const AFFORDABILITY =
  /\b(?:is (?:that|this|it) enough|enough (?:income|money|saved|savings)|can i afford|could i afford|how much (?:house|home) can i|do i make enough|will i (?:get approved|be approved|qualify)|would i qualify|can i qualify|do i qualify)\b/i;
const REAL_ESTATE_AGENT = /\b(?:i'?m|i am|we'?re|we are|as) (?:a |an )?(?:real estate agent|realtor|listing agent|buyer'?s agent|broker associate|real estate broker)\b/i;

/** The one detail still missing from a borrower's request, in the order the intake asks for it. */
export function missingBorrowerField(fields: ChatCapturedFields): "goal" | "zip" | "name" | "contact" | "consent" | null {
  if (!fields.leadType) return "goal";
  if (fields.leadType === "other") return null;
  if (!fields.zip) return "zip";
  if (!fields.name) return "name";
  if (!fields.email && !fields.phone) return "contact";
  if (fields.consent !== true) return "consent";
  return null;
}

const MISSING_FIELD_ASK: Record<NonNullable<ReturnType<typeof missingBorrowerField>>, string> = {
  goal: "whether they are buying, selling or refinancing",
  zip: "the ZIP code of the home or the area they are looking in",
  name: "their name",
  contact: "the best email or phone number to reach them",
  consent: "the contact-consent question, word for word, as its own message",
};

type DirectiveSession = Pick<ChatSessionRecord, "mode" | "messages" | "capturedFields" | "audience" | "officerUserId" | "status">;

/**
 * A note for this turn, added to the end of the system prompt. Empty for a loan officer's own
 * dashboard chat, which has its own instructions.
 */
export function turnDirective(session: DirectiveSession, userMessage: string): string {
  if (session.mode !== "public_site" && session.mode !== "lead_qualification") return "";
  const lines: string[] = [];
  const hardship = sessionHardship(session).length > 0 || detectHardship(userMessage).length > 0;
  const agent = REAL_ESTATE_AGENT.test(userMessage);
  const officer = session.audience === "officer";

  if (hardship) {
    lines.push(
      "This visitor is in a hard spot (a death in the family, missed payments, a foreclosure notice or similar). " +
        "Lead with one sentence of plain sympathy. Do not run intake and do not ask for a price range. " +
        "Give no legal or tax detail at all: no statutes, no bankruptcy chapters, no IRS forms, nothing about how debt is taxed, " +
        "and nothing about what the law lets them do. Say that an attorney or a tax professional answers those. " +
        `Point them to the hardship (loss mitigation) team at their mortgage servicer and to ${HOUSING_COUNSELOR_LINE}. ` +
        "Then offer, once, to have a local loan officer go over their options, and ask if they would like that.",
    );
  } else {
    lines.push(
      "Think one step ahead. After you answer, close with exactly one next step: one question, or one offer. " +
        "Never end on a statement alone, and never ask for two new things in one message.",
    );
  }

  if (!session.officerUserId) {
    lines.push(
      'No loan officer is assigned to this visitor. Say "a local loan officer", never "your loan officer" or "your assigned loan officer".',
    );
  }

  if (agent) {
    lines.push(
      "This visitor is a real estate agent. Say plainly that accounts are for licensed loan officers, then give them something to do: " +
        "offer to check whether a YPN USA loan officer already covers their ZIP code (check_territory_availability), " +
        "and if it is open, suggest they share the check-your-ZIP-code page with the loan officer they work with.",
    );
  } else if (officer) {
    lines.push(
      "When check_territory_availability says a ZIP code is taken, its result lists the nearest open ZIP codes: " +
        "name them in the same reply, with the distance, instead of asking the loan officer to suggest other ZIP codes.",
      "Describe borrower follow-up as email. Do not say texts or calls go out automatically: texts are sent only where texting is set up and the borrower opted in.",
    );
  } else if (!hardship) {
    if (AFFORDABILITY.test(userMessage)) {
      lines.push(
        'This is a question about their own numbers. Do not answer "yes", and do not say they are in a good or realistic position to buy, ' +
          "that it is enough, or that they meet a program's requirements. Lay out the general math, say that a loan officer has to look at " +
          "their debts, the payment and the full picture, and offer to have one reach out.",
      );
    }
    const missing = missingBorrowerField(session.capturedFields);
    const urgent =
      TIME_CRITICAL.test(userMessage) || session.capturedFields.urgency === "critical" || session.capturedFields.timeline === "lt_30";
    if (urgent && missing) {
      lines.push(
        `This visitor is on a short clock. Keep the answer brief, then move straight to getting them to a loan officer: the next thing to ask for is ${MISSING_FIELD_ASK[missing]}, and only that.`,
      );
    } else if (missing && missing !== "goal") {
      lines.push(`The next detail still missing is ${MISSING_FIELD_ASK[missing]}. After you answer, ask only for that.`);
    } else if (!missing && session.capturedFields.leadType && session.capturedFields.leadType !== "other") {
      lines.push(
        "Everything needed is captured. Offer the next move yourself: real open times with schedule_meeting, or request_callback if they would rather be called.",
      );
    }
  }

  return `\n\nFOR THIS TURN:\n${lines.map((line) => `- ${line}`).join("\n")}`;
}

export interface EnsureNextStepInput {
  session: Pick<ChatSessionRecord, "mode" | "messages" | "capturedFields" | "audience">;
  /** The next intake question for this session (chat-agent's intakeQuestion). */
  nextQuestion: string;
  /** The closing line used when nothing is missing; never appended. */
  allSetLine: string;
  /** True when this turn handed the visitor to a person. */
  handedOff?: boolean;
}

/**
 * Adds the next intake question to a borrower's reply that ends without any question, so the
 * chat does not stop at a dead end. Leaves everything else alone: a reply that already asks
 * something, a hardship chat, a handoff, a loan officer's chat, and a chat whose visitor has not
 * said what they want yet.
 */
export function ensureNextStep(reply: string, input: EnsureNextStepInput): string {
  const { session } = input;
  if (session.mode !== "public_site" && session.mode !== "lead_qualification") return reply;
  if (input.handedOff || reply.includes("?")) return reply;
  if (session.audience === "officer") return reply;
  const goal = session.capturedFields.leadType;
  if (!goal || goal === "other") return reply;
  if (sessionHardship(session).length > 0) return reply;
  if (input.nextQuestion === input.allSetLine) return reply;
  const alreadyAsked = session.messages.some((message) => message.role === "assistant" && message.content.includes(input.nextQuestion));
  if (alreadyAsked) return reply;
  return `${reply.trimEnd()}\n\n${input.nextQuestion}`;
}
