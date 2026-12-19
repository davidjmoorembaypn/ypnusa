import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { executeKnowledgeTool } from "./ai/knowledge";
import { buildSystemPrompt } from "./ai/prompts";
import { guardAssistantReply } from "./ai/reply-guard";
import { ANNUAL_CREDIT_REPORT, CREDIT_PARTNER_DISCLOSURE, creditPartnerLines, creditPartners, creditPrepPromptBlock } from "./credit-prep";

const SET = {
  CREDIT_MONITORING_PARTNER: "Example Monitor",
  CREDIT_MONITORING_URL: "https://example.com/go?id=1",
  CREDIT_REPAIR_PARTNER: "Example Fix",
  CREDIT_REPAIR_URL: "https://example.com/fix",
};

describe("credit partners", () => {
  it("reads a partner only when its name and an https link are both set", () => {
    assert.equal(creditPartners({}).length, 0);
    assert.deepEqual(creditPartners(SET).map((p) => p.kind), ["monitoring", "repair"]);
    assert.equal(creditPartners({ ...SET, CREDIT_MONITORING_URL: "http://example.com" }).length, 1);
    assert.equal(creditPartners({ ...SET, CREDIT_REPAIR_PARTNER: "" }).length, 1);
    assert.equal(creditPartners({ ...SET, CREDIT_MONITORING_PARTNER: "[CREDIT_MONITORING_PARTNER]" }).length, 1);
    assert.equal(creditPartners({ CREDIT_MONITORING_PARTNER: "x", CREDIT_MONITORING_URL: "javascript:alert(1)" }).length, 0);
  });

  it("puts the disclosure on the same line as every partner link", () => {
    const lines = creditPartnerLines(creditPartners(SET));
    assert.equal(lines.length, 2);
    for (const line of lines) assert.ok(line.includes("https://") && line.includes(CREDIT_PARTNER_DISCLOSURE), line);
  });
});

describe("Cerebro credit help", () => {
  it("names the free federal site first, never a placeholder, and no partner when none is set", () => {
    const block = creditPrepPromptBlock([]);
    assert.ok(block.includes(ANNUAL_CREDIT_REPORT.name));
    assert.ok(block.includes("cannot look at their credit file"));
    assert.doesNotMatch(block, /\[CREDIT_|example\.com/);
    assert.ok(block.includes("goal and timeline"));
  });

  it("with partners set, the prompt carries each link beside the disclosure and a no-promise rule", () => {
    const block = creditPrepPromptBlock(creditPartners(SET));
    assert.ok(block.indexOf(ANNUAL_CREDIT_REPORT.name) < block.indexOf("Example Monitor"));
    assert.ok(block.includes(`https://example.com/go?id=1 ${CREDIT_PARTNER_DISCLOSURE}`));
    assert.match(block, /does not guarantee loan approval/);
    assert.match(block, /Social Security number, date of birth, account number/);
  });

  it("is in the borrower-facing prompts and not the loan officer's own", () => {
    assert.match(buildSystemPrompt("public_site"), /Credit help:/);
    assert.match(buildSystemPrompt("lead_qualification"), /Credit help:/);
    assert.doesNotMatch(buildSystemPrompt("mlo_dashboard"), /Credit help:/);
  });

  it("the answer book gives the free baseline and adds partner lines only for credit questions", () => {
    const saved = { ...process.env };
    Object.assign(process.env, SET);
    try {
      const credit = JSON.parse(executeKnowledgeTool("mortgage_guide", "how do I fix errors on my credit report"));
      assert.match(credit.creditPrep.freeBaseline, /AnnualCreditReport\.com/);
      assert.equal(credit.creditPrep.partners.length, 2);
      assert.ok(credit.creditPrep.partners.every((line: string) => line.includes(CREDIT_PARTNER_DISCLOSURE)));
      const other = JSON.parse(executeKnowledgeTool("mortgage_guide", "what is a closing disclosure"));
      assert.equal(other.creditPrep, undefined);
    } finally {
      for (const key of Object.keys(SET)) delete process.env[key];
      Object.assign(process.env, saved);
    }
  });

  it("the reply check lets a credit-prep reply with partner links through", () => {
    const reply = `I'm an AI assistant and can't see your credit file or make credit decisions. You can get your free reports at AnnualCreditReport.com (https://www.annualcreditreport.com). Example Monitor (https://example.com/go?id=1) is another option. ${CREDIT_PARTNER_DISCLOSURE} A credit tool does not guarantee loan approval or any change in your credit score. What is your goal and timeline?`;
    const result = guardAssistantReply(reply, "public_site");
    assert.deepEqual(result.blocked, []);
    assert.equal(result.reply, reply);
  });
});
