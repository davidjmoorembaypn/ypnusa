import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { CLAIMED_COUNT_MIN_TO_SHOW, claimedCountLine, zipStatusBadge } from "./claim-copy";

describe("ZIP code check wording", () => {
  it("hides the nationwide count while it is small", () => {
    assert.equal(claimedCountLine(0), null);
    assert.equal(claimedCountLine(1), null);
    assert.equal(claimedCountLine(CLAIMED_COUNT_MIN_TO_SHOW - 1), null);
    assert.equal(claimedCountLine(Number.NaN), null);
  });

  it("shows the real count, never rounded up", () => {
    assert.equal(claimedCountLine(CLAIMED_COUNT_MIN_TO_SHOW), `${CLAIMED_COUNT_MIN_TO_SHOW} ZIP codes held by YPN USA loan officers nationwide`);
    assert.equal(claimedCountLine(1234), "1,234 ZIP codes held by YPN USA loan officers nationwide");
  });

  it("states held or not held, with no seat counts", () => {
    assert.match(zipStatusBadge(true), /^Available/);
    assert.match(zipStatusBadge(false), /^Claimed/);
    assert.doesNotMatch(zipStatusBadge(true) + zipStatusBadge(false), /seat/i);
  });
});
