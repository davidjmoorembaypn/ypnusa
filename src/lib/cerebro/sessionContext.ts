import { isPaidEntitlement, resolveEntitlement } from "@/lib/entitlements";
import type { SessionPayload } from "@/lib/session";
import { loadTierLimits } from "./configLoader";
import type { CerebroSessionContext, CerebroTier, TierLimitsConfig } from "./types";

/**
 * Tenant isolation: who is asking, on which plan, holding which ZIP codes.
 *
 * Every field comes from the verified server session and the server's own records. Nothing the
 * browser sends can set them: `stripClientIdentity` removes those keys from a request body before
 * the rest of the pipeline sees it.
 */

/** Looks up what the server knows about a signed-in user. Injected so the pipeline can be tested without the store. */
export interface AccountDirectory {
  nmlsIdFor(session: SessionPayload): string | null;
  ownedZipCodesFor(session: SessionPayload): string[];
}

const CLIENT_IDENTITY_KEYS = ["userId", "user_id", "tier", "ownedZipCodes", "owned_zip_codes", "nmlsId", "role", "paid", "email"] as const;

/** A copy of a request body without any identity or plan field a client might have added. */
export function stripClientIdentity<T extends Record<string, unknown>>(body: T): Omit<T, (typeof CLIENT_IDENTITY_KEYS)[number]> {
  const clean: Record<string, unknown> = { ...body };
  for (const key of CLIENT_IDENTITY_KEYS) delete clean[key];
  return clean as Omit<T, (typeof CLIENT_IDENTITY_KEYS)[number]>;
}

export function cerebroTierFor(session: SessionPayload, limits: TierLimitsConfig = loadTierLimits()): { tier: CerebroTier; paid: boolean } {
  const entitlement = resolveEntitlement(session);
  // A plan that is not active or trialing resolves to unpaid here, whatever tier id the session carries.
  if (!isPaidEntitlement(entitlement)) return { tier: "free", paid: false };
  const tier = limits.pricingTierMap[entitlement.tier];
  // An unmapped plan id gets the least access rather than a guess.
  if (!tier || tier === "free") return { tier: "free", paid: false };
  return { tier, paid: true };
}

function cleanZips(zips: readonly string[]): string[] {
  return [...new Set(zips.filter((zip) => /^\d{5}$/.test(zip)))].sort();
}

export function resolveCerebroSession(
  session: SessionPayload | null | undefined,
  directory: AccountDirectory,
  limits: TierLimitsConfig = loadTierLimits(),
): CerebroSessionContext | null {
  if (!session?.sub) return null;
  const { tier, paid } = cerebroTierFor(session, limits);
  return {
    userId: session.sub,
    email: session.email,
    tier,
    paid,
    nmlsId: directory.nmlsIdFor(session),
    // The Free plan holds no ZIP code, whatever a record says.
    ownedZipCodes: paid ? cleanZips(directory.ownedZipCodesFor(session)) : [],
  };
}
