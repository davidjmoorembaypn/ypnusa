import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, it } from "node:test";

process.env.LOANPILOT_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "ypn-gbp-actions-"));
process.env.PII_ENCRYPTION_KEY = crypto.randomBytes(32).toString("base64");
process.env.GOOGLE_OAUTH_CLIENT_ID = "client-id";
process.env.GOOGLE_OAUTH_CLIENT_SECRET = "client-secret";

import { complianceOfficerOf } from "./ai/follow-up-tools";
import { marketingDisclosures } from "./compliance/guardrails";
import { encryptValue } from "./crypto/pii";
import { readDb, writeDb } from "./db";
import { finishGbpKitDraft, parseGbpKitInput } from "./gbp-kit";
import { resetGbpAccessCache } from "./google-business";
import { gbpOriginAllowed, gbpPublishProblems, handleGbpAction } from "./google-business-actions";
import { generateId } from "./id";
import type { LoanOfficerRecord } from "./types";

const T = "accounts/111/locations/222";
let calls: Array<{ url: string; method: string; body: string }> = [];
const realFetch = globalThis.fetch;
function mockGoogle() {
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    calls.push({ url, method: init?.method ?? "GET", body: String(init?.body ?? "") });
    const json = url.includes("/token") ? { access_token: "at", expires_in: 3600 } : url.endsWith("/localPosts") ? { state: "LIVE" } : {};
    return new Response(JSON.stringify(json), { status: 200 });
  }) as typeof fetch;
}

/** An officer with every licence line the kit can add: own NMLS, company NMLS and a state licence. */
function officer(connected: boolean): LoanOfficerRecord {
  const record: LoanOfficerRecord = {
    ...readDb().loanOfficers[0],
    id: generateId("lo"),
    name: "Dana Reyes",
    email: `dana-${Math.random().toString(36).slice(2)}@lender.test`,
    nmlsId: "123456",
    company: "Valley Home Loans",
    companyNmlsId: "654321",
    licenses: [{ state: "CA", type: "ca_dfpi_cfl", number: "60DBO-98765" }],
    ...(connected
      ? { gbpRefreshToken: encryptValue("rt") as string, gbpAccount: "accounts/111", gbpLocation: "locations/222", gbpLocationTitle: "Valley Home Loans" }
      : {}),
  };
  writeDb((db) => void db.loanOfficers.push(record));
  return record;
}

const kitPost = (who: LoanOfficerRecord, words: string) =>
  finishGbpKitDraft(
    parseGbpKitInput({ kind: "post", businessName: "Valley Home Loans", market: "Visalia, CA" }),
    words,
    marketingDisclosures(complianceOfficerOf(who), "social_caption"),
  ).draft;

beforeEach(() => {
  process.env.GBP_PUBLISH_ENABLED = "true";
  calls = [];
  resetGbpAccessCache();
  mockGoogle();
});
afterEach(() => {
  globalThis.fetch = realFetch;
});

describe("switched off", () => {
  it("answers 404 to every action but disconnect, with or without an officer, and calls nothing", async () => {
    delete process.env.GBP_PUBLISH_ENABLED;
    const who = officer(true);
    for (const action of ["locations", "choose", "reviews", "post", "reply", "anything", ""]) {
      for (const subject of [who, undefined]) {
        const answer = await handleGbpAction(subject, { action, text: "Hello", confirmed: true, reviewId: "r1", target: T });
        assert.equal(answer.status, 404, action);
      }
    }
    assert.equal((await handleGbpAction(who, null)).status, 404);
    assert.deepEqual(calls, []);
  });

  it("still lets an officer disconnect", async () => {
    delete process.env.GBP_PUBLISH_ENABLED;
    const who = officer(true);
    assert.deepEqual(await handleGbpAction(who, { action: "disconnect" }), { status: 200, json: { ok: true, revokedAtGoogle: true } });
    assert.equal(readDb().loanOfficers.find((o) => o.id === who.id)!.gbpRefreshToken, undefined);
  });
});

describe("who may ask", () => {
  it("accepts only this site's own pages", () => {
    assert.equal(gbpOriginAllowed("https://ypnus.com", "https://ypnus.com/api/google-profile"), true);
    assert.equal(gbpOriginAllowed("http://localhost:3987", "http://localhost:3987/api/google-profile"), true);
    assert.equal(gbpOriginAllowed(null, "https://ypnus.com/api/google-profile"), false);
    assert.equal(gbpOriginAllowed("https://evil.example", "https://ypnus.com/api/google-profile"), false);
    assert.equal(gbpOriginAllowed("https://ypnus.com.evil.example", "https://ypnus.com/api/google-profile"), false);
  });
});

describe("publishing through the route's rules", () => {
  it("needs the tick box", async () => {
    const who = officer(true);
    for (const confirmed of [undefined, false, "true", 1]) {
      const answer = await handleGbpAction(who, { action: "post", text: "Hello", confirmed, target: T });
      assert.equal(answer.status, 400);
      assert.match(String(answer.json.error), /Tick the box/);
    }
    assert.deepEqual(calls, []);
  });

  it("lets a real kit post through with all of the officer's licence lines on it", async () => {
    const who = officer(true);
    const draft = kitPost(who, "Thinking about buying your first home in Visalia? Call us to talk it through.");
    assert.match(draft, /NMLS #123456/);
    assert.match(draft, /NMLS #654321/);
    assert.deepEqual(gbpPublishProblems(draft, who), []);
    const answer = await handleGbpAction(who, { action: "post", text: draft, confirmed: true, target: T });
    assert.deepEqual(answer, { status: 200, json: { ok: true, post: { state: "LIVE", searchUrl: null } } });
    const sent = calls.find((c) => c.url.endsWith("/localPosts"))!;
    assert.equal(JSON.parse(sent.body).summary, draft);
  });

  it("refuses a rate, a guarantee or someone else's NMLS number, and sends nothing", async () => {
    const who = officer(true);
    for (const words of ["Rates from 5.9% this week.", "Guaranteed approval for everyone.", "Ask for Sam, NMLS #999999."]) {
      const answer = await handleGbpAction(who, { action: "post", text: kitPost(who, words), confirmed: true, target: T });
      assert.equal(answer.status, 400, words);
      assert.match(String(answer.json.error), /Fix this before it goes on Google/);
    }
    assert.ok(!calls.some((c) => c.url.includes("mybusiness")));
  });

  it("sends a reply to the review named", async () => {
    const who = officer(true);
    const answer = await handleGbpAction(who, { action: "reply", reviewId: "AbC-1", text: "Thank you, Sam. It was a pleasure.", confirmed: true, target: T });
    assert.deepEqual(answer, { status: 200, json: { ok: true, reply: null } });
    const sent = calls.find((c) => c.method === "PUT")!;
    assert.ok(sent.url.endsWith("/accounts/111/locations/222/reviews/AbC-1/reply"));
  });

  it("refuses a publish that names no profile, or a different one", async () => {
    const who = officer(true);
    for (const target of [undefined, "", "accounts/111/locations/999"]) {
      const answer = await handleGbpAction(who, { action: "post", text: "Hello there.", confirmed: true, target });
      assert.equal(answer.status, 400);
      assert.match(String(answer.json.error), /has changed since this page loaded/);
    }
    assert.ok(!calls.some((c) => c.url.includes("mybusiness")));
  });

  it("tells an officer who has not connected to connect", async () => {
    const answer = await handleGbpAction(officer(false), { action: "post", text: "Hello there.", confirmed: true, target: T });
    assert.equal(answer.status, 400);
    assert.ok(!calls.some((c) => c.url.includes("mybusiness")));
  });
});
