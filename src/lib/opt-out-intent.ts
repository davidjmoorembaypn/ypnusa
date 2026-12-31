import type { ConsentChannel } from "./types";

/**
 * Reads an opt-out written in ordinary words ("don't text me", "wrong number", "not interested"),
 * for replies that are not one of the carrier keywords (STOP and the rest: src/lib/consent.ts).
 *
 * Fixed rules, no AI: the same words always give the same answer. When a message sounds like an
 * objection but isn't clear, the answer is "unclear", which pauses outreach until the loan officer
 * has read it (src/lib/opt-out.ts). This is a safety net, not legal advice.
 */

export type OptOutKind =
  /** Asked not to be contacted, on the channels listed. */
  | "stop"
  /** The phone belongs to somebody else. */
  | "wrong_number"
  /** Doesn't want the loan or the follow-ups. */
  | "not_interested"
  /** Might be an opt-out: a person has to read it. */
  | "unclear";

export interface OptOutIntent {
  kind: OptOutKind;
  /** The channels it takes away. Empty for "unclear". */
  channels: ConsentChannel[];
}

/** "reply" is a text to our number, "call" is a phone call with Cerebro, "chat" is Cerebro on a web page. */
export type OptOutPlace = "reply" | "call" | "chat";

const PHONE: ConsentChannel[] = ["sms", "call", "ai_voice"];
const VOICE: ConsentChannel[] = ["call", "ai_voice"];
const EVERYTHING: ConsentChannel[] = ["sms", "call", "email", "ai_voice"];
/** What goes out without a person writing it. The officer may still pick up the phone. */
const AUTOMATED: ConsentChannel[] = ["sms", "email", "ai_voice"];

const VERB = "(?:text|txt|sms|message|messages|msg|call|calls|phone|ring|contact|email|emails|e mail|reach out(?: to)?|bother)";
const GERUND = "(?:texting|txting|messaging|calling|phoning|contacting|emailing|bothering|spamming|harassing|reaching out(?: to)?)";
const VERBS = `${VERB}(?: (?:or|and|nor) (?:dont )?${VERB})*`;
const GERUNDS = `${GERUND}(?: (?:or|and) ${GERUND})*`;
const TARGET = "(?:me|us|here|this (?:number|phone|line|cell)|my (?:phone|number|cell|house|line|wife|husband))";
/** Nothing else follows, or only words that don't change the meaning. */
const DONE = "(?= *$| (?:again|anymore|any more|ever|please|thanks|thank you|back|period|or|and|im|i am|ill|i will|its|this|just|only|instead|you|we|at all|text|email)\\b)";
/** "Don't call me until 5" is about when, not whether. In "don't call me, email me tomorrow" the time belongs to the email. */
const TIMING = /\b(?:until|till|before|after|now|right now|today|tonight|tomorrow|at work|during|while|yet|unless|if|when|on (?:weekends?|sundays?|saturdays?)|this (?:week|morning|afternoon|evening)|so (?:early|late))\b/;

const OTHER_CONTACT = new RegExp(`\\b(?:${VERB}|${GERUND})\\b`);

const STOP_REQUESTS: readonly RegExp[] = [
  new RegExp(`(?<!\\b(?:why|i|you|they|we|he|she|who|if|people|lenders|banks) )\\b(?:do not|dont|never|please no|no more|quit|cease)(?: you)?(?: ever)?(?: please)? (${VERBS})(?: ${TARGET}|${DONE})`),
  new RegExp(`\\b(?:stop|quit|cease|no more)(?: with)?(?: the| all| all the| your| these)? (${GERUNDS}|(?:texts?|calls?|messages?|emails?)(?: (?:or|and) (?:texts?|calls?|messages?|emails?))*)(?: ${TARGET}|${DONE})`),
  new RegExp(`\\bstop sending(?: me| us)?(?: these| the| any| all| more| your)* (texts?|messages?|emails?|text messages?|stuff)\\b`),
  new RegExp(`\\b(?:do not|dont) (?:want|need)(?: to (?:get|receive|be getting))?(?: any| any more| anymore| more| these| your| the)* (texts?|calls?|messages?|emails?|phone calls?|text messages?)\\b`),
  new RegExp(`\\b(?:do not|dont) want (?:to be |you to |you )(contacted|called|texted|messaged|emailed|calling|texting|contact|call|text|email|message)\\b`),
];

const LOAN_THING = "(?:the |our |my |his |her |their )?(?:loan|mortgage|title|deed|note|account|application|house|property|lease)";
const MINE = "(?:me|us|my (?:number|name|info|information|phone|details)|this number)";
const STOP_ALL: readonly RegExp[] = [
  new RegExp(`\\b(?:take|remove|delete|get|drop) ${MINE} (?:off|from|out)(?: of)?(?: *$| (?!${LOAN_THING}\\b))`),
  new RegExp(`\\b(?:remove|delete) ${MINE}(?: *$| (?:please|now|thanks|thank you)\\b)`),
  /(?<!\b(?:dont|not|never|didnt) )\bunsubscribe\b/,
  /\b(?:how do i |i want to |id like to |please |i )?(?:opt|opting)(?: me| us)? out(?= *$| (?:please|of (?:this|these|your|all|texts?|calls?|messages?|emails?|getting|receiving|marketing)))/,
  /\bleave (?:me|us) alone\b/,
  /\blose my number\b/,
  /\b(?:do not|dont) (?:want|need) to hear from you\b/,
  /\b(?:fuck|piss|bugger) off\b/,
  /\b(?:put|add) (?:me|us|this number) (?:on|to) (?:your |the )?do not (?:call|contact|text)\b/,
  /\bno me (?:contacte|contacten|contactes|moleste|molesten)\b/,
  /\b(?:quiteme|quitenme|borreme|borrenme) de\b/,
];

const SPANISH_STOP: ReadonlyArray<{ pattern: RegExp; channels: ConsentChannel[] }> = [
  { pattern: /\bno me (?:llame|llamen|llames|marque|marquen|escriba|escriban|escribas|mande|manden|mandes|envie|envien|textee|texteen)\b/, channels: PHONE },
  { pattern: /\bdeje(?:n)? de (?:llamar|llamarme|escribir|escribirme|mandar|mandarme|enviar|enviarme|textear|textearme)\b/, channels: PHONE },
];

const WRONG_NUMBER: readonly RegExp[] = [
  /(?<!\b(?:not|isnt|if|this the|hope) (?:the |a )?)\bwrong (?:number|person|phone|guy|lady)\b/,
  /\bnumero equivocado\b/,
  /\b(?:no one|nobody|no body) (?:here )?(?:by|with|named|called) (?:that name|\w+)(?: here| lives here)?\b/,
  /\b(?:this is not|this isnt|not) (?:his|her|their) (?:number|phone|cell)\b/,
  /\bthis (?:is not|isnt) \w+(?:s)? (?:number|phone|cell)\b/,
];

const NOT_INTERESTED: readonly RegExp[] = [
  /\b(?:not|no longer|never|isnt|arent) (?:\w+ )?interested\b/,
  /\bno (?:estoy|estamos) interesad[oa]s?\b/,
  /\bno (?:me|nos) interesa\b/,
  /\b(?:i|we)(?:ve| have)? (?:already )?(?:went|gone|going|signed) with (?:someone|somebody|another|a different)\b/,
  /\b(?:already|just) (?:closed|bought (?:a|the|our|my) (?:house|home|place)|have a lender|have a loan officer|got a loan)\b/,
];
const NOT_INTERESTED_WHOLE = /^(?:no|nope|nah|no thanks|no thank you|no ty|nope thanks|im good|im good thanks|im all set|all set|pass|no gracias)$/;
/** In a web chat "not interested in an ARM" is about the product, so only the bare phrase counts. */
const NOT_INTERESTED_CHAT = /^(?:(?:sorry|thanks|thank you|no|hi|hello) )?(?:im |i am |we are |were )?(?:not|no longer) interested(?: anymore| any more| at all| thanks| thank you| sorry)?$/;

const MAYBE: readonly RegExp[] = [
  /\bstop\b(?! by| in| at| over| light| and shop)/,
  /\b(?:spam|scam|scammer|harass\w*|annoying|go away|enough|quit it|knock it off)\b/,
  /\b(?:report(?:ing)?|block(?:ing)?|sue|suing) (?:you|this)\b/,
  /\b(?:my (?:lawyer|attorney)|legal action|do not call list)\b/,
  /\bwho (?:is this|are you|dis|gave you)\b/,
  /\b(?:how|where) (?:did|do) you (?:get|have) (?:my|this)\b/,
  /\bwhy are you (?:texting|calling|contacting|messaging|emailing)\b/,
  /\b(?:no|not) (?:consent|permission)\b/,
  /\bwrong (?:number|person)\b/,
  new RegExp(`\\bremove (?:me|my|this)\\b(?!.{0,20}\\bfrom ${LOAN_THING}\\b)`),
];

/** "text me instead", "email is fine", "you can call": a way of contact they still want. */
const STILL_OK = /\b(?:just|only|instead|please|rather|prefer|can|better|ok to|fine to|okay to)(?: you)?(?: can)?(?: just| only)? (text|txt|message|email|call)\b|\b(text|texts|txt|message|email|emails|call|calls|calling|texting|emailing)(?: (?:me|us))? (?:instead|only|is (?:fine|ok|okay|best|better)|works|are (?:fine|ok|okay))\b/g;

function normalize(text: string): string {
  return text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/['’‘`]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function channelsNamed(words: string): ConsentChannel[] {
  if (/contact|reach|bother|harass|spam|stuff/.test(words)) return EVERYTHING;
  const named = new Set<ConsentChannel>();
  // Someone who says "don't text me" has asked us to leave their phone alone, calls included.
  if (/text|txt|sms|messag|msg|call|phon|ring/.test(words)) PHONE.forEach((channel) => named.add(channel));
  if (/e ?mail/.test(words)) named.add("email");
  return EVERYTHING.filter((channel) => named.has(channel));
}

/** Takes back only what was named when the same message says another way is fine. */
function withoutPreferred(channels: ConsentChannel[], words: string, rest: string): ConsentChannel[] {
  let kept = channels;
  for (const match of rest.matchAll(STILL_OK)) {
    const wanted = match[1] ?? match[2] ?? "";
    const ok: ConsentChannel[] = /mail/.test(wanted) ? ["email"] : /call/.test(wanted) ? VOICE : ["sms"];
    // Never hand back something the same sentence refused ("don't call or text me, just call my wife").
    const refused = /call|phon|ring/.test(words) ? VOICE : [];
    const refusedText = /text|txt|sms|messag|msg/.test(words) ? (["sms"] as ConsentChannel[]) : [];
    kept = kept.filter((channel) => !ok.includes(channel) || refused.includes(channel) || refusedText.includes(channel));
  }
  return kept;
}

/** Whether the words after a refusal say when, rather than whether, with no other way of contact named first. */
function aboutTiming(after: string): boolean {
  const near = after.slice(0, 25);
  const time = TIMING.exec(near);
  return time !== null && !OTHER_CONTACT.test(near.slice(0, time.index));
}

/** Null when the message is not an opt-out. */
export function classifyOptOut(text: string, place: OptOutPlace = "reply"): OptOutIntent | null {
  const said = normalize(text).slice(0, 1000);
  if (!said) return null;

  if (STOP_ALL.some((pattern) => pattern.test(said))) return { kind: "stop", channels: EVERYTHING };

  // Every refusal counts: "Don't call me. Don't email me." is two.
  const refused: string[] = [];
  let rest = said;
  let timed = false;
  for (const pattern of STOP_REQUESTS) {
    for (const match of said.matchAll(new RegExp(pattern.source, "g"))) {
      if (aboutTiming(said.slice(match.index + match[0].length))) {
        timed = true;
        continue;
      }
      refused.push(match[1]);
      rest = rest.replace(match[0], " ");
    }
  }
  if (refused.length > 0) {
    const words = refused.join(" ");
    const channels = withoutPreferred(channelsNamed(words), words, rest);
    if (channels.length > 0) return { kind: "stop", channels };
  }
  if (timed) return place === "chat" ? null : { kind: "unclear", channels: [] };
  const spanish = SPANISH_STOP.find(({ pattern }) => pattern.test(said));
  if (spanish) return { kind: "stop", channels: spanish.channels };

  if (place === "chat") {
    // On a web page "wrong number" is someone correcting what they typed.
    return NOT_INTERESTED_CHAT.test(said) ? { kind: "not_interested", channels: AUTOMATED } : null;
  }

  if (WRONG_NUMBER.some((pattern) => pattern.test(said))) return { kind: "wrong_number", channels: PHONE };
  // On a call, a bare "no" answers the question Cerebro just asked.
  if (place === "reply" && NOT_INTERESTED_WHOLE.test(said)) return { kind: "not_interested", channels: AUTOMATED };
  if (NOT_INTERESTED.some((pattern) => pattern.test(said))) {
    // "Not interested right now, maybe in spring" or "...in FHA but what about VA?": a person decides.
    return /\b(?:but|right now|at the moment|yet|maybe|however|not that)\b/.test(said) ? { kind: "unclear", channels: [] } : { kind: "not_interested", channels: AUTOMATED };
  }
  return MAYBE.some((pattern) => pattern.test(said)) ? { kind: "unclear", channels: [] } : null;
}
