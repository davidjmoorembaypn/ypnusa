import { withDisclosures } from "@/lib/ai/follow-up-tools";
import { officerTimeZone } from "@/lib/appointments";
import { appendCrmNote, listCerebroActions, readDb, saveCerebroAction, writeDb } from "@/lib/db";
import { generateId } from "@/lib/id";
import { loanStageOf } from "@/lib/loan-stage";
import { composePrequalLetter, parseLetterTerms, type LetterTerms } from "@/lib/prequal-letter-text";
import { removeSensitiveData } from "@/lib/sensitive-data";
import type { BorrowerLeadRecord, CerebroQueuedActionRecord, LoanOfficerRecord } from "@/lib/types";

/**
 * The prequalification letter desk (/dashboard/prequal-letters). The site lays out what the
 * borrower said and drafts the letter; the loan officer decides the amount, checks the borrower
 * their own way, edits the wording and issues it. Nothing here scores a borrower, suggests an
 * amount, says anyone qualifies or sends anything to them.
 *
 * An issued letter is a prequal_letter_draft in the officer's Cerebro log with status "approved":
 * who issued it, when, and the draft wording if they changed it. So it is in their message log
 * download, and a privacy export or erase covers it.
 */

export const MAX_LETTER = 4000;
const MAX_LIST = 50;
const DRAFT_KEEPS_MS = 2 * 86_400_000;

export interface LetterFact {
  label: string;
  value: string;
}

export interface LetterCandidate {
  leadId: string;
  name: string;
  /** Set when they asked Cerebro for a letter and none has been issued since. */
  askedAt?: string;
  /** Everything here is what the borrower typed or said. Nothing has been checked. */
  facts: LetterFact[];
  program: LetterTerms["program"];
}

export interface IssuedLetter {
  id: string;
  leadId: string;
  borrower: string;
  /** The borrower's email address, so the officer can write to them from their own mailbox. */
  email?: string;
  issuedAt: string;
  text: string;
}

const CREDIT = { excellent: "Excellent", good: "Good", fair: "Fair", rebuilding: "Rebuilding", unsure: "Not sure" } as const;
const EMPLOYMENT = { w2: "W-2 employee", self_employed: "Self-employed", retired: "Retired", other: "Other" } as const;
const PROGRAMS: Record<string, LetterTerms["program"]> = { FHA: "FHA", VA: "VA", CONVENTIONAL: "Conventional", DSCR: "DSCR", JUMBO: "Jumbo" };

const usd = (value: number | undefined) => (typeof value === "number" && value > 0 ? `$${Math.round(value).toLocaleString("en-US")}` : undefined);

export function letterFacts(lead: BorrowerLeadRecord): LetterFact[] {
  const { answers, prequalRequest: asked } = lead;
  const rows: Array<[string, string | undefined]> = [
    ["Price they have in mind", asked?.targetPrice ?? answers.priceRange],
    ["Down payment", asked?.downPayment ?? usd(answers.estimatedDownPaymentUsd)],
    ["Credit, in their words", asked?.creditRange ? CREDIT[asked.creditRange] : answers.estimatedCreditBand],
    ["Income, in their words", asked?.monthlyIncomeRange ? `${asked.monthlyIncomeRange} a month` : answers.annualIncomeUsd ? `${usd(answers.annualIncomeUsd)} a year` : undefined],
    ["Work", asked?.employment ? EMPLOYMENT[asked.employment] : answers.employment],
    ["Documents ready", asked?.docsReady?.join(", ")],
    ["When they want to buy", answers.timeline],
    ["ZIP code", answers.zip],
    ["Note", asked?.notes],
  ];
  return rows.flatMap(([label, value]) => (value?.trim() ? [{ label, value: value.trim() }] : []));
}

const lettersOf = (officer: LoanOfficerRecord) =>
  listCerebroActions(officer.id).filter((action) => action.kind === "prequal_letter_draft" && action.status === "approved");

/** This officer's own purchase borrowers: the ones who asked for a letter first, then the newest. With an id, only that one, however old. */
export function letterCandidates(officer: LoanOfficerRecord, leadId?: string): LetterCandidate[] {
  const db = readDb();
  const issued = new Map<string, string>();
  for (const letter of lettersOf(officer)) {
    const at = letter.decidedAt ?? letter.updatedAt;
    if (at > (issued.get(letter.borrowerLeadId) ?? "")) issued.set(letter.borrowerLeadId, at);
  }
  return db.borrowerLeads
    .filter((lead) => {
      if (lead.assignedLoId !== officer.id || !lead.answers.name?.trim()) return false;
      if (leadId !== undefined && lead.id !== leadId) return false;
      const stage = loanStageOf(db.crmLeads.find((item) => item.borrowerLeadId === lead.id)?.status);
      if (stage === "closed" || stage === "lost") return false;
      return Boolean(lead.prequalRequest) || lead.answers.purchaseRefiIntent === "purchase";
    })
    .map((lead) => {
      const asked = lead.prequalRequest?.requestedAt;
      return {
        createdAt: lead.createdAt,
        leadId: lead.id,
        name: lead.answers.name!.trim(),
        ...(asked && asked > (issued.get(lead.id) ?? "") ? { askedAt: asked } : {}),
        facts: letterFacts(lead),
        program: PROGRAMS[lead.answers.loanProgram] ?? "Other",
      };
    })
    .sort((a, b) => Number(Boolean(b.askedAt)) - Number(Boolean(a.askedAt)) || (b.askedAt ?? b.createdAt).localeCompare(a.askedAt ?? a.createdAt))
    .slice(0, MAX_LIST)
    .map(({ createdAt: _createdAt, ...candidate }) => candidate);
}

/** The newest letters, or with an id only that one, however old. */
export function issuedLetters(officer: LoanOfficerRecord, letterId?: string): IssuedLetter[] {
  const leads = new Map(readDb().borrowerLeads.map((lead) => [lead.id, lead]));
  return lettersOf(officer)
    .filter((letter) => letterId === undefined || letter.id === letterId)
    .map((letter) => {
      const answers = leads.get(letter.borrowerLeadId)?.answers;
      return {
        id: letter.id,
        leadId: letter.borrowerLeadId,
        borrower: answers?.name ?? "A borrower",
        ...(answers?.email?.trim() ? { email: answers.email.trim() } : {}),
        issuedAt: letter.decidedAt ?? letter.updatedAt,
        text: letter.body,
      };
    })
    .sort((a, b) => b.issuedAt.localeCompare(a.issuedAt))
    .slice(0, MAX_LIST);
}

export type LetterResult<T> = ({ ok: true } & T) | { ok: false; status: 400 | 404 | 422; problems: string[] };
const refuse = (status: 400 | 404 | 422, ...problems: string[]) => ({ ok: false as const, status, problems });

/** The drafted letter for one of this officer's own borrowers, with the terms the officer set. */
export function draftLetter(officer: LoanOfficerRecord, leadId: string, rawTerms: unknown, now = new Date()): LetterResult<{ text: string; mustKeep: string[]; draftedAt: string }> {
  const lead = readDb().borrowerLeads.find((item) => item.id === leadId && item.assignedLoId === officer.id);
  if (!lead?.answers.name?.trim()) return refuse(404, "That borrower isn't in your pipeline.");
  const terms = parseLetterTerms(rawTerms);
  if (!terms.ok) return refuse(400, terms.problem);
  // The older chat draft leaves a gap to fill in. A letter that can be issued never does.
  if (!officer.nmlsId?.trim()) return refuse(422, "Add your NMLS ID to your profile first. Every letter has to show it.");
  const letter = composePrequalLetter({ borrower: lead.answers.name.trim(), officer, terms: terms.terms, now, timeZone: officerTimeZone(officer) });
  const checked = withDisclosures(lead, officer, "email", letter.text);
  if ("blocked" in checked) return refuse(422, checked.blocked);
  const added = checked.body.slice(letter.text.length).split("\n").map((line) => line.trim()).filter(Boolean);
  return { ok: true, text: checked.body, mustKeep: [...letter.mustKeep, ...added], draftedAt: now.toISOString() };
}

const flat = (text: string) => text.replace(/\s+/g, " ").trim().toLowerCase();

/** What is wrong with the officer's edited wording, in plain words. Empty when it can be issued. */
export function letterProblems(text: string, mustKeep: string[], draft = ""): string[] {
  const problems: string[] = [];
  const body = flat(text);
  for (const line of mustKeep) if (!body.includes(flat(line))) problems.push(`Put this back in the letter: "${line}"`);
  // A company can be called "Guaranteed Rate". Only lines left exactly as drafted, like the
  // signature, are skipped: the same words anywhere else in the letter are still a claim. The
  // property area is the officer's own typing, so it is always checked.
  const drafted = new Set(draft.split("\n").map((line) => line.trim()).filter((line) => !line.startsWith("Property area:")));
  const claims = text.split("\n").filter((line) => !drafted.has(line.trim())).join("\n");
  if (/\bapr\b/i.test(claims) || /\b(?:rate|interest)\b[^.\n]{0,60}\d|\d(?:\.\d+)?\s?%[^.\n]{0,30}\b(?:rate|interest)\b/i.test(claims)) problems.push("Take out the interest rate or APR. A prequalification letter here never states one.");
  if (/\bpre[-\s]?approv/i.test(claims) || /\bguarante/i.test(claims)) problems.push("Take out \"preapproved\" and \"guaranteed\". This letter is a prequalification, not an approval.");
  if (removeSensitiveData(text).removed.length) problems.push("Take out the Social Security number, birth date or account number.");
  return problems;
}

/**
 * Issues the letter: records the officer's final wording as theirs. `reviewed` is the box they tick
 * themselves, and without it nothing is issued. It sends nothing: the officer gives it to the
 * borrower. A waiting request or older draft for the same borrower is settled by it.
 */
export function issueLetter(input: { officer: LoanOfficerRecord; leadId: string; terms: unknown; text: unknown; reviewed: unknown; draftedAt?: unknown; now?: Date }): LetterResult<{ id: string }> {
  const now = input.now ?? new Date();
  // Checked against the day it was drafted, so a letter opened before midnight can be issued after.
  const drafted = typeof input.draftedAt === "string" ? Date.parse(input.draftedAt) : Number.NaN;
  const age = now.getTime() - drafted;
  const draft = draftLetter(input.officer, input.leadId, input.terms, age >= 0 && age <= DRAFT_KEEPS_MS ? new Date(drafted) : now);
  if (!draft.ok) return draft;
  if (input.reviewed !== true) return refuse(422, "Tick the box to say you reviewed this borrower yourself.");
  const text = typeof input.text === "string" ? input.text.replace(/\r\n/g, "\n").trim() : "";
  if (!text || text.length > MAX_LETTER) return refuse(400, `Keep the letter between 1 and ${MAX_LETTER} characters.`);
  const problems = letterProblems(text, draft.mustKeep, draft.text);
  if (problems.length) return refuse(422, ...problems);

  const at = now.toISOString();
  const decided = { decidedBy: input.officer.id, decidedAt: at, decidedVia: "dashboard" as const, updatedAt: at };
  const letter: CerebroQueuedActionRecord = {
    id: generateId("cba"),
    createdAt: at,
    loId: input.officer.id,
    borrowerLeadId: input.leadId,
    kind: "prequal_letter_draft",
    status: "approved",
    approvedAt: at,
    channel: "email",
    subject: "Your prequalification letter",
    body: text,
    ...(text === draft.text ? {} : { originalBody: draft.text }),
    source: "letter_desk",
    ...decided,
  };
  saveCerebroAction(letter);
  writeDb((db) => {
    for (const action of db.cerebroActions) {
      if (action.loId !== input.officer.id || action.borrowerLeadId !== input.leadId || action.status !== "awaiting_approval") continue;
      if (action.kind === "prequal_request") Object.assign(action, decided, { status: "approved", approvedAt: at });
      if (action.kind === "prequal_letter_draft") Object.assign(action, decided, { status: "dismissed" });
    }
  });
  appendCrmNote(input.leadId, "Prequalification letter issued by the loan officer.");
  return { ok: true, id: letter.id };
}
