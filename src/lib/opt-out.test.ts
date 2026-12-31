import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, beforeEach, describe, it } from "node:test";

const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "ypn-opt-out-"));
process.env.LOANPILOT_DATA_DIR = dataDir;
process.env.CEREBRO_LOG_DIR = path.join(dataDir, "logs");
process.env.TWILIO_AUTH_TOKEN = "test-token";

import crypto from "node:crypto";
import { POST as voiceRespond } from "../app/api/voice/respond/route";
import { linkQualifiedLead, runAssistantTurn } from "./ai/chat-agent";
import { setAiProviderForTests, type AiGenerateRequest } from "./ai/provider";
import { updateTrackedBorrower, trackerViewFor } from "./borrower-tracker";
import { decideDispatch } from "./cerebro-dispatch";
import { canContact, latestConsent, recordCaptureConsent } from "./consent";
import { verifyConsentVault } from "./consent-vault";
import { readDb, writeDb } from "./db";
import { handleInboundSms } from "./sms-inbound";
import { isNumberStopped } from "./sms-stops";
import type { ConsentChannel } from "./types";

const PHONE = "+15595550147";
const DAY = new Date("2026-12-29T20:00:00.000Z");

function granted(leadId: string): Record<ConsentChannel, boolean | undefined> {
  const of = (channel: ConsentChannel) => latestConsent(readDb(), leadId, channel)?.granted;
  return { sms: of("sms"), call: of("call"), email: of("email"), ai_voice: of("ai_voice") };
}

function seed(leadId = "lead_1") {
  writeDb((db) => {
    db.borrowerLeads.push({
      id: leadId, createdAt: DAY.toISOString(), assignedLoId: "officer_1", crmLeadId: `crm_${leadId}`,
      answers: { loanProgram: "FHA", name: "Pat Example", email: "pat@example.com", phone: "(559) 555-0147", zip: "93722", contactConsent: true },
      qualification: { leadQuality: "strong", urgency: "high", programScores: {}, recommendedNextStep: "Call", rationale: [] },
    } as never);
    db.crmLeads.push({ id: `crm_${leadId}`, borrowerLeadId: leadId, assignedLoId: "officer_1", status: "new_lead", notes: [] } as never);
    for (const channel of ["email", "sms"]) {
      db.followUps.push({ id: `fu_${channel}_${leadId}`, borrowerLeadId: leadId, channel, status: "pending", plan: "day_1", recipient: "x", scheduledAt: DAY.toISOString() } as never);
    }
  });
  recordCaptureConsent({ borrowerLeadId: leadId, consented: true, email: "pat@example.com", phone: PHONE, capture: { source: "intake_form", channels: ["email", "sms", "call"] } });
}

const pending = () => readDb().followUps.filter((job) => job.status === "pending").map((job) => job.channel);

beforeEach(() => {
  writeDb((db) => {
    db.borrowerLeads = [];
    db.crmLeads = [];
    db.followUps = [];
    db.consents = [];
    db.consentChain = { seq: 0, hash: "0".repeat(64), erased: [] };
    db.smsStops = [];
    db.loAlerts = [];
    db.chatSessions = [];
  });
  seed();
});
after(() => {
  setAiProviderForTests(undefined);
  fs.rmSync(dataDir, { recursive: true, force: true });
});

describe("opt-outs written in ordinary words, by text", () => {
  it("'wrong number' stops texts and calls to that number and tells the officer once", () => {
    const first = handleInboundSms({ from: PHONE, body: "You have the wrong number", messageSid: "SM_wrong" });
    assert.equal(first.action, "opted_out");
    const now = granted("lead_1");
    assert.equal(now.sms, false);
    assert.equal(now.call, false);
    assert.equal(now.ai_voice, false);
    assert.equal(isNumberStopped(readDb(), PHONE), true);
    assert.equal(pending().includes("sms"), false);
    assert.equal(readDb().loAlerts.length, 1);
    assert.equal(handleInboundSms({ from: PHONE, body: "You have the wrong number", messageSid: "SM_wrong" }).action, "duplicate");
    assert.equal(readDb().loAlerts.length, 1);
    assert.equal(verifyConsentVault(readDb()).intact, true);
  });

  it("'don't text me' stops texts to a number no lead has yet", () => {
    assert.equal(handleInboundSms({ from: "+15595550999", body: "please don't text me", messageSid: "SM_new" }).action, "opted_out");
    assert.equal(isNumberStopped(readDb(), "+15595550999"), true);
  });

  it("'not interested' stops automated follow-up and leaves the officer's own calls", () => {
    assert.equal(handleInboundSms({ from: PHONE, body: "Not interested", messageSid: "SM_ni" }).action, "outreach_stopped");
    const now = granted("lead_1");
    assert.deepEqual([now.sms, now.email, now.call], [false, false, true]);
    assert.deepEqual(pending(), []);
    assert.equal(isNumberStopped(readDb(), PHONE), false);
  });

  it("an unclear message pauses outreach until the officer resumes it", () => {
    assert.equal(handleInboundSms({ from: PHONE, body: "Who is this? My SSN is 123-45-6789", messageSid: "SM_who" }).action, "outreach_paused");
    const lead = () => readDb().borrowerLeads.find((item) => item.id === "lead_1")!;
    assert.ok(lead().outreachPausedAt);
    assert.equal(granted("lead_1").sms, true);
    assert.deepEqual(pending(), []);
    assert.doesNotMatch(JSON.stringify([readDb().loAlerts, readDb().crmLeads]), /123-45-6789/);

    const draft = { id: "a1", kind: "nudge", channel: "email", status: "queued", loId: "officer_1", borrowerLeadId: "lead_1", createdAt: DAY.toISOString(), subject: "Hi", body: "Hi" };
    const decision = decideDispatch({ ...draft, kind: "follow_up_draft" } as never, lead(), { id: "officer_1", cerebroReplyMode: "live" } as never, readDb(), DAY);
    assert.notEqual(decision.action, "send");

    const other = updateTrackedBorrower({ userId: "officer_2" }, { leadId: "lead_1", resumeOutreach: true });
    assert.equal(other.ok, false);
    assert.ok(lead().outreachPausedAt);
    assert.ok(trackerViewFor({ userId: "officer_1" }).borrowers[0].outreachPausedAt);
    assert.equal(updateTrackedBorrower({ userId: "officer_1" }, { leadId: "lead_1", resumeOutreach: true }).ok, true);
    assert.equal(lead().outreachPausedAt, undefined);
    // Only what the pause cancelled comes back.
    assert.deepEqual(pending().sort(), ["email", "sms"]);
  });

  it("a pause blocks a draft approved before it, and the officer's later approval sends it", () => {
    writeDb((db) => {
      const lead = db.borrowerLeads.find((item) => item.id === "lead_1")!;
      lead.answers.email = "pat@borrowermail.net";
      lead.outreachPausedAt = "2026-12-29T19:00:00.000Z";
    });
    const officer = { id: "officer_1", name: "Lee Officer", email: "lee@lendermail.net", nmls: "123456", cerebroReplyMode: "live" };
    const draft = { id: "a1", kind: "follow_up_draft", channel: "email", status: "approved", loId: "officer_1", borrowerLeadId: "lead_1", createdAt: "2026-12-29T17:00:00.000Z", subject: "Hi", body: "Hi" };
    const decide = (approvedAt?: string) =>
      decideDispatch({ ...draft, approvedAt } as never, readDb().borrowerLeads.find((item) => item.id === "lead_1"), officer as never, readDb(), DAY);
    const paused = /may have asked us to stop/;
    assert.match(JSON.stringify(decide("2026-12-29T18:00:00.000Z")), paused);
    assert.match(JSON.stringify(decide()), paused);
    assert.doesNotMatch(JSON.stringify(decide("2026-12-29T19:30:00.000Z")), paused);
  });

  it("an ordinary reply changes nothing", () => {
    assert.equal(handleInboundSms({ from: PHONE, body: "Yes, tomorrow at 3 works", messageSid: "SM_ok" }).action, "none");
    assert.equal(granted("lead_1").sms, true);
    assert.equal(pending().length, 2);
  });
});

describe("opt-outs by phone", () => {
  function call(speech: string, sign = true): Promise<Response> {
    const url = "https://ypnus.com/api/voice/respond";
    const params: Record<string, string> = { From: PHONE, SpeechResult: speech, CallSid: "CA1" };
    const data = Object.keys(params).sort().reduce((text, key) => text + key + params[key], url);
    const signature = crypto.createHmac("sha1", "test-token").update(data).digest("base64");
    return Promise.resolve(voiceRespond(new Request(url, { method: "POST", body: new URLSearchParams(params), headers: { "x-twilio-signature": sign ? signature : "bad" } })));
  }

  it("records the request, confirms it and hangs up", async () => {
    const response = await call("Stop calling me");
    const body = await response.text();
    assert.equal(response.status, 200, body);
    assert.match(body, /recorded your request/);
    assert.match(body, /<Hangup\/>/);
    assert.equal(granted("lead_1").call, false);
  });

  it("a bare no to Cerebro's question doesn't end the follow-ups", async () => {
    setAiProviderForTests({ name: "scripted", generate: async () => ({ text: "Okay.", toolCalls: [], stopReason: "end_turn" }) } as never);
    assert.equal((await call("No")).status, 200);
    assert.equal(granted("lead_1").sms, true);
    assert.equal(pending().length, 2);
  });

  it("doesn't say a refusal is recorded when no lead has the number, and keeps it on the chat", async () => {
    writeDb((db) => { db.borrowerLeads = []; });
    setAiProviderForTests({ name: "scripted", generate: async () => ({ text: "Okay.", toolCalls: [], stopReason: "end_turn" }) } as never);
    const body = await (await call("Please don't call me, just text me")).text();
    assert.doesNotMatch(body, /recorded your request/);
    assert.deepEqual(readDb().chatSessions[0].optOutChannels, ["call", "ai_voice"]);
  });

  it("an unsigned request changes nothing", async () => {
    assert.equal((await call("Stop calling me", false)).status, 403);
    assert.equal(granted("lead_1").call, true);
  });
});

describe("opt-outs in web chat", () => {
  function model(toolInput?: Record<string, unknown>) {
    const requests: AiGenerateRequest[] = [];
    setAiProviderForTests({
      name: "scripted",
      async generate(request: AiGenerateRequest) {
        requests.push(structuredClone(request));
        return toolInput && requests.length === 1
          ? { text: "", toolCalls: [{ toolName: "capture_lead_qualification", input: toolInput }], stopReason: "tool_use" }
          : { text: "Sure. What else can I help with?", toolCalls: [], stopReason: "end_turn" };
      },
    } as never);
    return requests;
  }

  it("a channel refused before the lead exists is never granted later in the chat", async () => {
    model();
    const first = await runAssistantTurn({ mode: "lead_qualification", userMessage: "Please don't text me, email is fine" });
    assert.ok(readDb().chatSessions.find((item) => item.id === first.sessionId)?.optOutChannels?.includes("sms"));
    model({ name: "Sam Sample", email: "sam@example.com", phone: "559-555-0188", leadType: "buyer", consent: true, zip: "93722", occupancy: "primary_residence", creditTier: "670-739", purpose: "purchase" });
    const second = await runAssistantTurn({ mode: "lead_qualification", sessionId: first.sessionId, userMessage: "Yes, email me", ipAddress: "203.0.113.7" });
    assert.ok(second.borrowerLeadId);
    const now = granted(second.borrowerLeadId!);
    assert.equal(now.email, true);
    assert.equal(now.sms, false);
    const record = latestConsent(readDb(), second.borrowerLeadId!, "email");
    assert.equal(record?.ipAddress, "203.0.113.7");
    const answers = readDb().borrowerLeads.find((item) => item.id === second.borrowerLeadId)!.answers;
    assert.deepEqual([answers.occupancy, answers.estimatedCreditBand, answers.loanPurpose], ["primary_residence", "670-739", "purchase"]);
  });

  it("a call refused before the lead exists stays refused, on the public site too", async () => {
    for (const mode of ["lead_qualification", "public_site"] as const) {
      model();
      const first = await runAssistantTurn({ mode, userMessage: "Please don't call me, email is fine" });
      const chat = () => readDb().chatSessions.find((item) => item.id === first.sessionId)!;
      assert.ok(chat().optOutChannels?.includes("call"), mode);
      const session = { ...structuredClone(chat()), status: "qualified" as const, capturedFields: { name: "Sam", email: "sam@example.com", phone: "559-555-0188", leadType: "buyer" as const, consent: true, zip: "93722" } };
      linkQualifiedLead(session);
      const leadId = session.borrowerLeadId!;
      assert.deepEqual([granted(leadId).call, granted(leadId).email], [false, true], mode);
      assert.deepEqual(canContact({ db: readDb(), borrowerLeadId: leadId, channel: "call", legacyConsent: true, zip: "93722", now: DAY }), { allowed: false, reason: "opted_out" });
    }
  });

  it("someone who asked not to be contacted is not asked for contact details again", async () => {
    const requests = model({ leadType: "buyer", zip: "93722", name: "Sam" });
    const first = await runAssistantTurn({ mode: "lead_qualification", userMessage: "I'm buying in 93722. Please don't contact me" });
    assert.doesNotMatch(first.reply, /best (?:email|phone)|May a local loan officer/);
    await runAssistantTurn({ mode: "lead_qualification", sessionId: first.sessionId, userMessage: "ok" });
    const system = JSON.stringify(requests.at(-1));
    assert.match(system, /asked not to be contacted/);
    assert.doesNotMatch(system, /next detail still missing is/);
  });

  it("the consent record keeps the time and address of the yes, not of a later message", async () => {
    model({ consent: true, email: "sam@example.com", leadType: "buyer", zip: "93722" });
    const first = await runAssistantTurn({ mode: "lead_qualification", userMessage: "Yes, email me", ipAddress: "203.0.113.7" });
    assert.equal(first.borrowerLeadId, undefined);
    model({ name: "Sam" });
    const second = await runAssistantTurn({ mode: "lead_qualification", sessionId: first.sessionId, userMessage: "I'm Sam", ipAddress: "198.51.100.9" });
    assert.equal(latestConsent(readDb(), second.borrowerLeadId!, "email")?.ipAddress, "203.0.113.7");
    assert.equal(readDb().chatSessions.find((item) => item.id === first.sessionId)?.consentGiven, undefined);
  });

  it("details given after the lead exists are added to it, and nothing else changes", async () => {
    model({ name: "Sam Sample", email: "sam@example.com", leadType: "buyer", consent: true, zip: "93722" });
    const first = await runAssistantTurn({ mode: "lead_qualification", userMessage: "Yes, email me" });
    const answers = () => readDb().borrowerLeads.find((item) => item.id === first.borrowerLeadId)!.answers;
    const before = answers();
    assert.equal(before.occupancy, undefined);
    model({ occupancy: "investment", propertyType: "condo", purpose: "purchase", email: "other@example.com" });
    await runAssistantTurn({ mode: "lead_qualification", sessionId: first.sessionId, userMessage: "It's an investment condo" });
    assert.deepEqual(answers(), { ...before, occupancy: "investment", propertyType: "condo", loanPurpose: "purchase" });
    assert.equal(readDb().borrowerLeads.length, 2);
  });

  it("a Social Security number never reaches the saved chat or the model, taken over or not", async () => {
    const requests = model();
    const { sessionId } = await runAssistantTurn({ mode: "lead_qualification", userMessage: "Hi, my social is 123-45-6789 and I was born 04/12/1985" });
    writeDb((db) => {
      const chat = db.chatSessions.find((item) => item.id === sessionId)!;
      chat.handledBy = "officer";
      chat.officerUserId = "officer_1";
    });
    const taken = await runAssistantTurn({ mode: "lead_qualification", sessionId, userMessage: "SSN 123 45 6789 again" });
    assert.equal(taken.humanMode, true);
    const everything = JSON.stringify([requests, readDb()]);
    assert.doesNotMatch(everything, /123[- ]?45[- ]?6789/);
    assert.doesNotMatch(everything, /04\/12\/1985/);
    assert.match(everything, /Social Security number removed/);
  });
});
