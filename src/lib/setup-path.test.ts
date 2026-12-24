import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, describe, it } from "node:test";

const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "ypnus-setup-path-"));
process.env.LOANPILOT_DATA_DIR = dataDir;
after(() => fs.rmSync(dataDir, { recursive: true, force: true }));

import { readDb, writeDb } from "./db";
import { setupPath } from "./setup-path";

const viewer = (over: Partial<Parameters<typeof setupPath>[0]> = {}) => ({ sub: "acct_new", email: "new@lender.co", role: "mlo", status: "none" as const, ...over });

describe("one-time setup", () => {
  it("asks an account without a plan only for steps it can finish", () => {
    const { steps, doneCount } = setupPath(viewer());
    assert.deepEqual(steps.map((step) => step.id), ["profile", "zip", "google"]);
    assert.equal(doneCount, 0);
    assert.equal(steps[1].href, "/pricing");
  });

  it("adds the calendar and review link once there is an officer record", () => {
    writeDb((db) => {
      db.loanOfficers.push({ ...readDb().loanOfficers[0], id: "acct_paid", email: "paid@lender.co", googleRefreshToken: undefined, reviewUrl: undefined });
    });
    const { steps } = setupPath(viewer({ sub: "acct_paid", email: "paid@lender.co" }));
    assert.deepEqual(steps.map((step) => step.id), ["profile", "zip", "calendar", "google", "reviews"]);
    assert.ok(steps.every((step) => !step.done));
  });

  it("sends a trial to billing and a paid plan with no ZIP code to the picker", () => {
    assert.equal(setupPath({ ...viewer(), status: "trialing" }).steps[1].href, "/billing");
    assert.equal(setupPath({ ...viewer(), status: "active" }).steps[1].href, "/dashboard#pick-zip");
  });

  it("ticks a step only for something really saved", () => {
    writeDb((db) => {
      db.agentOnboarding.push({ userId: "acct_done", officerProfile: { fullName: "Pat Lee", nmlsId: "12345", phone: "5595550100" } } as unknown as (typeof db.agentOnboarding)[number]);
      db.localListings.push({ userId: "acct_done", hideAddress: false, done: ["google"], updatedAt: new Date().toISOString() });
    });
    const { steps } = setupPath(viewer({ sub: "acct_done" }));
    assert.deepEqual(steps.filter((step) => step.done).map((step) => step.id), ["profile", "google"]);
  });

  it("counts an admin's ZIP code as done, and never says ZIP without code", () => {
    const { steps } = setupPath(viewer({ role: "admin" }));
    assert.equal(steps.find((step) => step.id === "zip")?.done, true);
    for (const step of steps) for (const text of [step.short, step.title, step.why, step.button]) assert.doesNotMatch(text, /ZIP(?! code)/, text);
  });
});
