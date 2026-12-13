"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";
import { pageModelContext, presentOriginTrialToken, registerSiteTools, shouldOfferWebMcpTools } from "@/lib/webmcp/site-tools";

/**
 * Offers this site's public MCP tools (ZIP code check, nearby open ZIP codes, plans, what Cerebro does)
 * to an AI agent built into the visitor's browser, on public pages written for loan officers. Renders nothing and does
 * nothing in a browser without WebMCP. See src/lib/webmcp/site-tools.ts.
 */
export function WebMcpTools() {
  const offer = shouldOfferWebMcpTools(usePathname());

  useEffect(() => {
    if (!offer) return;
    presentOriginTrialToken(document);
    const context = pageModelContext(document);
    if (!context) return;
    const controller = new AbortController();
    void registerSiteTools(context, (input, init) => fetch(input, init), controller.signal);
    return () => controller.abort();
  }, [offer]);

  return null;
}
