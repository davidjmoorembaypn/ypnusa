import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { describe, it } from "node:test";
import { dispatchSigningKey, payloadHashOf, signDispatchToken, verifyDispatchToken } from "./dispatch-token";
import { canonicalPhone, computeLookupCandidates, computePhoneHash, createPepperRing, pepperRingFromEnv } from "./phone-hash";
import { newPepper } from "./test-support";

describe("dispatch tokens", () => {
  const key = randomBytes(32).toString("hex");
  const now = 1_800_000_000;
  const expected = { eventId: "act_1", tenantId: "lo_1", policyVersion: "v", payloadHash: payloadHashOf("sms", "+15595120372", "Hi"), attempt: 1 };
  const token = signDispatchToken(key, { ...expected, expiresAtUnix: now + 60 });

  it("accepts the message it was made for, until it runs out", () => {
    assert.equal(verifyDispatchToken(key, token, expected, now), true);
    assert.equal(verifyDispatchToken(key, token, expected, now + 60), false);
  });

  it("refuses any change to the message, the officer, the rules, the try or the time", () => {
    for (const change of [{ eventId: "act_2" }, { tenantId: "lo_2" }, { policyVersion: "w" }, { payloadHash: "0".repeat(64) }, { attempt: 2 }]) {
      // Sent for something else...
      assert.equal(verifyDispatchToken(key, token, { ...expected, ...change }, now), false);
      // ...or the token itself edited to match.
      assert.equal(verifyDispatchToken(key, { ...token, ...change }, { ...expected, ...change }, now), false);
    }
    assert.equal(verifyDispatchToken(key, { ...token, expiresAtUnix: now + 6_000 }, expected, now), false);
    assert.equal(verifyDispatchToken(key, { ...token, expiresAtUnix: Number.NaN }, expected, now), false);
  });

  it("refuses a wrong key and a malformed signature", () => {
    assert.equal(verifyDispatchToken(randomBytes(32).toString("hex"), token, expected, now), false);
    for (const sigHex of ["", "zz", token.sigHex.slice(2), `${token.sigHex}zz`, token.sigHex.toUpperCase(), undefined as never]) {
      assert.equal(verifyDispatchToken(key, { ...token, sigHex }, expected, now), false);
    }
  });

  it("cannot be confused by a separator inside an id", () => {
    const a = signDispatchToken(key, { ...expected, eventId: "a|b", tenantId: "c", expiresAtUnix: now + 60 });
    const b = signDispatchToken(key, { ...expected, eventId: "a", tenantId: "b|c", expiresAtUnix: now + 60 });
    assert.notEqual(a.sigHex, b.sigHex);
  });

  it("refuses a short key", () => {
    assert.throws(() => signDispatchToken("short", token));
    assert.throws(() => dispatchSigningKey({ CEREBRO_DISPATCH_SIGNING_KEY: "short" } as unknown as NodeJS.ProcessEnv), /at least 32/);
    assert.equal(dispatchSigningKey({ CEREBRO_DISPATCH_SIGNING_KEY: key } as unknown as NodeJS.ProcessEnv), key);
  });
});

describe("phone hashes", () => {
  const [v1, v2] = [newPepper(1), newPepper(2)];
  const ring = createPepperRing([v1, v2]);

  it("gives one hash for one number however it is typed", () => {
    const hashes = ["559-512-0372", "+1 (559) 512-0372", "15595120372", "5595120372"].map((raw) => computePhoneHash(ring, raw)!.hash);
    assert.equal(new Set(hashes).size, 1);
    assert.match(hashes[0], /^v2:[0-9a-f]{64}$/);
    assert.equal(canonicalPhone("+44 20 7946 0958"), "+442079460958");
    for (const bad of [undefined, "", "512-0372", "1".repeat(16)]) assert.equal(computePhoneHash(ring, bad), null);
  });

  it("stores with the newest pepper and looks up with all of them", () => {
    const old = computePhoneHash(createPepperRing([v1]), "5595120372")!;
    assert.equal(old.pepperVersion, 1);
    const candidates = computeLookupCandidates(ring, "5595120372");
    assert.deepEqual(candidates.map((hash) => hash.slice(0, 3)), ["v2:", "v1:"]);
    assert.equal(candidates[1], old.hash);
  });

  it("reads the server settings, and names a bad one without showing it", () => {
    const env = (values: Record<string, string>) => values as unknown as NodeJS.ProcessEnv;
    assert.equal(pepperRingFromEnv(env({})), null);
    assert.deepEqual(pepperRingFromEnv(env({ CEREBRO_PHONE_PEPPER_V1: v1.key.toString("base64"), CEREBRO_PHONE_PEPPER_V2: v2.key.toString("base64") }))!.peppers.map(({ version }) => version), [2, 1]);
    const bad = "bm90LWxvbmctZW5vdWdo";
    assert.throws(() => pepperRingFromEnv(env({ CEREBRO_PHONE_PEPPER_V1: v1.key.toString("base64"), CEREBRO_PHONE_PEPPER_V2: bad })), (error: Error) => error.message.includes("CEREBRO_PHONE_PEPPER_V2") && !error.message.includes(bad));
    // The same key under both names would make a "rotation" that changes nothing.
    assert.throws(() => createPepperRing([v1, { version: 2, key: v1.key }]));
  });
});
