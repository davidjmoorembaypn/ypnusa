import { AUTHOR_NAME } from "@/lib/author";
import type { PillarPost } from "@/content/blog-pillars/types";

/**
 * Pillar guide: asset depletion / assets-as-income mortgage qualifying for licensed loan officers
 * (Dec 23 2026). Agency rules checked against Fannie Mae Selling Guide B3-3.4-06 (03/04/2026),
 * Freddie Mac Guide Section 5307.1 and Freddie Mac Guide Bulletin 2026-10 (Aug 5 2026, settlement
 * dates on or after Feb 3 2027, sellers may implement immediately), Regulation Z 1026.43 and the
 * June 2025 FHFA crypto order as described in the Senate Banking Committee letter. Non-QM terms vary
 * by lender and are described only in general. No rates, no statistics.
 */

export const PILLAR_ASSET_DEPLETION: PillarPost = {
  pillar: true,
  slug: "asset-depletion-mortgage-loans-guide-for-loan-officers",
  title: "Asset Depletion Mortgage Loans: A Guide for Loan Officers",
  metaTitle: "Asset Depletion Mortgage Loans: A Loan Officer's Guide",
  description:
    "Asset depletion loans let borrowers qualify on savings and retirement assets, not paychecks. Agency formulas, Freddie Mac's 2027 change, who fits.",
  date: "2026-12-23",
  updated: "2026-12-26",
  author: AUTHOR_NAME,
  readingMinutes: 12,
  cluster: "loan-programs-and-niches",
  children: [],
  html: `<p><strong>Short answer:</strong> an asset depletion loan, also called asset utilization or "assets as income," lets a borrower qualify by turning eligible savings, investment or retirement balances into a monthly income figure instead of relying on wages. Fannie Mae and Freddie Mac both allow it under set formulas, and Freddie Mac's Guide Bulletin 2026-10 widens its version for settlement dates on or after February 3, 2027, while non-QM lenders offer their own versions with terms that vary by lender.</p>

<p><em>Educational information only. Marketing technology only &mdash; not a commitment to lend. Nothing here is legal, tax, credit or rate advice.</em></p>

<h2 id="what-asset-depletion-is">What asset depletion means</h2>
<p>Most mortgage files prove repayment with a paycheck, a pension or self-employment income. An asset depletion file proves it with money the borrower already has. The lender takes a documented pool of eligible assets, subtracts what the borrower needs to close, and spreads the rest over a set number of months. The result is treated as qualifying income in the debt-to-income ratio.</p>
<p>The borrower does not have to withdraw that money every month. The calculation is a way of showing capacity, not a spending plan. Whether and when to take distributions is a tax and financial planning question for the borrower's CPA or advisor, not for the loan officer.</p>
<p>The names vary. Fannie Mae calls it "employment-related assets as qualifying income." Freddie Mac uses "assets as a basis for repayment" and, after its 2026 bulletin, "accumulated assets ... as qualifying income." Non-QM lenders tend to say "asset depletion," "asset utilization" or "asset qualifier."</p>

<h2 id="what-is-new">What is actually new for 2026 and 2027</h2>
<p>Using assets as income is not new. What changed recently is how broadly the agencies allow it, and that is why the niche deserves fresh attention.</p>
<ul>
<li><strong>Freddie Mac widened its rule.</strong> <a href="https://guide.freddiemac.com/app/guide/bulletin/2026-10" target="_blank" rel="noopener nofollow">Guide Bulletin 2026-10</a>, dated August 5, 2026, updates <a href="https://guide.freddiemac.com/app/guide/section/5307.1" target="_blank" rel="noopener nofollow">Guide Section 5307.1</a> "to align with industry standard that accumulated assets may be used as qualifying income." It applies to mortgages with settlement dates on or after February 3, 2027, and sellers may implement it immediately. The changes include permitting all occupancy types (primary residences, second homes and investment properties), removing the 80% LTV, TLTV and HTLTV cap in favor of the general limits in Section 4203.1, removing the borrower age restriction for depository accounts and securities, setting a $30,000 minimum net eligible asset amount, and reducing the division factor from 240 to 180. The mortgage must be an LPA Accept, and the purpose must be a purchase or a "no cash-out" refinance.</li>
<li><strong>Fannie Mae reorganized its rule.</strong> In March 2026, Fannie Mae moved the topic into a new section, <a href="https://selling-guide.fanniemae.com/sel/b3-3.4-06/employment-related-assets-qualifying-income" target="_blank" rel="noopener nofollow">B3-3.4-06, Employment Related Assets as Qualifying Income (03/04/2026)</a>, as part of a broader income chapter update.</li>
<li><strong>Crypto is being discussed, not counted for this purpose.</strong> In June 2025 the FHFA ordered Fannie Mae and Freddie Mac to prepare proposals to consider cryptocurrency held on a U.S.-regulated centralized exchange as an asset, without converting it to U.S. dollars, as described in a <a href="https://www.banking.senate.gov/imo/media/doc/letter_to_pulte_on_crypto_directiv.pdf" target="_blank" rel="noopener nofollow">Senate Banking Committee letter on the order</a>. For the assets-as-income calculation itself, Fannie Mae's B3-3.4-06 states that virtual currency is not an eligible asset. Treat any crypto-based qualifying as a lender-specific question and check the current guide on the day you take the file.</li>
</ul>

<h2 id="fannie-mae-method">Fannie Mae's method, as the Selling Guide states it</h2>
<p>Fannie Mae's version is narrower than most people expect. It is built for retirement and other employment-related money, not for general savings.</p>
<h3>Loan parameters</h3>
<ul>
<li>Maximum LTV, CLTV and HCLTV of 70%, or 80% if the owner of the assets used to qualify is at least 62 at closing.</li>
<li>Purchase and limited cash-out refinance only.</li>
<li>Principal residence and second home only.</li>
</ul>
<h3>Eligible and ineligible assets</h3>
<ul>
<li>Eligible: funds in a 401(k), IRA, SEP or Keogh account to which the borrower has unrestricted access, and severance or lump-sum retirement distributions documented and deposited to a verified account.</li>
<li>Generally not eligible: checking and savings accounts, unless the money came from an eligible source such as a severance package or lump-sum retirement distribution.</li>
<li>Not eligible: non-employment-related sources such as stock options, non-vested restricted stock, lawsuit proceeds, lottery winnings, real estate sale proceeds, inheritance and divorce proceeds, and virtual currency.</li>
<li>The assets must be owned by the borrower, or any co-owner must also be a borrower.</li>
</ul>
<h3>The calculation</h3>
<p>Fannie Mae divides "net documented assets" by the loan's amortization term in months. Net documented assets are the eligible assets minus any penalty that would apply if the account were fully distributed, and minus the funds used for down payment, closing costs and required reserves. The Guide also says no minimum income history is required and income continuance does not need to be documented, because the income is based on the loan term.</p>

<h2 id="freddie-mac-method">Freddie Mac's method, before and after Bulletin 2026-10</h2>
<p>Freddie Mac's Section 5307.1 has long covered a wider set of assets than Fannie Mae's, including depository accounts and securities as well as retirement assets. Bulletin 2026-10 changes the rule in ways that matter for planning a file today, because a seller may implement it now and must apply it to settlement dates on or after February 3, 2027.</p>
<table>
<thead><tr><th scope="col">Item</th><th scope="col">Before the bulletin</th><th scope="col">After the bulletin</th></tr></thead>
<tbody>
<tr><th scope="row">Division factor</th><td>240</td><td>180</td></tr>
<tr><th scope="row">Occupancy</th><td>Limited occupancy types</td><td>Primary residence, second home and investment property</td></tr>
<tr><th scope="row">LTV, TLTV, HTLTV</th><td>80% maximum</td><td>Cap removed; Section 4203.1 limits apply</td></tr>
<tr><th scope="row">Borrower age for depository accounts and securities</th><td>Age restriction applied</td><td>Restriction removed</td></tr>
<tr><th scope="row">Minimum net eligible assets</th><td>None stated in the change list</td><td>$30,000</td></tr>
<tr><th scope="row">Seasoning</th><td>Not part of the change list</td><td>Depository accounts and securities seasoned 12 months before the Note Date, unless funded from eligible sources</td></tr>
<tr><th scope="row">Balance swings</th><td>Not part of the change list</td><td>A depository balance that fell more than 20% over the 12 months is ineligible unless the drop was a documented transfer to securities or retirement accounts; an increase over 20% is capped at 120% of the earlier balance, with documented exceptions such as retirement distributions or the sale of a business or real property</td></tr>
</tbody>
</table>
<p>The table summarizes the bulletin's change list. Read the full Section 5307.1 for the complete calculation, including which funds are subtracted to reach net eligible assets, before you run a scenario.</p>

<h2 id="non-qm-and-atr">Non-QM asset utilization and the ability-to-repay rule</h2>
<h3>Non-QM programs</h3>
<p>Outside the agencies, many non-QM lenders offer asset depletion or asset utilization programs. They are useful when the borrower or property does not fit an agency rule, for example an asset type the agency excludes, a loan amount above the agency limit, or a scenario that does not receive an Accept.</p>
<p>Formulas vary by lender. Some divide eligible assets by a set number of months, some apply different discounts to retirement and brokerage balances, some combine asset income with other income, and some size the loan against total assets without a traditional debt-to-income ratio. Seasoning, minimum balances, eligible account types and maximum leverage all differ. Get each lender's current matrix in writing and do not present one lender's terms as "how asset depletion works."</p>
<p>Non-QM does not mean no ability-to-repay analysis. A consumer loan secured by a dwelling still has to meet the rule in <a href="https://www.consumerfinance.gov/rules-policy/regulations/1026/43/" target="_blank" rel="noopener nofollow">12 CFR 1026.43</a>.</p>

<h3>How the ability-to-repay rule treats assets</h3>
<p>Regulation Z's ability-to-repay rule expressly lets a creditor rely on assets. Section 1026.43(c)(2)(i) requires the creditor to consider the consumer's "current or reasonably expected income or assets," other than the value of the dwelling that secures the loan. The CFPB's commentary adds that a creditor need verify only the income or assets it relies on.</p>
<p>Two practical points follow. First, the home itself cannot be the asset that proves repayment; that is the line between asset-based qualifying and equity-based lending. Second, whatever assets the lender counts must be verified with reliable records, which is why statement history and seasoning carry so much weight in these files.</p>

<h2 id="who-it-fits">Who these loans fit</h2>
<table>
<thead><tr><th scope="col">Borrower</th><th scope="col">Why assets help</th><th scope="col">First question to ask</th></tr></thead>
<tbody>
<tr><th scope="row">Recently retired, pension and Social Security not yet started or small</th><td>Large retirement balances but little documented monthly income</td><td>"Do you have unrestricted access to the retirement account today?"</td></tr>
<tr><th scope="row">Long-time retiree buying a second home</th><td>Income alone may not carry two housing payments</td><td>"Which accounts would you prefer to leave untouched for closing?"</td></tr>
<tr><th scope="row">High net worth, low taxable income</th><td>Tax returns understate capacity because of deductions or investment structure</td><td>"How long have these balances been at this level?"</td></tr>
<tr><th scope="row">Owner who just sold a business</th><td>Sale proceeds may count under some programs once documented</td><td>"Can we document the sale and where the proceeds were deposited?"</td></tr>
<tr><th scope="row">Investor buying a rental (Freddie Mac, after the bulletin)</th><td>Investment property becomes an eligible occupancy type</td><td>"Has your lender adopted Bulletin 2026-10 yet?"</td></tr>
<tr><th scope="row">Surviving spouse or recently divorced borrower</th><td>Assets may be strong while income changes</td><td>"Where did these funds come from?" (some sources are ineligible at Fannie Mae)</td></tr>
</tbody>
</table>

<h2 id="worked-example">Hypothetical worked example (round numbers, no rate)</h2>
<p>A 66-year-old retired borrower wants to buy a $600,000 principal residence with a 30-year loan of $420,000, which is 70% LTV. The borrower has $900,000 in an IRA with unrestricted access and $300,000 in a brokerage account. The $180,000 down payment, closing costs and required reserves, $200,000 in total for this example, come from the brokerage account.</p>
<ul>
<li><strong>Fannie Mae approach.</strong> Only the employment-related asset counts here, so the brokerage account is not part of the income calculation. Assume no distribution penalty applies and none of the IRA is used to close. Net documented assets are $900,000. Divided by the 360-month amortization term, that is $2,500 a month of qualifying income.</li>
<li><strong>Freddie Mac approach after Bulletin 2026-10.</strong> Depository and securities accounts can count as well. If the eligible total is $1,200,000 and the $200,000 needed to close is subtracted, the remaining $1,000,000 divided by 180 is about $5,556 a month, subject to every other deduction and requirement in Section 5307.1.</li>
</ul>
<p>The point of the example is not the dollar figures. It is that the same borrower can show very different qualifying income depending on the program, so run every eligible path before telling a borrower a home is out of reach. The figures are illustrative only, and the lender's underwriter applies the full guide.</p>

<h2 id="workflow">Step-by-step workflow and documents for an asset-based file</h2>
<ol>
<li><strong>Listen for the signal.</strong> "We have money, but we just retired." "My returns don't show what I make." "I just sold my company." Those are asset-qualifying conversations.</li>
<li><strong>Inventory the assets by type.</strong> Retirement, depository, brokerage, sale proceeds, other. Note who owns each account and how long it has been funded.</li>
<li><strong>Separate closing money from qualifying money.</strong> Decide with the borrower which accounts fund the down payment, closing costs and reserves.</li>
<li><strong>Run every eligible path.</strong> Fannie Mae, Freddie Mac (old and new rule, depending on your investor's adoption date) and one or two non-QM lenders. Note the occupancy and LTV limits of each.</li>
<li><strong>Collect seasoned statements early.</strong> Missing months are the most common reason these files stall.</li>
<li><strong>Bring in the borrower's advisor or CPA, with permission.</strong> They can answer questions about access, penalties and the borrower's plans for the money. You do not give tax or investment advice.</li>
<li><strong>Disclose and document consistently.</strong> Treat every applicant the same way and record why the chosen program fits.</li>
<li><strong>Stay in touch after closing.</strong> Retirees and business sellers often buy a second home or help family buy later.</li>
</ol>
<h3>Documentation and seasoning</h3>
<ul>
<li>Most recent statements for every account you plan to count, showing the owner's name, account type and balance. Many programs want a 12-month history; Freddie Mac's new rule ties eligibility to 12 months of seasoning for depository accounts and securities.</li>
<li>For retirement accounts, the terms of access: whether the borrower can withdraw the full balance, and any penalty that would apply.</li>
<li>A paper trail for large deposits and transfers between accounts, so balance swings can be explained.</li>
<li>For severance, lump-sum retirement distributions or a business or property sale, the distribution letter or closing statement and proof of deposit.</li>
<li>Proof of the funds to close, kept separate from the assets used to calculate income.</li>
<li>Trust documents if any account is held in a trust, and confirmation that every owner of a jointly held account is a borrower where the program requires it.</li>
</ul>

<h2 id="finding-borrowers">How to find these borrowers</h2>
<p>Asset-rich borrowers rarely fill out a rate-shopping form. They ask the professionals who already manage their money. Build relationships with those professionals and make it easy for them to send a client to you.</p>
<ul>
<li><strong>Financial advisors.</strong> Their clients ask, "Can I buy a home without a paycheck?" Give them a one-page explainer on asset-based qualifying so they can answer accurately.</li>
<li><strong>CPAs and enrolled agents.</strong> They see clients whose tax returns understate their wealth. They are also the right people to talk about distribution timing.</li>
<li><strong>Estate planning attorneys.</strong> Surviving spouses, trusts and downsizing retirees pass through their offices.</li>
<li><strong>Business brokers.</strong> Owners who have just sold a company often want to buy a home soon after.</li>
<li><strong>Real estate agents in second-home and retirement markets.</strong> They meet buyers who are surprised to learn retirement assets can help them qualify.</li>
</ul>
<h3>A talk track for a financial advisor</h3>
<blockquote>"When a client is retired or has low taxable income, I can look at whether their eligible assets can be used to qualify, under the agency rules or a non-QM program. I don't give investment or tax advice, and I won't ask them to move money without you in the conversation. If you send me the scenario with the client's permission, I'll tell you which programs might fit and what documents we'd need."</blockquote>
<p>For more referral channels outside Realtors, see <a href="/blog/how-to-get-more-mortgage-referrals-beyond-realtors">how to get more mortgage referrals beyond Realtors</a>. High balances often mean larger loans, so the <a href="/loan-types/jumbo-loan-leads">jumbo loan leads page</a> is useful context too.</p>
<h3>Follow-up and tools</h3>
<p>These borrowers take time to decide, and they often move on their advisor's schedule, not yours. On your YPN USA pages, <a href="/cerebro">Cerebro</a> answers borrower questions in chat, takes intake and books appointments with confirmation and reminder emails, then stops follow-ups once the borrower books. It sends follow-up emails only to borrowers who opted in and never quotes or locks rates or makes credit decisions. A lead magnet such as a plain-English explainer on qualifying with assets fits this niche well; see <a href="/features/niche-lead-magnets">niche lead magnets</a>.</p>

<h2 id="compliance-cautions">Compliance cautions and common mistakes</h2>
<ul>
<li><strong>No investment or tax advice.</strong> Do not tell a borrower to sell securities, take a distribution or move retirement money. Refer those decisions to their advisor or CPA.</li>
<li><strong>Age and fair lending.</strong> Some agency rules turn on whether a borrower is at least 62. Apply program rules exactly as written and treat every applicant consistently. How age-based rules interact with fair lending law is a question for your compliance team.</li>
<li><strong>Elder financial exploitation.</strong> Watch for a third party who controls the conversation, pushes for speed or wants to be added to the account or title. Slow down and follow your company's escalation policy.</li>
<li><strong>Source of funds.</strong> Unexplained deposits and recent transfers need a paper trail. Do not help a borrower "season" money in ways that hide where it came from.</li>
<li><strong>Accurate marketing.</strong> Do not advertise "no income needed" or similar promises. Say what the program does: it can count eligible assets toward qualifying, subject to the lender's rules.</li>
</ul>
<p>Confirm program use, disclosures and marketing language with your compliance team or counsel.</p>

<h3>Common mistakes</h3>
<ul>
<li>Counting the same dollars twice, once to close and again as qualifying income.</li>
<li>Assuming Fannie Mae counts savings and brokerage accounts the way Freddie Mac does.</li>
<li>Quoting Freddie Mac's new 180 factor before confirming that the lender has adopted Bulletin 2026-10.</li>
<li>Collecting two months of statements when the program needs twelve.</li>
<li>Treating crypto balances as eligible without checking the current guide and the lender's policy.</li>
<li>Presenting one non-QM lender's matrix as the market standard.</li>
</ul>

<h2 id="what-to-verify">What to verify before you take the file</h2>
<ul>
<li>Which program and which version of the rule your lender applies today.</li>
<li>Occupancy, loan purpose and LTV limits for that program.</li>
<li>Ownership of every account and whether co-owners will be borrowers.</li>
<li>Access to retirement funds and any penalty on full distribution.</li>
<li>Twelve months of statements and an explanation for any large swing.</li>
<li>Which accounts fund closing and reserves, kept separate from the income calculation.</li>
<li>Any asset type that is ineligible under the chosen program.</li>
<li>That your marketing and disclosures have been reviewed by compliance.</li>
</ul>

<h2 id="more-on-this-topic">More on this topic</h2>
<ul>
<li><a href="/blog/how-mlos-can-win-more-non-qm-loans-in-a-high-interest-rate-environment">How MLOs can win more non-QM loans</a>: positioning non-QM options, including asset depletion, as advice rather than a rate quote.</li>
<li><a href="/blog/niche-non-qm-loan-strategies">Niche and non-QM loan strategies</a>: how asset-based options sit beside bank statement and DSCR programs.</li>
<li><a href="/blog/bank-statement-loans-for-self-employed-buyers-an-mlo-lead-generation-guide">Bank statement loans for self-employed buyers</a>: the other main alternative for borrowers whose tax returns understate their means.</li>
<li><a href="/topics/loan-programs-and-niches">All loan programs and niches guides</a>: the full topic hub for niche lending.</li>
<li><a href="/research/mortgage-denial-rates">Mortgage denial rates in 100 metro areas</a>: public data on how often home purchase applications were turned down in your market.</li>
</ul>
<p>How we research and update these guides is described in our <a href="/editorial-policy">editorial policy</a>, and how YPN USA describes its role is in our <a href="/licensing-disclosures">licensing disclosures</a>.</p>`,
  faq: [
    {
      q: "What is an asset depletion mortgage loan?",
      a: "It is a loan where the borrower qualifies by converting eligible savings, investment or retirement assets into a monthly income figure instead of relying on wages. Fannie Mae, Freddie Mac and many non-QM lenders offer versions with different formulas.",
    },
    {
      q: "How does Fannie Mae calculate income from assets?",
      a: "Under Selling Guide B3-3.4-06, Fannie Mae divides net documented assets by the loan's amortization term in months. Net documented assets are eligible employment-related assets minus any full-distribution penalty and minus funds used for down payment, closing costs and reserves.",
    },
    {
      q: "What did Freddie Mac change in Bulletin 2026-10?",
      a: "It updated Section 5307.1 for settlement dates on or after February 3, 2027, with early adoption allowed. Changes include all occupancy types, a division factor of 180 instead of 240, a $30,000 minimum, removal of the age restriction for depository accounts and securities, and 12-month seasoning rules.",
    },
    {
      q: "Can cryptocurrency be used for asset depletion?",
      a: "Not under Fannie Mae's current assets-as-income section, which says virtual currency is not an eligible asset. The FHFA ordered the agencies in June 2025 to prepare proposals on counting crypto as an asset, so check the current guide and the lender's policy for each file.",
    },
    {
      q: "Does the ability-to-repay rule allow lenders to qualify borrowers on assets?",
      a: "Yes. Regulation Z section 1026.43(c)(2)(i) requires creditors to consider current or reasonably expected income or assets, other than the value of the dwelling, and the assets relied on must be verified.",
    },
    {
      q: "Who are the best referral partners for asset-based loans?",
      a: "Financial advisors, CPAs, estate planning attorneys and business brokers, because they already work with retirees, high-net-worth clients and business sellers. Offer them a plain explainer and never give investment or tax advice yourself.",
    },
  ],
  closingHtml: `<p><strong>Want to be the loan officer local advisors and CPAs send their asset-rich clients to?</strong> <a href="/check-zip">Check your ZIP code free</a>, or see <a href="/cerebro">how Cerebro follows up with borrowers</a>.</p>
<p class="text-sm">Marketing technology only &mdash; not a commitment to lend. Educational information, not legal, tax, credit or rate advice.</p>`,
};
