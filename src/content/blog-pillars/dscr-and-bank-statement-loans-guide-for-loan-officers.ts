import { AUTHOR_NAME } from "@/lib/author";
import type { PillarPost } from "@/content/blog-pillars/types";

/**
 * Pillar guide (Dec 23 2026): DSCR investor loans and bank statement loans, the two largest
 * non-QM niches for loan officers. Hub for the existing non-QM posts listed in `children`.
 * Regulatory points are cited to primary sources checked on Dec 23 2026 (12 CFR 1026.3 and its
 * official interpretation, 1026.43, Fannie Mae B3-3.5-01, 12 CFR 1024.14, FDIC TCPA manual).
 * DSCR minimums, expense factors, reserve rules and short-term rental rules are lender-specific,
 * so the body says they vary instead of quoting any one lender. Worked examples are hypothetical
 * round numbers with no interest rate. /self-employed-mortgage and /mortgage-loans/* are
 * borrower pages, so they are not linked here.
 */
export const PILLAR_DSCR_BANK_STATEMENT: PillarPost = {
  pillar: true,
  slug: "dscr-and-bank-statement-loans-guide-for-loan-officers",
  title: "DSCR and Bank Statement Loans: A Guide for Loan Officers",
  metaTitle: "DSCR and Bank Statement Loans: Guide for Loan Officers",
  description:
    "DSCR loans qualify rentals on rent; bank statement loans qualify the self-employed on deposits. How each works, who fits, what to verify and how to market.",
  date: "2026-12-23",
  updated: "2026-12-26",
  author: AUTHOR_NAME,
  readingMinutes: 12,
  cluster: "loan-programs-and-niches",
  children: [
    "niche-non-qm-loan-strategies",
    "how-loan-originators-can-target-real-estate-investors-with-dscr-loan-marketing",
    "bank-statement-loans-for-self-employed-buyers-an-mlo-lead-generation-guide",
    "how-mlos-can-win-more-non-qm-loans-in-a-high-interest-rate-environment",
    "dscr-jumbo-fha-va-mlo-product-demand",
  ],
  video: {
    id: "zqozOJdRYAc",
    title: "The 7 Real DSCR Loan Approval Secrets",
    description:
      "A short explainer from David Jonathan Moore, MBA on what DSCR lenders look at when they review an investment property loan.",
    uploadDate: "2026-04-20T00:17:06Z",
    duration: "PT2M34S",
  },
  html: `<p><strong>Short answer:</strong> a DSCR loan qualifies an investment property mainly on whether its rent covers the monthly housing payment, and is usually made as a business-purpose loan to an investor. A bank statement loan qualifies a self-employed borrower on deposits shown in 12 or 24 months of bank statements instead of tax returns, and when it is consumer credit the ability-to-repay rule still applies. Both are non-QM programs whose terms vary by lender, so the loan officer's job is matching the borrower to the right program and documenting it cleanly.</p>

<p><em>Educational information only. Marketing technology only &mdash; not a commitment to lend. Nothing here is legal, tax, credit or rate advice.</em></p>

<h2 id="what-non-qm-means">What non-QM means, and why these two programs lead it</h2>
<p>A qualified mortgage, or QM, is a loan that meets one of the definitions in <a href="https://www.ecfr.gov/current/title-12/chapter-X/part-1026/subpart-E/section-1026.43" target="_blank" rel="noopener nofollow">12 CFR 1026.43(e)</a> and related paragraphs. The general definition limits loan features such as negative amortization, balloon payments and terms over 30 years, caps points and fees, and requires the creditor to consider and verify income, assets and debts. A loan that does not meet a QM definition is "non-QM." Non-QM does not mean unregulated or undocumented. It means the loan is underwritten to the lender's own guidelines instead of a QM safe harbor or presumption.</p>
<p>DSCR and bank statement loans lead the non-QM market for loan officers because they solve the two most common reasons a strong borrower fails agency guidelines:</p>
<ul>
<li><strong>The investor problem.</strong> Real estate investors often show low taxable income because of depreciation and expenses, or own enough properties that agency rules become hard to meet. A DSCR loan looks at the property's rent instead.</li>
<li><strong>The self-employed problem.</strong> Business owners write off expenses, so tax returns understate what they actually take in. A bank statement loan looks at deposits instead.</li>
</ul>
<p>Every term in this guide, from minimum ratios to reserves to expense factors, is set by each lender and changes over time. Treat any number you hear as one lender's matrix, not a rule. The <a href="/topics/loan-programs-and-niches">loan programs and niches hub</a> collects our related guides.</p>

<h2 id="atr-and-business-purpose">The rules underneath: ability to repay and business purpose</h2>
<h3>Bank statement loans are usually consumer credit</h3>
<p>When the borrower is buying or refinancing a home they will live in, the loan is consumer credit secured by a dwelling, and the ability-to-repay rule in <a href="https://www.ecfr.gov/current/title-12/chapter-X/part-1026/subpart-E/section-1026.43" target="_blank" rel="noopener nofollow">12 CFR 1026.43(c)</a> applies whether or not the loan is QM. The creditor must make a reasonable, good-faith determination that the consumer can repay, considering eight factors that include income or assets, debts, the monthly payment and credit history. Income the creditor relies on must be verified with "third-party records that provide reasonably reliable evidence," and the rule lists financial institution records among the examples. That is the regulatory basis for using bank statements to verify income on a consumer loan.</p>
<h3>DSCR loans are usually business-purpose credit</h3>
<p>Regulation Z does not apply to "an extension of credit primarily for a business, commercial or agricultural purpose," under <a href="https://www.ecfr.gov/current/title-12/chapter-X/part-1026/subpart-A/section-1026.3" target="_blank" rel="noopener nofollow">12 CFR 1026.3(a)</a>. The CFPB's <a href="https://www.consumerfinance.gov/rules-policy/regulations/1026/interp-3/" target="_blank" rel="noopener nofollow">official interpretation of 1026.3</a> says credit to acquire, improve or maintain rental property that is not owner-occupied is deemed to be for business purposes, regardless of the number of units, and that a property is not treated as non-owner-occupied if the owner expects to occupy it for more than 14 days in the coming year. Owner-occupied rentals follow different rules, and for other cases the creditor weighs the factors the interpretation lists.</p>
<p>That is why most DSCR loans are written for non-owner-occupied rentals, and why many lenders ask the borrower to sign an occupancy and business-purpose statement. Two cautions:</p>
<ul>
<li><strong>Purpose is a fact question.</strong> A cash-out on a rental used mainly for personal spending, or an "investor" who plans to move in, can change the analysis. Ask, document and escalate unclear cases.</li>
<li><strong>Other laws may still apply.</strong> State licensing and lending laws, fair lending rules and RESPA questions do not disappear because Regulation Z does not apply. Confirm treatment with your compliance team or counsel.</li>
</ul>

<h2 id="how-dscr-works">How DSCR is calculated, in general</h2>
<p>DSCR stands for debt service coverage ratio. Many lenders calculate it as the property's qualifying monthly rent divided by its monthly housing payment, often called PITIA: principal, interest, property taxes, insurance and association dues where they apply. A ratio above 1.00 means the rent covers the payment; below 1.00 means it does not.</p>
<p>What varies by lender:</p>
<ul>
<li><strong>Which rent counts.</strong> A current lease, the market rent from the appraiser's comparable rent analysis, or the lower of the two. Vacant or newly purchased properties usually rely on market rent.</li>
<li><strong>What is in the payment.</strong> Most include taxes, insurance and dues. Some include flood insurance or other items.</li>
<li><strong>The minimum ratio.</strong> Some lenders accept ratios near or below 1.00 with tighter terms; others require more coverage. Programs and pricing change, so check the current matrix.</li>
<li><strong>Everything else.</strong> Credit score floors, down payment or equity, reserves, entity vesting, prepayment terms and property types all differ by lender.</li>
</ul>
<h3>Hypothetical DSCR example</h3>
<p><strong>Hypothetical, round numbers, no rate.</strong> A single-family rental has a qualifying market rent of 3,000 dollars a month. The full monthly payment, including principal, interest, taxes, insurance and dues, is 2,500 dollars. DSCR is 3,000 divided by 2,500, or 1.20. If that lender's minimum for the borrower's profile is at or below 1.20, the property meets the coverage test; the file still has to pass credit, equity, reserves and property review. If the rent were 2,300 dollars, the ratio would be 0.92, and the officer would check whether the lender offers a lower-ratio option or whether more down payment changes the payment enough.</p>

<h2 id="how-bank-statement-income-works">How bank statement income is typically figured</h2>
<p>Bank statement programs replace tax returns with deposit history. The structure is similar across lenders; the details are not.</p>
<ul>
<li><strong>12 or 24 months.</strong> Most programs offer a 12-month and a 24-month option. A longer window can smooth seasonal income; a shorter one can help a business that has grown.</li>
<li><strong>Personal or business statements.</strong> With personal statements, lenders typically average eligible deposits. With business statements, they typically apply an expense factor to gross deposits, or use a profit-and-loss statement.</li>
<li><strong>Expense factors vary.</strong> Some lenders use a fixed expense factor by business type; some accept a lower factor supported by a CPA or tax preparer letter or a prepared profit-and-loss statement. Never assume a factor; read the guideline.</li>
<li><strong>Eligible deposits.</strong> Transfers between the borrower's own accounts, loan proceeds and other non-business deposits are usually excluded. Large or unusual deposits often need a written explanation and a paper trail.</li>
<li><strong>Ownership and history.</strong> Lenders typically verify that the borrower owns the business and has been self-employed for a minimum period, often through a CPA letter, business license or state registration.</li>
</ul>
<h3>Hypothetical bank statement example</h3>
<p><strong>Hypothetical, round numbers, no rate.</strong> A contractor submits 24 months of business statements showing 480,000 dollars of eligible deposits after transfers are removed. If the lender's guideline applied an expense factor of one half for that business type, qualifying income would be 240,000 dollars over 24 months, or 10,000 dollars a month. The lender then runs its own debt-to-income and ability-to-repay review on that figure. A different lender, or a CPA-supported profit-and-loss statement, could produce a different number.</p>

<h2 id="side-by-side">DSCR vs bank statement vs conventional full doc</h2>
<table>
<thead><tr><th scope="col">Factor</th><th scope="col">DSCR</th><th scope="col">Bank statement</th><th scope="col">Conventional full doc</th></tr></thead>
<tbody>
<tr><th scope="row">What qualifies</th><td>The property's rent against its payment</td><td>The borrower's deposits</td><td>Documented income, often tax returns for the self-employed</td></tr>
<tr><th scope="row">Typical occupancy</th><td>Non-owner-occupied rentals</td><td>Primary home, second home or investment, by lender</td><td>Primary, second home or investment</td></tr>
<tr><th scope="row">Usual credit type</th><td>Business-purpose</td><td>Consumer credit when owner-occupied</td><td>Consumer credit when owner-occupied</td></tr>
<tr><th scope="row">Ability-to-repay rule</th><td>Generally not, if truly business-purpose</td><td>Yes, when consumer credit</td><td>Yes, when consumer credit</td></tr>
<tr><th scope="row">Personal income documents</th><td>Usually none</td><td>12 or 24 months of statements, plus CPA letter or P&amp;L where required</td><td>Per agency rules; Fannie Mae generally wants a two-year earnings history for the self-employed</td></tr>
<tr><th scope="row">Down payment and reserves</th><td>Lender-specific, often more than agency</td><td>Lender-specific, often more than agency</td><td>Per agency program</td></tr>
<tr><th scope="row">Best fit</th><td>Investors with strong rents and low taxable income</td><td>Self-employed borrowers whose returns understate cash flow</td><td>Borrowers whose returns support the payment</td></tr>
</tbody>
</table>
<p>On the conventional column, Fannie Mae's <a href="https://selling-guide.fanniemae.com/sel/b3-3.5-01/underwriting-factors-and-documentation-self-employed-borrower" target="_blank" rel="noopener nofollow">B3-3.5-01, Underwriting Factors and Documentation for a Self-Employed Borrower</a> generally requires a two-year history of prior earnings, allows income with a shorter history only under stated conditions, and permits one year of returns for some established businesses. Always run the agency option first: if a self-employed borrower qualifies conventionally, that is often the better outcome for them.</p>

<h2 id="which-borrower-fits">Which borrower fits which program</h2>
<p>Use these decision rules on the first call, before you pull credit or quote anything.</p>
<ol>
<li><strong>Will the borrower live in the property?</strong> If yes, DSCR is generally off the table. Look at conventional or government first, then bank statement.</li>
<li><strong>If it is a rental, does the rent cover the payment?</strong> Estimate rent and the full payment. If coverage looks strong, DSCR is a candidate. If it looks thin, check whether conventional investor financing works with the borrower's documented income.</li>
<li><strong>If they are self-employed, do the tax returns support the payment?</strong> If yes, conventional is usually the first path. If write-offs push qualifying income too low, a bank statement program is the candidate.</li>
<li><strong>Are the business and personal accounts separate?</strong> Clean, separate business deposits make bank statement files much easier. Heavily commingled accounts need a careful review before you set expectations.</li>
<li><strong>How long have they been self-employed?</strong> Short histories narrow options on every program.</li>
<li><strong>What are their reserves and down payment?</strong> Non-QM programs commonly expect more of both. Know the borrower's liquid assets before presenting options.</li>
</ol>

<h2 id="document-checklists">Document checklists for each program</h2>
<table>
<thead><tr><th scope="col">Document</th><th scope="col">DSCR</th><th scope="col">Bank statement</th></tr></thead>
<tbody>
<tr><th scope="row">Application and photo ID</th><td>Yes</td><td>Yes</td></tr>
<tr><th scope="row">Credit report authorization</th><td>Yes</td><td>Yes</td></tr>
<tr><th scope="row">Bank statements for income</th><td>No, usually</td><td>12 or 24 months, personal or business</td></tr>
<tr><th scope="row">Asset and reserve statements</th><td>Yes</td><td>Yes</td></tr>
<tr><th scope="row">Lease or rent analysis</th><td>Current lease if leased; appraisal rent analysis</td><td>Only if rental income is used</td></tr>
<tr><th scope="row">Proof of business ownership</th><td>Entity documents if vesting in an LLC</td><td>CPA or tax preparer letter, license or registration</td></tr>
<tr><th scope="row">Profit-and-loss statement</th><td>No</td><td>When the lender requires or the borrower uses one</td></tr>
<tr><th scope="row">Occupancy or business-purpose statement</th><td>Commonly required</td><td>Occupancy statement</td></tr>
<tr><th scope="row">Property tax, insurance and dues figures</th><td>Yes, for the payment</td><td>Yes, for the payment</td></tr>
<tr><th scope="row">Letters of explanation</th><td>For credit or property questions</td><td>For large or unusual deposits and gaps</td></tr>
</tbody>
</table>

<h2 id="marketing-each-niche">How to market each niche</h2>
<h3>DSCR: investors and the people around them</h3>
<ul>
<li><strong>Property managers.</strong> They see investors buying, selling and refinancing every month. Offer to review rent and payment coverage on a hypothetical property, never a rate.</li>
<li><strong>Investor-friendly agents and local investor groups.</strong> A short talk on how DSCR is calculated and what lenders review is more useful than a pitch.</li>
<li><strong>Content that answers investor questions.</strong> "Does my rent cover the payment?" "Can I close in an LLC?" A page that explains the general rules, with a way to start a scenario, earns trust.</li>
</ul>
<h3>Bank statement: the self-employed and their advisors</h3>
<ul>
<li><strong>CPAs and bookkeepers.</strong> They know which clients have strong cash flow and low taxable income. Explain how deposit-based qualifying works and what a CPA letter typically covers, and send tax questions back to them.</li>
<li><strong>Self-employed trades.</strong> Contractors, owner-operator truckers, agricultural businesses, salon owners and similar trades often hear "no" from a bank. Speak to their situation in plain language.</li>
<li><strong>Insurance agents and business bankers.</strong> They serve the same owners and can make introductions.</li>
</ul>
<h3>Keep every channel compliant</h3>
<p>Referral relationships with agents, property managers and other settlement service providers fall under <a href="https://www.ecfr.gov/current/title-12/chapter-X/part-1024/subpart-B/section-1024.14" target="_blank" rel="noopener nofollow">RESPA Section 8 in 12 CFR 1024.14</a>, which prohibits giving or accepting a fee, kickback or thing of value for referrals. Calls and texts fall under the TCPA; the FDIC's <a href="https://www.fdic.gov/consumer-compliance-examination-manual/viii-5-telephone-consumer-protection-act" target="_blank" rel="noopener nofollow">TCPA examination procedures</a> summarize the calling-hour, do-not-call and written-consent rules and note that a text counts as a call. Review campaigns with your compliance team.</p>
<p>On the response side, Cerebro, YPN USA's AI assistant, answers borrower questions in chat on your pages and takes intake, sends follow-up emails to borrowers who opted in, texts only with consent within quiet hours, and books appointments. It never quotes or locks rates or makes credit decisions, and it can run live or wait for your approval. See <a href="/cerebro">how Cerebro works</a>, the <a href="/loan-types/dscr-loan-leads">DSCR loan leads page for loan officers</a>, the <a href="/loan-types/investor-mortgage-leads">investor mortgage leads page</a>, and <a href="/features/niche-lead-magnets">niche lead magnets</a> for program-specific pages under your name.</p>

<h2 id="officer-workflow">A step-by-step workflow from first call to submission</h2>
<ol>
<li><strong>Ask occupancy and purpose first.</strong> Owner-occupied or rental, and what any cash is for. Document the answer.</li>
<li><strong>Screen the agency option.</strong> If tax returns or documented income work for conventional or government, present that path.</li>
<li><strong>Pick the non-QM program</strong> using the decision rules above, and choose two or three lenders whose current guidelines fit.</li>
<li><strong>Collect the right documents once.</strong> Use the checklist table. Ask for every page of every statement.</li>
<li><strong>Pre-review the file yourself.</strong> For DSCR, estimate coverage with realistic taxes, insurance and dues. For bank statements, remove transfers, flag large deposits and get explanations up front.</li>
<li><strong>Confirm the lender's numbers in writing.</strong> Minimum ratio, expense factor, reserves and property rules from the current matrix, not from memory.</li>
<li><strong>Set expectations.</strong> Explain that non-QM terms and costs differ from agency loans, without quoting rates you have not locked through your lender.</li>
<li><strong>Submit a clean package</strong> with a short cover note explaining the income or rent story.</li>
<li><strong>Keep the referral partner informed</strong> at each milestone.</li>
</ol>

<h2 id="verify-before-you-take-the-file">What to verify before you take the file</h2>
<ul>
<li><strong>Occupancy is real.</strong> A DSCR borrower who plans to live in the home is not a DSCR borrower.</li>
<li><strong>Business purpose is documented</strong> for DSCR, and the cash-out purpose makes sense.</li>
<li><strong>Rent is supportable.</strong> A lease, market data or both, for the property type and area.</li>
<li><strong>Short-term rental rules.</strong> Whether and how a lender counts short-term or vacation rental income varies widely. Confirm before you use it.</li>
<li><strong>Self-employment history and ownership</strong> meet the lender's minimums.</li>
<li><strong>Accounts are clean.</strong> Business and personal accounts are separated, or the lender has a method for commingled accounts.</li>
<li><strong>Large deposits are explained and sourced.</strong></li>
<li><strong>Reserves and down payment are available</strong> and documented.</li>
<li><strong>Entity vesting</strong> for DSCR: the lender accepts the entity type and the borrower can produce the documents.</li>
<li><strong>State rules.</strong> Some states have their own requirements for business-purpose lending or non-QM loans. Ask compliance.</li>
</ul>

<h2 id="common-mistakes">Common mistakes</h2>
<ul>
<li><strong>Skipping the conventional check.</strong> Putting a borrower who qualifies conventionally into non-QM rarely serves them.</li>
<li><strong>Commingled accounts discovered late.</strong> Personal spending and business deposits in one account can sink a bank statement file. Ask on the first call.</li>
<li><strong>Unexplained large deposits.</strong> Ask about every unusual deposit before submission, not after the underwriter does.</li>
<li><strong>Using lease rent the lender won't accept.</strong> Know whether the lender uses lease rent, market rent or the lower of the two.</li>
<li><strong>Assuming short-term rental income counts.</strong> Treatment varies by lender; some exclude it, some use specific data sources.</li>
<li><strong>Underestimating the payment.</strong> Low tax or insurance estimates make DSCR look better than it is. Use real figures.</li>
<li><strong>Treating DSCR as "no rules."</strong> Business-purpose loans still need honest occupancy and purpose statements, and state law still applies.</li>
<li><strong>Quoting one lender's matrix as the market.</strong> Terms change often. Say "this lender currently requires," not "DSCR requires."</li>
</ul>

<h2 id="more-on-this-topic">More on DSCR, bank statement and non-QM lending</h2>
<ul>
<li><a href="/blog/niche-non-qm-loan-strategies">Niche and non-QM loan strategies</a>: the wider set of non-QM niches and how to match borrower profiles to them.</li>
<li><a href="/blog/how-loan-originators-can-target-real-estate-investors-with-dscr-loan-marketing">How loan originators can target investors with DSCR loan marketing</a>: messaging and channels aimed at investors.</li>
<li><a href="/blog/bank-statement-loans-for-self-employed-buyers-an-mlo-lead-generation-guide">Bank statement loans for self-employed buyers</a>: building a pipeline of business owners and the partners who serve them.</li>
<li><a href="/blog/how-mlos-can-win-more-non-qm-loans-in-a-high-interest-rate-environment">Winning non-QM loans when rates are elevated</a>: leading with solutions and process rather than price.</li>
<li><a href="/tools/loan-officers">Free tools directory for loan officers</a>: loan limit, condo and flood map lookups to run before a file goes to a lender.</li>
<li><a href="/research/mortgage-denial-rates">Mortgage denial rates in 100 metro areas</a>: where home purchase applications were turned down most often in 2025.</li>
</ul>
<p>For area context, our <a href="/research">county market research</a> shows local housing data, and <a href="/features/hyper-local-seo-pages">hyper-local pages</a> put program content in front of borrowers in your area. One loan officer holds each ZIP code in YPN USA; only the first payment on a paid plan locks a ZIP code, and a free account does not hold one. Our sourcing standards are in the <a href="/editorial-policy">editorial policy</a>, and licensing details are in our <a href="/licensing-disclosures">licensing disclosures</a>.</p>`,
  faq: [
    {
      q: "How is DSCR calculated?",
      a: "Many lenders divide the property's qualifying monthly rent by its full monthly payment, including principal, interest, taxes, insurance and dues. Which rent counts and the minimum ratio vary by lender.",
    },
    {
      q: "Does the ability-to-repay rule apply to DSCR loans?",
      a: "Generally not when the loan is truly for business purposes. Regulation Z exempts business-purpose credit, and the CFPB's interpretation treats credit for non-owner-occupied rental property as business purpose. Confirm treatment for each file with your compliance team.",
    },
    {
      q: "Can bank statements be used to verify income under the ability-to-repay rule?",
      a: "Yes. 12 CFR 1026.43(c)(4) requires verification with reasonably reliable third-party records and lists financial institution records among them. Each lender sets how deposits are converted to qualifying income.",
    },
    {
      q: "Should I use 12 or 24 months of bank statements?",
      a: "It depends on the borrower and the lender. A longer window can smooth seasonal income, while a shorter one may help a growing business. Compare both under the lender's current guideline.",
    },
    {
      q: "Can a borrower live in a property financed with a DSCR loan?",
      a: "Generally no. DSCR programs are designed for non-owner-occupied rentals, and the business-purpose treatment depends on the borrower not occupying the property beyond what the rules allow.",
    },
    {
      q: "Does short-term rental income count for DSCR?",
      a: "It varies widely by lender. Some exclude it, some accept it with specific documentation or data sources. Confirm the lender's current rule before using it.",
    },
  ],
  closingHtml: `<p><strong>Want investors and self-employed borrowers in your area to find you first?</strong> <a href="/check-zip">Check your ZIP code free</a>, or see <a href="/cerebro">how Cerebro follows up with borrowers</a>.</p>
<p class="text-sm">Marketing technology only &mdash; not a commitment to lend. Educational information, not legal, tax, credit or rate advice.</p>`,
};
