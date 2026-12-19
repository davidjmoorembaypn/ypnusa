import CONSOLIDATED from "@/content/consolidated-pages.json";
import { METRO_MARKETS, metroPath } from "@/content/metro-markets";

/**
 * The metros the owner chose to market first (two lists of 25, December 2026). One address per
 * city carries the "Exclusive Mortgage Leads & AI in <City, ST>" title, so our own pages never
 * compete for the same search:
 *
 * - FOCUS_METRO_SLUGS: the metro report at /markets/metro/<slug> carries it.
 * - FOCUS_CITY_PAGES: the city already has a hand-written guide at /markets/<slug>. That page
 *   carries it, and the metro report keeps its data title and links to the guide.
 */
export const FOCUS_METRO_SLUGS: ReadonlySet<string> = new Set([
  "new-york-ny", "los-angeles-ca", "dallas-tx", "houston-tx", "chicago-il", "atlanta-ga", "phoenix-az", "miami-fl", "tampa-fl", "charlotte-nc",
  "nashville-tn", "denver-co", "san-diego-ca", "san-jose-ca", "austin-tx", "buffalo-ny", "philadelphia-pa", "indianapolis-in",
  "seattle-wa", "minneapolis-mn", "orlando-fl", "jacksonville-fl", "las-vegas-nv", "riverside-ca", "sacramento-ca", "san-antonio-tx", "columbus-oh",
  "cincinnati-oh", "cleveland-oh", "st-louis-mo", "baltimore-md", "washington-dc", "raleigh-nc", "charleston-sc", "greenville-sc", "salt-lake-city-ut",
  "portland-or", "oklahoma-city-ok", "memphis-tn", "fresno-ca",
]);

export const FOCUS_CITY_PAGES: Readonly<Record<string, string>> = {
  "hartford-ct": "Hartford, CT",
  "rochester-ny": "Rochester, NY",
  "providence-ri": "Providence, RI",
  "richmond-va": "Richmond, VA",
  "milwaukee-wi": "Milwaukee, WI",
  "pittsburgh-pa": "Pittsburgh, PA",
  "boston-ma": "Boston, MA",
  "kansas-city-mo": "Kansas City, MO",
  "louisville-ky": "Louisville, KY",
  "new-haven-ct": "New Haven, CT",
  "grand-rapids-mi": "Grand Rapids, MI",
};

/** "Austin, TX" -> the owner's title, shortened only when it would pass 60 characters. */
export function focusTitle(place: string): string {
  const full = `Exclusive Mortgage Leads & AI in ${place} | YPN USA`;
  return full.length <= 60 ? full : `Exclusive Mortgage Leads in ${place} | YPN USA`;
}

export function focusDescription(place: string): string {
  const start = `Own an exclusive ${place} ZIP code territory with Cerebro, your 24/7 AI assistant that qualifies borrowers while you close loans.`;
  const withCity = `${start} Check ${place.split(",")[0]} ZIP codes free.`;
  if (withCity.length <= 155) return withCity;
  return start.length <= 137 ? `${start} Check yours free.` : start;
}

/**
 * Hand-written local notes for metros that had none. Every fact must be true of this place and
 * checkable. Looked up in December 2026: Atlanta, Miami, Denver, Minneapolis, St. Louis, Baltimore,
 * Greenville and Oklahoma City rules. The others are general local knowledge the owner should read.
 * Describe the market, never the kind of people who live there (fair lending).
 * No figures, rates or forecasts.
 */
const NOTES: Readonly<Record<string, readonly [string, string]>> = {
  "dallas-tx": [
    "Texas has no state income tax, so property tax does more of the work, and the bill changes with the city, school district and any special district a home sits in. Two similar Dallas and Collin County homes can carry very different payments, which is why early numbers should use the actual tax record.",
    "New subdivisions north of the city often sit in a public improvement district with its own yearly assessment. Buyers comparing a builder's lender with you will remember who pointed that line out first.",
  ],
  "atlanta-ga": [
    "Attorneys handle closings in Georgia, so a good working relationship with a few closing offices matters as much as one with agents. The state also charges an intangible recording tax on longer-term mortgages, which surprises people moving in from states without one.",
    "The Atlanta name covers many separate cities and counties, from Sandy Springs to Roswell, each with its own taxes and schools. Borrowers usually search for the suburb, not for Atlanta.",
  ],
  "miami-fl": [
    "Condos decide a lot of Miami files. Florida requires structural milestone inspections and reserve studies for older condo buildings of three or more stories, and a building's reports, reserves and special assessments can decide whether a loan works. Ask for them before the buyer falls in love with a unit.",
    "Self-employed borrowers and income earned abroad come up often in Miami. Clear answers about which documents count save weeks.",
  ],
  "tampa-fl": [
    "MacDill Air Force Base sits in South Tampa, so service members on a fixed moving date and veterans who stayed are a regular part of the business. They tend to ask about entitlement and funding fees first.",
    "Florida caps how fast the taxable value of a homesteaded property can rise, and the cap resets after a sale. The seller's tax bill is a poor guide to the buyer's, and flood and wind insurance need real quotes near the bay.",
  ],
  "denver-co": [
    "Many newer neighborhoods around Denver belong to a metropolitan district, which adds its own property tax to pay for roads and utilities. Colorado now requires sellers in these districts to disclose it, and buyers ask their loan officer what it does to the payment.",
    "Buckley Space Force Base is in Aurora, so military moves are part of the east side of the metro. Closer in, condos and townhomes are the common first purchase, and the association's insurance deserves an early look.",
  ],
  "buffalo-ny": [
    "Buffalo's houses are old, and doubles with one unit up and one down are everywhere. First-time buyers often ask whether rent from the other flat can help them qualify, and a clear answer wins the call.",
    "Attorneys are part of a normal purchase in western New York, and the state's mortgage recording tax belongs in the first closing cost estimate. Buyers comparing notes with friends in Pennsylvania won't expect either.",
  ],
  "philadelphia-pa": [
    "The rowhouse is the standard Philadelphia home: shared walls, older roofs and additions that may or may not have permits. Appraisal conditions on these houses are common enough to plan for.",
    "The city and the state each charge a realty transfer tax, so cash needed at closing runs higher here than many buyers expect. Showing that line early keeps a first-time buyer from stalling a week before settlement.",
  ],
  "seattle-wa": [
    "Stock vests on a schedule, and in Seattle that schedule often decides how much house a tech worker can buy and when. Sorting out which shares count as income, and which are only savings, is the first useful conversation.",
    "Backyard cottages and basement units are common in the city, along with townhomes built several to a lot. Each raises its own questions about rental income, shared maintenance and appraisal comparisons.",
  ],
  "minneapolis-mn": [
    "Minneapolis and Saint Paul both require a Truth in Sale of Housing evaluation before most houses are sold, and some repairs it lists can pass to the buyer. Read that report before you set a closing date.",
    "The metro crosses the St. Croix River, so buyers shop in Minnesota and western Wisconsin at once. Make sure you're licensed on both sides before you market to both.",
  ],
  "riverside-ca": [
    "Inland Empire buyers often commute toward Los Angeles or Orange County and trade distance for a bigger house. Price isn't the whole story: many newer tracts carry Mello-Roos taxes that run for years and belong in the payment from day one.",
    "Warehousing and logistics employ a lot of people here, so overtime, shift pay and second jobs show up in many files. March Air Reserve Base, beside Riverside and Moreno Valley, adds VA borrowers.",
  ],
  "san-antonio-tx": [
    "Joint Base San Antonio brings together Fort Sam Houston, Lackland and Randolph, which makes this one of the country's great military towns. Expect questions about using VA benefits a second time and keeping the first house as a rental.",
    "Texas runs its own Veterans Land Board loan programs, and veterans with a full disability rating can be exempt from property tax on their homestead. Knowing both changes what some buyers think they can afford.",
  ],
  "columbus-oh": [
    "State government, Ohio State University and large insurers give Columbus a deep bench of salaried borrowers. Many are buying their first home within a few years of graduating, with student loans still in the picture.",
    "Ohio property taxes are billed behind the period they cover, so sellers usually credit the buyer at closing. Explaining how that credit and the escrow account fit together heads off a confusing first year.",
  ],
  "cincinnati-oh": [
    "Cincinnati buyers think nothing of looking in Ohio, northern Kentucky and southeast Indiana in the same weekend. Taxes, closing customs and your own license all change at the state line.",
    "The city's hillside neighborhoods are full of brick houses from the 1800s and early 1900s. Retaining walls, foundations and old wiring come up in inspections, so renovation financing is worth keeping in your kit.",
  ],
  "st-louis-mo": [
    "St. Louis city and St. Louis County are separate, and the county is split among dozens of small municipalities. Many require an occupancy inspection or permit when a home changes hands, and the deadline can hold up a closing.",
    "Scott Air Force Base is across the river in Illinois, so part of this market is a VA buyer deciding which state to live in. Property taxes differ sharply between the two.",
  ],
  "baltimore-md": [
    "Ground rent is the Baltimore question. Some homes stand on land owned by someone else, with a small yearly rent recorded in a state registry, and it has to be sorted out before closing. A buyer from out of state has probably never heard of it.",
    "Rowhouses, state and local transfer taxes, and employers such as Johns Hopkins and Fort Meade shape the rest. Many buyers also weigh Baltimore against the higher prices closer to Washington.",
  ],
  "greenville-sc": [
    "South Carolina taxes an owner's legal residence on a lower assessment than a second home or rental, but the owner has to apply. New arrivals who miss it see a much bigger bill, so it's an easy way to be useful after closing.",
    "BMW's plant in Greer and the suppliers around it bring steady relocations to the Upstate. Attorneys conduct the closings, which is new to many of those buyers.",
  ],
  "salt-lake-city-ut": [
    "Basement apartments are a Salt Lake habit, and buyers count on the rent. Whether a lender can count it depends on the program and on whether the unit is legal with the city, so check that before the offer.",
    "Utah Housing Corporation's programs come up with nearly every first-time buyer along the Wasatch Front. Knowing how its second mortgage for the down payment works is a quick way to stand out.",
  ],
  "oklahoma-city-ok": [
    "Tinker Air Force Base is one of the largest employers in the state, and VA questions come with it. Oklahoma is also home to many tribal nations, whose citizens may be able to use HUD's Section 184 home loan, a program few out-of-state lenders explain well.",
    "Hail and wind make the insurance quote a real part of the payment here. Roof age can change the premium, so ask about it along with the price.",
  ],
  "memphis-tn": [
    "The Memphis area runs into Mississippi and Arkansas within a short drive of downtown, and buyers compare DeSoto County with Shelby County on taxes and schools all the time. A license in one state only covers part of that search.",
    "Investors have bought single-family rentals in Memphis for years, so first-time buyers often compete with cash. FedEx's hub keeps thousands of people on night shifts, which suits a loan officer whose page answers after hours.",
  ],
  "fresno-ca": [
    "Farming sets the rhythm of Fresno County income: seasonal jobs, packing houses, family farms and labor contractors. Getting two years of uneven earnings documented properly is the skill buyers need most from a loan officer here.",
    "Smaller towns outside Fresno and Clovis may qualify for USDA loans, which many buyers have never heard of. YPN USA is based a short drive south, in Dinuba.",
  ],
};

/** Local notes for a metro report: written here, or carried over from the county page it absorbed. */
export function metroLocalNotes(m: { slug: string; countyPage?: string | null }): readonly string[] {
  return NOTES[m.slug] ?? METRO_MARKETS.find((x) => metroPath(x) === m.countyPage && metroPath(x) in CONSOLIDATED)?.localNotes ?? [];
}
