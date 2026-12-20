import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { CityMarketPage } from "@/components/city-market/city-market-page";
import { CITY_MARKETS, cityMarketPath, getCityMarket } from "@/content/city-markets";
import { cityMarketModel, isCityMarketIndexable } from "@/lib/city-market";
import { marketingMetadata } from "@/lib/seo";

type Params = { params: Promise<{ slug: string }> };

export const dynamicParams = false;

export function generateStaticParams() {
  return CITY_MARKETS.map((c) => ({ slug: c.slug }));
}

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { slug } = await params;
  const market = getCityMarket(slug);
  if (!market) notFound();
  const model = cityMarketModel(market);
  const meta = marketingMetadata({ title: model.title, description: model.description, path: cityMarketPath(market), absoluteTitle: true });
  // Only pages with their own ZIP code values and wording that passes the uniqueness check go into search.
  return isCityMarketIndexable(market) ? meta : { ...meta, robots: { index: false, follow: true } };
}

export default async function CityMarketRoute({ params }: Params) {
  const { slug } = await params;
  const market = getCityMarket(slug);
  if (!market) notFound();
  return <CityMarketPage market={market} />;
}
