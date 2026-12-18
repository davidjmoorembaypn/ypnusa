import { readAudit, type AuditEntry } from "./auditLogger";
import { auditLogPath } from "./paths";

export interface TelemetrySummary {
  requestCount: number;
  totalSpendUsd: number;
  promptTokens: number;
  completionTokens: number;
  hitl: { pending: number; approved: number; rejected: number; expired: number; approvalRate: number | null };
  feedback: { up: number; down: number; negativeRate: number | null };
  p95LatencyMs: number | null;
}

export function percentile(values: number[], p: number): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.min(sorted.length - 1, Math.ceil((p / 100) * sorted.length) - 1)];
}

export function summarize(entries: readonly AuditEntry[]): TelemetrySummary {
  const count = (status: AuditEntry["hitlStatus"]) => entries.filter((entry) => entry.hitlStatus === status).length;
  const approved = count("approved");
  const rejected = count("rejected");
  const up = entries.filter((entry) => entry.feedback === "up").length;
  const down = entries.filter((entry) => entry.feedback === "down").length;
  return {
    requestCount: entries.length,
    totalSpendUsd: Math.round(entries.reduce((sum, entry) => sum + entry.estimatedCostUsd, 0) * 1e6) / 1e6,
    promptTokens: entries.reduce((sum, entry) => sum + entry.promptTokens, 0),
    completionTokens: entries.reduce((sum, entry) => sum + entry.completionTokens, 0),
    hitl: {
      pending: count("pending"),
      approved,
      rejected,
      expired: count("expired"),
      approvalRate: approved + rejected > 0 ? approved / (approved + rejected) : null,
    },
    feedback: { up, down, negativeRate: up + down > 0 ? down / (up + down) : null },
    p95LatencyMs: percentile(
      entries.map((entry) => entry.latencyMs),
      95,
    ),
  };
}

/** Spend, volume, approval outcomes and thumbs-down rate, optionally for entries on or after `since`. */
export async function getTelemetrySummary(options: { since?: Date; file?: string } = {}): Promise<TelemetrySummary> {
  const entries = await readAudit(options.file ?? auditLogPath());
  const since = options.since?.toISOString();
  return summarize(since ? entries.filter((entry) => entry.timestamp >= since) : entries);
}
