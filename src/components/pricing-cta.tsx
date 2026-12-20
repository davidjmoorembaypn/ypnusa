"use client";

import { useEffect, useState } from "react";
import { trackPlanLockClicked, trackTrialStarted } from "@/lib/conversion-events";
import { track } from "@/lib/track";
import { trackFunnel } from "@/lib/funnel-events";
import { checkoutUrlForTier, payNowUrlForTier, prepaid5yUrlForTier } from "@/lib/checkout";
import { ZIP_CHECKED_EVENT, ZIP_STORAGE_KEY } from "@/components/territory-claim";
import { stripePlanCheckoutUrl } from "@/lib/stripe-plans";
import type { PricingTierId } from "@/lib/pricing";

/**
 * Which checkout a CTA opens:
 * - "trial": 15-day trial to try the tools; the ZIP code locks at the first payment.
 * - "pay_now": same monthly price, no trial; the ZIP code locks at checkout.
 * - "prepaid_5y": one payment; the ZIP code locks for 5 years from payment.
 * - "yearly": Pro billed yearly; the ZIP code locks at checkout. Pro (tier id "growth") only.
 * - "intro": Pro's Founding Member Intro ($19 first month, then $99 a month); the ZIP code locks at
 *   checkout. Pro (tier id "growth") only.
 */
export type PricingCtaVariant = "trial" | "pay_now" | "prepaid_5y" | "yearly" | "intro";

function hrefFor(tierId: PricingTierId, variant: PricingCtaVariant, zip?: string): string | null {
  if (variant === "pay_now") return payNowUrlForTier(tierId, zip);
  if (variant === "prepaid_5y") return prepaid5yUrlForTier(tierId, zip);
  if (variant === "yearly") return tierId === "growth" ? stripePlanCheckoutUrl("pro_yearly", zip) : null;
  if (variant === "intro") return tierId === "growth" ? stripePlanCheckoutUrl("pro_founding_intro", zip) : null;
  return checkoutUrlForTier(tierId, zip);
}

/**
 * Renders a pricing tier's signup/checkout link, then progressively enhances it
 * client-side with whatever ZIP the visitor already checked in TerritoryClaim —
 * read from this page's own `?zip=` param when present (same-page, synced via
 * history.replaceState), otherwise from sessionStorage so a ZIP checked on the
 * home page still applies after navigating to /pricing — so a paid signup
 * locks the same territory they just confirmed was available, instead of
 * making them re-enter it on ypnus.com.
 *
 * Renders nothing for a variant the tier doesn't offer (pay_now / prepaid_5y on free or
 * the retired starter tier), rather than silently falling back to another checkout.
 */
export function PricingCta({
  tierId,
  variant = "trial",
  className,
  children,
  "aria-describedby": ariaDescribedBy,
  "aria-label": ariaLabel,
  zipLabel,
  noZipNote,
  noZipNoteClassName,
  requireZip,
}: {
  tierId: PricingTierId;
  variant?: PricingCtaVariant;
  className?: string;
  children: React.ReactNode;
  "aria-describedby"?: string;
  /** Names the plan for screen readers when several cards share the same button text. */
  "aria-label"?: string;
  /** Button text once a ZIP code has been checked, with "{zip}" where the ZIP code goes. */
  zipLabel?: string;
  /** Shown under the button when no ZIP code has been checked, so "lock my ZIP code" isn't a blind promise. */
  noZipNote?: string;
  noZipNoteClassName?: string;
  /**
   * Send the visitor to the ZIP code checker instead of checkout until they have checked a ZIP code,
   * so a paid plan always locks the ZIP code they chose. The button text is `needZipLabel`.
   */
  requireZip?: { needZipLabel: string; checkerHref: string };
}) {
  const [href, setHref] = useState(() => hrefFor(tierId, variant));
  /** undefined until the browser has looked for a checked ZIP code; null when there is none. */
  const [checkedZip, setCheckedZip] = useState<string | null | undefined>(undefined);

  useEffect(() => {
    function applyZip(zip: string | null | undefined) {
      const valid = zip && /^\d{5}$/.test(zip) ? zip : undefined;
      setHref(hrefFor(tierId, variant, valid));
      setCheckedZip(valid ?? null);
    }

    try {
      const fromUrl = new URLSearchParams(window.location.search).get("zip");
      applyZip(fromUrl ?? sessionStorage.getItem(ZIP_STORAGE_KEY));
    } catch {
      /** noop — falls back to the zip-less href already rendered. */
      applyZip(null);
    }

    function onZipChecked(event: Event) {
      applyZip((event as CustomEvent<{ zip?: string | null }>).detail?.zip);
    }
    window.addEventListener(ZIP_CHECKED_EVENT, onZipChecked);
    return () => window.removeEventListener(ZIP_CHECKED_EVENT, onZipChecked);
  }, [tierId, variant]);

  if (!href) return null;

  // Not checked a ZIP code yet (or the browser has not looked): checkout waits for one.
  const waitingForZip = Boolean(requireZip) && !checkedZip;

  return (
    <>
    <a
      href={waitingForZip && requireZip ? requireZip.checkerHref : href}
      className={className}
      aria-describedby={ariaDescribedBy}
      aria-label={ariaLabel}
      onClick={() => {
        if (waitingForZip) {
          track("zip_required_before_checkout", { plan: tierId, checkout: variant });
          return;
        }
        track(
          tierId === "free" ? "sign_up_click" : "begin_checkout",
          tierId === "free" ? { plan: tierId } : { plan: tierId, checkout: variant },
        );
        if (tierId !== "free") {
          if (variant === "trial") trackTrialStarted(tierId, "pricing");
          else trackPlanLockClicked(tierId, "pricing", variant === "pay_now" || variant === "intro" ? "monthly" : variant, Boolean(checkedZip));
        }
        if (tierId !== "free") trackFunnel("checkout_started", { plan: tierId, checkout: variant, source: "pricing" });
      }}
    >
      {waitingForZip && requireZip ? requireZip.needZipLabel : checkedZip && zipLabel ? zipLabel.replace("{zip}", checkedZip) : children}
    </a>
    {checkedZip === null && noZipNote ? <p className={noZipNoteClassName}>{noZipNote}</p> : null}
    </>
  );
}
