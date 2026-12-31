import assert from "node:assert/strict";
import { describe, it } from "node:test";
import bundled from "@/content/market-rates.json";
import { ifCurrent, newestRates, parseRatesCsv, RATES_MAX_AGE_DAYS } from "@/lib/market-rates";

const FREDDIE = "date,pmms30,pmms30p,pmms15,pmms15p,pmms51,pmms51p,pmms51m,pmms51spread\n4/2/1971,7.33,,,,,,,\n12/17/2026,7.15,,6.55,,,,,\n12/24/2026,7.21,,6.59,,,,,\n";
const FRED = "observation_date,MORTGAGE30US,MORTGAGE15US\n2026-12-24,7.21,6.59\n2026-12-31,7.18,6.55\n2027-01-07,.,.\n";
const now = new Date("2026-12-31T20:00:00Z");
const old = { date: "2026-12-17", rate30: 7.15, rate15: 6.55 };

describe("Freddie Mac weekly averages", () => {
  it("reads the newest full week from either file", () => {
    assert.deepEqual(parseRatesCsv(FREDDIE), { date: "2026-12-24", rate30: 7.21, rate15: 6.59 });
    assert.deepEqual(parseRatesCsv(FRED), { date: "2026-12-31", rate30: 7.18, rate15: 6.55 });
  });

  it("refuses a page that is not the file, and numbers no mortgage average has been", () => {
    assert.equal(parseRatesCsv("<!doctype html><html></html>"), null);
    assert.equal(parseRatesCsv("date,pmms30,pmms15\n12/24/2026,721,659\n"), null);
    assert.equal(parseRatesCsv(""), null);
  });

  it("falls back to the Fed's copy, and never swaps in an older week", async () => {
    const answers = (freddie: string | null, fred: string | null) => async (url: string) => {
      const text = url.includes("freddiemac") ? freddie : fred;
      if (text === null) throw new Error("down");
      return text;
    };
    assert.equal((await newestRates(old, answers(FREDDIE, null), now)).date, "2026-12-24");
    assert.equal((await newestRates(old, answers(null, FRED), now)).date, "2026-12-31");
    assert.equal((await newestRates({ ...old, date: "2026-12-31" }, answers(FREDDIE, null), now)).date, "2026-12-31");
    await assert.rejects(newestRates(old, answers(null, null), now), /down/);
    await assert.rejects(newestRates(old, answers("<html>", "<html>"), now), /no usable week/);
  });

  it("stops showing an average that is too old", () => {
    assert.equal(ifCurrent(old, now), old);
    assert.equal(ifCurrent(old, new Date(Date.parse(old.date) + (RATES_MAX_AGE_DAYS + 1) * 86_400_000)), null);
    assert.equal(ifCurrent({ ...old, date: "2027-02-01" }, now), null);
  });

  it("ships a valid bundled copy", () => {
    assert.match(bundled.date, /^\d{4}-\d\d-\d\d$/);
    assert.ok(bundled.rate30 > 1 && bundled.rate15 > 1);
  });
});
