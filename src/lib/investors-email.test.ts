import assert from "node:assert/strict";
import { test } from "node:test";
import { POST } from "@/app/api/investors/apply/route";

// Its own file: src/lib/email.ts remembers whether a key was set the first time it sends.
const good = { name: "Pat Example", email: "pat@example.com" };
const send = (body: object, ip: string) => POST(new Request("https://ypnus.com/api/investors/apply", { method: "POST", headers: { "Content-Type": "application/json", "x-forwarded-for": ip }, body: JSON.stringify(body) }));

test("a complete application is emailed to support@ypnus.com, with replies going to the applicant", async () => {
  const realFetch = globalThis.fetch;
  const sent: Array<{ to: unknown; reply_to?: unknown; html: string }> = [];
  process.env.RESEND_API_KEY = "re_test";
  globalThis.fetch = (async (_url: unknown, init?: RequestInit) => {
    sent.push(JSON.parse(String(init?.body)));
    return new Response(JSON.stringify({ id: "email_1" }), { status: 200, headers: { "Content-Type": "application/json" } });
  }) as typeof fetch;
  try {
    const response = await send({ ...good, message: "<b>Hi</b>", range: "$25,000 to $50,000" }, "10.0.0.4");
    assert.equal(response.status, 200);
  } finally {
    globalThis.fetch = realFetch;
    delete process.env.RESEND_API_KEY;
  }
  assert.equal(sent.length, 1);
  assert.deepEqual([sent[0].to].flat(), ["support@ypnus.com"]);
  assert.deepEqual([sent[0].reply_to].flat(), ["pat@example.com"]);
  assert.match(sent[0].html, /\$25,000 to \$50,000/);
  assert.match(sent[0].html, /&lt;b&gt;Hi/);
});
