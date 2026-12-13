import { landingPageType } from "@/lib/funnel-events";
import { siteAssistantFor } from "@/lib/site-assistant";

/**
 * WebMCP: the same public tools /api/mcp offers, registered in the page for an AI agent built into the
 * visitor's browser (draft spec: https://webmachinelearning.github.io/webmcp/, Community Group draft of
 * 10 December 2026, read on 11 December 2026).
 *
 * Nothing new is decided here. The tool list is read from this site's own /api/mcp (tools/list) and each
 * call is passed to it (tools/call), so names, descriptions, answers and limits are the MCP server's.
 * See src/lib/mcp/server.ts and docs/MCP_SERVER.md.
 *
 * What the draft says, and this file relies on:
 *   - the API is `document.modelContext` (secure pages only); there is no `navigator.modelContext`;
 *   - `registerTool(tool, { signal })` returns a promise; a tool is removed by aborting that signal;
 *   - a second tool with the same name, or a page not allowed to use the feature, rejects the promise;
 *   - the only annotations are readOnlyHint, untrustedContentHint, consequentialHint and debugging;
 *   - `execute(input, { signal })` returns any JSON value, not an MCP `{ content: [...] }` wrapper.
 * The draft can still change. A browser without `document.modelContext` is left alone.
 */

/**
 * The tools offered in the page, all of them read-only public information. Left out on purpose:
 *   - ask_cerebro: each call runs the assistant, and the page already has the Cerebro chat;
 *   - check_zip_availability_batch: one ZIP code at a time is enough inside a page.
 * A tool this list names that /api/mcp does not offer is skipped.
 */
export const WEBMCP_TOOL_NAMES = ["check_zip_availability", "find_nearby_open_zips", "get_zip_lock_info", "get_cerebro_overview"] as const;

export const SITE_MCP_PATH = "/api/mcp";

const MCP_HEADERS = { "Content-Type": "application/json", Accept: "application/json, text/event-stream" };

/** The parts of the draft's ModelContext this file uses. */
export interface WebMcpTool {
  name: string;
  title?: string;
  description: string;
  inputSchema?: Record<string, unknown>;
  annotations?: { readOnlyHint?: boolean; untrustedContentHint?: boolean; consequentialHint?: boolean };
  execute: (input: Record<string, unknown>, options?: { signal?: AbortSignal }) => Promise<unknown>;
}

export interface WebMcpModelContext {
  registerTool: (tool: WebMcpTool, options?: { signal?: AbortSignal }) => Promise<void> | void;
}

interface SiteMcpTool {
  name: string;
  title?: string;
  description?: string;
  inputSchema?: { properties?: Record<string, unknown> } & Record<string, unknown>;
}

type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;

/**
 * Public pages written for loan officers only. Never the signed-in app (dashboard, admin, billing), and
 * never a page written for home buyers (/zip/..., /mortgage-loans, /tools: see src/lib/site-assistant.ts),
 * because these tools are about a loan officer claiming a ZIP code.
 */
export function shouldOfferWebMcpTools(pathname: string | null | undefined): boolean {
  if (!pathname) return false;
  return landingPageType(pathname) !== null && siteAssistantFor(pathname)?.audience === "loan_officer";
}

/**
 * Chrome origin trial token that switches WebMCP (`document.modelContext`) on for visitors to
 * ypnus.com and its subdomains, so these tools are offered without a browser flag.
 * Not a secret: it is sent to every visitor, and it only works on this origin.
 * EXPIRES 29 March 2027 (through Chrome 162). Renew it on the Chrome Origin Trials page before then
 * and replace this value, or the tools quietly stop being offered. See docs/MCP_SERVER.md.
 */
export const WEBMCP_ORIGIN_TRIAL_TOKEN =
  "A76flLKyBq/0NKvnCj4ma42FXol4IsdE0JogczdTO1xTHXqZxeF5dtxqRN4597TRUIquEniC3YtziC3psHAldgAAAABweyJvcmlnaW4iOiJodHRwczovL3lwbnVzLmNvbTo0NDMiLCJmZWF0dXJlIjoiV2ViTUNQIiwiZXhwaXJ5IjoxODA2MzY0ODAwLCJpc1N1YmRvbWFpbiI6dHJ1ZSwiaXNUaGlyZFBhcnR5Ijp0cnVlfQ==";

type OriginTrialDocument = {
  head: { append(node: unknown): void; querySelector(selector: string): unknown } | null;
  createElement(tag: "meta"): { httpEquiv: string; content: string };
};

/**
 * Presents the origin trial token to the browser, once per document. The token was registered with
 * third-party matching, and Chrome reads such a token only from a meta tag added by an external
 * script file (not from a response header, a meta tag in the HTML or an inline script), so it is
 * added here, from the site's own script bundle.
 */
export function presentOriginTrialToken(doc: OriginTrialDocument): void {
  if (!doc.head || doc.head.querySelector('meta[http-equiv="origin-trial"]')) return;
  const meta = doc.createElement("meta");
  meta.httpEquiv = "origin-trial";
  meta.content = WEBMCP_ORIGIN_TRIAL_TOKEN;
  doc.head.append(meta);
}

/** `document.modelContext` when this browser has it, otherwise null. */
export function pageModelContext(doc: unknown): WebMcpModelContext | null {
  const context = (doc as { modelContext?: Partial<WebMcpModelContext> } | null | undefined)?.modelContext;
  return context && typeof context.registerTool === "function" ? (context as WebMcpModelContext) : null;
}

/** One JSON-RPC request to this site's own MCP endpoint. Sends no cookies: everything it answers is public. */
async function siteMcp(fetchImpl: FetchLike, method: string, params: Record<string, unknown> | undefined, signal?: AbortSignal): Promise<Record<string, unknown>> {
  const response = await fetchImpl(SITE_MCP_PATH, {
    method: "POST",
    headers: MCP_HEADERS,
    credentials: "omit",
    cache: "no-store",
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, ...(params ? { params } : {}) }),
    signal,
  });
  if (!response.ok) throw new Error(`MCP ${method} answered ${response.status}`);
  const body = (await response.json()) as { result?: Record<string, unknown>; error?: { message?: string } };
  if (!body.result) throw new Error(body.error?.message ?? `MCP ${method} returned no result`);
  return body.result;
}

/** The tools /api/mcp offers that are on the list above, in the list's order. */
export async function listSiteTools(fetchImpl: FetchLike, signal?: AbortSignal): Promise<SiteMcpTool[]> {
  const result = await siteMcp(fetchImpl, "tools/list", undefined, signal);
  const offered = Array.isArray(result.tools) ? (result.tools as SiteMcpTool[]) : [];
  return WEBMCP_TOOL_NAMES.flatMap((name) => {
    const tool = offered.find((candidate) => candidate?.name === name);
    return tool && typeof tool.description === "string" && tool.description ? [tool] : [];
  });
}

/** Only the arguments the tool declares, so an agent cannot pass anything else along. */
function declaredArguments(tool: SiteMcpTool, input: unknown): Record<string, unknown> {
  const declared = Object.keys(tool.inputSchema?.properties ?? {});
  const given = input && typeof input === "object" ? (input as Record<string, unknown>) : {};
  return Object.fromEntries(declared.filter((key) => given[key] !== undefined).map((key) => [key, given[key]]));
}

/**
 * Runs one tool through /api/mcp and returns its data. A tool-level problem (an invalid ZIP code) comes
 * back as the tool's own answer with its message; only a failed request returns `{ ok: false, error }`.
 * It does not throw, because a browser reports a thrown error to the agent without its message.
 */
export async function callSiteTool(fetchImpl: FetchLike, tool: SiteMcpTool, input: unknown, signal?: AbortSignal): Promise<unknown> {
  try {
    const result = await siteMcp(fetchImpl, "tools/call", { name: tool.name, arguments: declaredArguments(tool, input) }, signal);
    if (result.structuredContent && typeof result.structuredContent === "object") return result.structuredContent;
    return { ok: false, error: "YPN USA returned no answer. Please try again." };
  } catch (error) {
    if (signal?.aborted) throw error;
    return { ok: false, error: "YPN USA could not answer right now. Please try again shortly." };
  }
}

/** The page-side definition of one MCP tool. Every tool on the list only reads public information. */
export function toWebMcpTool(fetchImpl: FetchLike, tool: SiteMcpTool): WebMcpTool {
  // JSON Schema's "$schema" key is dropped: it names the dialect, which the draft does not ask for.
  const inputSchema = Object.fromEntries(Object.entries(tool.inputSchema ?? { type: "object", properties: {} }).filter(([key]) => key !== "$schema"));
  return {
    name: tool.name,
    ...(tool.title ? { title: tool.title } : {}),
    description: tool.description ?? "",
    inputSchema,
    annotations: { readOnlyHint: true },
    execute: (input, options) => callSiteTool(fetchImpl, tool, input, options?.signal),
  };
}

/**
 * Registers the tools and returns how many the browser accepted. Aborting `signal` removes them and
 * stops anything still in flight. Never throws: a page works the same with or without these.
 */
export async function registerSiteTools(context: WebMcpModelContext, fetchImpl: FetchLike, signal: AbortSignal): Promise<number> {
  let tools: SiteMcpTool[];
  try {
    tools = await listSiteTools(fetchImpl, signal);
  } catch {
    return 0;
  }
  if (signal.aborted) return 0;
  const outcomes = await Promise.all(
    tools.map(async (tool) => {
      try {
        await context.registerTool(toWebMcpTool(fetchImpl, tool), { signal });
        return true;
      } catch {
        // Already registered, the page is not allowed to use the feature, or the signal was aborted.
        return false;
      }
    }),
  );
  return outcomes.filter(Boolean).length;
}
