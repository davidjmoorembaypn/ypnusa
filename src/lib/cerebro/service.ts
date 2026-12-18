import { DEFAULT_MODEL } from "@/lib/ai/anthropic-provider";
import type { SessionPayload } from "@/lib/session";
import { patchAudit } from "./auditLogger";
import { loadContextConfig } from "./configLoader";
import { consumePendingAction, type GateFailure } from "./hitlGate";
import { ProviderModel } from "./liveModel";
import { runCerebroTurn, type TurnDeps } from "./orchestrator";
import { NOT_CONNECTED_REPLY, productionAdapters, productionDirectory } from "./productionAdapters";
import { resolveCerebroSession, type AccountDirectory } from "./sessionContext";
import { runWriteTool, type CerebroAdapters } from "./tools";
import type { TurnResult } from "./types";

/** The governed pipeline as the API routes use it. Tests pass their own adapters and directory. */

export interface ServiceDeps {
  adapters?: CerebroAdapters;
  directory?: AccountDirectory;
  turn?: Partial<TurnDeps>;
  now?: number;
  auditFile?: string;
  pendingFile?: string;
}

/** The governed chat endpoints answer only when this is set. Off by default, so shipping the code changes nothing for users. */
export function governedCerebroEnabled(): boolean {
  return process.env.CEREBRO_ADLC_ENABLED?.trim().toLowerCase() === "true";
}

export function runGovernedTurn(session: SessionPayload | null, message: unknown, deps: ServiceDeps = {}): Promise<TurnResult> {
  const context = resolveCerebroSession(session, deps.directory ?? productionDirectory);
  return runCerebroTurn(context, message, {
    model: new ProviderModel(process.env.ANTHROPIC_MODEL?.trim() || DEFAULT_MODEL),
    adapters: deps.adapters ?? productionAdapters,
    auditFile: deps.auditFile,
    pendingFile: deps.pendingFile,
    ...deps.turn,
  });
}

export type DecisionResult =
  | { ok: true; httpStatus: 200; decision: "approved" | "rejected"; executed: boolean; message: string }
  | { ok: false; httpStatus: number; code: string; message: string };

const GATE_FAILURES: Record<GateFailure, { http: number; code: string; message: string }> = {
  not_found: { http: 404, code: "ACTION_NOT_FOUND", message: "That approval request was not found." },
  bad_signature: { http: 403, code: "BAD_SIGNATURE", message: "That approval request could not be verified. Nothing was done." },
  tampered: { http: 403, code: "TAMPERED", message: "That approval request was changed after it was made. Nothing was done." },
  wrong_user: { http: 403, code: "WRONG_USER", message: "That approval request belongs to a different account." },
  expired: { http: 410, code: "EXPIRED", message: "That approval request expired after five minutes. Ask Cerebro again." },
  already_used: { http: 409, code: "ALREADY_USED", message: "That approval request was already used." },
};

/** Approve or cancel a pending action. The action runs at most once, and only what was signed runs. */
export async function decidePendingAction(
  session: SessionPayload | null,
  input: { actionId: unknown; signature: unknown; decision: unknown },
  deps: ServiceDeps = {},
): Promise<DecisionResult> {
  if (!session?.sub) return { ok: false, httpStatus: 401, code: "UNAUTHENTICATED", message: "Sign in to approve this." };
  if (typeof input.actionId !== "string" || typeof input.signature !== "string" || (input.decision !== "approve" && input.decision !== "reject")) {
    return { ok: false, httpStatus: 400, code: "INVALID_BODY", message: "actionId, signature and decision (approve or reject) are required." };
  }
  const consumed = await consumePendingAction({
    actionId: input.actionId,
    signature: input.signature,
    sessionUserId: session.sub,
    decision: input.decision,
    now: deps.now,
    file: deps.pendingFile,
  });
  if (!consumed.ok) {
    if (consumed.reason === "expired" && consumed.action?.auditId) await patchAudit(consumed.action.auditId, session.sub, { hitlStatus: "expired" }, deps.auditFile);
    const failure = GATE_FAILURES[consumed.reason];
    return { ok: false, httpStatus: failure.http, code: failure.code, message: failure.message };
  }
  const action = consumed.action;
  if (input.decision === "reject") {
    if (action.auditId) await patchAudit(action.auditId, session.sub, { hitlStatus: "rejected" }, deps.auditFile);
    return { ok: true, httpStatus: 200, decision: "rejected", executed: false, message: "Cancelled. Nothing was changed." };
  }

  // The plan and the pause switch are checked again now: either may have changed in the five minutes since the card was shown.
  const viewer = resolveCerebroSession(session, deps.directory ?? productionDirectory);
  const context = deps.turn?.context ?? loadContextConfig();
  const policy = context.toolRegistry[action.toolName];
  let executed = false;
  let message: string;
  if (!viewer || !policy || (policy.requiredTier === "paid" && !viewer.paid)) {
    message = "Approved, but your plan no longer allows this action. Nothing was changed.";
  } else if (context.killSwitch.enabled || context.killSwitch.pauseWriteToolsOnly) {
    message = "Approved, but actions are paused for maintenance. Nothing was changed.";
  } else {
    const outcome = await runWriteTool(action.toolName, action.payload, viewer, deps.adapters ?? productionAdapters);
    executed = outcome.ok;
    message = outcome.ok ? `Done. ${outcome.detail}` : (NOT_CONNECTED_REPLY[action.toolName] ?? "Approved, but the action could not be completed. Nothing was changed.");
    if (!outcome.ok && outcome.detail !== "not_enabled") message = `Approved, but it did not complete: ${outcome.detail}`;
  }
  if (action.auditId) await patchAudit(action.auditId, session.sub, { hitlStatus: "approved", toolsExecuted: executed ? [action.toolName] : [] }, deps.auditFile);
  return { ok: true, httpStatus: 200, decision: "approved", executed, message };
}

export async function recordFeedback(session: SessionPayload | null, input: { auditId: unknown; feedback: unknown }, deps: ServiceDeps = {}): Promise<{ ok: boolean; httpStatus: number; code?: string }> {
  if (!session?.sub) return { ok: false, httpStatus: 401, code: "UNAUTHENTICATED" };
  if (typeof input.auditId !== "string" || !/^aud_[0-9a-f-]{36}$/.test(input.auditId) || (input.feedback !== "up" && input.feedback !== "down" && input.feedback !== null)) {
    return { ok: false, httpStatus: 400, code: "INVALID_BODY" };
  }
  // Scoped to the signed-in user: nobody can rate, or probe for, another account's entry.
  const found = await patchAudit(input.auditId, session.sub, { feedback: input.feedback }, deps.auditFile);
  return found ? { ok: true, httpStatus: 200 } : { ok: false, httpStatus: 404, code: "NOT_FOUND" };
}
