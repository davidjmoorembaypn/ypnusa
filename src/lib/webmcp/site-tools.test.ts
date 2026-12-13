import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, beforeEach, describe, it } from "node:test";
import type { RevenueSubscriptionRecord } from "@/lib/types";
import type { WebMcpTool } from "./site-tools";

const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "ypnus-webmcp-"));
process.env.LOANPILOT_DATA_DIR = dataDir;

function paidSub(zip: string): RevenueSubscriptionRecord {
  return {
    id: `sub_${zip}`,
    createdAt: new Date().toISOString(),
    startedAt: new Date().toISOString(),
    tier: "growth",
    status: "active",
    source: "stripe_webhook",
    stripeSubscriptionId: `stripe_${zip}`,
    stripeCustomerId: `cus_${zip}`,
    claimedZips: [zip],
  };
}

describe("WebMCP tools in the page", async () => {
  const webmcp = await import("./site-tools");
  const { POST } = await import("../../app/api/mcp/route");
  const { writeDb } = await import("@/lib/db");
  const { zipStatusResolver } = await import("@/lib/zip-status");

  beforeEach(() => {
    zipStatusResolver.clear();
    writeDb((db) => {
      db.revenueSubscriptions = [paidSub("93618")];
    });
  });
  after(() => fs.rmSync(dataDir, { recursive: true, force: true }));

  /** The page's fetch, answered by the real /api/mcp route as a browser on ypnus.com would reach it. */
  const calls: { url: string; init?: RequestInit }[] = [];
  const siteFetch = (url: string, init?: RequestInit) => {
    calls.push({ url, init });
    const headers = new Headers(init?.headers);
    headers.set("origin", "https://ypnus.com");
    return POST(new Request(`https://ypnus.com${url}`, { method: init?.method, headers, body: init?.body as string }));
  };

  /** A stand-in for document.modelContext that follows the draft: a promise, removal by signal, no duplicates. */
  function fakeContext() {
    const tools = new Map<string, WebMcpTool>();
    return {
      tools,
      registerTool(tool: WebMcpTool, options?: { signal?: AbortSignal }) {
        if (options?.signal?.aborted) return Promise.reject(options.signal.reason);
        if (tools.has(tool.name)) return Promise.reject(new DOMException("duplicate", "InvalidStateError"));
        tools.set(tool.name, tool);
        options?.signal?.addEventListener("abort", () => tools.delete(tool.name));
        return Promise.resolve();
      },
    };
  }

  it("is offered on public loan officer pages only", () => {
    assert.equal(webmcp.shouldOfferWebMcpTools("/"), true);
    assert.equal(webmcp.shouldOfferWebMcpTools("/pricing"), true);
    assert.equal(webmcp.shouldOfferWebMcpTools("/dashboard"), false);
    assert.equal(webmcp.shouldOfferWebMcpTools("/admin/anything"), false);
    assert.equal(webmcp.shouldOfferWebMcpTools("/lo/jane-doe"), false);
    // Pages written for home buyers.
    assert.equal(webmcp.shouldOfferWebMcpTools("/zip/93618"), false);
    assert.equal(webmcp.shouldOfferWebMcpTools("/mortgage-loans"), false);
    assert.equal(webmcp.shouldOfferWebMcpTools("/mortgage-broker/fresno-ca"), false);
    assert.equal(webmcp.shouldOfferWebMcpTools("/tools/anything"), false);
    assert.equal(webmcp.shouldOfferWebMcpTools("/check-zip"), true);
    assert.equal(webmcp.shouldOfferWebMcpTools(null), false);
  });

  it("finds document.modelContext only where the browser has it", () => {
    assert.equal(webmcp.pageModelContext({}), null);
    assert.equal(webmcp.pageModelContext(undefined), null);
    assert.equal(webmcp.pageModelContext({ modelContext: {} }), null);
    const context = fakeContext();
    assert.equal(webmcp.pageModelContext({ modelContext: context }), context);
  });

  it("registers exactly the listed tools, as the MCP server describes them", async () => {
    const context = fakeContext();
    const count = await webmcp.registerSiteTools(context, siteFetch, new AbortController().signal);
    assert.equal(count, webmcp.WEBMCP_TOOL_NAMES.length);
    assert.deepEqual([...context.tools.keys()], [...webmcp.WEBMCP_TOOL_NAMES]);
    assert.equal(context.tools.has("ask_cerebro"), false);

    const zip = context.tools.get("check_zip_availability")!;
    assert.match(zip.description, /ZIP code/);
    assert.equal(zip.title, "Check ZIP code availability");
    assert.deepEqual(zip.annotations, { readOnlyHint: true });
    assert.deepEqual((zip.inputSchema as { required: string[] }).required, ["zip"]);
    assert.equal("$schema" in zip.inputSchema!, false);
    for (const tool of context.tools.values()) {
      assert.match(tool.name, /^[A-Za-z0-9_.-]{1,128}$/);
      assert.ok(tool.description.length > 0);
    }
  });

  it("answers from the ledger: a locked ZIP code, an open one and an invalid one", async () => {
    const context = fakeContext();
    await webmcp.registerSiteTools(context, siteFetch, new AbortController().signal);
    const check = context.tools.get("check_zip_availability")!;

    const locked = (await check.execute({ zip: "93618" })) as { status: string; available: boolean };
    assert.equal(locked.status, "locked");
    assert.equal(locked.available, false);
    const open = (await check.execute({ zip: "93619" })) as { status: string };
    assert.equal(open.status, "open");
    const invalid = (await check.execute({ zip: "abc" })) as { status: string; message: string };
    assert.equal(invalid.status, "invalid");
    assert.ok(invalid.message);
    // The answer must survive JSON, which is how a browser hands it to the agent.
    assert.equal(JSON.parse(JSON.stringify(locked)).zip, "93618");
  });

  it("returns the plans from the site's own price list", async () => {
    const context = fakeContext();
    await webmcp.registerSiteTools(context, siteFetch, new AbortController().signal);
    const info = await context.tools.get("get_zip_lock_info")!.execute({});
    const text = JSON.stringify(info);
    assert.match(text, /\$99/);
    assert.match(text, /\$299/);
    const overview = await context.tools.get("get_cerebro_overview")!.execute({});
    assert.ok(Object.keys(overview as object).length > 0);
  });

  it("sends only declared arguments, no cookies, and the headers /api/mcp needs", async () => {
    const context = fakeContext();
    await webmcp.registerSiteTools(context, siteFetch, new AbortController().signal);
    calls.length = 0;
    await context.tools.get("check_zip_availability")!.execute({ zip: "93618", email: "someone@example.com", notes: "extra" });
    assert.equal(calls.length, 1);
    assert.equal(calls[0].url, "/api/mcp");
    assert.equal(calls[0].init?.credentials, "omit");
    assert.match(new Headers(calls[0].init?.headers).get("accept") ?? "", /text\/event-stream/);
    const sent = JSON.parse(calls[0].init?.body as string);
    assert.equal(sent.method, "tools/call");
    assert.deepEqual(sent.params, { name: "check_zip_availability", arguments: { zip: "93618" } });
  });

  it("removes the tools when the signal is aborted, and can register again afterwards", async () => {
    const context = fakeContext();
    const first = new AbortController();
    await webmcp.registerSiteTools(context, siteFetch, first.signal);
    assert.equal(context.tools.size, webmcp.WEBMCP_TOOL_NAMES.length);
    first.abort();
    assert.equal(context.tools.size, 0);
    assert.equal(await webmcp.registerSiteTools(context, siteFetch, new AbortController().signal), webmcp.WEBMCP_TOOL_NAMES.length);
  });

  it("registers nothing when the signal is already aborted", async () => {
    const context = fakeContext();
    const controller = new AbortController();
    controller.abort();
    assert.equal(await webmcp.registerSiteTools(context, siteFetch, controller.signal), 0);
    assert.equal(context.tools.size, 0);
  });

  it("does not throw when a tool is already registered or the browser refuses", async () => {
    const context = fakeContext();
    await webmcp.registerSiteTools(context, siteFetch, new AbortController().signal);
    assert.equal(await webmcp.registerSiteTools(context, siteFetch, new AbortController().signal), 0);
    const refusing = { registerTool: () => Promise.reject(new DOMException("not allowed", "NotAllowedError")) };
    assert.equal(await webmcp.registerSiteTools(refusing, siteFetch, new AbortController().signal), 0);
  });

  it("registers nothing when /api/mcp cannot be reached or needs a token", async () => {
    const down = () => Promise.reject(new Error("offline"));
    assert.equal(await webmcp.registerSiteTools(fakeContext(), down, new AbortController().signal), 0);
    const unauthorized = () => Promise.resolve(new Response("{}", { status: 401 }));
    assert.equal(await webmcp.registerSiteTools(fakeContext(), unauthorized, new AbortController().signal), 0);
  });

  it("tells the agent plainly when a call fails, instead of throwing", async () => {
    const context = fakeContext();
    let fail = false;
    const flaky = (url: string, init?: RequestInit) => (fail ? Promise.resolve(new Response("busy", { status: 429 })) : siteFetch(url, init));
    await webmcp.registerSiteTools(context, flaky, new AbortController().signal);
    fail = true;
    const answer = (await context.tools.get("check_zip_availability")!.execute({ zip: "93618" })) as { ok: boolean; error: string };
    assert.equal(answer.ok, false);
    assert.match(answer.error, /try again/i);
  });
});

describe("the Chrome origin trial token", () => {
  function fakeDocument() {
    const added: { httpEquiv: string; content: string }[] = [];
    return {
      added,
      head: {
        append: (node: unknown) => void added.push(node as { httpEquiv: string; content: string }),
        querySelector: () => added[0] ?? null,
      },
      createElement: () => ({ httpEquiv: "", content: "" }),
    };
  }

  it("is for WebMCP on ypnus.com and has not expired", async () => {
    const { WEBMCP_ORIGIN_TRIAL_TOKEN } = await import("./site-tools");
    const payload = Buffer.from(WEBMCP_ORIGIN_TRIAL_TOKEN, "base64").subarray(69).toString("utf8");
    const token = JSON.parse(payload) as { origin: string; feature: string; expiry: number; isSubdomain: boolean };
    assert.equal(token.origin, "https://ypnus.com:443");
    assert.equal(token.feature, "WebMCP");
    assert.equal(token.isSubdomain, true);
    assert.ok(token.expiry * 1000 > Date.now(), "the WebMCP origin trial token has expired: renew it");
  });

  it("is added to the page once, as an origin-trial meta tag", async () => {
    const { WEBMCP_ORIGIN_TRIAL_TOKEN, presentOriginTrialToken } = await import("./site-tools");
    const doc = fakeDocument();
    presentOriginTrialToken(doc);
    presentOriginTrialToken(doc);
    assert.equal(doc.added.length, 1);
    assert.deepEqual(doc.added[0], { httpEquiv: "origin-trial", content: WEBMCP_ORIGIN_TRIAL_TOKEN });
  });

  it("does nothing in a document without a head", async () => {
    const { presentOriginTrialToken } = await import("./site-tools");
    presentOriginTrialToken({ head: null, createElement: () => ({ httpEquiv: "", content: "" }) });
  });
});
