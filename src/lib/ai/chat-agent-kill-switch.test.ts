import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, describe, it } from "node:test";

const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "loanpilot-chat-kill-switch-"));
process.env.LOANPILOT_DATA_DIR = dataDir;

describe("Cerebro kill switch on public and borrower chats", async () => {
  const { runAssistantTurn } = await import("./chat-agent");
  const { setAiProviderForTests } = await import("./provider");
  const { readChatSession } = await import("../db");
  let modelCalls = 0;
  setAiProviderForTests({
    name: "fake",
    async generate() {
      modelCalls += 1;
      throw new Error("the model must not be called while paused");
    },
  });
  after(() => {
    setAiProviderForTests(undefined);
    fs.rmSync(dataDir, { recursive: true, force: true });
  });

  for (const mode of ["public_site", "lead_qualification"] as const) {
    it(`${mode}: saves the message, replies that it was saved, and calls no model`, async () => {
      const result = await runAssistantTurn({ mode, userMessage: "Can I buy with 5% down?", modelPaused: true });
      assert.equal(modelCalls, 0);
      assert.match(result.reply, /Your message has been saved/);
      const saved = readChatSession(result.sessionId);
      assert.ok(saved?.messages.some((m) => m.role === "user" && m.content === "Can I buy with 5% down?"));
    });
  }
});
