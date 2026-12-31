import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { estimateHomeValue, MAX_SERIES, parsePriceIndex, priceIndexesFor, remainingBalance, seriesForZip, type PriceIndex, type SeriesRef } from "./home-values";
import { parsePastClients } from "./import";
import { flagLabel, pastClientFlags } from "./rules";

const now = new Date("2026-12-31T20:00:00.000Z");
const county: PriceIndex = {
  id: "ATNHPIUS06107A", area: "Tulare County", kind: "county",
  points: [{ date: "2019-01-01", value: 200 }, { date: "2020-01-01", value: 220 }, { date: "2024-01-01", value: 300 }, { date: "2025-01-01", value: 330 }],
};
const client = { homeValueUsd: 300_000, loanAmountUsd: 240_000, ratePct: 3, closeDate: "2020-06-15" };

describe("a home's value today", () => {
  it("moves the value at closing by the county's price change", () => {
    const estimate = estimateHomeValue(client, county, now)!;
    assert.equal(Math.round(estimate.valueUsd), 450_000);
    assert.equal(estimate.through, "2025");
    assert.ok(estimate.balanceUsd < 240_000 && estimate.balanceUsd > 200_000);
    assert.ok(estimate.equityPct > 46 && estimate.equityPct < 56);
  });

  it("takes nothing off the loan when the rate is missing", () => {
    assert.equal(estimateHomeValue({ ...client, ratePct: undefined }, county, now)!.balanceUsd, 240_000);
  });

  it("guesses nothing without the value, loan, date or price data for that time", () => {
    for (const gap of [{ homeValueUsd: undefined }, { loanAmountUsd: undefined }, { closeDate: undefined }, { closeDate: "2015-01-01" }]) assert.equal(estimateHomeValue({ ...client, ...gap }, county, now), null);
    assert.equal(estimateHomeValue(client, undefined, now), null);
  });

  it("does not use price data that stopped years ago", () => {
    assert.equal(estimateHomeValue(client, { ...county, points: county.points.slice(0, 3) }, now), null);
  });

  it("adds no change for a loan that closed after the newest data", () => {
    assert.equal(Math.round(estimateHomeValue({ ...client, closeDate: "2026-08-01" }, county, now)!.valueUsd), 300_000);
  });

  it("pays a 30-year loan down to nothing", () => {
    assert.equal(remainingBalance(100_000, 6, 0), 100_000);
    assert.equal(remainingBalance(100_000, 6, 360), 0);
    assert.ok(remainingBalance(100_000, 6, 359) < 700);
    assert.equal(remainingBalance(120_000, 0, 180), 60_000);
  });
});

describe("the flag", () => {
  it("uses today's estimate over the loan-to-value in the file", () => {
    const [flag] = pastClientFlags({ ltvPct: 95 }, null, { equityPct: 41.8 });
    assert.equal(flagLabel(flag), "About 41% equity, estimated");
    assert.deepEqual(pastClientFlags({ ltvPct: 50 }, null, { equityPct: 12 }), []);
    assert.equal(flagLabel(pastClientFlags({ ltvPct: 72 }, null)[0]), "About 28% equity, from your file");
  });
});

describe("finding the price data", () => {
  it("asks for the county first, then the state", () => {
    assert.deepEqual(seriesForZip("93291").map((ref) => [ref.id, ref.kind]), [["ATNHPIUS06107A", "county"], ["CASTHPI", "state"]]);
    assert.deepEqual(seriesForZip("nope"), []);
    assert.deepEqual(seriesForZip(undefined), []);
  });

  it("falls back to the state, and skips clients it can't help", async () => {
    const asked: string[] = [];
    const read = async (ref: SeriesRef) => { asked.push(ref.id); return ref.kind === "state" ? { ...ref, points: county.points } : null; };
    const found = await priceIndexesFor([{ ...client, zipCode: "93291" }, { ...client, zipCode: "93291" }, { zipCode: "10001" }, { ...client, zipCode: undefined }], read);
    assert.deepEqual(asked.sort(), ["ATNHPIUS06107A", "CASTHPI"]);
    assert.equal(found.get("93291")?.kind, "state");
    assert.equal(found.size, 1);
  });

  it("never reads more than its limit for one page", async () => {
    let count = 0;
    const zips = Array.from({ length: 400 }, (_, i) => String(10001 + i * 211).padStart(5, "0"));
    await priceIndexesFor(zips.map((zipCode) => ({ ...client, zipCode })), async () => { count += 1; return null; });
    assert.equal(count, MAX_SERIES);
  });

  it("reads the public file, and refuses a page that isn't one", () => {
    assert.deepEqual(parsePriceIndex("observation_date,X\n2024-01-01,300.5\n2025-01-01,.\n2026-01-01,\n"), [{ date: "2024-01-01", value: 300.5 }]);
    assert.throws(() => parsePriceIndex("<html>busy</html>"));
  });
});

it("the file's home value is read under the names loan systems use", () => {
  for (const name of ["homeValue", "Purchase Price", "Appraised Value"]) {
    assert.equal(parsePastClients(`name,${name}\nPat Lee,"$378,000"\n`, now).clients[0].homeValueUsd, 378_000);
  }
});
