import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { LANDING_PAGE_EXAMPLES } from "@/content/blog-rewrites-2026-11";
import {
  FIRST_TIME_BUYER_TEMPLATE,
  FIRST_TIME_BUYER_TEMPLATE_TEXT,
  SIMULATED_CEREBRO_CONVERSATION,
  SIMULATED_HANDOFF,
} from "@/content/first-time-buyer-landing-example";

const TEMPLATE = FIRST_TIME_BUYER_TEMPLATE.map((b) => b.text).join("\n");
const CEREBRO_LINES = SIMULATED_CEREBRO_CONVERSATION.filter((l) => l.from === "cerebro").map((l) => l.text).join("\n");

describe("first-time homebuyer landing page example", () => {
  it("has the five parts a loan officer needs, each copyable on its own and all together", () => {
    assert.deepEqual(
      FIRST_TIME_BUYER_TEMPLATE.map((b) => b.id),
      ["headline", "page-copy", "form-labels", "confirmation", "follow-up"],
    );
    for (const block of FIRST_TIME_BUYER_TEMPLATE) {
      assert.ok(block.text.length > 80, block.id);
      assert.ok(FIRST_TIME_BUYER_TEMPLATE_TEXT.includes(block.text), `${block.id} missing from the full template`);
    }
  });

  it("states no rate, payment, down payment figure or approval promise (Regulation Z and N)", () => {
    assert.ok(!/[%$]/.test(TEMPLATE), "a percentage or dollar amount");
    assert.ok(!/\d+(\.\d+)?\s*(percent|apr)\b/i.test(TEMPLATE));
    for (const bad of [/pre-?approved/i, /guarantee/i, /lowest/i, /\bbest rate/i, /no credit (check|impact)/i, /\bAPR\b/]) {
      assert.ok(!bad.test(TEMPLATE), String(bad));
    }
    assert.match(TEMPLATE, /not a loan approval or a commitment to lend/);
  });

  it("leaves licensing, consent and required statements as placeholders for compliance to fill in", () => {
    for (const needed of ["NMLS #[your NMLS ID]", "Licensed in [states]", "[Consent checkbox", "[Equal Housing statement", "[Unsubscribe link.]", "[Postal address.]"]) {
      assert.ok(TEMPLATE.includes(needed), needed);
    }
    assert.ok(!/NMLS #\d/.test(TEMPLATE), "a real-looking NMLS number in the template");
  });

  it("keeps the simulated conversation fictional and inside what Cerebro does", () => {
    const all = SIMULATED_CEREBRO_CONVERSATION.map((l) => l.text).join("\n");
    assert.ok(!/[%$]/.test(all));
    assert.ok(!/\btext you\b|\bsms\b|\bI'll text\b/i.test(CEREBRO_LINES), "Cerebro sends no text messages");
    assert.ok(!/pre-?approved|you qualify|you'll qualify|guarantee/i.test(CEREBRO_LINES));
    assert.match(CEREBRO_LINES, /can't approve a loan or quote a rate/);
    const emails = all.match(/[\w.+-]+@[\w.-]+/g) ?? [];
    assert.ok(emails.length > 0 && emails.every((e) => e.endsWith("@example.com")), "only reserved example.com addresses");
    assert.ok(SIMULATED_HANDOFF.some((row) => /fictional/i.test(row.value)));
  });

  it("is announced by the post, which keeps its URL, author and rules section", () => {
    assert.equal(LANDING_PAGE_EXAMPLES.slug, "9-mortgage-landing-page-examples-that-convert-and-why-they-work");
    assert.match(LANDING_PAGE_EXAMPLES.html, /href="#first-time-homebuyer-example"/);
    assert.match(LANDING_PAGE_EXAMPLES.html, /<h2>Rules to check first<\/h2>/, "the page inserts the example before this heading");
    assert.match(LANDING_PAGE_EXAMPLES.metaTitle ?? "", /^Mortgage Landing Page Examples for Loan Officers/);
    assert.match(LANDING_PAGE_EXAMPLES.description, /first-time homebuyer/);
    assert.equal(LANDING_PAGE_EXAMPLES.author, "David Jonathan Moore, MBA");
    assert.ok(LANDING_PAGE_EXAMPLES.updated && LANDING_PAGE_EXAMPLES.updated > LANDING_PAGE_EXAMPLES.date);
  });
});
