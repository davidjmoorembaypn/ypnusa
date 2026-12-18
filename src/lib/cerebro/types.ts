/** Shared types for Cerebro's governed pipeline (config, tools, approvals, audit). */

export type CerebroTier = "free" | "tier_99" | "tier_199" | "tier_299";
export const CEREBRO_TIERS: readonly CerebroTier[] = ["free", "tier_99", "tier_199", "tier_299"];

export type ToolMode = "auto" | "hitl_required";

export interface ToolPolicy {
  mode: ToolMode;
  requiredTier: "free" | "paid";
  maxCallsPerTurn: number;
}

export interface CerebroContextConfig {
  configVersion: string;
  killSwitch: { enabled: boolean; pauseWriteToolsOnly: boolean; fallbackMessage: string };
  systemPrompt: string;
  toolRegistry: Record<string, ToolPolicy>;
}

export interface TierLimits {
  monthlyPriceUsd: number;
  dailyMessageCap: number;
  maxInputTokens: number;
  maxOutputTokens: number;
  maxToolStepsPerTurn: number;
  maxLockedZips: number;
  allowedModels: string[];
}

export interface TierLimitsConfig {
  configVersion: string;
  /** The app's stored plan ids (src/lib/pricing.ts) mapped to the four Cerebro tiers. */
  pricingTierMap: Record<string, CerebroTier>;
  tiers: Record<CerebroTier, TierLimits>;
}

/** Who is asking. Built only from the verified server session; see sessionContext.ts. */
export interface CerebroSessionContext {
  userId: string;
  email: string;
  tier: CerebroTier;
  paid: boolean;
  nmlsId: string | null;
  ownedZipCodes: string[];
}

export interface ToolCall {
  name: string;
  args: Record<string, unknown>;
}

export interface Citation {
  /** Short pill label, such as "Guideline Lookup". */
  label: string;
  source: string;
  snippet: string;
}

export interface TraceStep {
  tool: string;
  outcome: "executed" | "hitl_pending" | "blocked";
  reason?: string;
  ms: number;
}

export type HitlStatus = "none" | "pending" | "approved" | "rejected" | "expired";

export interface PendingActionView {
  actionId: string;
  toolName: string;
  summary: string;
  params: Array<{ label: string; value: string }>;
  expiresAt: string;
  signature: string;
}

export interface QuotaView {
  tier: CerebroTier;
  dailyCap: number;
  usedToday: number;
  remainingToday: number;
}

export type TurnStatus = "ok" | "hitl_pending" | "blocked" | "maintenance";

export interface TurnResult {
  status: TurnStatus;
  httpStatus: number;
  code?: string;
  reply: string;
  auditId: string | null;
  citations: Citation[];
  trace: TraceStep[];
  quota?: QuotaView;
  hitl?: PendingActionView;
  usage: { promptTokens: number; completionTokens: number; estimatedCostUsd: number };
}
