import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { REPORT_COUNTIES, averageLoan } from "@/content/market-report";
import { toLoanDemandView, toSearchTrafficView } from "@/components/zip-loan-demand";
import { loanDemandForZip } from "./zip-loan-demand";

describe("local home loan demand for the ZIP code checker", () => {
  it("gives Visalia 93291 the newest Tulare County figures, unchanged", () => {
    const demand = loanDemandForZip("93291");
    const county = REPORT_COUNTIES.find((item) => item.name === "Tulare County")!;
    const newest = county.years[2025] ?? county.years[2024];
    assert.equal(demand?.areaName, "Tulare County, CA");
    assert.equal(demand?.scope, "county");
    assert.equal(demand?.year, county.years[2025] ? 2025 : 2024);
    assert.deepEqual(demand?.figures.map((figure) => figure.value), [
      newest.purposes.purchase.count,
      newest.purposes.refinance.count + newest.purposes.cashOutRefinance.count,
      averageLoan(newest.purposes.purchase),
    ]);
  });

  it("says it is market demand for the whole area and not YPN USA traffic", () => {
    for (const [zip, area] of [["93291", "whole county"], ["83702", "whole metro area"]] as const) {
      const note = loanDemandForZip(zip)!.note;
      assert.match(note, /^Market demand:/);
      assert.match(note, new RegExp(`${area}, not this ZIP code alone`));
      assert.match(note, /not traffic to YPN USA, a lead count or a forecast/);
    }
  });

  it("gives nothing, not an estimate, where no records are on file", () => {
    assert.equal(loanDemandForZip("59718"), null);
    assert.equal(loanDemandForZip("00000"), null);
    assert.equal(loanDemandForZip("9329"), null);
  });

  it("is never shown without its area, year and note", () => {
    const good = { ...loanDemandForZip("93291")! };
    assert.ok(toLoanDemandView(good));
    for (const missing of ["areaName", "year", "note", "figures"]) assert.equal(toLoanDemandView({ ...good, [missing]: undefined }), null);
    assert.equal(toLoanDemandView({ ...good, figures: [] }), null);
    assert.equal(toLoanDemandView({ ...good, reportPath: "https://elsewhere.example" })?.reportPath, null);
    assert.equal(toLoanDemandView(null), null);
    assert.equal(toSearchTrafficView({ state: "guess", impressions: 1, clicks: 0, startDate: "2026-12-01", endDate: "2026-12-28" }), null);
  });
});
