"use client";

import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import { captureAdClick, configureGoogleAds, readAdClick, shouldKeepAdClick, shouldTrackWithGoogleAds, withAdClick } from "@/lib/googleAds";

/**
 * Google Ads on public marketing pages and the sign-in page, mounted once in the root layout and only when the ids are set:
 * - remembers the ad click that brought the visitor (90 days);
 * - reports each page view to the shared Google tag;
 * - adds the ad click to a Stripe checkout link at the moment it is opened, wherever the link is on
 *   the site (pricing, the upgrade panel, a Cerebro answer).
 */
export function GoogleAdsTag() {
  const pathname = usePathname();
  const lastPath = useRef<string | null>(null);

  useEffect(() => {
    if (lastPath.current === pathname) return;
    lastPath.current = pathname;
    if (shouldKeepAdClick(pathname)) captureAdClick();
    if (!shouldTrackWithGoogleAds(pathname)) return;
    configureGoogleAds({ pathname });
  }, [pathname]);

  useEffect(() => {
    function onOpen(event: MouseEvent) {
      const link = event.target instanceof Element ? event.target.closest<HTMLAnchorElement>('a[href^="https://buy.stripe.com/"]') : null;
      if (link) link.href = withAdClick(link.href, readAdClick());
    }
    // auxclick is the middle button, which opens a new tab.
    document.addEventListener("click", onOpen, true);
    document.addEventListener("auxclick", onOpen, true);
    return () => {
      document.removeEventListener("click", onOpen, true);
      document.removeEventListener("auxclick", onOpen, true);
    };
  }, []);

  return null;
}
