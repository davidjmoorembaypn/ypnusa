import assert from "node:assert/strict";
import { it } from "node:test";
import { GET as googleSignIn } from "./auth/google/route";
import { POST as cta } from "./cta/route";

const from = (ip: string) => ({ "x-forwarded-for": ip, "content-type": "application/json" });

it("limits /api/cta per visitor without affecting anyone else", async () => {
  const call = (ip: string) => cta(new Request("https://ypnus.com/api/cta", { method: "POST", headers: from(ip), body: "[]" }));
  for (let i = 0; i < 60; i += 1) assert.notEqual((await call("203.0.113.1")).status, 429);
  const blocked = await call("203.0.113.1");
  assert.equal(blocked.status, 429);
  assert.ok(Number(blocked.headers.get("retry-after")) > 0);
  assert.notEqual((await call("203.0.113.2")).status, 429);
});

it("sends a visitor over the Google sign-in limit back to the sign-in page", async () => {
  process.env.GOOGLE_OAUTH_CLIENT_ID = "test-id";
  process.env.GOOGLE_OAUTH_CLIENT_SECRET = "test-secret";
  const call = (ip: string) => googleSignIn(new Request("https://ypnus.com/api/auth/google", { headers: from(ip) }));
  for (let i = 0; i < 20; i += 1) assert.match((await call("203.0.113.3")).headers.get("location") ?? "", /accounts\.google\.com/);
  assert.match((await call("203.0.113.3")).headers.get("location") ?? "", /\/login\?error=google/);
  assert.match((await call("203.0.113.4")).headers.get("location") ?? "", /accounts\.google\.com/);
});
