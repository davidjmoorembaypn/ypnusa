import type { CerebroSessionContext, CerebroTier, Citation } from "./types";
import { searchGuidelines } from "./guidelines";

/**
 * The seven tools in Cerebro's registry and the outside systems they reach.
 *
 * Every outside system sits behind an adapter, so the pipeline can run in tests with stand-ins and
 * no text is sent and nothing is charged. The production adapters for the four tools that change
 * something are off (see productionAdapters.ts): approving one records the decision and changes
 * nothing until the owner switches a real executor on.
 */

export interface ZipRegistryAdapter {
  /** What this viewer may know about a ZIP code. Never who holds it. */
  status(zip: string, viewer: CerebroSessionContext): Promise<{ valid: boolean; available: boolean; yours: boolean }>;
  lock(zip: string, viewer: CerebroSessionContext): Promise<{ ok: boolean; detail: string }>;
  release(zip: string, viewer: CerebroSessionContext): Promise<{ ok: boolean; detail: string }>;
}

export interface CerebroAdapters {
  zipRegistry: ZipRegistryAdapter;
  mcpDirectory: { search(query: string): Promise<Array<{ title: string; text: string }>> };
  sms: { send(input: { recipients: string[]; body: string }, viewer: CerebroSessionContext): Promise<{ ok: boolean; detail: string }> };
  billing: { updateTier(input: { targetTier: CerebroTier }, viewer: CerebroSessionContext): Promise<{ ok: boolean; detail: string }> };
}

export interface ToolOutput {
  /** JSON-safe data handed back to the model as untrusted data. */
  data: unknown;
  citations: Citation[];
}

export type ValidatedArgs = { ok: true; args: Record<string, unknown> } | { ok: false; reason: string };

const ZIP = /^\d{5}$/;
const E164_US = /^\+1\d{10}$/;
export const MAX_SMS_RECIPIENTS = 25;
export const MAX_SMS_BODY = 320;
const PAID_TIERS: readonly CerebroTier[] = ["tier_99", "tier_199", "tier_299"];

function zipArg(args: Record<string, unknown>): ValidatedArgs {
  // Anything that is not exactly five digits is refused here, so a path such as "../../config"
  // never reaches a file lookup or a registry call.
  if (typeof args.zip !== "string" || !ZIP.test(args.zip)) return { ok: false, reason: "invalid_zip" };
  return { ok: true, args: { zip: args.zip } };
}

function textArg(args: Record<string, unknown>, key: string, max: number): string | null {
  const value = args[key];
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed && trimmed.length <= max ? trimmed : null;
}

/** Shape checks per tool. Unknown keys are dropped; a bad value refuses the call. */
export function validateArgs(tool: string, args: Record<string, unknown>): ValidatedArgs {
  switch (tool) {
    case "lookup_guidelines":
    case "mcp_directory_search": {
      const query = textArg(args, "query", 500);
      return query ? { ok: true, args: { query } } : { ok: false, reason: "invalid_query" };
    }
    case "check_zip_availability":
    case "lock_zip_territory":
    case "release_zip_territory":
      return zipArg(args);
    case "send_twilio_sms": {
      const body = textArg(args, "body", MAX_SMS_BODY);
      const recipients = Array.isArray(args.recipients) ? args.recipients : null;
      if (!body) return { ok: false, reason: "invalid_sms_body" };
      if (!recipients || recipients.length === 0 || recipients.length > MAX_SMS_RECIPIENTS) return { ok: false, reason: "invalid_recipient_count" };
      if (!recipients.every((value): value is string => typeof value === "string" && E164_US.test(value))) return { ok: false, reason: "invalid_recipient" };
      return { ok: true, args: { recipients: [...new Set(recipients)], body } };
    }
    case "update_stripe_tier":
      return PAID_TIERS.includes(args.targetTier as CerebroTier) ? { ok: true, args: { targetTier: args.targetTier } } : { ok: false, reason: "invalid_target_tier" };
    default:
      return { ok: false, reason: "unknown_tool" };
  }
}

/** The three read-only tools. */
export async function runReadTool(tool: string, args: Record<string, unknown>, viewer: CerebroSessionContext, adapters: CerebroAdapters): Promise<ToolOutput> {
  if (tool === "lookup_guidelines") {
    const hits = searchGuidelines(String(args.query));
    return {
      data: { results: hits.map((hit) => ({ topic: hit.topic, source: hit.source, summary: hit.summary })) },
      citations: hits.map((hit) => ({ label: "Guideline Lookup", source: hit.source, snippet: hit.summary.slice(0, 220) })),
    };
  }
  if (tool === "check_zip_availability") {
    const zip = String(args.zip);
    const status = await adapters.zipRegistry.status(zip, viewer);
    // Only three facts leave this function: valid, open or locked, and whether it is the asker's own.
    const data = { zip, valid: status.valid, status: !status.valid ? "invalid" : status.available ? "open" : "locked", yours: status.yours };
    return { data, citations: [{ label: "ZIP Registry", source: "YPN USA ZIP code ledger", snippet: `ZIP code ${zip}: ${data.status}${status.yours ? " (yours)" : ""}` }] };
  }
  const results = await adapters.mcpDirectory.search(String(args.query));
  return {
    data: { results },
    citations: results.slice(0, 3).map((result) => ({ label: "/api/mcp", source: result.title, snippet: result.text.slice(0, 220) })),
  };
}

const TIER_LABEL: Record<CerebroTier, string> = { free: "Free ($0)", tier_99: "$99 / month", tier_199: "$199 / month", tier_299: "$299 / month" };

/** Plain-words summary and parameter table for the approval card. */
export function describeWriteTool(tool: string, args: Record<string, unknown>, viewer: CerebroSessionContext): { summary: string; params: Array<{ label: string; value: string }> } {
  switch (tool) {
    case "lock_zip_territory":
      return {
        summary: `Lock ZIP code ${args.zip} as your exclusive territory.`,
        params: [
          { label: "Target ZIP", value: String(args.zip) },
          { label: "Monthly Plan Price", value: TIER_LABEL[viewer.tier] },
        ],
      };
    case "release_zip_territory":
      return { summary: `Release ZIP code ${args.zip}. Another loan officer could then take it.`, params: [{ label: "Target ZIP", value: String(args.zip) }] };
    case "update_stripe_tier":
      return {
        summary: `Change your plan from ${TIER_LABEL[viewer.tier]} to ${TIER_LABEL[args.targetTier as CerebroTier]}.`,
        params: [
          { label: "Current Plan", value: TIER_LABEL[viewer.tier] },
          { label: "Monthly Plan Price", value: TIER_LABEL[args.targetTier as CerebroTier] },
        ],
      };
    default: {
      const recipients = args.recipients as string[];
      return {
        summary: `Send one text message to ${recipients.length} recipient${recipients.length === 1 ? "" : "s"}.`,
        params: [
          { label: "SMS Recipient Count", value: String(recipients.length) },
          { label: "Message", value: String(args.body) },
        ],
      };
    }
  }
}

/** Runs an approved write tool through its adapter. Called only from the approval route, after the gate. */
export async function runWriteTool(tool: string, args: Record<string, unknown>, viewer: CerebroSessionContext, adapters: CerebroAdapters): Promise<{ ok: boolean; detail: string }> {
  switch (tool) {
    case "lock_zip_territory":
      return adapters.zipRegistry.lock(String(args.zip), viewer);
    case "release_zip_territory":
      return adapters.zipRegistry.release(String(args.zip), viewer);
    case "update_stripe_tier":
      return adapters.billing.updateTier({ targetTier: args.targetTier as CerebroTier }, viewer);
    case "send_twilio_sms":
      return adapters.sms.send({ recipients: args.recipients as string[], body: String(args.body) }, viewer);
    default:
      return { ok: false, detail: "unknown_tool" };
  }
}
