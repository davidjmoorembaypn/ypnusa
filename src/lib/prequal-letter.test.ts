import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, it } from "node:test";

process.env.LOANPILOT_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "ypn-prequal-letter-"));

import { appendBorrowerLead, appendCrmLead, readDb, writeDb } from "./db";
import { generateId } from "./id";
import { draftLetter, issuedLetters, issueLetter, letterCandidates, letterProblems } from "./prequal-letter";
import type { BorrowerLeadRecord, LoanOfficerRecord } from "./types";

const qualification = { programScores: {}, leadQuality: "strong" as const, urgency: "high" as const, recommendedNextStep: "Call", rationale: [] };
const now = new Date("2027-01-04T18:00:00Z");
const terms = { amount: 425_000, program: "FHA", validDays: 90, city: "Visalia" };

const officerAt = (index: number): LoanOfficerRecord => {
  const officer = readDb().loanOfficers[index];
  return { ...officer, nmlsId: officer.nmlsId || "123456" };
};

function addLead(loId: string, answers: Partial<BorrowerLeadRecord["answers"]>, extra: Partial<BorrowerLeadRecord> = {}, status = "new_ai_routed") {
  const id = generateId("lead");
  const createdAt = extra.createdAt ?? "2027-01-01T00:00:00Z";
  appendBorrowerLead({ id, createdAt, assignedLoId: loId, qualification, crmLeadId: "", answers: { loanProgram: "FHA", purchaseRefiIntent: "purchase", contactConsent: true, ...answers }, ...extra });
  appendCrmLead({ id: generateId("crm"), createdAt, borrowerLeadId: id, assignedLoId: loId, status, notes: [], qualificationSnapshot: qualification });
  return id;
}

const asked = { requestedAt: "2027-01-02T00:00:00Z", targetPrice: "$500,000", creditRange: "good" as const, employment: "w2" as const };

describe("prequalification letter desk", () => {
  const officer = officerAt(0);
  const waitingLead = addLead(officer.id, { name: "Ana Buyer", email: "ana@example.com", zip: "93291" }, { prequalRequest: asked });

  it("lists this officer's own buyers, requests first, and nobody else's", () => {
    addLead(officer.id, { name: "Newer Buyer" }, { createdAt: "2027-01-03T00:00:00Z" });
    addLead(officer.id, { name: "Refi Person", purchaseRefiIntent: "refinance" });
    addLead(officer.id, { name: "Closed Person" }, {}, "closed");
    const other = addLead("lo_someone_else", { name: "Other Officer Buyer" }, { prequalRequest: asked });
    const list = letterCandidates(officer);
    assert.deepEqual(list.slice(0, 2).map((item) => item.name), ["Ana Buyer", "Newer Buyer"]);
    assert.equal(list.some((item) => ["Refi Person", "Closed Person", "Other Officer Buyer"].includes(item.name)), false);
    assert.equal(list[0].facts.find((fact) => fact.label === "Price they have in mind")?.value, "$500,000");
    const stolen = draftLetter(officer, other, terms, now);
    assert.equal(stolen.ok === false && stolen.status, 404);
  });

  it("drafts with the officer's amount, never the borrower's price", () => {
    const draft = draftLetter(officer, waitingLead, terms, now);
    assert.ok(draft.ok);
    assert.match(draft.text, /Maximum purchase price: \$425,000/);
    assert.match(draft.text, /Valid through: April 4, 2027/);
    assert.match(draft.text, /not a commitment to lend/);
    assert.doesNotMatch(draft.text, /500,000/);
    assert.deepEqual(letterProblems(draft.text, draft.mustKeep), []);
    for (const bad of [{ ...terms, amount: undefined }, { ...terms, amount: 5 }, { ...terms, program: "Magic" }, { ...terms, validDays: 400 }, null]) assert.equal(draftLetter(officer, waitingLead, bad, now).ok, false);
    assert.equal(draftLetter({ ...officer, nmlsId: "" }, waitingLead, terms, now).ok, false);
  });

  it("issues only when the officer reviewed it and the wording is safe", () => {
    const draft = draftLetter(officer, waitingLead, terms, now);
    assert.ok(draft.ok);
    const before = readDb().cerebroActions.length;
    const attempt = (text: string, reviewed: unknown = true) => issueLetter({ officer, leadId: waitingLead, terms, text, reviewed, now });
    assert.equal(attempt(draft.text, false).ok, false);
    assert.equal(attempt(draft.text, "true").ok, false);
    assert.equal(attempt("").ok, false);
    assert.equal(attempt(draft.text.replace("not a commitment to lend", "a promise")).ok, false);
    assert.equal(attempt(draft.text.replace("$425,000", "$600,000")).ok, false);
    assert.equal(attempt(`${draft.text}\nYour rate is 5.99%.`).ok, false);
    assert.equal(attempt(`${draft.text}\nInterest rate: 6`).ok, false);
    assert.equal(attempt(`${draft.text}\nYou are pre-approved!`).ok, false);
    assert.equal(attempt(`${draft.text}\nSSN 123-45-6789`).ok, false);
    assert.equal(readDb().cerebroActions.length, before);
  });

  it("records who issued it and what changed, settles the request, and sends nothing", () => {
    const requestId = generateId("cba");
    writeDb((db) => {
      db.cerebroActions.push({ id: requestId, createdAt: asked.requestedAt, updatedAt: asked.requestedAt, loId: officer.id, borrowerLeadId: waitingLead, kind: "prequal_request", status: "awaiting_approval", channel: "email", body: "Ana asked", source: "public_chat" });
    });
    const draft = draftLetter(officer, waitingLead, terms, now);
    assert.ok(draft.ok);
    const text = `${draft.text}\nCall me before you make an offer.`;
    const issued = issueLetter({ officer, leadId: waitingLead, terms, text, reviewed: true, now });
    assert.ok(issued.ok);
    const actions = readDb().cerebroActions;
    const saved = actions.find((action) => action.id === issued.id);
    assert.equal(saved?.body, text);
    assert.equal(saved?.originalBody, draft.text);
    assert.equal(saved?.decidedBy, officer.id);
    assert.equal(saved?.decidedVia, "dashboard");
    assert.equal(saved?.sentAt, undefined);
    assert.equal(actions.find((action) => action.id === requestId)?.status, "approved");
    assert.equal(issuedLetters(officer)[0].borrower, "Ana Buyer");
    assert.equal(letterCandidates(officer).find((item) => item.leadId === waitingLead)?.askedAt, undefined);
    assert.deepEqual(issuedLetters({ ...officer, id: "lo_someone_else" }), []);
  });

  it("dates the letter where the officer is, and a letter drafted before midnight can be issued after", () => {
    const evening = new Date("2027-01-06T07:50:00Z"); // 11:50 PM on Jan 5 in California
    const draft = draftLetter(officer, waitingLead, terms, evening);
    assert.ok(draft.ok);
    assert.match(draft.text, /^January 5, 2027[^]*Valid through: April 5, 2027/);
    const attempt = (draftedAt: unknown, at: string) => issueLetter({ officer, leadId: waitingLead, terms, text: draft.text, reviewed: true, draftedAt, now: new Date(at) }).ok;
    assert.equal(attempt(undefined, "2027-01-06T08:10:00Z"), false);
    assert.equal(attempt("2027-02-06T07:50:00Z", "2027-01-06T08:10:00Z"), false, "a date in the future is ignored");
    assert.equal(attempt(draft.draftedAt, "2027-01-20T08:10:00Z"), false, "an old draft has to be drafted again");
    assert.equal(attempt(draft.draftedAt, "2027-01-06T08:10:00Z"), true);
  });

  it("a company called Guaranteed Rate can issue a letter, but not promise one", () => {
    const named = { ...officer, company: "Guaranteed Rate", companyNmlsId: "765432", email: "lo@guaranteedrate.example" };
    const draft = draftLetter(named, waitingLead, terms, now);
    assert.ok(draft.ok);
    assert.match(draft.text, /765432/);
    const attempt = (text: string) => issueLetter({ officer: named, leadId: waitingLead, terms, text, reviewed: true, now });
    for (const claim of ["Your loan is guaranteed.", "Your loan has a Guaranteed Rate of 5.99%.", "Guaranteed Rate: 5.99%", "Guaranteed Rate approval"]) {
      assert.equal(attempt(`${draft.text}\n${claim}`).ok, false, claim);
      assert.equal(attempt(draft.text.replace("Loan program: FHA", `Loan program: FHA. ${claim}`)).ok, false, claim);
    }
    assert.deepEqual(attempt(draft.text).ok, true);
    for (const city of ["Visalia. Your loan is guaranteed.", "Visalia. Interest rate: 6"]) {
      const typed = draftLetter(named, waitingLead, { ...terms, city }, now);
      assert.ok(typed.ok);
      assert.equal(issueLetter({ officer: named, leadId: waitingLead, terms: { ...terms, city }, text: typed.text, reviewed: true, now }).ok, false, city);
    }
  });

  it("opens an old borrower or letter that the short lists leave out", () => {
    const old = addLead(officer.id, { name: "Old Buyer" }, { createdAt: "2020-01-01T00:00:00Z" });
    for (let i = 0; i < 51; i += 1) addLead(officer.id, { name: `Buyer ${i}` });
    assert.equal(letterCandidates(officer).some((item) => item.leadId === old), false);
    assert.equal(letterCandidates(officer, old)[0]?.name, "Old Buyer");
    const issue = (leadId: string, at: Date) => {
      const draft = draftLetter(officer, leadId, terms, at);
      assert.ok(draft.ok);
      const issued = issueLetter({ officer, leadId, terms, text: draft.text, reviewed: true, now: at });
      assert.ok(issued.ok);
      return issued;
    };
    const letter = issue(old, new Date("2020-01-02T20:00:00Z"));
    for (const { leadId } of letterCandidates(officer)) issue(leadId, now);
    assert.equal(issuedLetters(officer).some((item) => item.id === letter.id), false);
    assert.equal(issuedLetters(officer, letter.id).length, 1);
    assert.deepEqual(issuedLetters({ ...officer, id: "lo_someone_else" }, letter.id), []);
    assert.deepEqual(letterCandidates({ ...officer, id: "lo_someone_else" }, old), []);
  });
});
