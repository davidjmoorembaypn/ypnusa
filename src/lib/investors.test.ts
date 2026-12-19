import assert from "node:assert/strict";
import fs from "node:fs";
import { test } from "node:test";
import { INVESTORS_DESCRIPTION, INVESTORS_NOTICE, USE_OF_FUNDS } from "@/content/investors";
import { POST } from "@/app/api/investors/apply/route";

delete process.env.RESEND_API_KEY;
const send = (body: object, ip: string) => POST(new Request("https://ypnus.com/api/investors/apply", { method: "POST", headers: { "Content-Type": "application/json", "x-forwarded-for": ip }, body: JSON.stringify(body) }));
const good = { name: "Pat Example", email: "pat@example.com", message: "Hello" };

test("the page shows the notice, and the plan adds up", () => {
  const page = fs.readFileSync("src/app/investors/page.tsx", "utf8");
  assert.match(page, /\{INVESTORS_NOTICE\}/);
  assert.match(INVESTORS_NOTICE, /^This page is for informational purposes only and is not an offer to sell.*No return of capital or profit is promised or guaranteed\.$/);
  assert.equal(USE_OF_FUNDS.reduce((n, [p]) => n + p, 0), 100);
  assert.ok(INVESTORS_DESCRIPTION.length <= 155);
});

test("the footer links to the page once", () => {
  assert.equal(fs.readFileSync("src/components/site-footer.tsx", "utf8").split('"/investors"').length, 2);
});

test("an application that can't be emailed is never reported as sent", async () => {
  const response = await send(good, "10.0.0.1");
  assert.equal(response.status, 502);
  assert.match(await response.text(), /support@ypnus\.com/);
});

test("incomplete applications are refused and bots are ignored", async () => {
  for (const bad of [{ name: "" }, { email: "x" }, { message: "" }]) assert.equal((await send({ ...good, ...bad }, "10.0.0.2")).status, 400);
  assert.equal((await send({ ...good, fax2: "spam" }, "10.0.0.3")).status, 200);
});
