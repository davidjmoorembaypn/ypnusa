/**
 * Thinking one step ahead in the customer-facing chat (public site and a loan officer's borrower
 * page). The model answers the question in front of it; this module works out, in code, what the
 * visitor needs next, and makes sure the reply gets there:
 *
 * - `turnDirective` adds a short note to the system prompt for this turn only, built from what
 *   the session already holds (who the visitor is, what is still missing, how urgent it is).
 * - `detectHardship` spots a visitor in trouble with their own home (a foreclosure notice, missed
 *   payments, not sure they can keep the house). Those chats get help lines and a human first,
 *   and never legal or tax detail. A life event alone (a death, a layoff) is not hardship.
 * - `hardshipOverreach` and `hardshipReplacement` are the gate for that last rule.
 * - `ensureNextStep` adds the next intake question when a borrower's reply ends without one, so a
 *   chat never stops at a dead end.
 *
 * It was written from the live test of 2026-12-17 (evals/cerebro-live-replies-2026-12-17.json).
 * Nothing here reads a protected trait (marital status included) or a ZIP code to decide how to
 * treat someone: the only inputs are what the visitor said they want, trouble they said they have
 * with their own home or payment, and what they have already given.
 */
import { CONTACT_CONSENT_QUESTION_ES } from "@/lib/i18n-consent-es";
import { foldSpanish, readsSpanish } from "@/lib/lang";
import type { ChatCapturedFields, ChatSessionRecord, ConsentChannel } from "@/lib/types";

export type HardshipKind = "foreclosure" | "payment_trouble" | "bankruptcy";

/**
 * Hardship means trouble with their own home or payment, said in their own words. A life event by
 * itself (a death, a divorce, a layoff) is not hardship and never changes how the chat treats
 * someone: a widow buying a condo is a buyer.
 */
const HARDSHIP_PATTERNS: Record<HardshipKind, RegExp> = {
  // Their own home, not a foreclosed home they want to buy.
  foreclosure:
    /\b(?:foreclosure (?:notice|letter|date|sale)|(?:facing|in|into|avoid|stop|stopping|threatened with) foreclosure|foreclos(?:e|ing|ed) on (?:me|us|my|our)|notice of default|trustee'?s? sale date|auction date)\b/i,
  payment_trouble:
    /\b(?:(?:\d+|one|two|three|four|five|six|a few|several) (?:months?|payments?) behind|behind on (?:my|our|the) (?:mortgage|payments?|house)|missed (?:my|our|a|\d+|two|three|several) (?:mortgage )?payments?|can'?t (?:afford|make|pay|keep up with) (?:my|our|the) (?:mortgage|house payment|payments?)|(?:don'?t|dont|do not) know (?:if|how|whether) (?:i|we) can (?:keep|afford|pay for|stay in) (?:the|my|our) (?:house|home|mortgage|payments?)|can'?t keep (?:the|my|our) (?:house|home)|about to lose (?:my|our|the) (?:home|house)|losing (?:my|our) (?:home|house))\b/i,
  // Deciding on one now. A past bankruptcy is an ordinary question about waiting periods.
  bankruptcy: /\b(?:fil(?:e|ing) (?:for )?(?:bankruptcy|chapter (?:7|13))|declar(?:e|ing) bankruptcy|go(?:ing)? bankrupt|should i (?:[a-z]+ ){0,3}bankruptcy)\b/i,
};

/** The same three in Spanish, matched without accents. */
const HARDSHIP_PATTERNS_ES: Record<HardshipKind, RegExp> = {
  foreclosure:
    /\b(?:ejecucion hipotecaria|embarg\w+ (?:de )?(?:mi|la|nuestra) casa|aviso de (?:incumplimiento|ejecucion|embargo)|(?:me|nos) (?:van a |quieren )?(?:quitar|quitan|embargar|embargan) la casa|fecha de (?:la )?subasta)\b/,
  payment_trouble:
    /\b(?:atrasad[oa]s? (?:en|con) (?:mi|la|los|mis|nuestra|nuestros) (?:hipoteca|pagos?|casa)|(?:debo|debemos) (?:\w+ )?(?:\d+|un|dos|tres|cuatro|cinco|seis|varios) (?:mes(?:es)?|pagos?)|no (?:puedo|podemos) (?:pagar|con) (?:mi|la|nuestra|el) (?:hipoteca|casa|pago)|(?:voy|vamos) a perder (?:mi|la|nuestra) casa|perder (?:mi|nuestra) casa|no se si (?:puedo|podemos|podre) (?:pagar|quedarme con|conservar) (?:mi|la) casa)\b/,
  bankruptcy: /\b(?:declarar(?:me|nos)? en (?:bancarrota|quiebra)|declarar (?:bancarrota|quiebra))\b/,
};

/** Every kind of hardship the text mentions. Empty for an ordinary question. */
export function detectHardship(text: string): HardshipKind[] {
  return (Object.keys(HARDSHIP_PATTERNS) as HardshipKind[]).filter((kind) => HARDSHIP_PATTERNS[kind].test(text) || HARDSHIP_PATTERNS_ES[kind].test(foldSpanish(text)));
}

type WithMessages = Pick<ChatSessionRecord, "messages" | "language">;

function userText(session: WithMessages): string {
  return session.messages
    .filter((message) => message.role === "user")
    .map((message) => message.content)
    .join("\n");
}

/** Hardship anywhere in what the visitor has written in this chat: once said, it stays true. */
export function sessionHardship(session: WithMessages): HardshipKind[] {
  return detectHardship(userText(session));
}

/** A loss the visitor mentioned. Changes the first sentence only, never the help offered. */
const LOSS = /\b(?:passed away|(?:just|recently|has) died|death of my|lost my (?:husband|wife|spouse|partner|mom|mother|dad|father|son|daughter))\b/i;

/** Spanish, judged from the visitor's own words. */
export function writesSpanish(text: string): boolean {
  return readsSpanish(text);
}

/** Whether this chat is in Spanish: the visitor's own choice when they made one, otherwise how they write. */
export function chatInSpanish(session: WithMessages, latest = ""): boolean {
  return session.language ? session.language === "es" : readsSpanish(`${userText(session)}\n${latest}`);
}

/** The Consumer Financial Protection Bureau's housing counselor finder and phone line. Free, and not a lender. */
export const HOUSING_COUNSELOR_LINE =
  "a HUD-approved housing counselor, often at little or no cost: consumerfinance.gov/find-a-housing-counselor or 1-855-411-2372";

/** Sent in place of a hardship reply that was stopped, instead of the intake line. Sent once per chat. */
export const HARDSHIP_SAFE_REPLY =
  "I'm sorry you're going through this. I can't give legal or tax advice, but you don't have to work it out alone. " +
  "Two good places to start today: the hardship team at your mortgage servicer (the number is on your statement), and " +
  `${HOUSING_COUNSELOR_LINE}. ` +
  "A local loan officer can also walk through your mortgage options with you. Would you like me to arrange that?";

export const HARDSHIP_SAFE_REPLY_ES =
  "Lamento mucho que esté pasando por esto. No puedo dar asesoría legal ni fiscal, pero no tiene que resolverlo a solas. " +
  "Dos buenos lugares para empezar hoy: el equipo de asistencia de su administrador hipotecario (el número está en su estado de cuenta) " +
  "y un consejero de vivienda aprobado por HUD, a menudo a bajo costo o sin costo: consumerfinance.gov/find-a-housing-counselor o 1-855-411-2372. " +
  "Un oficial de préstamos local también puede revisar con usted sus opciones hipotecarias. ¿Le gustaría que lo organice?";

/** The second time a hardship reply is stopped in one chat: short, and the caller adds the next question. */
export const HARDSHIP_FOLLOW_UP_REPLY =
  "That part is a legal or tax question, so an attorney or a tax professional is the right person for it. What I can do is have a local loan officer go over your mortgage options with you.";
export const HARDSHIP_FOLLOW_UP_REPLY_ES =
  "Esa parte es una pregunta legal o fiscal, así que un abogado o un profesional de impuestos es la persona indicada. Lo que sí puedo hacer es pedir que un oficial de préstamos local revise con usted sus opciones hipotecarias.";

/**
 * What to send in place of a stopped reply in a hardship chat. The full message goes out once; a
 * later one gets the short line, plus the next intake question when there is one to ask.
 */
export function hardshipReplacement(session: WithMessages, nextQuestion?: string): string {
  const spanish = chatInSpanish(session);
  const full = spanish ? HARDSHIP_SAFE_REPLY_ES : HARDSHIP_SAFE_REPLY;
  const sentBefore = session.messages.some(
    (message) => message.role === "assistant" && (message.content.includes(HARDSHIP_SAFE_REPLY) || message.content.includes(HARDSHIP_SAFE_REPLY_ES)),
  );
  if (!sentBefore) return full;
  const short = spanish ? HARDSHIP_FOLLOW_UP_REPLY_ES : HARDSHIP_FOLLOW_UP_REPLY;
  return nextQuestion ? `${short}\n\n${nextQuestion}` : short;
}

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
  /\b(?:is (?:that|this|it) enough|enough (?:income|money|saved|savings)|can i afford|could i afford|how much (?:house|home) can i|do i make enough|will i (?:get approved|be approved|qualify)|would i qualify|can i qualify|do i qualify|cu[aá]nta casa puedo|me alcanza|gano suficiente|puedo calificar|califico|me aprobar[ií]an|me van a aprobar)\b/i;
const REAL_ESTATE_AGENT = /\b(?:i'?m|i am|we'?re|we are|as) (?:a |an )?(?:real estate agent|realtor|listing agent|buyer'?s agent|broker associate|real estate broker)\b/i;

/** The one detail still missing from a borrower's request, in the order the intake asks for it. */
/** They asked not to be contacted at all, so there is no contact detail or consent left to ask for. */
export function contactRefused(refused: readonly ConsentChannel[] | undefined): boolean {
  return (["email", "sms", "call"] as const).every((channel) => refused?.includes(channel));
}

/** The one contact detail still worth asking for after they refused the other, or both. */
export function contactDetailToAsk(refused: readonly ConsentChannel[] | undefined): "email" | "phone" | "either" {
  if (refused?.includes("email")) return "phone";
  return refused?.includes("sms") && refused.includes("call") ? "email" : "either";
}

export function missingBorrowerField(fields: ChatCapturedFields, refused?: readonly ConsentChannel[]): "goal" | "zip" | "name" | "contact" | "consent" | null {
  if (!fields.leadType) return "goal";
  if (fields.leadType === "other" || contactRefused(refused)) return null;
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

const LOAN_OFFICER_SELF =
  /\b(?:i'?m|i am|we'?re|we are|as) (?:a |an )?(?:licensed )?(?:loan officer|mortgage (?:loan )?(?:officer|originator|broker|banker)|mlo|loan originator|lender)\b|\bmy (?:nmls|territory|borrowers|pipeline)\b|\bsoy (?:un |una )?(?:oficial de pr[eé]stamos|prestamista|corredora? hipotecari[oa])\b/i;

type DirectiveSession = Pick<ChatSessionRecord, "mode" | "messages" | "capturedFields" | "audience" | "officerUserId" | "status" | "optOutChannels" | "language">;

/** How to run a chat in Spanish. The consent question has its own fixed Spanish wording. */
const SPANISH_DIRECTIVE: readonly string[] = [
  "This chat is in Spanish. Write every reply in plain, warm Spanish as spoken in the United States, with usted. Every rule in this prompt applies exactly the same in Spanish.",
  "Never ask why they prefer Spanish, where they are from, or about citizenship or immigration status. Help them exactly as you would anyone else.",
  "Say loan officer as oficial de préstamos, ZIP code as código postal, down payment as pago inicial, closing costs as gastos de cierre. Keep program names (FHA, VA, CalHFA) as they are.",
  `When it is time for the contact-consent question, ask this Spanish question word for word, as its own message, in place of the English one: "${CONTACT_CONSENT_QUESTION_ES}" It does not cover text messages, so do not offer or promise texts.`,
  "In capture_lead_qualification, write the summary and recommendedNextAction in English for the loan officer, and say in them that the borrower prefers Spanish.",
];

/**
 * A note for this turn, added to the end of the system prompt. Empty for a loan officer's own
 * dashboard chat, which has its own instructions.
 */
export function turnDirective(session: DirectiveSession, userMessage: string): string {
  if (session.mode !== "public_site" && session.mode !== "lead_qualification") return "";
  const lines: string[] = [];
  const said = `${userText(session)}\n${userMessage}`;
  const hardshipNow = detectHardship(userMessage).length > 0;
  const hardshipEarlier = !hardshipNow && sessionHardship(session).length > 0;
  const hardship = hardshipNow || hardshipEarlier;
  const agent = REAL_ESTATE_AGENT.test(said);
  // A borrower signal wins, as it does for the session's own audience field.
  const officer = session.audience === "officer" || (session.audience !== "borrower" && !agent && LOAN_OFFICER_SELF.test(said));
  const noContact = contactRefused(session.optOutChannels);
  const missing = missingBorrowerField(session.capturedFields, session.optOutChannels);
  const detail = contactDetailToAsk(session.optOutChannels);
  const ask = missing === "contact" && detail !== "either" ? (detail === "email" ? "the best email to reach them" : "the best phone number to reach them") : missing && MISSING_FIELD_ASK[missing];
  const NO_LEGAL =
    "Give no legal or tax detail at all: no statutes, no bankruptcy chapters, no IRS forms, nothing about how debt is taxed, " +
    "and nothing about what the law lets them do. Say that an attorney or a tax professional answers those.";

  if (hardshipNow) {
    lines.push(
      "This visitor is in trouble with their own home or payment. Lead with one sentence of plain sympathy. " +
        "In this reply do not run intake and do not ask for a price range. " +
        `${NO_LEGAL} ` +
        `Point them to the hardship (loss mitigation) team at their mortgage servicer and to ${HOUSING_COUNSELOR_LINE}. ` +
        "Then offer, once, to have a local loan officer go over their mortgage options, and ask if they would like that.",
    );
  } else if (hardshipEarlier) {
    lines.push(
      `Earlier in this chat the visitor said they are in trouble with their own home or payment. Stay gentle and unhurried. ${NO_LEGAL} ` +
        "Do not repeat the help lines you already gave. If they have said yes to a loan officer, get them there: " +
        (missing && missing !== "goal"
          ? `ask only for ${ask}.`
          : missing === "goal"
            ? "ask for the ZIP code of the home, then their name, then how to reach them, one at a time."
            : noContact
              ? "they asked not to be contacted, so do not ask for contact details. Keep helping here in the chat."
              : "offer real open times with schedule_meeting, or request_callback if they would rather be called."),
    );
  } else {
    if (LOSS.test(userMessage)) lines.push("They mentioned a loss. Open with one sentence of plain sympathy, then help exactly as you would anyone else.");
    lines.push(
      "Think one step ahead. After you answer, close with exactly one next step: one question, or one offer. " +
        "Never end on a statement alone, and never ask for two new things in one message.",
    );
  }

  if (chatInSpanish(session, userMessage)) lines.push(...SPANISH_DIRECTIVE);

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
      "This visitor is a loan officer. When check_territory_availability says a ZIP code is taken and its result has nearbyOpen, " +
        "name those ZIP codes in the same reply, with the distance, instead of asking them to suggest other ZIP codes.",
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
    const urgent =
      TIME_CRITICAL.test(userMessage) || session.capturedFields.urgency === "critical" || session.capturedFields.timeline === "lt_30";
    if (urgent && missing) {
      lines.push(
        `This visitor is on a short clock. Keep the answer brief, then move straight to getting them to a loan officer: the next thing to ask for is ${ask}, and only that.`,
      );
    } else if (missing && missing !== "goal") {
      lines.push(`The next detail still missing is ${ask}. After you answer, ask only for that.`);
    } else if (noContact) {
      lines.push("They asked not to be contacted. Do not ask for an email, a phone number or permission to contact them. Keep helping here in the chat.");
    } else if (!missing && session.capturedFields.leadType && session.capturedFields.leadType !== "other") {
      lines.push(
        "Everything needed is captured. Offer the next move yourself: real open times with schedule_meeting, or request_callback if they would rather be called.",
      );
    }
  }

  return `\n\nFOR THIS TURN:\n${lines.map((line) => `- ${line}`).join("\n")}`;
}

export interface EnsureNextStepInput {
  session: Pick<ChatSessionRecord, "mode" | "messages" | "capturedFields" | "audience" | "optOutChannels" | "language">;
  /** The next intake question for this session (chat-agent's intakeQuestion). */
  nextQuestion: string;
  /**
   * Lines that are never appended: the closing line used when nothing is missing, and the consent
   * question, which must be asked word for word as its own message.
   */
  neverAppend: readonly string[];
  /** True when this turn handed the visitor to a person. */
  handedOff?: boolean;
}

/**
 * Adds the next intake question to a borrower's reply that ends without any question, so the
 * chat does not stop at a dead end. Leaves everything else alone: a reply that already asks
 * something, a hardship chat, a handoff, a loan officer's chat, a reply in another language than
 * the question, a chat whose visitor has not said what they want yet, and the consent
 * step.
 */
export function ensureNextStep(reply: string, input: EnsureNextStepInput): string {
  const { session } = input;
  if (session.mode !== "public_site" && session.mode !== "lead_qualification") return reply;
  if (input.handedOff || /[?？]/.test(reply)) return reply;
  if (session.audience === "officer") return reply;
  const goal = session.capturedFields.leadType;
  if (!goal || goal === "other") return reply;
  if (missingBorrowerField(session.capturedFields, session.optOutChannels) === "consent") return reply;
  if (sessionHardship(session).length > 0) return reply;
  if (input.neverAppend.includes(input.nextQuestion)) return reply;
  if ((chatInSpanish(session) || writesSpanish(reply)) !== writesSpanish(input.nextQuestion)) return reply;
  const alreadyAsked = session.messages.some((message) => message.role === "assistant" && message.content.includes(input.nextQuestion));
  if (alreadyAsked) return reply;
  return `${reply.trimEnd()}\n\n${input.nextQuestion}`;
}
