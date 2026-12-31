"use client";

import { usePathname } from "next/navigation";
import { FloatingAssistantLazy } from "./floating-assistant-lazy";
import { siteAssistantFor } from "@/lib/site-assistant";

/** Floating Cerebro on every public page (see src/lib/site-assistant.ts for where and for whom). */
export function SiteAssistant() {
  const placement = siteAssistantFor(usePathname());
  if (!placement) return null;
  // Keyed by audience so moving between a borrower page and a loan-officer page resets the greeting.
  return <FloatingAssistantLazy key={`${placement.audience}${placement.pageLang ?? ""}`} audience={placement.audience} funnelSource={placement.funnelSource} pageLang={placement.pageLang} />;
}
