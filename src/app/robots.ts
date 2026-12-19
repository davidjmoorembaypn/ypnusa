import type { MetadataRoute } from "next";
import { MARKETING_SITE_URL } from "@/lib/site";

// Product and telemetry surfaces kept out of the marketing crawl budget.
// /wp-admin/ is deliberately NOT disallowed: it answers 410 Gone (src/lib/gone.ts), and a crawler
// has to be allowed to fetch it to see that the address is permanently removed.
// /login is also left out on purpose: public pages link to it, and a crawler has to fetch it to see
// its noindex. Blocked here, the bare address could still turn up in results.
export const DISALLOWED_PATHS = ["/api/", "/analytics", "/dashboard/", "/embed/", "/admin/", "/portal/", "/account", "/billing", "/onboarding"];

// AI search and answer engines (GEO): ChatGPT search, Claude and Perplexity may read and cite
// public pages. Named explicitly so they are allowed even if the `*` group changes later. A crawler
// that matches a named group ignores `*`, so the group repeats the same disallows.
// Googlebot and Bingbot (Google, AI Overviews, Bing, Copilot) and the AI training bots
// (GPTBot, ClaudeBot, Google-Extended, Applebot-Extended, CCBot) follow the `*` group.
export const AI_SEARCH_AGENTS = [
  "OAI-SearchBot",
  "ChatGPT-User",
  "Claude-SearchBot",
  "Claude-User",
  "PerplexityBot",
  "Perplexity-User",
];

// Always the canonical ypnus.com origin (app.ypnus.com 301s there). A constant,
// not request headers, so robots.txt stays static.
export default function robots(): MetadataRoute.Robots {
  const origin = MARKETING_SITE_URL;
  return {
    rules: [
      { userAgent: "*", allow: "/", disallow: DISALLOWED_PATHS },
      { userAgent: AI_SEARCH_AGENTS, allow: "/", disallow: DISALLOWED_PATHS },
    ],
    // No `host`: it is a Yandex-only directive that Googlebot ignores (Search Console flags it).
    sitemap: [`${origin}/sitemap.xml`, `${origin}/local-seo-sitemap.xml`],
  };
}
