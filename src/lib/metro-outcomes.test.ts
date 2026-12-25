import assert from "node:assert/strict";
import { describe, it } from "node:test";
import sitemap from "@/app/sitemap";
import { METRO_AREAS, metroAreaStats } from "@/content/metro-areas";
import { DENIAL_REPORT_PATH, METRO_DENIAL_ROWS, biggestMoves, denialRate, denialReportCsv, denialSummary, formatPoints } from "./metro-outcomes";

describe("metro denial rates", () => {
  it("covers every metro page once, highest rate first", () => {
    assert.equal(METRO_DENIAL_ROWS.length, METRO_AREAS.length);
    assert.equal(new Set(METRO_DENIAL_ROWS.map((r) => r.code)).size, METRO_AREAS.length);
    METRO_DENIAL_ROWS.forEach((row, i) => {
      assert.equal(row.rank, i + 1);
      if (i) assert.ok(row.purchaseRate <= METRO_DENIAL_ROWS[i - 1].purchaseRate, row.name);
      assert.ok(row.purchaseDecided > 1000, `${row.name} has too few applications to rank`);
    });
  });

  it("agrees with the 2024 rate on each metro page", () => {
    for (const metro of METRO_AREAS) {
      const row = METRO_DENIAL_ROWS.find((r) => r.code === metro.code)!;
      assert.ok(Math.abs(row.allRatePrev - metroAreaStats(metro).denialRate) <= 0.5, metro.name);
      assert.equal(row.originationsPrev, metroAreaStats(metro).originations, metro.name);
    }
  });

  it("counts only decided applications", () => {
    assert.equal(denialRate([80, 10, 10, 500, 500]), 10);
  });

  it("adds up", () => {
    const s = denialSummary();
    assert.equal(s.rose + s.fell + s.same, s.metros);
    assert.ok(s.purchaseRate < s.allRate);
    assert.ok(biggestMoves("up", 5).every((r) => r.purchaseChange > 0));
    assert.ok(biggestMoves("down", 5).every((r) => r.purchaseChange < 0));
    assert.equal(formatPoints(0.8), "+0.8");
    assert.equal(formatPoints(-1.7), "-1.7");
  });

  it("exports a complete CSV and is in the sitemap", () => {
    const lines = denialReportCsv().trimEnd().split("\r\n");
    assert.equal(lines.length, METRO_AREAS.length + 1);
    const columns = lines[0].split(",").length;
    for (const line of lines.slice(1)) assert.equal(line.replace(/"[^"]*"/, "x").split(",").length, columns);
    assert.equal(sitemap().filter((e) => new URL(e.url).pathname === DENIAL_REPORT_PATH).length, 1);
  });
});
