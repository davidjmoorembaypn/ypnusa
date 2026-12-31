import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { classifyOptOut, type OptOutPlace } from "./opt-out-intent";

const kind = (text: string, place?: OptOutPlace) => classifyOptOut(text, place)?.kind ?? null;
const channels = (text: string, place?: OptOutPlace) => classifyOptOut(text, place)?.channels.join(",") ?? "";
const PHONE = "sms,call,ai_voice";
const ALL = "sms,call,email,ai_voice";

describe("plain-language opt-outs", () => {
  it("reads a request to stop texts and calls", () => {
    for (const text of [
      "Don't text me", "dont text me anymore", "Please do not text this number again.", "Stop texting me!", "stop calling me", "No more texts please",
      "Don’t call me", "never call me again", "stop sending me texts", "I don't want any more texts", "I don't want you to call me", "quit calling", "stop messaging my phone",
      "Do not call or text me", "no me llame más", "Deje de mandarme mensajes",
    ]) {
      assert.equal(kind(text), "stop", text);
      assert.equal(channels(text), PHONE, text);
    }
  });

  it("reads a request to be left alone entirely", () => {
    for (const text of ["Don't contact me", "Remove me from your list", "take me off your list please", "unsubscribe me", "Leave me alone", "I'd like to opt out", "lose my number", "stop contacting me", "put me on your do not call list", "Please remove me"]) {
      assert.equal(kind(text), "stop", text);
      assert.equal(channels(text), ALL, text);
    }
  });

  it("keeps the way of contact they say is fine", () => {
    assert.equal(channels("Please don't call me, just text me"), "call,ai_voice");
    assert.equal(channels("don't text me, call me instead"), "sms");
    assert.equal(channels("Don't call, email is fine"), PHONE);
    assert.equal(channels("don't email me"), "email");
    assert.equal(channels("Don't call me, text is better. Email is ok", "chat"), "call,ai_voice");
  });

  it("counts every refusal in the message, and ties a time to what it is about", () => {
    assert.equal(channels("Don't call me. Don't email me."), ALL);
    assert.equal(channels("Don't call me. Don't email me. Text is fine"), "call,email,ai_voice");
    assert.equal(channels("Don't call me, email me tomorrow"), PHONE);
    assert.equal(channels("Don't call me, just text me tomorrow"), "call,ai_voice");
    assert.equal(kind("Don't call me until tomorrow"), "unclear");
    assert.equal(kind("Don't call me, I'm at work"), "unclear");
    assert.equal(channels("Don't email me. Don't call me until Monday"), "email");
    assert.equal(kind("Please don't unsubscribe me"), null);
  });

  it("on a call, a bare no answers the question and nothing else", () => {
    for (const text of ["no", "Nope.", "pass", "no thanks"]) assert.equal(kind(text, "call"), null, text);
    assert.equal(kind("I'm not interested", "call"), "not_interested");
    assert.equal(channels("stop calling me", "call"), PHONE);
  });

  it("reads a wrong number", () => {
    for (const text of ["Wrong number", "you have the wrong number", "Sorry wrong person", "This isn't Maria's phone", "nobody here by that name", "Número equivocado"]) {
      assert.equal(kind(text), "wrong_number", text);
      assert.equal(channels(text), PHONE, text);
    }
  });

  it("reads not interested, and leaves the officer able to call", () => {
    for (const text of ["Not interested", "I'm not interested, thanks", "no longer interested", "no thanks", "Nope", "We went with another lender", "We already bought a house", "no me interesa"]) {
      assert.equal(kind(text), "not_interested", text);
      assert.equal(channels(text), "sms,email,ai_voice", text);
    }
  });

  it("asks a person to read anything that might be an opt-out", () => {
    for (const text of ["Who is this?", "is this a scam", "How did you get my number", "not interested right now, maybe spring", "Don't call me until Monday", "STOP it already", "why are you texting me", "is this the wrong number?", "I will report you"]) {
      assert.equal(kind(text), "unclear", text);
      assert.equal(channels(text), "", text);
    }
  });

  it("leaves ordinary messages alone", () => {
    for (const text of [
      "Yes, Tuesday works", "Can I stop by your office tomorrow?", "Why don't you call me tomorrow", "I don't text while driving, call me at 5", "you never call me back", "What documents do you need?",
      "How do I opt out of PMI?", "Can you remove me from the loan after a divorce?", "I want to take my ex off the title", "no problem, talk soon", "I have a question about the contact form", "Call me", "",
    ]) assert.equal(kind(text), null, text);
  });

  it("is stricter about what counts in a web chat", () => {
    assert.equal(kind("Not interested", "chat"), "not_interested");
    for (const text of ["I'm not interested in an ARM", "I gave you the wrong number, it's 559-555-0142", "no", "no thanks", "who is this", "How do I stop calling dead leads?", "don't call me until after 5", "Do you stop at 80% LTV?"]) assert.equal(kind(text, "chat"), null, text);
    assert.equal(kind("please don't text me", "chat"), "stop");
  });

  it("stays fast on hostile input", () => {
    const started = Date.now();
    for (const text of ["stop ".repeat(3000), "dont call or text ".repeat(800), "dont ".repeat(3000), "remove me ".repeat(2000)]) classifyOptOut(text);
    assert.ok(Date.now() - started < 500);
  });
});
