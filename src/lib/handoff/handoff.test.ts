import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, before, describe, it } from "node:test";

const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "ypn-handoff-"));
process.env.LOANPILOT_DATA_DIR = dataDir;

import { recordCaptureConsent, recordOptOutAllChannels } from "../consent";
import { writeDb } from "../db";
import type { BorrowerAnswers, BorrowerLeadRecord } from "../types";
import { pushNumberKeyword } from "../sms-stops";
import { phoneKey } from "../phone-key";
import { handoffCard } from "./handoff-card";
import { intakeState } from "./intake-state";
import { exportLead } from "./lead-export";
import { parseDraftLoan } from "./draft-loan";
import { mismoLeadXml } from "./mismo";

const NOW = new Date("2026-12-29T20:00:00.000Z");

function lead(answers: Partial<BorrowerAnswers>, id = "lead_x"): BorrowerLeadRecord {
  return {
    id, createdAt: "2026-12-29T18:00:00.000Z", assignedLoId: "officer_1", crmLeadId: "crm_x",
    answers: { loanProgram: "CONVENTIONAL", ...answers },
    qualification: { leadQuality: "strong", urgency: "high", programScores: {}, recommendedNextStep: "", rationale: [] },
  } as BorrowerLeadRecord;
}
const card = (record: BorrowerLeadRecord) => handoffCard({ lead: record, appointments: [], actions: [], stage: "new_lead" }, NOW);

const NO_CONSENT = { email: false, text: false, call: false, automatedCall: false };

const FULL: Partial<BorrowerAnswers> = {
  name: "Pat O'Neil & Co <x>", email: "pat@example.com", phone: "(559) 555-0147", zip: "93722", contactConsent: true, occupancy: "investment",
  loanPurpose: "cash_out_refinance", propertyType: "condo", estimatedCreditBand: "670-739", timeline: "lt_30", priceRange: "around $380,000",
};

describe("intake state and handoff card", () => {
  it("lists what is still to ask and never guesses it", () => {
    const state = intakeState({ loanProgram: "FHA", purchaseRefiIntent: "unsure", estimatedCreditBand: "unknown" });
    assert.equal(state.purpose, undefined);
    assert.equal(state.creditTier, undefined);
    assert.equal(state.missing.length, 7);
    assert.deepEqual(intakeState(lead(FULL).answers).missing, []);
  });

  it("cleans a chat summary saved before summaries were cleaned", () => {
    const old = handoffCard({ lead: lead(FULL), chat: { summary: "Buying. SSN 123-45-6789", messages: [], capturedFields: {} }, appointments: [], actions: [], stage: "new_lead" } as never, NOW);
    assert.match(old.summary ?? "", /^Buying\./);
    assert.doesNotMatch(old.summary ?? "", /6789/);
  });

  it("HELOC counts as a purpose", () => {
    assert.equal(intakeState({ loanProgram: "HELOC" }).purpose, "heloc");
  });

  it("ZIP code, VA interest, veteran status, occupancy and name never change the score", () => {
    const base = card(lead(FULL)).readiness;
    const changes: Partial<BorrowerAnswers>[] = [{ zip: "10001" }, { zip: undefined }, { loanProgram: "VA" }, { veteranStatus: "yes" }, { occupancy: "primary_residence" }, { name: "Someone Else" }, { annualIncomeUsd: 1 }];
    for (const change of changes) assert.equal(card(lead({ ...FULL, ...change })).readiness, base, JSON.stringify(change));
  });
});

/** A small well-formedness check: every tag closes in order and no stray "<" or "&" is left. */
function assertWellFormed(xml: string) {
  const stack: string[] = [];
  const body = xml.replace(/^<\?xml[^>]*\?>/, "");
  for (const [, close, name] of body.matchAll(/<(\/?)([A-Za-z:_]+)[^<>]*>/g)) {
    if (close) assert.equal(stack.pop(), name);
    else stack.push(name);
  }
  assert.deepEqual(stack, []);
  assert.doesNotMatch(body.replace(/<\/?[A-Za-z:_]+[^<>]*>/g, ""), /[<>]|&(?!amp;|lt;|gt;|quot;|apos;)/);
}

describe("MISMO 3.4 lead export", () => {
  it("puts the borrower's answers in the standard fields", () => {
    const xml = mismoLeadXml(lead(FULL), card(lead(FULL)), NO_CONSENT, NOW);
    assertWellFormed(xml);
    for (const expected of [
      'xmlns="http://www.mismo.org/residential/2009/schemas"', "<PostalCode>93722</PostalCode>", "<StateCode>CA</StateCode>",
      "<PropertyUsageType>Investment</PropertyUsageType>", "<LoanPurposeType>Refinance</LoanPurposeType>",
      "<RefinanceCashOutDeterminationType>CashOut</RefinanceCashOutDeterminationType>", "<MortgageType>Conventional</MortgageType>",
      "<ContactPointTelephoneValue>5595550147</ContactPointTelephoneValue>", "<PartyRoleType>Borrower</PartyRoleType>",
      "Pat O&apos;Neil &amp; Co &lt;x&gt;", "Not a loan application",
    ]) assert.ok(xml.includes(expected), expected);
  });

  it("holds no tax ID, birth date, demographic, veteran or loan amount field", () => {
    const xml = mismoLeadXml(lead({ ...FULL, veteranStatus: "yes", targetLoanAmountUsd: 500000 }), card(lead(FULL)), NO_CONSENT, NOW);
    assert.doesNotMatch(xml, /Taxpayer|BirthDate|Gender|Race|Ethnicity|Marital|Veteran|BaseLoanAmount|NoteAmount|NoteRate/i);
  });

  it("becomes a draft loan file with what the loan officer types", () => {
    const parsed = parseDraftLoan({ firstName: " Pat ", lastName: "O'Neil", street: "12 Elm St", city: "Fresno", homeValueUsd: "$425,000", loanAmountUsd: "382500" });
    assert.ok(parsed.ok);
    const xml = (purpose: "purchase" | "refinance") =>
      mismoLeadXml(lead({ ...FULL, loanPurpose: purpose, propertyType: "single_family" }), card(lead(FULL)), NO_CONSENT, NOW, parsed.draft);
    assertWellFormed(xml("purchase"));
    for (const expected of [
      'MISMOReferenceModelIdentifier="3.4.032420160128"', "<AddressLineText>12 Elm St</AddressLineText><CityName>Fresno</CityName>", "<FinancedUnitCount>1</FinancedUnitCount>",
      "<PropertyValuationAmount>425000.00</PropertyValuationAmount>", "<SalesContractAmount>425000.00</SalesContractAmount>", "<BaseLoanAmount>382500.00</BaseLoanAmount>",
      "<FirstName>Pat</FirstName><FullName>Pat O&apos;Neil</FullName><LastName>O&apos;Neil</LastName>",
    ]) assert.ok(xml("purchase").includes(expected), expected);
    assert.doesNotMatch(xml("refinance"), /SalesContractAmount/, "a refinance has no contract price");
    assert.doesNotMatch(xml("purchase"), /Taxpayer|BirthDate|Income|NoteRate/i);
  });

  it("asks again when a dollar box isn't dollars or a name is missing", () => {
    const names = { firstName: "Pat", lastName: "Lee" };
    for (const [bad, field] of [[{ lastName: "Lee" }, "firstName"], [{ firstName: "Pat", lastName: "<>" }, "lastName"], [{ ...names, homeValueUsd: "lots" }, "homeValueUsd"], [{ ...names, loanAmountUsd: "-5" }, "loanAmountUsd"]] as const) {
      const parsed = parseDraftLoan(bad);
      assert.equal(parsed.ok ? "" : parsed.field, field);
    }
    assert.deepEqual(parseDraftLoan({ ...names, homeValueUsd: "", street: "  " }), { ok: true, draft: names });
  });

  it("leaves out what the borrower didn't say", () => {
    const xml = mismoLeadXml(lead({}), card(lead({})), NO_CONSENT, NOW);
    assertWellFormed(xml);
    assert.doesNotMatch(xml, /COLLATERALS|PropertyUsageType|ContactPointEmail/);
    assert.ok(xml.includes("<LoanPurposeType>Unknown</LoanPurposeType>"));
  });
});

describe("exporting a lead", () => {
  before(() => writeDb((db) => { db.borrowerLeads.push(lead(FULL, "lead_mine")); }));
  after(() => fs.rmSync(dataDir, { recursive: true, force: true }));

  it("only the officer the lead belongs to can export it", () => {
    for (const format of ["json", "mismo"] as const) {
      assert.ok(exportLead({ userId: "officer_1" }, "lead_mine", format, NOW));
      assert.equal(exportLead({ userId: "officer_2" }, "lead_mine", format, NOW), null);
    }
    assert.equal(exportLead({ userId: "officer_1" }, "lead_none", "json", NOW), null);
  });

  it("the JSON says what they agreed to and keeps the name out of the file name", () => {
    const consentIn = () => JSON.parse(exportLead({ userId: "officer_1" }, "lead_mine", "json", NOW)!.body).contactConsent;
    // The old yes/no box alone is not passed on as a recorded consent.
    assert.deepEqual(consentIn(), { email: false, text: false, call: false, automatedCall: false });
    recordCaptureConsent({ borrowerLeadId: "lead_mine", consented: true, email: "pat@example.com", phone: "5595550147", capture: { source: "intake_form", channels: ["email", "sms"] } });
    const file = exportLead({ userId: "officer_1" }, "lead_mine", "json", NOW)!;
    const data = JSON.parse(file.body);
    assert.deepEqual(data.contactConsent, { email: true, text: true, call: false, automatedCall: false });
    const mismo = () => exportLead({ userId: "officer_1" }, "lead_mine", "mismo", NOW)!.body;
    assert.match(mismo(), /<ypn:TextConsentIndicator>true</);
    const key = phoneKey(FULL.phone)!;
    writeDb((db) => pushNumberKeyword(db, key, "stop", NOW));
    assert.deepEqual(consentIn(), { email: true, text: false, call: false, automatedCall: false });
    writeDb((db) => pushNumberKeyword(db, key, "start", new Date(NOW.getTime() + 1000)));
    assert.equal(consentIn().text, true);
    recordOptOutAllChannels("lead_mine", "test");
    assert.deepEqual(consentIn(), NO_CONSENT);
    assert.doesNotMatch(mismo(), /ConsentIndicator>true</);
    assert.equal(data.lead.occupancy, "investment");
    assert.equal(file.filename, "ypn-lead-lead_mine.json");
  });
});
