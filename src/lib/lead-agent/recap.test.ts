import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, beforeEach, describe, it } from "node:test";

const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "ypn-lead-recap-"));
process.env.LOANPILOT_DATA_DIR = dataDir;
delete process.env.RESEND_API_KEY;

import { readDb, writeDb } from "../db";
import { buildOfficerRecap, renderOfficerRecap, sendDueOfficerRecaps } from "../officer-recap";
import { erasePrivacyData } from "../privacy-requests";
import type { LoanOfficerRecord } from "../types";
import { crmRecord, daysAgo, leadRecord } from "./test-fixtures";

// 8:00 AM Pacific on 16 Dec 2026.
const NOW = new Date("2026-12-16T16:00:00Z");

const dana = {
  id: "lo_1",
  name: "Dana Reyes",
  email: "dana@valleyhomeloans.com",
  specialties: ["FHA"],
  weeklyWindows: [],
  calendarTimeZone: "America/Los_Angeles",
  nmlsId: "445566",
} as unknown as LoanOfficerRecord;

function seed(officers: LoanOfficerRecord[] = [dana]) {
  writeDb((db) => {
    db.loanOfficers = officers.map((officer) => ({ ...officer }));
    db.revenueSubscriptions = officers.map((officer) => ({ id: `sub_${officer.id}`, createdAt: daysAgo(60, NOW), startedAt: daysAgo(60, NOW), tier: "starter" as never, status: "active", source: "stripe_webhook", ownerLoId: officer.id, claimedZips: [] }));
    db.borrowerLeads = officers.map((officer) =>
      leadRecord(`lead_${officer.id}`, { assignedLoId: officer.id, createdAt: daysAgo(5, NOW), prequalRequest: { requestedAt: daysAgo(1, NOW) } }, { name: "Morgan Quartermain", email: "morgan@borrowermail.com", phone: "5595550199" }),
    );
    db.crmLeads = db.borrowerLeads.map((lead) => crmRecord(lead.id, { assignedLoId: lead.assignedLoId }));
    db.cerebroActions = [];
    db.followUps = [];
    db.appointments = [];
    db.chatSessions = [];
    db.consents = [];
    db.leadAgentRuns = [];
  });
}

function mailbox() {
  const sent: Array<{ to: string; subject: string; html: string }> = [];
  const send = (async (input: { to: string; subject: string; html: string }) => {
    sent.push(input);
    return { sent: true };
  }) as never;
  return { sent, send };
}

describe("Cerebro's picks in the morning catch-up", () => {
  beforeEach(() => {
    process.env.CEREBRO_LEAD_AGENT_ENABLED = "true";
    seed();
  });
  after(() => {
    delete process.env.CEREBRO_LEAD_AGENT_ENABLED;
    fs.rmSync(dataDir, { recursive: true, force: true });
  });

  it("makes the picks before the email and lists them with first names only", async () => {
    const { sent, send } = mailbox();
    assert.equal(await sendDueOfficerRecaps(NOW, send), 1);
    assert.equal(readDb().leadAgentRuns.length, 1);
    assert.match(sent[0].html, /Cerebro&#39;s picks today|Cerebro's picks today/);
    assert.match(sent[0].html, /Morgan: Asked for a prequalification 1 day ago\. Readiness \d+ \(rule-based score\)\./);
    assert.match(sent[0].html, /Morgan: Cerebro(&#39;|')s pick: email to approve/);
    assert.doesNotMatch(sent[0].html, /Quartermain|borrowermail|5595550199/);
  });

  it("still makes the picks for an officer who turned the email off", async () => {
    seed([{ ...dana, dailyRecap: false }]);
    const { sent, send } = mailbox();
    assert.equal(await sendDueOfficerRecaps(NOW, send), 0);
    assert.deepEqual(sent, []);
    assert.equal(readDb().leadAgentRuns.length, 1);
  });

  it("changes nothing in the email while the setting is off", async () => {
    delete process.env.CEREBRO_LEAD_AGENT_ENABLED;
    const before = renderOfficerRecap(buildOfficerRecap(dana, NOW), dana);
    const { sent, send } = mailbox();
    await sendDueOfficerRecaps(NOW, send);
    assert.deepEqual(readDb().leadAgentRuns, []);
    assert.deepEqual(readDb().cerebroActions, []);
    assert.deepEqual(buildOfficerRecap(dana, NOW).picks, []);
    assert.equal(sent.length, 0, "nothing else happened for this officer, so no email");
    assert.doesNotMatch(before.html, /picks/);
  });

  it("says what to do next for each pick", async () => {
    const { sent, send } = mailbox();
    await sendDueOfficerRecaps(NOW, send);
    assert.match(sent[0].html, /rule-based score\)\. An email draft is waiting for your approval\./);
  });

  it("does not send an email only to repeat picks there is nothing to do about", async () => {
    writeDb((db) => {
      db.borrowerLeads[0].answers.contactConsent = false;
    });
    const { sent, send } = mailbox();
    assert.equal(await sendDueOfficerRecaps(NOW, send), 0);
    assert.equal(readDb().leadAgentRuns[0].picks[0].nextStep, "none");
    assert.deepEqual(sent, []);
  });

  it("hides earlier picks once the setting is switched off again", async () => {
    await sendDueOfficerRecaps(NOW, mailbox().send);
    delete process.env.CEREBRO_LEAD_AGENT_ENABLED;
    assert.deepEqual(buildOfficerRecap(dana, NOW).picks, []);
  });

  it("sends the catch-up even when the lead run fails", async () => {
    writeDb((db) => {
      db.cerebroActions.push({ id: "cq", createdAt: daysAgo(0.1, NOW), updatedAt: daysAgo(0.1, NOW), loId: "lo_1", borrowerLeadId: "lead_lo_1", kind: "callback_request", status: "awaiting_approval", channel: "phone", body: "Call me", source: "public_chat" });
    });
    const { sent, send } = mailbox();
    const failing = () => {
      throw new Error("lead run broke");
    };
    assert.equal(await sendDueOfficerRecaps(NOW, send, failing), 1);
    assert.equal(sent.length, 1);
  });

  it("drops an erased borrower from saved runs", async () => {
    await sendDueOfficerRecaps(NOW, mailbox().send);
    assert.equal(readDb().leadAgentRuns[0].picks.length, 1);
    erasePrivacyData({ email: "morgan@borrowermail.com" });
    assert.deepEqual(readDb().leadAgentRuns[0].picks, []);
    assert.ok(!JSON.stringify(readDb().leadAgentRuns).includes("lead_lo_1"));
  });
});
