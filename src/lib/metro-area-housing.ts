import { METRO_AREAS, isMetroAreaIndexable, type MetroArea } from "@/content/metro-areas";
import { allZipPlaces, distanceMiles, type ZipPlace } from "@/lib/geo/zip-geo";
import { HOME_VALUE_TOP_CODE, zipMarket } from "@/lib/zip-market";

/**
 * Local housing figures for the /markets/metro pages, computed from the Census ZIP code file.
 * Like metro-area-zips.ts, a ZIP code counts only when its place is one of the metro's named
 * cities, so every figure describes those cities and the page must say so (never "the metro").
 * Server-only: the Census data modules are several hundred KB.
 */
export interface MetroHousingZip extends ZipPlace {
  homeValue: number;
  /** True when the Census reports "$2,000,000 or more". */
  topCoded: boolean;
  income: number | null;
}

export interface MetroHousing {
  /** ZIP codes with a Census home value, lowest first. */
  zips: MetroHousingZip[];
  lowest: MetroHousingZip;
  /** The ZIP code in the middle of the list. A real ZIP code, not an average. */
  middle: MetroHousingZip;
  highest: MetroHousingZip;
  /** Share of those ZIP codes where the median home value is $1 million or more, whole percent. */
  millionShare: number;
}

/** Fewer ZIP codes than this cannot show a range, so the page leaves the section out. */
const MIN_ZIPS = 5;

const inMetro = (m: MetroArea, z: ZipPlace) => m.states.includes(z.state) && m.places.some((p) => p.toLowerCase() === z.city.toLowerCase());

export function metroAreaHousing(m: MetroArea): MetroHousing | null {
  const zips = allZipPlaces()
    .filter((z) => inMetro(m, z))
    .flatMap((z): MetroHousingZip[] => {
      const market = zipMarket(z.zip);
      if (!market?.medianHomeValue) return [];
      return [{ ...z, homeValue: market.medianHomeValue, topCoded: market.homeValueTopCoded, income: market.medianHouseholdIncome }];
    })
    .sort((a, b) => a.homeValue - b.homeValue || a.zip.localeCompare(b.zip));
  if (zips.length < MIN_ZIPS) return null;
  return {
    zips,
    lowest: zips[0],
    middle: zips[Math.floor((zips.length - 1) / 2)],
    highest: zips[zips.length - 1],
    millionShare: Math.round((zips.filter((z) => z.homeValue >= 1_000_000).length / zips.length) * 100),
  };
}

/** "$2,000,000+" when the Census only says "this much or more". */
export function homeValueLabel(z: Pick<MetroHousingZip, "homeValue" | "topCoded">): string {
  return `$${(z.topCoded ? HOME_VALUE_TOP_CODE : z.homeValue).toLocaleString("en-US")}${z.topCoded ? "+" : ""}`;
}

let centers: Map<string, { lat: number; lon: number }> | null = null;

/** The middle of each metro's first named city that the ZIP code file knows. */
function metroCenters() {
  if (centers) return centers;
  centers = new Map();
  for (const m of METRO_AREAS) {
    for (const place of m.places) {
      const zips = allZipPlaces().filter((z) => m.states.includes(z.state) && z.city.toLowerCase() === place.toLowerCase());
      if (!zips.length) continue;
      const mean = (key: "lat" | "lon") => zips.reduce((sum, z) => sum + z[key], 0) / zips.length;
      centers.set(m.code, { lat: mean("lat"), lon: mean("lon") });
      break;
    }
  }
  return centers;
}

/** The closest other metro pages by straight-line distance. */
export function nearestMetroAreas(m: MetroArea, count = 4): { metro: MetroArea; miles: number }[] {
  const here = metroCenters().get(m.code);
  if (!here) return [];
  return METRO_AREAS.filter((o) => o.code !== m.code && isMetroAreaIndexable(o))
    .flatMap((o) => {
      const there = metroCenters().get(o.code);
      return there ? [{ metro: o, miles: Math.round(distanceMiles(here, there)) }] : [];
    })
    .sort((a, b) => a.miles - b.miles)
    .slice(0, count);
}
