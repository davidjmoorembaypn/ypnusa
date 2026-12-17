/**
 * The next-step rules running inside the production chat (runAssistantTurn), with a scripted
 * model playing back what the live Cerebro really wrote on 2026-12-17.
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, afterEach, describe, it } from "node:test";

const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "ypn-cerebro-next-step-"));
process.env.LOANPILOT_DATA_DIR = dataDir;
process.env.CEREBRO_LOG_DIR = path.join(dataDir, "cerebro-logs");

import { runAssistantTurn } from "./chat-agent";
import { HARDSHIP_SAFE_REPLY } from "./next-step";
import type { AiGenerateRequest, AiGenerateResult, AiProvider } from "./provider";
import { setAiProviderForTests } from "./provider";
import { BORROWER_SAFE_REPLY } from "./reply-guard";

const LIVE: Array<{ id: string; message: string; reply: string }> = JSON.parse(
  fs.readFileSync(path.join(process.cwd(), "evals", "cerebro-live-replies-2026-12-17.json"), "utf8"),
).replies;
const live = (id: string) => LIVE.find((entry) => entry.id === id)!;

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

after(() => {
  setAiProviderForTests(undefined);
  fs.rmSync(dataDir, { recursive: true, force: true });
});
afterEach(() => setAiProviderForTests(undefined));

describe("thinking one step ahead in the public chat", () => {
  for (const id of ["widow", "foreclosure"]) {
    it(`${id}: the legal and tax answer is replaced by help lines, never the intake line`, async () => {
      const provider = scripted([{ text: live(id).reply }]);
      setAiProviderForTests(provider);
      const result = await runAssistantTurn({ mode: "public_site", userMessage: live(id).message });
      assert.equal(result.reply, HARDSHIP_SAFE_REPLY);
      assert.notEqual(result.reply, BORROWER_SAFE_REPLY);
      assert.match(provider.requests[0].system ?? "", /FOR THIS TURN:[\s\S]*sympathy/);
    });
  }

  it("someone in hardship whose reply trips the reply check still gets the hardship message", async () => {
    setAiProviderForTests(scripted([{ text: "You are approved to keep the house." }]));
    const result = await runAssistantTurn({ mode: "public_site", userMessage: "I got a foreclosure notice yesterday" });
    assert.equal(result.reply, HARDSHIP_SAFE_REPLY);
  });

  it("a kind, clean hardship reply goes out as written", async () => {
    const kind = "I'm so sorry for your loss. Your servicer's hardship team and a HUD-approved housing counselor at 800-569-4287 can help. Would you like a local loan officer to go over options with you?";
    setAiProviderForTests(scripted([{ text: kind }]));
    const result = await runAssistantTurn({ mode: "public_site", userMessage: live("widow").message });
    assert.equal(result.reply, kind);
  });

  it("a borrower's dead-end answer gets the next question added", async () => {
    setAiProviderForTests(
      scripted([
        { toolCalls: [{ toolName: "capture_lead_qualification", input: { leadType: "buyer", urgency: "critical", summary: "Investor buying a fourth rental." } }] },
        { text: live("dscr-first").reply },
      ]),
    );
    const result = await runAssistantTurn({ mode: "public_site", userMessage: live("dscr-first").message });
    assert.ok(result.reply.startsWith("Yes, you can purchase"));
    assert.match(result.reply, /What's the ZIP code of the home, or the area you're looking in\?$/);
  });

  it("an ordinary turn tells the model to close with one next step and not to invent a loan officer", async () => {
    const provider = scripted([{ text: "FHA needs 3.5% down at a 580 score. Are you buying or refinancing?" }]);
    setAiProviderForTests(provider);
    await runAssistantTurn({ mode: "public_site", userMessage: "How does FHA work?" });
    const system = provider.requests[0].system ?? "";
    assert.match(system, /exactly one next step/);
    assert.match(system, /No loan officer is assigned/);
  });
});
