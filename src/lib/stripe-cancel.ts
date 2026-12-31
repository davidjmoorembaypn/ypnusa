import { logApiError } from "@/lib/http";

export type StripeCancelResult = { cancelled: true } | { cancelled: false; reason: string; /** Stripe was busy or out of reach: worth another try. */ retry?: true };

/**
 * Cancels a Stripe subscription right away (no more charges, no proration refund). Used after a
 * full refund of a plan payment. Needs STRIPE_SECRET_KEY (a restricted key that can write
 * subscriptions is enough). Without it, or if Stripe refuses, this reports why instead of throwing,
 * because the plan has already been cancelled and its ZIP code released in this app: the owner
 * must then cancel it in the Stripe Dashboard. A subscription that is already gone counts as done.
 */
export async function cancelStripeSubscription(
  subscriptionId: string,
  options: { secretKey?: string; fetchImpl?: typeof fetch } = {},
): Promise<StripeCancelResult> {
  const key = (options.secretKey ?? process.env.STRIPE_SECRET_KEY ?? "").trim();
  if (!key) return { cancelled: false, reason: "STRIPE_SECRET_KEY is not set." };
  if (!/^sub_[A-Za-z0-9]+$/.test(subscriptionId)) return { cancelled: false, reason: "Not a Stripe subscription id." };
  try {
    const response = await (options.fetchImpl ?? fetch)(`https://api.stripe.com/v1/subscriptions/${subscriptionId}`, {
      method: "DELETE",
      headers: { Authorization: `Bearer ${key}` },
    });
    if (response.ok || response.status === 404) return { cancelled: true };
    // Stripe answers 400 "resource_missing" or "already canceled" for a plan that is already gone.
    const body = (await response.json().catch(() => null)) as { error?: { code?: string; message?: string } } | null;
    if (body?.error?.code === "resource_missing" || /already.*cancel/i.test(body?.error?.message ?? "")) return { cancelled: true };
    return { cancelled: false, reason: `Stripe answered ${response.status}${body?.error?.code ? ` (${body.error.code})` : ""}.`, ...(response.status === 429 || response.status >= 500 ? { retry: true as const } : {}) };
  } catch (error) {
    logApiError("stripe-cancel", error);
    return { cancelled: false, reason: "Could not reach Stripe.", retry: true };
  }
}
