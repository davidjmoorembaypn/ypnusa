import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, it } from "node:test";
import { writeDb } from "./db";
import { leadPath } from "./lead-path";

process.env.LOANPILOT_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "ypnus-lead-path-"));

describe("dashboard fastest path to leads", () => {
  it("orders the steps by how soon each one brings borrowers, starting at the profile", () => {
    const result = leadPath({ sub: "acct_new", email: "new@example.com", role: "mlo", status: "none" });
    assert.deepEqual(
      result.steps.map((step) => step.id),
      ["profile", "zip", "calendar", "gbp-draft", "reviews", "free-listings", "gbp-post"],
    );
    assert.equal(result.doneCount, 0);
    assert.equal(result.next?.id, "profile");
    assert.deepEqual(result.steps[1].action, { kind: "link", href: "/pricing", label: "Lock my ZIP code" });
  });

  it("never says ZIP without code in what a loan officer reads", () => {
    const result = leadPath({ sub: "acct_copy", email: "copy@example.com", role: "mlo", status: "trialing" });
    for (const step of result.steps) {
      for (const text of [step.title, step.why, step.action.label]) {
        assert.doesNotMatch(text, /ZIP(?! code)/, text);
      }
    }
  });

  it("sends a trial to billing and a paid plan with no ZIP code to the picker", () => {
    const trial = leadPath({ sub: "acct_t", email: "t@example.com", role: "mlo", status: "trialing" });
    assert.equal(trial.steps[1].action.kind === "link" && trial.steps[1].action.href, "/billing");
    const paid = leadPath({ sub: "acct_p", email: "p@example.com", role: "mlo", status: "active" });
    assert.equal(paid.steps[1].action.kind === "link" && paid.steps[1].action.href, "/dashboard#pick-zip");
  });

  it("moves the next step to the ZIP code once the profile is saved", () => {
    writeDb((db) => {
      db.agentOnboarding.push({
        userId: "acct_done",
        officerProfile: { fullName: "Pat Lee", nmlsId: "12345", phone: "5595550100" },
      } as unknown as (typeof db.agentOnboarding)[number]);
    });
    const result = leadPath({ sub: "acct_done", email: "pat@example.com", role: "mlo", status: "none" });
    assert.equal(result.steps[0].done, true);
    assert.equal(result.next?.id, "zip");
  });

  it("hands Google profile, reviews and weekly posts to Cerebro", () => {
    const result = leadPath({ sub: "acct_c", email: "c@example.com", role: "mlo", status: "none" });
    for (const id of ["gbp-draft", "reviews", "gbp-post"] as const) {
      const step = result.steps.find((candidate) => candidate.id === id);
      assert.equal(step?.action.kind, "cerebro", id);
      assert.ok(step?.action.kind === "cerebro" && step.action.prompt.length > 40, id);
    }
  });

  it("counts an admin's ZIP code as done", () => {
    const result = leadPath({ sub: "acct_admin", email: "admin@example.com", role: "admin", status: "none" });
    assert.equal(result.steps[1].done, true);
  });
});
