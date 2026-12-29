"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { reportConversion } from "@/lib/googleAds";

/** The longest a buyer waits here before moving on by themselves. */
const LONGEST_WAIT_MS = 8000;

/** Reports the checkout to Google Ads (when that is on), then takes the buyer on to sign in. */
export function ContinueToDashboard({ sessionId, href }: { sessionId: string | null; href: string }) {
  const router = useRouter();

  useEffect(() => {
    let left = false;
    const go = () => {
      if (left) return;
      left = true;
      router.replace(href);
    };
    const timer = setTimeout(go, LONGEST_WAIT_MS);
    if (!sessionId) go();
    else {
      void reportConversion({ type: "checkout", sessionId }, { tries: 5, waitMs: 1200, onSent: go }).then((sending) => {
        if (!sending) go();
      });
    }
    return () => {
      left = true;
      clearTimeout(timer);
    };
  }, [sessionId, href, router]);

  return null;
}
