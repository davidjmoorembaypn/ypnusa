import assert from "node:assert/strict";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { after, before, beforeEach, describe, it } from "node:test";
import type { AddressInfo } from "node:net";
import type { BorrowerLeadRecord, ScheduledFollowUpRecord } from "./types";

const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "ypn-automation-"));
process.env.LOANPILOT_DATA_DIR = dataDir;
delete process.env.TWILIO_ACCOUNT_SID;
delete process.env.SENDGRID_API_KEY;
delete process.env.OUTREACH_WEBHOOK_URL;
delete process.env.COUNTY_LOOKUP_API_URL;
delete process.env.CENSUS_API_BASE;
delete process.env.RENTAL_DEMAND_API_URL;
delete process.env.COUNTY_EVENTS_API_URL;

function buildLead(overrides: Partial<BorrowerLeadRecord> = {}): BorrowerLeadRecord {
  return {
    id: `lead_${Math.random().toString(36).slice(2, 10)}`,
    createdAt: new Date().toISOString(),
    funnelSource: "unit_test",
    assignedLoId: "lo_jordan_lee",
    crmLeadId: "crm_test",
    answers: {
      loanProgram: "FHA",
      name: "Taylor Borrower",
      email: "taylor@example.com",
      phone: "+15555550123",
      timeline: "1_3_months",
      estimatedCreditBand: "670-739",
      contactConsent: true,
    },
    qualification: {
      leadQuality: "strong",
      urgency: "high",
      programScores: { overallScore: 70 },
      recommendedNextStep: "Route to an MLO",
      rationale: [],
    },
    ...overrides,
  };
}

function buildFollowUp(borrowerLeadId: string, overrides: Partial<ScheduledFollowUpRecord> = {}): ScheduledFollowUpRecord {
  return {
    id: `fu_${Math.random().toString(36).slice(2, 10)}`,
    borrowerLeadId,
    plan: "day_1_educational_email",
    channel: "email",
    recipient: "taylor@example.com",
    scheduledAt: new Date(Date.now() - 60_000).toISOString(),
    status: "pending",
    bodySummary: "Education drip.",
    createdAt: new Date().toISOString(),
    ...overrides,
  };
}

describe("automation.ts outreach personalization connector", async () => {
  const { processDueFollowUps, scheduleBorrowerJourney } = await import("./automation");
  const { appendBorrowerLead, persistFollowUpsBatch, readDb, writeDb } = await import("./db");

  let server: http.Server;
  let received: Array<{ body: string; subject: string; recipient: string }> = [];

  before(async () => {
    writeDb((db) => {
      const officer = db.loanOfficers.find((item) => item.id === "lo_jordan_lee");
      assert.ok(officer);
      officer.entitlementTier = "growth";
      officer.entitlementStatus = "active";
      // Every borrower message must show the officer's NMLS ID, so the test officer has one.
      officer.nmlsId = "123456";
      // Unreviewed journey messages only go to borrowers in a state the officer lists.
      officer.licenses = [{ state: "CA", type: "ca_dre", number: "01234567" }];
    });
    server = http.createServer((req, res) => {
      let raw = "";
      req.on("data", (chunk) => {
        raw += chunk;
      });
      req.on("end", () => {
        const parsed = JSON.parse(raw);
        received.push({ body: parsed.body, subject: parsed.subject, recipient: parsed.recipient });
        res.writeHead(200, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ id: "webhook_msg_1" }));
      });
    });
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    const port = (server.address() as AddressInfo).port;
    process.env.OUTREACH_WEBHOOK_URL = `http://127.0.0.1:${port}/webhook`;
  });

  after(async () => {
    delete process.env.OUTREACH_WEBHOOK_URL;
    await new Promise<void>((resolve) => server.close(() => resolve()));
    fs.rmSync(dataDir, { recursive: true, force: true });
  });

  beforeEach(() => {
    received = [];
  });

  it("includes ZIP-derived personalization in outreach copy when the lead has a ZIP", async () => {
    const lead = buildLead({ answers: { ...buildLead().answers, zip: "92672" } });
    appendBorrowerLead(lead);
    const followUp = buildFollowUp(lead.id);
    persistFollowUpsBatch([followUp]);

    const summary = await processDueFollowUps({ borrowerLeadId: lead.id });

    assert.equal(summary.processed, 1);
    assert.equal(summary.failed, 0);
    assert.equal(received.length, 1);
    assert.match(
      received[0].body,
      /Every ZIP code is different|Rental demand|Households in/,
      "expected the personalization line to be appended to the outreach body",
    );

    const job = readDb().followUps.find((entry) => entry.id === followUp.id);
    assert.equal(job?.status, "sent");
    assert.equal(job?.deliveryProvider, "webhook");
  });

  it("stops drip emails once the officer moves the loan to Application, and sends them while it is Contacted", async () => {
    const inContract = buildLead();
    const talking = buildLead();
    appendBorrowerLead(inContract);
    appendBorrowerLead(talking);
    writeDb((db) => {
      for (const [item, status] of [[inContract, "application"], [talking, "contacted"]] as const) {
        db.crmLeads.push({
          id: `crm_${item.id}`,
          createdAt: item.createdAt,
          borrowerLeadId: item.id,
          assignedLoId: item.assignedLoId,
          status,
          notes: [],
          qualificationSnapshot: item.qualification,
        });
      }
    });
    const stopped = buildFollowUp(inContract.id);
    const sent = buildFollowUp(talking.id);
    persistFollowUpsBatch([stopped, sent]);

    await processDueFollowUps({ borrowerLeadId: inContract.id });
    await processDueFollowUps({ borrowerLeadId: talking.id });

    const stoppedJob = readDb().followUps.find((entry) => entry.id === stopped.id);
    assert.equal(stoppedJob?.status, "cancelled");
    assert.match(stoppedJob?.lastError ?? "", /loan is at Application/);
    assert.equal(readDb().followUps.find((entry) => entry.id === sent.id)?.status, "sent");
    assert.equal(received.length, 1, "only the Contacted borrower was emailed");
  });

  it("delivers successfully and omits personalization when the lead has no ZIP", async () => {
    const lead = buildLead();
    assert.equal(lead.answers.zip, undefined);
    appendBorrowerLead(lead);
    const followUp = buildFollowUp(lead.id);
    persistFollowUpsBatch([followUp]);

    const summary = await processDueFollowUps({ borrowerLeadId: lead.id });

    assert.equal(summary.processed, 1);
    assert.equal(summary.failed, 0);
    assert.equal(received.length, 1);
    assert.equal(
      received[0].body.includes("Every ZIP is different"),
      false,
      "no ZIP means no personalization line should be appended",
    );

    const job = readDb().followUps.find((entry) => entry.id === followUp.id);
    assert.equal(job?.status, "sent");
  });

  it("falls back to demo delivery when no provider is configured", async () => {
    delete process.env.OUTREACH_WEBHOOK_URL;
    try {
      const lead = buildLead();
      appendBorrowerLead(lead);
      const followUp = buildFollowUp(lead.id);
      persistFollowUpsBatch([followUp]);

      const summary = await processDueFollowUps({ borrowerLeadId: lead.id });

      assert.equal(summary.processed, 1);
      const job = readDb().followUps.find((entry) => entry.id === followUp.id);
      assert.equal(job?.status, "sent");
      assert.equal(job?.deliveryProvider, "demo");
    } finally {
      const port = (server.address() as AddressInfo).port;
      process.env.OUTREACH_WEBHOOK_URL = `http://127.0.0.1:${port}/webhook`;
    }
  });

  it("does not create duplicate follow-up jobs when processing", async () => {
    const lead = buildLead();
    appendBorrowerLead(lead);
    const followUp = buildFollowUp(lead.id);
    persistFollowUpsBatch([followUp]);

    const countBefore = readDb().followUps.length;
    await processDueFollowUps({ borrowerLeadId: lead.id });
    const countAfter = readDb().followUps.length;

    assert.equal(countAfter, countBefore);
  });

  it("defers (does not send) a follow-up once the officer's tier-scaled automation limit is reached", async () => {
    const { writeDb } = await import("./db");
    writeDb((db) => {
      db.loanOfficers.push({
        id: "lo_free_tier_test",
        name: "Free Tier Officer",
        email: "free-tier@example.com",
        specialties: ["FHA"],
        weeklyWindows: [],
        entitlementTier: "free",
        entitlementStatus: "active",
      });
    });

    const lead = buildLead({ assignedLoId: "lo_free_tier_test" });
    appendBorrowerLead(lead);
    const followUp = buildFollowUp(lead.id);
    persistFollowUpsBatch([followUp]);

    const summary = await processDueFollowUps({ borrowerLeadId: lead.id });

    // Deferred, not a failure — the free tier's automation limit is 0.
    assert.equal(summary.processed, 0);
    assert.equal(summary.failed, 0);
    assert.equal(received.length, 0, "no outreach should have actually been delivered");

    const job = readDb().followUps.find((entry) => entry.id === followUp.id);
    assert.equal(job?.status, "pending");
    assert.match(job?.lastError ?? "", /daily automation limit/);
  });

  it("keeps the existing cadence and contactConsent gating unchanged", () => {
    const consented = scheduleBorrowerJourney("lead_consent_yes", {
      loanProgram: "FHA",
      contactConsent: true,
      email: "consent@example.com",
      phone: "+15555550199",
    });
    assert.equal(consented.length, 8);
    assert.deepEqual(
      consented.map((job) => job.plan),
      [
        "immediate_confirmation_email",
        "immediate_sms_ack",
        "day_1_educational_email",
        "day_3_book_call_email",
        "day_5_urgency_email",
        "day_30_check_in",
        "day_60_check_in",
        "day_90_check_in",
      ],
    );

    const declined = scheduleBorrowerJourney("lead_consent_no", {
      loanProgram: "FHA",
      contactConsent: false,
    });
    assert.equal(declined.length, 0);
  });
});

describe("automation.ts consent gate", async () => {
  const { processDueFollowUps } = await import("./automation");
  const { appendBorrowerLead, persistFollowUpsBatch, readDb, writeDb } = await import("./db");
  // 2026-11-16 standard time: noon Pacific / 3pm Eastern, and 10pm Pacific.
  const NOON_PACIFIC = new Date("2026-11-16T20:00:00Z");
  const TEN_PM_PACIFIC = new Date("2026-11-17T06:00:00Z");

  it("cancels a follow-up for a borrower who opted out", async () => {
    const lead = buildLead();
    appendBorrowerLead(lead);
    writeDb((db) => {
      db.consents.push({ id: "c_out", borrowerLeadId: lead.id, channel: "email", granted: false, source: "test", at: "2026-11-01T00:00:00Z" });
    });
    const followUp = buildFollowUp(lead.id, { scheduledAt: "2026-11-16T00:00:00Z" });
    persistFollowUpsBatch([followUp]);

    const summary = await processDueFollowUps({ borrowerLeadId: lead.id, now: NOON_PACIFIC });

    assert.equal(summary.processed, 0);
    const job = readDb().followUps.find((entry) => entry.id === followUp.id);
    assert.equal(job?.status, "cancelled");
  });

  it("holds an overnight text until the morning", async () => {
    const lead = buildLead();
    lead.answers.zip = "93722";
    appendBorrowerLead(lead);
    const followUp = buildFollowUp(lead.id, {
      plan: "day_30_check_in",
      channel: "sms",
      recipient: lead.answers.phone,
      scheduledAt: "2026-11-17T05:00:00Z",
      createdAt: "2026-10-18T00:00:00Z",
    });
    persistFollowUpsBatch([followUp]);
    writeDb((db) => {
      db.consents.push({ id: "c_sms_optin", borrowerLeadId: lead.id, channel: "sms", granted: true, source: "intake_form", at: "2026-10-01T00:00:00Z" });
    });

    const summary = await processDueFollowUps({ borrowerLeadId: lead.id, now: TEN_PM_PACIFIC });

    assert.equal(summary.processed, 0);
    const job = readDb().followUps.find((entry) => entry.id === followUp.id);
    assert.equal(job?.status, "pending");
    assert.ok(job && new Date(job.scheduledAt).getTime() > TEN_PM_PACIFIC.getTime());
  });

  it("holds even the instant reply to a lead that came in at night", async () => {
    const lead = buildLead();
    lead.answers.zip = "93722";
    appendBorrowerLead(lead);
    const followUp = buildFollowUp(lead.id, {
      plan: "immediate_sms_ack",
      channel: "sms",
      recipient: lead.answers.phone,
      scheduledAt: "2026-11-17T05:59:00Z",
      createdAt: "2026-11-17T05:59:00Z",
    });
    persistFollowUpsBatch([followUp]);
    writeDb((db) => {
      db.consents.push({ id: "c_sms_night", borrowerLeadId: lead.id, channel: "sms", granted: true, source: "intake_form", at: "2026-10-01T00:00:00Z" });
    });

    const summary = await processDueFollowUps({ borrowerLeadId: lead.id, now: TEN_PM_PACIFIC });

    assert.equal(summary.processed, 0);
    const job = readDb().followUps.find((entry) => entry.id === followUp.id);
    assert.equal(job?.status, "pending");
    assert.equal(job?.scheduledAt, "2026-11-17T16:00:00.000Z");
  });

  it("does not text a borrower whose ZIP code is not on file", async () => {
    const lead = buildLead();
    appendBorrowerLead(lead);
    const followUp = buildFollowUp(lead.id, { plan: "immediate_sms_ack", channel: "sms", recipient: lead.answers.phone, scheduledAt: "2026-11-16T19:59:00Z" });
    persistFollowUpsBatch([followUp]);
    writeDb((db) => {
      db.consents.push({ id: "c_sms_nowhere", borrowerLeadId: lead.id, channel: "sms", granted: true, source: "intake_form", at: "2026-10-01T00:00:00Z" });
    });
    await processDueFollowUps({ borrowerLeadId: lead.id, now: NOON_PACIFIC });
    const job = readDb().followUps.find((entry) => entry.id === followUp.id);
    assert.equal(job?.status, "cancelled");
    assert.match(job?.lastError ?? "", /ZIP code/);
  });
});
