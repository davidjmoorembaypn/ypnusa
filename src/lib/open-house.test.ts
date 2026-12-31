import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, describe, it } from "node:test";

const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "ypn-open-house-"));
process.env.LOANPILOT_DATA_DIR = dataDir;

import { figuresCurrent, openHouseChatPrompt, openHouseForChat, openHouseIntro, openHousesFor, openHouseSource, parseOpenHouse, paymentExample, publicOpenHouse, removeOpenHouse, saveOpenHouse } from "./open-house";

const form = { address: "100 Example St, Dinuba", when: "Sunday 1:00 to 4:00", priceUsd: "$400,000", downPaymentPct: "10", ratePct: "6.5", aprPct: "6.75", termYears: "30", taxYearlyUsd: "4400", insuranceYearlyUsd: "1400", hoaMonthlyUsd: "", miMonthlyUsd: "" };
const parsed = (extra: Record<string, unknown> = {}) => {
  const result = parseOpenHouse({ ...form, ...extra });
  assert.ok(result.ok, JSON.stringify(result));
  return result.input;
};

describe("open house kit", () => {
  after(() => fs.rmSync(dataDir, { recursive: true, force: true }));

  it("needs every figure from the officer and never fills one in", () => {
    for (const field of ["address", "priceUsd", "downPaymentPct", "ratePct", "aprPct", "termYears", "taxYearlyUsd", "insuranceYearlyUsd"]) {
      const result = parseOpenHouse({ ...form, [field]: "" });
      assert.equal(result.ok ? "ok" : result.field, field);
    }
    assert.equal(parseOpenHouse({ ...form, aprPct: "6.25" }).ok, false);
    assert.equal(parseOpenHouse({ ...form, when: "Guaranteed approval" }).ok, false);
  });

  it("adds up the payment and says when mortgage insurance is missing", () => {
    const example = paymentExample(parsed());
    assert.equal(example.loanUsd, 360000);
    assert.equal(example.lines[0].monthlyUsd, 2275);
    assert.equal(example.totalMonthlyUsd, 2275 + 367 + 117);
    assert.equal(example.mortgageInsuranceMissing, true);
    assert.equal(paymentExample(parsed({ miMonthlyUsd: "150" })).mortgageInsuranceMissing, false);
    assert.equal(paymentExample(parsed({ downPaymentPct: "20" })).mortgageInsuranceMissing, false);
  });

  it("keeps one officer out of another's homes, and keeps the link when a home is updated", () => {
    const saved = saveOpenHouse("officer_1", parsed());
    assert.ok(saved.ok);
    assert.equal(saveOpenHouse("officer_2", parsed(), saved.home.id).ok, false);
    assert.equal(removeOpenHouse("officer_2", saved.home.id), false);
    assert.equal(openHousesFor("officer_2").length, 0);
    const updated = saveOpenHouse("officer_1", parsed({ address: "200 Other St" }), saved.home.id);
    assert.ok(updated.ok && updated.home.slug === saved.home.slug);
    assert.equal(openHousesFor("officer_1").length, 1);
    // No live paid plan, so nothing is public.
    assert.equal(publicOpenHouse(saved.home.slug), null);
  });

  it("undoes a save or a removal that never reached the disk", () => {
    const saved = saveOpenHouse("officer_9", parsed());
    assert.ok(saved.ok);
    const rename = fs.renameSync;
    const failing = (work: () => unknown) => {
      fs.renameSync = () => { throw new Error("disk full"); };
      try { assert.throws(work, /not written to disk/); } finally { fs.renameSync = rename; }
    };
    failing(() => saveOpenHouse("officer_9", parsed({ address: "9 Unsaved St" }), saved.home.id));
    failing(() => saveOpenHouse("officer_9", parsed({ address: "10 Unsaved St" })));
    failing(() => removeOpenHouse("officer_9", saved.home.id));
    assert.deepEqual(openHousesFor("officer_9"), [saved.home]);
  });

  it("takes an old rate off the page", () => {
    const now = new Date("2026-12-30T00:00:00.000Z");
    assert.equal(figuresCurrent({ figuresAt: "2026-12-17T00:00:00.000Z" }, now), true);
    assert.equal(figuresCurrent({ figuresAt: "2026-12-16T00:00:00.000Z" }, now), false);
  });

  it("tells Cerebro which home it is, without any rate or payment", () => {
    const [home] = openHousesFor("officer_1");
    const source = openHouseSource(home);
    assert.ok(source.length <= 64);
    assert.equal(openHouseForChat(source, "officer_1")?.id, home.id);
    assert.equal(openHouseForChat(source, "officer_2"), null);
    assert.equal(openHouseForChat("lo-chat-x", "officer_1"), null);
    const prompt = openHouseChatPrompt(home, "Jane");
    assert.match(prompt, /200 Other St/);
    assert.match(prompt, /400000/);
    assert.match(prompt, /propertyTaxPerYearUsdEstimate":4400/);
    assert.match(openHouseIntro(home), /listed at \$400,000, with property tax of about \$4,400 a year \(an estimate\)/);
    assert.doesNotMatch(openHouseIntro(home), /month|%/);
    assert.match(openHouseIntro(home, "es"), /a la venta por \$400,000, con un impuesto a la propiedad de alrededor de \$4,400 al año \(un estimado\)/);
    assert.doesNotMatch(prompt, /6\.5|6\.75|2275|2,275/);
    assert.match(prompt, /Never state, repeat, calculate or compare a rate/);
  });
});
