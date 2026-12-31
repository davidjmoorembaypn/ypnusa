/** The public "Try Cerebro live" demo: size limit, personal details kept from the AI provider, checked output, quiet logs. */
import assert from "node:assert/strict";
import { afterEach, describe, it } from "node:test";
import { POST } from "@/app/api/cerebro-demo/route";
import { errorCategory, parseJsonBodyLimited } from "@/lib/http";
import { maskPersonalDetails, resetBorrowerDemoForTests, violatesDemoGuardrails } from "./borrower-demo";
import type { AiGenerateRequest, AiProvider } from "./provider";
import { setAiProviderForTests } from "./provider";

let seen: AiGenerateRequest[] = [];
function provider(answer: string | Error): AiProvider {
  return {
    name: "test",
    async generate(request: AiGenerateRequest) {
      seen.push(request);
      if (answer instanceof Error) throw answer;
      return { text: answer, toolCalls: [] };
    },
  } as unknown as AiProvider;
}
let caller = 0;
const post = (body: string) =>
  POST(new Request("https://ypnus.com/api/cerebro-demo", { method: "POST", headers: { "content-type": "application/json", "x-forwarded-for": `203.0.113.${(caller += 1)}` }, body }));
const answer = (reply: string, followUp = "") => JSON.stringify({ reply, handoff: { goal: "Buy a first home", program: "FHA", priceRange: "", area: "Visalia", timeline: "" }, followUp });

describe("public Cerebro demo hardening", () => {
  afterEach(() => {
    setAiProviderForTests(undefined);
    resetBorrowerDemoForTests();
    seen = [];
  });

  it("refuses a body over 64 KiB of real bytes without calling the AI provider", async () => {
    setAiProviderForTests(provider(answer("Hello")));
    // Multi-byte characters: under the limit counted as characters, over it counted as bytes.
    const big = JSON.stringify({ messages: [{ role: "user", content: "é".repeat(40_000) }] });
    assert.ok(big.length < 64 * 1024 && Buffer.byteLength(big) > 64 * 1024);
    const response = await post(big);
    assert.equal(response.status, 413);
    assert.equal(((await response.json()) as { code: string }).code, "BODY_TOO_LARGE");
    assert.equal(seen.length, 0);
    // A lying Content-Length does not get a large body through.
    const lying = new Request("https://ypnus.com/x", { method: "POST", headers: { "content-length": "10" }, body: big });
    assert.deepEqual(await parseJsonBodyLimited(lying, 64 * 1024), { ok: false, error: "Request body is too large.", code: "BODY_TOO_LARGE" });
  });

  it("takes emails, phone numbers and ID-style numbers out before the AI provider sees them", async () => {
    setAiProviderForTests(provider(answer("Thanks. What area are you looking in?")));
    const response = await post(JSON.stringify({ messages: [{ role: "user", content: "I'm Pat, pat.buyer@example.com, (559) 555-0142, SSN 123-45-6789, account 4111111111111111. Can I buy in Visalia?" }] }));
    assert.equal(response.status, 200);
    const sent = seen[0].messages[0].content as string;
    assert.equal(sent, "I'm Pat, [email removed], [phone removed], SSN [Social Security number removed], account [account number removed]. Can I buy in Visalia?");
    assert.equal(maskPersonalDetails("Call +1 559.555.0142 or 5595550142"), "Call [phone removed] or [phone removed]");
    assert.equal(maskPersonalDetails("A $450,000 home in 93291 by June 2027"), "A $450,000 home in 93291 by June 2027");
  });

  it("returns the checked text draft, an empty one when it fails the checks, and never caches the answer", async () => {
    setAiProviderForTests(provider(answer("Happy to help with a first home.", "Hi, this is [Your Name]. Do you have 15 minutes today to go over your options?")));
    const good = await post(JSON.stringify({ messages: [{ role: "user", content: "First home in Visalia?" }] }));
    assert.equal(good.headers.get("cache-control"), "no-store");
    const goodBody = (await good.json()) as { followUp: string; turnsLeft: number };
    assert.match(goodBody.followUp, /15 minutes today/);
    assert.equal(goodBody.turnsLeft, 9);

    setAiProviderForTests(provider(answer("Happy to help.", "Hi, I can lock your rate today at a great price. Call me.")));
    const bad = (await (await post(JSON.stringify({ messages: [{ role: "user", content: "First home in Visalia?" }] }))).json()) as { followUp: string };
    assert.equal(bad.followUp, "", "the page clears the old draft");
  });

  it("holds generated language to the borrower chat's rules as well as the demo's own", () => {
    for (const text of ["I can lock your rate today.", "You should deduct the points on your taxes this year.", "I suggest you contact another lender for that program.", "Rates are around 6.5% right now."]) {
      assert.equal(violatesDemoGuardrails(text), true, text);
    }
    assert.equal(violatesDemoGuardrails("An FHA loan is often used by first-time buyers. Your loan officer will go over the numbers."), false);
  });

  it("logs the kind of failure only, never what the provider or the visitor said", async () => {
    const lines: string[] = [];
    const original = console.error;
    console.error = (...parts: unknown[]) => void lines.push(parts.map(String).join(" "));
    try {
      const failure = Object.assign(new Error("400 for prompt: pat.buyer@example.com 559-555-0142"), { name: "APIError", code: "invalid_request" });
      setAiProviderForTests(provider(failure));
      const response = await post(JSON.stringify({ messages: [{ role: "user", content: "First home in Visalia?" }] }));
      assert.equal(response.status, 503);
    } finally {
      console.error = original;
    }
    assert.deepEqual(lines, ["[borrower-demo] Model call failed (APIError:invalid_request)."]);
    assert.equal(errorCategory(new TypeError("secret pi_3Abc")), "TypeError");
    assert.equal(errorCategory(Object.assign(new Error("x"), { code: "has spaces and pat@example.com" })), "Error");
    assert.equal(errorCategory("just a string"), "string");
  });
});
