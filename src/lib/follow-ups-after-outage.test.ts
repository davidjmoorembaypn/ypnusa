import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, before, beforeEach, describe, it } from "node:test";

/**
 * The borrower journey end to end, through the real email code with only the network faked: what a
 * made-up borrower gets while the 5-minute timer runs, and what they get after it was off for days
 * (as on the new server from Dec 28 2026).
 */
const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "ypn-follow-ups-outage-"));
process.env.LOANPILOT_DATA_DIR = dataDir;
process.env.RESEND_API_KEY = "re_test";
process.env.SESSION_SECRET ??= "test-session-secret-for-unsubscribe-links";
for (const name of ["TWILIO_ACCOUNT_SID", "OUTREACH_WEBHOOK_URL", "LOANPILOT_DEMO_MODE", "LOANPILOT_DEMO_DAY_MINUTES"]) delete process.env[name];

const DAY = 86_400_000;
const realFetch = globalThis.fetch;
let emails: Array<{ to: string; html: string; headers?: Record<string, string> }> = [];

describe("borrower follow-ups and an outage", async () => {
  const { processDueFollowUps, scheduleBorrowerJourney } = await import("./automation");
  const { appendBorrowerLead, readDb, writeDb } = await import("./db");
  const OFFICER = "officer_outage_test";
  let n = 0;

  before(() => {
    globalThis.fetch = (async (input: string | URL | Request, init?: RequestInit) => {
      const url = String(input instanceof Request ? input.url : input);
      if (!url.includes("resend.com")) throw new Error("offline in tests");
      const body = JSON.parse(String(init?.body)) as { to: string | string[]; html: string; headers?: Record<string, string> };
      emails.push({ ...body, to: [body.to].flat()[0] });
      return new Response(JSON.stringify({ id: "email" }), { status: 200, headers: { "content-type": "application/json" } });
    }) as typeof fetch;
    writeDb((db) => {
      const { id: _id, ...base } = db.loanOfficers[0];
      db.loanOfficers.push({
        ...base, id: OFFICER, name: "Casey Officer", email: "casey@officer.example", nmlsId: "123456",
        entitlementTier: "growth", entitlementStatus: "active", licenses: [{ state: "CA", type: "ca_dre", number: "01234567" }],
      });
    });
  });
  beforeEach(() => { emails = []; });
  after(() => {
    globalThis.fetch = realFetch;
    fs.rmSync(dataDir, { recursive: true, force: true });
  });

  /** A borrower who asked to be contacted, with the whole journey queued. Returns their lead id. */
  function borrower(): string {
    const id = `lead_outage_${++n}`;
    const answers = { loanProgram: "FHA" as const, name: "Taylor Borrower", email: `taylor${n}@borrower.example`, zip: "93720", contactConsent: true };
    appendBorrowerLead({
      id, createdAt: new Date().toISOString(), funnelSource: "unit_test", assignedLoId: OFFICER, crmLeadId: `crm_${id}`, answers,
      qualification: { leadQuality: "strong", urgency: "high", programScores: { overallScore: 70 }, recommendedNextStep: "Route to an MLO", rationale: [] },
    });
    scheduleBorrowerJourney(id, answers);
    return id;
  }
  const at = (days: number) => new Date(Date.now() + days * DAY + 60_000);
  const jobs = (lead: string) => Object.fromEntries(readDb().followUps.filter((job) => job.borrowerLeadId === lead).map((job) => [job.plan, job]));

  await it("sends each step once, on its day, with an unsubscribe link, while the timer runs", async () => {
    const lead = borrower();
    const perDay: number[] = [];
    for (const day of [0, 1, 2, 3, 5, 30, 60, 90]) {
      const start = emails.length;
      await processDueFollowUps({ now: at(day) });
      await processDueFollowUps({ now: at(day) });
      perDay.push(emails.length - start);
    }
    assert.deepEqual(perDay, [1, 1, 0, 1, 1, 1, 1, 1]);
    assert.ok(emails.every((email) => /Unsubscribe/.test(email.html) && email.headers?.["List-Unsubscribe"]));
    assert.ok(Object.values(jobs(lead)).every((job) => job.status === "sent"));
  });

  await it("never sends a step more than three days late", async () => {
    const lead = borrower();
    await processDueFollowUps({ now: at(0) });
    emails = [];
    await processDueFollowUps({ now: at(20) });
    assert.deepEqual(emails, []);
    const after = jobs(lead);
    for (const plan of ["day_1_educational_email", "day_3_book_call_email", "day_5_urgency_email"]) {
      assert.equal(after[plan].status, "cancelled");
      assert.match(after[plan].lastError ?? "", /^Skipped/);
    }
    // What is still to come goes out on its own day.
    await processDueFollowUps({ now: at(30) });
    assert.equal(emails.length, 1);
  });

  await it("sends only the newest of several check-ins that came due together", async () => {
    const lead = borrower();
    await processDueFollowUps({ now: at(0) });
    emails = [];
    await processDueFollowUps({ now: at(3.5) });
    assert.equal(emails.length, 1);
    assert.equal(jobs(lead).day_3_book_call_email.status, "sent");
    assert.equal(jobs(lead).day_1_educational_email.status, "cancelled");
  });

  await it("judges lateness by the day it was meant for, not by the last retry", async () => {
    const lead = borrower();
    writeDb((db) => {
      for (const job of db.followUps) if (job.borrowerLeadId === lead && job.plan === "immediate_confirmation_email") job.scheduledAt = at(6).toISOString();
    });
    await processDueFollowUps({ now: at(6) });
    assert.equal(jobs(lead).immediate_confirmation_email.status, "cancelled");
  });

  await it("still honours an unsubscribe that came in during the outage", async () => {
    const lead = borrower();
    writeDb((db) => {
      db.consents.push({ id: "consent_out", borrowerLeadId: lead, channel: "email", granted: false, source: "unsubscribe_link", textShown: "", at: new Date().toISOString() } as never);
    });
    await processDueFollowUps({ now: at(1) });
    assert.deepEqual(emails, []);
  });
});
