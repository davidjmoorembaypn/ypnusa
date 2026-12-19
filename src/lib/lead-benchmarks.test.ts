import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { LEAD_BENCHMARKS, STAT_STRIP, missedLeadIllustration } from "./lead-benchmarks";

describe("lead benchmarks", () => {
  it("give every figure a source link and a limit", () => {
    for (const row of LEAD_BENCHMARKS) {
      assert.match(row.url, /^https:\/\//, row.id);
      assert.ok(row.limit.length > 20 && row.source, row.id);
    }
  });
  it("keep vendor estimates out of the stat strip", () => {
    assert.deepEqual(STAT_STRIP.map((row) => row.figure), ["40%", "391%", "21x", "77%"]);
  });
});

describe("missed-lead illustration", () => {
  it("shows the default example", () => {
    const result = missedLeadIllustration(20, 400_000, 125);
    assert.ok(result);
    assert.equal(result.afterHours, 8);
    assert.equal(result.unanswered, 8);
    assert.equal(result.commissionCents, 500_000);
    assert.deepEqual(result.plans.map((p) => [p.name, p.monthsCovered]), [["Pro", 50], ["Growth", 25], ["Exclusive", 16]]);
  });
  it("shows nothing for missing or zero loan numbers", () => {
    assert.equal(missedLeadIllustration(null, 400_000, 125), null);
    assert.equal(missedLeadIllustration(20, null, 125), null);
    assert.equal(missedLeadIllustration(20, 400_000, 0), null);
  });
  it("never rounds months covered up", () => {
    assert.deepEqual(missedLeadIllustration(0, 10_000, 100)?.plans.map((p) => p.monthsCovered), [1, 0, 0]);
  });
});
