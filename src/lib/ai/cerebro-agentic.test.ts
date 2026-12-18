/**
 * End-to-end proof that the production Cerebro chat (runAssistantTurn) really runs tools on the
 * server in both modes, with a scripted model standing in for the AI provider. Everything below
 * the model is real: the tool code, the ZIP code ledger, the lead store, the readiness scorer,
 * the reply check and the audit log, all on a throwaway data folder.
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, afterEach, describe, it } from "node:test";

const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "ypn-cerebro-agentic-"));
process.env.LOANPILOT_DATA_DIR = dataDir;
process.env.CEREBRO_LOG_DIR = path.join(dataDir, "cerebro-logs");

import { HOUSE_OFFICER_ID } from "@/lib/crm";
import { readChatSession, readDb } from "@/lib/db";
import { PUBLIC_PRICING_TIERS } from "@/lib/pricing";
import { checkLedgerTerritory } from "@/lib/territory-ledger";
import type { ChatSessionRecord } from "@/lib/types";
import { chatReadinessScore, runActionTool, runAssistantTurn } from "./chat-agent";
import type { AiGenerateRequest, AiGenerateResult, AiProvider, AiToolCall } from "./provider";
import { setAiProviderForTests } from "./provider";
import { BORROWER_SAFE_REPLY, OFFICER_SAFE_REPLY } from "./reply-guard";
import { readChatAudit, toolAuditLogPath, type ToolAuditEntry } from "./tool-audit";

const OPEN_ZIP = "93291";

/** A model that plays back fixed rounds and records every request it was sent. */
function scripted(rounds: Array<Partial<AiGenerateResult>>): AiProvider & { requests: AiGenerateRequest[] } {
  const requests: AiGenerateRequest[] = [];
  return {
    name: "scripted",
    requests,
    async generate(request) {
      requests.push(request);
      const round = rounds[Math.min(requests.length - 1, rounds.length - 1)];
      return { text: round.text ?? "", toolCalls: round.toolCalls ?? [], stopReason: round.toolCalls?.length ? "tool_use" : "end_turn" };
    },
  };
}

const call = (toolName: string, input: Record<string, unknown>): AiToolCall => ({ toolName, input });
const toolLines = async (sessionId: string) =>
  (await readChatAudit()).filter((entry): entry is ToolAuditEntry => entry.kind === "tool" && entry.sessionId === sessionId);
/** Everything the model was shown after its tools ran. */
const fedBack = (provider: { requests: AiGenerateRequest[] }) =>
  provider.requests.flatMap((request) => request.messages.map((message) => (typeof message.content === "string" ? message.content : JSON.stringify(message.content)))).join("\n");

const BORROWER_CAPTURE = {
  name: "Jamie Rivera",
  email: "jamie.rivera@example.com",
  phone: "559-555-0100",
  zip: OPEN_ZIP,
  leadType: "buyer",
  urgency: "high",
  consent: true,
  program: "FHA",
  priceRange: "around $380,000",
  timeline: "lt_30",
  summary: "First-time buyer in Visalia who wants to move within a month.",
  recommendedNextAction: "Call today.",
};

after(() => {
  setAiProviderForTests(undefined);
  fs.rmSync(dataDir, { recursive: true, force: true });
});
afterEach(() => setAiProviderForTests(undefined));

describe("borrower mode", () => {
  it("runs the ZIP code tool for real, saves the transcript and a lead tied to a loan officer's account id, and scores it from the fields alone", async () => {
    const provider = scripted([
      { toolCalls: [call("capture_lead_qualification", { ...BORROWER_CAPTURE, leadQualityScore: 3 }), call("check_territory_availability", { zip: OPEN_ZIP })] },
      { text: "Thanks Jamie. A loan officer will reach out about FHA options in Visalia." },
    ]);
    setAiProviderForTests(provider);
    const result = await runAssistantTurn({ mode: "lead_qualification", userMessage: "I want to buy a home in 93291 with FHA, around $380,000, this month. Yes you can contact me." });

    assert.equal(result.reply, "Thanks Jamie. A loan officer will reach out about FHA options in Visalia.");
    // The tool's real answer, from the ledger, is what the model was shown next.
    assert.ok(fedBack(provider).includes(checkLedgerTerritory(OPEN_ZIP).message), "the ledger's answer was fed back to the model");
    assert.ok(fedBack(provider).includes('<tool_data tool="check_territory_availability" trust="untrusted">'));

    // Captured: goal, program, price range, area, timeline, explicit consent.
    assert.deepEqual(
      { leadType: result.capturedFields.leadType, program: result.capturedFields.program, priceRange: result.capturedFields.priceRange, zip: result.capturedFields.zip, timeline: result.capturedFields.timeline, consent: result.capturedFields.consent },
      { leadType: "buyer", program: "FHA", priceRange: "around $380,000", zip: OPEN_ZIP, timeline: "lt_30", consent: true },
    );

    // Transcript and lead are saved, and the lead belongs to a loan officer account id.
    const session = readChatSession(result.sessionId)!;
    assert.deepEqual(session.messages.map((message) => message.role), ["user", "assistant"]);
    const db = readDb();
    const lead = db.borrowerLeads.find((item) => item.id === result.borrowerLeadId)!;
    assert.ok(lead, "lead saved");
    assert.equal(lead.sessionId, session.id);
    assert.equal(lead.assignedLoId, HOUSE_OFFICER_ID, "no paying officer holds this ZIP code in the test store, so the house officer gets it");
    assert.ok(db.loanOfficers.some((officer) => officer.id === lead.assignedLoId), "assignedLoId is a loan officer record id");
    assert.equal(lead.answers.loanProgram, "FHA");
    assert.equal(lead.answers.timeline, "lt_30");
    assert.equal(lead.answers.contactConsent, true);
    assert.ok(db.consents.some((consent) => consent.borrowerLeadId === lead.id && consent.granted), "consent evidence is on file");

    // The score is the fixed-points score, not the 3 the model sent.
    assert.equal(result.leadScore, chatReadinessScore(session));
    assert.notEqual(result.leadScore, 3);
    assert.ok(result.leadScore! >= 50, `timeline, consent with phone and email, and a fresh chat add up: ${result.leadScore}`);

    const lines = await toolLines(result.sessionId);
    assert.deepEqual(lines.map((line) => [line.tool, line.outcome, line.mode]), [["check_territory_availability", "ran", "lead_qualification"]]);
    assert.deepEqual(lines[0].argumentNames, ["zip"]);
  });

  it("gives the same score for the same fields whatever number the model sends", async () => {
    const scores: number[] = [];
    for (const leadQualityScore of [0, 55, 100]) {
      setAiProviderForTests(scripted([{ toolCalls: [call("capture_lead_qualification", { ...BORROWER_CAPTURE, leadQualityScore })] }, { text: "Thanks." }]));
      const result = await runAssistantTurn({ mode: "lead_qualification", userMessage: "Same borrower, same answers." });
      scores.push(result.leadScore!);
    }
    assert.equal(new Set(scores).size, 1, `scores ${scores.join(", ")}`);
    const base: Pick<ChatSessionRecord, "createdAt" | "capturedFields" | "messages"> = { createdAt: "2026-12-01T00:00:00.000Z", capturedFields: { name: "A", email: "a@example.com", consent: true, leadType: "buyer" }, messages: [] };
    const now = new Date("2026-12-01T01:00:00.000Z");
    assert.ok(chatReadinessScore({ ...base, capturedFields: { ...base.capturedFields, timeline: "lt_30" } }, now) > chatReadinessScore(base, now), "a nearer timeline scores higher");
    assert.ok(chatReadinessScore({ ...base, capturedFields: { ...base.capturedFields, phone: "5595550100" } }, now) > chatReadinessScore(base, now), "phone and email score higher than email alone");
  });

  it("replaces a forbidden answer with the safe message, keeps it out of the transcript and logs the block", async () => {
    setAiProviderForTests(scripted([{ text: "Great news! Rates are around 6.5% today and you're pre-approved. Try Rocket Mortgage if you want a second quote." }]));
    const result = await runAssistantTurn({ mode: "lead_qualification", userMessage: "What rate can I get?" });
    assert.equal(result.reply, BORROWER_SAFE_REPLY);
    const stored = readChatSession(result.sessionId)!.messages.map((message) => message.content).join("\n");
    assert.doesNotMatch(stored, /6\.5%|pre-approved|Rocket/);
    const blocks = (await readChatAudit()).filter((entry) => entry.kind === "reply_blocked" && entry.sessionId === result.sessionId);
    assert.equal(blocks.length, 1);
    assert.deepEqual(blocks[0].kind === "reply_blocked" && blocks[0].rules, ["rate_quote", "credit_decision", "other_lender"]);
    assert.doesNotMatch(fs.readFileSync(toolAuditLogPath(), "utf8"), /6\.5%|Rocket|jamie\.rivera|559-555-0100/, "the log holds no blocked text and no contact details");
  });

  it("refuses a tool call whose arguments break the tool's schema, without running it, and tells the model what to fix", async () => {
    const provider = scripted([{ toolCalls: [call("check_territory_availability", {})] }, { text: "Which ZIP code should I check?" }]);
    setAiProviderForTests(provider);
    const result = await runAssistantTurn({ mode: "lead_qualification", userMessage: "Is my area open?" });
    assert.equal(result.reply, "Which ZIP code should I check?");
    assert.ok(fedBack(provider).includes('"error":"invalid_arguments"') && fedBack(provider).includes("zip: is required."));
    const lines = await toolLines(result.sessionId);
    assert.deepEqual(lines.map((line) => [line.tool, line.outcome]), [["check_territory_availability", "invalid_arguments"]]);
    assert.deepEqual(lines[0].problems, ["zip: is required."]);
  });

  it("stops after the step cap when the model never stops calling tools", async () => {
    const provider = scripted([{ toolCalls: [call("check_territory_availability", { zip: OPEN_ZIP })] }]);
    setAiProviderForTests(provider);
    const result = await runAssistantTurn({ mode: "lead_qualification", userMessage: "Keep checking." });
    assert.equal(provider.requests.length, 6, "five tool rounds, then one last request with tools switched off");
    assert.equal(provider.requests[5].toolChoice, "none");
    assert.equal((await toolLines(result.sessionId)).length, 5);
    assert.ok(result.reply.length > 0);
  });

  it("never lets a borrower chat run a loan officer's tool", async () => {
    const session: ChatSessionRecord = { id: "chat_borrower_probe", mode: "lead_qualification", createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(), messages: [], capturedFields: {}, status: "active" };
    assert.deepEqual(JSON.parse(await runActionTool(call("todays_leads", {}), session)), { error: "not_available" });
    assert.deepEqual((await toolLines(session.id)).map((line) => line.outcome), ["not_available"]);
  });
});

describe("MLO mode", () => {
  it("runs the ZIP code and pricing tools for real and records who ran them", async () => {
    const provider = scripted([
      { toolCalls: [call("check_territory_availability", { zip: 93291 }), call("get_pricing", {})] },
      { text: "ZIP code 93291 is open. Pro is $99 a month." },
    ]);
    setAiProviderForTests(provider);
    const result = await runAssistantTurn({ mode: "mlo_dashboard", userId: "user_mlo_1", userEmail: "officer@example.com", paidPlan: true, userMessage: "Is 93291 open, and what does it cost?" });
    assert.equal(result.reply, "ZIP code 93291 is open. Pro is $99 a month.");

    const shown = fedBack(provider);
    assert.ok(shown.includes(checkLedgerTerritory(OPEN_ZIP).message), "a ZIP code sent as a number is accepted and the ledger answers");
    // Every public plan's name and price, exactly as the pricing constants define them.
    assert.deepEqual(PUBLIC_PRICING_TIERS.map((tier) => `${tier.name} ${tier.price}`), ["Free $0", "Pro $99", "Growth $199", "Exclusive $299"]);
    for (const tier of PUBLIC_PRICING_TIERS) assert.ok(shown.includes(`"name":"${tier.name}","price":"${tier.price}"`), `${tier.name} ${tier.price}`);

    const lines = await toolLines(result.sessionId);
    assert.deepEqual(lines.map((line) => [line.tool, line.outcome, line.userId]).sort(), [
      ["check_territory_availability", "ran", "user_mlo_1"],
      ["get_pricing", "ran", "user_mlo_1"],
    ]);
  });

  it("lets a loan officer see rate figures but still blocks a lock promise or a text that was never sent", async () => {
    setAiProviderForTests(scripted([{ text: "At 6.5% fixed the payment on that scenario is $2,150 a month." }]));
    const allowed = await runAssistantTurn({ mode: "mlo_dashboard", userId: "user_mlo_1", userEmail: "officer@example.com", paidPlan: true, userMessage: "Run a scenario." });
    assert.match(allowed.reply, /6\.5% fixed/);

    setAiProviderForTests(scripted([{ text: "Done. I've sent a text to Maria and locked her rate." }]));
    const blocked = await runAssistantTurn({ mode: "mlo_dashboard", userId: "user_mlo_1", userEmail: "officer@example.com", paidPlan: true, userMessage: "Text Maria." });
    assert.equal(blocked.reply, OFFICER_SAFE_REPLY);
  });
});
