import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, it } from "node:test";

process.env.LOANPILOT_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "ypn-gbp-"));
process.env.PII_ENCRYPTION_KEY = crypto.randomBytes(32).toString("base64");
process.env.GOOGLE_OAUTH_CLIENT_ID = "client-id";
process.env.GOOGLE_OAUTH_CLIENT_SECRET = "client-secret";

import { isEncryptedValue } from "./crypto/pii";
import { readDb, writeDb } from "./db";
import {
  chooseGbpLocation,
  completeGbpConnection,
  disconnectGbp,
  GBP_SCOPE,
  gbpConnectState,
  gbpConsentUrl,
  gbpPublishEnabled,
  gbpStatus,
  listGbpLocations,
  listGbpReviews,
  publishGbpPost,
  publishGbpReviewReply,
  readGbpConnectState,
  resetGbpAccessCache,
  useGbpDurableWriterForTests,
} from "./google-business";
import { connectState, readConnectState } from "./google-calendar";
import { generateId } from "./id";
import type { LoanOfficerRecord } from "./types";

const T = "accounts/111/locations/222";

interface Call {
  url: string;
  method: string;
  body: string;
}
let calls: Call[] = [];
const realFetch = globalThis.fetch;

/** Answers Google's endpoints from a table; anything else fails the test. */
function mockGoogle(routes: Array<[RegExp, number, unknown]>) {
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    calls.push({ url, method: init?.method ?? "GET", body: String(init?.body ?? "") });
    const hit = routes.find(([pattern]) => pattern.test(url));
    if (!hit) throw new Error(`unexpected request to ${url}`);
    return new Response(JSON.stringify(hit[2]), { status: hit[1], headers: { "Content-Type": "application/json" } });
  }) as typeof fetch;
}

const TOKEN_OK: [RegExp, number, unknown] = [/oauth2\.googleapis\.com\/token/, 200, { access_token: "at", refresh_token: "rt-secret", expires_in: 3600, scope: GBP_SCOPE }];
const ACCOUNTS: [RegExp, number, unknown] = [/accountmanagement\.googleapis\.com\/v1\/accounts/, 200, { accounts: [{ name: "accounts/111" }] }];
const LOCATIONS: [RegExp, number, unknown] = [
  /businessinformation\.googleapis\.com\/v1\/accounts\/111\/locations/,
  200,
  { locations: [{ name: "locations/222", title: "Valley Home Loans" }, { name: "locations/333", title: "Second Office" }] },
];

function addOfficer(): LoanOfficerRecord {
  const officer: LoanOfficerRecord = { ...readDb().loanOfficers[0], id: generateId("lo"), email: `gbp-${Math.random().toString(36).slice(2)}@lender.test` };
  writeDb((db) => void db.loanOfficers.push(officer));
  return officer;
}
const fresh = (id: string) => readDb().loanOfficers.find((o) => o.id === id)!;

async function connectedOfficer(pick = true): Promise<LoanOfficerRecord> {
  const officer = addOfficer();
  mockGoogle([TOKEN_OK, ACCOUNTS, LOCATIONS]);
  assert.deepEqual(await completeGbpConnection(officer.id, "code"), { ok: true, value: null });
  if (pick) assert.equal((await chooseGbpLocation(fresh(officer.id), "accounts/111", "locations/222")).ok, true);
  calls = [];
  return fresh(officer.id);
}

beforeEach(() => {
  process.env.GBP_PUBLISH_ENABLED = "true";
  calls = [];
  resetGbpAccessCache();
});
afterEach(() => {
  globalThis.fetch = realFetch;
  useGbpDurableWriterForTests();
});

describe("switched off (how it ships)", () => {
  it("is off unless the setting is exactly true", async () => {
    for (const value of [undefined, "", "1", "TRUE", "yes"]) {
      if (value === undefined) delete process.env.GBP_PUBLISH_ENABLED;
      else process.env.GBP_PUBLISH_ENABLED = value;
      assert.equal(gbpPublishEnabled(), false, String(value));
    }
  });

  it("refuses to connect and never calls Google, even for an officer connected earlier", async () => {
    const officer = await connectedOfficer();
    delete process.env.GBP_PUBLISH_ENABLED;
    mockGoogle([]);
    assert.equal((await completeGbpConnection(officer.id, "code")).ok, false);
    assert.equal((await publishGbpPost(officer, T, "Hello")).ok, false);
    assert.equal((await listGbpReviews(officer)).ok, false);
    assert.equal((await publishGbpReviewReply(officer, T, "abc", "Thanks")).ok, false);
    assert.deepEqual(calls, []);
    assert.deepEqual(gbpStatus(officer), { enabled: false, connected: false, locationTitle: null, target: null });
  });
});

describe("connecting", () => {
  it("asks only for the Business Profile scope and returns to its own callback", () => {
    const url = new URL(gbpConsentUrl("lo_1"));
    assert.equal(url.searchParams.get("scope"), GBP_SCOPE);
    assert.equal(url.searchParams.get("redirect_uri"), "https://ypnus.com/api/google-profile/callback");
    assert.equal(url.searchParams.get("include_granted_scopes"), null);
  });

  it("signs its state apart from the calendar's", () => {
    const state = gbpConnectState("lo_1");
    assert.equal(readGbpConnectState(state), "lo_1");
    assert.equal(readConnectState(state), null);
    assert.equal(readGbpConnectState(connectState("lo_1")), null);
    assert.equal(readGbpConnectState(gbpConnectState("lo_1", Date.now() - 16 * 60_000)), null);
    assert.equal(readGbpConnectState(state.replace("lo_1", "lo_2")), null);
  });

  it("stores the token encrypted and leaves the calendar connection alone", async () => {
    const officer = await connectedOfficer(false);
    assert.ok(isEncryptedValue(officer.gbpRefreshToken));
    assert.ok(!JSON.stringify(officer).includes("rt-secret"));
    assert.equal(officer.googleRefreshToken, undefined);
    assert.deepEqual(gbpStatus(officer), { enabled: true, connected: true, locationTitle: null, target: null });
  });

  it("refuses when Google did not grant the scope", async () => {
    const officer = addOfficer();
    mockGoogle([[/token/, 200, { access_token: "at", refresh_token: "rt", scope: "openid" }]]);
    assert.equal((await completeGbpConnection(officer.id, "code")).ok, false);
    assert.equal(fresh(officer.id).gbpRefreshToken, undefined);
  });

  it("lists profiles and saves only one Google itself listed", async () => {
    const officer = await connectedOfficer(false);
    mockGoogle([ACCOUNTS, LOCATIONS]);
    const listed = await listGbpLocations(officer);
    assert.ok(listed.ok && listed.value.length === 2);
    assert.ok(calls.some((c) => c.url.includes("readMask=name,title")));
    assert.equal((await chooseGbpLocation(officer, "accounts/111", "locations/999")).ok, false);
    assert.equal((await chooseGbpLocation(officer, "accounts/111/../x", "locations/222")).ok, false);
    assert.equal(fresh(officer.id).gbpLocation, undefined);
    assert.equal((await chooseGbpLocation(officer, "accounts/111", "locations/333")).ok, true);
    assert.equal(gbpStatus(fresh(officer.id)).locationTitle, "Second Office");
  });

  it("disconnecting deletes the connection and revokes it at Google", async () => {
    const officer = await connectedOfficer();
    mockGoogle([[/oauth2\.googleapis\.com\/revoke/, 200, {}]]);
    assert.deepEqual(await disconnectGbp(officer.id), { saved: true, revokedAtGoogle: true });
    const after = fresh(officer.id);
    assert.equal(after.gbpRefreshToken, undefined);
    assert.equal(after.gbpLocation, undefined);
    assert.equal(calls.length, 1);
    assert.equal(calls[0].body, "token=rt-secret");
  });
});

describe("publishing", () => {
  it("needs a chosen profile", async () => {
    const officer = await connectedOfficer(false);
    mockGoogle([]);
    assert.equal((await publishGbpPost(officer, T, "Hello")).ok, false);
    assert.deepEqual(calls, []);
  });

  it("sends the exact text as a standard post and reports Google's state", async () => {
    const officer = await connectedOfficer();
    mockGoogle([[/v4\/accounts\/111\/locations\/222\/localPosts$/, 200, { state: "PROCESSING", searchUrl: "https://local.google.com/post" }]]);
    const result = await publishGbpPost(officer, T, "  Now booking Saturday appointments.  ");
    assert.deepEqual(result, { ok: true, value: { state: "PROCESSING", searchUrl: "https://local.google.com/post" } });
    assert.equal(calls.length, 1);
    assert.equal(calls[0].method, "POST");
    assert.deepEqual(JSON.parse(calls[0].body), { languageCode: "en-US", summary: "Now booking Saturday appointments.", topicType: "STANDARD" });
  });

  it("refuses the same post twice, but lets it through again after Google refused it", async () => {
    const officer = await connectedOfficer();
    mockGoogle([[/localPosts$/, 200, { state: "LIVE" }]]);
    assert.equal((await publishGbpPost(officer, T, "Same words")).ok, true);
    const again = await publishGbpPost(officer, T, "Same words");
    assert.ok(!again.ok && /already sent/.test(again.error));
    assert.equal(calls.length, 1);

    mockGoogle([[/localPosts$/, 429, { error: { message: "Quota exceeded for quota metric" } }]]);
    const refused = await publishGbpPost(officer, T, "Other words");
    assert.ok(!refused.ok && !/quota/i.test(refused.error));
    mockGoogle([[/localPosts$/, 200, { state: "LIVE" }]]);
    assert.equal((await publishGbpPost(officer, T, "Other words")).ok, true);
  });

  it("refuses an empty or over-long post without calling Google", async () => {
    const officer = await connectedOfficer();
    mockGoogle([]);
    assert.equal((await publishGbpPost(officer, T, "   ")).ok, false);
    assert.equal((await publishGbpPost(officer, T, "a".repeat(1501))).ok, false);
    assert.deepEqual(calls, []);
  });

  it("reads reviews, with any reply already there, and stores none of it", async () => {
    const officer = await connectedOfficer();
    const before = JSON.stringify(readDb());
    mockGoogle([
      [
        /v4\/accounts\/111\/locations\/222\/reviews\?pageSize=20/,
        200,
        {
          reviews: [
            { reviewId: "AbC-1", reviewer: { displayName: "Sam R" }, starRating: "FIVE", comment: "Great help", reviewReply: { comment: "Thank you" } },
            { reviewId: "bad/id", starRating: "ONE" },
            { reviewId: "AbC-2", starRating: "TWO" },
          ],
        },
      ],
    ]);
    const listed = await listGbpReviews(officer);
    assert.ok(listed.ok);
    assert.deepEqual(
      listed.value.map((r) => [r.reviewId, r.stars, r.existingReply]),
      [
        ["AbC-1", 5, "Thank you"],
        ["AbC-2", 2, null],
      ],
    );
    assert.equal(JSON.stringify(readDb()), before);
  });

  it("puts a reply on the one review named, and refuses a made-up review id", async () => {
    const officer = await connectedOfficer();
    mockGoogle([[/v4\/accounts\/111\/locations\/222\/reviews\/AbC-1\/reply$/, 200, { comment: "Thanks, Sam." }]]);
    assert.deepEqual(await publishGbpReviewReply(officer, T, "AbC-1", "Thanks, Sam."), { ok: true, value: null });
    assert.equal(calls[0].method, "PUT");
    assert.deepEqual(JSON.parse(calls[0].body), { comment: "Thanks, Sam." });
    assert.equal((await publishGbpReviewReply(officer, T, "x/../../localPosts", "Thanks")).ok, false);
    assert.equal((await publishGbpReviewReply(officer, T, "AbC-1", "é".repeat(2100))).ok, false);
    assert.equal(calls.length, 1);
  });
});

describe("no answer from Google", () => {
  it("keeps the duplicate guard, because the post may be up", async () => {
    const officer = await connectedOfficer();
    mockGoogle([TOKEN_OK]);
    const real = globalThis.fetch;
    globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      if (String(input).endsWith("/localPosts")) throw new Error("timed out");
      return real(input, init);
    }) as typeof fetch;
    const first = await publishGbpPost(officer, T, "Maybe sent");
    assert.ok(!first.ok && /may or may not be up/.test(first.error));
    mockGoogle([[/localPosts$/, 200, { state: "LIVE" }]]);
    const second = await publishGbpPost(officer, T, "Maybe sent");
    assert.ok(!second.ok && /already sent/.test(second.error));
    assert.deepEqual(calls, []);
  });
});

describe("review fixes", () => {
  it("refuses to publish when the chosen profile is not the one that was on screen", async () => {
    const officer = await connectedOfficer();
    mockGoogle([ACCOUNTS, LOCATIONS]);
    // Another tab picks the second office after this page loaded.
    assert.equal((await chooseGbpLocation(officer, "accounts/111", "locations/333")).ok, true);
    calls = [];
    mockGoogle([]);
    for (const who of [officer, fresh(officer.id)]) {
      const post = await publishGbpPost(who, T, "Hello");
      assert.ok(!post.ok && /has changed since this page loaded/.test(post.error));
      const reply = await publishGbpReviewReply(who, T, "AbC-1", "Thanks");
      assert.ok(!reply.ok && /has changed since this page loaded/.test(reply.error));
    }
    assert.equal((await publishGbpPost(fresh(officer.id), "", "Hello")).ok, false);
    assert.deepEqual(calls, []);
  });

  it("remembers the last post on the officer's record, without its words, so a restart can't double it", async () => {
    const officer = await connectedOfficer();
    mockGoogle([[/localPosts$/, 200, { state: "LIVE" }]]);
    assert.equal((await publishGbpPost(officer, T, "Open Saturday")).ok, true);
    const saved = fresh(officer.id);
    assert.equal(saved.gbpRecentPosts?.length, 1);
    assert.match(saved.gbpRecentPosts?.[0].key ?? "", /^[0-9a-f]{64}$/);
    assert.ok(!JSON.stringify(saved).includes("Open Saturday"));
    // Ten minutes later the same words are allowed again.
    assert.equal((await publishGbpPost(saved, T, "Open Saturday", Date.now() + 11 * 60_000)).ok, true);
  });

  it("keeps the first post's guard when a second post goes out or is refused", async () => {
    const officer = await connectedOfficer();
    mockGoogle([[/localPosts$/, 200, { state: "LIVE" }]]);
    assert.equal((await publishGbpPost(officer, T, "First post")).ok, true);
    assert.equal((await publishGbpPost(officer, T, "Second post")).ok, true);
    mockGoogle([[/localPosts$/, 400, { error: { message: "Invalid post" } }]]);
    assert.equal((await publishGbpPost(officer, T, "Third post")).ok, false);
    calls = [];
    mockGoogle([[/localPosts$/, 200, { state: "LIVE" }]]);
    for (const words of ["First post", "Second post"]) {
      const again = await publishGbpPost(officer, T, words);
      assert.ok(!again.ok && /already sent/.test(again.error), words);
    }
    assert.deepEqual(calls, []);
    // The refused one was never up, so it may be sent again; the others stay guarded.
    assert.equal((await publishGbpPost(officer, T, "Third post")).ok, true);
    assert.equal(fresh(officer.id).gbpRecentPosts?.length, 3);
    // Past the window the old fingerprints are dropped, not kept forever.
    assert.equal((await publishGbpPost(officer, T, "Later post", Date.now() + 11 * 60_000)).ok, true);
    assert.equal(fresh(officer.id).gbpRecentPosts?.length, 1);
  });

  it("leaves Google's grant alone when Google Calendar is connected with it", async () => {
    const officer = await connectedOfficer();
    writeDb((db) => void (db.loanOfficers.find((o) => o.id === officer.id)!.googleRefreshToken = "enc:v1:calendar"));
    mockGoogle([]);
    assert.deepEqual(await disconnectGbp(officer.id), { saved: true, revokedAtGoogle: false });
    assert.deepEqual(calls, []);
    const after = fresh(officer.id);
    assert.equal(after.gbpRefreshToken, undefined);
    assert.equal(after.googleRefreshToken, "enc:v1:calendar");
  });

  it("says Google could not be reached, not 'not connected', when a stored connection can't refresh", async () => {
    const officer = await connectedOfficer();
    resetGbpAccessCache();
    mockGoogle([[/oauth2\.googleapis\.com\/token/, 503, {}]]);
    const result = await listGbpReviews(officer);
    assert.ok(!result.ok && /couldn't reach Google/.test(result.error));
  });

  it("reports a failure, not an empty list, when no account's profiles could be read", async () => {
    const officer = await connectedOfficer(false);
    mockGoogle([ACCOUNTS, [/businessinformation/, 403, {}]]);
    const listed = await listGbpLocations(officer);
    assert.ok(!listed.ok && /owner or manager/.test(listed.error));
  });
});

describe("when the disk does not take a write", () => {
  const diskFull = () => {
    throw new Error("disk full");
  };

  it("does not show a connection that a restart would lose", async () => {
    const officer = addOfficer();
    mockGoogle([TOKEN_OK]);
    useGbpDurableWriterForTests(diskFull);
    const result = await completeGbpConnection(officer.id, "code");
    assert.ok(!result.ok && /couldn't save the connection/.test(result.error));
    assert.equal(fresh(officer.id).gbpRefreshToken, undefined);
    assert.equal(gbpStatus(fresh(officer.id)).connected, false);
  });

  it("keeps the profile that was chosen before", async () => {
    const officer = await connectedOfficer();
    mockGoogle([ACCOUNTS, LOCATIONS]);
    useGbpDurableWriterForTests(diskFull);
    const result = await chooseGbpLocation(officer, "accounts/111", "locations/333");
    assert.ok(!result.ok && /couldn't save that choice/.test(result.error));
    assert.equal(fresh(officer.id).gbpLocation, "locations/222");
  });

  it("does not send a post whose duplicate guard could not be saved", async () => {
    const officer = await connectedOfficer();
    mockGoogle([[/localPosts$/, 200, { state: "LIVE" }]]);
    assert.equal((await publishGbpPost(officer, T, "Sent earlier")).ok, true);
    calls = [];
    useGbpDurableWriterForTests(diskFull);
    const result = await publishGbpPost(officer, T, "Not recorded");
    assert.ok(!result.ok && /was not sent/.test(result.error));
    assert.deepEqual(calls, []);
    // Nothing is left behind for the post that was not sent, and the earlier guard is untouched.
    assert.equal(fresh(officer.id).gbpRecentPosts?.length, 1);
    useGbpDurableWriterForTests();
    const earlier = await publishGbpPost(officer, T, "Sent earlier");
    assert.ok(!earlier.ok && /already sent/.test(earlier.error));
    assert.equal((await publishGbpPost(officer, T, "Not recorded")).ok, true);
  });

  it("still removes the connection from use and cancels it at Google when disconnecting", async () => {
    const officer = await connectedOfficer();
    mockGoogle([[/oauth2\.googleapis\.com\/revoke/, 200, {}]]);
    useGbpDurableWriterForTests(diskFull);
    assert.deepEqual(await disconnectGbp(officer.id), { saved: false, revokedAtGoogle: true });
    assert.equal(fresh(officer.id).gbpRefreshToken, undefined);
    assert.equal(gbpStatus(fresh(officer.id)).connected, false);
  });
});
