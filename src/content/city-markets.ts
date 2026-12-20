/**
 * Homebuyer-facing city market pages: /markets/city and /markets/city/[slug].
 *
 * These are the homeowner side of the metro data. The loan-officer reports stay at /markets/metro; nothing
 * here mentions plans or pricing. Each city is tied to the HMDA metro area that contains it, and the page
 * says so: lending numbers describe that metro, home values describe the city's own ZIP codes.
 *
 * Pilot set: four Central Valley cities plus Houston. Clovis sits inside the Fresno metro, so it has no HMDA
 * numbers of its own; its page is allowed into search only if it passes the uniqueness check in
 * src/lib/city-market.ts.
 */
export const CITY_MARKET_HUB_PATH = "/markets/city";
export const CITY_MARKET_YEAR = 2024;
/** The funnel tag the borrower intake receives from these pages. Names no city and no loan type. */
export const CITY_MARKET_FUNNEL_SOURCE = "city-markets";
export const CITY_MARKET_INTAKE_HREF = `/embed/intake?funnelSource=${CITY_MARKET_FUNNEL_SOURCE}`;

export interface CityMarket {
  /** URL slug under /markets/city. */
  slug: string;
  city: string;
  state: string;
  stateName: string;
  /** Path of the state hub page that links down to this city. */
  stateHubPath: string;
  /** What the lending numbers cover, in a sentence: "the Fresno metro area (Fresno County)". */
  areaName: string;
  /** Short name for the lending area in running text: "the Fresno metro". */
  metroShort: string;
  /** HMDA MSA/MD code. Looked up in the 100-metro data first, then in city-markets-data.ts. */
  hmdaCode: string;
  /** Cities whose ZIP codes feed the home value figures (names as in the ZIP code file). */
  places: string[];
  /** Fewest ZIP codes with a Census home value that this page will show a range for. */
  minZips: number;
  /** True when the HMDA area is bigger than the city, so the page must not call the numbers the city's. */
  lendingIsMetro: boolean;
  /** When set, the page renders but stays out of search and the sitemap, for this reason. */
  pilotNoindex?: string;
  /** Existing local pages worth linking to, if any. */
  related: { label: string; href: string }[];
}

export const CITY_MARKETS: readonly CityMarket[] = [
  {
    slug: "visalia-ca",
    metroShort: "the Visalia metro",
    city: "Visalia",
    state: "CA",
    stateName: "California",
    stateHubPath: "/markets/california",
    areaName: "the Visalia metro area (Tulare County)",
    hmdaCode: "47300",
    places: ["Visalia"],
    minZips: 3,
    lendingIsMetro: true,
    related: [{ label: "Visalia ZIP code market guide", href: "/territories/ca/visalia" }],
  },
  {
    slug: "fresno-ca",
    metroShort: "the Fresno metro",
    city: "Fresno",
    state: "CA",
    stateName: "California",
    stateHubPath: "/markets/california",
    areaName: "the Fresno metro area (Fresno County)",
    hmdaCode: "23420",
    places: ["Fresno"],
    minZips: 5,
    lendingIsMetro: true,
    related: [{ label: "Fresno ZIP code market guide", href: "/territories/ca/fresno" }],
  },
  {
    slug: "clovis-ca",
    metroShort: "the Fresno metro",
    city: "Clovis",
    state: "CA",
    stateName: "California",
    stateHubPath: "/markets/california",
    areaName: "the Fresno metro area (Fresno County), which includes Clovis",
    hmdaCode: "23420",
    places: ["Clovis"],
    minZips: 3,
    lendingIsMetro: true,
    pilotNoindex: "Shares the Fresno metro lending numbers; stays out of search until it has Clovis-only lending data.",
    related: [{ label: "Clovis ZIP code market guide", href: "/territories/ca/clovis" }],
  },
  {
    slug: "bakersfield-ca",
    metroShort: "the Bakersfield metro",
    city: "Bakersfield",
    state: "CA",
    stateName: "California",
    stateHubPath: "/markets/california",
    areaName: "the Bakersfield metro area (Kern County)",
    hmdaCode: "12540",
    places: ["Bakersfield"],
    minZips: 5,
    lendingIsMetro: true,
    related: [{ label: "Bakersfield ZIP code market guide", href: "/territories/ca/bakersfield" }],
  },
  {
    slug: "houston-tx",
    metroShort: "the Houston metro",
    city: "Houston",
    state: "TX",
    stateName: "Texas",
    stateHubPath: "/markets/texas",
    areaName: "the Houston-Pasadena-The Woodlands metro area",
    hmdaCode: "26420",
    places: ["Houston"],
    minZips: 5,
    lendingIsMetro: true,
    related: [{ label: "Houston market guide", href: "/markets/houston-tx" }],
  },
];

export const cityMarketPath = (c: Pick<CityMarket, "slug">) => `${CITY_MARKET_HUB_PATH}/${c.slug}`;
export const getCityMarket = (slug: string) => CITY_MARKETS.find((c) => c.slug === slug);
export const cityMarketsForState = (state: string) => CITY_MARKETS.filter((c) => c.state === state.toUpperCase());
