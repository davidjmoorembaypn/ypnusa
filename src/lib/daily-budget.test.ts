import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, beforeEach, describe, it } from "node:test";

const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "loanpilot-daily-budget-"));
process.env.LOANPILOT_DATA_DIR = dataDir;

describe("daily budget (shared cost caps that survive restarts)", async () => {
  const { takeDailyBudget, resetDailyBudgetsForTests } = await import("./daily-budget");
  const day1 = Date.UTC(2026, 11, 22, 15, 0, 0);
  const day2 = Date.UTC(2026, 11, 23, 0, 0, 1);

  beforeEach(() => {
    resetDailyBudgetsForTests();
    for (const file of fs.readdirSync(dataDir)) fs.rmSync(path.join(dataDir, file), { force: true });
  });
  after(() => fs.rmSync(dataDir, { recursive: true, force: true }));

  it("allows up to the cap, then refuses until the next UTC day", () => {
    for (let i = 0; i < 3; i += 1) assert.equal(takeDailyBudget("t", 3, day1).ok, true);
    const refused = takeDailyBudget("t", 3, day1);
    assert.equal(refused.ok, false);
    assert.equal(refused.retryAfter, 9 * 3600, "seconds until 00:00 UTC");
    assert.equal(takeDailyBudget("t", 3, day2).ok, true, "a new UTC day starts again");
  });

  it("keeps the count across a restart (it is read back from the data folder)", () => {
    takeDailyBudget("t", 2, day1);
    takeDailyBudget("t", 2, day1);
    resetDailyBudgetsForTests(); // what a restart does to the in-memory count
    assert.equal(takeDailyBudget("t", 2, day1).ok, false);
  });

  it("keeps separate budgets apart, and an unreadable file starts from zero", () => {
    fs.writeFileSync(path.join(dataDir, "daily-budget-broken.json"), "not json");
    assert.equal(takeDailyBudget("broken", 1, day1).ok, true);
    assert.equal(takeDailyBudget("other", 1, day1).ok, true);
    assert.equal(takeDailyBudget("broken", 1, day1).ok, false);
  });
});
