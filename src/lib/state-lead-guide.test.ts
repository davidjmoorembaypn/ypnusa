import assert from "node:assert/strict";
import { test } from "node:test";
import { getAnyBlogPost } from "@/content/blog-all";
import { METRO_DENIAL_ROWS } from "@/lib/metro-outcomes";
import { changeLabel, stateLeadGuide, stateOutcomeRows } from "@/lib/state-lead-guide";
import { INDEXABLE_STATE_MARKETS, getStateMarket } from "@/lib/state-markets";

test("every state with a metro report gets a 2025 row for each metro, most loans first", () => {
  for (const state of INDEXABLE_STATE_MARKETS) {
    const rows = stateOutcomeRows(state);
    assert.equal(rows.length, state.metros.length, state.slug);
    rows.forEach((row, i) => assert.ok(!i || rows[i - 1].originations >= row.originations, state.slug));
  }
});

test("changes read with a sign and one decimal", () => {
  assert.equal(changeLabel(102, 100), "+2.0%");
  assert.equal(changeLabel(99.6, 100), "-0.4%");
  assert.equal(changeLabel(100, 100), "0.0%");
});

test("the Florida guide's figures come from the data and its claims hold", () => {
  const florida = getStateMarket("florida");
  assert.ok(florida);
  const guide = stateLeadGuide(florida);
  assert.ok(guide);
  const text = JSON.stringify(guide);
  assert.doesNotMatch(text, /NaN|undefined|Infinity/);
  assert.doesNotMatch(text, /\bzip\b(?! code)/i, 'say "ZIP code"');
  // "The highest of the 100 busiest US metros" is only true while a Florida metro ranks first.
  const top = METRO_DENIAL_ROWS.find((row) => row.rank === 1);
  assert.ok(top && florida.metros.some((m) => m.code === top.code), "reword the denial step: Florida no longer has the highest rate");
  assert.ok(text.includes(top.short) && text.includes(`${top.purchaseRate}%`));
  for (const step of guide.steps) if (step.href.startsWith("/blog/")) assert.ok(getAnyBlogPost(step.href.slice(6)), step.href);
  for (const { q, a } of guide.faq) assert.ok(q.endsWith("?") && a.length > 40, q);
});

test("a state without a written guide has none", () => {
  const texas = getStateMarket("texas");
  assert.ok(texas);
  assert.equal(stateLeadGuide(texas), undefined);
});
