import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

// Guard: local pages must not mark up the business's own reviews or star
// rating (Google treats self-served review markup as spam), and must not use
// the "MortgageBroker" type (the site never calls itself a broker).
const source = readFileSync(
  fileURLToPath(new URL("./location-page.tsx", import.meta.url)),
  "utf8",
);

test("location page JSON-LD has no self-served rating or review markup", () => {
  assert.equal(source.includes('"AggregateRating"'), false);
  assert.equal(source.includes('"@type": "Review"'), false);
});

test("location page JSON-LD does not use the MortgageBroker type", () => {
  assert.equal(source.includes('"MortgageBroker"'), false);
});

test("location page JSON-LD always names the city it covers", () => {
  assert.match(source, /spatialCoverage/);
  assert.match(source, /areaServed/);
});
