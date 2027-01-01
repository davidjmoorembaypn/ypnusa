/**
 * Takes Social Security numbers, birth dates and financial account numbers out of text before it is
 * saved or sent to the AI provider. Cerebro never asks for these, but people type them anyway.
 *
 * Names, email addresses and phone numbers are kept on purpose: they are what a borrower gives so
 * the loan officer can reach them. So are ZIP codes, prices, loan amounts and NMLS IDs.
 *
 * Pattern checks only: they catch the usual ways people write these numbers, not every possible one.
 */

export type SensitiveKind = "ssn" | "birth_date" | "account_number";

export const SSN_REMOVED = "[Social Security number removed]";
export const BIRTH_DATE_REMOVED = "[birth date removed]";
export const ACCOUNT_REMOVED = "[account number removed]";

export interface CleanedText {
  text: string;
  /** What was taken out, without the values. Empty when the text was already clean. */
  removed: SensitiveKind[];
}

/** Separators people and phones put between groups of digits, including "smart" dashes. */
const SEP = "[-.\\s\\u2010-\\u2015\\u2212]";
const MONTH = "(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)";
const DATE =
  `(?:\\d{1,2}\\s?[-/.\\s]\\s?\\d{1,2}\\s?[-/.\\s]\\s?(?:\\d{4}|\\d{2})|\\d{4}[-/.]\\d{1,2}[-/.]\\d{1,2}|` +
  `${MONTH}\\.?\\s+\\d{1,2}(?:st|nd|rd|th)?,?\\s+\\d{4}|\\d{1,2}(?:st|nd|rd|th)?\\s+(?:of\\s+)?${MONTH}\\.?,?\\s+\\d{4})`;

const SSN_LABEL = "(?:ssn|ss\\s?#|s\\.s\\.n\\.?|ss\\s(?:number|num|no)|social security(?: number| num| no\\.?| #)?|social(?: number| #)?|itin|tax(?:payer)? id(?:entification)?(?: number)?)";
/** The words inside "[account number removed]" are ours, not a label for the number after them. */
const NOT_MARKER = "(?<!\\[)";
/** An email address keeps its digits: "jane123456789@example.com". */
const NOT_IN_EMAIL = "(?![\\w.+-]*@)";
/** Up to 30 characters with no digit and none of our markers between a label and its number ("my social is: "). */
const GAP = "[^\\d\\n[]{0,30}?";

const SSN_FORMATTED = new RegExp(`(?<![\\d$-])\\d{3}${SEP}{1,3}\\d{2}${SEP}{1,3}\\d{4}(?![\\d-])`, "g");
/** Exactly nine digits in a row, not an amount. No phone number, ZIP code or price is written this way. */
const SSN_BARE = new RegExp(`(?<![\\d$#+.,/-])(?<!\\$\\s)\\d{9}(?![\\d%]|[.,]\\d)${NOT_IN_EMAIL}`, "g");
/** After a label: nine digits spaced any way, or just the last four. A 10-digit phone number is left alone. */
const SSN_LABELLED = new RegExp(`(\\b${NOT_MARKER}${SSN_LABEL}\\b${GAP})((?:\\d${SEP}?){8}\\d|\\d{4})(?!${SEP}?\\d)`, "gi");
const SSN_LAST_FOUR = new RegExp(`(?<!\\d${SEP}?)\\d{4}(?!\\d)(\\s+(?:is|are|=)\\b[^\\d\\n[]{0,40}\\b${NOT_MARKER}${SSN_LABEL}\\b)`, "gi");

const BIRTH_LABEL = "(?:d\\.?o\\.?b\\.?|date of birth|birth\\s?date|birth\\s?day|b-?day|born(?: on| in)?)";
const BIRTH_AFTER_LABEL = new RegExp(`(\\b${NOT_MARKER}${BIRTH_LABEL}(?![a-z])${GAP})(${DATE}|(?:19|20)\\d{2}\\b|\\d{6}(?:\\d{2})?\\b|${MONTH}\\.?\\s+\\d{1,2}(?:st|nd|rd|th)?\\b)`, "gi");
const BIRTH_BEFORE_LABEL = new RegExp(`(?<!\\d)(${DATE})(?!\\d)([^\\d\\n[]{0,25}\\b${NOT_MARKER}${BIRTH_LABEL}(?![a-z]))`, "gi");
const WHOLE_DATE = new RegExp(`^\\W*(?:it'?s\\s+)?(${DATE})\\W*$`, "i");
const ADULT_YEARS = 18;

const CARD = /(?<!\d)(?:\d{4}[- ]\d{4}[- ]\d{4}[- ]\d{1,7}|\d{4}[- ]\d{6}[- ]\d{5})(?!\d)/g;
/** 12 to 19 digits in a row: a card or bank account. An international number starts with "+". */
const LONG_RUN = new RegExp(`(?<![\\d$+.,])(?<!\\$\\s)\\d{12,19}(?!\\d)${NOT_IN_EMAIL}`, "g");
const ACCOUNT_LABEL =
  "(?:(?:bank|checking|savings|brokerage|credit card|debit card|card|routing|loan|aba|iban|acct|account)\\s*(?:account|acct)?\\s*(?:number|num|no\\.|#)|routing|acct)";
const ACCOUNT_LABELLED = new RegExp(`(\\b${NOT_MARKER}${ACCOUNT_LABEL}(?![a-z])[^\\d\\n$[]{0,20}?)(\\d(?:[- ]?\\d){5,18})(?![\\d,%]|\\.\\d)`, "gi");

/** "My account is 0012345678": with no "number" said, only a long run right after it counts, so a balance is kept. */
const ACCOUNT_PLAIN = /(\b(?<!\[)accounts?(?:\s+(?:is|was))?\s*[:=-]?\s*)\d{7,17}(?![\d,%]|\.\d)/gi;

/** The year a date is in; a two-digit year counts as the most recent one that is not in the future. */
function yearOf(date: string, now: Date): number | undefined {
  const four = /(?:19|20)\d{2}/.exec(date);
  if (four) return Number(four[0]);
  const two = /(\d{2})\s*$/.exec(date);
  if (!two) return undefined;
  const century = Math.floor(now.getUTCFullYear() / 100) * 100;
  const year = century + Number(two[1]);
  return year > now.getUTCFullYear() ? year - 100 : year;
}

export function removeSensitiveData(input: string, now: Date = new Date()): CleanedText {
  const removed = new Set<SensitiveKind>();
  const mark = (kind: SensitiveKind, label: string) => {
    removed.add(kind);
    return label;
  };
  let text = input;

  // A message that is nothing but a date at least 18 years back answers "when were you born?".
  // A move date or closing date is never that old.
  const only = WHOLE_DATE.exec(text);
  if (only) {
    const year = yearOf(only[1], now);
    if (year !== undefined && now.getUTCFullYear() - year >= ADULT_YEARS) return { text: BIRTH_DATE_REMOVED, removed: ["birth_date"] };
  }

  text = text
    .replace(BIRTH_AFTER_LABEL, (_all, label: string) => `${label}${mark("birth_date", BIRTH_DATE_REMOVED)}`)
    .replace(BIRTH_BEFORE_LABEL, (all, date: string, label: string) => {
      // "closing 3/15/2027, born in 1985": a date from last year on is a closing or move date, not the birthday.
      const year = yearOf(date, now);
      return year !== undefined && year < now.getUTCFullYear() - 1 ? `${mark("birth_date", BIRTH_DATE_REMOVED)}${label}` : all;
    })
    .replace(SSN_LABELLED, (_all, label: string) => `${label}${mark("ssn", SSN_REMOVED)}`)
    .replace(SSN_LAST_FOUR, (_all, label: string) => `${mark("ssn", SSN_REMOVED)}${label}`)
    .replace(CARD, () => mark("account_number", ACCOUNT_REMOVED))
    .replace(ACCOUNT_LABELLED, (_all, label: string) => `${label}${mark("account_number", ACCOUNT_REMOVED)}`)
    .replace(ACCOUNT_PLAIN, (_all, label: string) => `${label}${mark("account_number", ACCOUNT_REMOVED)}`)
    .replace(LONG_RUN, () => mark("account_number", ACCOUNT_REMOVED))
    .replace(SSN_FORMATTED, () => mark("ssn", SSN_REMOVED))
    .replace(SSN_BARE, () => mark("ssn", SSN_REMOVED));

  return { text, removed: [...removed] };
}

/** Just the cleaned text, for the places that only store or forward it. */
export function scrubSensitive(text: string): string {
  return removeSensitiveData(text).text;
}

/** Added to the model's instructions for a turn whose message had something taken out. */
export const SENSITIVE_REMOVED_DIRECTIVE =
  "\n\nThe visitor's last message contained a Social Security number, birth date or account number. It was removed before saving and you cannot see it. In one short sentence, ask them not to share those details in this chat and say their loan officer will collect them securely if they are needed. Never ask for it again. Then carry on with your normal next question.";
