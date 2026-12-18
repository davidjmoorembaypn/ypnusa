/**
 * The closing section of each /territories guide: two more hand-written paragraphs per city.
 * Same rules as ca-central-valley-spokes.ts: each city's wording is its own, numbers are {tokens},
 * and nothing promises leads, loans, income or approval.
 */
import { TOWN_SPOKE_COPY_MORE } from "./ca-central-valley-towns";
import type { SpokeCopy } from "./types";

export const SPOKE_COPY_MORE: Readonly<Record<string, SpokeCopy>> = {
  visalia: {
    "mlo-market-share": [
      "A practical way to use these figures is to set a target you can check in January. Take your own 2024 closings in {county}, divide by {total24}, and write the result down. Then decide what a realistic gain looks like. For most Visalia producers that is a handful of extra purchase loans from one part of town, not a doubling of the book.",
      "Then put your effort where the purchases were. Northwest Visalia has seen most of the newer subdivisions, and the east side has the older, more affordable stock where FHA buyers concentrate. Whichever you choose, keep a simple log of where each new borrower lives and how they found you. After six months you will know your share of one ZIP code far better than any county table can tell you, and you will know whether the territory is earning its place.",
    ],
    "county-loan-limits": [
      "Three questions come up again and again from Visalia borrowers, and it helps to have short answers ready. Can I use FHA on a house with a few acres? Often yes, if the property is primarily residential and the appraisal supports it. Does the limit include my down payment? No, the limit is on the loan amount, not the price. Will the limit go up next year? It is reset every January and has risen in recent years, but nobody can promise the next figure.",
      "None of those answers require a rate quote or a credit decision, which is why they are safe ground for a first conversation. They also show a borrower that you know the local market. A family that has been told by a relative that FHA is only for small houses in town will remember the loan officer who cleared that up in two sentences, and they tend to come back when they are ready to make an offer.",
    ],
    "realtor-referral-networking": [
      "If you are starting from nothing, give yourself a month and a short list. Pick six agents who list or sell in the Visalia ZIP code you work, not sixty across the county. Learn what they have in escrow now. Offer one concrete thing each, such as a same-day pre-qualification call for their next buyer or the calculator for their website, and then do exactly what you said.",
      "Do not ask for referrals in the first meeting. Ask what their last difficult escrow was and what the lender could have done better. In Tulare County the answer is often about income that was hard to document or an appraisal on a rural property. If you have handled files like that, say how. The agents worth knowing will test you with one buyer before they send a second, and that first file is the whole audition.",
    ],
    "zip-code-lead-economics": [
      "Before paying for any territory, write down what you would need to see in ninety days to keep it. A reasonable test for a Visalia ZIP code is not a closing, since most purchases take longer than that from first question to funding. It is whether borrowers from the ZIP code are reaching you, whether you are answering them the same day, and whether any have moved to an application.",
      "Check the ZIP code first, which costs nothing and reserves nothing. If it is open, the {trialDays}-day trial lets you see the tools before the first payment, though the ZIP code is not held during the trial and locks only when you pay. There is also a {moneyBackDays}-day money-back window on the first payment. Read the terms on the pricing page before you rely on either. Then judge the territory on your own log of conversations, not on anyone's projection.",
    ],
  },
  clovis: {
    "mlo-market-share": [
      "For a Clovis loan officer the useful benchmark is not the county at all. It is a count you can make yourself: how many of the families you closed last year bought or refinanced in 93611, 93612 or 93619. If the answer is a dozen, you already have a base in a market where neighbors talk about who handled their loan.",
      "Build on that base before you chase the rest of Fresno County. Ask past clients in east Clovis which of their neighbors are thinking about a move or a remodel. In a ZIP code where {topZipOwner}% of homes are owner-occupied, those conversations happen at school pickup and at youth sports, and a name mentioned twice is usually the name that gets the call. Online, a local page with your name on it and a prompt answer does the same job for the people your clients have not met yet.",
    ],
    "county-loan-limits": [
      "The question Clovis borrowers ask most is some version of this: we want to use FHA because our down payment is small, so what can we actually buy? In central Clovis the honest answer is most of what is for sale. In the newer east-side neighborhoods it is less, and the family needs to know before they spend three weekends touring model homes.",
      "A short worked example helps, using round numbers and no rate. If the FHA limit is {fhaLimit} and the buyer puts down the standard FHA minimum of 3.5 percent, the highest price that fits is a little above the limit, and anything beyond that has to come from additional cash. Put next to a median value of {topZipValue} in {topZip}, the gap is plain. Borrowers appreciate hearing it early, and agents appreciate a lender who sets that expectation before the offer is written.",
    ],
    "realtor-referral-networking": [
      "Start with the agents who already work your ZIP code and look at what they sell. An agent whose listings are mostly resale homes in central Clovis has different needs from one who spends weekends at new-home communities. The first wants a lender who can move fast on an older home with an FHA buyer. The second wants one who can explain a builder's incentive against an outside loan without talking the buyer out of the house.",
      "Whichever you approach, come with something specific to Clovis. Know which elementary boundaries are drawing the most interest this year, and be ready to talk about how a contingent sale in Fresno affects timing. Agents here hear from lenders every week. The ones they call back are the ones who sounded like they had closed loans on the same streets, and who followed up the next day with what they promised.",
    ],
    "zip-code-lead-economics": [
      "Clovis has one cost that the arithmetic above leaves out: time. Move-up buyers take longer. They need to prepare a home for sale, find the next one and line up two closings. A borrower who first writes in during spring may not fund until late summer, and a territory judged after sixty days will look empty when it is not.",
      "Plan for that when you size the commitment. A loan officer who can carry the first plan through a full selling season will have a fairer read than one who expects results in a month. Keep a list of every borrower from the ZIP code, where they are in the process and what they are waiting on. In an owner-heavy market like {topZip}, a pipeline of six families who are each three months from an offer is a good sign, even though none of them has closed.",
    ],
  },
  bakersfield: {
    "mlo-market-share": [
      "In a county this size, it pays to narrow the question. Instead of asking what share of {total24} loans you hold, ask what share of the purchases in one part of Bakersfield you could reasonably win. Nobody publishes that figure, but you can approximate it. Count the sales your agent contacts closed in a ZIP code last quarter and compare it with your own closings there.",
      "That exercise usually shows two things. First, a few agents account for a large part of the sales in any one area, so knowing them matters more than broad advertising. Second, the west side and the northeast are different businesses, with different price points and loan types. A producer who tries to cover both ends of the city spreads thin. Choosing one, and being visible there every week, is how a single loan officer becomes a meaningful share of a neighborhood even while remaining a rounding error in the county table.",
    ],
    "county-loan-limits": [
      "Bakersfield borrowers ask about VA more than about limits, so be ready for the related questions. Do I have to put money down? With full entitlement, often not. Is there a funding fee? Usually, unless the veteran is exempt. Can I use the benefit again? In many cases, yes. None of those is a quote, and each one opens a conversation that many lenders handle poorly.",
      "For FHA buyers the common question is whether a home in a newer west-side tract is within reach. With the limit at {fhaLimit} and the median in {topZip} at {topZipValue}, the answer is generally yes on the loan size. The harder part is the payment once property taxes and any special assessments on newer subdivisions are added. Point that out before the borrower chooses a neighborhood. It is general information, it is true of the area, and it saves a difficult call later.",
    ],
    "realtor-referral-networking": [
      "A workable first month in Bakersfield looks like this. Choose one side of town. Find the agents with the most recent closings in your ZIP code and introduce yourself to five of them, in person where you can. Ask each what kind of buyer they see most, then follow up within a week with something useful for that buyer type, such as a plain summary of how VA appraisals work.",
      "Expect to be compared with the lender an agent already uses, and do not run that person down. Offer to be the backup for the files their main lender does not want: the self-employed contractor, the oil-field worker with a new employer, the buyer using a VA loan for the second time. Those are the files that make or break an agent's month. Handling one well is the fastest route from backup to first call, and it costs nothing but competence.",
    ],
    "zip-code-lead-economics": [
      "Because Bakersfield offers so many ZIP codes, there is a temptation to take the one with the highest home values and stop thinking. Look at who you actually close. If most of your loans are FHA and VA at or below the county average of {avgLoan}, a ZIP code where the median home value is {topZipValue} may bring you borrowers you are less practiced with.",
      "A fair test before committing is to check two or three ZIP codes and compare them against your last twenty closings. Which one looks most like the borrowers you already serve? That is likely your best first territory, even if the loans are smaller. A second ZIP code can be added later as a paid add-on if the first one proves itself and is still available. Start with the market you know, measure it for a few months, and expand only when your own numbers say so.",
    ],
  },
  modesto: {
    "mlo-market-share": [
      "To turn the county figures into something usable, separate your own book the same way the data does. How many of your 2024 closings were purchases, how many were cash-out refinances, how many were home improvement or second liens? If the answer to the last two is zero, you were not competing for more than a quarter of what closed in {county}.",
      "That is not a criticism. Many companies do not offer those products. But it tells you where growth could come from without finding a single new buyer. A Modesto loan officer who adds one equity product, and tells past clients about it, is reaching borrowers who were already going to borrow. Pair that with one ZIP code where you are the visible local name, and your share of what closes there can rise even in a year when purchase volume is flat.",
    ],
    "county-loan-limits": [
      "Modesto borrowers who commute tend to arrive with a number in their head from another county. Someone moving from Alameda or Santa Clara County has heard FHA and conforming limits far higher than {fhaLimit} and {confLimit}, because those are high-cost counties. They need to hear, early and plainly, that the limits here are lower and why.",
      "The reverse confusion happens with buyers coming up from the south, who assume every Valley county is identical. The Stanislaus FHA limit for 2026 was set slightly above its neighbors to the south, and for 2027 it matches them. Having both facts ready makes you the person who knows the area. Neither answer involves a rate or a qualification decision. It is general information about how county limits work, and getting it right in the first reply tells a borrower more about your competence than any slogan on a website could.",
    ],
    "realtor-referral-networking": [
      "For a first month in Modesto, pick a lane. If you want commuter buyers, meet the agents who hold weekend open houses in the north and east and ask how their clients prefer to be reached. If you want local families, meet the agents who work the central and south neighborhoods and ask what stalls their FHA deals. Trying both at once sends a muddled message.",
      "Then give each agent a reason to remember you that has nothing to do with gifts. Send a short note after every shared closing saying what went well and what you would do faster next time. Tell them when a past client of theirs asks you about a refinance or a home equity loan, so they know the family may be thinking about a move. That kind of information is worth something to an agent, and it is simply good service to the borrower you both know.",
    ],
    "zip-code-lead-economics": [
      "One more input belongs in the Modesto calculation, and it is your own time. A territory that brings equity questions as well as purchase inquiries will generate more conversations, and some of them will be small. Decide in advance how you will handle a homeowner who wants a modest second lien your company does not offer.",
      "The good answer is to help anyway. Point them to the kind of lender that does, stay in touch, and be the first call when they sell or refinance the first mortgage. That costs a few minutes and builds the local reputation that makes a presence in a single ZIP code work. If you treat every small inquiry as a waste, a ZIP code like {topZip} will look less productive than it is. Count conversations and relationships in your first-year review, alongside closings, and judge the plan on all three.",
    ],
  },
  stockton: {
    "mlo-market-share": [
      "Because so many Stockton buyers shop several cities at once, a useful measure here is retention, not reach. Of the borrowers who contacted you about a Stockton home last year, how many closed with you, anywhere in the county? If the number is low, the leak is after the first contact, and no amount of additional marketing will fix it.",
      "Fix the leak first. Answer the same evening. When a buyer's search moves to Manteca or Lathrop, redo the numbers without being asked. Keep notes so they never repeat themselves. A loan officer who keeps half of the borrowers who first write in from one north Stockton ZIP code will out-close one who collects twice as many inquiries and loses most of them to a lender in San Jose. Share of a mobile market is earned in the follow-up, and the county table of {total24} loans cannot show you that.",
    ],
    "county-loan-limits": [
      "The questions Stockton borrowers ask about limits tend to be comparisons. Why did my friend in Modesto get told a lower FHA number? Because the limit is set by county. Is the limit the same in Tracy and Lodi? Yes, they are in the same county. If I buy just over the line, does it change? Yes, and by a wide margin for FHA.",
      "Having those answers ready is a real advantage with commuter buyers, who are often weighing homes in two or three counties in a single weekend. You can give this information without quoting a rate or judging anyone's credit. It is simply how the rules work. A buyer who learns from you that the house in north Stockton fits an FHA loan when a similar one twenty miles south would not is unlikely to forget who told them, and may well ask you to run the rest of the numbers.",
    ],
    "realtor-referral-networking": [
      "A sensible first month in Stockton starts with geography. Agents here often cover the whole county, so ask each one where their last five buyers ended up. If most went to Manteca or Tracy, that agent needs a lender comfortable across the county. If most stayed in north or west Stockton, your ZIP code is their home ground and you have more to offer.",
      "Bring one fact that most lenders do not lead with: the FHA limit of {fhaLimit}. Put it on a single page with a plain example and no rate, and leave it with the agent. Then prove you are reachable. Commuter buyers write at night, and an agent who sees their client answered within the hour will send the next one. Skip the lunches and the sponsorship offers until compliance has cleared them. Speed and one useful fact will do more.",
    ],
    "zip-code-lead-economics": [
      "Before committing to a Stockton territory, be honest about how you compete with lenders a borrower has never met. Online lenders win commuters with convenience. You win with local knowledge and by being a person they can reach. If your process requires a branch visit and a week to return a pre-qualification, a territory will send you borrowers you then lose.",
      "So test your own speed first. Time how long it takes you to return a complete answer to a new borrower on a weekday evening. If it is the next afternoon, tighten that before buying anything. Cerebro covers the first reply at any hour, but the borrower still needs a licensed person soon after. In a ZIP code like {topZip}, where buyers have options, the plan pays for itself only if the handoff from that first answer to your call is quick.",
    ],
  },
  merced: {
    "mlo-market-share": [
      "In a market of this size, tracking your position is simple enough to do on one sheet of paper. List your {county} closings for the year by ZIP code. Next to each, note how the borrower found you: an agent, a past client, a search, a walk-in. After a year the pattern is obvious, and in Merced it is usually two or three agents and a circle of past clients.",
      "That tells you where to spend effort. If agents drive your business, deepen those relationships and add one more. If past clients do, stay in touch with them, because in a small county they are your advertising. A local page and a quick first answer help with the borrowers who do not yet know anyone, such as new university staff and families arriving from Modesto or Turlock. They search first. Being the name they find for a Merced ZIP code is a modest but durable edge.",
    ],
    "county-loan-limits": [
      "Merced borrowers rarely ask about the limit itself. They ask what they can afford, and whether there is help with the down payment. Those are the right questions for this market. You can explain in general terms that state and local assistance programs exist, that they have income and price limits of their own, and that funding comes and goes.",
      "Be careful not to promise a program is available. CalHFA products open and close, and eligibility depends on the borrower's full picture. The safe and useful approach is to say what kinds of help exist, collect the basics, and follow up with a proper review. For parents and investors near the university, the question is different: how occupancy affects loan type. Explaining that an owner-occupied loan requires someone on the loan to live there is general information, and it prevents a file from being set up the wrong way.",
    ],
    "realtor-referral-networking": [
      "In Merced a first month does not need a long list. There may be a dozen agents who handle a large part of local sales. Meet four of them. Ask what they wish lenders did differently, and listen for specifics: a pre-approval letter that arrives late on a Friday, a lender who will not return calls on a weekend, a file that changes terms at the last minute.",
      "Then be the opposite, visibly. Return every call the same day. Send pre-approval letters before the agent has to ask. When a file has a problem, tell the agent early and say what you are doing about it. In a town this size, three agents saying good things about you is a meaningful share of the market's opinion. It takes a few months of consistent work to earn, and one careless escrow to lose.",
    ],
    "zip-code-lead-economics": [
      "A fair way to evaluate a Merced territory is over a longer window than you would use in a big city. Give it two full quarters. In that time, note every borrower from the ZIP code, how far each one got, and whether any came back after first contact. With {total24} loans in the entire county, a few months can pass between serious inquiries, and that is normal.",
      "Weigh that against the cost, which is fixed and modest. The first plan is {annualPro} a year. If you already live in the county and intend to work here for years, the question is less about a single closing and more about whether being the visible local lender in one ZIP code supports the reputation you are building. If you are looking for immediate volume to hit a monthly quota, look at a larger market first and come back to Merced later.",
    ],
  },
  kingsburg: {
    "mlo-market-share": [
      "If you already work in Kingsburg, you can estimate your position without any data. Think of the last ten homes that sold in town. How many of those buyers did you speak with? How many did you close? In a place this small, that rough count is more accurate than any percentage drawn from a county of {total24} loans.",
      "If the answer is none, the path in is the same as it has always been in small towns. Show up, be useful and be patient. Sponsor nothing you have not cleared with compliance, but do attend. Answer questions from neighbors without turning each one into a pitch. A local page that carries your name for 93631 helps with newcomers who search before they ask anyone, such as a family relocating for work in Fresno or Visalia who chose Kingsburg for the schools and the quiet.",
    ],
    "county-loan-limits": [
      "The questions Kingsburg borrowers ask are practical. We found a place with two acres and a shop, can we finance it? Usually, if it is primarily a residence, though the appraisal will decide how the outbuildings are treated. The house is on a well, is that a problem? Not by itself, but some loan types require water testing. Which county are we in? Check the address, because the answer is not always the one the listing implies.",
      "None of that involves a rate or a credit decision. It is general information a local loan officer should have at hand, and in a small town it is how trust starts. A borrower who hears a clear answer about a well or a county line from you, and a vague one from a call center, has learned something about who to work with. Follow it with a proper review of their file and you have earned the application.",
    ],
    "realtor-referral-networking": [
      "A first month in Kingsburg is short on names and long on follow-through. Introduce yourself to the two or three agents who handle most of the town's listings. Do not ask for anything. Tell them which kinds of files you handle well, and mention rural and cross-county properties if that is true. Then wait for the first hard one.",
      "When it comes, treat it as the only file you have. Call the agent with updates before they call you. Solve the problem or say early that you cannot. In a town where the same people will see each other for decades, an agent's opinion of a lender forms quickly and changes slowly. One difficult escrow handled well is worth more here than a year of marketing. It also tends to reach the agents in Selma and Reedley, who work with the same title officers and hear the same stories.",
    ],
    "zip-code-lead-economics": [
      "Judge a Kingsburg territory over a year, not a quarter. With few sales in any given month, a short test will mislead you either way. Keep a simple record of every borrower from 93631 who reaches you, and of how each conversation ended. A handful of solid conversations in a year, in a town this size, can be a fair result.",
      "Decide beforehand what would make you keep it. For a loan officer who lives nearby, the answer may be as plain as being the name that appears when a newcomer looks for a lender in Kingsburg. For one who is based in Fresno and rarely drives south, it may not be worth holding at all, and a Fresno or Clovis ZIP code would fit better. The cost is small either way. The more useful question is whether you intend to be part of the town.",
    ],
  },
  ...TOWN_SPOKE_COPY_MORE,
};
