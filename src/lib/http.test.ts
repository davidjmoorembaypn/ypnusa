import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { jsonError, jsonOk, parseJsonBody, requireInternalSecret, requireLeadWebhookSecret, requireSecret } from "./http";

function post(headers: Record<string, string> = {}): Request {
  return new Request("https://app.ypnus.com/api/test", { method: "POST", headers });
}

describe("requireSecret", () => {
  it("denies when no secret is configured", () => {
    delete process.env.ADMIN_TOKEN;
    delete process.env.CRON_SECRET;

    const response = requireSecret(post());

    assert.equal(response?.status, 401);
  });

  it("denies a wrong secret and allows the configured one", () => {
    process.env.ADMIN_TOKEN = "top-secret";

    assert.equal(requireSecret(post({ authorization: "Bearer nope" }))?.status, 401);
    assert.equal(requireSecret(post({ authorization: "Bearer top-secret" })), null);
    assert.equal(requireSecret(post({ "x-admin-token": "top-secret" })), null);

    delete process.env.ADMIN_TOKEN;
  });
});

describe("requireInternalSecret", () => {
  it("denies when no secret is configured", () => {
    delete process.env.LAMBDA_FULFILLMENT_SECRET;

    const response = requireInternalSecret(post());

    assert.equal(response?.status, 401);
  });

  it("denies a wrong secret, is blind to the admin secret, and allows the configured one", () => {
    process.env.LAMBDA_FULFILLMENT_SECRET = "lambda-secret";
    process.env.ADMIN_TOKEN = "top-secret";

    assert.equal(requireInternalSecret(post({ "x-internal-secret": "nope" }))?.status, 401);
    assert.equal(
      requireInternalSecret(post({ authorization: "Bearer top-secret" }))?.status,
      401,
      "must not accept the ADMIN_TOKEN/CRON_SECRET credential",
    );
    assert.equal(requireInternalSecret(post({ "x-internal-secret": "lambda-secret" })), null);

    delete process.env.LAMBDA_FULFILLMENT_SECRET;
    delete process.env.ADMIN_TOKEN;
  });
});

describe("http helpers", () => {
  it("returns a structured success envelope", async () => {
    const response = jsonOk({ value: 42 });

    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), { ok: true, value: 42 });
  });

  it("returns a structured error envelope with an optional code", async () => {
    const response = jsonError("Nope.", 418, "TEAPOT");

    assert.equal(response.status, 418);
    assert.deepEqual(await response.json(), { ok: false, error: "Nope.", code: "TEAPOT" });
  });

  it("parses valid JSON bodies and reports invalid JSON", async () => {
    const valid = await parseJsonBody<{ name: string }>(
      new Request("https://app.ypnus.com/api/test", {
        method: "POST",
        body: JSON.stringify({ name: "YPN" }),
      }),
    );
    const invalid = await parseJsonBody(
      new Request("https://app.ypnus.com/api/test", {
        method: "POST",
        body: "{",
      }),
    );

    assert.deepEqual(valid, { ok: true, data: { name: "YPN" } });
    assert.deepEqual(invalid, {
      ok: false,
      error: "Request body must be JSON.",
      code: "INVALID_JSON",
    });
  });
});

describe("requireLeadWebhookSecret", () => {
  it("accepts only the lead secret once it is set, and the lead secret opens nothing else", () => {
    process.env.ADMIN_TOKEN = "admin-secret";
    process.env.YPNUS_LEAD_WEBHOOK_SECRET = "lead-secret";
    try {
      assert.equal(requireLeadWebhookSecret(post({ "x-lead-secret": "lead-secret" })), null);
      assert.equal(requireLeadWebhookSecret(post({ "x-ypnus-secret": "lead-secret" })), null);
      assert.equal(requireLeadWebhookSecret(post({ authorization: "Bearer lead-secret" })), null);
      assert.equal(requireLeadWebhookSecret(post({ "x-admin-token": "admin-secret" }))?.status, 401);
      assert.equal(requireLeadWebhookSecret(post())?.status, 401);
      assert.equal(requireSecret(post({ "x-admin-token": "lead-secret" }))?.status, 401);
    } finally {
      delete process.env.ADMIN_TOKEN;
      delete process.env.YPNUS_LEAD_WEBHOOK_SECRET;
    }
  });

  it("falls back to the admin or cron secret while no lead secret is set, and still fails closed", () => {
    delete process.env.YPNUS_LEAD_WEBHOOK_SECRET;
    delete process.env.ADMIN_TOKEN;
    delete process.env.CRON_SECRET;
    assert.equal(requireLeadWebhookSecret(post())?.status, 401);
    process.env.ADMIN_TOKEN = "admin-secret";
    try {
      assert.equal(requireLeadWebhookSecret(post({ "x-admin-token": "admin-secret" })), null);
    } finally {
      delete process.env.ADMIN_TOKEN;
    }
  });
});
