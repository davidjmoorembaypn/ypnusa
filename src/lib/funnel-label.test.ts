import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { funnelSourceLabel } from "./funnel-label";

describe("funnelSourceLabel", () => {
  it("turns city and ZIP code sources into words a borrower can read", () => {
    assert.equal(funnelSourceLabel("city-fresno-ca"), "Fresno, CA");
    assert.equal(funnelSourceLabel("city-san-luis-obispo-ca"), "San Luis Obispo, CA");
    assert.equal(funnelSourceLabel("zip-93720"), "ZIP code 93720");
    assert.equal(funnelSourceLabel("zip-93720-dpa"), "ZIP code 93720, down payment help");
  });

  it("shows nothing for sources that are only internal tags", () => {
    for (const source of [undefined, "", "ypn_embed_canonical", "loanpilot_ai_surface", "mortgage-loans", "zip-9372", "city-fresno", "City-Fresno-CA"]) {
      assert.equal(funnelSourceLabel(source), null, String(source));
    }
  });

  it("never returns the raw source", () => {
    for (const source of ["city-fresno-ca", "zip-93720", "city-clovis-ca"]) {
      assert.notEqual(funnelSourceLabel(source), source);
      assert.doesNotMatch(funnelSourceLabel(source) ?? "", /[-_]/);
    }
  });
});
