/**
 * California's Central Valley markets for the /territories pages (audience: licensed mortgage
 * loan officers and branch managers, never borrowers).
 *
 * Rules for this file, the same as content-drafts/location-template.md:
 * - Every number on a page comes from data already in this repo (HMDA county report, Census ACS,
 *   Census population estimates) or from COUNTY_LIMITS below. Copy uses {tokens} so a figure is
 *   never typed twice. No sale prices, lead counts, search volumes or rankings: we do not have them.
 * - ZIP code lists hold only residential ZIP codes that have Census data here. Visalia, Clovis and
 *   Merced have three; Kingsburg has one. Do not pad a list with ZIP codes from other towns.
 * - Whether a ZIP code is open is never written here. Pages ask the ledger live.
 * - To add a city: add its county to COUNTY_LIMITS from the two official sources, write its own
 *   copy, and run the tests. src/lib/territories.test.ts fails a page that shares too much text
 *   with another.
 */
import { TOWN_CITIES } from "./ca-central-valley-towns";
import type { CountyLimits, TerritoryCity } from "./types";

export const LIMIT_SOURCES = {
  conforming: { name: "FHFA conforming loan limit values", url: "https://www.fhfa.gov/data/conforming-loan-limit" },
  fha: { name: "HUD FHA mortgage limits lookup", url: "https://entp.hud.gov/idapp/html/hicostlook.cfm" },
} as const;

/**
 * One-unit limits by county FIPS code.
 * Kern, Stanislaus, San Joaquin and Merced: read on 2026-12-15 from FHFA's 2026 and 2027 county
 * files (fullcountyloanlimitlist<year>_hera-based_final_flat.csv) and from HUD's lookup for
 * CY2026 and CY2027. Tulare and Fresno: the figures already in src/content/zip-flagship.ts.
 * San Joaquin's FHA limit is above the national floor and the same in both years; Stanislaus was
 * above the floor in 2026 and is at it in 2027. Do not assume the floor for a new county.
 */
export const COUNTY_LIMITS: Readonly<Record<string, CountyLimits>> = {
  "06107": { county: "Tulare County", checkedOn: "2026-12-13", years: [{ year: 2026, conforming: 832_750, fha: 541_287 }, { year: 2027, conforming: 855_400, fha: 556_010 }] },
  "06019": { county: "Fresno County", checkedOn: "2026-12-13", years: [{ year: 2026, conforming: 832_750, fha: 541_287 }, { year: 2027, conforming: 855_400, fha: 556_010 }] },
  "06029": { county: "Kern County", checkedOn: "2026-12-15", years: [{ year: 2026, conforming: 832_750, fha: 541_287 }, { year: 2027, conforming: 855_400, fha: 556_010 }] },
  "06099": { county: "Stanislaus County", checkedOn: "2026-12-15", years: [{ year: 2026, conforming: 832_750, fha: 545_100 }, { year: 2027, conforming: 855_400, fha: 556_010 }] },
  "06077": { county: "San Joaquin County", checkedOn: "2026-12-15", years: [{ year: 2026, conforming: 832_750, fha: 678_500 }, { year: 2027, conforming: 855_400, fha: 678_500 }] },
  "06047": { county: "Merced County", checkedOn: "2026-12-15", years: [{ year: 2026, conforming: 832_750, fha: 541_287 }, { year: 2027, conforming: 855_400, fha: 556_010 }] },
};

export const CA_STATE = {
  slug: "ca",
  code: "CA",
  name: "California",
  region: "California's Central Valley",
} as const;

export const CA_CENTRAL_VALLEY: readonly TerritoryCity[] = [
  {
    slug: "visalia",
    city: "Visalia",
    stateSlug: "ca",
    stateCode: "CA",
    county: "Tulare County",
    countyFips: "06107",
    reportSlug: "tulare-county-ca",
    zips: [
      { zip: "93277", area: "south and west Visalia" },
      { zip: "93291", area: "northwest Visalia and nearby unincorporated Tulare County" },
      { zip: "93292", area: "northeast Visalia" },
    ],
    nearby: ["Tulare", "Exeter", "Farmersville", "Dinuba", "Hanford"],
    cardBlurb: "Tulare County's seat. FHA and VA carry a third of the county's loans.",
    intro:
      "Visalia is the Tulare County seat and the largest city between Fresno and Bakersfield. Lenders closed {total24} home loans in the county in 2024, up from {total23} the year before, and a loan officer who holds a Visalia ZIP code on YPN USA is the only YPN USA loan officer borrowers from that ZIP code are routed to.",
    local: [
      "Income here is tied to the land more than in most California markets. Dairy, citrus and packing-house work, plus the trucking and equipment trades around them, mean a Visalia file often has seasonal hours, overtime that moves with the harvest, or a self-employed grower or hauler on the application. A loan officer who can explain what two years of that income looks like on paper earns the borrower's trust at the first conversation.",
      "Government lending is a bigger part of the county's business than anywhere else on this list: FHA was {fhaPct}% of {county} loans in 2024 and VA another {vaPct}%. Buyers also weigh the city against Tulare, Exeter and Farmersville, where the same payment buys a different house, so the first question is often about a town as much as a loan.",
    ],
    faq: [
      {
        q: "Which Visalia ZIP codes can a loan officer hold on YPN USA?",
        a: "The three residential Visalia ZIP codes are 93277 (south and west Visalia), 93291 (northwest Visalia) and 93292 (northeast Visalia). Each can be held by one YPN USA loan officer at a time. Check any of them on this page to see whether it is open right now.",
      },
      {
        q: "Does YPN USA cover the towns around Visalia?",
        a: "Yes. Tulare, Exeter, Farmersville, Dinuba and Hanford have their own ZIP codes, and each can be held separately. This page lists only the ZIP codes inside Visalia so the numbers stay accurate for the city.",
      },
    ],
  },
  {
    slug: "clovis",
    city: "Clovis",
    stateSlug: "ca",
    stateCode: "CA",
    county: "Fresno County",
    countyFips: "06019",
    reportSlug: "fresno-county-ca",
    zips: [
      { zip: "93611", area: "north and east Clovis" },
      { zip: "93612", area: "central Clovis, around Old Town" },
      { zip: "93619", area: "east Clovis, including Loma Vista and Harlan Ranch" },
    ],
    nearby: ["Fresno", "Sanger", "Fowler", "Madera"],
    cardBlurb: "Fresno County's move-up market, built around Clovis Unified schools.",
    intro:
      "Clovis sits on Fresno's northeast edge and runs as its own market. In ZIP code {topZip} the Census puts the median owner-occupied home value at {topZipValue} with {topZipOwner}% of homes owner-occupied, which makes east Clovis one of the most purchase-driven territories a loan officer can hold in {county}.",
    local: [
      "Ask a Clovis buyer why they are looking and the answer is usually a school boundary. Clovis Unified draws families out of Fresno, and the newer master-planned neighborhoods in Loma Vista and Harlan Ranch were built for exactly that move. These are move-up purchases: there is often a Fresno home to sell first, equity to carry over, and a payment that has to work on two incomes.",
      "The three ZIP codes do not behave alike. {lowZip}, around Old Town, has a median value of {lowZipValue} and only {lowZipOwner}% owner occupancy, so it has more first-time buyers and more renters deciding whether to buy. {topZip} is the opposite. A loan officer choosing one ZIP code here is choosing which of those two conversations to have most often.",
    ],
    faq: [
      {
        q: "Which Clovis ZIP codes can a loan officer hold on YPN USA?",
        a: "Clovis has three residential ZIP codes: 93611 (north and east Clovis), 93612 (central Clovis, around Old Town) and 93619 (east Clovis, including Loma Vista and Harlan Ranch). Each can be held by one YPN USA loan officer at a time.",
      },
      {
        q: "Is Clovis counted separately from Fresno?",
        a: "Territories are held by ZIP code, not by city, so a Clovis ZIP code and a Fresno ZIP code are separate territories. The loan figures on this page are for all of Fresno County because federal loan data is published by county.",
      },
    ],
  },
  {
    slug: "bakersfield",
    city: "Bakersfield",
    stateSlug: "ca",
    stateCode: "CA",
    county: "Kern County",
    countyFips: "06029",
    reportSlug: "kern-county-ca",
    zips: [
      { zip: "93312", area: "northwest Bakersfield, the Rosedale area" },
      { zip: "93311", area: "southwest Bakersfield, around Seven Oaks and CSU Bakersfield" },
      { zip: "93314", area: "far west Bakersfield and Rosedale" },
      { zip: "93313", area: "south Bakersfield" },
      { zip: "93306", area: "northeast Bakersfield" },
    ],
    nearby: ["Oildale", "Shafter", "Delano", "Tehachapi", "Arvin"],
    cardBlurb: "The largest loan count of the six counties, with the highest VA share.",
    intro:
      "Bakersfield is the Kern County seat and the biggest market on this list by loan count: {total24} home loans closed in the county in 2024, {purchase24} of them purchases. The city has eleven residential ZIP codes with Census data; this page covers the five on the west, south and northeast sides where owner occupancy is highest.",
    local: [
      "Two industries shape a Bakersfield file. Oil and gas pay well but in cycles, with overtime, per-diem and contract work that an underwriter will want explained. Agriculture adds seasonal and self-employed income on top. Borrowers in both lines of work often earn more than their base pay suggests, and they notice quickly whether a loan officer understands that.",
      "Kern County also has the highest VA share of the six counties here, {vaPct}% of loans in 2024 against {fhaPct}% for FHA. Growth has gone west: Rosedale and the southwest around Seven Oaks hold the newer and higher-value homes, while the northeast is older and more affordable. The gap between {topZip} at {topZipValue} and {lowZip} at {lowZipValue} is the widest in the city's list.",
    ],
    faq: [
      {
        q: "Why does this page list only five Bakersfield ZIP codes?",
        a: "Bakersfield has eleven residential ZIP codes with Census data. This page shows five with high owner occupancy (93312, 93311, 93314, 93313 and 93306). Any other Bakersfield ZIP code can be checked the same way with the ZIP code box on the claim page.",
      },
      {
        q: "Are the loan figures for the city or the county?",
        a: "The county. Federal loan data is published by county, so the loan counts and loan types on this page cover all of Kern County, including Delano, Shafter, Tehachapi and Ridgecrest. The home values and owner-occupancy figures are for each Bakersfield ZIP code.",
      },
    ],
  },
  {
    slug: "modesto",
    city: "Modesto",
    stateSlug: "ca",
    stateCode: "CA",
    county: "Stanislaus County",
    countyFips: "06099",
    reportSlug: "stanislaus-county-ca",
    zips: [
      { zip: "95355", area: "east and northeast Modesto" },
      { zip: "95350", area: "central and north-central Modesto" },
      { zip: "95356", area: "north Modesto, toward Salida" },
      { zip: "95351", area: "south and west Modesto" },
      { zip: "95358", area: "west and southwest Modesto" },
    ],
    nearby: ["Ceres", "Turlock", "Riverbank", "Oakdale", "Salida"],
    cardBlurb: "Stanislaus County's seat, where home improvement loans run unusually high.",
    intro:
      "Modesto is the Stanislaus County seat, on Highway 99 between Stockton and Merced. The county closed {total24} home loans in 2024 with an average purchase loan of {purchaseAvg}, and {homeImp24} of those loans were for home improvement, a larger share than in any other county on this list.",
    local: [
      "Modesto has two kinds of buyer and they rarely overlap. One works locally, in food processing, wine, health care or the county's farms, and is buying against a Valley paycheck. The other commutes west over the Altamont Pass and arrives with a Bay Area salary and a long drive. The second group pushes prices in the north and east of the city, and the first group feels it.",
      "The home improvement number is worth a second look: {homeImpPct}% of county loans in 2024, alongside {cashout24} cash-out refinances. Owners here are staying put and borrowing against the house rather than moving. For a loan officer that is a second line of business in the same ZIP code, and one that purchase-only marketing misses.",
    ],
    faq: [
      {
        q: "Which Modesto ZIP codes does this page cover?",
        a: "Five of Modesto's seven residential ZIP codes: 95355, 95350, 95356, 95351 and 95358. The other two, 95354 and 95357, can be checked with the ZIP code box on the claim page. Each ZIP code can be held by one YPN USA loan officer at a time.",
      },
      {
        q: "Do Ceres, Turlock and Riverbank count as Modesto?",
        a: "No. They have their own ZIP codes, held separately. The loan figures on this page do include them, because federal loan data is published for Stanislaus County as a whole.",
      },
    ],
  },
  {
    slug: "stockton",
    city: "Stockton",
    stateSlug: "ca",
    stateCode: "CA",
    county: "San Joaquin County",
    countyFips: "06077",
    reportSlug: "san-joaquin-county-ca",
    zips: [
      { zip: "95209", area: "north Stockton, including Spanos Park" },
      { zip: "95219", area: "west Stockton, including Brookside" },
      { zip: "95207", area: "north-central Stockton, around Lincoln Village" },
      { zip: "95206", area: "south Stockton, including Weston Ranch" },
      { zip: "95212", area: "northeast Stockton, toward Morada" },
    ],
    nearby: ["Lodi", "Manteca", "Lathrop", "Tracy"],
    cardBlurb: "The highest loan sizes on the list, and an FHA limit of its own.",
    intro:
      "Stockton is the San Joaquin County seat and the closest of these markets to the Bay Area. Loan sizes show it: the county's average purchase loan was {purchaseAvg} in 2024, the highest of the six counties here, and its FHA limit for {limitYear} is {fhaLimit}, well above the limit in the counties to the south.",
    local: [
      "Stockton lending is commuter lending. A large share of buyers work in the Tri-Valley, the East Bay or Silicon Valley and ride the ACE train or drive the Altamont to get there. They sold or left something more expensive, they have larger down payments, and they finance conventionally: {convPct}% of county loans in 2024 were conventional, the highest share on this list, and FHA was only {fhaPct}%.",
      "That makes the higher FHA limit matter in a specific way. In most Valley counties an FHA buyer runs out of room around the mid-$500,000s. Here the limit is {fhaLimit}, so a buyer with a smaller down payment can still reach north and west Stockton. It is the one county on this list where a loan officer needs to quote a different FHA ceiling than the one next door.",
    ],
    faq: [
      {
        q: "Which Stockton ZIP codes does this page cover?",
        a: "Five of Stockton's eleven residential ZIP codes with Census data: 95209, 95219, 95207, 95206 and 95212. Any other Stockton ZIP code can be checked with the ZIP code box on the claim page. Each can be held by one YPN USA loan officer at a time.",
      },
      {
        q: "Why is the FHA limit higher in Stockton than in Modesto?",
        a: "HUD sets FHA limits by county from local home prices. San Joaquin County's limit is above the national floor, and Stanislaus County's is at the floor for 2027. The figures on this page were read from HUD's lookup; confirm the limit for the case-number date before quoting it.",
      },
    ],
  },
  {
    slug: "merced",
    city: "Merced",
    stateSlug: "ca",
    stateCode: "CA",
    county: "Merced County",
    countyFips: "06047",
    reportSlug: "merced-county-ca",
    zips: [
      { zip: "95340", area: "central and east Merced, including downtown" },
      { zip: "95348", area: "north Merced" },
      { zip: "95341", area: "south Merced" },
    ],
    nearby: ["Atwater", "Winton", "Livingston", "Chowchilla"],
    cardBlurb: "A university town with the smallest loan count and few loan officers chasing it.",
    intro:
      "Merced is the smallest county market on this list: {total24} home loans closed in {county} in 2024. Small cuts both ways. There are fewer loans to win, and far fewer loan officers marketing to the three ZIP codes that make up the city.",
    local: [
      "UC Merced changed what the north side of town is. The campus opened in 2005 and the neighborhoods between it and the older city have filled in since, with faculty and staff buyers, parents buying for students, and small investors buying rentals near campus. South of Highway 99 the housing is older and cheaper, and the buyers are more often local families using FHA.",
      "FHA was {fhaPct}% of county loans in 2024, close to Tulare and Kern, and the average FHA loan was {fhaAvg}. Merced also sits where Highway 140 leaves for Yosemite, and a steady trickle of buyers is priced out of Modesto and Turlock to the north. Their question is whether the longer drive is worth the lower payment, and it helps to have the numbers for both.",
    ],
    faq: [
      {
        q: "Which Merced ZIP codes can a loan officer hold on YPN USA?",
        a: "Merced has three residential ZIP codes with Census data: 95340 (central and east Merced), 95348 (north Merced) and 95341 (south Merced). Each can be held by one YPN USA loan officer at a time. The UC Merced campus has its own ZIP code, 95343, with no homes to finance.",
      },
      {
        q: "Is Atwater part of the Merced territory?",
        a: "No. Atwater, Winton and Livingston have their own ZIP codes, held separately. The loan figures on this page do include them, because federal loan data is published for Merced County as a whole.",
      },
    ],
  },
  {
    slug: "kingsburg",
    city: "Kingsburg",
    stateSlug: "ca",
    stateCode: "CA",
    county: "Fresno County",
    countyFips: "06019",
    reportSlug: "fresno-county-ca",
    zips: [{ zip: "93631", area: "Kingsburg, between Fresno and Visalia" }],
    nearby: ["Selma", "Reedley", "Dinuba", "Traver", "Hanford"],
    cardBlurb: "One ZIP code on Highway 99 where Fresno, Tulare and Kings counties meet.",
    intro:
      "Kingsburg is a town with one ZIP code. All of it is 93631, on Highway 99 at the southern tip of Fresno County, where the Tulare and Kings county lines meet. The Census counts {topZipPop} people in the ZIP code, {topZipOwner}% of homes owner-occupied and a median home value of {topZipValue}. Whoever holds 93631 on YPN USA holds the whole town.",
    local: [
      "Kingsburg is the Swedish Village, with the Dala horses downtown and a raisin plant that has anchored the local payroll for generations. People who buy here tend to stay, and a good share of the business is repeat and referral: the same families, the same Realtors, the same handful of loan officers they already know. A newcomer does not win this town with ads. They win it by being the one who answers.",
      "The town's position does the rest. A Kingsburg buyer may work in Fresno, Visalia or Hanford, and homes just outside the city limits can fall in a different county with the same ZIP code. County decides property tax bills and some program rules, so confirm the county for the address before quoting anything. The loan figures on this page are for Fresno County, where the city itself sits.",
    ],
    faq: [
      {
        q: "Why does Kingsburg have only one ZIP code on this page?",
        a: "Because the town has one: 93631. We do not pad the list with ZIP codes from Selma, Reedley or Dinuba, which are separate territories. One YPN USA loan officer can hold 93631 at a time.",
      },
      {
        q: "Which county's loan limits apply in Kingsburg?",
        a: "The city of Kingsburg is in Fresno County. Parts of ZIP code 93631 outside the city reach into Tulare and Kings counties. All three counties have the same conforming and FHA limits for 2026 and 2027, but confirm the county for the property address, since it also decides the tax bill.",
      },
    ],
  },
  // Tulare, Dinuba and Reedley: see ca-central-valley-towns.ts.
  ...TOWN_CITIES,
];

export function getTerritoryCity(slug: string): TerritoryCity | undefined {
  return CA_CENTRAL_VALLEY.find((city) => city.slug === slug);
}
