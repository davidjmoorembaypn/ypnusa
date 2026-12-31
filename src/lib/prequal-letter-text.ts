import type { LoanOfficerRecord } from "@/lib/types";

/**
 * The words of a prequalification letter, in one place: used by the letter desk
 * (src/lib/prequal-letter.ts) and by Cerebro's officer chat (src/lib/ai/follow-up-tools.ts). The
 * amount, program and dates always come from the loan officer. State disclosures are added after.
 */

export const LETTER_PROGRAMS = ["Conventional", "FHA", "VA", "USDA", "Jumbo", "DSCR", "Other"] as const;
export const LETTER_DAYS = [30, 60, 90, 120] as const;

export const NOT_A_COMMITMENT =
  "This letter is not a commitment to lend or a loan approval. Final approval depends on verification of income, assets and credit, an acceptable appraisal and title, and the property meeting program guidelines. Terms may change.";

export interface LetterTerms {
  /** Dollars. The loan officer's own number, never worked out here. */
  amount: number;
  program: (typeof LETTER_PROGRAMS)[number];
  validDays: number;
  city?: string;
}

export function parseLetterTerms(raw: unknown): { ok: true; terms: LetterTerms } | { ok: false; problem: string } {
  const input = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  const amount = typeof input.amount === "number" ? Math.round(input.amount) : Number.NaN;
  if (!(amount >= 10_000 && amount <= 10_000_000)) return { ok: false, problem: "Enter the highest price you are comfortable with, from $10,000 to $10,000,000." };
  const program = LETTER_PROGRAMS.find((item) => item === input.program);
  if (!program) return { ok: false, problem: "Pick the loan program." };
  const validDays = LETTER_DAYS.find((item) => item === input.validDays);
  if (!validDays) return { ok: false, problem: "Pick how long the letter is good for." };
  const city = typeof input.city === "string" ? input.city.replace(/\s+/g, " ").trim().slice(0, 60) : "";
  return { ok: true, terms: { amount, program, validDays, ...(city ? { city } : {}) } };
}

const longDate = (date: Date) => date.toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric", timeZone: "UTC" });

export function composePrequalLetter(input: {
  borrower: string;
  officer: Pick<LoanOfficerRecord, "name" | "company" | "nmlsId" | "phone" | "email">;
  terms: LetterTerms;
  now: Date;
  /** Shown in place of a missing NMLS ID, for the officer to fill in. */
  nmlsPlaceholder?: string;
}): { text: string; mustKeep: string[] } {
  const { borrower, officer, terms, now } = input;
  const price = `$${terms.amount.toLocaleString("en-US")}`;
  const until = `Valid through: ${longDate(new Date(now.getTime() + terms.validDays * 86_400_000))}`;
  const nmls = `NMLS #${officer.nmlsId || input.nmlsPlaceholder || ""}`;
  const text = [
    longDate(now),
    "",
    "Prequalification Letter",
    "",
    `Borrower: ${borrower}`,
    `Maximum purchase price: ${price}`,
    `Loan program: ${terms.program}`,
    terms.city ? `Property area: ${terms.city}` : null,
    until,
    "",
    `Based on a preliminary review of information provided by the borrower, ${borrower} is prequalified for a home purchase up to the amount above under the program listed.`,
    "",
    NOT_A_COMMITMENT,
    "",
    `${officer.name}${officer.company ? `, ${officer.company}` : ""}`,
    [nmls, officer.phone, officer.email].filter(Boolean).join(" | "),
    "Equal Housing Opportunity",
  ]
    .filter((line): line is string => line !== null)
    .join("\n");
  return { text, mustKeep: [borrower, `Maximum purchase price: ${price}`, until, NOT_A_COMMITMENT, officer.name, nmls, "Equal Housing Opportunity"] };
}
