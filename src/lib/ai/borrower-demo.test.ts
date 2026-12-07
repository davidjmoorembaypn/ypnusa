import assert from "node:assert/strict";
import { afterEach, describe, it } from "node:test";
import type { AiGenerateRequest, AiProvider } from "./provider";
import { setAiProviderForTests } from "./provider";
import {
  DEMO_MAX_TURNS,
  parseDemoAnswer,
  resetBorrowerDemoForTests,
  runBorrowerDemo,
  validDemoTranscript,
  violatesDemoGuardrails,
} from "./borrower-demo";

function fakeProvider(text: string, seen: AiGenerateRequest[] = []): AiProvider {
  return {
    name: "fake",
    async generate(request) {
      seen.push(request);
      return { text, toolCalls: [], stopReason: "end" };
    },
  };
}

describe("borrower demo", () => {
  afterEach(() => {
    setAiProviderForTests(undefined);
    resetBorrowerDemoForTests();
    delete process.env.BORROWER_DEMO_DAILY_CAP;
  });

  it("returns Cerebro's reply and the handoff fields, without contact details", async () => {
    const seen: AiGenerateRequest[] = [];
    setAiProviderForTests(
      fakeProvider(
        '```json\n{"reply":"FHA loans are designed for smaller down payments. What area are you looking in?","handoff":{"goal":"First home purchase","program":"FHA","priceRange":"About $380,000","area":"","timeline":"call 559-555-0142"}}\n```',
        seen,
      ),
    );
    const result = await runBorrowerDemo([{ role: "user", content: "First home, about $380k, FHA?" }]);
    assert.equal(result.ok, true);
    if (!result.ok) return;
    assert.match(result.reply, /FHA loans/);
    assert.deepEqual(result.handoff, { goal: "First home purchase", program: "FHA", priceRange: "About $380,000" });
    assert.equal(result.turnsLeft, DEMO_MAX_TURNS - 1);
    assert.equal(seen[0].tools, undefined, "the demo never gets tools");
  });

  it("replaces rate quotes and approval language with a safe reply", () => {
    for (const bad of [
      "Rates are around 6.5% right now.",
      "You'd get 6.25% APR on that.",
      "Good news, you're pre-approved!",
      "You qualify for FHA.",
      "That works out to $2,400 a month.",
      "You may qualify for FHA.",
      "You'd likely qualify.",
      "You're eligible for a VA loan.",
      "Your payment is $2,400/mo.",
    ]) {
      assert.equal(violatesDemoGuardrails(bad), true, bad);
      assert.doesNotMatch(parseDemoAnswer(JSON.stringify({ reply: bad, handoff: {} })).reply, /%|approved|qualify|a month/);
    }
    assert.equal(violatesDemoGuardrails("FHA loans allow as little as 3.5% down."), false);
    assert.equal(violatesDemoGuardrails("Your loan officer will check your eligibility and what you qualify for."), false);
  });

  it("keeps rate, payment and contact details off the handoff card", () => {
    const { handoff } = parseDemoAnswer(
      JSON.stringify({ reply: "Thanks!", handoff: { goal: "Call (559) 555-0142", priceRange: "$2,400/mo", area: "Fresno, CA", timeline: "You'd qualify by June" } }),
    );
    assert.deepEqual(handoff, { area: "Fresno, CA" });
    assert.deepEqual(parseDemoAnswer(JSON.stringify({ reply: "Hi", handoff: { priceRange: "About $380,000" } })).handoff, { priceRange: "About $380,000" });
  });

  it("keeps the reply of a cut-off answer and never shows raw JSON", () => {
    const cut = parseDemoAnswer('{"reply":"VA loans often need no down payment. What area are you looking in?","handoff":{"goal":"Purch');
    assert.equal(cut.reply, "VA loans often need no down payment. What area are you looking in?");
    const cutEarly = parseDemoAnswer('{"reply":"Welcome! As a veteran, you may be');
    assert.doesNotMatch(cutEarly.reply, /^\{|"reply"/);
  });

  it("keeps a clean follow-up draft and drops one with rates or contact details", () => {
    const ok = parseDemoAnswer(JSON.stringify({ reply: "Hi", handoff: {}, followUp: "Hi, this is [Your Name]. Can we talk about your Visalia search today?" }));
    assert.match(ok.followUp ?? "", /Visalia/);
    for (const bad of ["Rates are 6.5% today, [Your Name]", "Call me at 559-555-0142", "You're pre-approved!", "Email me at a@b.com"]) {
      assert.equal(parseDemoAnswer(JSON.stringify({ reply: "Hi", handoff: {}, followUp: bad })).followUp, undefined, bad);
    }
  });

  it("carries a full conversation, then refuses one message past the limit, bad transcripts and calls past the daily cap", async () => {
    setAiProviderForTests(fakeProvider('{"reply":"Thanks!","handoff":{}}'));
    const conversation = (borrowerTurns: number) =>
      Array.from({ length: borrowerTurns * 2 - 1 }, (_, i) => ({ role: i % 2 === 0 ? "user" : "assistant", content: `m${i}` }));
    const last = await runBorrowerDemo(conversation(DEMO_MAX_TURNS));
    assert.equal(last.ok, true, "the last allowed borrower message still gets a reply");
    assert.ok(DEMO_MAX_TURNS >= 8, "long enough for a realistic first conversation");
    const long = conversation(DEMO_MAX_TURNS + 1);
    assert.deepEqual(await runBorrowerDemo(long), { ok: false, reason: "invalid" });
    assert.equal(validDemoTranscript([{ role: "assistant", content: "hi" }]), null);
    assert.equal(validDemoTranscript([{ role: "user", content: "x".repeat(401) }]), null);

    resetBorrowerDemoForTests();
    process.env.BORROWER_DEMO_DAILY_CAP = "1";
    assert.equal((await runBorrowerDemo([{ role: "user", content: "hi" }])).ok, true);
    assert.deepEqual(await runBorrowerDemo([{ role: "user", content: "hi" }]), { ok: false, reason: "daily_cap" });
  });

  it("says the demo is unavailable when no AI provider is set up", async () => {
    setAiProviderForTests(null);
    assert.deepEqual(await runBorrowerDemo([{ role: "user", content: "hi" }]), { ok: false, reason: "unavailable" });
  });
});
