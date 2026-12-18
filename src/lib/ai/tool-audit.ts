/**
 * One line per tool the production chat runs (src/lib/ai/chat-agent.ts), in
 * cerebro-tool-audit.jsonl beside the governed pipeline's cerebro-audit.jsonl. It answers "what
 * did Cerebro do, for whom, and did it work" after the fact.
 *
 * Kept on purpose: the tool, the chat session and mode, the signed-in user when there is one,
 * whether it ran, why not, and how long it took. Arguments are stored as a hash and a list of
 * argument names only, never their values, since they hold borrower names, emails and phones.
 *
 * A separate file from cerebro-audit.jsonl: that one is counted for the governed pipeline's daily
 * turn cap (auditLogger.turnsToday), which these lines must not inflate.
 */
import { createHash, randomUUID } from "node:crypto";
import path from "node:path";
import { appendJsonl, readJsonl } from "@/lib/storage/atomicJson";
import { cerebroLogDir } from "@/lib/cerebro/paths";
import type { AssistantMode } from "@/lib/types";
import type { ReplyRule } from "./reply-guard";

export type ToolAuditOutcome = "ran" | "invalid_arguments" | "not_available" | "failed" | "unknown_tool";

export interface ToolAuditEntry {
  id: string;
  timestamp: string;
  kind: "tool";
  sessionId: string;
  mode: AssistantMode;
  /** Signed-in session subject for a loan officer's own Cerebro; absent on public and borrower chats. */
  userId?: string;
  tool: string;
  outcome: ToolAuditOutcome;
  argumentNames: string[];
  argumentsHash: string;
  durationMs: number;
  /** For invalid_arguments: what was wrong, with no argument values. */
  problems?: string[];
}

/** A reply the output check replaced (src/lib/ai/reply-guard.ts). The blocked text itself is not stored. */
export interface ReplyBlockEntry {
  id: string;
  timestamp: string;
  kind: "reply_blocked";
  sessionId: string;
  mode: AssistantMode;
  userId?: string;
  rules: ReplyRule[];
}

export type ChatAuditEntry = ToolAuditEntry | ReplyBlockEntry;

export function toolAuditLogPath(): string {
  return path.join(cerebroLogDir(), "cerebro-tool-audit.jsonl");
}

export function argumentsHash(input: unknown): string {
  return createHash("sha256").update(JSON.stringify(input ?? {})).digest("hex").slice(0, 16);
}

export function newChatAuditId(): string {
  return `taud_${randomUUID()}`;
}

/**
 * Writes one line. Never throws and never rejects: a full disk or a read-only folder must not
 * break a borrower's chat. Returns the write so a test can wait for it.
 */
export function recordChatAudit(entry: ChatAuditEntry, file: string = toolAuditLogPath()): Promise<void> {
  return appendJsonl(file, entry).catch((error) => {
    console.error("[tool-audit] could not write the audit line", error instanceof Error ? error.message : error);
  });
}

export function readChatAudit(file: string = toolAuditLogPath()): Promise<ChatAuditEntry[]> {
  return readJsonl<ChatAuditEntry>(file);
}
