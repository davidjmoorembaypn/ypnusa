import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, beforeEach, describe, it } from "node:test";
import type { AiGenerateRequest } from "./ai/provider";

const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "ypn-sms-"));
Object.assign(process.env, { LOANPILOT_DATA_DIR: dataDir, TWILIO_AUTH_TOKEN: "test-token", TWILIO_ACCOUNT_SID: "AC_test", TWILIO_FROM_NUMBER: "+15595550111" });

const OFFICER = "acct_lo";
const BORROWER = "+15595550123";
/** 11am in California on a weekday. */
const DAY = new Date("2026-12-30T19:00:00.000Z");

// Everything goes through these: no request ever leaves the test.
const outside: string[] = [];
globalThis.fetch = (async (url: unknown) => {
  outside.push(String(url));
  throw new Error("no network in tests");
}) as typeof fetch;

describe("Cerebro by text, with simulated messages", async () => {
  const { setAiProviderForTests } = await import("./ai/provider");
  const { recordConsent } = await import("./consent");
  const { draftOnboardingRecord } = await import("./agent-onboarding");
  const { readDb, writeDb } = await import("./db");
  const { officerSlug } = await import("./officer-profile");
  const { handleInboundSms } = await import("./sms-inbound");
  const { processDueFollowUps } = await import("./automation");
  const { answerInboundSms, MAX_REPLIES_PER_DAY, smsBody } = await import("./sms-intake");
  const live = await import("./live-chat");

  let asked: AiGenerateRequest[] = [];
  function model() {
    asked = [];
    setAiProviderForTests({
      name: "scripted",
      async generate(request: AiGenerateRequest) {
        asked.push(structuredClone(request));
        return { text: "What kind of home are you looking for?", toolCalls: [], stopReason: "end_turn" };
      },
    } as never);
  }

  function seed() {
    const now = new Date().toISOString();
    writeDb((db) => {
      db.accounts = [{ id: OFFICER, email: "lo@example.com", role: "mlo", createdAt: now, source: "stripe_checkout" }];
      db.revenueSubscriptions = [{ id: "sub_lo", createdAt: now, startedAt: now, tier: "elite", status: "active", source: "stripe_webhook", ownerEmail: "lo@example.com", claimedZips: ["93720"] }];
      db.agentOnboarding = [{ ...draftOnboardingRecord(OFFICER, "lo@example.com", now), officerProfile: { fullName: "Lena Officer", nmlsId: "1234567", phone: "5595550199", slug: officerSlug("Lena Officer", OFFICER), updatedAt: now, licenses: [{ state: "CA", type: "mlo" }] } }];
      db.loanOfficers = [{ ...db.loanOfficers[0], id: OFFICER, name: "Lena Officer", email: "lo@example.com", nmlsId: "1234567", licenses: [{ state: "CA", type: "mlo" }], entitlementTier: "elite", entitlementStatus: "active" }];
      db.borrowerLeads = [lead("lead_1", OFFICER), lead("lead_other", "acct_other", "+15595550177")];
      Object.assign(db, { chatSessions: [], consents: [], smsStops: [], processedKeys: [], cerebroActions: [], followUps: [], appointments: [] });
    });
  }
  function lead(id: string, assignedLoId: string, phone = BORROWER) {
    return { id, createdAt: "2026-12-29T17:00:00.000Z", assignedLoId, crmLeadId: "", qualification: {} as never, answers: { loanProgram: "CONVENTIONAL" as const, name: "Sam Sample", phone, zip: "93722", contactConsent: true, purchaseRefiIntent: "purchase" as const } };
  }

  beforeEach(() => {
    process.env.CEREBRO_SMS_INTAKE_ENABLED = "true";
    outside.length = 0;
    seed();
    model();
  });
  after(() => {
    assert.deepEqual(outside, [], "nothing left the test");
    setAiProviderForTests(null as never);
    fs.rmSync(dataDir, { recursive: true, force: true });
  });

  describe("a borrower's text", () => {
    const sent: Array<{ to: string; body: string }> = [];
    const send = (async (message: { to: string; body: string }) => (sent.push(message), { status: "sent" })) as never;
    let id = 0;
    const text = (body: string, extra: { now?: Date; from?: string; messageSid?: string } = {}) =>
      answerInboundSms({ from: extra.from ?? BORROWER, body, messageSid: extra.messageSid ?? `SM_${++id}` }, { now: () => extra.now ?? DAY, send });
    const agreed = (leadId = "lead_1") => recordConsent({ borrowerLeadId: leadId, channel: "sms", granted: true, source: "intake_form", textShown: "Texts are OK" });
    beforeEach(() => { sent.length = 0; });

    it("gets no answer while switched off", async () => {
      agreed();
      delete process.env.CEREBRO_SMS_INTAKE_ENABLED;
      assert.deepEqual(await text("Hi"), { action: "ignored", reason: "off" });
      assert.equal(sent.length + asked.length, 0);
    });

    it("is answered once, as an AI, with the officer's NMLS ID and a way out", async () => {
      agreed();
      assert.equal((await text("I want to buy a home", { messageSid: "SM_same" })).action, "replied");
      assert.equal((await text("I want to buy a home", { messageSid: "SM_same" })).action, "ignored");
      assert.equal(sent.length, 1);
      assert.match(asked[0].system, /This conversation is by text message\. Keep every answer to one or two short sentences\.(?! It began)/);
      assert.match(sent[0].body, /^Cerebro, AI assistant for Lena Officer:[^]*NMLS #1234567[^]*Reply STOP to opt out\.$/);
      assert.equal((await text("In Fresno")).action, "replied");
      assert.equal(readDb().chatSessions.length, 1, "the same conversation goes on");
      assert.doesNotMatch(sent[1].body, /^Cerebro, AI/);
    });

    it("is kept for the officer, unanswered, at night, without consent, after STOP, and when paused", async () => {
      const kept = async (now = DAY) => { const result = await text("My social is 123-45-6789", { now }); return result.action === "saved_for_officer" ? result.reason : result.action; };
      assert.equal(await kept(), "no_consent");
      agreed();
      assert.equal(await kept(new Date("2026-12-31T06:00:00.000Z")), "quiet_hours");
      writeDb((db) => { db.borrowerLeads[0].outreachPausedAt = DAY.toISOString(); });
      assert.equal(await kept(), "paused");
      handleInboundSms({ from: BORROWER, body: "STOP", messageSid: "SM_stop2" });
      assert.equal(await kept(), "stopped");
      assert.equal(sent.length + asked.length, 0);
      const saved = JSON.stringify(readDb().chatSessions);
      assert.doesNotMatch(saved, /6789/);
    });

    it("a STOP that arrives while Cerebro is thinking wins", async () => {
      agreed();
      setAiProviderForTests({ name: "slow", generate: async () => { handleInboundSms({ from: BORROWER, body: "STOP", messageSid: "SM_mid" }); return { text: "Great, tell me more.", toolCalls: [], stopReason: "end_turn" }; } } as never);
      assert.deepEqual(await text("Hello"), { action: "saved_for_officer", reason: "stopped" });
      assert.equal(sent.length, 0);
      assert.equal(readDb().chatSessions[0].messages.some((message) => message.role === "assistant"), false, "no answer is shown that never went out");
    });

    it("holds the answer when this message moves the property or the lead", async () => {
      agreed();
      const learns = (input: Record<string, string>) => {
        let calls = 0;
        setAiProviderForTests({ name: "learns", generate: async () => (calls++ ? { text: "Great, tell me more.", toolCalls: [], stopReason: "end_turn" } : { text: "", toolCalls: [{ toolName: "capture_lead_qualification", input }], stopReason: "tool_use" }) } as never);
      };
      learns({ state: "Texas" });
      assert.deepEqual(await text("It's in Texas"), { action: "saved_for_officer", reason: "license" });
      writeDb((db) => { db.chatSessions = []; });
      learns({ zip: "75201" });
      assert.deepEqual(await text("It's in 75201"), { action: "saved_for_officer", reason: "other_officer" });
      assert.notEqual(readDb().borrowerLeads[0].assignedLoId, OFFICER);
      assert.equal(sent.length, 0);
    });

    it("taking back an unsent answer leaves another text's delivered answer alone", async () => {
      agreed();
      const failing = (async () => {
        writeDb((db) => { db.chatSessions[0].messages.push({ id: "delivered", role: "assistant", content: "Delivered.", createdAt: DAY.toISOString() }); });
        return { status: "failed" };
      }) as never;
      const result = await answerInboundSms({ from: BORROWER, body: "Hi", messageSid: "SM_race" }, { now: () => DAY, send: failing });
      assert.equal(result.action, "saved_for_officer");
      assert.deepEqual(readDb().chatSessions[0].messages.filter((message) => message.role === "assistant").map((message) => message.id), ["delivered"]);
    });

    it("says nothing to an unknown number or when two officers share the borrower", async () => {
      assert.deepEqual(await text("Hi", { from: "+15595550444" }), { action: "ignored", reason: "unknown_number" });
      agreed();
      writeDb((db) => { db.borrowerLeads.push(lead("lead_2", "acct_other")); });
      assert.deepEqual(await text("Hi"), { action: "saved_for_officer", reason: "several_officers" });
      assert.equal(sent.length, 0);
    });

    it("stays quiet after a takeover, and the officer can't type into a phone chat by mistake", async () => {
      agreed();
      await text("Hello");
      const viewer = { sub: OFFICER, role: "mlo" };
      const chatId = readDb().chatSessions[0].id;
      assert.equal(live.takeOverChat(chatId, viewer).ok, true);
      assert.equal((await text("Are you there?")).action, "officer_has_it");
      assert.equal(sent.length, 1);
      assert.deepEqual(live.officerReply(chatId, viewer, "Hi"), { ok: false, code: "NOT_A_WEB_CHAT" });
    });

    it("stops after the daily limit, so two machines can't text each other forever", async () => {
      agreed();
      await text("Hello");
      writeDb((db) => {
        db.chatSessions[0].messages = Array.from({ length: MAX_REPLIES_PER_DAY }, (_, index) => ({ id: `m${index}`, role: "assistant" as const, content: "x", createdAt: DAY.toISOString() }));
      });
      assert.deepEqual(await text("Hello"), { action: "saved_for_officer", reason: "daily_limit" });
    });

    it("a yes that Twilio reads as signing up again is still an answer to us, a START is not", () => {
      const reads = (body: string) => handleInboundSms({ from: BORROWER, body, messageSid: `SM_in_${++id}`, optOutType: "START" });
      assert.deepEqual([reads("Yes").alsoMessage, reads("START").alsoMessage], [true, undefined]);
    });

    describe("booking a call by text", () => {
      const firstText = async () => {
        const texts: string[] = [];
        const blocked = globalThis.fetch;
        // Stands in for the texting provider. Nothing leaves the test.
        globalThis.fetch = (async (url: unknown, init?: RequestInit) => {
          if (!String(url).includes("api.twilio.com")) return blocked(url as string, init);
          texts.push(new URLSearchParams(String(init?.body)).get("Body") ?? "");
          return Response.json({ sid: "SM_fake" }, { status: 201 });
        }) as typeof fetch;
        try {
          const job = { id: `fu_${++id}`, borrowerLeadId: "lead_1", plan: "immediate_sms_ack" as const, channel: "sms" as const, recipient: BORROWER, scheduledAt: DAY.toISOString(), status: "pending" as const, bodySummary: "", createdAt: DAY.toISOString() };
          writeDb((db) => void db.followUps.push(job));
          const started = Date.now();
          await processDueFollowUps({ borrowerLeadId: "lead_1", now: DAY });
          return { texts, ms: Date.now() - started, job: readDb().followUps.find((item) => item.id === job.id)! };
        } finally {
          globalThis.fetch = blocked;
        }
      };

      it("the first text offers it only while replies are answered", async () => {
        agreed();
        const on = await firstText();
        assert.equal(on.texts.length, 1);
        assert.match(on.texts[0], /I'm Cerebro, an AI assistant\. To book a call with Lena Officer, reply CALL and I'll send open times/);
        assert.match(on.texts[0], /STOP to opt out[^]*NMLS #1234567/);
        assert.equal(on.job.invitedReply, true);
        assert.ok(on.ms < 10_000, "out within 10 seconds of the form");

        delete process.env.CEREBRO_SMS_INTAKE_ENABLED;
        const off = await firstText();
        assert.doesNotMatch(off.texts[0], /Cerebro|To book/);
        assert.equal(off.job.invitedReply, undefined);
        process.env.CEREBRO_SMS_INTAKE_ENABLED = "true";
        writeDb((db) => { db.agentOnboarding = []; });
        assert.doesNotMatch((await firstText()).texts[0], /To book/, "no live page, so no one would answer");
      });

      it("a yes gets real open times, and a pick lands on the officer's calendar", async () => {
        agreed();
        await firstText();
        let step = 0;
        let startIso = "";
        const callTool = (input: object) => ({ text: "", toolCalls: [{ toolName: "schedule_meeting", input }], stopReason: "tool_use" });
        const say = (words: string) => ({ text: words, toolCalls: [], stopReason: "end_turn" });
        setAiProviderForTests({
          name: "scripted",
          async generate(request: AiGenerateRequest) {
            asked.push(structuredClone(request));
            step += 1;
            if (step === 1) return callTool({});
            if (step === 2) {
              startIso = /\d{4}-\d\d-\d\dT[\d:.]+Z/.exec(JSON.stringify(request.messages))![0];
              return say("I have two times open. Which works?");
            }
            return step === 3 ? callTool({ startIso }) : say("You're booked. Lena will call you at this number.");
          },
        } as never);

        assert.equal(handleInboundSms({ from: BORROWER, body: "CALL", messageSid: "SM_call" }).action, "none", "CALL is not an opt-out word");
        assert.equal((await text("CALL")).action, "replied");
        assert.match(asked[0].system, /It began with your own text: "I'm Cerebro, an AI assistant/);
        assert.equal(readDb().appointments.length, 0, "offering a time books nothing");
        assert.equal((await text("The first one")).action, "replied");
        const [booked] = readDb().appointments;
        assert.deepEqual([booked.borrowerLeadId, booked.loId, booked.start, booked.status], ["lead_1", OFFICER, startIso, "booked"]);
        assert.match(sent[1].body, /You're booked/);
        assert.equal(readDb().chatSessions.length, 1);
        assert.match(readDb().chatSessions[0].messages[0].content, /To book a call/);

        // The same time can't be taken twice, and a second booking isn't made by accident.
        step = 2;
        await text("Book it again");
        assert.equal(readDb().appointments.length, 1);
      });
    });

    it("writes links out and cuts at a sentence", () => {
      assert.equal(smsBody("**Hi** [Book](https://ypnus.com/x)"), "Hi Book: https://ypnus.com/x");
      assert.ok(smsBody("A sentence here. ".repeat(60)).endsWith("here."));
    });
  });

  it("reached nobody outside", () => assert.deepEqual(outside.filter((url) => /twilio/.test(url)), []));
});
