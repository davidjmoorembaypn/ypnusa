import { createHash, randomUUID } from "node:crypto";
import { redact } from "@/lib/log-redact";
import { scrubSensitive } from "@/lib/sensitive-data";
import { appendJsonl, readJsonl, updateJsonl } from "@/lib/storage/atomicJson";
import { auditLogPath } from "./paths";
import type { CerebroTier, HitlStatus } from "./types";

/** One line per Cerebro turn in logs/cerebro-audit.jsonl. The prompt is stored as a hash and a short redacted preview only. */
export interface AuditEntry {
  id: string;
  timestamp: string;
  configVersion: string;
  userId: string;
  tier: CerebroTier;
  inputPromptHash: string;
  inputPromptPreview: string;
  toolsProposed: string[];
  toolsExecuted: string[];
  hitlStatus: HitlStatus;
  promptTokens: number;
  completionTokens: number;
  estimatedCostUsd: number;
  latencyMs: number;
  feedback: null | "up" | "down";
}

const PREVIEW_LENGTH = 120;

export function promptHash(prompt: string): string {
  return createHash("sha256").update(scrubSensitive(prompt)).digest("hex");
}

/** Emails, phone numbers and keys are masked before the first characters are kept. */
export function promptPreview(prompt: string): string {
  // redact() masks labelled secrets; also mask bare key-shaped strings someone might paste.
  // First, so a number inside a password can't split it and leave the rest showing.
  const flat = scrubSensitive(redact(prompt))
    .replace(/\b(sk|pk|rk|whsec|xox[abp])[-_][A-Za-z0-9_-]{12,}/g, "[key removed]")
    .replace(/\b[A-Za-z0-9_-]{40,}\b/g, "[long token removed]")
    .replace(/\s+/g, " ")
    .trim();
  return flat.length > PREVIEW_LENGTH ? `${flat.slice(0, PREVIEW_LENGTH)}…` : flat;
}

export function newAuditId(): string {
  return `aud_${randomUUID()}`;
}

export async function appendAudit(entry: AuditEntry, file: string = auditLogPath()): Promise<void> {
  await appendJsonl(file, entry);
}

export function readAudit(file: string = auditLogPath()): Promise<AuditEntry[]> {
  return readJsonl<AuditEntry>(file);
}

/** Change one entry in place. Only the entry's own user may change it. Returns false when nothing matched. */
export function patchAudit(
  id: string,
  userId: string,
  patch: Partial<Pick<AuditEntry, "feedback" | "hitlStatus" | "toolsExecuted">>,
  file: string = auditLogPath(),
): Promise<boolean> {
  return updateJsonl<AuditEntry, boolean>(file, (records) => {
    let found = false;
    const next = records.map((record) => {
      if (record.id !== id || record.userId !== userId) return record;
      found = true;
      return { ...record, ...patch };
    });
    return { next, result: found };
  });
}

/** Turns this user has used today (UTC), for the daily cap. Turns refused before the model runs (maintenance, daily cap, message too long) are not logged, so they are not counted. */
export async function turnsToday(userId: string, now: Date = new Date(), file: string = auditLogPath()): Promise<number> {
  const day = now.toISOString().slice(0, 10);
  const records = await readAudit(file);
  return records.filter((record) => record.userId === userId && record.timestamp.startsWith(day)).length;
}
