import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, beforeEach, describe, it } from "node:test";
import { registerAppTool, RESOURCE_MIME_TYPE, RESOURCE_URI_META_KEY } from "@modelcontextprotocol/ext-apps/server";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { ZIP_EXCLUSIVITY_NOTE } from "@/lib/claim-copy";
import type { RevenueSubscriptionRecord } from "@/lib/types";
import { ZIP_CARD_MIME_TYPE, ZIP_CARD_STALE_MS, ZIP_CARD_TOOL, ZIP_CARD_URI, zipCardSentence, zipCardView, type ZipCardAnswer } from "./data";

const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "ypnus-zip-card-"));
process.env.LOANPILOT_DATA_DIR = dataDir;

const paidSub = (zip: string): RevenueSubscriptionRecord => ({
  id: `sub_${zip}`,
  createdAt: new Date().toISOString(),
  startedAt: new Date().toISOString(),
  tier: "growth",
  status: "active",
  source: "stripe_webhook",
  stripeSubscriptionId: `stripe_${zip}`,
  stripeCustomerId: `cus_${zip}`,
  claimedZips: [zip],
});

describe("ZIP code card", async () => {
  const { handleMcpRequest } = await import("../http");
  const { registerZipCard, zipCardAnswer } = await import("./server");
  const { checkZip } = await import("../tools");
  const { ZIP_CARD_HTML } = await import("./html.generated");
  const { writeDb } = await import("@/lib/db");
  const { zipStatusResolver } = await import("@/lib/zip-status");

  beforeEach(() => {
    zipStatusResolver.clear();
    writeDb((db) => {
      db.revenueSubscriptions = [paidSub("93618")];
    });
  });
  after(() => fs.rmSync(dataDir, { recursive: true, force: true }));

  async function withClient<T>(run: (client: Client) => Promise<T>): Promise<T> {
    const client = new Client({ name: "card-test", version: "1.0.0" });
    await client.connect(new StreamableHTTPClientTransport(new URL("https://ypnus.com/api/mcp"), { fetch: async (input, init) => handleMcpRequest(new Request(input, init)) }));
    try {
      return await run(client);
    } finally {
      await client.close();
    }
  }
  const call = (zip?: string) =>
    withClient(async (client) => {
      const res = await client.callTool({ name: ZIP_CARD_TOOL, arguments: zip === undefined ? {} : { zip } });
      return { isError: res.isError, text: (res.content as { text: string }[])[0].text, data: res.structuredContent as unknown as ZipCardAnswer };
    });

  describe("what the chat app reads", () => {
    it("links the tool to the page the way the official MCP Apps package does", async () => {
      assert.equal(ZIP_CARD_MIME_TYPE, RESOURCE_MIME_TYPE);
      let official: Record<string, unknown> | undefined;
      registerAppTool(
        { registerTool: ((_name: string, config: { _meta?: Record<string, unknown> }) => void (official = config._meta)) as never },
        "x",
        { _meta: { ui: { resourceUri: ZIP_CARD_URI } } },
        (async () => ({ content: [] })) as never,
      );
      assert.ok(official && RESOURCE_URI_META_KEY in official);
      const tool = await withClient(async (client) => (await client.listTools()).tools.find((t) => t.name === ZIP_CARD_TOOL));
      assert.deepEqual(tool?._meta, official);
      assert.equal(tool?.annotations?.readOnlyHint, true);
      assert.deepEqual(tool?.inputSchema.required ?? [], [], "the ZIP code is optional");
    });

    it("only the card tool carries a page: the others answer exactly as before", async () => {
      const tools = await withClient(async (client) => (await client.listTools()).tools);
      assert.deepEqual(tools.filter((t) => t._meta).map((t) => t.name), [ZIP_CARD_TOOL]);
    });

    it("lists and serves the page as one self-contained file", async () => {
      await withClient(async (client) => {
        const { resources } = await client.listResources();
        assert.deepEqual(resources.map((r) => [r.uri, r.mimeType]), [[ZIP_CARD_URI, RESOURCE_MIME_TYPE]]);
        const { contents } = await client.readResource({ uri: ZIP_CARD_URI });
        const page = contents[0] as { uri: string; mimeType: string; text: string; _meta?: { ui?: Record<string, unknown> } };
        assert.equal(page.mimeType, RESOURCE_MIME_TYPE);
        assert.equal(page.text, ZIP_CARD_HTML);
        assert.deepEqual(page._meta?.ui, { csp: { connectDomains: [], resourceDomains: [] }, prefersBorder: true }, "asks for no outside addresses");
      });
    });
  });

  describe("answers", () => {
    it("an open ZIP code: says so, promises no hold, links to plans and the free account", async () => {
      const { isError, text, data } = await call("93619");
      assert.ok(!isError);
      assert.equal(data.status, "open");
      assert.deepEqual(data.nearby, []);
      assert.match(text, /^ZIP code 93619 \(.+, CA\) is open/);
      assert.match(text, /Checking does not hold it; it locks at the first payment on a paid plan\./);
      const plans = new URL(data.links.plans);
      assert.deepEqual([plans.pathname, plans.searchParams.get("zip"), plans.hash], ["/pricing", "93619", "#paid-plans"]);
      assert.match(decodeURIComponent(data.links.startFree), /\/login\?next=\/onboarding\?.*zip=93619/);
    });

    it("a taken ZIP code: offers open ones nearby, never itself", async () => {
      const { text, data } = await call("93618");
      assert.equal(data.status, "locked");
      assert.equal(data.nearby.length, 3);
      assert.ok(!data.nearby.some((n) => n.zip === "93618"));
      for (const n of data.nearby) assert.equal(checkZip(n.zip).status, "open");
      assert.match(text, /is taken: another YPN USA loan officer holds it\. Open ZIP codes nearby: \d{5}/);
    });

    it("no ZIP code opens an empty checker; a wrong one is explained; neither is an error or 'open'", async () => {
      for (const blank of [undefined, "", "  "]) {
        const { isError, data } = await call(blank);
        assert.ok(!isError);
        assert.equal(data.status, "ready");
      }
      for (const [wrong, why] of [["abc", /5-digit/], ["00000", /isn't a U\.S\. ZIP code/]] as const) {
        const { isError, text, data } = await call(wrong);
        assert.ok(!isError);
        assert.equal(data.status, "invalid");
        assert.match(text, why);
      }
    });

    it("a failed nearby lookup keeps the answer; a failed check is an error, never 'open'", async () => {
      const deps = { check: checkZip, nearby: async () => Promise.reject(new Error("down")), now: () => new Date(0) };
      const answer = await zipCardAnswer("93618", deps);
      assert.deepEqual([answer.status, answer.nearby], ["locked", []]);
      assert.match(zipCardSentence(answer), /No open ZIP code was found close by/);

      let handler: ((args: { zip?: string }) => Promise<{ isError?: boolean; content: { text: string }[]; structuredContent?: unknown }>) | undefined;
      const server = { registerTool: (_n: string, _c: unknown, cb: typeof handler) => void (handler = cb), registerResource: () => undefined };
      registerZipCard(server as never, { ...deps, check: () => { throw new Error("secret detail"); } });
      const failed = await handler!({ zip: "93619" });
      assert.equal(failed.isError, true);
      assert.equal(failed.structuredContent, undefined);
      assert.doesNotMatch(failed.content[0].text, /secret detail/);
      assert.deepEqual(zipCardView(failed), { kind: "failed" });
    });
  });

  describe("what the card shows", () => {
    const now = Date.parse("2026-12-31T12:00:00Z");
    const base: ZipCardAnswer = { status: "open", zip: "93619", city: "Clovis", state: "CA", message: "", nearby: [], checkedAt: new Date(now).toISOString(), links: { plans: "https://ypnus.com/pricing", startFree: "https://ypnus.com/login" } };
    const show = (change: Record<string, unknown>) => zipCardView({ structuredContent: { ...base, ...change } }, now);

    it("treats anything unexpected as failed, never as open", () => {
      for (const bad of [null, undefined, {}, { isError: true, structuredContent: base }, { structuredContent: null }, { structuredContent: "open" }]) assert.equal(zipCardView(bad, now).kind, "failed");
      assert.equal(show({ status: "available" }).kind, "failed");
      assert.equal(show({ zip: "9361" }).kind, "failed");
      assert.equal(show({}).kind, "answer");
    });

    it("marks an old answer, or one with no time, to be checked again", () => {
      const stale = (checkedAt: unknown) => (show({ checkedAt }) as { stale: boolean }).stale;
      assert.equal(stale(base.checkedAt), false);
      assert.equal(stale(new Date(now - ZIP_CARD_STALE_MS - 1).toISOString()), true);
      assert.equal(stale(undefined), true);
    });

    it("drops broken neighbors and links that are not web addresses", () => {
      const view = show({ status: "locked", nearby: [{ zip: "93615", city: "Cutler", state: "CA", miles: 3.1 }, { zip: "x", miles: 1 }, null], links: { plans: "javascript:alert(1)" } });
      assert.ok(view.kind === "answer");
      assert.deepEqual(view.answer.nearby.map((n) => n.zip), ["93615"]);
      assert.deepEqual(view.answer.links, { plans: "", startFree: "" });
    });
  });

  describe("the page itself", () => {
    const source = ["card.html", "card.css", "card.ts"].map((name) => fs.readFileSync(path.join(process.cwd(), "src/lib/mcp/zip-card", name), "utf8")).join("\n");

    it("is up to date with its source files (if not: npm run build:zip-card)", async () => {
      const { buildZipCardModule, GENERATED_FILE } = await import("../../../../scripts/build-zip-card.mjs");
      assert.ok(fs.readFileSync(GENERATED_FILE, "utf8") === (await buildZipCardModule()), 'html.generated.ts is out of date. Run "npm run build:zip-card" and commit the result.');
    });

    it("loads nothing from the internet and has one script that is not cut short", () => {
      assert.equal(ZIP_CARD_HTML.match(/<script/g)?.length, 1);
      assert.equal(ZIP_CARD_HTML.match(/<\/script/g)?.length, 1);
      assert.doesNotMatch(ZIP_CARD_HTML, /<(?:link|img|iframe)\b|@import|\ssrc=/);
      assert.doesNotMatch(ZIP_CARD_HTML, /\/\*CARD_(?:CSS|JS)\*\//);
    });

    it("keeps the brand rules: light only, 'ZIP code' in full, no license numbers, the approved lock wording", () => {
      assert.match(source, /color-scheme: light;/);
      assert.doesNotMatch(source, /prefers-color-scheme/);
      assert.match(source, /not a lender/);
      assert.doesNotMatch(source, /NMLS|\bDRE\b/);
      // Capital letters only: `zip` in lower case is a code name here, never something people read.
      assert.doesNotMatch(source, /\bZIPs?\b(?! codes?\b)/);
      assert.ok(ZIP_CARD_HTML.includes(ZIP_EXCLUSIVITY_NOTE));
    });
  });
});
