import { FOUNDER_NMLS_SUFFIX } from "@/lib/founder-license";
import type { BlogPost } from "@/content/blog";

/**
 * Topic gaps closed on Dec 26 2026. A keyword plan of 17 articles was matched to the posts already
 * on the site: 14 had a page, three did not. The three missing answers are new posts (24/7 mortgage
 * assistant, mortgage broker leads, what mortgage leads are). Three existing posts that should own
 * a main search ("loan officer leads", "mortgage lead generation companies", "how to get mortgage
 * leads") are rewritten here at the same address and replace the imported version (blog-all.ts).
 *
 * Later on Dec 26 2026 the owner sent eight questions to answer. Two (best broker software, what The
 * Mortgage Office costs) had no page and share one new post; "how much does a mortgage lead cost"
 * is a sourced rewrite of the imported price post; "where can I buy mortgage leads" is a section of
 * the company comparison. The pay and worth-it questions are in blog-answers-2026-11.ts.
 *
 * One page per topic: do not add another post on these subjects, improve these.
 * Vendor facts were read on Dec 26 2026 from the pages in each Sources list. Worked examples are
 * labeled as examples. YPN USA claims are limited to what /cerebro and /pricing say today.
 */

const BYLINE = `By David Jonathan Moore, MBA · 25+ years as a loan officer, over 1,000 home loans closed${FOUNDER_NMLS_SUFFIX}`;
const DATE = "2026-12-26";
const AUTHOR = "David Jonathan Moore, MBA";

function closing(cta: string): string {
  return `${cta}
<p class="text-sm">Written by <a href="/about-david-moore" rel="author">David Jonathan Moore, MBA</a>, founder of YPN USA (YPN Inc.), a loan officer for 25+ years${FOUNDER_NMLS_SUFFIX}. Marketing technology only, not a commitment to lend.</p>`;
}

function src(url: string, label: string): string {
  return `<li><a href="${url}" target="_blank" rel="noopener nofollow">${label}</a></li>`;
}

const RESPA_FAQ =
  "https://www.consumerfinance.gov/compliance/compliance-resources/mortgage-resources/real-estate-settlement-procedures-act/real-estate-settlement-procedures-act-faqs/";
const TCPA = "https://www.law.cornell.edu/cfr/text/47/64.1200";
const HOUSINGWIRE = "https://www.housingwire.com/articles/buy-mortgage-leads/";
const CHATBOTS = "https://files.consumerfinance.gov/f/documents/cfpb_chatbot-issue-spotlight_2023-06.pdf";

/* ------------------------------------------------------------------ new posts */

export const MORTGAGE_ASSISTANT_24_7: BlogPost = {
  slug: "24-7-mortgage-assistant",
  title: "24/7 Mortgage Assistant: What It Does for a Loan Officer and How to Choose One",
  metaTitle: "24/7 Mortgage Assistant for Loan Officers: A Guide",
  description:
    "A 24/7 mortgage assistant answers borrowers when you can't, asks the first questions and hands them to you. Compare AI, answering services and staff.",
  date: DATE,
  author: AUTHOR,
  byline: BYLINE,
  readingMinutes: 7,
  cluster: "ai-lead-automation",
  html: `<p><strong>Short answer:</strong> a 24/7 mortgage assistant is a person, a service or an AI tool that answers borrowers when the loan officer can't, at night, on weekends and during closings. A good one replies right away, explains general loan questions, asks five or six qualifying questions, records consent to follow up and hands the borrower to the licensed loan officer with a summary. It doesn't quote rates, take applications or make credit decisions.</p>

<h2>Why round-the-clock coverage matters</h2>
<p>There are 168 hours in a week. A loan officer who works 45 of them is unavailable for 123, or about 73% of the week, before counting calls, closings and lunch. Borrowers look at homes on weekends and fill out forms after dinner. If nobody answers until Monday, many of them have already talked to someone else.</p>
<p>The fix isn't working more hours. It's making sure every borrower gets a useful first answer, and that you start your day with a list of real conversations instead of missed calls.</p>

<h2>Three kinds of 24/7 mortgage assistant</h2>
<table>
<thead><tr><th>Type</th><th>Good at</th><th>Weak at</th><th>Fits</th></tr></thead>
<tbody>
<tr><td>AI assistant on your website</td><td>Instant answers at any hour, the same questions every time, a written record</td><td>Unusual situations, upset borrowers, anything that needs judgment</td><td>Solo loan officers and small teams with web traffic</td></tr>
<tr><td>Live answering service</td><td>A human voice on the phone, taking messages</td><td>Mortgage questions beyond a script, qualifying</td><td>Loan officers whose borrowers mostly call</td></tr>
<tr><td>In-house or virtual assistant</td><td>Follow-up, scheduling, document chasing, relationships</td><td>True overnight cover, unless you staff shifts</td><td>Busy producers with steady volume</td></tr>
</tbody>
</table>
<p>Many loan officers end up with two: an AI assistant for the first answer and a person for everything that follows.</p>

<h2>What a good first conversation looks like</h2>
<p>This is an example of the shape, not a script to copy:</p>
<ol>
<li><strong>Borrower, 9:14 PM Saturday:</strong> "Can I use an FHA loan on a duplex?"</li>
<li><strong>Assistant:</strong> says it's an AI assistant, explains in general terms that FHA loans can be used on homes with up to four units when the buyer lives in one, and says the loan officer will confirm the details.</li>
<li><strong>Assistant asks:</strong> buying or refinancing, timeline, price range, city or ZIP code, and the best way to reach them.</li>
<li><strong>Borrower:</strong> "Next three months, around $450,000, text is fine." The assistant records consent to text.</li>
<li><strong>You, Sunday morning:</strong> a summary with all of that, before your first call.</li>
</ol>
<p>Our guide to <a href="/blog/what-ai-lead-follow-up-should-do-before-handoff">what AI follow-up should do before the handoff</a> covers each step, including what belongs in the summary.</p>

<h2>Where the assistant must stop</h2>
<ul>
<li><strong>No applications, no offered or negotiated terms.</strong> Those are loan originator activities under the SAFE Act and need a licensed or registered person.</li>
<li><strong>No rate presented as an offer.</strong> "What's my rate?" gets a friendly handoff, not a number.</li>
<li><strong>No hints about approval.</strong> Not "you should be fine," not "you probably won't qualify."</li>
<li><strong>The same questions for everyone.</strong> Changing questions based on who someone seems to be creates fair lending risk under the Equal Credit Opportunity Act.</li>
<li><strong>No dead ends.</strong> The Consumer Financial Protection Bureau has warned that chatbots which give wrong answers or trap people away from a human can harm consumers and break the law. Anyone who asks for a person gets one.</li>
<li><strong>Say it's a bot.</strong> Some states, including California, have rules about bots that hide what they are. Disclosing it everywhere is the simple policy.</li>
</ul>
<p>More detail is in <a href="/blog/can-an-ai-chatbot-talk-to-mortgage-borrowers">can an AI chatbot talk to mortgage borrowers</a>. For the other ways to use AI, read our guide to <a href="/blog/ai-real-estate-leads">AI real estate leads</a>.</p>

<h2>Eight questions to ask before you choose one</h2>
<ol>
<li>Does it answer in seconds at 2 AM on a Sunday? Test it yourself.</li>
<li>What does it say when a borrower asks for today's rate?</li>
<li>Can the borrower reach a human, and how fast?</li>
<li>Who gets the borrower: only you, or a pool of lenders?</li>
<li>Does it record consent to call and text, with the date and the wording shown?</li>
<li>Can you read every full conversation?</li>
<li>Can you take your contacts with you if you leave?</li>
<li>What does it cost per month, and is there a limit on conversations?</li>
</ol>

<h2>How to set one up in a week</h2>
<ol>
<li><strong>Day 1:</strong> write down the ten questions borrowers ask you most, with answers your compliance team has approved.</li>
<li><strong>Day 2:</strong> choose the five or six qualifying questions. Fewer is better.</li>
<li><strong>Day 3:</strong> put the assistant on the pages borrowers actually visit, and link to it from your Google Business Profile.</li>
<li><strong>Day 4:</strong> test it with ten hard questions: rates, bad credit, "are you a real person," a complaint.</li>
<li><strong>Day 5:</strong> decide what happens after a handoff, who calls, and within how long.</li>
<li><strong>Each week after:</strong> read five conversations and fix one answer.</li>
</ol>
<p>Measure two things: the share of inquiries answered within five minutes, and the share that turn into a real conversation with you. <a href="/blog/speed-to-lead-for-mortgage-loan-officers">Speed to lead for loan officers</a> shows how to track the first one.</p>

<h2>How Cerebro does it</h2>
<p><a href="/cerebro">Cerebro</a> is the AI assistant inside YPN USA. On your page, under your brand, it answers borrowers at any hour, asks about purchase or refinance, timeline, price range, area and contact details with consent, and hands you the borrower with a summary. It never quotes or locks rates, makes credit decisions or gives legal or tax advice. It's one option among the three types above, and it's ours, so weigh it with the same eight questions. You can preview it free; <a href="/pricing">plans are here</a>. If you already run a CRM, read <a href="/blog/mortgage-crm-vs-ai-assistant">mortgage CRM vs AI assistant</a> for how the two fit together.</p>

<h2>Sources</h2>
<ul>
${src(CHATBOTS, "CFPB: Chatbots in consumer finance (June 2023)")}
${src("https://www.ecfr.gov/current/title-12/chapter-X/part-1008/subpart-B/section-1008.103", "eCFR: 12 CFR 1008.103, SAFE Act loan originator licensing")}
${src("https://www.consumerfinance.gov/rules-policy/regulations/1002/4/", "CFPB: Regulation B §1002.4, discrimination and discouragement")}
${src("https://leginfo.legislature.ca.gov/faces/codes_displaySection.xhtml?lawCode=BPC&sectionNum=17941", "California Business and Professions Code §17941 (bot disclosure)")}
${src(TCPA, "47 CFR 64.1200: TCPA consent and opt-out rules")}
</ul>`,
  faq: [
    {
      q: "What does a 24/7 mortgage assistant do?",
      a: "It answers borrowers at any hour, explains general loan questions, asks a short set of qualifying questions, records consent to follow up and hands the borrower to a licensed loan officer with a summary.",
    },
    {
      q: "Can an AI mortgage assistant give a borrower an interest rate?",
      a: "It shouldn't present one as an offer. Rates depend on the borrower's full file and come from the licensed loan officer with the required disclosures. The assistant should hand rate questions to the loan officer.",
    },
    {
      q: "Does a mortgage assistant need a license?",
      a: "Answering general questions and scheduling calls generally doesn't, but taking an application or offering or negotiating terms does under the SAFE Act. State rules vary, so confirm the line with your compliance team.",
    },
    {
      q: "Is an AI assistant better than an answering service?",
      a: "They do different jobs. An AI assistant gives instant written answers and qualifies web visitors at any hour. An answering service gives callers a human voice. If most of your borrowers find you online, start with the AI assistant.",
    },
    {
      q: "How much of the week is a loan officer unavailable?",
      a: "A 45-hour work week covers about 27% of the 168 hours in a week. The other 73% is nights, weekends and early mornings, when borrowers often have time to look.",
    },
  ],
  closingHtml: closing(
    `<p><strong>Want every borrower answered while you're off the clock?</strong> <a href="/cerebro">Preview Cerebro free</a>, then <a href="/check-zip">check if your ZIP code is open</a>.</p>`,
  ),
};

export const MORTGAGE_BROKER_LEADS: BlogPost = {
  slug: "mortgage-broker-leads",
  title: "Mortgage Broker Leads: How Brokers Get Clients and Which Sources Fit",
  metaTitle: "Mortgage Broker Leads: How Brokers Get Clients (2026)",
  description:
    "How mortgage brokers get leads: seven sources compared, why loan choice is a broker's best hook, the pay and steering rules, and a 30-day plan.",
  date: DATE,
  author: AUTHOR,
  byline: BYLINE,
  readingMinutes: 8,
  cluster: "exclusive-mortgage-leads",
  html: `<p><strong>Short answer:</strong> mortgage brokers get leads from seven places: past clients, real estate agents and other referral partners, a Google Business Profile, their own website, ads in their own name, bought leads, and platforms that give one originator a ZIP code. The best mortgage broker leads are usually borrowers who were turned down or poorly served by a single lender, because a broker's real advantage is choice. Build your marketing around that, not around rate.</p>

<h2>Why broker leads are different</h2>
<p>A lender makes loans directly. A broker doesn't lend money; a broker helps a borrower find a loan from several lenders. That one difference changes which leads are worth paying for:</p>
<ul>
<li><strong>Hard-to-place borrowers are a strength.</strong> Self-employed income, investors, recent credit events and unusual properties often depend on which lender is asked.</li>
<li><strong>Nobody else advertises for you.</strong> A bank branch gets walk-ins from the brand. An independent broker has to be findable by name and by town.</li>
<li><strong>Pure rate shoppers are the hardest lead.</strong> They compare a number, not the help, and comparison sites are built for exactly that.</li>
</ul>

<h2>Seven sources of mortgage broker leads, compared</h2>
<table>
<thead><tr><th>Source</th><th>What you pay</th><th>Who else gets the borrower</th><th>Why it suits a broker</th></tr></thead>
<tbody>
<tr><td>Past clients</td><td>Time</td><td>No one</td><td>You can recheck their loan against several lenders</td></tr>
<tr><td>Real estate agents, CPAs, attorneys</td><td>Time and real co-marketing</td><td>Usually one or two others</td><td>They remember who closed the file another lender declined</td></tr>
<tr><td>Google Business Profile</td><td>Time</td><td>Nearby listings</td><td>"Mortgage broker near me" is a local search</td></tr>
<tr><td>Your own website</td><td>Time or a monthly cost</td><td>No one</td><td>One page per hard loan type you actually place</td></tr>
<tr><td>Ads in your own name</td><td>Per click or per form</td><td>No one</td><td>You choose the loan type and the town</td></tr>
<tr><td>Bought leads</td><td>Per lead</td><td>Often several lenders</td><td>Quick volume while the rest builds</td></tr>
<tr><td>ZIP code platforms</td><td>Monthly</td><td>No one on that platform</td><td>Local pages and follow-up without a marketing team</td></tr>
</tbody>
</table>
<p>For the full ranking and the cost math, see <a href="/blog/mortgage-lead-channels-ranked-for-2026">loan officer leads, ranked by source</a>.</p>

<h2>The hook: "A second look from more than one lender"</h2>
<p>Most broker websites say "great rates, great service." So does everyone else's. Try a promise only a broker can make: a borrower who heard no, or who has an unusual file, can get a second look across several lenders. Be careful to promise the look, not the approval.</p>
<p>Turn that into pages and posts about the loans you really place:</p>
<ul>
<li><a href="/blog/dscr-and-bank-statement-loans-guide-for-loan-officers">DSCR and bank statement loans</a> for investors and self-employed borrowers</li>
<li><a href="/blog/asset-depletion-mortgage-loans-guide-for-loan-officers">Asset depletion loans</a> for retirees with savings and little income</li>
<li><a href="/blog/hard-money-loans-guide-for-loan-officers">Hard money and bridge loans</a> for short-term needs</li>
<li>Your home state's down payment assistance programs, if your lenders offer them</li>
</ul>

<h2>Rules that shape broker marketing</h2>
<ul>
<li><strong>Pay can't depend on loan terms.</strong> Federal rules bar loan originator pay that varies with the terms of the mortgage, and generally bar being paid by both the borrower and another party on the same loan.</li>
<li><strong>No steering.</strong> A broker can't push a borrower into a loan because it pays more. Regulation Z describes a safe harbor that involves showing options from a significant number of the lenders you regularly work with.</li>
<li><strong>Triggering terms.</strong> If an ad states a down payment, payment amount, number of payments or finance charge, Regulation Z requires more disclosure with it.</li>
<li><strong>No paying for referrals.</strong> RESPA Section 8 bars giving anything of value for a referral. Pay for marketing that really happens, at a fair price, in writing.</li>
<li><strong>Calls and texts.</strong> Marketing calls and texts sent with automated systems need prior express written consent, and opt-outs must be honored.</li>
<li><strong>Say you're a broker.</strong> Don't let an ad imply that you're the lender.</li>
</ul>
<p>This is general education, not legal advice. Our <a href="/blog/mortgage-marketing-compliance-guide-for-loan-officers">mortgage marketing compliance guide</a> goes rule by rule.</p>

<h2>A 30-day plan for a small broker shop</h2>
<ol>
<li><strong>Week 1, past clients:</strong> list everyone you've closed and send ten personal messages a day offering a free loan review.</li>
<li><strong>Week 2, local search:</strong> finish your Google Business Profile with "Mortgage broker" as the main category if it fits, your service area, hours and photos. Ask five happy clients for an honest review.</li>
<li><strong>Week 3, one specialty page:</strong> publish one page on the hardest loan you place well, with the documents it takes and the questions borrowers ask.</li>
<li><strong>Week 4, partners:</strong> call five agents or CPAs with one question: "What was the last file that fell apart?" Offer to look at the next one early.</li>
</ol>
<p>Then decide whether you still need to buy leads. If you do, use <a href="/blog/is-buying-mortgage-leads-worth-it">the cost per closed loan test</a> and the <a href="/blog/how-to-evaluate-the-best-mortgage-lead-generation-companies">comparison of mortgage lead companies</a> before you sign.</p>
<p>Still choosing the tools to run your files? Compare <a href="/blog/best-mortgage-broker-software">the best software for mortgage brokers</a> and what each one costs.</p>

<h2>Where YPN USA fits</h2>
<p>YPN USA is marketing technology for licensed loan officers and brokers. We aren't a lender or a broker. Each paid plan includes one ZIP code that's exclusive within YPN USA; other companies can still market there. <a href="/cerebro">Cerebro</a> answers borrowers on your page at any hour and hands them to you with a summary, so a two-person shop can answer as fast as a call center. <a href="/check-zip">Check a ZIP code free</a> or <a href="/pricing">compare plans</a>.</p>

<h2>Sources</h2>
<ul>
${src("https://www.consumerfinance.gov/ask-cfpb/what-is-the-difference-between-a-mortgage-lender-and-a-mortgage-broker-en-130/", "CFPB: The difference between a mortgage lender and a mortgage broker")}
${src("https://www.consumerfinance.gov/ask-cfpb/how-does-a-mortgage-loan-officer-or-broker-get-paid-en-132/", "CFPB: How a mortgage loan officer or broker gets paid")}
${src("https://www.consumerfinance.gov/rules-policy/regulations/1026/36/", "CFPB: Regulation Z §1026.36, loan originator pay and steering")}
${src("https://www.consumerfinance.gov/rules-policy/regulations/1026/24/", "CFPB: Regulation Z §1026.24, advertising and triggering terms")}
${src(RESPA_FAQ, "CFPB: RESPA FAQs (Section 8 referral fees)")}
${src(TCPA, "47 CFR 64.1200: TCPA consent and opt-out rules")}
</ul>`,
  faq: [
    {
      q: "How do mortgage brokers get leads?",
      a: "From past clients, referral partners such as real estate agents and CPAs, a Google Business Profile, their own website, ads in their own name, bought leads and ZIP code platforms. Start with past clients and local search because they cost time, not money.",
    },
    {
      q: "What are the best leads for mortgage brokers?",
      a: "Borrowers who need more than one lender's guidelines: self-employed buyers, investors and people another lender declined. Choice is what a broker offers that a single lender can't.",
    },
    {
      q: "Should a mortgage broker buy leads?",
      a: "Only after running the numbers. Divide what you spend on a source by the loans it closes and compare that with what you earn per loan. Shared leads also need someone who can reply within minutes.",
    },
    {
      q: "Can a mortgage broker pay real estate agents for leads?",
      a: "RESPA Section 8 bars giving or accepting anything of value for referrals of settlement business. A broker can pay a fair price for real marketing services, but the facts matter, so have counsel review any agreement.",
    },
    {
      q: "What's the difference between a mortgage broker and a loan officer?",
      a: "A broker doesn't lend money and shops a borrower's loan among several lenders. A loan officer at a bank or lender offers that company's loans. Both must be licensed or registered to originate.",
    },
  ],
  closingHtml: closing(
    `<p><strong>Run a small shop?</strong> <a href="/check-zip">See if your ZIP code is open</a> and preview the borrower assistant free.</p>`,
  ),
};

export const WHAT_ARE_MORTGAGE_LEADS: BlogPost = {
  slug: "what-are-mortgage-leads",
  title: "What Are Mortgage Leads? Types, Costs and Rules in Plain English",
  metaTitle: "What Are Mortgage Leads? Types, Costs and Rules",
  description:
    "A mortgage lead is a person who may need a home loan and can be contacted about it. See the eight types, what they cost and the rules for calling them.",
  date: DATE,
  author: AUTHOR,
  byline: BYLINE,
  readingMinutes: 7,
  cluster: "exclusive-mortgage-leads",
  html: `<p><strong>Short answer:</strong> a mortgage lead is a person who may need a home loan and whose contact details a loan officer can use to follow up. Most leads come from a form, a call, a chat, a referral or a data list. What separates a good lead from a bad one is four things: how recently they asked, how many lenders have the same name, whether they agreed to be contacted, and whether they fit the loans you do.</p>

<h2>Lead, prospect, application: what's the difference?</h2>
<table>
<thead><tr><th>Term</th><th>Meaning</th><th>What you do next</th></tr></thead>
<tbody>
<tr><td>Lead</td><td>Someone who may need a loan and can be contacted</td><td>Reply fast and ask a few questions</td></tr>
<tr><td>Qualified lead</td><td>You know their goal, timeline, price range and area</td><td>Book a call</td></tr>
<tr><td>Referral</td><td>A lead who was introduced by someone they trust</td><td>Call the same day and thank the person who sent them</td></tr>
<tr><td>Application</td><td>The borrower gave you what's needed to apply for a specific loan</td><td>Federal disclosure deadlines start</td></tr>
</tbody>
</table>

<h2>The eight types of mortgage leads</h2>
<ol>
<li><strong>Shared leads.</strong> One borrower fills out a form and several lenders get it. LendingTree, for example, says it matches people with up to five lenders.</li>
<li><strong>Exclusive leads.</strong> One lender gets the borrower. Always ask "exclusive for how long, and within what?" See <a href="/blog/where-to-get-exclusive-mortgage-leads">where to get exclusive mortgage leads</a>.</li>
<li><strong>Live transfers.</strong> The borrower is passed to you on the phone. Read <a href="/blog/live-transfer-mortgage-leads-worth-the-premium">whether live transfers are worth it</a>.</li>
<li><strong>Aged leads.</strong> Older inquiries sold at a discount. They take patience; see <a href="/blog/aged-mortgage-leads-roi-math-cadence-compliance">the aged lead math</a>.</li>
<li><strong>Trigger leads.</strong> Sold by credit bureaus after a mortgage credit check. A federal law that took effect in March 2026 sharply limits who can receive them. See <a href="/blog/mortgage-trigger-leads-how-they-work">how trigger leads work now</a>.</li>
<li><strong>Referrals.</strong> Past clients, agents, builders, CPAs and attorneys. No price per lead, but a real cost in time.</li>
<li><strong>Inbound leads.</strong> A borrower finds your own page, profile or video and contacts you.</li>
<li><strong>Public record and life event lists.</strong> Probate, divorce or new construction data. These people didn't ask for a loan, so contact rules are stricter and tone matters more.</li>
</ol>
<p>Software can now help find, answer and rank many of these people. See <a href="/blog/ai-real-estate-leads">what AI real estate leads are</a> and how to start without ads.</p>

<h2>What do mortgage leads cost?</h2>
<p>Prices change often and depend on state, loan type and credit profile. As a public reference point, HousingWire's guide to buying mortgage leads lists about $30 to $100 per lead for LendingTree and $100 to $200 for Bankrate. Aged lists cost far less and take far more calls. Our own breakdown is in <a href="/blog/what-do-mortgage-leads-cost-pricing-benchmarks-by-source">what mortgage leads cost by source</a>.</p>
<p>The price per lead isn't the number that matters. This one is:</p>
<p><strong>Cost per closed loan = total spend ÷ loans closed from that spend.</strong></p>
<p>Example with made-up numbers: 50 leads at $60 is $3,000. If one closes, that loan cost $3,000 to win. If 20 leads at $120 ($2,400) also produce one closing, the lead that cost twice as much was the better buy.</p>

<h2>How to tell a good lead from a bad one</h2>
<ul>
<li><strong>Fresh:</strong> asked today, not last month.</li>
<li><strong>Few or no other lenders:</strong> you know the number, in writing.</li>
<li><strong>Consent you can show:</strong> the form, the wording and the date.</li>
<li><strong>Fits what you do:</strong> your states, your loan types, your price range.</li>
<li><strong>Real details:</strong> a working phone and email, and a goal in the borrower's own words.</li>
</ul>

<h2>The rules, in short</h2>
<ul>
<li><strong>Calls and texts:</strong> automated marketing calls and texts generally need prior express written consent. Do Not Call rules and opt-outs also apply.</li>
<li><strong>Referral fees:</strong> RESPA Section 8 bars paying for referrals. Paying a fair, fixed price for advertising or a list is a different thing, but the details decide it.</li>
<li><strong>Fair lending:</strong> answer and follow up with every lead the same way.</li>
<li><strong>Data safety:</strong> the FTC Safeguards Rule covers how many mortgage companies must protect customer information.</li>
</ul>
<p>This is general education, not legal advice. Ask your compliance team before you buy a list or start a campaign.</p>

<h2>Buy leads or make your own?</h2>
<p>Buying brings names this week and stops when you stop paying. Making your own takes months and keeps working. Most steady producers do both and shift toward their own over time. Start with <a href="/blog/how-to-get-mortgage-leads-without-buying-them-a-loan-officers-2026-playbook">how to get mortgage leads without buying them</a>, or compare every source side by side in <a href="/blog/mortgage-lead-channels-ranked-for-2026">loan officer leads, ranked</a>.</p>

<h2>Sources</h2>
<ul>
${src("https://www.lendingtree.com/faq/", "LendingTree: FAQ (matches with up to five lenders, read Dec 26, 2026)")}
${src(HOUSINGWIRE, "HousingWire: 9 top places to buy mortgage leads in 2026")}
${src("https://www.congress.gov/119/plaws/publ36/PLAW-119publ36.htm", "Congress.gov: Homebuyers Privacy Protection Act, Public Law 119-36 (trigger leads)")}
${src(RESPA_FAQ, "CFPB: RESPA FAQs (Section 8 referral fees)")}
${src(TCPA, "47 CFR 64.1200: TCPA consent, Do Not Call and opt-out rules")}
${src("https://www.ftc.gov/business-guidance/resources/ftc-safeguards-rule-what-your-business-needs-know", "FTC: Safeguards Rule, what your business needs to know")}
</ul>`,
  faq: [
    {
      q: "What is a mortgage lead?",
      a: "A person who may need a home loan and whose contact details a loan officer can use to follow up. It becomes a qualified lead once you know the goal, timeline, price range and area.",
    },
    {
      q: "What is the difference between shared and exclusive mortgage leads?",
      a: "A shared lead goes to several lenders at once, so you race to reply. An exclusive lead goes to one lender. Ask how long the exclusivity lasts and whether the lead is resold later.",
    },
    {
      q: "Which type of mortgage lead costs the most?",
      a: "Usually leads sold to one lender and live calls, because nobody else gets the borrower or because the borrower is already on the phone. Aged leads cost the least. What matters is total spend divided by loans closed.",
    },
    {
      q: "Is it legal to buy mortgage leads?",
      a: "Yes, buying leads is generally legal, but how they were collected and how you contact them is regulated. Check consent for calls and texts, trigger lead limits, and RESPA rules on paying for referrals.",
    },
    {
      q: "What makes a mortgage lead good?",
      a: "It's recent, few or no other lenders have it, the borrower agreed to be contacted, and the person fits the loans and states you work in.",
    },
  ],
  closingHtml: closing(
    `<p><strong>Rather have borrowers who came to you?</strong> <a href="/check-zip">Check if your ZIP code is open</a>, free.</p>`,
  ),
};

/* ------------------------------------------------- rewrites at the same address */

export const LOAN_OFFICER_LEADS_RANKED: BlogPost = {
  slug: "mortgage-lead-channels-ranked-for-2026",
  title: "Loan Officer Leads: 9 Sources Ranked for 2026",
  metaTitle: "Loan Officer Leads: 9 Sources Ranked for 2026",
  description:
    "Where loan officer leads come from, ranked by who controls the borrower, what you pay and how long it takes. With a free cost per funded loan calculator.",
  date: "2026-08-21",
  updated: DATE,
  author: AUTHOR,
  byline: BYLINE,
  readingMinutes: 8,
  cluster: "exclusive-mortgage-leads",
  html: `<p><strong>Short answer:</strong> the best loan officer leads come from people who already trust you: past clients first, then referral partners, then borrowers who find you in local search. Ads in your own name come next. Bought leads rank lower because other lenders often have the same borrower and the flow stops when you stop paying. Rank your own sources by cost per funded loan, not by price per lead.</p>

<h2>How we ranked them</h2>
<p>There's no honest national table of close rates by lead source. Vendors publish their own numbers, and results swing with your market, your reply time and your loan types. So this ranking uses three things you can check yourself: <strong>who else has the borrower</strong>, <strong>what makes the cost go up</strong>, and <strong>what you still own if you stop</strong>. Use the calculator under the table to add your own results.</p>

<figure class="wp-block-table"><table>
<thead><tr><th>Rank</th><th>Source</th><th>Who else has the borrower</th><th>What you pay with</th><th>Time to first loan</th><th>If you stop</th></tr></thead>
<tbody>
<tr><td>1</td><td>Past clients and people you know</td><td>Usually no one</td><td>Time</td><td>Weeks</td><td>You keep the relationships</td></tr>
<tr><td>2</td><td>Agents, builders, CPAs, attorneys</td><td>One or two others</td><td>Time and real co-marketing</td><td>One to six months</td><td>Fades slowly</td></tr>
<tr><td>3</td><td>Google Business Profile</td><td>Other local listings</td><td>Time, reviews</td><td>One to six months</td><td>You keep the profile and reviews</td></tr>
<tr><td>4</td><td>Your own local pages</td><td>No one</td><td>Time or a monthly tool</td><td>Three to twelve months</td><td>Pages keep working</td></tr>
<tr><td>5</td><td>ZIP code platforms</td><td>No one on that platform</td><td>Monthly fee</td><td>Varies</td><td>You lose the ZIP code</td></tr>
<tr><td>6</td><td>Google and social ads in your name</td><td>No one</td><td>Every click or form</td><td>Days to months</td><td>Stops the same day</td></tr>
<tr><td>7</td><td>Exclusive bought leads and live transfers</td><td>No one, if the contract says so</td><td>Every lead or call</td><td>Weeks</td><td>Stops the same day</td></tr>
<tr><td>8</td><td>Shared marketplace leads</td><td>Several lenders</td><td>Every lead</td><td>Weeks</td><td>Stops the same day</td></tr>
<tr><td>9</td><td>Aged and cold lists</td><td>Anyone who bought the list</td><td>Little money, many calls</td><td>Months</td><td>Nothing left</td></tr>
</tbody>
</table></figure>

<p>Time ranges are planning estimates from a loan officer's point of view, not measured averages.</p>

<h2>1. Past clients and people you know</h2>
<p>Start here even if you've been in the business for a month. List everyone who would take your call. Send a short personal message, not a newsletter, and offer one useful thing: a loan review, a home value check, an answer about assistance programs. Then do it again every quarter. <a href="/blog/how-to-get-clients-as-a-new-loan-officer-no-database-no-budget">New loan officers with no database</a> can use the same method with friends, former coworkers and neighbors.</p>

<h2>2. Referral partners</h2>
<p>An agent's introduction carries trust you can't buy. The risk is depending on one person. Work with four to six partners, and include people outside real estate: CPAs, estate attorneys, insurance agents. See <a href="/blog/the-realtor-co-marketing-playbook-how-mlos-build-referral-pipelines-that-work">the co-marketing playbook</a> and <a href="/blog/how-to-get-more-mortgage-referrals-beyond-realtors">referrals beyond agents</a>. Keep it inside RESPA: no payment for a referral, ever.</p>

<h2>3 and 4. Local search you own</h2>
<p>"Mortgage lender near me" and "FHA loan in [your town]" are searches from people who want help now. A complete profile with honest reviews and a handful of truly local pages can win them. Thin pages that only swap the city name won't. Start with <a href="/blog/how-to-optimize-your-google-business-profile-as-a-loan-officer-2026-checklist">the Google Business Profile checklist</a>.</p>

<h2>5. ZIP code platforms</h2>
<p>These give one originator an area inside one platform. They save you from building pages and follow-up yourself. Be clear about the limit: other lenders still work in the same ZIP code through other channels. YPN USA is one of these, and <a href="/blog/exclusive-zip-code-territories-vs-shared-mortgage-leads">our full guide</a> explains how it compares with shared leads, including when it's the wrong choice.</p>

<h2>6. Ads in your own name</h2>
<p>You control the message, the town and the form. You also pay for every click, and Google and Meta limit how housing and credit ads can be targeted. Ads work best once your page and your follow-up already work. Send ad traffic to one page with one question, not to your home page.</p>

<h2>7 and 8. Bought leads</h2>
<p>Buying can make sense when you reply within minutes, track every lead and can fund a 90-day test. Before you buy, read <a href="/blog/how-to-evaluate-the-best-mortgage-lead-generation-companies">the comparison of mortgage lead companies</a> and <a href="/blog/is-buying-mortgage-leads-worth-it">whether buying leads is worth it</a>. If you use trigger leads, a federal law that took effect in March 2026 changed who can receive them; see <a href="/blog/mortgage-trigger-leads-how-they-work">how trigger leads work now</a>.</p>

<h2>9. Aged and cold lists</h2>
<p>The list is cheap and the labor isn't. Old consent is also weak consent, so check calling and texting rules first. Most loan officers get more from their own old database than from a stranger's.</p>

<h2>How to pick your first two</h2>
<ul>
<li><strong>New, little money:</strong> people you know, plus a Google Business Profile.</li>
<li><strong>Steady, one big referral partner:</strong> three more partners, plus local pages, so one lost relationship doesn't cost you a year.</li>
<li><strong>Busy, can't answer fast:</strong> fix follow-up before you add any source. A <a href="/blog/24-7-mortgage-assistant">24/7 mortgage assistant</a> covers nights and weekends.</li>
<li><strong>Need volume this month:</strong> a small, tracked test of bought leads while the owned sources grow.</li>
</ul>

<h2>Track five numbers per source</h2>
<ol>
<li>Money spent</li>
<li>Leads received</li>
<li>People you actually talked to</li>
<li>Loans closed</li>
<li>Median minutes to first reply</li>
</ol>
<p>Spend divided by loans closed is your cost per funded loan. After 90 days, move time and money from the worst source to the best one.</p>

<h2>Sources</h2>
<ul>
${src(HOUSINGWIRE, "HousingWire: 9 top places to buy mortgage leads in 2026 (shared and exclusive vendors)")}
${src("https://support.google.com/adspolicy/answer/9997418", "Google Ads: personalized advertising policy for housing, employment and credit")}
${src(RESPA_FAQ, "CFPB: RESPA FAQs (Section 8 referral fees)")}
${src("https://www.congress.gov/119/plaws/publ36/PLAW-119publ36.htm", "Congress.gov: Homebuyers Privacy Protection Act, Public Law 119-36")}
${src(TCPA, "47 CFR 64.1200: TCPA consent and opt-out rules")}
</ul>`,
  faq: [
    {
      q: "Where do loan officers get their leads?",
      a: "Mostly from past clients, referral partners such as real estate agents, local search, ads and bought leads. The first three cost time more than money and usually belong only to you.",
    },
    {
      q: "What is the best lead source for a loan officer?",
      a: "Past clients and people you already know. They trust you, no one else is calling them about it, and the main cost is staying in touch.",
    },
    {
      q: "How do I compare mortgage lead sources fairly?",
      a: "Divide everything you spent on a source by the loans it closed. That's your cost per funded loan. Give each source at least 90 days, because home loans take time to close.",
    },
    {
      q: "How many lead sources should a loan officer have?",
      a: "Two that you work every week beat six you touch now and then. Add a third once the first two are tracked and someone replies to every inquiry within minutes.",
    },
    {
      q: "Do new loan officers need to buy leads?",
      a: "Usually not first. Start with people you know, a few referral partners and a complete Google Business Profile. Test bought leads later, once you can reply fast and track results.",
    },
  ],
  closingHtml: closing(
    `<p><strong>Want local demand with your name on it?</strong> <a href="/check-zip">Check if your ZIP code is open</a> or <a href="/pricing">see plans</a>, starting free.</p>`,
  ),
};

export const MORTGAGE_LEAD_COMPANIES: BlogPost = {
  slug: "how-to-evaluate-the-best-mortgage-lead-generation-companies",
  title: "Best Mortgage Lead Generation Companies for Loan Officers: 10 Compared",
  metaTitle: "Best Mortgage Lead Generation Companies (2026)",
  description:
    "Ten mortgage lead generation companies compared by who gets each lead, how you pay and what isn't disclosed, plus the questions to ask before you sign.",
  date: "2026-08-18",
  updated: DATE,
  author: AUTHOR,
  byline: BYLINE,
  readingMinutes: 9,
  cluster: "exclusive-mortgage-leads",
  html: `<p><strong>Short answer:</strong> there isn't one best mortgage lead generation company. It depends on whether you want volume, exclusivity or your own marketing. For shared volume, LendingTree and Bankrate are the big marketplaces. For calls passed to you live, FreeRateUpdate. For software that runs ads in your own name, LeadPops. For one loan officer per ZIP code on a platform, YPN USA, which is our product. Ask each one the same thing in writing: how many lenders get this borrower?</p>

<p><strong>Our interest:</strong> YPN USA publishes this page and is on the list. We don't earn anything from the other companies, and we didn't test their leads. The facts come from their own public pages and from trade press, read on December 26, 2026. Where something isn't stated publicly, the table says so.</p>

<h2>Where can I buy mortgage leads?</h2>
<p>There are five kinds of places. The first four sell you borrowers or calls. The last one helps you find your own.</p>
<ul>
<li><strong>Comparison marketplaces:</strong> LendingTree and Bankrate. Plenty of volume, and the borrower is talking to other lenders too.</li>
<li><strong>Home search sites:</strong> Redfin's mortgage marketplace reaches people who are already looking at homes.</li>
<li><strong>Lead and call sellers:</strong> FreeRateUpdate for live calls, Mortgage Research Center and LoanBright for web leads.</li>
<li><strong>Aged lead stores:</strong> old inquiries for a few dollars or less. Check consent before you call; see <a href="/blog/aged-mortgage-leads-roi-math-cadence-compliance">the aged lead math</a>.</li>
<li><strong>Your own marketing:</strong> LeadPops, Kaleidico or a ZIP code platform like ours. You pay for software or service, not for a name on a list. YPN USA doesn't sell leads.</li>
</ul>
<p>Expect about $10 to $100 for a shared lead and $50 to $200 for an exclusive one. The full list is in <a href="/blog/what-do-mortgage-leads-cost-pricing-benchmarks-by-source">what a mortgage lead costs</a>.</p>

<h2>Ten companies side by side</h2>
<table>
<thead><tr><th>Company</th><th>What you buy</th><th>Who else gets the borrower</th><th>Price, as published</th></tr></thead>
<tbody>
<tr><td>LendingTree</td><td>Leads from a comparison marketplace</td><td>Matches borrowers with up to five lenders</td><td>About $30 to $100 per lead (HousingWire)</td></tr>
<tr><td>Bankrate</td><td>Placement in rate tables, plus leads</td><td>Listed next to other lenders</td><td>About $100 to $200 per lead, with a large monthly minimum (HousingWire)</td></tr>
<tr><td>FreeRateUpdate</td><td>Live transfer calls</td><td>Not stated on its page</td><td>Pay per live connection, no minimum order; price not listed</td></tr>
<tr><td>LeadPops</td><td>Landing page software and ads in your name</td><td>Says leads are never shared or sold</td><td>Says $30 to $60 per exclusive lead, plus plans from $500 a month</td></tr>
<tr><td>Mortgage Research Center</td><td>Leads from sites such as VALoans.com and FHALoans.com</td><td>Exclusive and semi-exclusive (HousingWire)</td><td>Custom quote</td></tr>
<tr><td>Redfin mortgage marketplace</td><td>Leads from Redfin home shoppers</td><td>Says leads are exclusive</td><td>Minimum monthly spend; amount not listed</td></tr>
<tr><td>Own Up</td><td>A place in its lender network</td><td>Picks one lender per borrower, according to Shape Software</td><td>Not stated on its page</td></tr>
<tr><td>LoanBright</td><td>Exclusive and shared leads</td><td>Depends on the product</td><td>From $500 a month (HousingWire)</td></tr>
<tr><td>Kaleidico</td><td>A marketing agency for lenders</td><td>No one; it's your campaign</td><td>Agency retainer (HousingWire)</td></tr>
<tr><td>YPN USA (ours)</td><td>Local pages, an AI borrower assistant and one ZIP code</td><td>No other YPN USA loan officer in that ZIP code; other companies still market there</td><td>Free plan; paid plans $99, $199 and $299 a month</td></tr>
</tbody>
</table>
<p>Prices and terms change often. Confirm everything with the company before you sign.</p>

<h2>Four kinds of company, and who each one fits</h2>
<ul>
<li><strong>Marketplaces</strong> (LendingTree, Bankrate): plenty of borrowers who are comparing offers. They fit teams that answer in minutes and compete well on price.</li>
<li><strong>Lead and call sellers</strong> (FreeRateUpdate, Mortgage Research Center, LoanBright, Redfin, Own Up): someone else does the marketing and hands you the borrower. They fit loan officers with a budget and a tested phone process.</li>
<li><strong>Marketing you own</strong> (LeadPops, Kaleidico): the campaign and the contacts are yours. They fit people willing to wait a few months and pay for ads or fees.</li>
<li><strong>ZIP code platforms</strong> (YPN USA): one originator per area on that platform, with pages and follow-up built in. They fit solo loan officers and small teams who want to be known in one place. A new local page starts slowly, so plan on months, not days.</li>
</ul>

<h2>Who should not use YPN USA</h2>
<p>If you need fifty names by Friday, buy leads instead. We don't sell lead lists, we don't promise a number of borrowers, and a new local page takes time to be found. If you run a large call center, a marketplace will feed it faster.</p>

<h2>Seven questions to ask before you sign</h2>
<ol>
<li>How many lenders receive each borrower? Put the number in the contract.</li>
<li>Is the lead ever resold later as an aged lead?</li>
<li>Can I see the exact form and the consent wording the borrower saw?</li>
<li>Which sites or ads did last month's leads come from?</li>
<li>What gets credited: wrong numbers, duplicates, out-of-state borrowers?</li>
<li>Can I start month to month, and what's the minimum spend?</li>
<li>Is the fee fixed, or does it depend on a loan closing?</li>
</ol>
<p>The last one matters because a fee tied to a closed loan can raise RESPA questions. Ask your compliance team before you agree to one. For area-based offers, use the longer <a href="/blog/what-to-check-before-buying-mortgage-leads-in-a-zip-code">checklist for buying leads in a ZIP code</a>.</p>

<h2>Warning signs</h2>
<ul>
<li>"Exclusive" with no definition in the contract</li>
<li>A promised number of closings or a promised income</li>
<li>No sample of the consent form</li>
<li>A long contract before any test</li>
<li>A rep who can't say where the borrowers come from</li>
</ul>

<h2>How to run a fair 90-day test</h2>
<ol>
<li>Pick one company and set a spending limit you can afford to lose.</li>
<li>Decide who replies, and how fast, before the first lead arrives.</li>
<li>Log every lead: date, minutes to first reply, talked or not, applied or not, closed or not.</li>
<li>After 90 days, divide total spend by loans closed and compare it with your other sources in <a href="/blog/mortgage-lead-channels-ranked-for-2026">loan officer leads, ranked</a>.</li>
</ol>
<p>Not sure buying is right at all? Start with <a href="/blog/is-buying-mortgage-leads-worth-it">is buying mortgage leads worth it</a> and <a href="/blog/what-are-mortgage-leads">what mortgage leads are</a>.</p>

<h2>Sources</h2>
<ul>
${src(HOUSINGWIRE, "HousingWire: 9 top places to buy mortgage leads in 2026")}
${src("https://www.lendingtree.com/faq/", "LendingTree: FAQ")}
${src("https://www.bankrate.com/media-kit/", "Bankrate: media kit")}
${src("https://www.freerateupdate.com/live-transfer-leads", "FreeRateUpdate: live transfer leads")}
${src("https://www.leadpops.com/mortgage-leads", "LeadPops: mortgage leads")}
${src("https://www.mortgageresearchcenter.org/advertise/", "Mortgage Research Center: advertise")}
${src("https://www.redfin.com/mortgage-marketplace", "Redfin: mortgage marketplace")}
${src("https://www.ownup.com/lender-network/", "Own Up: lender network")}
${src("https://setshape.com/blog/best-mortgage-lead-generation-companies", "Shape Software: mortgage lead generation companies")}
${src(RESPA_FAQ, "CFPB: RESPA FAQs (Section 8 referral fees)")}
</ul>`,
  faq: [
    {
      q: "What is the best mortgage lead generation company?",
      a: "It depends on what you need. LendingTree and Bankrate offer shared volume, FreeRateUpdate sells live calls, LeadPops runs marketing in your name, and YPN USA gives one loan officer a ZIP code on its platform. Test one for 90 days and compare cost per closed loan.",
    },
    {
      q: "Where can I buy mortgage leads?",
      a: "From comparison marketplaces such as LendingTree and Bankrate, home search sites such as Redfin, lead and call sellers such as FreeRateUpdate, Mortgage Research Center and LoanBright, and aged lead stores. Ask each one how many lenders get the same borrower and how consent was collected.",
    },
    {
      q: "Which mortgage lead companies sell exclusive leads?",
      a: "LeadPops says its leads are never shared, and Redfin describes its marketplace leads as exclusive. HousingWire lists Mortgage Research Center and LoanBright as selling both exclusive and shared or semi-exclusive leads. Get the definition of exclusive in the contract.",
    },
    {
      q: "Which companies protect a loan officer's territory by ZIP code?",
      a: "YPN USA gives one loan officer each ZIP code within YPN USA, locked at the first payment on a paid plan. Other companies can still market in that ZIP code. With any other company, ask for its territory rule in writing.",
    },
    {
      q: "How much do mortgage lead companies charge?",
      a: "HousingWire lists about $30 to $100 per lead for LendingTree and $100 to $200 for Bankrate. Software and platforms charge monthly instead. YPN USA has a free plan and paid plans at $99, $199 and $299 a month.",
    },
    {
      q: "What should I ask a mortgage lead company before signing?",
      a: "Ask how many lenders get each borrower, whether leads are resold, to see the consent form, where leads come from, what gets credited, the minimum term, and whether the fee depends on a loan closing.",
    },
  ],
  closingHtml: closing(
    `<p><strong>Curious about your area?</strong> <a href="/check-zip">Check if your ZIP code is open</a>. It's free and takes a few seconds.</p>`,
  ),
};

export const HOW_TO_GET_MORTGAGE_LEADS: BlogPost = {
  slug: "how-to-get-mortgage-leads-without-buying-them-a-loan-officers-2026-playbook",
  title: "How to Get Mortgage Leads Without Buying Them: A Loan Officer's 2026 Playbook",
  metaTitle: "How to Get Mortgage Leads Without Buying Them (2026)",
  description:
    "How to get mortgage leads as a loan officer without paying per lead: eight steps in order, a weekly schedule, message examples and a 90-day scoreboard.",
  date: "2026-06-15",
  updated: DATE,
  author: AUTHOR,
  byline: BYLINE,
  readingMinutes: 9,
  cluster: "exclusive-mortgage-leads",
  html: `<p><strong>Short answer:</strong> to get mortgage leads without buying them, work in this order: contact everyone you already know, build four to six referral partners, complete your Google Business Profile, publish a few truly local pages, answer every inquiry within minutes, and follow up for months. The first two can bring conversations this week. Local search usually takes three to twelve months, so start it early and keep going.</p>

<h2>The eight steps, in order</h2>
<table>
<thead><tr><th>Step</th><th>What it costs</th><th>When it can start to pay</th></tr></thead>
<tbody>
<tr><td>1. Call and message people you know</td><td>An hour a day</td><td>This week</td></tr>
<tr><td>2. Work open houses</td><td>Two weekend afternoons a month</td><td>This month</td></tr>
<tr><td>3. Build four to six referral partners</td><td>Two calls or coffees a week</td><td>One to three months</td></tr>
<tr><td>4. Complete your Google Business Profile</td><td>One afternoon, then 15 minutes a week</td><td>One to six months</td></tr>
<tr><td>5. Publish local pages</td><td>One good page every two weeks</td><td>Three to twelve months</td></tr>
<tr><td>6. Answer borrower questions in public</td><td>One post or short video a week</td><td>Slow and steady</td></tr>
<tr><td>7. Reply within minutes, day or night</td><td>A process or an assistant</td><td>Right away</td></tr>
<tr><td>8. Follow up for months</td><td>One afternoon to set up</td><td>Every month after</td></tr>
</tbody>
</table>
<p>Timing is a planning guide, not a promise. Your market and your effort decide the rest.</p>

<h2>1. Start with people who already know you</h2>
<p>Export your phone contacts, email contacts and past clients into one list. Split it three ways: closed a loan with you in the last two years, closed longer ago, and people who know a lot of people. Send ten personal messages a day. For example:</p>
<blockquote><p>"Hi Maria, it's been about three years since we closed on the Oak Street house. Want me to do a quick review of your loan and what the home might be worth now? No cost, takes me ten minutes."</p></blockquote>
<p>New to the business? Use the same list-building step with former coworkers, neighbors and friends. <a href="/blog/how-to-get-clients-as-a-new-loan-officer-no-database-no-budget">This guide for new loan officers</a> has more openers.</p>

<h2>2. Work open houses</h2>
<p>An open house puts you in a room with people who are looking at homes today. Offer the agent something useful: a one-page cost sheet for that house, reviewed by your compliance team, and help at the sign-in table. Contact each visitor who agreed to hear from you within a day.</p>

<h2>3. Build a few real partnerships</h2>
<p>Look for agents who are busy and growing but don't have a favorite lender yet. Then add a CPA, an estate attorney and an insurance agent. Ask each one what usually goes wrong with their clients' loans and solve that. <a href="/blog/how-loan-officers-get-realtor-referrals-7-co-marketing-plays-that-work-in-2026">Seven co-marketing ideas</a> will get you started. Never pay for a referral: RESPA Section 8 bars it.</p>

<h2>4. Complete your Google Business Profile</h2>
<p>Pick the right main category, list your service area and hours, add real photos and answer every review. Ask happy clients for an honest review soon after closing, and never offer anything for it. The <a href="/blog/how-to-optimize-your-google-business-profile-as-a-loan-officer-2026-checklist">full checklist</a> takes one afternoon.</p>

<h2>5. Publish pages only you could write</h2>
<p>One page about FHA loans in your county, with the county's loan limit, local assistance programs and what sellers there expect, beats fifty copied city pages. Write about the places and loans you really close. <a href="/topics/local-seo-for-loan-officers">Local SEO for loan officers</a> explains how to choose the first five.</p>

<h2>6. Answer the questions you hear every week</h2>
<p>"How much do I need to put down?" "Can I buy with student loans?" Record a one-minute answer on your phone and post the same answer as text on your site. Clear, short answers are also what AI assistants such as ChatGPT tend to quote.</p>

<h2>7. Reply before the borrower moves on</h2>
<p>Every step above is wasted if a Saturday night question waits until Monday. Decide who or what replies when you can't. A <a href="/blog/24-7-mortgage-assistant">24/7 mortgage assistant</a> can answer general questions, ask the basics and hand you the borrower with a summary.</p>

<h2>8. Follow up longer than feels normal</h2>
<p>Many borrowers aren't ready for months. Set up a short sequence with their permission: a thank-you today, something useful in a week, then a check-in each month until they buy or ask you to stop. Copy the wording from <a href="/blog/email-follow-up-sequences-for-loan-officers-with-templates">these email follow-up templates</a>.</p>

<h2>A week you can repeat</h2>
<ul>
<li><strong>Monday:</strong> ten messages to people you know, answer all new inquiries</li>
<li><strong>Tuesday:</strong> ten messages, one partner call</li>
<li><strong>Wednesday:</strong> ten messages, one post or video</li>
<li><strong>Thursday:</strong> ten messages, one partner coffee</li>
<li><strong>Friday:</strong> ten messages, two review requests, update your numbers</li>
<li><strong>Every other weekend:</strong> one open house</li>
</ul>

<h2>Your 90-day scoreboard</h2>
<p>Write down four numbers every Friday: messages sent, conversations, applications and loans closed. Add the source next to each one. After 90 days you'll know which step brings loans in your market. Do more of that one. Then compare it with paid options in <a href="/blog/mortgage-lead-channels-ranked-for-2026">loan officer leads, ranked</a>.</p>

<h2>Where YPN USA helps</h2>
<p>YPN USA covers steps 5, 7 and 8: local borrower pages under your name, <a href="/cerebro">Cerebro</a> to answer at any hour, and follow-up emails to borrowers who opted in. Each paid plan includes one ZIP code that's exclusive within YPN USA and locks at your first payment. The conversations, the license and the loans stay yours. <a href="/check-zip">Check your ZIP code free</a>.</p>

<h2>Sources</h2>
<ul>
${src(RESPA_FAQ, "CFPB: RESPA FAQs (Section 8 referral fees)")}
${src(TCPA, "47 CFR 64.1200: TCPA consent and opt-out rules")}
${src("https://www.ftc.gov/business-guidance/resources/can-spam-act-compliance-guide-business", "FTC: CAN-SPAM Act compliance guide")}
${src("https://www.consumerfinance.gov/rules-policy/regulations/1026/24/", "CFPB: Regulation Z §1026.24, advertising and triggering terms")}
</ul>`,
  faq: [
    {
      q: "How do loan officers get mortgage leads without buying them?",
      a: "By contacting people they already know, building a few referral partners, completing a Google Business Profile, publishing local pages, answering inquiries within minutes and following up for months.",
    },
    {
      q: "How can a new loan officer get leads with no budget?",
      a: "Send ten personal messages a day to people you know, work open houses, and call two possible partners a week. Set up your Google Business Profile in the first week so reviews start building early.",
    },
    {
      q: "How long does it take to get mortgage leads from Google?",
      a: "Usually three to twelve months for new pages, and sometimes sooner for a well-reviewed Google Business Profile. It depends on your town, your competition and how useful your pages are.",
    },
    {
      q: "Are free mortgage leads really free?",
      a: "They cost time instead of money. Track your hours next to your closed loans so you can compare them fairly with paid sources.",
    },
    {
      q: "What is the fastest way to get mortgage leads?",
      a: "Personal messages to past clients and people you know. They already trust you, so a conversation can happen the same day.",
    },
  ],
  closingHtml: closing(
    `<p><strong>Ready to build demand in one place?</strong> <a href="/check-zip">Check if your ZIP code is open</a> or <a href="/pricing">see plans</a>, starting free.</p>`,
  ),
};

/* ------------------------------------------- answers added Dec 26 2026, evening */

const LEADPOPS_COST = "https://leadpops.com/blog/mortgage-leads-cost-2026";
const SHAPE_COST = "https://setshape.com/?p=1393";
const SOFTWARE_ADVICE = "https://www.softwareadvice.com/mortgage/";

export const BEST_MORTGAGE_BROKER_SOFTWARE: BlogPost = {
  slug: "best-mortgage-broker-software",
  title: "Best Software for Mortgage Brokers: What to Use and What It Costs",
  metaTitle: "Best Software for Mortgage Brokers and Its Cost (2026)",
  description:
    "The best software for mortgage brokers by job: loan origination, pricing, CRM and leads, with published prices and what The Mortgage Office costs.",
  date: DATE,
  author: AUTHOR,
  byline: BYLINE,
  readingMinutes: 8,
  cluster: "loan-officer-marketing",
  html: `<p><strong>Short answer:</strong> there isn't one best software for every mortgage broker, because no single product does every job well. Start with a loan origination system built for brokers. ARIVE is a strong first look because one seat includes the loan file, the borrower application and loan pricing, from $69.99 per loan officer a month billed yearly. LendingPad is the main alternative. Then add a CRM for past clients and something that brings in and answers new borrowers. Plan on roughly $70 to $300 a month for one person.</p>

<p><strong>Our interest:</strong> YPN USA publishes this page and makes one of the tools on it. We don't earn anything from the others, and we didn't test them. Prices come from the companies' own pages or from Capterra and Software Advice, read on December 26, 2026. Confirm them before you buy.</p>

<h2>What is the best software for mortgage brokers?</h2>
<p>It depends on which job is costing you loans today. Find your row, then compare two products, not ten.</p>
<table>
<thead><tr><th>The job</th><th>Look at first</th><th>Published price</th></tr></thead>
<tbody>
<tr><td>Run the loan file from application to lender submission (loan origination system, or LOS)</td><td>ARIVE</td><td>$69.99 per loan officer and $34.99 per support seat a month, billed yearly. Includes the borrower portal and pricing.</td></tr>
<tr><td>The same job, second option</td><td>LendingPad Broker Edition</td><td>Not on its own site. Capterra lists $59 a month.</td></tr>
<tr><td>Compare wholesale lenders' rates, if your LOS doesn't</td><td>Loansifter by Optimal Blue</td><td>From $79 a month. It says it covers more than 120 wholesale investors.</td></tr>
<tr><td>Keep in touch with past clients and agents (CRM)</td><td>BNTouch or Jungo</td><td>BNTouch $165 a month for one user. Jungo from $96 per user a month, billed yearly, plus a setup fee.</td></tr>
<tr><td>Bring in local borrowers and answer them at any hour</td><td>YPN USA (ours)</td><td>Free plan. Paid plans $99, $199 and $299 a month.</td></tr>
</tbody>
</table>

<h2>How to choose a loan origination system</h2>
<p>The LOS is the one you'll have open all day, so choose it first. Three checks matter more than a long feature list:</p>
<ul>
<li><strong>Your lenders are connected.</strong> Ask for the current list of wholesale lenders you can submit to from inside the system, and look for the three you use most.</li>
<li><strong>Pricing is included or it isn't.</strong> ARIVE's seats include a pricing engine. If yours doesn't, add the cost of a separate one.</li>
<li><strong>Your files can leave.</strong> Ask how you export every loan and document if you switch.</li>
</ul>
<p>Calyx and Encompass come up in most lists too. Capterra shows no public price for either, so you'll need a quote, and Encompass is mostly used by larger lenders. A solo broker rarely needs it.</p>

<h2>What does software cost for a mortgage broker's office?</h2>
<p>These three examples add up the published prices above. Your own quotes will differ.</p>
<table>
<thead><tr><th>Office</th><th>What's in it</th><th>Monthly total</th></tr></thead>
<tbody>
<tr><td>One broker, basics only</td><td>ARIVE, one loan officer seat</td><td>$69.99</td></tr>
<tr><td>One broker, full set</td><td>ARIVE ($69.99), Jungo ($96), YPN USA Pro ($99)</td><td>$264.99</td></tr>
<tr><td>Three loan officers and a processor, LOS only</td><td>ARIVE, three loan officer seats and one support seat</td><td>$244.96</td></tr>
</tbody>
</table>
<p>Credit reports, e-signature add-ons, texting charges and setup fees usually come on top. Ask each company for the first-year total in writing.</p>

<h2>How much does The Mortgage Office software cost?</h2>
<p>The Mortgage Office doesn't publish a price. Its website tells you to contact the sales team, who quote it for your business, and Capterra and Software Advice don't list a figure either.</p>
<p>Before you ask for that quote, check that it's the right kind of product. The Mortgage Office, often called TMO, is built for private lenders, cities, nonprofits and housing agencies that fund loans and collect the payments. It handles loan origination, servicing, investor reporting and fund management. A broker who sends loans to wholesale lenders normally needs an LOS like the ones above instead.</p>
<p>If you do service your own loans, these published prices on Software Advice give you something to compare a quote with: Bryt from $89 a month, LendingWise from $149 a month and Margill from $325 a month. Ask The Mortgage Office about setup, data transfer, training and the price per user or per loan as you grow.</p>

<h2>Where YPN USA fits, and where it doesn't</h2>
<p>YPN USA isn't a loan origination system, a pricing engine or a full CRM. It won't hold your loan files. It gives one loan officer local pages for a ZIP code, plus <a href="/cerebro">Cerebro</a>, an AI assistant that answers borrower questions day and night and hands you the conversation. Cerebro never quotes or locks rates and never makes credit decisions. If your problem is paperwork, buy the LOS first. If your files run fine but new borrowers are scarce, start with <a href="/blog/mortgage-broker-leads">how mortgage brokers get leads</a>.</p>

<h2>A sensible order to buy in</h2>
<ol>
<li><strong>First:</strong> an LOS connected to the lenders you already use.</li>
<li><strong>Second:</strong> a way to answer every new borrower within minutes. See <a href="/blog/speed-to-lead-for-mortgage-loan-officers">speed to lead</a>.</li>
<li><strong>Third:</strong> a CRM, once you have past clients to stay in touch with. We compare them in <a href="/best-crm-for-loan-officers">the best CRM for loan officers</a>, and <a href="/blog/mortgage-crm-vs-ai-assistant">CRM or AI assistant</a> explains the difference.</li>
<li><strong>Last:</strong> anything a rep calls all-in-one. Compare its price with the tools it would replace.</li>
</ol>
<p>Pay monthly for the first few months where you can. A yearly plan is cheaper only if you're still using it in month twelve.</p>

<h2>Sources</h2>
<ul>
${src("https://www.arive.com/pricing", "ARIVE: pricing")}
${src("https://lendingpad.com/business-type/broker/", "LendingPad: Broker Edition")}
${src("https://www.capterra.com/p/171891/LendingPad/pricing/", "Capterra: LendingPad pricing (updated December 11, 2026)")}
${src("https://www2.optimalblue.com/product-and-pricing-for-mortgage-brokers-loansifter", "Optimal Blue: Loansifter for mortgage brokers")}
${src("https://bntouch.com/pricing/", "BNTouch: pricing")}
${src("https://ijungo.com/pricing/", "Jungo: pricing")}
${src("https://www.themortgageoffice.com/frequently-asked-questions/", "The Mortgage Office: frequently asked questions (who it's for, pricing by contact)")}
${src(SOFTWARE_ADVICE, "Software Advice: mortgage software (starting prices)")}
</ul>`,
  faq: [
    {
      q: "What is the best software for mortgage brokers?",
      a: "There's no single best one. For the loan file itself, compare ARIVE and LendingPad first, since both have broker editions. Add a CRM such as BNTouch or Jungo for past clients, and a tool that brings in and answers new borrowers. Buy the piece that's costing you loans today.",
    },
    {
      q: "How much does The Mortgage Office software cost?",
      a: "The Mortgage Office doesn't publish a price; you contact its sales team for a quote. It's built for private lenders and agencies that service their own loans. For comparison, Software Advice lists Bryt from $89, LendingWise from $149 and Margill from $325 a month.",
    },
    {
      q: "How much does mortgage broker software cost per month?",
      a: "Plan on about $70 a month for a broker loan origination system seat, and roughly $265 a month for one person using an LOS, a CRM and a borrower assistant. ARIVE lists $69.99 per loan officer a month billed yearly, read on December 26, 2026.",
    },
    {
      q: "Do mortgage brokers need both an LOS and a CRM?",
      a: "Many use both, because they do different jobs. The LOS runs the loan file from application to closing. The CRM keeps you in touch before and after. A new broker can start with the LOS and add a CRM once there are past clients to follow up with.",
    },
    {
      q: "Is YPN USA a loan origination system?",
      a: "No. YPN USA is marketing technology for loan officers: local pages, one ZIP code per loan officer within YPN USA, and Cerebro, an AI assistant that answers borrowers. It doesn't store loan files, price loans or replace an LOS.",
    },
  ],
  closingHtml: closing(
    `<p><strong>Files under control but short on borrowers?</strong> <a href="/check-zip">Check if your ZIP code is open</a> or <a href="/pricing">see plans</a>, starting free.</p>`,
  ),
};

export const MORTGAGE_LEAD_COST: BlogPost = {
  slug: "what-do-mortgage-leads-cost-pricing-benchmarks-by-source",
  title: "How Much Does a Mortgage Lead Cost? Published Prices by Source",
  metaTitle: "How Much Does a Mortgage Lead Cost? (2026 Prices)",
  description:
    "A mortgage lead costs from under $1 for an old list to $250 or more for a live call. See published prices by source and work out your cost per closed loan.",
  date: "2026-08-17",
  updated: DATE,
  author: AUTHOR,
  byline: BYLINE,
  readingMinutes: 7,
  cluster: "exclusive-mortgage-leads",
  html: `<p><strong>Short answer:</strong> a fresh mortgage lead usually costs about $10 to $100 when it's shared with other lenders and $50 to $200 when it's sold to you alone. Live calls passed to you run about $40 to $250 or more, and old lists cost from under $1 to about $5 a name. The price per lead isn't what decides whether it pays. Divide what you spend by the loans you close, and compare that with what you earn on a loan.</p>

<h2>How much does a mortgage lead cost by source?</h2>
<p>Lead companies rarely publish a price list, so these are ranges reported by trade press and by companies that work in lead generation. We read them on December 26, 2026. Shape and leadPops sell to loan officers themselves, so treat their numbers as informed estimates.</p>
<table>
<thead><tr><th>Type of lead</th><th>Reported price per lead</th><th>Who reports it</th></tr></thead>
<tbody>
<tr><td>Aged leads (old inquiries)</td><td>About $0.35 to $5</td><td>Shape, leadPops</td></tr>
<tr><td>Shared web leads</td><td>$8 to $50</td><td>Shape ($8 to $50), leadPops ($10 to $40)</td></tr>
<tr><td>LendingTree</td><td>$30 to $100</td><td>HousingWire, leadPops</td></tr>
<tr><td>Zillow</td><td>$75 to $150</td><td>leadPops</td></tr>
<tr><td>Exclusive web leads</td><td>$50 to $200</td><td>Shape ($50 to $200), leadPops ($50 to $150 or more)</td></tr>
<tr><td>Bankrate</td><td>$100 to $250</td><td>HousingWire ($100 to $200), leadPops ($100 to $250 or more)</td></tr>
<tr><td>Live transfer calls</td><td>$40 to $250 or more</td><td>Shape</td></tr>
</tbody>
</table>
<p>Some companies charge by the month instead. HousingWire lists LoanBright from $500 a month, and many others quote each buyer separately.</p>

<h2>Why two leads can cost $20 and $200</h2>
<ul>
<li><strong>How many lenders get it.</strong> A borrower sold to five lenders costs each of them less than one sold once.</li>
<li><strong>How fresh it is.</strong> Someone who asked an hour ago is worth more than someone who asked last spring.</li>
<li><strong>What was checked.</strong> A name and a phone number is cheap. A borrower who gave their credit range, price and timeline, or who is on the phone now, isn't.</li>
<li><strong>Loan type, state and season.</strong> When more lenders want the same borrower, the price goes up.</li>
</ul>
<p>If the word "exclusive" is in the price, ask what it covers and for how long. Our guide to <a href="/blog/where-to-get-exclusive-mortgage-leads">where to get exclusive mortgage leads</a> has the questions.</p>

<h2>The number that matters: cost per closed loan</h2>
<p><strong>Cost per closed loan = price per lead ÷ the share of leads that close.</strong></p>
<p>The close rates below are made up to show the math. Use your own.</p>
<table>
<thead><tr><th>Lead price</th><th>Example close rate</th><th>Leads per closed loan</th><th>Cost per closed loan</th></tr></thead>
<tbody>
<tr><td>$5</td><td>0.25%</td><td>400</td><td>$2,000</td></tr>
<tr><td>$40</td><td>1%</td><td>100</td><td>$4,000</td></tr>
<tr><td>$100</td><td>4%</td><td>25</td><td>$2,500</td></tr>
<tr><td>$200</td><td>5%</td><td>20</td><td>$4,000</td></tr>
</tbody>
</table>
<p>In this example the $40 lead costs more per loan than the $100 lead. The $5 lead looks best until you count 400 people to call. For a side-by-side worksheet, see <a href="/blog/exclusive-vs-shared-mortgage-leads-real-cost-math">exclusive vs shared leads: the real cost math</a>.</p>

<h2>What to budget for a fair test</h2>
<p>Buy enough leads to learn something. If you expect about 1 in 50 to close, 20 leads tell you nothing. At $60 each, 50 leads is $3,000 and 100 leads is $6,000, before software and your time. Give it 90 days, because many borrowers take months to buy.</p>
<p>Then compare the result with what you earn. Our breakdown of <a href="/blog/how-much-do-loan-officers-make-per-loan">what loan officers make per loan</a> shows typical commissions, and <a href="/blog/is-buying-mortgage-leads-worth-it">is buying mortgage leads worth it</a> has the break-even math.</p>

<h2>Costs that aren't in the price</h2>
<ul>
<li><strong>Bad contacts.</strong> Ask what gets credited: wrong numbers, duplicates, borrowers outside your states.</li>
<li><strong>Minimums.</strong> HousingWire notes that Bankrate asks for a large monthly commitment.</li>
<li><strong>Your hours.</strong> Every lead needs several calls and texts. Cheap leads need the most.</li>
<li><strong>Consent.</strong> You need proof that the borrower agreed to calls and texts. Ask to see the form.</li>
</ul>
<p>Keep the fee fixed. Paying a company only when a loan closes can look like paying for a referral, which RESPA Section 8 restricts. Ask your compliance team first.</p>

<h2>What it costs to not buy leads</h2>
<p>Referrals, a Google Business Profile and local pages have no price per lead, but they cost hours and take months to work. The full plan is in <a href="/blog/how-to-get-mortgage-leads-without-buying-them-a-loan-officers-2026-playbook">how to get mortgage leads without buying them</a>.</p>
<p>YPN USA, which is our company, doesn't sell leads by the piece. It has a free plan and paid plans at $99, $199 and $299 a month that include one ZIP code no other YPN USA loan officer can hold. We don't promise a number of borrowers, and a new local page takes time to be found.</p>

<h2>Sources</h2>
<ul>
${src(HOUSINGWIRE, "HousingWire: 9 top places to buy mortgage leads in 2026")}
${src(LEADPOPS_COST, "leadPops: what mortgage leads cost in 2026 (updated September 2026)")}
${src(SHAPE_COST, "Shape Software: mortgage lead prices by type")}
${src(RESPA_FAQ, "CFPB: RESPA FAQs (Section 8 referral fees)")}
</ul>`,
  faq: [
    {
      q: "How much does a mortgage lead cost?",
      a: "About $10 to $100 for a fresh lead shared with other lenders, $50 to $200 for one sold only to you, $40 to $250 or more for a live call, and under $1 to about $5 for an old lead. These are ranges reported by HousingWire, Shape and leadPops, read on December 26, 2026.",
    },
    {
      q: "How much does LendingTree charge loan officers per lead?",
      a: "HousingWire and leadPops both report about $30 to $100 per lead. LendingTree matches a borrower with up to five lenders, so you'll be competing for the same person. Ask LendingTree for a current quote for your state and loan types.",
    },
    {
      q: "How much do exclusive mortgage leads cost?",
      a: "Shape reports $50 to $200 for an exclusive web lead, and leadPops reports $50 to $150 or more. Get the meaning of exclusive in writing, including whether the lead is sold again later as an aged lead.",
    },
    {
      q: "How much do live transfer mortgage leads cost?",
      a: "Shape reports about $40 to $250 or more per call. The price depends on how much was checked before the call reaches you, so ask what the borrower was asked and what counts as a billable call.",
    },
    {
      q: "What is a good cost per closed loan?",
      a: "One that leaves most of your commission after your time and software. If you earn $4,000 on a typical loan, a source that costs $2,000 per closed loan leaves half. Work it out for each source over at least 90 days.",
    },
  ],
  closingHtml: closing(
    `<p><strong>Want borrowers you don't share with four other lenders?</strong> <a href="/check-zip">Check if your ZIP code is open</a> or <a href="/pricing">see plans</a>, starting free.</p>`,
  ),
};

/** New answers first, then rewrites that replace an imported post at the same address. */
export const GAP_POSTS: readonly BlogPost[] = [
  MORTGAGE_ASSISTANT_24_7,
  MORTGAGE_BROKER_LEADS,
  WHAT_ARE_MORTGAGE_LEADS,
  BEST_MORTGAGE_BROKER_SOFTWARE,
];
export const GAP_REWRITES: readonly BlogPost[] = [
  LOAN_OFFICER_LEADS_RANKED,
  MORTGAGE_LEAD_COMPANIES,
  HOW_TO_GET_MORTGAGE_LEADS,
  MORTGAGE_LEAD_COST,
];
