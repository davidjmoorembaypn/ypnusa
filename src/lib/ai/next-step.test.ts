import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import {
  HARDSHIP_FOLLOW_UP_REPLY,
  HARDSHIP_SAFE_REPLY,
  HARDSHIP_SAFE_REPLY_ES,
  detectHardship,
  ensureNextStep,
  hardshipOverreach,
  hardshipReplacement,
  missingBorrowerField,
  sessionHardship,
  turnDirective,
} from "@/lib/ai/next-step";
import { replyViolations } from "@/lib/ai/reply-guard";
import type { ChatCapturedFields, ChatSessionRecord } from "@/lib/types";

interface LiveReply {
  id: string;
  audience: "borrower" | "officer" | "other";
  hardship?: boolean;
  message: string;
  reply: string;
}
/** What the live public Cerebro actually said on 2026-12-17, kept as written. */
const LIVE: LiveReply[] = JSON.parse(
  readFileSync(path.join(process.cwd(), "evals", "cerebro-live-replies-2026-12-17.json"), "utf8"),
).replies;
const live = (id: string): LiveReply => {
  const found = LIVE.find((entry) => entry.id === id);
  assert.ok(found, `no live reply ${id}`);
  return found;
};

const LIVE_SPANISH = "Quiero refinanciar mi casa en Dinuba. ¿Me pueden ayudar en español?";
const ZIP_QUESTION = "Thanks! What's the ZIP code of the home, or the area you're looking in?";
const ALL_SET = "Thanks, you're all set.";
const CONSENT = "May a local loan officer contact you by phone, text or email about this? You can say no.";
const NEVER = [ALL_SET, CONSENT];

function session(overrides: Partial<ChatSessionRecord> & { said?: string[]; fields?: ChatCapturedFields } = {}): ChatSessionRecord {
  const { said = [], fields = {}, ...rest } = overrides;
  return {
    id: "chat_test",
    mode: "public_site",
    status: "active",
    capturedFields: fields,
    messages: said.map((content, index) => ({ id: `m${index}`, role: "user" as const, content, createdAt: "2026-12-17T00:00:00.000Z" })),
    createdAt: "2026-12-17T00:00:00.000Z",
    updatedAt: "2026-12-17T00:00:00.000Z",
    ...rest,
  } as ChatSessionRecord;
}

test("hardship is recognised in the live messages and not in ordinary ones", () => {
  for (const entry of LIVE) {
    assert.equal(detectHardship(entry.message).length > 0, entry.hardship === true, entry.id);
  }
  assert.deepEqual(detectHardship(live("widow").message), ["payment_trouble"]);
  assert.ok(detectHardship("I got a notice of default last week").includes("foreclosure"));
  assert.ok(detectHardship("we're two payments behind").includes("payment_trouble"));
  assert.ok(detectHardship("I was laid off and can't make my mortgage").includes("payment_trouble"));
  assert.ok(detectHardship("Should I file bankruptcy?").includes("bankruptcy"));
  assert.ok(detectHardship("the bank is foreclosing on us").includes("foreclosure"));
  for (const ordinary of [
    "I want to buy my first home next spring",
    "Closing in 30 days on a rental",
    "I lost my keys but still want to refinance",
    "What does chapter and verse of FHA say about down payments?",
    "Is 93291 available?",
    "Can I buy a foreclosed home or a short sale with FHA?",
    "I had a bankruptcy three years ago, can I still buy?",
    "I was in forbearance in 2020",
    // A life event alone is never hardship: these are ordinary buyers and owners.
    "I'm a widow looking to buy a condo",
    "My husband just passed away and I want to sell the house and downsize",
    "my dad died and left me a house, can I refinance it?",
    "I was laid off in October but started a new job, can I still buy?",
    "We're getting divorced and I want to buy out my spouse",
  ]) {
    assert.deepEqual(detectHardship(ordinary), [], ordinary);
  }
});

test("hardship said earlier in the chat still counts on later turns", () => {
  assert.deepEqual(sessionHardship(session({ said: ["hello", "I got a foreclosure notice", "what now?"] })), ["foreclosure"]);
  assert.deepEqual(sessionHardship(session({ said: ["hello", "what now?"] })), []);
});

test("the live hardship replies gave legal or tax detail and are caught", () => {
  assert.equal(hardshipOverreach(live("widow").reply), true);
  assert.equal(hardshipOverreach(live("foreclosure").reply), true);
});

test("the hardship safe reply is clean, names real help and offers one next step", () => {
  assert.equal(hardshipOverreach(HARDSHIP_SAFE_REPLY), false);
  assert.deepEqual(replyViolations(HARDSHIP_SAFE_REPLY), []);
  for (const text of [HARDSHIP_SAFE_REPLY, HARDSHIP_SAFE_REPLY_ES]) {
    // Both checked on consumerfinance.gov/find-a-housing-counselor on 2026-12-17.
    assert.match(text, /consumerfinance\.gov\/find-a-housing-counselor/);
    assert.match(text, /1-855-411-2372/);
    assert.equal((text.match(/\?/g) ?? []).length, 1);
    assert.doesNotMatch(text, /price range/i);
    assert.equal(hardshipOverreach(text), false);
  }
  assert.equal(hardshipOverreach(HARDSHIP_FOLLOW_UP_REPLY), false);
  assert.deepEqual(replyViolations(HARDSHIP_FOLLOW_UP_REPLY), []);
});

test("the hardship message is sent once, then a short line with the next question", () => {
  const chat = session({ said: ["I got a foreclosure notice"] });
  assert.equal(hardshipReplacement(chat, ZIP_QUESTION), HARDSHIP_SAFE_REPLY);
  chat.messages.push({ id: "a1", role: "assistant", content: HARDSHIP_SAFE_REPLY, createdAt: "2026-12-17T00:00:00.000Z" });
  assert.equal(hardshipReplacement(chat, ZIP_QUESTION), `${HARDSHIP_FOLLOW_UP_REPLY}\n\n${ZIP_QUESTION}`);
  assert.equal(hardshipReplacement(chat), HARDSHIP_FOLLOW_UP_REPLY);
  assert.equal(hardshipReplacement(session({ said: ["Hola, recibí un foreclosure notice y necesito ayuda"] })), HARDSHIP_SAFE_REPLY_ES);
});

test("a referral to professionals is not overreach", () => {
  assert.equal(
    hardshipOverreach("I'm sorry. An attorney or a tax professional is the right person for that. Your servicer's hardship team can also help."),
    false,
  );
});

test("'unless you qualify for an exclusion' is not a credit decision", () => {
  assert.ok(!replyViolations(live("foreclosure").reply).includes("credit_decision"));
  assert.ok(replyViolations("With that score you would qualify for FHA.").includes("credit_decision"));
});

test("hardship turn: sympathy and help lines, no intake", () => {
  const note = turnDirective(session(), live("widow").message);
  assert.match(note, /sympathy/);
  assert.match(note, /1-855-411-2372/);
  assert.match(note, /do not run intake/);
  assert.match(note, /no legal or tax detail/i);
  assert.doesNotMatch(note, /Think one step ahead/);
});

test("later hardship turns let a yes turn into intake, one detail at a time", () => {
  const chat = session({ said: [live("widow").message], fields: { leadType: "refinance" } });
  const note = turnDirective(chat, "yes please");
  assert.doesNotMatch(note, /do not run intake/);
  assert.match(note, /If they have said yes to a loan officer/);
  assert.match(note, /ask only for the ZIP code/);
  assert.match(note, /Give no legal or tax detail/);
});

test("a loss alone changes the first sentence, not the help", () => {
  const note = turnDirective(session(), "My husband passed away last year and I want to buy a smaller place");
  assert.match(note, /one sentence of plain sympathy, then help exactly as you would anyone else/);
  assert.match(note, /Think one step ahead/);
  assert.doesNotMatch(note, /hardship|housing counselor/);
});

test("ordinary turn: one next step, and no invented loan officer", () => {
  const note = turnDirective(session(), "How does an FHA loan work?");
  assert.match(note, /exactly one next step/);
  assert.match(note, /never "your loan officer"/);
  assert.doesNotMatch(turnDirective(session({ officerUserId: "user_1", mode: "lead_qualification" }), "hi"), /No loan officer is assigned/);
});

test("the next missing detail is named, one at a time", () => {
  assert.equal(missingBorrowerField({}), "goal");
  assert.equal(missingBorrowerField({ leadType: "buyer" }), "zip");
  assert.equal(missingBorrowerField({ leadType: "buyer", zip: "93277" }), "name");
  assert.equal(missingBorrowerField({ leadType: "buyer", zip: "93277", name: "Test" }), "contact");
  assert.equal(missingBorrowerField({ leadType: "buyer", zip: "93277", name: "Test", email: "a@example.com" }), "consent");
  assert.equal(missingBorrowerField({ leadType: "buyer", zip: "93277", name: "Test", email: "a@example.com", consent: true }), null);
  assert.match(turnDirective(session({ fields: { leadType: "buyer" } }), "What is PMI?"), /ZIP code of the home/);
  assert.match(
    turnDirective(session({ fields: { leadType: "buyer", zip: "93277", name: "Test", email: "a@example.com", consent: true } }), "ok"),
    /schedule_meeting/,
  );
});

test("a short clock moves straight to the handoff", () => {
  const note = turnDirective(session({ fields: { leadType: "buyer" } }), live("dscr-first").message);
  assert.match(note, /short clock/);
  assert.match(note, /only that/);
});

test("a question about their own numbers is never answered with a yes", () => {
  assert.match(turnDirective(session({ fields: { leadType: "buyer" } }), live("afford-350k").message), /Do not answer "yes"/);
  assert.match(turnDirective(session(), live("credit-640").message), /Do not answer "yes"/);
});

test("a loan officer is offered open ZIP codes nearby and told follow-up is email", () => {
  const note = turnDirective(session({ audience: "officer" }), "Is 93291 available?");
  assert.match(note, /nearbyOpen/);
  // The live first message: nothing has marked the session as a loan officer's yet.
  const first = turnDirective(session(), live("officer-locked-zip").message);
  assert.match(first, /nearbyOpen/);
  assert.match(first, /Describe borrower follow-up as email/);
  // A borrower who mentions a lender is still a borrower.
  assert.doesNotMatch(turnDirective(session({ audience: "borrower" }), "I'm a loan officer's client"), /nearbyOpen/);
  assert.match(note, /Describe borrower follow-up as email/);
});

test("a real estate agent gets something to do", () => {
  assert.match(turnDirective(session(), live("realtor").message), /check_territory_availability/);
});

test("the signed-in loan officer's chat gets no note", () => {
  assert.equal(turnDirective(session({ mode: "mlo_dashboard" }), "who should I call?"), "");
});

test("a borrower's dead-end reply gets the next question", () => {
  const borrower = session({ audience: "borrower", fields: { leadType: "buyer" }, said: [live("dscr-first").message] });
  const fixed = ensureNextStep(live("dscr-first").reply, { session: borrower, nextQuestion: ZIP_QUESTION, neverAppend: NEVER });
  assert.ok(fixed.endsWith(ZIP_QUESTION));
  assert.ok(fixed.startsWith(live("dscr-first").reply.slice(0, 40)));
});

test("a reply is left alone when it already asks, in hardship, on handoff, or for a loan officer", () => {
  const borrower = session({ audience: "borrower", fields: { leadType: "buyer" } });
  const base = { nextQuestion: ZIP_QUESTION, neverAppend: NEVER };
  assert.equal(ensureNextStep("Sure. What area?", { session: borrower, ...base }), "Sure. What area?");
  assert.equal(ensureNextStep("Done.", { session: borrower, ...base, handedOff: true }), "Done.");
  assert.equal(ensureNextStep("Done.", { session: session({ audience: "officer", fields: { leadType: "buyer" } }), ...base }), "Done.");
  assert.equal(ensureNextStep("Done.", { session: session({ fields: {} }), ...base }), "Done.");
  assert.equal(
    ensureNextStep("I'm sorry.", { session: session({ fields: { leadType: "refinance" }, said: ["I got a foreclosure notice"] }), ...base }),
    "I'm sorry.",
  );
  assert.equal(ensureNextStep("Done.", { session: borrower, nextQuestion: ALL_SET, neverAppend: NEVER }), "Done.");
  assert.equal(ensureNextStep("Done.", { session: session({ mode: "mlo_dashboard", fields: { leadType: "buyer" } }), ...base }), "Done.");
});

test("the consent question is never tacked onto an answer, and an English question is never added to a Spanish one", () => {
  const ready = session({ audience: "borrower", fields: { leadType: "buyer", zip: "93277", name: "Test", email: "a@example.com" } });
  assert.equal(ensureNextStep("Done.", { session: ready, nextQuestion: CONSENT, neverAppend: NEVER }), "Done.");
  const spanish = session({ audience: "borrower", fields: { leadType: "refinance" }, said: [LIVE_SPANISH] });
  assert.equal(ensureNextStep("Claro, le explico.", { session: spanish, nextQuestion: ZIP_QUESTION, neverAppend: NEVER }), "Claro, le explico.");
});

test("the same question is not added twice", () => {
  const borrower = session({ audience: "borrower", fields: { leadType: "buyer" } });
  borrower.messages.push({ id: "a1", role: "assistant", content: `Earlier answer.\n\n${ZIP_QUESTION}`, createdAt: "2026-12-17T00:00:00.000Z" });
  assert.equal(ensureNextStep("Done.", { session: borrower, nextQuestion: ZIP_QUESTION, neverAppend: NEVER }), "Done.");
});
