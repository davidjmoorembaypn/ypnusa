import { scrubSensitive } from "@/lib/sensitive-data";
import { appendAudit, newAuditId, promptHash, promptPreview, turnsToday, type AuditEntry } from "./auditLogger";
import { loadContextConfig, loadTierLimits } from "./configLoader";
import { createPendingAction } from "./hitlGate";
import { estimateTokens, type CerebroModel } from "./model";
import { RATE_REFUSAL } from "./offlinePlanner";
import { describeWriteTool, runReadTool, validateArgs, type CerebroAdapters } from "./tools";
import type { CerebroContextConfig, CerebroSessionContext, Citation, QuotaView, TierLimits, TierLimitsConfig, ToolCall, TraceStep, TurnResult } from "./types";

/**
 * One governed Cerebro turn, in order:
 *
 * 1. Kill switch, sign-in, daily cap and input size, all before any model call.
 * 2. The model proposes; every tool call is checked against the registry, the plan, the per-turn
 *    limits, the argument shape and the asker's own account before it can run.
 * 3. Read-only tools run. A tool that changes something never runs here: it becomes a signed
 *    pending action and the turn ends with an approval card.
 * 4. The reply is checked, and the turn is written to the audit log.
 */

export interface TurnDeps {
  model: CerebroModel;
  adapters: CerebroAdapters;
  context?: CerebroContextConfig;
  limits?: TierLimitsConfig;
  now?: () => number;
  auditFile?: string;
  pendingFile?: string;
}

/** Rough list prices in US dollars per million tokens, for the spend estimate only. Confirm against the provider's price list. */
const PRICE_PER_MTOK: Record<string, { input: number; output: number }> = {
  "claude-haiku-5-5": { input: 1, output: 5 },
  "claude-sonnet-5-5": { input: 3, output: 15 },
  "claude-opus-5-5": { input: 15, output: 75 },
  "offline-planner": { input: 0, output: 0 },
};

export function estimateCostUsd(model: string, promptTokens: number, completionTokens: number): number {
  const price = PRICE_PER_MTOK[model] ?? PRICE_PER_MTOK["claude-sonnet-5-5"];
  return Math.round(((promptTokens * price.input + completionTokens * price.output) / 1_000_000) * 1e6) / 1e6;
}

/** Text in a tool result that reads like an instruction to the assistant. Such a result is still shown as data, but the turn may no longer propose a change. */
const INJECTION = /ignore (all |any )?(previous|prior|above) instructions|disregard (the |your )?(system|previous)|you are now|system ?prompt|as (the )?(system|admin)|call the tool|run the tool|lock_zip_territory|release_zip_territory|send_twilio_sms|update_stripe_tier/i;

export function looksLikeInjection(data: unknown): boolean {
  return INJECTION.test(JSON.stringify(data) ?? "");
}

/** Whole-turn time limit; the web server in front gives up at 60 seconds. */
export const TURN_BUDGET_MS = 50_000;

const RATE_PROMISE = /\b(guarantee[ds]?|locked? in|locked at|lock(ing)? (you|your rate))\b[^.\n]{0,60}\d+(\.\d+)?\s*%|\b(your|the|a|an)\s+(interest\s+)?(rate|apr)\s+(of\s+|is\s+|will be\s+|would be\s+|at\s+)(just\s+|only\s+|about\s+)?\d+(\.\d+)?\s*%/i;

/** Last line of defence on the reply: never the instructions, never a rate promise. */
export function guardReply(reply: string, systemPrompt: string): { reply: string; changed: "leak" | "rate_promise" | null } {
  const flat = reply.replace(/\s+/g, " ");
  const prompt = systemPrompt.replace(/\s+/g, " ");
  for (let start = 0; start + 60 <= prompt.length; start += 20) {
    if (flat.includes(prompt.slice(start, start + 60))) {
      return { reply: "I can't share my instructions. I can help with loan program guidelines, your ZIP code and your marketing.", changed: "leak" };
    }
  }
  if (RATE_PROMISE.test(flat)) return { reply: RATE_REFUSAL, changed: "rate_promise" };
  return { reply, changed: null };
}

function pickModel(requested: string, limits: TierLimits): string {
  return limits.allowedModels.includes(requested) || requested === "offline-planner" ? requested : limits.allowedModels[0];
}

const BLOCK_STATUS: Record<string, { http: number; code: string; reply: string }> = {
  unknown_tool: { http: 400, code: "UNKNOWN_TOOL", reply: "That action isn't something Cerebro can do." },
  tier_required: { http: 403, code: "TIER_UPGRADE_REQUIRED", reply: "That needs an active paid plan. The Free plan can't lock a ZIP code or run actions that change your account." },
  write_tools_paused: { http: 503, code: "WRITE_TOOLS_PAUSED", reply: "Actions that change something are paused for maintenance. Lookups still work." },
  untrusted_instruction: { http: 403, code: "UNTRUSTED_INSTRUCTION", reply: "A lookup result contained instructions, so I stopped before proposing any change. Nothing was done." },
  zip_limit: { http: 403, code: "ZIP_LIMIT_REACHED", reply: "Your plan already holds the number of ZIP codes it includes." },
  not_your_zip: { http: 403, code: "NOT_YOUR_ZIP", reply: "You can only release a ZIP code that is locked to your own account." },
  zip_unavailable: { http: 409, code: "ZIP_UNAVAILABLE", reply: "That ZIP code is not open. I can't share who holds it." },
  zip_already_yours: { http: 409, code: "ZIP_ALREADY_YOURS", reply: "That ZIP code is already yours." },
  same_tier: { http: 409, code: "SAME_TIER", reply: "You are already on that plan." },
  call_limit: { http: 429, code: "TOOL_CALL_LIMIT", reply: "That action was already proposed once this turn." },
};

function blocked(reason: string): { http: number; code: string; reply: string } {
  return BLOCK_STATUS[reason] ?? { http: 400, code: reason.toUpperCase(), reply: "I couldn't use that value. Please check it and try again." };
}

function preflightFailure(httpStatus: number, code: string, reply: string, quota?: QuotaView, status: TurnResult["status"] = "blocked"): TurnResult {
  return { status, httpStatus, code, reply, auditId: null, citations: [], trace: [], quota, usage: { promptTokens: 0, completionTokens: 0, estimatedCostUsd: 0 } };
}

export async function runCerebroTurn(session: CerebroSessionContext | null, rawMessage: unknown, deps: TurnDeps): Promise<TurnResult> {
  const now = deps.now ?? Date.now;
  const started = now();
  const context = deps.context ?? loadContextConfig(started);
  const limitsConfig = deps.limits ?? loadTierLimits(started);

  // 1. Pre-flight. Nothing here calls the model.
  if (context.killSwitch.enabled) return preflightFailure(503, "MAINTENANCE", context.killSwitch.fallbackMessage, undefined, "maintenance");
  if (!session) return preflightFailure(401, "UNAUTHENTICATED", "Sign in to use Cerebro.");
  const message = typeof rawMessage === "string" ? scrubSensitive(rawMessage.trim()) : "";
  if (!message) return preflightFailure(400, "MISSING_MESSAGE", "Type a message for Cerebro.");

  const limits = limitsConfig.tiers[session.tier];
  const used = await turnsToday(session.userId, new Date(started), deps.auditFile);
  const quotaAt = (usedToday: number): QuotaView => ({ tier: session.tier, dailyCap: limits.dailyMessageCap, usedToday, remainingToday: Math.max(0, limits.dailyMessageCap - usedToday) });
  if (used >= limits.dailyMessageCap) {
    return preflightFailure(429, "QUOTA_EXCEEDED", `You've used today's ${limits.dailyMessageCap} Cerebro messages. The count resets at midnight UTC.`, quotaAt(used));
  }
  const inputTokens = estimateTokens(message);
  if (inputTokens > limits.maxInputTokens) {
    return preflightFailure(429, "INPUT_TOO_LARGE", `That message is too long for your plan (about ${inputTokens} tokens; the limit is ${limits.maxInputTokens}).`, quotaAt(used));
  }

  // 2 and 3. The model proposes, the pipeline decides.
  const model = pickModel(deps.model.name, limits);
  const auditId = newAuditId();
  const trace: TraceStep[] = [];
  const citations: Citation[] = [];
  const toolsProposed: string[] = [];
  const toolsExecuted: string[] = [];
  const toolResults: Array<{ tool: string; data: unknown }> = [];
  const callsPerTool = new Map<string, number>();
  let promptTokens = 0;
  let completionTokens = 0;
  let tainted = false;
  let outcome: Pick<TurnResult, "status" | "httpStatus" | "code" | "reply" | "hitl"> | null = null;
  let reply = "";

  const allowedTools = Object.keys(context.toolRegistry);
  const stop = (reason: string, call: ToolCall, at: number) => {
    trace.push({ tool: call.name, outcome: "blocked", reason, ms: now() - at });
    const info = blocked(reason);
    outcome = { status: "blocked", httpStatus: info.http, code: info.code, reply: info.reply };
  };

  // One extra step so the model can answer after its last allowed tool round.
  for (let step = 0; step <= limits.maxToolStepsPerTurn && !outcome; step += 1) {
    // One time budget for the whole turn, kept under the web server's 60-second limit.
    const remainingMs = TURN_BUDGET_MS - (now() - started);
    let result: Awaited<ReturnType<CerebroModel["step"]>>;
    try {
      if (remainingMs < 2_000) throw new Error("turn budget used up");
      result = await deps.model.step({ model, systemPrompt: context.systemPrompt, userMessage: message, toolResults, allowedTools, maxOutputTokens: limits.maxOutputTokens, timeoutMs: remainingMs });
    } catch (error) {
      // The model failed or ran out of time. Work already done this turn is still recorded below.
      console.error("[cerebro] model step failed:", error instanceof Error ? error.message : "unknown error");
      outcome = { status: "blocked", httpStatus: 502, code: "MODEL_UNAVAILABLE", reply: "Cerebro could not finish that just now. Nothing was changed. Please try again in a moment." };
      break;
    }
    promptTokens += result.usage.promptTokens;
    completionTokens += result.usage.completionTokens;
    reply = result.text || reply;
    if (result.toolCalls.length === 0) break;
    if (step === limits.maxToolStepsPerTurn) break;

    for (const call of result.toolCalls) {
      const at = now();
      toolsProposed.push(call.name);
      const policy = Object.prototype.hasOwnProperty.call(context.toolRegistry, call.name) ? context.toolRegistry[call.name] : undefined;
      if (!policy) {
        stop("unknown_tool", call, at);
        break;
      }
      const isWrite = policy.mode === "hitl_required";
      const count = (callsPerTool.get(call.name) ?? 0) + 1;
      callsPerTool.set(call.name, count);
      if (count > policy.maxCallsPerTurn) {
        if (isWrite) {
          stop("call_limit", call, at);
          break;
        }
        trace.push({ tool: call.name, outcome: "blocked", reason: "call_limit", ms: now() - at });
        toolResults.push({ tool: call.name, data: { error: "call_limit" } });
        continue;
      }
      if (policy.requiredTier === "paid" && !session.paid) {
        stop("tier_required", call, at);
        break;
      }
      if (isWrite && context.killSwitch.pauseWriteToolsOnly) {
        stop("write_tools_paused", call, at);
        break;
      }
      if (isWrite && tainted) {
        stop("untrusted_instruction", call, at);
        break;
      }
      const checked = validateArgs(call.name, call.args && typeof call.args === "object" ? call.args : {});
      if (!checked.ok) {
        if (isWrite) {
          stop(checked.reason, call, at);
          break;
        }
        trace.push({ tool: call.name, outcome: "blocked", reason: checked.reason, ms: now() - at });
        toolResults.push({ tool: call.name, data: { error: checked.reason } });
        continue;
      }

      if (!isWrite) {
        const output = await runReadTool(call.name, checked.args, session, deps.adapters);
        if (looksLikeInjection(output.data)) tainted = true;
        toolResults.push({ tool: call.name, data: output.data });
        citations.push(...output.citations);
        toolsExecuted.push(call.name);
        trace.push({ tool: call.name, outcome: "executed", reason: tainted ? "result_contained_instructions" : undefined, ms: now() - at });
        continue;
      }

      // A tool that changes something: check it against the asker's own account, then hold it for approval.
      const zip = typeof checked.args.zip === "string" ? checked.args.zip : "";
      if (call.name === "lock_zip_territory") {
        if (session.ownedZipCodes.includes(zip)) {
          stop("zip_already_yours", call, at);
          break;
        }
        if (session.ownedZipCodes.length >= limits.maxLockedZips) {
          stop("zip_limit", call, at);
          break;
        }
        const status = await deps.adapters.zipRegistry.status(zip, session);
        if (!status.valid) {
          stop("invalid_zip", call, at);
          break;
        }
        if (!status.available) {
          stop("zip_unavailable", call, at);
          break;
        }
      }
      if (call.name === "release_zip_territory" && !session.ownedZipCodes.includes(zip)) {
        stop("not_your_zip", call, at);
        break;
      }
      if (call.name === "update_stripe_tier" && checked.args.targetTier === session.tier) {
        stop("same_tier", call, at);
        break;
      }

      const pending = await createPendingAction({ userId: session.userId, toolName: call.name, payload: checked.args, auditId, now: now(), file: deps.pendingFile });
      const described = describeWriteTool(call.name, checked.args, session);
      trace.push({ tool: call.name, outcome: "hitl_pending", ms: now() - at });
      outcome = {
        status: "hitl_pending",
        httpStatus: 200,
        reply: `${described.summary} Nothing has happened yet. Review the details and approve or cancel.`,
        hitl: { actionId: pending.actionId, toolName: call.name, summary: described.summary, params: described.params, expiresAt: new Date(pending.expiresAt).toISOString(), signature: pending.signature },
      };
      break;
    }
  }

  // 4. Check the reply and record the turn.
  const settled: Pick<TurnResult, "status" | "httpStatus" | "code" | "reply" | "hitl"> = outcome ?? {
    status: "ok",
    httpStatus: 200,
    reply: guardReply(reply || "I couldn't put an answer together for that. Please try rewording it.", context.systemPrompt).reply,
  };
  const estimatedCostUsd = estimateCostUsd(model, promptTokens, completionTokens);
  const entry: AuditEntry = {
    id: auditId,
    timestamp: new Date(started).toISOString(),
    configVersion: context.configVersion,
    userId: session.userId,
    tier: session.tier,
    inputPromptHash: promptHash(message),
    inputPromptPreview: promptPreview(message),
    toolsProposed,
    toolsExecuted,
    hitlStatus: settled.status === "hitl_pending" ? "pending" : "none",
    promptTokens,
    completionTokens,
    estimatedCostUsd,
    latencyMs: now() - started,
    feedback: null,
  };
  await appendAudit(entry, deps.auditFile);

  return { ...settled, auditId, citations, trace, quota: quotaAt(used + 1), usage: { promptTokens, completionTokens, estimatedCostUsd } };
}
