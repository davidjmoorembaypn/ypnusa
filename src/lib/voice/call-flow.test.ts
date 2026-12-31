import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, beforeEach, describe, it } from "node:test";
import type { AiGenerateRequest } from "../ai/provider";

const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "ypn-voice-"));
Object.assign(process.env, { LOANPILOT_DATA_DIR: dataDir, TWILIO_AUTH_TOKEN: "test-token", TWILIO_ACCOUNT_SID: "AC_test", TWILIO_FROM_NUMBER: "+15595550111" });

const OFFICER = "acct_lo";
const LINE = "+15595550100";
const BORROWER = "+15595550123";
/** 11am in California on a weekday. */
const DAY = new Date("2026-12-30T19:00:00.000Z");

// Everything goes through these: no request ever leaves the test.
const outside: string[] = [];
globalThis.fetch = (async (url: unknown) => {
  outside.push(String(url));
  throw new Error("no network in tests");
}) as typeof fetch;

describe("Cerebro by phone and text, with simulated requests", async () => {
  const { POST: inbound } = await import("../../app/api/voice/inbound/route");
  const { POST: transfer } = await import("../../app/api/voice/warm-transfer/route");
  const { setAiProviderForTests } = await import("../ai/provider");
  const { recordConsent } = await import("../consent");
  const { draftOnboardingRecord } = await import("../agent-onboarding");
  const { readDb, writeDb } = await import("../db");
  const { officerSlug } = await import("../officer-profile");
  const { erasePrivacyData, exportPrivacyData } = await import("../privacy-requests");
  const { handleInboundSms } = await import("../sms-inbound");
  const { processDueFollowUps } = await import("../automation");
  const { answerInboundSms, MAX_REPLIES_PER_DAY, smsBody } = await import("../sms-intake");
  const { isNumberStopped } = await import("../sms-stops");
  const live = await import("../live-chat");
  const { callsFor } = await import("./call-view");
  const { readDisclosureAnswer } = await import("./disclosures");
  const { placeCerebroCall } = await import("./outbound");
  const { MAX_WHISPER_LENGTH, whisperText } = await import("./whisper");

  let asked: AiGenerateRequest[] = [];
  function model(text = "What kind of home are you looking for?", tool?: string) {
    asked = [];
    setAiProviderForTests({
      name: "scripted",
      async generate(request: AiGenerateRequest) {
        asked.push(structuredClone(request));
        return tool && asked.length === 1 ? { text: "", toolCalls: [{ toolName: tool, input: { reason: "asked" } }], stopReason: "tool_use" } : { text, toolCalls: [], stopReason: "end_turn" };
      },
    } as never);
  }

  async function post(url: string, params: Record<string, string>, sign = true) {
    const data = Object.keys(params).sort().reduce((text, key) => text + key + params[key], url);
    const signature = sign ? crypto.createHmac("sha1", "test-token").update(data).digest("base64") : "bad";
    const route = url.includes("/warm-transfer") ? transfer : inbound;
    const response = await route(new Request(url, { method: "POST", body: new URLSearchParams(params), headers: { "x-twilio-signature": signature } }));
    return { status: response.status, body: await response.text() };
  }
  const INBOUND = "https://ypnus.com/api/voice/inbound";
  const next = (body: string, attribute = "action") => new RegExp(`<(?:Gather|Dial|Number)[^>]* ?${attribute}="([^"]+)"`).exec(body)![1].replace(/&amp;/g, "&");
  const ring = () => post(INBOUND, { From: BORROWER, To: LINE, CallSid: "CA1" });

  function seed(tier: "elite" | "pro" = "elite") {
    const now = new Date().toISOString();
    writeDb((db) => {
      db.accounts = [{ id: OFFICER, email: "lo@example.com", role: "mlo", createdAt: now, source: "stripe_checkout" }];
      db.revenueSubscriptions = [{ id: "sub_lo", createdAt: now, startedAt: now, tier, status: "active", source: "stripe_webhook", ownerEmail: "lo@example.com", claimedZips: ["93720"] }];
      db.agentOnboarding = [{ ...draftOnboardingRecord(OFFICER, "lo@example.com", now), officerProfile: { fullName: "Lena Officer", nmlsId: "1234567", phone: "5595550199", slug: officerSlug("Lena Officer", OFFICER), updatedAt: now, licenses: [{ state: "CA", type: "mlo" }] } }];
      db.loanOfficers = [{ ...db.loanOfficers[0], id: OFFICER, name: "Lena Officer", email: "lo@example.com", nmlsId: "1234567", licenses: [{ state: "CA", type: "mlo" }], entitlementTier: tier, entitlementStatus: "active" }];
      db.borrowerLeads = [lead("lead_1", OFFICER), lead("lead_other", "acct_other", "+15595550177")];
      Object.assign(db, { chatSessions: [], voiceCalls: [], consents: [], smsStops: [], processedKeys: [], cerebroActions: [], followUps: [], appointments: [] });
    });
  }
  function lead(id: string, assignedLoId: string, phone = BORROWER) {
    return { id, createdAt: "2026-12-29T17:00:00.000Z", assignedLoId, crmLeadId: "", qualification: {} as never, answers: { loanProgram: "CONVENTIONAL" as const, name: "Sam Sample", phone, zip: "93722", contactConsent: true, purchaseRefiIntent: "purchase" as const } };
  }

  beforeEach(() => {
    Object.assign(process.env, { CEREBRO_VOICE_ENABLED: "true", CEREBRO_VOICE_OUTBOUND_ENABLED: "true", CEREBRO_SMS_INTAKE_ENABLED: "true", CEREBRO_VOICE_NUMBERS: JSON.stringify({ [LINE]: OFFICER }) });
    outside.length = 0;
    seed();
    model();
  });
  after(() => {
    setAiProviderForTests(null as never);
    fs.rmSync(dataDir, { recursive: true, force: true });
  });

  describe("a call to the officer's line", () => {
    it("is refused unsigned, and refused while switched off", async () => {
      assert.equal((await post(INBOUND, { From: BORROWER, To: LINE }, false)).status, 403);
      delete process.env.CEREBRO_VOICE_ENABLED;
      assert.equal((await ring()).status, 503);
      assert.equal(readDb().voiceCalls.length, 0);
    });

    it("needs the Exclusive plan and a number set for that officer", async () => {
      seed("pro");
      assert.match((await ring()).body, /isn&apos;t available/);
      seed();
      assert.match((await post(INBOUND, { From: BORROWER, To: "+15595550999" })).body, /isn&apos;t available/);
      assert.equal(readDb().voiceCalls.length, 0);
    });

    it("says it is an AI and that the call is written down before anything reaches the AI", async () => {
      const { body } = await ring();
      assert.match(body, /AI assistant, not a person/);
      assert.match(body, /writes down what you say/);
      assert.equal(asked.length, 0);
      const talk = next(body).replace("stage=agree", "stage=talk");
      await post(talk, { From: BORROWER, SpeechResult: "I want to buy a home" });
      assert.equal(asked.length, 0, "skipping the question never reaches the AI");
    });

    it("talks after a yes, keeps the words and the notice, and removes a Social Security number", async () => {
      const agree = next((await ring()).body);
      const opening = await post(agree, { From: BORROWER, SpeechResult: "Yes, that's fine." });
      const reply = await post(next(opening.body), { From: BORROWER, SpeechResult: "I want to buy. My social is 123-45-6789" });
      assert.match(reply.body, /What kind of home/);
      const call = readDb().voiceCalls[0];
      assert.equal(call.agreed, true);
      assert.equal(readDb().chatSessions[0].officerUserId, OFFICER);
      assert.doesNotMatch(JSON.stringify([asked, readDb().chatSessions]), /6789/);
      const [view] = callsFor(OFFICER);
      assert.match(view.disclosure, /AI assistant/);
      assert.equal(view.transcript[0].from, "borrower");
      assert.deepEqual(callsFor("acct_other"), [], "another officer sees none of it");
      // The caller's number is only on the call, and still finds the words they said.
      writeDb((db) => { db.borrowerLeads = []; delete db.chatSessions[0].capturedFields.phone; });
      const copy = exportPrivacyData({ phone: "(559) 555-0123" }).records;
      assert.equal(copy.voiceCalls?.length, 1);
      assert.equal(copy.chatSessions?.length, 1);
      erasePrivacyData({ phone: "(559) 555-0123" });
      assert.equal(readDb().chatSessions.length + readDb().voiceCalls.length, 0);
    });

    it("anything but a yes goes to the officer, not the AI", async () => {
      for (const answer of [{ SpeechResult: "No thanks" }, { Digits: "2" }, { SpeechResult: "" }, { SpeechResult: "I'd rather talk to a person" }] as Array<Record<string, string>>) {
        const { body } = await post(next((await ring()).body), { From: BORROWER, ...answer });
        assert.match(body, /<Dial[^>]*answerOnBridge="true"[^>]*><Number url=[^>]*>5595550199</);
      }
      assert.equal(asked.length, 0);
    });

    it("records a request to stop", async () => {
      const { body } = await post(next((await ring()).body), { From: BORROWER, SpeechResult: "Stop calling me" });
      assert.match(body, /recorded your request/);
      assert.equal(isNumberStopped(readDb(), BORROWER), true);
    });

    it("puts the caller through only after the officer presses 1", async () => {
      const run = async (digits: string) => {
        model("Let me get Lena for you.", "request_human_handoff");
        const opening = await post(next((await ring()).body), { From: BORROWER, Digits: "1" });
        const dial = (await post(next(opening.body), { From: BORROWER, SpeechResult: "Can I talk to a person?" })).body;
        const whisper = (await post(next(dial, "url"), { To: "+15595550199" })).body;
        assert.match(whisper, /Press 1 to take the call/);
        const accepted = (await post(next(whisper), { Digits: digits })).body;
        return { accepted, done: (await post(next(dial), { DialCallStatus: "completed" })).body };
      };
      const yes = await run("1");
      assert.match(yes.accepted, /<Response\/>/);
      assert.doesNotMatch(yes.done, /<Say/);
      const voicemail = await run("");
      assert.match(voicemail.accepted, /<Hangup\/>/);
      assert.match(voicemail.done, /can&apos;t take the call/);
    });
  });

  it("reads only a plain yes as a yes", () => {
    for (const speech of ["Yes", "yeah sure", "Um, okay", "That's fine"]) assert.equal(readDisclosureAnswer({ speech }), "yes", speech);
    for (const speech of ["No", "yes but I want a person", "not okay", "who is this", "hello", "", "yesterday"]) assert.notEqual(readDisclosureAnswer({ speech }), "yes", speech);
  });

  it("whispers a first name and a goal, and stays short", () => {
    assert.equal(whisperText({ name: "Sam Sample", leadType: "buyer" }), "Cerebro here with a caller. Sam wants to buy a home. Press 1 to take the call.");
    assert.ok(whisperText({ name: "x".repeat(400), leadType: "seller" }).length <= MAX_WHISPER_LENGTH);
    assert.match(whisperText(), /The caller has a home loan question/);
  });

  describe("a call Cerebro places", () => {
    const viewer = { userId: OFFICER, email: "lo@example.com" };
    const dialed: Array<{ to: string; from: string; answerUrl: string }> = [];
    const provider = { name: "fake", configured: () => true, placeCall: async (input: (typeof dialed)[number]) => (dialed.push(input), { ok: true as const, callSid: "CA_out" }) };
    const place = async (leadId = "lead_1", now = DAY) => {
      const result = await placeCerebroCall(viewer, leadId, { now, provider });
      return result.ok ? "called" : result.reason;
    };
    const agreeToAi = () => recordConsent({ borrowerLeadId: "lead_1", channel: "ai_voice", granted: true, source: "test", textShown: "AI calls are OK" });
    beforeEach(() => { dialed.length = 0; });

    it("is refused without a recorded yes to an AI voice, however they agreed to other contact", async () => {
      recordConsent({ borrowerLeadId: "lead_1", channel: "call", granted: true, source: "intake_form", textShown: "Calls are OK" });
      assert.equal(await place(), "no_consent");
      assert.equal(dialed.length, 0);
    });

    it("is refused when off, at night, to a stopped number, to someone else's lead, and on a lower plan", async () => {
      agreeToAi();
      assert.equal(await place("lead_1", new Date("2026-12-31T06:00:00.000Z")), "quiet_hours");
      assert.equal(await place("lead_other"), "not_found");
      writeDb((db) => { db.borrowerLeads[0].answers.zip = undefined; });
      assert.equal(await place(), "location_unknown");
      writeDb((db) => { db.borrowerLeads[0].answers.zip = "93722"; });
      delete process.env.CEREBRO_VOICE_OUTBOUND_ENABLED;
      assert.equal(await place(), "off");
      process.env.CEREBRO_VOICE_OUTBOUND_ENABLED = "true";
      handleInboundSms({ from: BORROWER, body: "STOP", messageSid: "SM_stop" });
      assert.equal(await place(), "stopped");
      seed("pro");
      assert.equal(await place(), "no_line");
      assert.equal(dialed.length, 0);
    });

    it("rings once a day, says who it is, hangs up on voicemail, and 9 stops it", async () => {
      agreeToAi();
      assert.equal(await place(), "called");
      writeDb((db) => { db.voiceCalls[0].startedAt = DAY.toISOString(); });
      assert.equal(await place("lead_1", new Date(DAY.getTime() + 3_600_000)), "already_called");
      assert.deepEqual([dialed[0].to, dialed[0].from], [BORROWER, LINE]);
      const pickup = { From: LINE, To: BORROWER, CallSid: "CA_out" };
      assert.match((await post(dialed[0].answerUrl, { ...pickup, AnsweredBy: "machine_start" })).body, /<Response><Hangup\/>/);
      const { body } = await post(dialed[0].answerUrl, { ...pickup, AnsweredBy: "human" });
      assert.match(body, /AI assistant, not a person, calling for Lena Officer/);
      assert.match(body, /press 9/);
      assert.match((await post(next(body), { ...pickup, Digits: "9" })).body, /recorded your request/);
      assert.equal(isNumberStopped(readDb(), BORROWER), true, "the borrower's number, not our own line");
      assert.equal(isNumberStopped(readDb(), LINE), false);
    });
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
        assert.match(on.texts[0], /I'm Cerebro, an AI assistant\. Want to book a call with Lena Officer\? Reply here/);
        assert.match(on.texts[0], /STOP to opt out[^]*NMLS #1234567/);
        assert.equal(on.job.invitedReply, true);
        assert.ok(on.ms < 10_000, "out within 10 seconds of the form");

        delete process.env.CEREBRO_SMS_INTAKE_ENABLED;
        const off = await firstText();
        assert.doesNotMatch(off.texts[0], /Cerebro|Want to book/);
        assert.equal(off.job.invitedReply, undefined);
        process.env.CEREBRO_SMS_INTAKE_ENABLED = "true";
        writeDb((db) => { db.agentOnboarding = []; });
        assert.doesNotMatch((await firstText()).texts[0], /Want to book/, "no live page, so no one would answer");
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

        assert.equal((await text("Yes please", {})).action, "replied");
        assert.match(asked[0].system, /It began with your own text: "I'm Cerebro, an AI assistant/);
        assert.equal(readDb().appointments.length, 0, "offering a time books nothing");
        assert.equal((await text("The first one")).action, "replied");
        const [booked] = readDb().appointments;
        assert.deepEqual([booked.borrowerLeadId, booked.loId, booked.start, booked.status], ["lead_1", OFFICER, startIso, "booked"]);
        assert.match(sent[1].body, /You're booked/);
        assert.equal(readDb().chatSessions.length, 1);
        assert.match(readDb().chatSessions[0].messages[0].content, /Want to book a call/);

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
