import { visibleText } from "@/lib/seo/html-text";

/** Fewest questions worth emitting as FAQPage data. */
export const BODY_FAQ_MIN = 2;
/** Most questions emitted for one post (Google shows only a few; long lists add nothing). */
export const BODY_FAQ_MAX = 10;

const FAQ_HEADING = /\b(FAQs?|Frequently Asked Questions|Common Questions)\b/i;

/**
 * Kept out of FAQPage data even when they are visible on the page: prices and rates (they change,
 * and structured data gets quoted out of context), promises of results, license numbers, review
 * claims, links to retired pages, and answers too short or too long to stand alone.
 */
const SKIP_PATTERNS: ReadonlyArray<[RegExp, string]> = [
  [/\$\s?\d/, "price"],
  [/\d\s?%|\bpercent\b|\bAPR\b|\binterest rate/i, "rate or percentage"],
  [/guarantee|promise|\bensures?\b|predictable|risk-free/i, "promise"],
  [/\bNMLS\b|\bDRE\b|#\s?\d{5,}/i, "license number"],
  [/\breview(ed|er)\b/i, "review claim"],
  [/\.html\b|https?:\/\//i, "raw link"],
  [/\b(we|our team) (will|can) (get|close|rank)/i, "promise"],
];

export interface BodyFaqResult {
  kept: { q: string; a: string }[];
  skipped: { q: string; reason: string }[];
}

interface Heading {
  level: number;
  text: string;
  start: number;
  end: number;
}

function headings(html: string): Heading[] {
  const out: Heading[] = [];
  const re = /<h([2-4])\b[^>]*>([\s\S]*?)<\/h\1>/gi;
  for (let m = re.exec(html); m; m = re.exec(html)) {
    out.push({ level: Number(m[1]), text: visibleText(m[2]), start: m.index, end: m.index + m[0].length });
  }
  return out;
}

/** Questions every imported post repeats word for word ("FAQ for loan officers"); they say nothing about the post itself. */
export const BOILERPLATE_QUESTIONS: ReadonlySet<string> = new Set([
  "Is this advice only for new MLOs?",
  "Do I still need Realtor partners if I use YPN USA?",
  "Is YPN USA a shared lead marketplace?",
  "How fast can I start?",
  "What does it cost?",
  "Who is responsible for compliance?",
]);

/**
 * Visible questions kept out of FAQPage data after reading them: their answers overstate what a
 * ZIP code or the product does, or only make sense next to the text above them.
 */
export const EXCLUDED_QUESTIONS: Readonly<Record<string, string>> = {
  "How does ZIP-code exclusivity help with refinance leads specifically?": "overstates ZIP exclusivity",
  "Does YPN USA sell probate leads directly?": "overstates ZIP exclusivity",
  "Will exclusive ZIP territory actually fix slow speed-to-lead?": "promises a result",
  "How do I decide my marketing budget split if I’ve never tracked it before?": "refers to text above it",
};

/** A heading that ends in "?" but is a call to action, not a question someone asks. */
const CALL_TO_ACTION = /^(ready|want|need help|looking for)\b/i;

/** First paragraph after `from` and before `to`, as visible text. */
function firstParagraph(html: string, from: number, to: number): string {
  const m = /<p\b[^>]*>([\s\S]*?)<\/p>/i.exec(html.slice(from, to));
  return m ? visibleText(m[1]) : "";
}

/**
 * Questions and answers copied from the FAQ sections already visible in a post's body: each
 * question heading (ending in "?") under an "FAQ" / "Frequently Asked Questions" heading, and the
 * first paragraph under it, word for word.
 */
export function extractBodyFaq(html: string): BodyFaqResult {
  const all = headings(html);
  const kept: BodyFaqResult["kept"] = [];
  const skipped: BodyFaqResult["skipped"] = [];
  const seen = new Set<string>();
  const consider = (q: string, a: string) => {
    const key = q.toLowerCase();
    if (seen.has(key)) return;
    seen.add(key);
    if (BOILERPLATE_QUESTIONS.has(q)) {
      skipped.push({ q, reason: "repeated on every imported post" });
      return;
    }
    if (EXCLUDED_QUESTIONS[q]) {
      skipped.push({ q, reason: EXCLUDED_QUESTIONS[q] });
      return;
    }
    if (CALL_TO_ACTION.test(q)) {
      skipped.push({ q, reason: "call to action" });
      return;
    }
    if (a.length < 40) {
      skipped.push({ q, reason: "answer too short or not a paragraph" });
      return;
    }
    if (a.length > 900) {
      skipped.push({ q, reason: "answer too long" });
      return;
    }
    const hit = SKIP_PATTERNS.find(([re]) => re.test(q) || re.test(a));
    if (hit) {
      skipped.push({ q, reason: hit[1] });
      return;
    }
    kept.push({ q, a });
  };
  all.forEach((section, i) => {
    if (!FAQ_HEADING.test(section.text) || section.text.endsWith("?")) return;
    let end = html.length;
    for (let j = i + 1; j < all.length; j++) {
      if (all[j].level <= section.level) {
        end = all[j].start;
        break;
      }
      const question = all[j];
      if (question.level !== section.level + 1 || !question.text.endsWith("?")) continue;
      consider(question.text, firstParagraph(html, question.end, all[j + 1]?.start ?? html.length));
    }
    // Inline style: <p><strong>Q: Question?</strong><br>A: Answer</p>
    const inline = /<p\b[^>]*>\s*<(strong|b)>([\s\S]*?)<\/\1>([\s\S]*?)<\/p>/gi;
    const body = html.slice(section.end, end);
    for (let m = inline.exec(body); m; m = inline.exec(body)) {
      const q = visibleText(m[2]).replace(/^Q[:.]\s*/i, "");
      if (!q.endsWith("?")) continue;
      consider(q, visibleText(m[3]).replace(/^A[:.]\s*/i, ""));
    }
  });
  return { kept: kept.slice(0, BODY_FAQ_MAX), skipped };
}
