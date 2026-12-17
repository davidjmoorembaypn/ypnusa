/**
 * Cerebro's ZIP growth plan and Realtor co-marketing draft, run through the same executor the
 * chat uses, plus the DSCR and HELOC answers a borrower gets.
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, describe, it } from "node:test";

const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "ypn-growth-tools-"));
process.env.LOANPILOT_DATA_DIR = dataDir;

describe("Cerebro growth tools", async () => {
  const { executeMloTool, REALTOR_CO_MARKETING_CHECKLIST } = await import("./cerebro-tools");
  const { checkToolInput } = await import("./tool-input");
  const { BUILD_ZIP_GROWTH_PLAN_TOOL } = await import("./local-seo-tools");
  const { executeKnowledgeTool } = await import("./knowledge");
  const { replyViolations, REPLY_RULES } = await import("./reply-guard");
  const { readDb, writeDb } = await import("../db");

  after(() => fs.rmSync(dataDir, { recursive: true, force: true }));

  /** The parts of a tool result these tests read. */
  interface Plan {
    error: string;
    zip: string;
    status: string;
    leadsFromThisZipLast90Days: number;
    area: { state: string };
    steps: Array<{ step: string; why: string; doneBy: string }>;
    note: string;
    draftOnly: boolean;
    result: { headline: string; body: string };
    beforeYouUseIt: string[];
  }
  const officer = () => readDb().loanOfficers[0];
  const ctx = () => ({ userId: "user_growth", userEmail: officer().email, paidPlan: true });
  const run = async (toolName: string, input: Record<string, unknown>) => JSON.parse(await executeMloTool({ toolName, input }, ctx())) as Plan;

  it("builds a ZIP growth plan from the ledger, the area data and the officer's own leads", async () => {
    writeDb((db) => {
      db.borrowerLeads.push({
        id: "lead_growth_1",
        createdAt: new Date().toISOString(),
        assignedLoId: officer().id,
        qualification: { programScores: {}, leadQuality: "strong", urgency: "high", recommendedNextStep: "Call", rationale: [] },
        crmLeadId: "",
        answers: { loanProgram: "FHA", name: "Pat Buyer", email: "pat@borrowermail.com", zip: "93291", contactConsent: true },
      } as never);
    });
    const plan = await run("build_zip_growth_plan", { zip: "93291" });
    assert.equal(plan.zip, "93291");
    assert.equal(plan.status, "open");
    assert.equal(plan.leadsFromThisZipLast90Days, 1);
    assert.equal(plan.area.state, "California");
    assert.match(plan.steps[0].step, /Lock ZIP code 93291/);
    assert.match(plan.steps[0].why, /first payment/);
    const doers = plan.steps.map((step) => step.doneBy).join(" | ");
    for (const tool of ["plan_local_seo", "get_zip_market_facts", "draft_marketing_content kind realtor_co_marketing", "todays_leads"]) assert.ok(doers.includes(tool), tool);
    assert.match(plan.note, /never promise leads/);
  });

  it("asks for a ZIP code when the officer holds none, and refuses one that is not real", async () => {
    const newcomer = { userId: "user_new", userEmail: "newcomer@lender.test", paidPlan: false };
    assert.equal(JSON.parse(await executeMloTool({ toolName: "build_zip_growth_plan", input: {} }, newcomer)).error, "no_zip");
    assert.equal((await run("build_zip_growth_plan", { zip: "00000" })).error, "invalid_zip");
    assert.equal(checkToolInput(BUILD_ZIP_GROWTH_PLAN_TOOL, { zip: "9329" }).ok, false);
    assert.equal(JSON.parse(await executeMloTool({ toolName: "build_zip_growth_plan", input: { zip: "93291" } }, {})).error, "not_signed_in");
  });

  it("drafts a co-branded piece with a real estate agent that passes the advertising check", async () => {
    const draft = await run("draft_marketing_content", { kind: "realtor_co_marketing", goal: "Introduce our team to first-time buyers", partnerName: "Alex Rivera", partnerBrokerage: "Sequoia Realty", city: "Visalia" });
    assert.equal(draft.draftOnly, true);
    assert.match(draft.result.headline, /Visalia/);
    assert.match(draft.result.body, /Alex Rivera of Sequoia Realty/);
    assert.match(draft.result.body, /free to choose any agent and any lender/);
    assert.deepEqual(draft.beforeYouUseIt, [...REALTOR_CO_MARKETING_CHECKLIST]);
    // No rate, payment figure or promise in it.
    assert.doesNotMatch(draft.result.body, /\d\s?%|\$\s?\d|guarantee/i);
    // The agent has to be named.
    assert.match((await run("draft_marketing_content", { kind: "realtor_co_marketing", goal: "Introduce our team" })).error, /partnerName is required/);
  });

  it("answers DSCR and HELOC questions from the guide, without a rate or a decision", () => {
    for (const [question, id] of [["What is a DSCR loan for a rental property?", "dscr"], ["How does a HELOC work?", "heloc"]] as const) {
      const found = JSON.parse(executeKnowledgeTool("mortgage_guide", question)) as { topics: Array<{ id: string; answer: string }> };
      const topic = found.topics.find((item) => item.id === id);
      assert.ok(topic, `${id} topic for: ${question}`);
      assert.deepEqual(replyViolations(topic.answer, REPLY_RULES), []);
    }
  });
});
