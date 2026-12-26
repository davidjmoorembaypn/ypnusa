import { MLO_TOOLS_CHECKED_ON, MLO_TOOLS_PATH } from "@/content/mlo-tools";
import type { FeedAsset } from "@/lib/blog-feed";
import { BUNDLED_MONITOR, MONITOR_PATH, MONITOR_PUBLISHED } from "@/lib/central-valley-monitor";
import { DENIAL_REPORT_PATH, DENIAL_REPORT_PUBLISHED, OUTCOME_PREV_YEAR, OUTCOME_YEAR } from "@/lib/metro-outcomes";

/** The pages built to earn links (docs/backlinks/README.md). Each has an embed, share links, JSON-LD, and a place in the sitemap and feed. */
export const LINKABLE_ASSETS: readonly FeedAsset[] = [
  {
    path: MONITOR_PATH,
    title: "Central Valley housing monitor: new homes and jobs in eight counties",
    description: "New homes authorized and unemployment for eight Central Valley counties, from the Census Bureau and the Bureau of Labor Statistics. Updated monthly, with a CSV download and a free widget.",
    date: MONITOR_PUBLISHED,
    updated: BUNDLED_MONITOR.fetchedOn,
  },
  {
    path: DENIAL_REPORT_PATH,
    title: `Mortgage denial rates in 100 metro areas, ${OUTCOME_YEAR}`,
    description: `Home purchase denial rates for the 100 busiest US metro areas, ${OUTCOME_YEAR} vs ${OUTCOME_PREV_YEAR}, from public HMDA data, with a CSV download and a free lookup widget.`,
    date: DENIAL_REPORT_PUBLISHED,
  },
  {
    path: MLO_TOOLS_PATH,
    title: "Free tools for mortgage loan officers",
    description: "Loan limits, FHA and VA condo lookups, license records, market data, calculators and website checks in one free list.",
    date: MLO_TOOLS_CHECKED_ON,
  },
];
