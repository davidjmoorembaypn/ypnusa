import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, beforeEach, describe, it } from "node:test";

const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "ypn-past-clients-"));
process.env.LOANPILOT_DATA_DIR = dataDir;

import { checkMarketingCompliance } from "./ai/marketing-compliance";
import { dispatchCerebroMessages } from "./cerebro-dispatch";
import { decideQueuedAction } from "./cerebro-queue";
import { readDb, writeDb } from "./db";
import type { SendEmailInput } from "./email";
import {
  checkInBody,
  checkInDraftFor,
  dueMilestone,
  MAX_CHECK_INS_PER_OFFICER,
  pastClientCheckInsEnabled,
  runPastClientCheckIns,
} from "./past-client-checkins";
import type { BorrowerLeadRecord, CrmLeadRecord, LoanOfficerRecord } from "./types";

const qualification = { programScores: {}, leadQuality: "strong" as const, urgency: "high" as const, recommendedNextStep: "Call", rationale: [] };
const closedAt = "2026-05-20T18:00:00.000Z";
// Six months and one day after closing, midday in California.
const now = new Date("2026-11-21T20:00:00Z");

function officerRecord(): LoanOfficerRecord {
  return {
    ...readDb().loanOfficers[0],
    id: "lo_past_clients",
    name: "Dana Reyes",
    email: "dana@valleyhomeloans.com",
    nmlsId: "445566",
    licenses: [{ state: "CA", type: "mlo" }],
    cerebroReplyMode: "approve",
  };
}

function leadRecord(id: string, answers: Partial<BorrowerLeadRecord["answers"]> = {}): BorrowerLeadRecord {
  return {
    id,
    createdAt: "2026-03-01T18:00:00.000Z",
    assignedLoId: "lo_past_clients",
    qualification,
    crmLeadId: `crm_${id}`,
    answers: { loanProgram: "CONVENTIONAL", name: "Sam Buyer", email: "sam@borrowermail.com", zip: "93291", contactConsent: true, ...answers },
  } as BorrowerLeadRecord;
}

function crmRecord(id: string, overrides: Partial<CrmLeadRecord> = {}): CrmLeadRecord {
  return {
    id: `crm_${id}`,
    createdAt: "2026-03-01T18:00:00.000Z",
    borrowerLeadId: id,
    assignedLoId: "lo_past_clients",
    status: "closed",
    stageUpdatedAt: closedAt,
    notes: [],
    qualificationSnapshot: qualification,
    ...overrides,
  } as CrmLeadRecord;
}

function seed(leads: BorrowerLeadRecord[], crm: CrmLeadRecord[]) {
  writeDb((db) => {
    db.loanOfficers = [officerRecord()];
    db.borrowerLeads = leads;
    db.crmLeads = crm;
    db.cerebroActions = [];
  });
}

describe("past client check-ins", () => {
  beforeEach(() => {
    process.env.PAST_CLIENT_CHECKINS_ENABLED = "true";
  });

  after(() => {
    delete process.env.PAST_CLIENT_CHECKINS_ENABLED;
    fs.rmSync(dataDir, { recursive: true, force: true });
  });

  it("is off unless the setting is exactly true", () => {
    const env = (value?: string) => ({ PAST_CLIENT_CHECKINS_ENABLED: value }) as unknown as NodeJS.ProcessEnv;
    assert.equal(pastClientCheckInsEnabled(env()), false);
    assert.equal(pastClientCheckInsEnabled(env("1")), false);
    assert.equal(pastClientCheckInsEnabled(env("true")), true);

    seed([leadRecord("lead_off")], [crmRecord("lead_off")]);
    delete process.env.PAST_CLIENT_CHECKINS_ENABLED;
    assert.deepEqual(runPastClientCheckIns(now), { enabled: false, drafted: 0 });
    assert.equal(readDb().cerebroActions.length, 0);
  });

  it("finds the check-in that just came due, and nothing between dates", () => {
    const closed = new Date(closedAt);
    assert.equal(dueMilestone(closed, new Date("2026-11-19T20:00:00Z")), undefined, "the day before six months");
    assert.equal(dueMilestone(closed, now)?.id, "6mo");
    assert.equal(dueMilestone(closed, new Date("2027-01-15T20:00:00Z")), undefined, "past the window");
    assert.equal(dueMilestone(closed, new Date("2027-05-25T20:00:00Z"))?.id, "1yr");
    assert.equal(dueMilestone(closed, new Date("2029-05-21T20:00:00Z"))?.elapsed, "three years");
    // The end of a long month lands on the end of a short one.
    assert.equal(dueMilestone(new Date("2026-08-31T18:00:00Z"), new Date("2027-02-28T20:00:00Z"))?.id, "6mo");
  });

  it("writes a draft with no rate, payment, value or number in it", () => {
    const body = checkInBody(leadRecord("lead_copy"), officerRecord(), { elapsed: "two years" });
    assert.match(body, /^Hi Sam,/);
    assert.match(body, /two years since your loan closed/);
    assert.doesNotMatch(body, /\d|%|\$|rate|payment|equity|refinanc|save|lower/i);
    assert.deepEqual(checkMarketingCompliance({ fields: { message: body }, nmlsId: "445566" }), []);
  });

  it("drafts one check-in for the officer's approval, once", () => {
    seed([leadRecord("lead_a")], [crmRecord("lead_a")]);
    assert.deepEqual(runPastClientCheckIns(now), { enabled: true, drafted: 1 });
    const [draft] = readDb().cerebroActions;
    assert.equal(draft.kind, "past_client_checkin_draft");
    assert.equal(draft.status, "awaiting_approval");
    assert.equal(draft.channel, "email");
    assert.equal(draft.checkInMilestone, "6mo");
    assert.equal(draft.loId, "lo_past_clients");

    assert.deepEqual(runPastClientCheckIns(now), { enabled: true, drafted: 0 }, "the same check-in is not drafted twice");
    assert.equal(readDb().cerebroActions.length, 1);
  });

  it("drafts nothing without a closing date, consent, an email, or for a loan that is not closed", () => {
    seed(
      [
        leadRecord("lead_no_date"),
        leadRecord("lead_no_consent", { contactConsent: false }),
        leadRecord("lead_no_email", { email: "" }),
        leadRecord("lead_open"),
        leadRecord("lead_test", { email: "sam@example.com" }),
      ],
      [
        crmRecord("lead_no_date", { stageUpdatedAt: undefined }),
        crmRecord("lead_no_consent"),
        crmRecord("lead_no_email"),
        crmRecord("lead_open", { status: "underwriting" }),
        crmRecord("lead_test"),
      ],
    );
    assert.deepEqual(runPastClientCheckIns(now), { enabled: true, drafted: 0 });
    assert.equal(checkInDraftFor(leadRecord("x"), officerRecord(), "not a date", [], now), undefined);
  });

  it("caps how many it drafts for one officer in a run", () => {
    const ids = Array.from({ length: MAX_CHECK_INS_PER_OFFICER + 3 }, (_, index) => `lead_cap_${index}`);
    seed(ids.map((id) => leadRecord(id)), ids.map((id) => crmRecord(id)));
    assert.equal(runPastClientCheckIns(now).drafted, MAX_CHECK_INS_PER_OFFICER);
  });

  it("one written before automatic sending is not emailed until the officer approves it, and then goes out once", async () => {
    seed([leadRecord("lead_send")], [crmRecord("lead_send")]);
    runPastClientCheckIns(now);
    const draft = readDb().cerebroActions[0];
    const sent: SendEmailInput[] = [];
    const send = async (input: SendEmailInput) => {
      sent.push(input);
      return { sent: true };
    };

    // Even for an officer whose other emails go out without review.
    writeDb((db) => {
      db.loanOfficers[0].cerebroReplyMode = "live";
    });
    await dispatchCerebroMessages(now, send);
    assert.equal(sent.length, 0);
    assert.equal(readDb().cerebroActions[0].status, "awaiting_approval");

    const decision = decideQueuedAction({ officer: readDb().loanOfficers[0], actionId: draft.id, decision: "approve", now });
    assert.equal(decision.ok && decision.cerebroSends, true);
    await dispatchCerebroMessages(now, send);
    assert.equal(sent.length, 1);
    assert.equal(sent[0].to, "sam@borrowermail.com");
    assert.match(sent[0].html, /since your loan closed/);
    assert.equal(readDb().cerebroActions[0].status, "sent");
  });
});
