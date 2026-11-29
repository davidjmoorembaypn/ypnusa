import assert from "node:assert/strict";
import { test } from "node:test";
import { GBP_BASICS, GBP_REVIEW_GOAL, GBP_TIPS, gbpPlaybookPromptRules } from "./gbp-playbook";
import { buildMarketingToolPrompt } from "./marketing-tools";

test("the playbook lists the 8 basics and puts reviews first", () => {
  assert.equal(GBP_BASICS.length, 8);
  assert.equal(GBP_TIPS[0].id, "reviews");
  assert.equal(GBP_REVIEW_GOAL, 20);
});

test("the playbook never promises rankings and bans keyword tricks", () => {
  const text = [...GBP_TIPS.map((tip) => tip.tip), gbpPlaybookPromptRules()].join(" ");
  assert.doesNotMatch(text, /guarantee(d)? (to rank|ranking|#1)/i);
  assert.match(text, /Never add keywords to your business name/);
  assert.match(text, /Never buy reviews/);
  assert.doesNotMatch(text, /\bZIP\b(?! code)/, "user-facing text says ZIP code");
});

test("the free GBP optimizer prompt carries the research rules and the 8 basics check", () => {
  const prompt = buildMarketingToolPrompt({ tool: "gbp", profession: "mortgage", businessName: "YPN", market: "Fresno", services: "FHA" });
  assert.match(prompt, /8 BASICS CHECK/);
  assert.match(prompt, /REVIEW PLAN/);
  assert.match(prompt, /Never put keywords in the business name/);
});
