import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, it } from "node:test";

const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "ypn-automation-route-"));
process.env.LOANPILOT_DATA_DIR = dataDir;
process.env.CRON_SECRET = "test-cron-secret";
after(() => fs.rmSync(dataDir, { recursive: true, force: true }));

const call = async () => {
  const { POST } = await import("./route");
  const response = await POST(new Request("http://localhost/api/automation/process", { method: "POST", headers: { authorization: "Bearer test-cron-secret" } }));
  return { status: response.status, body: (await response.json()) as Record<string, unknown> };
};

it("runs for the server's timer, and does nothing while the off switch is set", async () => {
  delete process.env.YPN_EMAIL_SCHEDULE;
  const on = await call();
  assert.equal(on.status, 200);
  assert.ok("officerRecaps" in on.body);
  process.env.YPN_EMAIL_SCHEDULE = "off";
  const off = await call();
  delete process.env.YPN_EMAIL_SCHEDULE;
  assert.equal(off.status, 200);
  assert.match(String(off.body.skipped), /switched off/);
  assert.ok(!("officerRecaps" in off.body));
});
