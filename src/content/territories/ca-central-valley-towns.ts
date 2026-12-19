/**
 * Markets added to the /territories pages after the first seven: the single-ZIP-code towns of
 * Tulare and Dinuba (Tulare County) and Reedley (Fresno County), and the city of Fresno (five of
 * its ZIP codes, added 2026-12-18). Kept in one file so a town's city
 * page, guide paragraphs, closing paragraphs and headings can be read and changed together.
 *
 * The rules are the ones at the top of ca-central-valley.ts and ca-central-valley-spokes.ts: every
 * figure is a {token} filled from data in this repo, each town's wording is its own (the test in
 * src/lib/territories.test.ts fails a page that shares too much with another), and nothing here
 * promises leads, loans, income or approval, or quotes a rate.
 *
 * Both counties already have loan limits in COUNTY_LIMITS and a county loan report, so no figure
 * was added for these towns. Hanford is not here: it needs Kings County's limits read from FHFA
 * and HUD first, and Kings County's VA share, growth and loan count would make three comparisons
 * on the Bakersfield, Visalia and Merced pages untrue until they are reworded.
 */
import type { SpokeCopy, TerritoryCity } from "./types";

/**
 * The founder's "Written & Reviewed by" card and author credit went on the first 28 guides because
 * he read them (2026-12-15). He has not read these towns' guides yet, so they are published under
 * the company's name with their own date and without his card. When he has read a town's guides,
 * put the date he read them here in place of null (for example "2026-12-20"). The byline and card
 * then appear with that date as the review date, and the publication date stays as it is.
 */
export const TOWN_FOUNDER_REVIEWED_ON: Readonly<Record<string, string | null>> = { tulare: null, dinuba: null, reedley: null, fresno: null };
export const TOWN_GUIDES_PUBLISHED_ON = "2026-12-16";

export const TOWN_CITIES: readonly TerritoryCity[] = [
  {
    slug: "tulare",
    city: "Tulare",
    stateSlug: "ca",
    stateCode: "CA",
    county: "Tulare County",
    countyFips: "06107",
    reportSlug: "tulare-county-ca",
    zips: [{ zip: "93274", area: "the city of Tulare and the farmland around it" }],
    nearby: ["Visalia", "Farmersville", "Tipton", "Pixley", "Woodville"],
    cardBlurb: "The whole city in one ZIP code, a short drive south of Visalia.",
    intro:
      "Tulare is the second-largest city in Tulare County and, unlike Visalia, it fits in a single residential ZIP code. The Census counts {topZipPop} people in {topZip}, with {topZipOwner}% of homes owner-occupied and a median home value of {topZipValue}. One YPN USA loan officer can hold that ZIP code at a time, which means one loan officer for the city.",
    local: [
      "Tulare is a dairy town in a dairy county. The milk and cheese plants, the feed and equipment dealers and the haulers that serve them set the rhythm of local paychecks, and each February the World Ag Expo fills the International Agri-Center on the south side of town. For a loan file that means shift work with overtime, owner-operators with their own trucks and families whose income comes from a herd. Underwriters ask for the history behind those earnings, and borrowers remember who explained it without making them feel like a problem.",
      "Price is the other half of the story. Many buyers look at Tulare and Visalia in the same week and choose on payment. The Census median home value in {topZip} is {topZipValue}, about {fhaHeadroomTop} under the {limitYear} FHA limit, and FHA was {fhaPct}% of {county} loans in 2024. The loan figures on this page are for the whole county, because federal data is not published by city.",
    ],
    faq: [
      {
        q: "How many ZIP codes does Tulare have on YPN USA?",
        a: "One. Residential addresses in the city of Tulare use 93274, and it also covers farmland around the city. P.O. box ZIP codes are not territories. One YPN USA loan officer can hold 93274 at a time.",
      },
      {
        q: "Is a Tulare territory the same as a Tulare County territory?",
        a: "No. Territories are held by ZIP code. 93274 is the city of Tulare and the land around it. Visalia, Dinuba, Porterville and the other towns in Tulare County have their own ZIP codes, and each is held separately.",
      },
    ],
  },
  {
    slug: "dinuba",
    city: "Dinuba",
    stateSlug: "ca",
    stateCode: "CA",
    county: "Tulare County",
    countyFips: "06107",
    reportSlug: "tulare-county-ca",
    zips: [{ zip: "93618", area: "Dinuba and the vineyards and orchards around it" }],
    nearby: ["Reedley", "Orosi", "Cutler", "Sultana", "Kingsburg"],
    cardBlurb: "Northern Tulare County, minutes from the Fresno County line. One ZIP code.",
    intro:
      "Dinuba sits at the north end of Tulare County, a few miles from Reedley and the Fresno County line. The whole city is ZIP code {topZip}: {topZipPop} people by the Census count, {topZipOwner}% of homes owner-occupied and a median home value of {topZipValue}. One YPN USA loan officer can hold it at a time.",
    local: [
      "Work in Dinuba is food. Ruiz Foods makes frozen meals here and is one of the area's largest employers, a large retail distribution center sits on the edge of town, and the vineyards and orchards around the city feed packing sheds through the summer and fall. Many households combine a year-round plant job with seasonal work, and some applicants are paid by more than one employer in a year. A loan officer here spends real time on employment history, and borrowers notice when it is handled with respect.",
      "Dinuba buyers also live with a county line. Reedley, the nearest larger town, is in Fresno County, and families move between the two for work, school and church. The loan limits are the same on both sides for {limitYear}, at {confLimit} conforming and {fhaLimit} FHA, but tax bills and county offices differ. The loan counts on this page are for {county}, where FHA was {fhaPct}% of loans in 2024.",
    ],
    faq: [
      {
        q: "Which ZIP code covers Dinuba?",
        a: "Dinuba's residential ZIP code is 93618. It takes in the city and the farmland around it. Orosi, Cutler and Sultana have ZIP codes of their own and are separate territories. One YPN USA loan officer can hold 93618 at a time.",
      },
      {
        q: "Is Dinuba counted with Fresno County or Tulare County?",
        a: "Tulare County. Dinuba is close to the Fresno County line and to Reedley, but the city is in Tulare County, so the loan figures and loan limits on this page are Tulare County's. Reedley has its own page with Fresno County figures.",
      },
    ],
  },
  {
    slug: "reedley",
    city: "Reedley",
    stateSlug: "ca",
    stateCode: "CA",
    county: "Fresno County",
    countyFips: "06019",
    reportSlug: "fresno-county-ca",
    zips: [{ zip: "93654", area: "Reedley, on the Kings River, and the orchards around it" }],
    nearby: ["Dinuba", "Parlier", "Orange Cove", "Sanger", "Kingsburg"],
    cardBlurb: "A Kings River college town in Fresno County's fruit belt. One ZIP code.",
    intro:
      "Reedley is in southeastern Fresno County, on the Kings River, southeast of the city of Fresno. It has one residential ZIP code, {topZip}, with {topZipPop} people by the Census count, a median home value of {topZipValue} and {topZipOwner}% of homes owner-occupied. A loan officer who holds {topZip} on YPN USA holds the town.",
    local: [
      "Reedley calls itself the World's Fruit Basket, and the name is earned: peaches, plums, nectarines and grapes are grown, packed and shipped from here. Reedley College adds instructors and staff to the mix of growers, packers and the trades that serve them. The result is a town with two kinds of borrower side by side: salaried employees with simple files, and farm families whose tax returns need a patient reader.",
      "The numbers on this page need one caution. Federal loan data is published for {county}, and Fresno is most of it: {total24} loans in 2024. Reedley is a small part of that total and does not behave like the city. Its buyers compare it with Dinuba, Kingsburg and Sanger, not with north Fresno, and the Census median for {topZip} is a better guide to local prices than any county average.",
    ],
    faq: [
      {
        q: "Does Reedley have more than one ZIP code?",
        a: "Not for homes. Residential addresses in Reedley use 93654, which also reaches into the orchards and vineyards around the city. Parlier, Orange Cove and Dinuba have their own ZIP codes and are separate territories. One YPN USA loan officer can hold 93654 at a time.",
      },
      {
        q: "Why are the loan figures on this page for Fresno County?",
        a: "Because federal HMDA data is published by county, not by city. Reedley is in Fresno County, so the loan counts, loan types and limits shown are the county's. The home value, owner occupancy and population figures are for ZIP code 93654 itself.",
      },
    ],
  },
  {
    slug: "fresno",
    city: "Fresno",
    stateSlug: "ca",
    stateCode: "CA",
    county: "Fresno County",
    countyFips: "06019",
    reportSlug: "fresno-county-ca",
    // Fresno has about twenty residential ZIP codes and a city page lists at most five. These five
    // span the city's price range and its four sides. The rest can be checked on /claim-territory.
    zips: [
      { zip: "93711", area: "northwest Fresno, around Bullard and Fig Garden Loop" },
      { zip: "93720", area: "north Fresno, around Woodward Park" },
      { zip: "93730", area: "far north Fresno, along the San Joaquin River bluffs" },
      { zip: "93722", area: "west of Highway 99" },
      { zip: "93727", area: "east Fresno, including Sunnyside" },
    ],
    nearby: ["Clovis", "Sanger", "Kerman", "Madera", "Fowler"],
    cardBlurb: "The Central Valley's largest city. Five ZIP codes, from west of Highway 99 to the river bluffs.",
    intro:
      "Fresno is the largest city in the Central Valley and the seat of {county}, and it is far too big to be one territory. This page covers five of its residential ZIP codes, home to {zipPop} people between them. They run from {lowZip}, west of Highway 99, where the Census median home value is {lowZipValue}, to {topZip} on the northern bluffs above the San Joaquin River, where it is {topZipValue} and {topZipOwner}% of homes are owner-occupied.",
    local: [
      "Most of the county's loan data is Fresno's. {county} closed {total24} home loans in 2024, and the city is the largest part of that count, so the county figures on this page describe Fresno more closely than they describe any of the smaller towns around it. Purchases were {purchase24} of those loans, and FHA was {fhaPct}% of the total.",
      "The five ZIP codes here are different markets. {topZip} and ZIP code 93720, at the north end, are newer, more expensive and largely owner-occupied, and parts of both are served by Clovis Unified schools, which agents mention early. ZIP code 93711, in the northwest, is older and long settled. {lowZip}, west of Highway 99, and ZIP code 93727, on the east side, have lower median values, and a first purchase is within reach of more households there.",
      "Fresno's large employers include its hospital systems, its school districts, city and county government and California State University, Fresno, alongside the packing, processing and trucking firms that serve the farms around the city. For a loan officer that means a mix of salaried files and seasonal or overtime income whose history has to be documented.",
    ],
    faq: [
      {
        q: "Which Fresno ZIP codes are on this page?",
        a: "Five: 93711 (northwest Fresno), 93720 (north Fresno around Woodward Park), 93730 (far north Fresno along the San Joaquin River bluffs), 93722 (west of Highway 99) and 93727 (east Fresno, including Sunnyside). Fresno has other residential ZIP codes that are not listed here. You can check any of them on the ZIP code check page.",
      },
      {
        q: "Are Fresno and Clovis the same territory?",
        a: "No. Territories are held by ZIP code. Fresno's ZIP codes and Clovis's ZIP codes are separate, even where a Fresno address is in the Clovis Unified School District. Both cities are in Fresno County, so the county loan figures and loan limits on the two pages are the same.",
      },
    ],
  },
];

/** The four main paragraphs of each guide, in the order of TOWN_SPOKE_HEADINGS. */
export const TOWN_SPOKE_COPY: Readonly<Record<string, SpokeCopy>> = {
  tulare: {
    "mlo-market-share": [
      "Federal loan data stops at the county line, so there is no official count of loans closed in the city of Tulare. What exists is {county}: {total24} home loans in 2024, against {total23} in 2023. Tulare is one of several cities inside that number, along with Visalia, Porterville and Dinuba. Treat the county total as the outer edge of the market. It is not a figure for the town.",
      "The city itself is easier to reason about than most, because it has one residential ZIP code. {topZip} holds {zipPop} residents by the Census count, and {topZipOwner}% of its homes are owner-occupied. A loan officer does not need a data service to estimate share here. Count your own closings with a 93274 property address last year. That number, set beside what you hear from two or three local title officers, is a fair reading of where you stand.",
      "The county mix says who was borrowing. Purchases were {purchase24} of the 2024 total, up {purchaseChange} on the year before. FHA was {fhaPct}% of all loans and conventional {convPct}%. Home improvement loans came to {homeImp24} and cash-out refinances to {cashout24}. In a town where most homes are owned by the people living in them, those last two are worth attention. A dairy family that bought years ago is more likely to add a room than to move.",
      "Then there is Visalia, a few miles north. Buyers shop both cities, and so do lenders, which means much of the advertising a Tulare borrower sees is written for somewhere else. A loan officer whose page, phone number and examples are plainly about Tulare stands out for a simple reason: few bother. Being specific to the town costs nothing, and it is the one advantage a large lender's regional campaign cannot copy.",
    ],
    "county-loan-limits": [
      "A Tulare address is a {county} address, so the {limitYear} one-unit limits are {confLimit} for a conforming loan and {fhaLimit} for FHA. Both are the standard figures for the year. Nothing about them is special to Tulare. Look them up on the FHFA and HUD sites each January all the same, since a limit quoted from memory is how a wrong number ends up in an email to a borrower.",
      "Set those limits beside the town's home values and the gap is wide. The Census median home value in {topZip} is {topZipValue}, roughly {fhaHeadroomTop} below the FHA figure. FHA loans across the county averaged {fhaAvg} in 2024. So for the ordinary Tulare purchase, loan size is not the obstacle. Down payment, reserves and the monthly payment decide the file long before the cap comes into view.",
      "The cases that need care are on the edge of town. ZIP code {topZip} takes in working farmland, and a property there may come with a milking barn, a shop, a second dwelling for a relative or more acreage than a residential loan is meant for. Whether it can be financed as a home turns on what the appraiser finds and on the loan type's own rules. Ask what is on the parcel before anyone talks about limits.",
      "Timing is the last detail. A conforming limit is applied by the date the loan is delivered, and an FHA limit by the date the case number is assigned. A purchase written in December and closed in January can therefore fall under either year. In Tulare that rarely changes the outcome, because prices sit so far under both figures. It still belongs in your notes, so the number on the disclosure matches the year that governs the file.",
    ],
    "realtor-referral-networking": [
      "Plenty of agents who sell in Tulare also sell in Visalia, and many keep an office there. Their regular lender is often a Visalia loan officer who treats Tulare as an extension of the same market. That leaves room for someone who knows Tulare as its own place: which neighborhoods are older, where the newer subdivisions have gone in, and how a buyer paid by a dairy or a processing plant documents income.",
      "Most agents will not change lenders because you asked. They try someone new when a buyer has a question on a Saturday evening and nobody picks up. Cerebro covers that hour. On your YPN USA page it answers in plain language, asks the buyer's goal, timeline and price range with consent, and sends you the exchange with a summary. You phone the buyer in the morning knowing what they asked, and the agent hears that someone responded.",
      "Bring agents something they can use with every client. The YPN USA mortgage calculator can be placed on a partner's website at no cost, carrying your name and NMLS number. For an agent with listings in {topZip}, where the Census median home value is {topZipValue}, it gives visitors a way to estimate a payment on the listing page itself. It is a consumer tool, offered freely, and it asks nothing of the agent in return.",
      "Know where the line is before you offer more. Section 8 of RESPA prohibits giving or accepting a thing of value in exchange for referring settlement business. Quick answers and a free consumer tool are service. Paying for an agent's signs, mailers or online ads is a different matter and can be a violation depending on how it is set up. Take any shared-cost idea to your compliance officer first, and get the answer in writing.",
    ],
    "zip-code-lead-economics": [
      "The choice in Tulare is simpler than in a city with several ZIP codes. There is one, {topZip}, and it holds {zipPop} residents by the Census count. A paid plan includes one ZIP code, so a single plan covers the city. Borrowers who come through YPN USA pages for {topZip} are routed to the loan officer who holds it and to no other YPN USA loan officer.",
      "Now the cost side, with the inputs in view. Plans are {pricePro}, {priceGrowth} or {priceExclusive} a month, which is {annualPro}, {annualGrowth} or {annualExclusive} over a year. The average purchase loan in {county} in 2024 was {purchaseAvg}. Using a commission of one percent purely as an example, that is about {grossPerLoan} gross on an average closing. A year of the plan is covered by {loansPro}, {loansGrowth} or {loansExclusive} such closings. This is division, and it says nothing about how many closings a territory will bring.",
      "The county average deserves a second look before you rely on it. It blends Visalia, Tulare, Porterville and the foothill towns. The Census median home value in {topZip} is {topZipValue}, so a typical Tulare purchase may be smaller than the county figure suggests. Run the same sum with your own average loan on Tulare files and your own compensation. If the answer is still a small number of closings, the fixed cost is modest relative to one loan.",
      "Some loan officers weigh Tulare against a Visalia ZIP code. Visalia has three, so holding the whole city takes three territories. Tulare takes one. The trade is reach against focus: a Visalia ZIP code sits in the larger city, while 93274 gives you every residential address in a city of its own. If you live or keep an office in Tulare, the single ZIP code is usually the more natural place to start.",
    ],
  },
  dinuba: {
    "mlo-market-share": [
      "Nobody publishes a loan count for Dinuba. Federal data reports {county} as a whole, {total24} home loans in 2024 and {total23} the year before, and Dinuba is a small corner of it at the county's northern end. A loan officer who quotes the county number as the local market is overstating it many times over. The honest starting point is the ZIP code: {zipPop} residents in {topZip} by the Census count.",
      "Of the homes in that ZIP code, {topZipOwner}% are lived in by their owners. The rest are rented, and in a farm town a good share of renters have steady work and have never been shown what buying would take. That group is the part of the market no agent is calling. It does not appear in any share figure, because those borrowers have not applied anywhere yet.",
      "County-wide, purchases made up {purchase24} of the loans closed in 2024, and FHA accounted for {fhaPct}% of everything. The average FHA loan was {fhaAvg}. With a Census median home value of {topZipValue} in {topZip}, Dinuba prices sit below that average, which points to buyers with modest down payments for whom the monthly payment is the whole question. A loan officer comfortable with FHA and with down payment assistance is working with the grain of the town.",
      "Share here also crosses a line on the map. People who work in Dinuba live in Reedley, Orosi and Cutler, and the reverse. A borrower you meet through a Dinuba employer may buy in Fresno County. Keep your own tally by where the property is, and you will see quickly whether your business is a Dinuba business or a wider one that happens to start here.",
    ],
    "county-loan-limits": [
      "Dinuba is in {county}, and for {limitYear} that means a one-unit conforming limit of {confLimit} and an FHA limit of {fhaLimit}. The Census median home value in {topZip} is {topZipValue}. A typical house in town is about {fhaHeadroomTop} beneath the FHA figure, which is a wide cushion. For most buyers the limit will never come up unless they ask.",
      "They often do ask, because of Reedley. A family comparing a house in Dinuba with one a few miles north wants to know whether crossing into Fresno County changes what they can borrow. For {limitYear} it does not: both counties carry the same conforming and FHA limits. Say so, and then mention what does change, which is the property tax bill and the county that records the deed.",
      "What holds a Dinuba purchase back is rarely the size of the loan. FHA loans in the county averaged {fhaAvg} in 2024, well under the cap. The working questions are how much the household has saved, how its income is documented and what payment it can carry through a slow season. A first conversation that covers those three things is worth more to the borrower than any recital of limits.",
      "Outside the city streets, {topZip} is vineyards and orchards. A home there may sit on producing land, share a well, or come with a packing shed or equipment barn. Loan types differ on how much land and what kind of buildings a residential loan can include, and the appraisal carries a lot of weight. Find out what the parcel is used for before the offer is written.",
    ],
    "realtor-referral-networking": [
      "Few agents work only in Dinuba. Most who list here also sell in Reedley, Orosi and Kingsburg, which puts them in two counties in the same week. They value a lender who does not flinch at that: one who knows the limits match, knows which title and escrow offices handle each side, and can tell a buyer what a move across the line does to the tax bill.",
      "Their buyers tend to ask questions late. Someone who finishes a shift at a plant or comes in from the fields looks at listings in the evening and wants an answer then. Cerebro replies on your YPN USA page whenever they write, asks about goal, timeline and price range with their consent, and passes you a summary. By the time the agent follows up the next day, the buyer has already heard from your side.",
      "Agents with their own websites can add the YPN USA mortgage calculator at no charge, with your name and NMLS number displayed. In a ZIP code where the Census median home value is {topZipValue} and {topZipOwner}% of homes are owner-occupied, a payment estimate beside a listing helps a renter see whether buying is within reach. The agent gets a useful page and their visitors get a number to think about.",
      "Stay well inside RESPA while you do it. Section 8 forbids paying or receiving anything of value for a referral of settlement business. Helping an agent's buyers promptly is fine. Covering the agent's marketing costs, or trading favors that have a dollar value, may not be. If an agent proposes splitting the cost of anything, pause and ask your compliance officer how it would need to be structured, if it can be done at all.",
    ],
    "zip-code-lead-economics": [
      "A Dinuba territory is ZIP code {topZip} and nothing else: {zipPop} residents by the Census count, most of them in the city and the rest on the land around it. One paid plan includes one ZIP code, so one plan is the whole town. The loan officer who holds it is the only one on YPN USA that borrowers from YPN USA pages for that ZIP code are sent to.",
      "Against that, the cost. The three plans are {pricePro}, {priceGrowth} and {priceExclusive} a month, or {annualPro}, {annualGrowth} and {annualExclusive} for twelve months. {county}'s average purchase loan in 2024 was {purchaseAvg}, and one percent of that, taken only as an example, is about {grossPerLoan}. On those inputs {loansPro}, {loansGrowth} and {loansExclusive} average closings would pay for a year of each plan. That is a break-even figure. It does not forecast any closings.",
      "Be careful with the county average in a town like this. The Census median home value in {topZip} is {topZipValue}, below the county's average purchase loan, so a Dinuba file is likely to be smaller than the example. Redo the sum with a loan size you have actually closed here. The count needed to cover the plan may rise a little, and you should know that number before you start, since it is yours and the example's is not.",
      "Dinuba also makes sense alongside its neighbors. Reedley and Kingsburg each have a single ZIP code and a page of their own, and additional ZIP codes can be added to a paid plan as paid add-ons when they are open. A loan officer who already works the towns around the Fresno and Tulare county line may be covering this ground anyway. Check each ZIP code on its own, because each is open or held separately.",
    ],
  },
  reedley: {
    "mlo-market-share": [
      "{county} closed {total24} home loans in 2024, up {totalChange} from {total23}. Reedley's portion of that is small, and no federal table says how small, because the data is not broken out below the county. A Reedley loan officer who measures against the county is measuring against the city of Fresno. It is more useful to set the county figure to one side and look at what is known about the town.",
      "What is known comes from the Census. ZIP code {topZip} has {zipPop} residents. The median home value is {topZipValue} and {topZipOwner}% of homes are owner-occupied. Those three figures describe a place of settled households with a real rental population next to them. Both are potential borrowers, for different reasons, and neither is being counted in anyone's market share report.",
      "For the owners, think about equity. Across the county, cash-out refinances numbered {cashout24} in 2024 and home improvement loans {homeImp24}, which is {homeImpPct}% of all loans closed. Many Reedley families stay put, in houses bought years ago at lower prices. When they borrow, it is often to add on, to help a grown child, or to put money into the farm. Those loans go to the lender they already know.",
      "Then ask who else is paying attention. Lenders based in Fresno and Clovis advertise to the metro area, and their messages seldom mention Reedley by name. Local competition is a few loan officers and the branches in town. In that setting, share is less a percentage than a question of whether your name is one of the three or four people think of. That can be built in a year or two of steady work.",
    ],
    "county-loan-limits": [
      "Reedley is a Fresno County city, so its {limitYear} limits are the county's: {confLimit} for a one-unit conforming loan and {fhaLimit} for FHA. They are the same figures that apply in Fresno and Clovis. The difference is in how they relate to local prices. In east Clovis, home values press against the FHA limit. In Reedley they do not come close.",
      "The Census median home value in {topZip} is {topZipValue}, which leaves about {fhaHeadroomTop} of room under the FHA cap. County-wide, the average FHA loan in 2024 was {fhaAvg}. A Reedley buyer using FHA is very unlikely to be stopped by the limit. What decides the purchase is the down payment and whether the payment fits a household budget, and that is where the first conversation should go.",
      "Limits matter less here than the property itself. {topZip} includes homes near the Kings River and homes surrounded by orchards. A lender will want to know whether a parcel is in a mapped flood zone, whether the land is producing income, and what buildings stand on it besides the house. Each of those can change which loan types are available or add a requirement such as flood insurance. Ask early, and confirm with the appraisal.",
      "Rural loan programs come up often in a town this size. USDA eligibility is set property by property on the agency's own map and cannot be read from a ZIP code, so a Reedley address may or may not qualify. It is also a small program locally, with {usdaCount} USDA loans among the {total24} closed in {county} in 2024. Look up the exact address before you mention it to a borrower as a possibility.",
    ],
    "realtor-referral-networking": [
      "A Reedley agent's territory usually runs past the city limits to Dinuba, Parlier, Orange Cove and Kingsburg. They are in two counties and several school districts in a normal week, and they have a lender or two they trust. To be added to that short list, be useful on the files that give them trouble: a house on acreage, a self-employed grower, a buyer relocating for a job at the college on a fixed start date.",
      "Speed is the other way in. A buyer who tours a house on Sunday afternoon often writes with a financing question that evening. On your YPN USA page, Cerebro answers at once, asks for goal, timeline and price range with consent, and gives you the conversation and a summary. You open Monday with a prepared call, and the agent learns their client was looked after before the office opened.",
      "Offer agents the embeddable mortgage calculator from YPN USA for their sites. It is free and shows your name and NMLS number. With a Census median home value of {topZipValue} in {topZip}, a visitor can test a payment against a real listing price and decide whether to call. Agents like tools that keep people on their page, and this one puts your details in front of every buyer who uses it.",
      "Be strict about RESPA. Section 8 makes it unlawful to give or receive anything of value for the referral of settlement business. Good service is allowed. So is a consumer tool provided at no charge. Gifts, paid advertising for an agent, or a share of their expenses can all be problems. In a town where business and friendship overlap, ask your compliance officer before doing a favor that has a price tag.",
    ],
    "zip-code-lead-economics": [
      "In Reedley the territory and the town are the same thing. ZIP code {topZip} covers the city's homes and the farmland around it, {zipPop} residents in all by the Census count, and a paid plan includes one ZIP code. There is nothing to choose between. One YPN USA loan officer holds {topZip}, and borrowers who arrive through YPN USA pages for it are routed to that person alone.",
      "Here is what it costs and what would cover it. Plans run {pricePro}, {priceGrowth} or {priceExclusive} a month: {annualPro}, {annualGrowth} or {annualExclusive} a year. The only loan figures available are for {county}, where the average purchase loan in 2024 was {purchaseAvg}. One percent of that, used strictly as an example, comes to about {grossPerLoan}. So {loansPro}, {loansGrowth} or {loansExclusive} average closings cover a year. That is break-even division on stated inputs and no kind of forecast.",
      "That county figure flatters the math a little. It is dominated by Fresno and Clovis, where loans are larger. The Census median home value in {topZip} is {topZipValue}, under the county's average purchase loan, so a Reedley closing will often be smaller than the example. Substitute a loan amount from your own Reedley files, and your own compensation, before you treat the break-even count as yours.",
      "A Reedley territory suits a particular loan officer: one who lives in or near town, already knows some of its agents, and wants a low fixed cost for being easy to find. It is a poor fit for someone looking for a large number of inquiries, because a ZIP code of this size will not supply them. If volume is the goal, a Fresno or Clovis ZIP code is the better match, and Reedley can be added later as a paid add-on if it is open.",
    ],
  },
  fresno: {
    "mlo-market-share": [
      "{county} closed {total24} home loans in 2024, up {totalChange} from {total23} the year before, and no city in the county accounts for more of them than Fresno. That makes the county table a fair first sketch of the city's market, which is not true for the smaller towns that share it. What the table cannot show is where inside Fresno those loans closed.",
      "The Census fills in part of that. Across the five ZIP codes on the Fresno page live {zipPop} people. In {topZip}, on the northern edge, the median home value is {topZipValue} and {topZipOwner}% of homes are owner-occupied. In {lowZip}, west of Highway 99, the median is {lowZipValue} and {lowZipOwner}% are owner-occupied. A loan officer's standing in one of these ZIP codes says little about the other.",
      "Loan type tells the same story from another side. Conventional loans were {convPct}% of the county's 2024 total, FHA {fhaPct}% and VA {vaPct}%. That FHA figure is {fhaCount} loans, and since Fresno is the largest part of the county, a large part of that work is here. A loan officer who is quick and clear with FHA files has a real place in this market.",
      "In a city this size nobody holds a large share of everything. With {total24} loans in the county, a loan officer closing eight a month would have under one percent. Share becomes meaningful only when it is counted in a smaller place: one ZIP code, one group of neighborhoods, one kind of borrower. That is the scale at which people in Fresno start to recognize a name.",
    ],
    "county-loan-limits": [
      "For {limitYear}, a one-unit conforming loan in {county} can be as large as {confLimit}, and an FHA loan as large as {fhaLimit}. Every Fresno address uses those same two numbers, whichever side of Highway 99 it is on. What changes from one ZIP code to the next is how close local prices come to them.",
      "On the west side they are far away. The Census median home value in {lowZip} is {lowZipValue}, comfortably inside the FHA limit, so a buyer with a small down payment can consider most of what is for sale there without the limit entering the conversation.",
      "The north end is different. In {topZip} the median home value is {topZipValue}, which is above the FHA limit. A buyer set on FHA there needs to bring more cash or look at conventional financing, and it is kinder to say so before the first showing. The conforming limit of {confLimit} still sits above that median, so jumbo loans are for the larger homes, not the typical one.",
      "Limits change each January, and the two programs count the date differently. A conventional loan falls under the year it is delivered to Fannie Mae or Freddie Mac. An FHA loan falls under the year its case number is assigned. For a north Fresno file that starts late in the year, check which number applies before telling a buyer their maximum.",
    ],
    "realtor-referral-networking": [
      "Fresno has a great many real estate agents, and most of them work a part of the city, not all of it. An agent who lists homes near Fig Garden rarely has a sign west of Highway 99. That is useful to a loan officer with one ZIP code: the agents worth knowing are a short list, and their listings show who they are.",
      "What those agents need from a lender depends on the area. In north Fresno, many buyers are selling one home to buy another, and timing two closings is the hard part. On the west and east sides more buyers are purchasing for the first time, and the agent needs a lender who explains FHA and down payment help plainly and gets a clean pre-approval letter out quickly.",
      "Buyers in a big city also write at odd hours, after a hospital shift or once the children are asleep. Cerebro answers on your YPN USA page whenever they ask, collects their goal, timeline and price range with consent to be contacted, and passes the conversation to you with a summary. The agent sees a buyer who heard back the same night.",
      "You can give agents YPN USA's embeddable mortgage calculator for their own websites at no charge, carrying your name and NMLS number. Keep it to that. Section 8 of RESPA bars giving anything of value in return for referrals, and paying toward an agent's marketing or leads can break that rule. Ask your compliance officer before agreeing to any shared advertising.",
    ],
    "zip-code-lead-economics": [
      "The sum starts with loan size. The average purchase loan in {county} in 2024 was {purchaseAvg}, according to federal data, and Fresno makes up most of the county's lending, so that figure is a reasonable guide for the city as a whole. It understates {topZip}, where the Census median home value is {topZipValue}, and is closer to the mark for {lowZip}, where it is {lowZipValue}.",
      "Take one percent of the loan amount as an example commission. On the county's average purchase loan that comes to about {grossPerLoan}. A year of the Pro plan is {annualPro} at {pricePro} a month, Growth is {annualGrowth} at {priceGrowth}, and Exclusive is {annualExclusive} at {priceExclusive}. Covering those takes {loansPro}, {loansGrowth} and {loansExclusive} average closings. These are sums on stated inputs. They do not predict how many borrowers a ZIP code will send.",
      "Each plan includes one ZIP code, so in Fresno the choice of ZIP code matters more than the choice of plan. The five on the Fresno page hold {zipPop} people between them, and they are not alike. {topZip} has the largest loans and {topZipOwner}% owner occupancy. {lowZip} has more modest prices and {lowZipOwner}% owner occupancy, which leaves more renters who may one day buy a first home.",
      "Further ZIP codes can be added to a plan as paid extras, which suits a city where one loan officer's past clients are spread over several. Begin with one all the same. Hold it long enough to see what a full year looks like, and add a second only when you can name the reason.",
    ],
  },
};

/** The closing section of each guide: two more paragraphs per town. */
export const TOWN_SPOKE_COPY_MORE: Readonly<Record<string, SpokeCopy>> = {
  tulare: {
    "mlo-market-share": [
      "Make the count a habit. At the end of each quarter, list every file you closed with a 93274 address and how the borrower found you: an agent, a past client, a search, a walk-in. After a year the list shows which of those sources is growing. It also shows whether the purchases you are closing look like the county's, or whether you are missing the FHA buyers who made up more than a quarter of the market.",
      "Use the county table for one more thing, which is setting expectations with a manager or a partner. {total24} loans across all of {county} is not a large pool, and Tulare is a part of it. A plan that assumes dozens of extra closings from one ZIP code is not grounded in these figures. A plan built on being the first lender a Tulare buyer hears back from, and on keeping the borrowers you already have, fits the size of the place.",
    ],
    "county-loan-limits": [
      "Tulare borrowers tend to ask about limits in plain terms. Is FHA only for starter homes? No, the limit is far above most prices in town. Does my down payment count toward the limit? No, the limit is on the amount borrowed. Can I buy a duplex and live in one side? Two-unit properties have their own higher limits and occupancy rules, so that one needs a look at the specific property.",
      "Each of those is general information, and none requires quoting a price for money or deciding whether someone is approved. That makes them good first answers. A buyer who has been told by a coworker that government loans do not work for a house with land will listen to the loan officer who explains, calmly, what the appraiser will look at. Follow up with a real review of income and assets, and the conversation becomes an application.",
    ],
    "realtor-referral-networking": [
      "For a first month in Tulare, think small and local. Choose four or five agents whose recent sales are in 93274, and read their current listings before you call. Ask each one what held up their last closing. In this county the answer is often an appraisal on a property with outbuildings, or a borrower whose overtime had to be averaged. Say honestly whether you have closed files like that.",
      "Then earn one file. Offer to speak with their next buyer the same day, and do it. Send the agent a short update at each milestone without being asked. Do not bring up referrals. An agent who has watched one escrow go smoothly will send the next buyer on their own, and one who has not will not be moved by a lunch. In a city of one ZIP code, a few agents who trust you are most of the network you need.",
    ],
    "zip-code-lead-economics": [
      "Decide what you will measure before the first payment. For a Tulare territory, a fair early test is activity you can see: how many borrowers from 93274 wrote in, how quickly each got a reply, and how many went on to share documents. Closings come later than that, since a purchase can take months from the first question to funding. Judge the first ninety days on the conversations.",
      "Start with the free check, which reserves nothing. If {topZip} is open, a {trialDays}-day trial shows you the tools, but the ZIP code is not held during the trial. It locks at your first payment, and that payment has a {moneyBackDays}-day money-back window. Read the conditions on the pricing page so you know what each of those covers. After that, the only projection worth trusting is your own record.",
    ],
  },
  dinuba: {
    "mlo-market-share": [
      "Try a count that fits the size of the place. Over the last twelve months, how many Dinuba addresses did you close, and how many of those borrowers were renting in town beforehand? If most of your buyers came from somewhere else, the local renters are still an open field. If most were local, you already have the beginnings of a name in 93618.",
      "Whichever it is, write down where each new conversation starts. In a town of this size the sources are few: a handful of agents, the larger employers, churches, and a search on a phone late in the evening. A page that names Dinuba and answers at that hour covers the last of those. The others take showing up. Review the list twice a year and put your time where the names came from.",
    ],
    "county-loan-limits": [
      "The questions you will hear in Dinuba are down to earth. We have the same employer but I am seasonal, can we still use FHA? Seasonal income can count when there is a history of it, and the details matter. If we buy in Reedley, is the limit lower? No, the two counties match this year. Is the limit the most we can spend? It is the most you can borrow on that loan type, and the price can be higher if you bring more cash.",
      "You can answer all three without discussing pricing or deciding anything about approval. That is general information, and it is exactly what a renter thinking about a first home needs before they will fill in an application. Many Dinuba households are deciding whether to try at all. A clear, unhurried answer in the language they are most comfortable in often settles that, and then the real review of their file can begin.",
    ],
    "realtor-referral-networking": [
      "In your first month, meet the agents who actually close in 93618. There are not many. Ask which kinds of buyers they are seeing: first-time buyers leaving a rental, families moving up within town, or people priced out of Fresno and Visalia looking for a lower payment. Then say which of those you handle best and give an example, without names, of a file like it.",
      "After that, be easy to reach and slow to ask. Return calls the same day. If a buyer's income takes work to document, tell the agent early what you need and how long it will take. An agent in a small town cannot afford a failed escrow, because everyone hears about it. One closing where nobody was surprised is how a second call comes, and the agents in Reedley and Kingsburg hear about that too.",
    ],
    "zip-code-lead-economics": [
      "Give a Dinuba territory a full season before you judge it. Inquiries in a farm town may move with the calendar, since households that work the harvest have little time to look at houses while it is on. A ninety-day window can land in a busy stretch or a quiet one and mislead you. Keep a dated log of every borrower from 93618 who reaches you and what became of the conversation.",
      "Before any of that, check the ZIP code, which is free and holds nothing. If it is open, the {trialDays}-day trial lets you try the tools, and the ZIP code locks only when the first payment is made. There is a {moneyBackDays}-day money-back window on that payment, with conditions set out on the pricing page. Decide in advance what result would make you keep the territory, and hold yourself to it.",
    ],
  },
  reedley: {
    "mlo-market-share": [
      "A simple exercise makes this concrete. Write down the Reedley closings you had last year and sort them: purchase or refinance, referred by an agent or came on their own, already an owner or buying for the first time. Five minutes with that list tells you which part of the town knows you. Most loan officers find one column nearly empty.",
      "Fill the empty column on purpose. If you have no first-time buyers, the renters in 93654 have not heard from you. If you have no refinances or equity loans, your past clients may not know you do them. Neither gap needs an advertising budget. It needs a reason to get in touch and a quick reply when someone does, including the evenings when a question arrives through your page and you are at dinner.",
    ],
    "county-loan-limits": [
      "Reedley borrowers ask sensible questions, and three come up most. Is there a limit on the price of the house? Not on the price. The limit applies to the loan, and a larger down payment covers the rest. The place is near the river, does that matter? It can, if the lot is in a flood zone, and the lender will check. Will next year's limit be higher? Limits are reset each January, and the new figure is known only when it is published.",
      "Notice that none of those answers needs a quote or a decision on anyone's credit. They are the kind of plain information that makes a nervous first-time buyer willing to keep talking. In a town where families ask each other who to use, the loan officer who explained the flood zone clearly is the one whose name is passed along. The careful review of income and assets comes next, and by then the borrower has already chosen you.",
    ],
    "realtor-referral-networking": [
      "A realistic first month in Reedley starts with three or four agents, chosen because their sales are in 93654. Visit their open houses. Ask what they wish lenders understood about selling in a farm town. You will hear about income that arrives once a year and about buyers who are embarrassed to ask basic questions. If those are files you handle well, say so and describe how.",
      "Then wait for the test and pass it. The first buyer an agent sends is rarely the easy one. Take it, communicate more than seems necessary, and close when you said you would or explain early why not. Agents here talk to their counterparts in Dinuba and Kingsburg, and to the same escrow officers. One well-run file reaches more people than any introduction you could make yourself.",
    ],
    "zip-code-lead-economics": [
      "Set the test before you begin. In a town of {zipPop} people, a fair first measure is whether borrowers from 93654 are finding you and whether each one hears back the same day. Count conversations, applications and, in time, closings, and keep the count yourself. Give it most of a year. Home sales in a small town are too few in any one month to tell you much.",
      "Checking {topZip} is free and reserves nothing. If it is open, you can use the {trialDays}-day trial to see how the tools work. The ZIP code is not yours during the trial. It locks at the first payment, and that payment carries a {moneyBackDays}-day money-back window whose terms are on the pricing page. Read them. Then let your own log, and nobody's estimate, tell you whether to stay.",
    ],
  },
  fresno: {
    "mlo-market-share": [
      "Start by sorting last year's closings by ZIP code. Most Fresno loan officers find their files scattered across a dozen ZIP codes with no more than a few in any one. That is normal in a large city, and it is also why few borrowers in any single neighborhood have heard the same lender's name twice.",
      "Then choose where to concentrate. Pick the ZIP code where you already have the most past clients, or the one whose price range matches the loans you handle best, and put your local effort there for a year: the agents who list there, the schools and employers nearby, a page with your name that answers that area's questions. A city of Fresno's size rewards a loan officer who is well known in one part of it more than one who is faintly known in all of it.",
    ],
    "county-loan-limits": [
      "Fresno buyers often shop across the city, not within one ZIP code. A family may tour a house near Sunnyside on Saturday and another near Woodward Park on Sunday. The loan that suits the first may not reach the second, and they will not know that unless someone tells them.",
      "So give them both answers at the start. Work out the highest price their down payment supports under FHA, and the highest it supports with a conventional loan, and hand over the two figures together with no rate attached. A buyer who knows both numbers can look anywhere in Fresno without a surprise, and the agent can write an offer knowing the financing matches the house.",
    ],
    "realtor-referral-networking": [
      "Choose ten agents, not a hundred. Look up who has listed and sold homes in your ZIP code over the past year and note the price range each one works in. Then introduce yourself with something they can use that week, such as the current loan limits for {county} on one page, or a plain summary of what an FHA appraisal looks for in an older Fresno home.",
      "After that, the work is being reliable. Return calls the same day. Tell the agent about a problem with a file before the buyer does. Close on the date in the contract. In a city with as many lenders as Fresno, agents do not lack choices, and the loan officers they keep sending buyers to are the ones who made the last closing easy.",
    ],
    "zip-code-lead-economics": [
      "A large city adds one cost that small towns do not have: competition for attention. Fresno borrowers see lender advertising everywhere, and a territory does not remove the other lenders from the city. It means that inquiries arriving through YPN USA pages for your ZIP code come to you alone, not to several loan officers at once.",
      "Judge the territory on what you do with those inquiries. Track how quickly each one got a reply, how many turned into a conversation, how many into an application, and how many closed. If replies are slow, fix that first, because it is the one number entirely in your hands. Review the figures after a full buying season, not after a month, since a Fresno family that asks a question in March may not close until summer.",
    ],
  },
};

/** The heading over each paragraph in TOWN_SPOKE_COPY, in the same order. */
export const TOWN_SPOKE_HEADINGS: Readonly<Record<string, SpokeCopy>> = {
  tulare: {
    "mlo-market-share": ["The county figure and the city inside it", "One ZIP code makes share countable", "Who was borrowing in 2024", "The Visalia question"],
    "county-loan-limits": ["The {limitYear} limits for a Tulare address", "Why the cap rarely binds in {topZip}", "Dairies, shops and second homes on one parcel", "Which January a file falls under"],
    "realtor-referral-networking": ["An agent community split between two cities", "The Saturday-evening question", "A tool for an agent's own website", "What RESPA allows, and what to ask first"],
    "zip-code-lead-economics": ["One ZIP code, so one decision", "The break-even count", "What the county average hides", "Tulare next to a Visalia ZIP code"],
  },
  dinuba: {
    "mlo-market-share": ["A town the county table does not show", "What {topZipOwner}% owner occupancy means", "Purchases, and the FHA buyer", "A market that crosses the county line"],
    "county-loan-limits": ["Dinuba's limits are {county}'s", "The same numbers across the county line", "Payment decides more than the cap", "Homes on vineyard and orchard land"],
    "realtor-referral-networking": ["A short list of agents, two counties", "Evenings, when buyers have time to ask", "Give agents the calculator", "Keep referrals clean under RESPA"],
    "zip-code-lead-economics": ["What a Dinuba territory is", "The break-even count", "Smaller loans change the sum", "Dinuba with its neighbors"],
  },
  reedley: {
    "mlo-market-share": ["Reedley inside a Fresno-sized number", "The figures that are Reedley's own", "Equity in a town where people stay", "Who else is marketing here"],
    "county-loan-limits": ["Reedley uses {county}'s limits", "How far under the FHA cap", "River parcels, orchards and the appraisal", "USDA is decided by address"],
    "realtor-referral-networking": ["Agents who cover four towns", "When a buyer writes after the showing", "A payment estimate beside the listing", "The RESPA boundary"],
    "zip-code-lead-economics": ["The town is the territory", "The break-even count", "Why the county figure flatters the math", "Who should hold {topZip}"],
  },
  fresno: {
    "mlo-market-share": ["Fresno is most of the {county} table", "Five ZIP codes, two ends of the range", "Conventional, FHA and VA in 2024", "Count share one ZIP code at a time"],
    "county-loan-limits": ["One pair of limits for every Fresno address", "Where the FHA limit is out of sight", "North Fresno, where FHA runs short", "A file that crosses New Year"],
    "realtor-referral-networking": ["Fresno agents work by area", "Two kinds of buyer, two kinds of help", "The message sent after a late shift", "A free calculator, and where RESPA stops"],
    "zip-code-lead-economics": ["Start from the county's average loan", "What a year of each plan costs", "The ZIP code matters more than the plan", "Adding a second ZIP code"],
  },
};
