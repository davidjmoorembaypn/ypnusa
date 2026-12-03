"use client";

import { useEffect } from "react";

function goToSignIn() {
  const here = `${window.location.pathname}${window.location.search}`;
  window.location.replace(`/login?next=${encodeURIComponent(here)}`);
}

/**
 * When a loan officer comes back to a dashboard tab after their sign-in ended (30 days, signed
 * out on another tab, or the owner paused the account), send them to sign in and then straight
 * back to the page they were on, instead of leaving buttons that quietly fail.
 */
export function SessionWatch() {
  useEffect(() => {
    let checking = false;
    async function check() {
      if (checking || document.visibilityState !== "visible") return;
      checking = true;
      try {
        const response = await fetch("/api/auth/session", { cache: "no-store" });
        if (!response.ok) return;
        const body = (await response.json().catch(() => null)) as { ok?: boolean; session?: unknown } | null;
        if (body?.ok === true && body.session === null) goToSignIn();
      } catch {
        // Offline or a blip: try again next time the tab comes back.
      } finally {
        checking = false;
      }
    }
    document.addEventListener("visibilitychange", check);
    window.addEventListener("focus", check);
    return () => {
      document.removeEventListener("visibilitychange", check);
      window.removeEventListener("focus", check);
    };
  }, []);
  return null;
}
