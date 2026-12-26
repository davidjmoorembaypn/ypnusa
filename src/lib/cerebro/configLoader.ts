import { readFileSync } from "node:fs";
import path from "node:path";
import bundledContext from "../../../config/cerebro/cerebro-context.json";
import bundledLimits from "../../../config/cerebro/tier-limits.json";
import { cerebroConfigDir } from "./paths";
import { CEREBRO_TIERS, type CerebroContextConfig, type CerebroTier, type TierLimits, type TierLimitsConfig, type ToolPolicy } from "./types";

/**
 * Cerebro's context (prompt, kill switch, tool registry) and per-tier limits, read from JSON files
 * so they can be changed on the server without a deploy.
 *
 * Each file is re-read at most every 5 seconds. A file that is missing, is not valid JSON or fails
 * the checks below is ignored and the last good version keeps being used, so a typo in a manual
 * edit cannot take Cerebro down or loosen a limit. The first "last good" is the copy compiled in.
 */

export const CONFIG_TTL_MS = 5_000;

export class ConfigError extends Error {}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function str(value: unknown, field: string): string {
  if (typeof value !== "string" || !value.trim()) throw new ConfigError(`${field} must be a non-empty string`);
  return value;
}

function bool(value: unknown, field: string): boolean {
  if (typeof value !== "boolean") throw new ConfigError(`${field} must be true or false`);
  return value;
}

function int(value: unknown, field: string, min: number): number {
  if (typeof value !== "number" || !Number.isInteger(value) || value < min) throw new ConfigError(`${field} must be a whole number of at least ${min}`);
  return value;
}

export function validateContextConfig(raw: unknown): CerebroContextConfig {
  if (!isRecord(raw)) throw new ConfigError("cerebro-context.json must be an object");
  const kill = raw.killSwitch;
  if (!isRecord(kill)) throw new ConfigError("killSwitch must be an object");
  if (!isRecord(raw.toolRegistry)) throw new ConfigError("toolRegistry must be an object");
  const toolRegistry: Record<string, ToolPolicy> = {};
  for (const [name, value] of Object.entries(raw.toolRegistry)) {
    if (!/^[a-z][a-z0-9_]{1,63}$/.test(name)) throw new ConfigError(`toolRegistry: "${name}" is not a valid tool name`);
    if (!isRecord(value)) throw new ConfigError(`toolRegistry.${name} must be an object`);
    if (value.mode !== "auto" && value.mode !== "hitl_required") throw new ConfigError(`toolRegistry.${name}.mode must be "auto" or "hitl_required"`);
    if (value.requiredTier !== "free" && value.requiredTier !== "paid") throw new ConfigError(`toolRegistry.${name}.requiredTier must be "free" or "paid"`);
    toolRegistry[name] = {
      mode: value.mode,
      requiredTier: value.requiredTier,
      maxCallsPerTurn: int(value.maxCallsPerTurn, `toolRegistry.${name}.maxCallsPerTurn`, 0),
    };
  }
  return {
    configVersion: str(raw.configVersion, "configVersion"),
    killSwitch: {
      enabled: bool(kill.enabled, "killSwitch.enabled"),
      pauseWriteToolsOnly: bool(kill.pauseWriteToolsOnly, "killSwitch.pauseWriteToolsOnly"),
      fallbackMessage: str(kill.fallbackMessage, "killSwitch.fallbackMessage"),
    },
    systemPrompt: str(raw.systemPrompt, "systemPrompt"),
    toolRegistry,
  };
}

function validateTier(raw: unknown, tier: CerebroTier): TierLimits {
  if (!isRecord(raw)) throw new ConfigError(`tiers.${tier} must be an object`);
  if (!Array.isArray(raw.allowedModels) || raw.allowedModels.length === 0 || raw.allowedModels.some((m) => typeof m !== "string" || !m)) {
    throw new ConfigError(`tiers.${tier}.allowedModels must list at least one model`);
  }
  const limits: TierLimits = {
    monthlyPriceUsd: int(raw.monthlyPriceUsd, `tiers.${tier}.monthlyPriceUsd`, 0),
    dailyMessageCap: int(raw.dailyMessageCap, `tiers.${tier}.dailyMessageCap`, 0),
    maxInputTokens: int(raw.maxInputTokens, `tiers.${tier}.maxInputTokens`, 1),
    maxOutputTokens: int(raw.maxOutputTokens, `tiers.${tier}.maxOutputTokens`, 1),
    maxToolStepsPerTurn: int(raw.maxToolStepsPerTurn, `tiers.${tier}.maxToolStepsPerTurn`, 0),
    maxLockedZips: int(raw.maxLockedZips, `tiers.${tier}.maxLockedZips`, 0),
    allowedModels: raw.allowedModels as string[],
  };
  // The Free plan never locks a ZIP code. A config edit cannot change that.
  if (tier === "free" && (limits.maxLockedZips !== 0 || limits.monthlyPriceUsd !== 0)) {
    throw new ConfigError("tiers.free must have maxLockedZips 0 and monthlyPriceUsd 0");
  }
  return limits;
}

const TIER_PRICES: Record<CerebroTier, number> = { free: 0, tier_99: 99, tier_199: 199, tier_299: 299 };

export function validateTierLimits(raw: unknown): TierLimitsConfig {
  if (!isRecord(raw)) throw new ConfigError("tier-limits.json must be an object");
  if (!isRecord(raw.tiers)) throw new ConfigError("tiers must be an object");
  const extra = Object.keys(raw.tiers).filter((key) => !(CEREBRO_TIERS as readonly string[]).includes(key));
  if (extra.length) throw new ConfigError(`tiers: unknown tier "${extra[0]}" (only free, tier_99, tier_199, tier_299)`);
  const tiers = {} as Record<CerebroTier, TierLimits>;
  for (const tier of CEREBRO_TIERS) {
    tiers[tier] = validateTier(raw.tiers[tier], tier);
    if (tiers[tier].monthlyPriceUsd !== TIER_PRICES[tier]) throw new ConfigError(`tiers.${tier}.monthlyPriceUsd must be ${TIER_PRICES[tier]}`);
  }
  if (!isRecord(raw.pricingTierMap)) throw new ConfigError("pricingTierMap must be an object");
  const pricingTierMap: Record<string, CerebroTier> = {};
  for (const [id, tier] of Object.entries(raw.pricingTierMap)) {
    if (!(CEREBRO_TIERS as readonly unknown[]).includes(tier)) throw new ConfigError(`pricingTierMap.${id} is not a Cerebro tier`);
    pricingTierMap[id] = tier as CerebroTier;
  }
  if (pricingTierMap.free !== "free") throw new ConfigError('pricingTierMap.free must be "free"');
  return { configVersion: str(raw.configVersion, "configVersion"), pricingTierMap, tiers };
}

interface Slot<T> {
  lastGood: T;
  checkedAt: number;
  lastError: string | null;
}

const slots: { context: Slot<CerebroContextConfig>; limits: Slot<TierLimitsConfig> } = {
  context: { lastGood: validateContextConfig(bundledContext), checkedAt: 0, lastError: null },
  limits: { lastGood: validateTierLimits(bundledLimits), checkedAt: 0, lastError: null },
};

function refresh<T>(slot: Slot<T>, fileName: string, validate: (raw: unknown) => T, now: number): T {
  if (now - slot.checkedAt < CONFIG_TTL_MS && slot.checkedAt !== 0) return slot.lastGood;
  slot.checkedAt = now;
  const file = path.join(cerebroConfigDir(), fileName);
  try {
    slot.lastGood = validate(JSON.parse(readFileSync(/*turbopackIgnore: true*/ file, "utf8")));
    slot.lastError = null;
  } catch (error) {
    const missing = (error as NodeJS.ErrnoException).code === "ENOENT";
    const message = missing ? null : `${fileName}: ${error instanceof Error ? error.message : String(error)}`;
    if (message && message !== slot.lastError) console.error(`[cerebro-config] Ignoring invalid ${message}. Keeping the last good version.`);
    slot.lastError = message;
  }
  return slot.lastGood;
}

export function loadContextConfig(now: number = Date.now()): CerebroContextConfig {
  return refresh(slots.context, "cerebro-context.json", validateContextConfig, now);
}

export function loadTierLimits(now: number = Date.now()): TierLimitsConfig {
  return refresh(slots.limits, "tier-limits.json", validateTierLimits, now);
}

/** True while the kill switch is on: no Cerebro model call may be made (each entry point handles it). */
export function cerebroPaused(now: number = Date.now()): boolean {
  return loadContextConfig(now).killSwitch.enabled;
}

/** The problem with the file on disk, if it is being ignored. For the admin view and tests. */
export function configProblems(): { context: string | null; limits: string | null } {
  return { context: slots.context.lastError, limits: slots.limits.lastError };
}

/** Tests only: forget cached files so the next load reads from disk again. */
export function resetConfigCacheForTests(): void {
  slots.context = { lastGood: validateContextConfig(bundledContext), checkedAt: 0, lastError: null };
  slots.limits = { lastGood: validateTierLimits(bundledLimits), checkedAt: 0, lastError: null };
}
