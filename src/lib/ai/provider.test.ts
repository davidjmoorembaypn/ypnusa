import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, it, mock } from "node:test";
import { GeminiProvider } from "./gemini-provider";
import { FailoverAiProvider, getAiProvider, resetAiProviderCache, type AiProvider } from "./provider";

const KEYS = ["OPENAI_API_KEY", "ANTHROPIC_API_KEY", "GEMINI_API_KEY", "AI_PROVIDER", "GEMINI_RETRY_DELAY_MS", "GEMINI_FALLBACK_MODEL", "GEMINI_THINKING_MODEL"] as const;
const saved: Record<string, string | undefined> = {};

beforeEach(() => {
  for (const key of KEYS) {
    saved[key] = process.env[key];
    delete process.env[key];
  }
  resetAiProviderCache();
});

afterEach(() => {
  for (const key of KEYS) {
    if (saved[key] === undefined) delete process.env[key];
    else process.env[key] = saved[key];
  }
  resetAiProviderCache();
  mock.restoreAll();
});

const ok = (name: string, text = name): AiProvider => ({ name, generate: async () => ({ text, toolCalls: [], stopReason: "end_turn" }) });
const failing = (name: string): AiProvider => ({
  name,
  generate: async () => {
    throw new Error(`${name} down`);
  },
});

describe("getAiProvider selection", () => {
  it("returns null with no keys", () => {
    assert.equal(getAiProvider(), null);
  });

  it("uses a lone Gemini key directly", () => {
    process.env.GEMINI_API_KEY = "g";
    assert.equal(getAiProvider()?.name, "gemini");
  });

  it("orders openai, anthropic, gemini by default and chains them as backups", () => {
    process.env.OPENAI_API_KEY = "o";
    process.env.ANTHROPIC_API_KEY = "a";
    process.env.GEMINI_API_KEY = "g";
    assert.equal(getAiProvider()?.name, "openai+anthropic+gemini");
  });

  it("puts the pinned provider first", () => {
    process.env.OPENAI_API_KEY = "o";
    process.env.GEMINI_API_KEY = "g";
    process.env.AI_PROVIDER = "gemini";
    assert.equal(getAiProvider()?.name, "gemini+openai");
  });

  it("ignores a pin whose key is missing", () => {
    process.env.OPENAI_API_KEY = "o";
    process.env.AI_PROVIDER = "gemini";
    assert.equal(getAiProvider()?.name, "openai");
  });
});

describe("FailoverAiProvider", () => {
  const request = { system: "s", messages: [{ role: "user" as const, content: "hi" }] };

  it("falls through to the next provider when the first throws", async () => {
    mock.method(console, "error", () => {});
    const result = await new FailoverAiProvider([failing("a"), ok("b", "from b")]).generate(request);
    assert.equal(result.text, "from b");
  });

  it("rethrows the last error when every provider fails", async () => {
    mock.method(console, "error", () => {});
    await assert.rejects(new FailoverAiProvider([failing("a"), failing("b")]).generate(request), /b down/);
  });

  it("gives the first provider the whole budget even when the clock ticks between reads", async () => {
    let now = 1_000_000;
    mock.method(Date, "now", () => now++);
    const seen: Array<number | undefined> = [];
    const first: AiProvider = {
      name: "first",
      async generate(req) {
        seen.push(req.timeoutMs);
        return { text: "ok", toolCalls: [], stopReason: "end_turn" };
      },
    };
    await new FailoverAiProvider([first]).generate({ ...request, timeoutMs: 3_030 });
    mock.restoreAll();
    assert.deepEqual(seen, [3_030]);
  });

  it("shares one deadline across the chain instead of giving each backup the full timeout", async () => {
    mock.method(console, "error", () => {});
    const seen: Array<number | undefined> = [];
    const slowFail: AiProvider = {
      name: "slow",
      async generate(req) {
        seen.push(req.timeoutMs);
        await new Promise((resolve) => setTimeout(resolve, 40));
        throw new Error("slow down");
      },
    };
    const backup: AiProvider = {
      name: "backup",
      async generate(req) {
        seen.push(req.timeoutMs);
        return { text: "late", toolCalls: [], stopReason: "end_turn" };
      },
    };
    // 3,030ms budget: after the 40ms failure, less than the 3s minimum remains, so the backup is skipped.
    await assert.rejects(
      new FailoverAiProvider([slowFail, backup]).generate({ ...request, timeoutMs: 3_030 }),
      /slow down/,
    );
    assert.deepEqual(seen, [3_030]);
  });
});

describe("GeminiProvider", () => {
  it("maps messages and tools to Gemini's format and parses function calls", async () => {
    process.env.GEMINI_API_KEY = "test-key";
    let captured: { url: string; init: RequestInit } | undefined;
    mock.method(globalThis, "fetch", async (url: string, init: RequestInit) => {
      captured = { url, init };
      return new Response(
        JSON.stringify({ candidates: [{ content: { parts: [{ text: "Checking." }, { functionCall: { name: "get_pricing", args: { plan: "pro" } } }] } }] }),
        { status: 200 },
      );
    });

    const result = await new GeminiProvider().generate({
      system: "be helpful",
      messages: [
        { role: "user", content: "hi" },
        { role: "user", content: "[tool result] x" },
        { role: "assistant", content: "ok" },
      ],
      tools: [{ name: "get_pricing", description: "d", inputSchema: { type: "object", properties: { plan: { type: "string" } }, additionalProperties: false } }],
    });

    assert.equal(result.text, "Checking.");
    assert.deepEqual(result.toolCalls, [{ toolName: "get_pricing", input: { plan: "pro" } }]);
    assert.equal(result.stopReason, "tool_use");
    assert.match(captured!.url, /gemini-3\.8-flash:generateContent$/);
    assert.equal((captured!.init.headers as Record<string, string>)["x-goog-api-key"], "test-key");
    const sent = JSON.parse(String(captured!.init.body));
    assert.equal(sent.contents.length, 2);
    assert.equal(sent.contents[0].parts.length, 2);
    assert.equal(sent.contents[1].role, "model");
    assert.equal("additionalProperties" in sent.tools[0].functionDeclarations[0].parameters, false);
  });

  it("thinks hard only on a deep request, with room for the thinking", async () => {
    process.env.GEMINI_API_KEY = "test-key";
    const bodies: Record<string, unknown>[] = [];
    mock.method(globalThis, "fetch", async (_url: string, init: RequestInit) => {
      bodies.push(JSON.parse(String(init.body)));
      return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: "ok" }] } }] }), { status: 200 });
    });
    await new GeminiProvider().generate({ system: "s", messages: [{ role: "user", content: "hi" }] });
    await new GeminiProvider().generate({ system: "s", messages: [{ role: "user", content: "close it out" }], thinking: "deep" });
    const quick = bodies[0].generationConfig as Record<string, unknown>;
    const deep = bodies[1].generationConfig as Record<string, unknown>;
    assert.equal("thinkingConfig" in quick, false, "quick chats keep the model's default");
    assert.equal(quick.maxOutputTokens, 4096);
    assert.deepEqual(deep.thinkingConfig, { thinkingLevel: "high" });
    assert.equal(deep.maxOutputTokens, 8192);
  });

  it("uses GEMINI_THINKING_MODEL for a deep request when set", async () => {
    process.env.GEMINI_API_KEY = "test-key";
    process.env.GEMINI_THINKING_MODEL = "gemini-test-pro";
    const urls: string[] = [];
    mock.method(globalThis, "fetch", async (url: string) => {
      urls.push(url);
      return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: "ok" }] } }] }), { status: 200 });
    });
    await new GeminiProvider().generate({ system: "s", messages: [{ role: "user", content: "hi" }], thinking: "deep" });
    await new GeminiProvider().generate({ system: "s", messages: [{ role: "user", content: "hi" }] });
    assert.match(urls[0], /gemini-test-pro:generateContent$/);
    assert.match(urls[1], /gemini-3\.8-flash:generateContent$/);
  });

  it("sends a deep request again without the thinking setting when Google refuses it", async () => {
    process.env.GEMINI_API_KEY = "test-key";
    process.env.GEMINI_RETRY_DELAY_MS = "0";
    const bodies: Record<string, unknown>[] = [];
    mock.method(globalThis, "fetch", async (_url: string, init: RequestInit) => {
      const body = JSON.parse(String(init.body));
      bodies.push(body);
      return "thinkingConfig" in body.generationConfig
        ? new Response("bad", { status: 400 })
        : new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: "ok" }] } }] }), { status: 200 });
    });
    const result = await new GeminiProvider().generate({ system: "s", messages: [{ role: "user", content: "hi" }], thinking: "deep" });
    assert.equal(result.text, "ok");
    assert.equal(bodies.length, 2);
  });

  it("retries a 503 on the primary model, then succeeds", async () => {
    process.env.GEMINI_API_KEY = "test-key";
    process.env.GEMINI_RETRY_DELAY_MS = "0";
    const urls: string[] = [];
    let call = 0;
    mock.method(globalThis, "fetch", async (url: string) => {
      urls.push(url);
      call++;
      return call === 1
        ? new Response("busy", { status: 503 })
        : new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: "ok" }] } }] }), { status: 200 });
    });
    const result = await new GeminiProvider().generate({ system: "s", messages: [{ role: "user", content: "hi" }] });
    assert.equal(result.text, "ok");
    assert.equal(urls.length, 2);
    assert.match(urls[0], /gemini-3\.8-flash:/);
    assert.match(urls[1], /gemini-3\.8-flash:/);
  });

  it("falls to the second model when the primary stays overloaded", async () => {
    process.env.GEMINI_API_KEY = "test-key";
    process.env.GEMINI_RETRY_DELAY_MS = "0";
    const urls: string[] = [];
    mock.method(globalThis, "fetch", async (url: string) => {
      urls.push(url);
      return urls.length < 3
        ? new Response("busy", { status: 503 })
        : new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: "ok" }] } }] }), { status: 200 });
    });
    const result = await new GeminiProvider().generate({ system: "s", messages: [{ role: "user", content: "hi" }] });
    assert.equal(result.text, "ok");
    assert.match(urls[2], /gemini-3-flash-preview:/);
  });

  it("does not retry a non-transient error", async () => {
    process.env.GEMINI_API_KEY = "test-key";
    process.env.GEMINI_RETRY_DELAY_MS = "0";
    let calls = 0;
    mock.method(globalThis, "fetch", async () => {
      calls++;
      return new Response("nope", { status: 403 });
    });
    await assert.rejects(new GeminiProvider().generate({ system: "s", messages: [{ role: "user", content: "hi" }] }), /403/);
    assert.equal(calls, 1);
  });

  it("throws a status-only error without leaking the response body", async () => {
    process.env.GEMINI_API_KEY = "test-key";
    process.env.GEMINI_RETRY_DELAY_MS = "0";
    mock.method(globalThis, "fetch", async () => new Response("secret quota details", { status: 429 }));
    await assert.rejects(
      new GeminiProvider().generate({ system: "s", messages: [{ role: "user", content: "hi" }] }),
      (error: Error) => /429/.test(error.message) && !/secret/.test(error.message),
    );
  });
  it("retries a garbled tool call, then forces a text answer", async () => {
    process.env.GEMINI_API_KEY = "test-key";
    process.env.GEMINI_RETRY_DELAY_MS = "0";
    const bodies: Array<Record<string, unknown>> = [];
    mock.method(globalThis, "fetch", async (_url: string, init: RequestInit) => {
      bodies.push(JSON.parse(String(init.body)) as Record<string, unknown>);
      const malformed = { candidates: [{ finishReason: "MALFORMED_FUNCTION_CALL", content: { parts: [{ text: "" }] } }] };
      const answer = { candidates: [{ finishReason: "STOP", content: { parts: [{ text: "FHA allows 3.5% down." }] } }] };
      return new Response(JSON.stringify(bodies.length < 3 ? malformed : answer), { status: 200 });
    });
    const result = await new GeminiProvider().generate({
      system: "s",
      messages: [{ role: "user", content: "FHA down payment?" }],
      tools: [{ name: "mortgage_guide", description: "d", inputSchema: { type: "object", properties: {} } }],
    });
    assert.equal(result.text, "FHA allows 3.5% down.");
    assert.equal(bodies.length, 3);
    assert.equal(bodies[1].toolConfig, undefined);
    assert.deepEqual(bodies[2].toolConfig, { functionCallingConfig: { mode: "NONE" } });
    assert.match(JSON.stringify(bodies[2].systemInstruction), /tools are switched off/);
  });
});
