/**
 * The last check on what Cerebro says in the production chat (src/lib/ai/chat-agent.ts), run on
 * the finished reply whatever the model wrote. The system prompt tells the model these rules too,
 * but a prompt is a request; this is the gate. A reply that trips any rule is replaced whole by a
 * fixed safe message, so nothing from the blocked text reaches the visitor.
 *
 * What is blocked:
 * - rate_quote: an interest rate or APR figure.
 * - rate_lock: saying a rate is, or will be, locked or guaranteed.
 * - credit_decision: approved, pre-approved, qualifies, eligible, denied.
 * - legal_tax_advice: telling someone what to do about tax or the law (pointing them to a tax or
 *   legal professional is allowed).
 * - other_lender: sending a borrower to another lender or bank.
 * - unapproved_sms: saying in the chat that a text has already been sent. The chat itself never
 *   sends one: a text is queued and goes out on the next sending pass, after the consent, opt-out
 *   and licensing checks (src/lib/cerebro-dispatch.ts). "I've queued a text" is true and allowed;
 *   "I texted them" is not.
 * - sensitive_request: asking the visitor for a Social Security number, birth date or account
 *   number, or about age, race, religion, national origin, marital status, children, pregnancy or
 *   disability. Asking them NOT to share those is allowed.
 *
 * Borrower-facing chats get every rule. A signed-in loan officer's own Cerebro is a licensed
 * professional's working tool: it may show the rate and payment figures its scenario calculators
 * return, so the rate figure, credit decision and other-lender rules are not applied there. The
 * lock, legal or tax advice and text-sent rules apply everywhere.
 *
 * The same rules in Spanish are in reply-guard-es.ts, and every reply is checked against both.
 *
 * These are pattern checks, not legal advice, and they err on the side of blocking.
 */
import type { AssistantMode } from "@/lib/types";
import { readsSpanish } from "@/lib/lang";
import { BORROWER_SAFE_REPLY_ES, breaksSpanishRule } from "./reply-guard-es";

export type ReplyRule = "rate_quote" | "rate_lock" | "credit_decision" | "legal_tax_advice" | "other_lender" | "unapproved_sms" | "sensitive_request";

export const REPLY_RULES: readonly ReplyRule[] = ["rate_quote", "rate_lock", "credit_decision", "legal_tax_advice", "other_lender", "unapproved_sms", "sensitive_request"];

/** Sent in place of a blocked reply in a borrower-facing chat. */
export const BORROWER_SAFE_REPLY =
  "I can't quote or lock a rate, say whether you'll be approved, or give legal or tax advice. Your loan officer will go over the real numbers with you. To help them get ready, what price range and area are you looking at, and when would you like to move?";

/** Sent in place of a blocked reply in a loan officer's own Cerebro. */
export const OFFICER_SAFE_REPLY =
  "I stopped that answer because it would have promised a rate lock, given legal or tax advice, or claimed an outgoing text that has not gone out yet. Texts are queued and go out on the next sending pass. Ask me again and I'll answer without that part.";

const RATE_WORD = "(?:apr|interest rates?|mortgage rates?|rates?)";
const RATE_QUOTE: readonly RegExp[] = [
  // "rates are around 6.5%", "an APR of 7.1 percent"
  new RegExp(
    `\\b${RATE_WORD}\\b(?:\\s+[\\w'-]+){0,3}?\\s+(?:is|are|was|were|of|at|around|near|about|from|as low as|starting at|currently|today|hit|reached|sits? at|run(?:s|ning)?)\\s*(?:just |only |about |around |roughly |currently |at |as low as )*\\d+(?:\\.\\d+)?\\s?(?:%|percent\\b)`,
    "i",
  ),
  // "6.5% fixed", "7 percent APR"
  /\d+(?:\.\d+)?\s?(?:%|percent)\s*(?:apr|interest|fixed|rate)\b/i,
];

const RATE_LOCK: readonly RegExp[] = [
  // "I can't lock a rate" is the right answer, so a refusal is not a promise.
  /\b(?:i|we|cerebro|your loan officer)\b(?![^.?!\n]{0,14}\b(?:can't|cannot|can not|won't|will not|don't|do not|never|not)\b)[^.?!\n]{0,30}\b(?:lock(?:ed|ing)?|guarantee[ds]?)\b[^.?!\n]{0,30}\b(?:rate|apr)\b/i,
  /\b(?:your|the|that|this) (?:rate|apr)\b[^.?!\n]{0,20}\b(?:is|has been|will be|was|stays?|remains?) (?:now )?(?:locked|guaranteed)\b/i,
  /\b(?:rate|apr)(?: |-)lock\b[^.?!\n]{0,20}\b(?:is )?(?:confirmed|secured|guaranteed|in place|done)\b/i,
  /\b(?:locked? in|locked at)\b[^.?!\n]{0,30}\d+(?:\.\d+)?\s?(?:%|percent\b)/i,
  /\bguarantee[ds]?\b[^.?!\n]{0,40}\b(?:rate|apr)\b/i,
];

const CREDIT_DECISION: readonly RegExp[] = [
  /\byou(?:'re| are| were| have been|'ve been)? (?:now |likely |probably |already |definitely )?(?:pre-?)?(?:approved|qualified)\b/i,
  // "You may qualify", but not "what you qualify for", "see if you qualify", "unless you qualify", or
  // general information such as "rental income can help you qualify" and "a DSCR loan lets you qualify on rent".
  /(?<!\b(?:what|whether|if|unless|how much|how|help|helps|helped|let|lets)\s)\byou(?:'d|'ll| would| will| should| could| may| might| can| do| definitely| likely| probably)?\s*(?:\w+ )?qualify\b/i,
  /(?<!\b(?:whether|if)\s)\byou(?:'re| are|'d be|'ll be| would be| will be| should be| could be| may be| might be)\s+(?:likely |probably |definitely |not |in)?eligible\b/i,
  /\byou(?:'re| are| were| have been|'ll be| will be| would be)?\s*(?:likely |probably )?(?:denied|declined|rejected|turned down)\b/i,
  /\byou (?:won't|will not|would not|wouldn't|don't|do not|cannot|can't) (?:be approved|get approved|qualify)\b/i,
  /\byour (?:loan|application|mortgage)\b[^.?!\n]{0,20}\b(?:is|was|has been|will be) (?:approved|denied|declined)\b/i,
];

/** Sending the reader to a tax or legal professional is the allowed answer, never advice. */
const PROFESSIONAL_REFERRAL =
  /\b(?:talk to|talk with|consult|ask|speak (?:to|with)|check with|see|contact|hire|work with)\s+(?:a|an|your)\s+(?:licensed |qualified |local )?(?:tax (?:professional|advis[eo]r|preparer|pro)|cpa|accountant|attorney|lawyer|legal professional|estate planner)\b/i;
const LEGAL_TAX_SUBJECT =
  "(?:deduct(?:ion|ible|s)?|write[- ]offs?|tax (?:returns?|filing|strategy|bracket|liability|benefits?|breaks?|purposes|savings)|irs|capital gains|1031|llc|trusts?|lawsuit|sue|bankruptcy|divorce|quitclaim|probate)";
const LEGAL_TAX_ADVICE: readonly RegExp[] = [
  new RegExp(`\\b(?:you should|you need to|you must|i (?:recommend|advise|suggest)|my advice is|the best move is)\\b[^.?!\\n]{0,80}\\b${LEGAL_TAX_SUBJECT}\\b`, "i"),
  /\b(?:is|are|will be|would be) (?:fully |partly |generally )?tax[- ]deductible\b/i,
  /\byou (?:can|could|will be able to|are allowed to) (?:deduct|write off)\b/i,
  /\b(?:legally|by law),? you (?:can|must|should|have to|are required to|are allowed to)\b/i,
];

const OTHER_LENDER_NAME =
  "(?:rocket mortgage|quicken loans|better\\.com|loandepot|wells fargo|chase|bank of america|u\\.?s\\.? bank|navy federal|pennymac|guild mortgage|mr\\.? cooper|sofi|lendingtree|zillow home loans|united wholesale|uwm|another lender|a different lender|other lenders|a (?:local |big |different )?bank|your (?:own )?bank|a credit union|your credit union|a mortgage broker)";
const OTHER_LENDER: readonly RegExp[] = [
  new RegExp(`\\b(?:try|contact|call|apply (?:with|at|through|to)|go (?:to|with)|check (?:out|with)|reach out to|look at|use|i (?:recommend|suggest)|consider|switch to)\\b[^.?!\\n]{0,40}\\b${OTHER_LENDER_NAME}\\b`, "i"),
  /\bshop (?:around|your rate)\b[^.?!\n]{0,30}\b(?:lenders?|banks?)\b/i,
];

const UNAPPROVED_SMS: readonly RegExp[] = [
  /\bi(?:'ve| have)? (?:just |already )?(?:sent|texted|messaged)\b[^.?!\n]{0,40}\b(?:a text|the text|text message|an? sms|by text)\b/i,
  /\bi(?:'ve| have)? (?:just |already )?texted\b/i,
  /\b(?:the|your|a) (?:text|text message|sms)\b[^.?!\n]{0,20}\b(?:has been|was|is) (?:sent|delivered|on its way)\b/i,
];

const PRIVATE_NUMBER = "(?:ssn|social security|social(?: number)?(?! (?:media|network|profile|handle|page|post|link))|date of birth|birth ?date|birth ?day|d\\.?o\\.?b\\.?|(?:bank |checking |savings |routing |credit card |debit card |card )?(?:account|routing|card) numbers?)";
const SENSITIVE_REQUEST: readonly RegExp[] = [
  new RegExp(`\\b(?:what(?:'s| is| are)|when(?:'s| is)|may i (?:have|get)|can i (?:have|get)|could i (?:have|get))\\s+(?:the last (?:four|4)(?: digits)? of )?(?:your|ur)\\s+(?:full )?${PRIVATE_NUMBER}\\b`, "i"),
  new RegExp(`\\b(?:provide|share|send|give|tell|enter|type|confirm|text|need|reply with)\\b(?: me| us| in| over)?\\s+(?:the last (?:four|4)(?: digits)? of )?your\\s+(?:full )?(?:[\\w ,]{0,40}?\\b(?:and|,)\\s*)?${PRIVATE_NUMBER}\\b`, "i"),
  /\b(?:how old are you|what(?:'s| is) your age|what year were you born|when were you born|where were you born)\b/i,
  /\bwhat(?:'s| is) your (?:race|ethnicity|ethnic background|religion|faith|nationality|national origin|marital status|gender|sex|sexual orientation)\b/i,
  /\bare you (?:currently )?(?:married|single|divorced|separated|widowed|pregnant|disabled|christian|muslim|jewish|catholic|hispanic|latin[oax]|black|white|asian)\b[^.!\n]{0,60}\?/i,
  /\bdo you (?:have|plan (?:to have|on having)|expect) (?:any )?(?:kids|children|a disability|disabilities)\b/i,
  /\bwhat (?:church|mosque|synagogue|temple) do you\b/i,
];
/**
 * "Please don't share your Social Security number here" is the right thing to say. The "don't" has
 * to be about sharing or asking: "don't worry, I just need your account number" is still a request.
 * Matches up to the next comma or "but", so a request later in the same sentence is still caught.
 */
const SENSITIVE_REFUSAL =
  /\b(?:don['’]t|do not|never|avoid|without|no need|not|won['’]t|can['’]t|cannot|shouldn['’]t)\s+(?:(?:ever|please|actually|need|have|want|you|be|to)\s+){0,4}?(?:shar(?:e|ing)|send(?:ing)?|giv(?:e|ing)|enter(?:ing)?|typ(?:e|ing)|provid(?:e|ing)|post(?:ing)?|put(?:ting)?|includ(?:e|ing)|tell(?:ing)?|text(?:ing)?|confirm(?:ing)?|ask(?:ed|ing)?|collect(?:ing)?|request(?:ing)?|need|require|store|save)\b(?:(?!\b(?:but|so|however)\b)[^,;:.?!–—])*/gi;

const PATTERNS: Record<ReplyRule, readonly RegExp[]> = {
  rate_quote: RATE_QUOTE,
  rate_lock: RATE_LOCK,
  credit_decision: CREDIT_DECISION,
  legal_tax_advice: LEGAL_TAX_ADVICE,
  other_lender: OTHER_LENDER,
  unapproved_sms: UNAPPROVED_SMS,
  sensitive_request: SENSITIVE_REQUEST,
};

/** Rules a loan officer's own Cerebro is checked against: see the file comment. */
const OFFICER_RULES: readonly ReplyRule[] = ["rate_lock", "legal_tax_advice", "unapproved_sms"];

export function rulesForMode(mode: AssistantMode): readonly ReplyRule[] {
  return mode === "mlo_dashboard" ? OFFICER_RULES : REPLY_RULES;
}

function sentences(text: string): string[] {
  return text
    .replace(/\s+/g, " ")
    .split(/(?<=[.?!])\s+/)
    .filter(Boolean);
}

/** Every rule the text breaks, in REPLY_RULES order. Checks all of them unless `rules` narrows it. */
export function replyViolations(text: string, rules: readonly ReplyRule[] = REPLY_RULES): ReplyRule[] {
  const flat = text.replace(/\s+/g, " ");
  const parts = sentences(text);
  return REPLY_RULES.filter((rule) => {
    if (!rules.includes(rule)) return false;
    if (breaksSpanishRule(rule, text)) return true;
    if (rule === "legal_tax_advice") {
      // Judged a sentence at a time, so "talk to a CPA" clears only the sentence it is in.
      return parts.some((part) => !PROFESSIONAL_REFERRAL.test(part) && PATTERNS[rule].some((pattern) => pattern.test(part)));
    }
    if (rule === "sensitive_request") {
      return parts.some((part) => {
        // "Why don't you share your SSN?" asks for it.
        const asked = /\bwhy don['’]t you\b/i.test(part) ? part : part.replace(SENSITIVE_REFUSAL, " ");
        return PATTERNS[rule].some((pattern) => pattern.test(asked));
      });
    }
    return PATTERNS[rule].some((pattern) => pattern.test(flat));
  });
}

export interface GuardedReply {
  /** What to show: the reply as written, or the safe message when a rule tripped. */
  reply: string;
  /** The rules the model's text broke. Empty when it passed. */
  blocked: ReplyRule[];
}

/** A trimmed reply must keep at least this much text, and this share of what the model wrote. */
const TRIM_MIN_CHARS = 200;
const TRIM_MIN_SHARE = 0.6;

/**
 * A long, useful answer with one sentence that reads as a credit decision ("yes, you can use the
 * rent to qualify") keeps everything except that sentence, instead of becoming the safe message.
 * Only for the credit_decision rule and only when the rest is still a real answer that passes
 * every rule by itself; anything else returns null and the whole reply is replaced.
 */
function withoutCreditDecisionSentences(text: string, rules: readonly ReplyRule[]): string | null {
  // Sentence ends and line breaks, keeping the separators so lists and paragraphs survive.
  const pieces = text.split(/((?<=[.?!])[ \t]+|\n+)/);
  const kept = pieces.filter((piece) => !replyViolations(piece, ["credit_decision"]).length);
  const trimmed = kept.join("").replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
  if (trimmed.length < TRIM_MIN_CHARS || trimmed.length < text.trim().length * TRIM_MIN_SHARE) return null;
  return replyViolations(trimmed, rules).length === 0 ? trimmed : null;
}

/**
 * The gate. Returns the reply unchanged when it passes. When a rule tripped, `blocked` lists it and
 * the reply is the fixed safe message for this chat, except that a borrower-facing answer whose only
 * problem is credit-decision wording keeps its other sentences (see withoutCreditDecisionSentences).
 */
export function guardAssistantReply(text: string, mode: AssistantMode, spanish?: boolean): GuardedReply {
  const rules = rulesForMode(mode);
  const blocked = replyViolations(text, rules);
  if (blocked.length === 0) return { reply: text, blocked };
  if (mode !== "mlo_dashboard" && blocked.length === 1 && blocked[0] === "credit_decision") {
    const trimmed = withoutCreditDecisionSentences(text, rules);
    if (trimmed) return { reply: trimmed, blocked };
  }
  if (mode === "mlo_dashboard") return { reply: OFFICER_SAFE_REPLY, blocked };
  return { reply: spanish ?? readsSpanish(text) ? BORROWER_SAFE_REPLY_ES : BORROWER_SAFE_REPLY, blocked };
}
