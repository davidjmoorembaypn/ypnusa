import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, describe, it } from "node:test";
import type { BorrowerAnswers } from "./types";

const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "ypn-intake-engine-"));
process.env.LOANPILOT_DATA_DIR = dataDir;
delete process.env.INTAKE_EXTERNAL_WEBHOOK_URL;
delete process.env.OUTREACH_WEBHOOK_URL;
delete process.env.TWILIO_ACCOUNT_SID;
delete process.env.SENDGRID_API_KEY;
delete process.env.MLO_CALENDAR_CONFIG_JSON;

/** Canned borrower replies keyed by the field the assistant asks for. */
const replies: Partial<Record<keyof BorrowerAnswers, string>> = {
  purchaseRefiIntent: "refinance",
  zip: "93720",
  occupancy: "primary_residence",
  targetLoanAmountUsd: "500000",
  estimatedCreditBand: "670-739",
  timeline: "1_3_months",
  name: "Taylor Borrower",
  email: "taylor@example.com",
  phone: "+15555550123",
  contactConsent: "true",
};

describe("intake engine tick loop", async () => {
  const { intakeTick } = await import("./intake-engine");
  const { hydrateAnswers } = await import("./intake-engine");
  const { readDb, writeDb } = await import("./db");

  after(() => {
    fs.rmSync(dataDir, { recursive: true, force: true });
  });

  /** Answer prompts until the session syncs (or we exhaust a safety budget). */
  async function runSession(loanProgram: string, funnelSource?: string) {
    let response = await intakeTick({ loanProgram, funnelSource });
    const prompts: string[] = [];

    for (let step = 0; step < 30 && response.ok && response.phase === "collecting"; step += 1) {
      const active = response.activeStep;
      assert.ok(active, "a collecting response must carry an active step");
      prompts.push(active.id);
      const rawValue = replies[active.field];
      assert.ok(rawValue !== undefined, `no canned reply for ${String(active.field)}`);

      response = await intakeTick({
        sessionId: response.sessionId,
        loanProgram,
        incoming: { field: active.field, rawValue },
      });
    }

    return { response, prompts };
  }

  it("greets, walks the short conversational flow, and syncs a completed borrower", async () => {
    const { response, prompts } = await runSession("conventional", "unit_test_funnel");

    assert.equal(response.ok, true);
    assert.equal(response.phase, "crm_synced");
    assert.equal(response.loanProgram, "CONVENTIONAL");
    assert.equal(response.activeStep, null);
    assert.equal(response.progress.pct, 100);
    assert.deepEqual(prompts, [
      "borrower_goal",
      "property_zip",
      "occupancy",
      "target_amount",
      "timeline",
      "credit_band",
      "borrower_full_name",
      "borrower_phone",
      "borrower_email",
      "contact_consent",
    ]);

    assert.ok(response.crmArtifacts?.borrowerLeadId);
    assert.ok(response.crmArtifacts?.crmLeadId);
    assert.equal(response.crmArtifacts?.alreadyCompleted, false);
    // The borrower sees a friendly wrap-up: no lead score, routing details, officer email or automations.
    assert.match(response.assistantMessage, /you're all set/i);
    assert.doesNotMatch(response.assistantMessage, /Lead aura|LOS composite|Program matrix|coaching|nurture|automation|@/i);
    assert.equal("qualification" in response, false);
    assert.deepEqual(Object.keys(response.crmArtifacts?.assignedOfficer ?? {}).sort(), ["id", "name"]);

    const db = readDb();
    const session = db.sessions.find((entry) => entry.id === response.sessionId);
    assert.equal(session?.status, "crm_synced");
    assert.equal(session?.funnelSource, "unit_test_funnel");
    assert.equal(session?.answers.targetLoanAmountUsd, 500000);
    assert.equal(db.borrowerLeads.at(-1)?.id, response.crmArtifacts?.borrowerLeadId);
    assert.equal(db.crmLeads.at(-1)?.id, response.crmArtifacts?.crmLeadId);
    assert.equal(db.loAlerts.at(-1)?.borrowerLeadId, response.crmArtifacts?.borrowerLeadId);
    assert.ok(db.analyticsEvents.some((entry) => entry.type === "intake_started"));
    assert.ok(db.analyticsEvents.some((entry) => entry.type === "intake_completed"));
  });

  it("uses the same short flow for every funded program", async () => {
    const opening = await intakeTick({ loanProgram: "VA" });

    assert.equal(opening.ok, true);
    assert.match(opening.assistantMessage, /YPN USA intake assistant/);
    assert.equal(opening.activeStep?.id, "borrower_goal");
    assert.deepEqual(opening.progress, { pct: 0, completed: 0, totalApplicable: 10 });

    const second = await intakeTick({
      sessionId: opening.sessionId,
      loanProgram: "VA",
      incoming: { field: "purchaseRefiIntent", rawValue: "purchase" },
    });

    assert.ok(!second.assistantMessage.includes("intake assistant"));
    assert.equal(second.activeStep?.id, "property_zip");
    assert.equal(second.activeStep?.kind, "zip");
  });

  it("replays booking artifacts without duplicating the lead once synced", async () => {
    const { response } = await runSession("CONVENTIONAL");
    const leadsAfterSync = readDb().borrowerLeads.length;

    const replay = await intakeTick({ sessionId: response.sessionId, loanProgram: "CONVENTIONAL" });

    assert.equal(replay.ok, true);
    assert.equal(replay.phase, "crm_synced");
    assert.equal(replay.crmArtifacts?.alreadyCompleted, true);
    assert.equal(replay.crmArtifacts?.borrowerLeadId, response.crmArtifacts?.borrowerLeadId);
    assert.ok((replay.slotPreview?.length ?? 0) > 0);
    assert.equal(readDb().borrowerLeads.length, leadsAfterSync);
  });

  it("locks a synced session against further answers", async () => {
    const { response } = await runSession("CONVENTIONAL");

    const rejected = await intakeTick({
      sessionId: response.sessionId,
      loanProgram: "CONVENTIONAL",
      incoming: { field: "name", rawValue: "Someone Else" },
    });

    assert.equal(rejected.ok, false);
    assert.match(rejected.error ?? "", /Pick a time below/);
    assert.equal(rejected.phase, "crm_synced");
    assert.equal(rejected.answers.name, "Taylor Borrower");
  });

  it("rejects an unfunded program lane", async () => {
    const response = await intakeTick({ loanProgram: "CRYPTO" });

    assert.equal(response.ok, false);
    assert.match(response.error ?? "", /type of home loan/);
    assert.equal(response.sessionId, "");
    assert.equal(response.loanProgram, "FHA");
    assert.equal(readDb().sessions.some((entry) => entry.id === ""), false);
  });

  it("rejects an unknown session id instead of silently starting over", async () => {
    const response = await intakeTick({ sessionId: "sess_missing", loanProgram: "FHA" });

    assert.equal(response.ok, false);
    assert.match(response.error ?? "", /timed out/);
  });

  it("refuses to switch program lanes mid-session", async () => {
    const opening = await intakeTick({ loanProgram: "FHA" });

    const response = await intakeTick({ sessionId: opening.sessionId, loanProgram: "DSCR" });

    assert.equal(response.ok, false);
    assert.match(response.error ?? "", /different loan type/);
    assert.equal(response.loanProgram, "FHA");
  });

  it("detects answers that arrive for a step the assistant is not asking about", async () => {
    const opening = await intakeTick({ loanProgram: "CONVENTIONAL" });

    const response = await intakeTick({
      sessionId: opening.sessionId,
      loanProgram: "CONVENTIONAL",
      incoming: { field: "email", rawValue: "taylor@example.com" },
    });

    assert.equal(response.ok, false);
    assert.match(response.error ?? "", /out of order/);
    assert.equal(response.activeStep?.id, "borrower_goal");
    assert.equal(response.answers.email, undefined);
  });

  it("re-asks the current step when the answer fails coercion", async () => {
    const opening = await intakeTick({ loanProgram: "CONVENTIONAL" });
    const response = await intakeTick({
      sessionId: opening.sessionId,
      loanProgram: "CONVENTIONAL",
      incoming: { field: "purchaseRefiIntent", rawValue: "refinance" },
    });

    assert.equal(response.ok, true);
    assert.equal(response.activeStep?.id, "property_zip");

    const badZip = await intakeTick({
      sessionId: opening.sessionId,
      loanProgram: "CONVENTIONAL",
      incoming: { field: "zip", rawValue: "Fresno" },
    });
    assert.equal(badZip.ok, false);
    assert.equal(badZip.activeStep?.id, "property_zip");
    assert.equal(badZip.answers.zip, undefined);

    const zipped = await intakeTick({
      sessionId: opening.sessionId,
      loanProgram: "CONVENTIONAL",
      incoming: { field: "zip", rawValue: "93720-1234" },
    });
    assert.equal(zipped.ok, true);
    assert.equal(zipped.answers.zip, "93720");
    assert.equal(zipped.activeStep?.id, "occupancy");

    const occupied = await intakeTick({
      sessionId: opening.sessionId,
      loanProgram: "CONVENTIONAL",
      incoming: { field: "occupancy", rawValue: "investment" },
    });
    assert.equal(occupied.activeStep?.id, "target_amount");

    const invalid = await intakeTick({
      sessionId: opening.sessionId,
      loanProgram: "CONVENTIONAL",
      incoming: { field: "targetLoanAmountUsd", rawValue: "a lot" },
    });

    assert.equal(invalid.ok, false);
    assert.equal(invalid.activeStep?.id, "target_amount");
    assert.equal(invalid.assistantMessage, invalid.error);
    assert.equal(invalid.answers.targetLoanAmountUsd, undefined);
  });

  it("defaults the funnel source and echoes it back on every answer", async () => {
    const opening = await intakeTick({ loanProgram: "FHA", funnelSource: "   " });

    assert.equal(opening.answers.funnelSource, "loanpilot_ai_surface");
    assert.equal(
      readDb().sessions.find((entry) => entry.id === opening.sessionId)?.funnelSource,
      "loanpilot_ai_surface",
    );
  });

  it("hydrateAnswers pins the session program and funnel over stored answers", () => {
    const answers = hydrateAnswers({
      id: "sess_x",
      createdAt: "2026-02-02T00:00:00.000Z",
      funnelSource: "session_funnel",
      loanProgram: "JUMBO",
      status: "collecting",
      answers: { loanProgram: "FHA", funnelSource: "stale_funnel", name: "Taylor" },
    });

    assert.equal(answers.loanProgram, "JUMBO");
    assert.equal(answers.funnelSource, "session_funnel");
    assert.equal(answers.name, "Taylor");
  });

  it("offers a ?zip= prefill as a one-tap answer and keeps it on the session", async () => {
    const opening = await intakeTick({ loanProgram: "FHA", prefill: { zip: "93720", officerSlug: "jane-doe-1a2b3c4d" } });
    const stored = readDb().sessions.find((entry) => entry.id === opening.sessionId);
    assert.equal(stored?.prefillZip, "93720");
    assert.equal(stored?.officerSlug, "jane-doe-1a2b3c4d");
    assert.equal(stored?.answers.zip, undefined, "the borrower still answers the ZIP code step");

    const zipStep = await intakeTick({
      sessionId: opening.sessionId,
      loanProgram: "FHA",
      incoming: { field: "purchaseRefiIntent", rawValue: "purchase" },
    });
    assert.equal(zipStep.activeStep?.id, "property_zip");
    assert.deepEqual(zipStep.activeStep?.chips, [{ label: "Yes, 93720", value: "93720" }]);

    const plain = await intakeTick({ loanProgram: "FHA", prefill: { zip: "9372" } });
    assert.equal(readDb().sessions.find((entry) => entry.id === plain.sessionId)?.prefillZip, undefined);
  });

  it("routes a completed lead to the paying loan officer who holds the borrower's ZIP code", async () => {
    const now = new Date().toISOString();
    writeDb((db) => {
      db.revenueSubscriptions.push({
        id: "sub_zip_owner",
        createdAt: now,
        startedAt: now,
        tier: "pro",
        status: "active",
        source: "stripe_webhook",
        ownerEmail: "zip.owner@example.com",
        claimedZips: ["93720"],
      });
    });
    const { response } = await runSession("FHA");
    assert.equal(response.phase, "crm_synced");
    const routedLead = readDb().borrowerLeads.find((lead) => lead.id === response.crmArtifacts?.borrowerLeadId);
    const routedOfficer = readDb().loanOfficers.find((officer) => officer.id === routedLead?.assignedLoId);
    assert.equal(routedOfficer?.email, "zip.owner@example.com");
    // The borrower's browser gets the officer's name for booking, never their email.
    assert.equal(response.crmArtifacts?.assignedOfficer?.id, routedOfficer?.id);
    assert.equal("email" in (response.crmArtifacts?.assignedOfficer ?? {}), false);
    writeDb((db) => {
      db.revenueSubscriptions = db.revenueSubscriptions.filter((entry) => entry.id !== "sub_zip_owner");
    });
  });
});
