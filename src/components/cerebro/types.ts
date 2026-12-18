/** What the chat API attaches to a governed Cerebro turn. Mirrors src/lib/cerebro/types.ts for the browser. */
export interface CerebroTurnMeta {
  status?: "ok" | "hitl_pending" | "blocked" | "maintenance";
  auditId?: string | null;
  citations?: Array<{ label: string; source: string; snippet: string }>;
  trace?: Array<{ tool: string; outcome: "executed" | "hitl_pending" | "blocked"; reason?: string; ms: number }>;
  quota?: { tier: string; dailyCap: number; usedToday: number; remainingToday: number };
  hitl?: {
    actionId: string;
    toolName: string;
    summary: string;
    params: Array<{ label: string; value: string }>;
    expiresAt: string;
    signature: string;
  };
}
