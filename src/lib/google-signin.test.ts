import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, it } from "node:test";
import {
  googleSignInUrl,
  isSignInState,
  readSignInState,
  signInState,
  verifiedEmailFromIdToken,
  GOOGLE_SIGNIN_MAX_AGE_SECONDS,
} from "./google-signin";
import { connectState, readConnectState } from "./google-calendar";

const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "ypnus-google-signin-"));
process.env.LOANPILOT_DATA_DIR = dataDir;
process.env.GOOGLE_OAUTH_CLIENT_ID = "client-123.apps.googleusercontent.com";
process.env.GOOGLE_OAUTH_CLIENT_SECRET = "test-secret";


function idToken(claims: Record<string, unknown>): string {
  const enc = (value: unknown) => Buffer.from(JSON.stringify(value)).toString("base64url");
  return `${enc({ alg: "RS256" })}.${enc(claims)}.sig`;
}

const good = {
  iss: "https://accounts.google.com",
  aud: "client-123.apps.googleusercontent.com",
  exp: Math.floor(Date.now() / 1000) + 600,
  nonce: "n1",
  email: "Officer@Gmail.com",
  email_verified: true,
};
const expected = { clientId: "client-123.apps.googleusercontent.com", nonce: "n1" };

describe("Google sign-in", () => {
  it("round-trips a signed state with a safe next path", () => {
    const state = signInState("nonce-a", "/portal/appointments");
    assert.ok(isSignInState(state));
    assert.deepEqual(readSignInState(state), { nonce: "nonce-a", next: "/portal/appointments" });
  });

  it("never sends people off-site after sign-in", () => {
    assert.equal(readSignInState(signInState("n", "https://evil.example/"))?.next, "/dashboard");
    assert.equal(readSignInState(signInState("n", "//evil.example"))?.next, "/dashboard");
  });

  it("rejects tampered and stale states", () => {
    const state = signInState("nonce-a", "/dashboard");
    assert.equal(readSignInState(state.replace("nonce-a", "nonce-b")), null);
    assert.equal(readSignInState(state, Date.now() + GOOGLE_SIGNIN_MAX_AGE_SECONDS * 1000 + 1000), null);
    assert.equal(readSignInState("si.a.b.c"), null);
  });

  it("keeps sign-in and calendar states apart", () => {
    const calendar = connectState("lo_1");
    assert.equal(isSignInState(calendar), false);
    assert.equal(readSignInState(calendar), null);
    assert.equal(readConnectState(signInState("n", "/dashboard")), null);
  });

  it("asks Google only for sign-in scopes, never calendar access", () => {
    const url = new URL(googleSignInUrl("nonce-x", "/dashboard"));
    assert.equal(url.searchParams.get("scope"), "openid email profile");
    assert.equal(url.searchParams.get("nonce"), "nonce-x");
    assert.equal(url.searchParams.get("redirect_uri"), "https://ypnus.com/api/calendar/google/callback");
    assert.ok(isSignInState(url.searchParams.get("state")));
  });

  it("accepts only a verified email for this app and this nonce", () => {
    assert.equal(verifiedEmailFromIdToken(idToken(good), expected), "officer@gmail.com");
    assert.equal(verifiedEmailFromIdToken(idToken({ ...good, email_verified: false }), expected), null);
    assert.equal(verifiedEmailFromIdToken(idToken({ ...good, aud: "someone-else" }), expected), null);
    assert.equal(verifiedEmailFromIdToken(idToken({ ...good, iss: "https://evil.example" }), expected), null);
    assert.equal(verifiedEmailFromIdToken(idToken({ ...good, nonce: "other" }), expected), null);
    assert.equal(verifiedEmailFromIdToken(idToken({ ...good, exp: 1 }), expected), null);
    assert.equal(verifiedEmailFromIdToken("not-a-jwt", expected), null);
    assert.equal(verifiedEmailFromIdToken(undefined, expected), null);
  });
});
