/** What is kept as proof of a borrower's consent, and that an unsubscribe follows the email address. */
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, describe, it } from "node:test";

const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "ypn-consent-evidence-"));
process.env.LOANPILOT_DATA_DIR = dataDir;

describe("consent evidence", async () => {
  const { consentTextVersion, emailOptedOut, latestConsent, recordOptOutAllChannels } = await import("./consent");
  const { logCrmActivity } = await import("./crm");
  const { readDb } = await import("./db");
  const { CONTACT_CONSENT_QUESTION } = await import("./sms-program");
  after(() => fs.rmSync(dataDir, { recursive: true, force: true }));

  const qualification = { programScores: {}, leadQuality: "strong" as const, urgency: "high" as const, recommendedNextStep: "Call", rationale: [] };
  const officerId = () => readDb().loanOfficers[0].id;
  const capture = (email: string, funnel: string) =>
    logCrmActivity(
      { loanProgram: "FHA", name: "Pat Buyer", email, phone: "+15595550142", zip: "93291", contactConsent: true },
      qualification,
      officerId(),
      funnel,
      undefined,
      { source: "intake_form", textShown: CONTACT_CONSENT_QUESTION, at: "2026-12-16T18:00:00.000Z", channels: ["email", "sms"] },
    ).borrowerLeadId;

  it("keeps when, where, the ZIP code and the wording version with every consent", () => {
    const leadId = capture("pat@borrowermail.com", "embed:calculator:93291");
    const records = readDb().consents.filter((item) => item.borrowerLeadId === leadId);
    assert.deepEqual(records.map((item) => item.channel).sort(), ["email", "sms"]);
    for (const record of records) {
      assert.equal(record.granted, true);
      assert.equal(record.at, "2026-12-16T18:00:00.000Z");
      assert.equal(record.source, "intake_form");
      assert.equal(record.capturedOn, "embed:calculator:93291");
      assert.equal(record.zip, "93291");
      assert.equal(record.textShown, CONTACT_CONSENT_QUESTION);
      assert.equal(record.textVersion, consentTextVersion(CONTACT_CONSENT_QUESTION));
    }
  });

  it("gives the same wording one version and different wording another", () => {
    assert.match(consentTextVersion("I agree to be contacted."), /^v_[0-9a-f]{12}$/);
    assert.equal(consentTextVersion("I agree  to be\ncontacted."), consentTextVersion("i agree to be contacted."));
    assert.notEqual(consentTextVersion("I agree to be contacted."), consentTextVersion("I agree to be contacted by text."));
  });

  it("an unsubscribe on one request is honored for that email address everywhere, at once", () => {
    const first = capture("Sam@BorrowerMail.com", "zip-page:93291");
    assert.equal(emailOptedOut(readDb(), "sam@borrowermail.com"), false);
    recordOptOutAllChannels(first, "unsubscribe_link");
    assert.equal(latestConsent(readDb(), first, "email")?.granted, false);
    assert.equal(emailOptedOut(readDb(), " sam@borrowermail.com "), true);
    assert.equal(emailOptedOut(readDb(), "pat@borrowermail.com"), false);
    assert.equal(emailOptedOut(readDb(), undefined), false);
  });
});
