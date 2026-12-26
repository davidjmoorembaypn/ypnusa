import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, it } from "node:test";

const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "ypn-cerebro-dispatch-"));
process.env.LOANPILOT_DATA_DIR = dataDir;

import { dispatchCerebroMessages, SELF_SEND_SINCE, unsubscribeToken, verifyUnsubscribeToken } from "./cerebro-dispatch";
import { cerebroSendsIt } from "./cerebro-queue";
import { recordConsent, recordOptOutAllChannels } from "./consent";
import { appendBorrowerLead, readDb, saveCerebroAction, writeDb } from "./db";
import type { SendEmailInput } from "./email";
import { generateId } from "./id";
import type { BorrowerLeadRecord, CerebroQueuedActionRecord, LoanOfficerRecord } from "./types";
import { unsubscribeBorrower } from "./unsubscribe";

const qualification = { programScores: {}, leadQuality: "strong" as const, urgency: "high" as const, recommendedNextStep: "Call", rationale: [] };
const noon = new Date("2026-11-16T20:00:00Z"); // midday in California

function addOfficer(overrides: Partial<LoanOfficerRecord> = {}): LoanOfficerRecord {
  const officer: LoanOfficerRecord = {
    ...readDb().loanOfficers[0],
    id: generateId("lo"),
    name: "Dana Reyes",
    email: `dana-${Math.random().toString(36).slice(2)}@lender.test`,
    nmlsId: "123456",
    licenses: [{ state: "CA", type: "mlo" }],
    ...overrides,
  };
  writeDb((db) => {
    db.loanOfficers.push(officer);
  });
  return officer;
}

function addLead(loId: string, answers: Partial<BorrowerLeadRecord["answers"]> = {}): string {
  const id = generateId("lead");
  appendBorrowerLead({
    id,
    createdAt: noon.toISOString(),
    assignedLoId: loId,
    qualification,
    crmLeadId: "",
    answers: { loanProgram: "CONVENTIONAL", name: "Sam Buyer", email: "sam@borrowermail.com", zip: "93291", contactConsent: true, ...answers },
  });
  return id;
}

function queue(loId: string, borrowerLeadId: string, overrides: Partial<CerebroQueuedActionRecord> = {}): CerebroQueuedActionRecord {
  const action: CerebroQueuedActionRecord = {
    id: generateId("act"),
    createdAt: noon.toISOString(),
    updatedAt: noon.toISOString(),
    loId,
    borrowerLeadId,
    kind: "follow_up_draft",
    status: "awaiting_approval",
    channel: "email",
    subject: "Following up on your home search",
    body: "Hi Sam,\n\nYou asked on ypnus.com about buying a home. What's a good time for a quick call?\n\nDana",
    source: "public_chat",
    ...overrides,
  };
  saveCerebroAction(action);
  return action;
}

const stored = (id: string) => readDb().cerebroActions.find((item) => item.id === id)!;

async function run() {
  const sent: SendEmailInput[] = [];
  const result = await dispatchCerebroMessages(noon, async (input) => {
    sent.push(input);
    return { sent: true };
  });
  return { result, sent };
}

describe("Cerebro dispatch", () => {
  it("emails a consenting borrower on its own in live mode, with disclosures, AI line and unsubscribe", async () => {
    const officer = addOfficer();
    const action = queue(officer.id, addLead(officer.id));
    const { sent } = await run();
    const mine = sent.filter((mail) => mail.replyTo === officer.email);
    assert.equal(mine.length, 1);
    assert.equal(mine[0].to, "sam@borrowermail.com");
    assert.match(mine[0].html, /Sent by Cerebro, the AI assistant for Dana Reyes/);
    assert.match(mine[0].html, /NMLS #123456/);
    assert.match(mine[0].html, /Equal Housing Opportunity/);
    assert.match(mine[0].html, /unsubscribe\?l=/);
    assert.match(mine[0].headers?.["List-Unsubscribe"] ?? "", /api\/unsubscribe/);
    assert.equal(stored(action.id).status, "sent");
    // Sent once only.
    const again = await run();
    assert.equal(again.sent.filter((mail) => mail.replyTo === officer.email).length, 0);
  });

  it("never sends a draft written for an officer the lead no longer belongs to", async () => {
    const before = addOfficer();
    const after = addOfficer();
    const leadId = addLead(after.id);
    const action = queue(before.id, leadId, { status: "approved", approvedAt: noon.toISOString() });
    const { sent } = await run();
    assert.equal(sent.filter((mail) => mail.replyTo === before.email).length, 0);
    assert.equal(stored(action.id).status, "approved");
  });

  it("waits for the officer in approve mode, then sends once approved", async () => {
    const officer = addOfficer({ cerebroReplyMode: "approve" });
    const action = queue(officer.id, addLead(officer.id));
    assert.equal((await run()).sent.filter((mail) => mail.replyTo === officer.email).length, 0);
    assert.equal(stored(action.id).status, "awaiting_approval");
    saveCerebroAction({ ...stored(action.id), status: "approved", approvedAt: noon.toISOString() });
    const { sent } = await run();
    const mine = sent.filter((mail) => mail.replyTo === officer.email);
    assert.equal(mine.length, 1);
    assert.doesNotMatch(mine[0].html, /Sent by Cerebro, the AI assistant/);
  });

  it("sends nothing on its own to a state the officer isn't licensed in", async () => {
    const officer = addOfficer();
    const action = queue(officer.id, addLead(officer.id, { zip: "75001" }));
    assert.equal((await run()).sent.filter((mail) => mail.replyTo === officer.email).length, 0);
    assert.equal(stored(action.id).status, "awaiting_approval");
    assert.match(stored(action.id).holdReason ?? "", /^Needs your OK/);
  });

  it("sends nothing on its own when the officer hasn't listed licensed states", async () => {
    const officer = addOfficer({ licenses: [] });
    const action = queue(officer.id, addLead(officer.id));
    await run();
    assert.match(stored(action.id).holdReason ?? "", /license for CA/);
  });

  it("never emails a borrower who opted out or never consented", async () => {
    const officer = addOfficer();
    const optedOut = addLead(officer.id);
    recordOptOutAllChannels(optedOut, "test");
    const a = queue(officer.id, optedOut);
    const b = queue(officer.id, addLead(officer.id, { contactConsent: false }));
    assert.equal((await run()).sent.filter((mail) => mail.replyTo === officer.email).length, 0);
    assert.match(stored(a.id).holdReason ?? "", /opted out/);
    assert.match(stored(b.id).holdReason ?? "", /consent/);
  });

  it("checks the next borrower's consent again after an earlier send", async () => {
    const officer = addOfficer();
    const first = queue(officer.id, addLead(officer.id, { email: "first@borrowermail.com" }));
    const secondLead = addLead(officer.id, { email: "next@borrowermail.com" });
    const second = queue(officer.id, secondLead);
    const sent: string[] = [];

    await dispatchCerebroMessages(noon, async (mail) => {
      if (mail.replyTo === officer.email) sent.push(...[mail.to].flat());
      if (mail.to === "first@borrowermail.com") recordOptOutAllChannels(secondLead, "test");
      return { sent: true };
    });

    assert.deepEqual(sent, ["first@borrowermail.com"]);
    assert.equal(stored(first.id).status, "sent");
    assert.match(stored(second.id).holdReason ?? "", /opted out/);
  });

  it("holds texts, refuses drafts with rates or a missing NMLS, and never sends prequal letters", async () => {
    const officer = addOfficer();
    const lead = addLead(officer.id);
    writeDb((db) => {
      db.consents.push({ id: "c_sms_optin", borrowerLeadId: lead, channel: "sms", granted: true, source: "intake_form", at: "2026-10-01T00:00:00Z" });
    });
    const text = queue(officer.id, lead, { channel: "text", body: "Hi Sam, quick check-in. Reply STOP to opt out." });
    const rate = queue(officer.id, lead, { body: "Rates just hit 5.9% APR!" });
    const placeholder = queue(officer.id, lead, { body: "Hi Sam. NMLS #[add your NMLS ID]" });
    const letter = queue(officer.id, lead, { kind: "prequal_letter_draft", status: "approved" });
    assert.equal((await run()).sent.filter((mail) => mail.replyTo === officer.email).length, 0);
    assert.equal(stored(text.id).status, "held");
    assert.match(stored(rate.id).holdReason ?? "", /rate/i);
    assert.match(stored(placeholder.id).holdReason ?? "", /NMLS/);
    assert.equal(stored(letter.id).status, "approved");
  });

  it("keeps a failed send for the next pass", async () => {
    const officer = addOfficer();
    const action = queue(officer.id, addLead(officer.id));
    await dispatchCerebroMessages(noon, async () => ({ sent: false, reason: "Resend down" }));
    assert.equal(stored(action.id).status, "held");
    const { sent } = await run();
    assert.equal(sent.filter((mail) => mail.replyTo === officer.email).length, 1);
  });
});

describe("unsubscribe links", () => {
  it("only accepts this lead's own signed token, and opts the borrower out of everything", () => {
    const officer = addOfficer();
    const lead = addLead(officer.id);
    const other = addLead(officer.id);
    assert.equal(verifyUnsubscribeToken(lead, unsubscribeToken(other)), false);
    assert.equal(unsubscribeBorrower(lead, "forged", "test"), "invalid");
    assert.equal(unsubscribeBorrower(lead, unsubscribeToken(lead), "test"), "unsubscribed");
    const latest = readDb().consents.filter((item) => item.borrowerLeadId === lead);
    assert.deepEqual(new Set(latest.map((item) => item.channel)), new Set(["sms", "call", "email", "ai_voice"]));
    assert.ok(latest.every((item) => item.granted === false));
  });
});

describe("Cerebro dispatch safety", () => {
  it("never auto-sends drafts queued before live replies, or to test leads", async () => {
    const officer = addOfficer();
    const old = queue(officer.id, addLead(officer.id), { createdAt: "2026-11-15T18:00:00Z" });
    const test = queue(officer.id, addLead(officer.id, { email: "someone@example.com" }));
    const marked = queue(officer.id, addLead(officer.id, { name: "Test Borrower (Claude test)" }));
    assert.equal((await run()).sent.filter((mail) => mail.replyTo === officer.email).length, 0);
    assert.equal(stored(old.id).status, "awaiting_approval");
    assert.equal(stored(test.id).status, "awaiting_approval");
    assert.equal(stored(marked.id).status, "awaiting_approval");
  });
});

// Last in this file: the failed write also turns off best-effort saving for the rest of the process.
describe("what Cerebro sends without the officer doing anything", () => {
  const after = new Date("2026-12-21T20:00:00Z"); // a Monday, midday in California
  const fresh = { createdAt: SELF_SEND_SINCE, updatedAt: SELF_SEND_SINCE };
  const withTexting = async (work: () => Promise<void>) => {
    process.env.TWILIO_ACCOUNT_SID = "ACtest";
    process.env.TWILIO_AUTH_TOKEN = "token";
    process.env.TWILIO_FROM_NUMBER = "+15595550000";
    try {
      await work();
    } finally {
      delete process.env.TWILIO_ACCOUNT_SID;
      delete process.env.TWILIO_AUTH_TOKEN;
      delete process.env.TWILIO_FROM_NUMBER;
    }
  };
  async function runAfter() {
    const emails: SendEmailInput[] = [];
    const texts: Array<{ to: string; body: string }> = [];
    const result = await dispatchCerebroMessages(
      after,
      async (input) => {
        emails.push(input);
        return { sent: true };
      },
      async ({ to, body }) => {
        texts.push({ to, body });
        return { status: "sent" };
      },
    );
    return { result, emails, texts };
  }
  const textOptIn = (leadId: string) => recordConsent({ borrowerLeadId: leadId, channel: "sms", granted: true, source: "intake_form", textShown: "I agree to receive texts.", at: "2026-12-18T01:00:00Z" });
  const textLead = (loId: string) => addLead(loId, { phone: "+15595550123" });

  for (const kind of ["review_request_draft", "past_client_checkin_draft", "lead_pick_draft"] as const) {
    it(`sends a new ${kind} on its own, and leaves one written earlier waiting`, async () => {
      const officer = addOfficer();
      const old = queue(officer.id, addLead(officer.id), { kind, createdAt: "2026-12-10T20:00:00Z" });
      const recent = queue(officer.id, addLead(officer.id, { email: "new@borrowermail.com" }), { kind, ...fresh });
      const { emails } = await runAfter();
      assert.deepEqual(emails.filter((mail) => mail.replyTo === officer.email).map((mail) => mail.to), ["new@borrowermail.com"]);
      assert.equal(stored(recent.id).status, "sent");
      assert.equal(stored(old.id).status, "awaiting_approval");
    });
  }

  it("still waits for an officer who chose to approve first", async () => {
    const officer = addOfficer({ cerebroReplyMode: "approve" });
    const action = queue(officer.id, addLead(officer.id), { kind: "review_request_draft", ...fresh });
    const { emails } = await runAfter();
    assert.equal(emails.filter((mail) => mail.replyTo === officer.email).length, 0);
    assert.equal(stored(action.id).status, "awaiting_approval");
  });

  it("never sends a prequalification letter or a call script on its own", async () => {
    const officer = addOfficer();
    const letter = queue(officer.id, addLead(officer.id), { kind: "prequal_letter_draft", ...fresh });
    const call = queue(officer.id, textLead(officer.id), { kind: "callback_request", channel: "phone", ...fresh });
    await withTexting(async () => {
      const { emails, texts } = await runAfter();
      assert.equal(emails.filter((mail) => mail.replyTo === officer.email).length, 0);
      assert.equal(texts.length, 0);
    });
    assert.equal(stored(letter.id).status, "awaiting_approval");
    assert.equal(stored(call.id).status, "awaiting_approval");
  });

  it("texts a borrower who opted in to texts, with the officer's NMLS ID and the STOP line", async () => {
    const officer = addOfficer();
    const leadId = textLead(officer.id);
    textOptIn(leadId);
    const action = queue(officer.id, leadId, { channel: "text", subject: undefined, body: "Hi Sam, it's Dana's assistant. Is now a good time for a quick call about your home search?", ...fresh });
    await withTexting(async () => {
      const { texts, emails } = await runAfter();
      assert.equal(texts.length, 1);
      assert.equal(texts[0].to, "+15595550123");
      assert.match(texts[0].body, /^YPN USA: Cerebro, AI assistant for Dana Reyes\. Hi Sam/);
      assert.match(texts[0].body, /NMLS #123456/);
      assert.match(texts[0].body, /Reply STOP to opt out\.$/);
      assert.equal(emails.filter((mail) => mail.replyTo === officer.email).length, 0);
      // Once only.
      assert.equal((await runAfter()).texts.length, 0);
    });
    assert.equal(stored(action.id).status, "sent");
  });

  it("does not text without a recorded text opt-in, after STOP, or with no texting provider", async () => {
    const officer = addOfficer();
    const noOptIn = queue(officer.id, textLead(officer.id), { channel: "text", ...fresh });
    const stoppedLead = textLead(officer.id);
    textOptIn(stoppedLead);
    recordOptOutAllChannels(stoppedLead, "sms_stop");
    const stopped = queue(officer.id, stoppedLead, { channel: "text", ...fresh });
    await withTexting(async () => {
      assert.equal((await runAfter()).texts.length, 0);
    });
    assert.match(stored(noOptIn.id).holdReason ?? "", /no consent on record/);
    assert.match(stored(stopped.id).holdReason ?? "", /opted out/);

    const consented = textLead(officer.id);
    textOptIn(consented);
    const noProvider = queue(officer.id, consented, { channel: "text", ...fresh });
    assert.equal((await runAfter()).texts.length, 0);
    assert.equal(stored(noProvider.id).status, "held");
  });

  it("never re-sends a text the officer approved before Cerebro could text", async () => {
    const officer = addOfficer();
    const leadId = addLead(officer.id, { phone: "+15595550177" });
    textOptIn(leadId);
    const action = queue(officer.id, leadId, { channel: "text", createdAt: "2026-12-10T20:00:00Z", status: "approved", approvedAt: "2026-12-10T21:00:00Z" });
    await withTexting(async () => {
      // (A text held earlier for want of a provider may go out in this pass; this one must not.)
      assert.equal((await runAfter()).texts.filter((text) => text.to === "+15595550177").length, 0);
    });
    assert.equal(stored(action.id).status, "approved");
    // And the officer's queue says the same thing the sender does: this one is theirs to send.
    await withTexting(async () => {
      assert.equal(cerebroSendsIt(stored(action.id)), false);
      assert.equal(cerebroSendsIt({ kind: "follow_up_draft", channel: "text", createdAt: SELF_SEND_SINCE }), true);
      assert.equal(cerebroSendsIt({ kind: "callback_request", channel: "phone", createdAt: SELF_SEND_SINCE }), false);
    });
    assert.equal(cerebroSendsIt({ kind: "follow_up_draft", channel: "text", createdAt: SELF_SEND_SINCE }), false, "no texting provider");
  });

  it("a text that fails to send is kept and retried, not marked sent", async () => {
    const officer = addOfficer();
    // Its own number: an earlier test here replies STOP from the shared one.
    const leadId = addLead(officer.id, { phone: "+15595550199" });
    textOptIn(leadId);
    const action = queue(officer.id, leadId, { channel: "text", ...fresh });
    await withTexting(async () => {
      await dispatchCerebroMessages(after, async () => ({ sent: true }), async () => ({ status: "failed", reason: "carrier error" }));
    });
    assert.equal(stored(action.id).status, "held");
    assert.equal(stored(action.id).holdReason, "Text didn't send: carrier error");
  });
});

describe("unsubscribe links when the data file can't be written", () => {
  it("does not confirm the opt-out until it is on disk, and the same link works on a retry", () => {
    const officer = addOfficer();
    const lead = addLead(officer.id);
    const storePath = path.join(dataDir, "store.json");
    const optOutsOnDisk = () =>
      (JSON.parse(fs.readFileSync(storePath, "utf8")) as { consents: Array<{ borrowerLeadId: string; granted: boolean }> })
        .consents.filter((item) => item.borrowerLeadId === lead && item.granted === false).length;
    // A directory where the temp snapshot goes makes the disk write fail, as a full or read-only disk would.
    const blocker = `${storePath}.${process.pid}.tmp`;
    fs.mkdirSync(blocker);
    try {
      assert.equal(unsubscribeBorrower(lead, unsubscribeToken(lead), "test"), "not_saved");
      assert.equal(optOutsOnDisk(), 0, "a restart from this file would bring the old consent back");
      // This process already stops contacting them.
      assert.ok(readDb().consents.some((item) => item.borrowerLeadId === lead && item.granted === false));
    } finally {
      fs.rmSync(blocker, { recursive: true, force: true });
    }
    assert.equal(unsubscribeBorrower(lead, unsubscribeToken(lead), "test"), "unsubscribed");
    assert.ok(optOutsOnDisk() >= 4, "every channel's opt-out is in the saved file a restart loads");
  });
});
