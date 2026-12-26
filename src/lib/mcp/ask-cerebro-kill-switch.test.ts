import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, describe, it } from "node:test";
import bundledContext from "../../../config/cerebro/cerebro-context.json";

const configDir = fs.mkdtempSync(path.join(os.tmpdir(), "loanpilot-mcp-kill-switch-"));
process.env.CEREBRO_CONFIG_DIR = configDir;

describe("ask_cerebro honours the kill switch", async () => {
  const { askCerebro } = await import("./tools");
  const { resetConfigCacheForTests } = await import("../cerebro/configLoader");
  after(() => {
    resetConfigCacheForTests();
    fs.rmSync(configDir, { recursive: true, force: true });
  });

  function depsRecording(seen: Array<Record<string, unknown>>) {
    return {
      runTurn: async (input: Record<string, unknown>) => {
        seen.push(input);
        return { sessionId: "s1", reply: "saved", capturedFields: {}, status: "active", providerConfigured: false } as never;
      },
      limit: () => ({ ok: true, retryAfter: 0 }),
    };
  }

  it("passes modelPaused only while the switch is on", async () => {
    const seen: Array<Record<string, unknown>> = [];
    resetConfigCacheForTests();
    await askCerebro({ message: "hi" }, "c1", depsRecording(seen) as never);
    assert.equal(seen[0].modelPaused, undefined);

    fs.writeFileSync(
      path.join(configDir, "cerebro-context.json"),
      JSON.stringify({ ...bundledContext, killSwitch: { ...bundledContext.killSwitch, enabled: true } }),
    );
    resetConfigCacheForTests();
    await askCerebro({ message: "hi" }, "c2", depsRecording(seen) as never);
    assert.equal(seen[1].modelPaused, true);
  });
});
