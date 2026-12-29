import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, before, beforeEach, describe, it } from "node:test";

const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "ypn-first-payments-"));
process.env.LOANPILOT_DATA_DIR = dataDir;
fs.writeFileSync(path.join(dataDir, "store.json"), JSON.stringify({ demoRequests: [] }));

const PASSWORD = "a-long-test-password-123456";
const basic = (value: string) => `Basic ${Buffer.from(value).toString("base64")}`;
const HEADER = "Google Click ID,Conversion Name,Conversion Time,Conversion Value,Conversion Currency,Order ID";

async function get(authorization?: string) {
  const { GET } = await import("@/app/api/google-ads/first-payments.csv/route");
  return GET(new Request("https://ypnus.com/api/google-ads/first-payments.csv", { headers: authorization ? { authorization } : {} }));
}

beforeEach(() => {
  process.env.NEXT_PUBLIC_GOOGLE_ADS_ID = "AW-123456789";
  process.env.NEXT_PUBLIC_GADS_SIGNUP_LABEL = "SignupLabel";
  process.env.NEXT_PUBLIC_GADS_PURCHASE_LABEL = "PurchaseLabel";
  process.env.GOOGLE_ADS_UPLOAD_PASSWORD = PASSWORD;
});
after(() => fs.rmSync(dataDir, { recursive: true, force: true }));

describe("first payments file for Google Ads", () => {
  before(async () => {
    const { writeDb } = await import("@/lib/db");
    const base = { valueCents: 9900, currency: "USD", emailSha256: "secrethash", accountId: "acct_secret" };
    const recent = new Date(Date.now() - 86_400_000).toISOString();
    writeDb((db) => {
      db.adConversions.push(
        { ...base, id: "in_paid", kind: "first_payment", recordedAt: recent, click: { gclid: "click_paid" } },
        { ...base, id: "in_noclick", kind: "first_payment", recordedAt: recent },
        { ...base, id: "in_iphone", kind: "first_payment", recordedAt: recent, click: { gbraid: "click_iphone" } },
        { ...base, id: "in_old", kind: "first_payment", recordedAt: "2020-01-01T00:00:00.000Z", click: { gclid: "click_old" } },
        { ...base, id: "acct_1", kind: "signup", recordedAt: recent, click: { gclid: "click_signup" } },
        { ...base, id: "cs_live_1", kind: "purchase", recordedAt: recent, click: { gclid: "click_purchase" } },
      );
    });
  });

  it("lists only payments after a trial that have a gclid, with no personal data", async () => {
    const response = await get(basic(`google-ads:${PASSWORD}`));
    assert.equal(response.status, 200);
    assert.match(response.headers.get("content-type") ?? "", /text\/csv/);
    assert.equal(response.headers.get("cache-control"), "no-store");
    const [header, ...rows] = (await response.text()).trimEnd().split("\r\n");
    assert.equal(header, HEADER);
    assert.equal(rows.length, 1);
    assert.match(rows[0], /^click_paid,YPN first payment after trial,\d{4}-\d\d-\d\d \d\d:\d\d:\d\d\+0000,99\.00,USD,in_paid$/);
  });

  it("refuses a missing or wrong sign-in", async () => {
    for (const value of [undefined, "Bearer x", basic("google-ads:wrong"), basic(`admin:${PASSWORD}`)]) {
      const response = await get(value);
      assert.equal(response.status, 401);
      assert.ok(!(await response.text()).includes("click_paid"));
    }
  });

  it("does not exist until a long password and the Google Ads ids are set", async () => {
    process.env.GOOGLE_ADS_UPLOAD_PASSWORD = "short";
    assert.equal((await get(basic("google-ads:short"))).status, 404);
    process.env.GOOGLE_ADS_UPLOAD_PASSWORD = "";
    assert.equal((await get(basic("google-ads:"))).status, 404);
    process.env.GOOGLE_ADS_UPLOAD_PASSWORD = PASSWORD;
    process.env.NEXT_PUBLIC_GOOGLE_ADS_ID = "";
    assert.equal((await get(basic(`google-ads:${PASSWORD}`))).status, 404);
  });
});
