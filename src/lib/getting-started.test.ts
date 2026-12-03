import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, it } from "node:test";
import { writeDb } from "./db";
import { gettingStartedSteps } from "./getting-started";

process.env.LOANPILOT_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "ypnus-getting-started-"));

describe("dashboard getting-started steps", () => {
  it("starts a brand-new loan officer at step 1 with nothing done", () => {
    const steps = gettingStartedSteps({ sub: "acct_new", email: "new@example.com", role: "mlo", status: "none" });
    assert.deepEqual(steps.map((step) => step.id), ["profile", "zip", "calendar"]);
    assert.ok(steps.every((step) => !step.done));
    assert.equal(steps[1].href, "/pricing");
  });

  it("sends a trial to billing to lock the ZIP code", () => {
    const steps = gettingStartedSteps({ sub: "acct_t", email: "t@example.com", role: "mlo", status: "trialing" });
    assert.equal(steps[1].href, "/billing");
  });

  it("marks the profile done once name, NMLS number and phone are saved", () => {
    writeDb((db) => {
      db.agentOnboarding.push({
        userId: "acct_done",
        officerProfile: { fullName: "Pat Lee", nmlsId: "12345", phone: "5595550100" },
      } as unknown as (typeof db.agentOnboarding)[number]);
    });
    const steps = gettingStartedSteps({ sub: "acct_done", email: "pat@example.com", role: "mlo", status: "none" });
    assert.equal(steps[0].done, true);
  });
});
