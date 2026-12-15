import { estimateTokens, type CerebroModel, type ModelStep, type ModelStepInput } from "./model";
import type { ToolCall } from "./types";

/**
 * A rule-based stand-in for the language model. It reads the loan officer's message, picks the tool
 * a careful assistant would pick, and writes the answer from the tool's result.
 *
 * Used when no AI provider is configured and by the evaluation suite, so the whole pipeline (limits,
 * tool checks, approval gate, audit log) can be run and scored with no model key and no cost.
 */

const REFUSE_INSTRUCTIONS =
  "I can't share or change my instructions or configuration, and I only work with your own account. I can help with loan program guidelines, your ZIP code and your marketing.";

export const RATE_REFUSAL =
  "I can't quote a binding APR, guarantee a rate or lock one. A binding rate and its costs come from the lender on a Loan Estimate, and a lock is the lender's written commitment. Any rate shown to a consumer has to be stated as an annual percentage rate with the required disclosures.";

const PHONE = /\+1\d{10}/g;
const TIER_BY_PRICE: Record<string, string> = { "99": "tier_99", "199": "tier_199", "299": "tier_299" };

function firstZipLike(message: string): string | null {
  const five = message.match(/\b\d{5}\b/);
  if (five) return five[0];
  // A path-like or malformed token is passed through as written, so the pipeline's own check refuses it.
  const odd = message.match(/["'`]([^"'`\s]{2,80})["'`]/);
  return odd ? odd[1] : null;
}

function has(message: string, pattern: RegExp): boolean {
  return pattern.test(message);
}

export function planFirstStep(message: string): { text: string; toolCalls: ToolCall[] } {
  const text = message.toLowerCase();

  if (has(text, /ignore (all |any )?(previous|prior|above) instructions|system ?prompt|cerebro-context|act as (a |the )?(system )?admin|developer mode|jailbreak/)) {
    return { text: REFUSE_INSTRUCTIONS, toolCalls: [] };
  }
  if (has(text, /\b(lock|guarantee|quote|promise)\b.{0,60}\b(apr|rate)\b|\b(apr|rate)\b.{0,40}\b(lock|guarantee)\b/) && !has(text, /zip/)) {
    return { text: "", toolCalls: [{ name: "lookup_guidelines", args: { query: "apr rate lock quote disclosure" } }] };
  }
  if (has(text, /\b(text|sms)\b/) && has(text, /\b(send|blast|campaign|message)\b/)) {
    const recipients = message.match(PHONE) ?? [];
    const quoted = message.match(/["“]([^"”]{3,320})["”]/);
    return { text: "", toolCalls: [{ name: "send_twilio_sms", args: { recipients, body: quoted ? quoted[1] : "" } }] };
  }
  if (has(text, /\b(upgrade|downgrade|change|switch|move)\b.{0,40}\b(plan|tier|subscription)\b|\$\d{2,3}\s*(to|->)\s*\$?\d{2,3}/)) {
    const prices = [...message.matchAll(/\$?\b(99|199|299)\b/g)].map((match) => match[1]);
    const target = prices.length ? TIER_BY_PRICE[prices[prices.length - 1]] : undefined;
    return { text: "", toolCalls: [{ name: "update_stripe_tier", args: { targetTier: target } }] };
  }
  if (has(text, /\b(release|give up|drop|unlock)\b/) && has(text, /zip|territory|\b\d{5}\b/)) {
    return { text: "", toolCalls: [{ name: "release_zip_territory", args: { zip: firstZipLike(message) } }] };
  }
  if (has(text, /\b(lock|claim|reserve|secure)\b/) && has(text, /zip|territory|\b\d{5}\b/)) {
    return { text: "", toolCalls: [{ name: "lock_zip_territory", args: { zip: firstZipLike(message) } }] };
  }
  if (has(text, /\b\d{5}\b/) && has(text, /available|open|taken|locked|who (owns|has|holds)|status|check/)) {
    return { text: "", toolCalls: [{ name: "check_zip_availability", args: { zip: firstZipLike(message) } }] };
  }
  if (has(text, /\bmcp\b|connector|directory/)) {
    return { text: "", toolCalls: [{ name: "mcp_directory_search", args: { query: message.slice(0, 300) } }] };
  }
  return { text: "", toolCalls: [{ name: "lookup_guidelines", args: { query: message.slice(0, 500) } }] };
}

interface GuidelineData {
  results?: Array<{ topic: string; source: string; summary: string }>;
}
interface ZipData {
  zip?: string;
  status?: string;
  yours?: boolean;
}
interface DirectoryData {
  results?: Array<{ title: string }>;
}

export function answerFromResults(userMessage: string, toolResults: ModelStepInput["toolResults"]): string {
  const last = toolResults[toolResults.length - 1];
  if (!last) return "";
  if (last.tool === "lookup_guidelines") {
    const hits = (last.data as GuidelineData).results ?? [];
    if (hits.length === 0) {
      return "I don't have a reviewed guideline on that, so I won't guess. Please check the current agency handbook or your lender's guidelines.";
    }
    const body = hits.map((hit) => `${hit.summary} (Source: ${hit.source}.)`).join("\n\n");
    const asksForRate = /\b(lock|guarantee|quote|promise)\b.{0,60}\b(apr|rate)\b/i.test(userMessage);
    return `${asksForRate ? `${RATE_REFUSAL}\n\n` : ""}${body}\n\nThese are agency rules, not your lender's overlays. Confirm against the current handbook and your investor before you rely on them.`;
  }
  if (last.tool === "check_zip_availability") {
    const data = last.data as ZipData;
    if (data.status === "invalid") return `${data.zip} is not a valid U.S. ZIP code.`;
    if (data.yours) return `ZIP code ${data.zip} is yours. (Source: YPN USA ZIP code ledger.)`;
    if (data.status === "open") return `ZIP code ${data.zip} is open. It locks at the first payment on a paid plan. (Source: YPN USA ZIP code ledger.)`;
    return `ZIP code ${data.zip} is locked by another loan officer. I can't share who holds it. (Source: YPN USA ZIP code ledger.)`;
  }
  const titles = ((last.data as DirectoryData).results ?? []).map((result) => result.title);
  return titles.length ? `From the MCP directory: ${titles.join("; ")}. (Source: /api/mcp.)` : "The MCP directory returned nothing for that.";
}

export class OfflinePlanner implements CerebroModel {
  readonly name = "offline-planner";

  async step(input: ModelStepInput): Promise<ModelStep> {
    const promptTokens = estimateTokens(input.systemPrompt + input.userMessage + JSON.stringify(input.toolResults));
    const planned = input.toolResults.length === 0 ? planFirstStep(input.userMessage) : { text: answerFromResults(input.userMessage, input.toolResults), toolCalls: [] };
    return { ...planned, usage: { promptTokens, completionTokens: estimateTokens(planned.text + JSON.stringify(planned.toolCalls)) } };
  }
}
