import type { Metadata } from "next";
import { WP_MARKET_PAGES } from "@/content/wp-import";
import { makeWpSectionRoute } from "@/lib/wp-page-route";
import { getMetroMarket, metroDescription, metroPath, metroTitle } from "@/content/metro-markets";
import { FOCUS_CITY_PAGES, focusDescription, focusTitle } from "@/content/metro-focus";
import { MetroMarketPage } from "@/components/metro-market/metro-market-page";
import { StateMarketPage } from "@/components/state-market/state-market-page";
import { marketingMetadata } from "@/lib/seo";
import { STATE_MARKETS, getStateMarket, isStateMarketIndexable, stateMarketDescription, stateMarketPath, stateMarketTitle } from "@/lib/state-markets";
import { MARKETING_SITE_URL } from "@/lib/site";

// /markets/<slug> serves the state hubs (src/lib/state-markets.ts), the big-city market data pages
// (src/content/metro-markets.ts) and the city pages migrated from WordPress.
const wp = makeWpSectionRoute(WP_MARKET_PAGES, "/markets");

type Params = { params: Promise<{ slug: string }> };

// Only the market pages listed below exist. Any other address is a plain 404 instead of a
// page rendered and saved for each made-up slug that crawlers try (e.g. /markets/zip-95856).
export const dynamicParams = false;

export function generateStaticParams() {
  // The big-city county pages (METRO_MARKETS) were folded into /markets/metro/<slug> on
  // Nov 30, 2026 and 301 there (src/content/consolidated-pages.json), so only the WordPress
  // market pages are built here.
  return [...wp.generateStaticParams(), ...STATE_MARKETS.map(({ slug }) => ({ slug }))];
}

export async function generateMetadata(props: Params): Promise<Metadata> {
  const { slug } = await props.params;
  const state = getStateMarket(slug);
  if (state) {
    const meta = marketingMetadata({ title: stateMarketTitle(state), description: stateMarketDescription(state), path: stateMarketPath(state), absoluteTitle: true, origin: MARKETING_SITE_URL });
    return isStateMarketIndexable(state) ? meta : { ...meta, robots: { index: false, follow: true } };
  }
  const metro = getMetroMarket(slug);
  if (!metro) {
    // The owner's title for the cities whose hand-written guide is the page to rank (metro-focus.ts).
    const place = FOCUS_CITY_PAGES[slug];
    if (!place) return wp.generateMetadata(props);
    return marketingMetadata({ title: focusTitle(place), description: focusDescription(place), path: `/markets/${slug}`, absoluteTitle: true, origin: MARKETING_SITE_URL });
  }
  return marketingMetadata({
    title: metroTitle(metro),
    description: metroDescription(metro),
    path: metroPath(metro),
    absoluteTitle: true,
    origin: MARKETING_SITE_URL,
  });
}

export default async function MarketPage(props: Params) {
  const { slug } = await props.params;
  const metro = getMetroMarket(slug);
  const state = getStateMarket(slug);
  if (state) return <StateMarketPage state={state} />;
  if (!metro) return wp.Page(props);
  return <MetroMarketPage market={metro} origin={MARKETING_SITE_URL} />;
}
