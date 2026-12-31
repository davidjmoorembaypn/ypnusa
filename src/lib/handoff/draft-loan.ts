/**
 * What a loan officer types to turn a borrower's answers into a draft loan file: the few things a
 * loan application (Form 1003) starts with that a borrower chat doesn't settle. Used once to make the
 * download and never stored.
 *
 * Income and Social Security number are not asked for, on purpose. With the name, address, value and
 * loan amount they are the six items that make a loan application (12 CFR 1026.2(a)(3)), which has to
 * happen in the loan officer's own system.
 */
export interface DraftLoan {
  firstName: string;
  lastName: string;
  street?: string;
  city?: string;
  /** Purchase price, or the home's estimated value on a refinance. */
  homeValueUsd?: number;
  loanAmountUsd?: number;
}

export type DraftLoanField = keyof DraftLoan;
export type DraftLoanParse = { ok: true; draft: DraftLoan } | { ok: false; field: DraftLoanField; error: string };

const MAX_USD = 50_000_000;

function text(value: unknown, max: number): string {
  return typeof value === "string" ? value.replace(/[\u0000-\u001f\u007f<>]/g, " ").replace(/\s+/g, " ").trim().slice(0, max) : "";
}

/** Empty is fine; anything else has to be whole or decimal dollars. */
function dollars(value: unknown): number | undefined | null {
  if (value === undefined || value === null || value === "") return undefined;
  const n = Number(String(value).replace(/[$,\s]/g, ""));
  return Number.isFinite(n) && n >= 1_000 && n <= MAX_USD ? Math.round(n) : null;
}

export function parseDraftLoan(raw: Record<string, unknown>): DraftLoanParse {
  const fail = (field: DraftLoanField, error: string): DraftLoanParse => ({ ok: false, field, error });
  const firstName = text(raw.firstName, 60);
  const lastName = text(raw.lastName, 60);
  if (!firstName) return fail("firstName", "Enter the borrower's first name.");
  if (!lastName) return fail("lastName", "Enter the borrower's last name.");
  const homeValueUsd = dollars(raw.homeValueUsd);
  if (homeValueUsd === null) return fail("homeValueUsd", "Enter the home price in dollars, like 425000, or leave it blank.");
  const loanAmountUsd = dollars(raw.loanAmountUsd);
  if (loanAmountUsd === null) return fail("loanAmountUsd", "Enter the loan amount in dollars, like 382500, or leave it blank.");
  const street = text(raw.street, 100);
  const city = text(raw.city, 60);
  return {
    ok: true,
    draft: { firstName, lastName, ...(street ? { street } : {}), ...(city ? { city } : {}), ...(homeValueUsd ? { homeValueUsd } : {}), ...(loanAmountUsd ? { loanAmountUsd } : {}) },
  };
}

export interface LoanSystem {
  name: string;
  steps: string;
}

/** How each system's own help pages say to bring in a MISMO 3.4 file (read Dec 31, 2026). */
export const LOAN_SYSTEMS: readonly LoanSystem[] = [
  { name: "Arive", steps: "Open the arrow next to + Loan, choose to import a 3.4 file, drag the file in and press Create Application." },
  { name: "Encompass", steps: "On the Pipeline tab press Import, set the source to ULAD / ILAD (MISMO 3.4) and pick the file." },
  { name: "Floify", steps: "Use the import on the Add New Prospect or Start New Loan Flow page. A company admin turns it on first, under Apply Now Settings." },
  { name: "SimpleNexus", steps: "Its help pages describe no way to bring a file in. Import it into the loan system SimpleNexus is connected to." },
];
