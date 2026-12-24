import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, describe, it } from "node:test";

const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "ypnus-progress-"));
process.env.LOANPILOT_DATA_DIR = dataDir;
after(() => fs.rmSync(dataDir, { recursive: true, force: true }));

import { isSnoozed, payMoves, progressRecordFor, progressView, snoozeMove, WEEKLY_GOAL } from "./progress";

const timeZone = "America/Los_Angeles";
const week = (n: number) => new Date(Date.parse("2026-11-04T20:00:00Z") + n * 7 * 86_400_000);
const items = (prefix: string, count: number) => Array.from({ length: count }, (_, i) => ({ key: `${prefix}:${i}`, points: 10 }));

describe("dashboard progress", () => {
  it("pays each move once, however often it is reported", () => {
    const first = payMoves("a", [{ key: "queue:1", points: 10 }, { key: "queue:1", points: 10 }], { now: week(0), timeZone });
    assert.equal(first.gained, 10);
    assert.deepEqual(first.newBadges, ["First move"]);
    const again = payMoves("a", [{ key: "queue:1", points: 10 }], { now: week(0), timeZone });
    assert.equal(again.gained, 0);
    assert.equal(again.progress.points, 10);
  });

  it("counts old work for points but not for this week", () => {
    const paid = payMoves("b", [{ key: "setup:profile", points: 25, milestone: true, at: new Date(0).toISOString() }], { now: week(0), timeZone });
    assert.equal(paid.progress.points, 25);
    assert.equal(paid.progress.weekMoves, 0);
  });

  it("builds a streak week after week, and starts over after a missed one", () => {
    for (const n of [0, 1, 2]) {
      const result = payMoves("c", items(`w${n}`, WEEKLY_GOAL), { now: week(n), timeZone });
      assert.equal(result.goalMet, true);
      assert.equal(result.progress.streak, n + 1);
    }
    assert.equal(progressView(progressRecordFor("c"), week(3), timeZone).streak, 3, "still alive during the next week");
    assert.equal(progressView(progressRecordFor("c"), week(4), timeZone).streak, 0, "gone once a whole week is missed");
    const back = payMoves("c", items("w4", WEEKLY_GOAL), { now: week(4), timeZone });
    assert.equal(back.progress.streak, 1);
    assert.equal(back.progress.bestStreak, 3);
  });

  it("carries a streak over new year", () => {
    const dec = new Date("2026-12-30T20:00:00Z");
    const jan = new Date("2027-01-06T20:00:00Z");
    payMoves("d", items("dec", WEEKLY_GOAL), { now: dec, timeZone });
    assert.equal(payMoves("d", items("jan", WEEKLY_GOAL), { now: jan, timeZone }).progress.streak, 2);
  });

  it("meets the goal by clearing everything, but not without a single move", () => {
    assert.equal(payMoves("e", [], { now: week(0), timeZone, cleared: true }).goalMet, false);
    payMoves("e", items("one", 1), { now: week(0), timeZone });
    const cleared = payMoves("e", [], { now: week(0), timeZone, cleared: true });
    assert.equal(cleared.goalMet, true);
    assert.deepEqual(cleared.newBadges, ["Clean desk"]);
  });

  it("levels up at the level's own mark", () => {
    const result = payMoves("f", [{ key: "x", points: 100 }], { now: week(0), timeZone });
    assert.equal(result.levelUp, "Go-Getter");
    assert.equal(result.progress.level, "Go-Getter");
  });

  it("puts a move off and brings it back", () => {
    const now = week(0);
    snoozeMove("g", "call:1", new Date(now.getTime() + 86_400_000), { now, timeZone });
    assert.equal(isSnoozed(progressRecordFor("g"), "call:1", now), true);
    assert.equal(isSnoozed(progressRecordFor("g"), "call:1", new Date(now.getTime() + 2 * 86_400_000)), false);
  });
});
