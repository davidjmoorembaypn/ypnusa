import { AUTHOR_NAME } from "@/lib/author";
import type { PillarPost } from "@/content/blog-pillars/types";

/**
 * Pillar guide: how loan officers use public HMDA data to choose markets (Dec 23 2026).
 *
 * Rules and dates checked the same day against eCFR (12 CFR 1003.2, 1003.5), the January 7 2026
 * asset-threshold rule (91 FR, 2026-00087), CFPB newsroom (Modified LAR releases), the FFIEC June 23
 * 2026 release of 2025 data, and FFIEC Data Browser and Modified LAR documentation.
 *
 * The data tables come from the project's raw API responses in ypnus/hmda/metro-msamd-2024/
 * (CFPB/FFIEC Data Browser aggregations API, 2024, fetched 2026-11-24), the same files that build
 * src/content/metro-areas-data.ts and the /markets/metro pages. Applications = action_taken 1 to 5;
 * shares are of originated loans (action_taken 1). Ranks are among those 100 metro areas only.
 */
export const PILLAR_HMDA: PillarPost = {
  pillar: true,
  slug: "hmda-data-guide-for-loan-officers",
  title: "HMDA Data for Loan Officers: How to Pick Markets by County and Metro",
  metaTitle: "HMDA Data Guide for Loan Officers: Choosing Your Markets",
  description:
    "HMDA data shows mortgage applications and originations by county and metro, loan type and purpose. How loan officers use it to pick markets and its limits.",
  date: "2026-12-23",
  updated: "2026-12-26",
  author: AUTHOR_NAME,
  readingMinutes: 10,
  cluster: "loan-officer-marketing",
  children: [
    "how-to-look-up-a-loan-officers-production",
    "how-many-mortgage-loan-officers-are-there",
    "leveraging-local-housing-market-data-to-win-exclusive-borrower-leads",
    "local-zip-code-market-intelligence",
    "how-mlos-can-track-60-day-homebuyer-demand-by-zip-code",
  ],
  html: `<p><strong>Short answer:</strong> HMDA data is the public record of mortgage applications that most lenders must report each year under Regulation C. A loan officer can use the free FFIEC Data Browser to see, for any county or metro area, how many loans were applied for and originated, how many were purchases or refinances, and how many were conventional, FHA or VA. It is the best free way to size a market, but it lags by more than a year and it does not show ZIP codes, borrower names or individual loan officers.</p>

<p><em>Educational information only. Marketing technology only &mdash; not a commitment to lend. Nothing here is legal, tax, credit or rate advice.</em></p>

<h2 id="what-hmda-is">What HMDA is and who reports</h2>
<p>The Home Mortgage Disclosure Act is carried out by <a href="https://www.ecfr.gov/current/title-12/chapter-X/part-1003/section-1003.2" target="_blank" rel="noopener nofollow">Regulation C, 12 CFR part 1003</a>. Covered lenders record every covered mortgage application on a loan application register (LAR) and file it once a year. Under <a href="https://www.ecfr.gov/current/title-12/chapter-X/part-1003/section-1003.5" target="_blank" rel="noopener nofollow">12 CFR 1003.5</a>, the annual filing is due by March 1 of the following year, and lenders that reported at least 60,000 covered loans and applications (not counting purchased loans) in the prior year also file quarterly.</p>
<p>Who has to report depends on several tests in section 1003.2(g). The two that matter most to a loan officer reading the data:</p>
<ul>
<li><strong>Loan volume.</strong> Both banks and nonbanks are covered only if they originated at least 25 closed-end mortgage loans, or at least 200 open-end lines of credit, in each of the two preceding calendar years.</li>
<li><strong>Bank size.</strong> Banks, savings associations and credit unions at or below an asset threshold are exempt. The CFPB set it at $59 million for 2026 data collection, based on assets as of December 31, 2025, in a <a href="https://www.govinfo.gov/content/pkg/FR-2026-01-07/html/2026-00087.htm" target="_blank" rel="noopener nofollow">rule published January 7, 2026</a>.</li>
</ul>
<p>Nonbank lenders also need a home or branch office in a metro area, and there are location and other tests for banks. The result is that HMDA covers most mortgage lending, but not all of it. Very small lenders and some rural lending are missing, which matters most in small counties.</p>

<h2 id="what-the-data-includes">What the public data includes and leaves out</h2>
<p>The public version is called the Modified LAR. It keeps the loan-level detail that helps you understand a market and removes what could identify a borrower. According to the <a href="https://ffiec.cfpb.gov/documentation/publications/modified-lar/resources/using-mlar-data" target="_blank" rel="noopener nofollow">FFIEC's Modified LAR documentation</a>:</p>
<table><thead><tr><th scope="col">In the public data</th><th scope="col">Removed or altered</th></tr></thead><tbody>
<tr><th scope="row">Lender (by name and legal entity identifier)</th><td>Universal loan identifier, application date and action date</td></tr>
<tr><th scope="row">State, county and census tract</th><td>Street address, city and ZIP code</td></tr>
<tr><th scope="row">Loan type, loan purpose, lien status, occupancy</th><td>Credit scores and automated underwriting results</td></tr>
<tr><th scope="row">Action taken and denial reasons</th><td>The mortgage loan originator's NMLS ID</td></tr>
<tr><th scope="row">Loan amount and property value</th><td>Both rounded to the midpoint of a $10,000 range</td></tr>
<tr><th scope="row">Applicant age, income and demographic fields</th><td>Age shown in bands; debt-to-income shown mostly in bands</td></tr>
</tbody></table>
<p>Two of those removals shape everything else in this guide. There is no ZIP code, so the smallest public area is the census tract. And there is no loan officer ID, so HMDA can rank lenders in an area but never individual originators. For how individual production can and cannot be looked up, see <a href="/blog/how-to-look-up-a-loan-officers-production">how to look up a loan officer's production</a>.</p>

<h2 id="when-data-is-released">When each year's data comes out</h2>
<p>HMDA always looks backward. The CFPB published the 2024 Modified LAR files on <a href="https://www.consumerfinance.gov/about-us/newsroom/2024-hmda-data-on-mortgage-lending-now-available/" target="_blank" rel="noopener nofollow">March 31, 2025</a> and the 2025 files on <a href="https://www.consumerfinance.gov/about-us/newsroom/2025-hmda-data-on-mortgage-lending-now-available/" target="_blank" rel="noopener nofollow">March 31, 2026</a>. Those are the Modified LAR files, posted per institution and as one combined file. The national snapshot dataset, the aggregate reports and the Data Browser update come later: the FFIEC <a href="https://www.ffiec.gov/news/press-releases/2026/an-06-23" target="_blank" rel="noopener nofollow">published the 2025 data on June 23, 2026</a>, with 4,782 reporting institutions.</p>
<p>So as of December 2026, 2025 is the newest full year in the Data Browser. Activity from 2026 will not be public until 2027. Treat HMDA as a picture of what a market has been, then check current conditions with local listing data and your realtor partners. Monthly building permits and county unemployment help too: our <a href="/research/central-valley-housing-monitor">Central Valley housing monitor</a> shows both for eight California counties. The tables later in this guide use 2024 data, the year behind our current <a href="/markets/metro">metro market reports</a>; pull 2025 yourself before committing to a market.</p>

<h2 id="data-browser-step-by-step">How to use the HMDA Data Browser, step by step</h2>
<p>The FFIEC's Dataset Filtering tool is free and needs no login. Its <a href="https://ffiec.cfpb.gov/documentation/tools/data-browser/data-browser-filters" target="_blank" rel="noopener nofollow">filter documentation</a> lists geography choices of nationwide, state, MSA/MD, county and financial institution, and the <a href="https://ffiec.cfpb.gov/documentation/tools/data-browser/data-browser-faq" target="_blank" rel="noopener nofollow">Data Browser FAQ</a> says it covers 2018 to 2025 and lets you filter on up to two variables at a time.</p>
<ol>
<li><strong>Choose the year.</strong> Start with the newest year, then repeat for the year before so you can see direction.</li>
<li><strong>Choose the geography.</strong> Pick a county if you work a few towns, or an MSA/MD if you work a whole metro. Start with one county you know well so you can sanity-check the numbers.</li>
<li><strong>Pick your first variable: action taken.</strong> Code 1 is loan originated. Codes 2 to 5 are approved but not accepted, denied, withdrawn and file closed for incompleteness. Code 6 is a purchased loan, and 7 and 8 are preapproval requests.</li>
<li><strong>Pick your second variable.</strong> Loan purpose (purchase, refinance, cash-out refinance, home improvement, other) or loan type (conventional, FHA, VA, USDA). Lien status is useful when you work home equity.</li>
<li><strong>Read the summary table.</strong> It shows counts and dollar totals for each combination. Write the key numbers in a simple spreadsheet, one row per county.</li>
<li><strong>Download the CSV when you need more.</strong> The file holds loan-level rows with the lender's identifier, so you can count originations by lender in a spreadsheet to see who leads an area.</li>
<li><strong>Repeat for your shortlist.</strong> Three to five counties side by side, two years each, is usually enough to make a decision.</li>
</ol>

<h2 id="metrics-that-matter">Metrics that matter to a loan officer</h2>
<table><thead><tr><th scope="col">Metric</th><th scope="col">How to get it</th><th scope="col">What it tells you</th><th scope="col">Watch out for</th></tr></thead><tbody>
<tr><th scope="row">Originated loans</th><td>Action taken = 1</td><td>Size of the market that actually closed</td><td>Includes every lien, property type and occupancy unless you filter</td></tr>
<tr><th scope="row">Applications</th><td>Action taken 1 to 5</td><td>Total borrower demand, funded or not</td><td>Leave out 6 (purchased loans), which can count a loan twice</td></tr>
<tr><th scope="row">Purchase share</th><td>Originated purchases divided by all originations</td><td>How much of the market depends on homebuyers and realtors</td><td>Purchase loans include investors and second homes</td></tr>
<tr><th scope="row">FHA and VA share</th><td>Originated by loan type, divided by all originations</td><td>Whether government-loan skill is a selling point</td><td>Small counties swing a lot from year to year</td></tr>
<tr><th scope="row">Denials and reasons</th><td>Action taken = 3, then the denial reason fields in the CSV</td><td>Where borrowers struggle, such as debt-to-income or credit history</td><td>Banks and credit unions with a <a href="https://www.ecfr.gov/current/title-12/chapter-X/part-1003/section-1003.3" target="_blank" rel="noopener nofollow">partial exemption</a> need not report them; read reasons as a pattern, not a census</td></tr>
<tr><th scope="row">Top lenders by count</th><td>CSV download, count rows by lender</td><td>Who you compete with, and whether banks, credit unions or nonbanks lead</td><td>Shows lenders, never individual loan officers</td></tr>
</tbody></table>

<h2 id="top-10-metros-2024">The data: top 10 metro areas by 2024 originations</h2>
<p>The table below is built from the raw Data Browser responses we use for our metro pages. It ranks the 10 metro areas with the most originated loans among the 100 HMDA metro areas (MSAs and metropolitan divisions) that had the most 2024 HMDA records.</p>
<table><thead><tr><th scope="col">Rank</th><th scope="col">Metro area (HMDA name)</th><th scope="col">Originated loans</th><th scope="col">Applications</th><th scope="col">Purchase share</th><th scope="col">FHA share</th><th scope="col">VA share</th></tr></thead><tbody>
<tr><th scope="row">1</th><td><a href="/markets/metro/phoenix-az">Phoenix-Mesa-Chandler, AZ</a></td><td>119,147</td><td>199,794</td><td>55.1%</td><td>17.9%</td><td>7.7%</td></tr>
<tr><th scope="row">2</th><td><a href="/markets/metro/houston-tx">Houston-Pasadena-The Woodlands, TX</a></td><td>114,808</td><td>215,416</td><td>75.7%</td><td>21.2%</td><td>7.2%</td></tr>
<tr><th scope="row">3</th><td><a href="/markets/metro/chicago-il">Chicago-Naperville-Schaumburg, IL</a></td><td>112,406</td><td>200,114</td><td>61.4%</td><td>10.4%</td><td>3.1%</td></tr>
<tr><th scope="row">4</th><td><a href="/markets/metro/atlanta-ga">Atlanta-Sandy Springs-Roswell, GA</a></td><td>104,026</td><td>198,994</td><td>56.9%</td><td>19.6%</td><td>7.8%</td></tr>
<tr><th scope="row">5</th><td><a href="/markets/metro/dallas-tx">Dallas-Plano-Irving, TX</a></td><td>101,162</td><td>175,981</td><td>72.0%</td><td>17.0%</td><td>6.1%</td></tr>
<tr><th scope="row">6</th><td><a href="/markets/metro/los-angeles-ca">Los Angeles-Long Beach-Glendale, CA</a></td><td>95,275</td><td>181,589</td><td>45.2%</td><td>9.2%</td><td>2.2%</td></tr>
<tr><th scope="row">7</th><td><a href="/markets/metro/riverside-ca">Riverside-San Bernardino-Ontario, CA</a></td><td>81,000</td><td>152,333</td><td>53.3%</td><td>19.3%</td><td>7.7%</td></tr>
<tr><th scope="row">8</th><td><a href="/markets/metro/new-york-ny">New York-Jersey City-White Plains, NY-NJ</a></td><td>80,859</td><td>154,226</td><td>62.0%</td><td>6.4%</td><td>0.9%</td></tr>
<tr><th scope="row">9</th><td><a href="/markets/metro/minneapolis-mn">Minneapolis-St. Paul-Bloomington, MN-WI</a></td><td>77,009</td><td>115,974</td><td>61.1%</td><td>7.2%</td><td>4.0%</td></tr>
<tr><th scope="row">10</th><td><a href="/markets/metro/charlotte-nc">Charlotte-Concord-Gastonia, NC-SC</a></td><td>72,336</td><td>122,754</td><td>55.6%</td><td>13.1%</td><td>6.4%</td></tr>
</tbody></table>
<p><em>Source: FFIEC HMDA 2024 data, Data Browser aggregations API, fetched November 24, 2026. Methodology: originated loans are action taken 1; applications are action taken 1 to 5 (purchased loans and preapproval requests excluded); purchase, FHA and VA shares are each a share of originated loans. All lien positions, property types and occupancy types are included. Ranks apply only to these 100 metro areas.</em></p>

<p>For 2025 figures, our <a href="/research/mortgage-denial-rates">mortgage denial rates by metro area</a> page compares 2025 with 2024 for 100 metro areas and has a CSV to download.</p>

<h3>Where government loans are a large share</h3>
<p>Among the same 100 metro areas, these had the highest FHA and VA shares of 2024 originations. Same source and method as above.</p>
<table><thead><tr><th scope="col">Rank</th><th scope="col">Highest FHA share</th><th scope="col">FHA share</th><th scope="col">Highest VA share</th><th scope="col">VA share</th></tr></thead><tbody>
<tr><th scope="row">1</th><td><a href="/markets/metro/lakeland-fl">Lakeland-Winter Haven, FL</a></td><td>36.0%</td><td><a href="/markets/metro/virginia-beach-va">Virginia Beach-Chesapeake-Norfolk, VA-NC</a></td><td>32.0%</td></tr>
<tr><th scope="row">2</th><td><a href="/markets/metro/port-st-lucie-fl">Port St. Lucie, FL</a></td><td>23.1%</td><td><a href="/markets/metro/colorado-springs-co">Colorado Springs, CO</a></td><td>29.5%</td></tr>
<tr><th scope="row">3</th><td><a href="/markets/metro/san-antonio-tx">San Antonio-New Braunfels, TX</a></td><td>22.9%</td><td><a href="/markets/metro/san-antonio-tx">San Antonio-New Braunfels, TX</a></td><td>21.3%</td></tr>
<tr><th scope="row">4</th><td><a href="/markets/metro/baton-rouge-la">Baton Rouge, LA</a></td><td>22.7%</td><td><a href="/markets/metro/columbia-sc">Columbia, SC</a></td><td>19.8%</td></tr>
<tr><th scope="row">5</th><td><a href="/markets/metro/cape-coral-fl">Cape Coral-Fort Myers, FL</a></td><td>22.4%</td><td><a href="/markets/metro/huntsville-al">Huntsville, AL</a></td><td>17.3%</td></tr>
</tbody></table>

<h2 id="reading-the-numbers">How to read these numbers, and what they don't show</h2>
<ul>
<li><strong>Size is not opportunity.</strong> The biggest metros also have the most lenders and loan officers. A count of originations says how much business exists, not how much is open to you. Pair it with a look at competition, such as the number of licensed originators discussed in <a href="/blog/how-many-mortgage-loan-officers-are-there">how many mortgage loan officers there are</a>.</li>
<li><strong>The mix tells you what to be good at.</strong> In this 2024 data, about three in four Houston originations were purchases, while in the Los Angeles division fewer than half were. A purchase-heavy market rewards realtor partnerships; a refinance and equity-heavy market rewards database work.</li>
<li><strong>Government share is a positioning clue.</strong> Where VA loans are close to a third of originations, an officer who explains VA clearly has a natural message. Where FHA is a large share, first-time buyer content fits. See the <a href="/loan-types/va-loan-leads">VA</a> and <a href="/loan-types/fha-loan-leads">FHA</a> pages for loan officers.</li>
<li><strong>Applications minus originations is not "lost business."</strong> The gap includes withdrawals, borrowers who shopped several lenders and incomplete files, so one person can appear more than once.</li>
<li><strong>The tables show nothing about 2026.</strong> They describe 2024. Prices, inventory and the refinance share can change a lot in two years.</li>
</ul>

<h2 id="county-to-zip-code">From metro to county to ZIP code</h2>
<p>Metro totals are a starting point. Most loan officers actually work a few counties and, inside them, a handful of ZIP codes.</p>
<ol>
<li><strong>Break the metro into counties.</strong> Run the Data Browser at county level for each county in the metro. Counties inside one metro can look very different. Our <a href="/research">county research pages</a>, such as <a href="/research/fresno-county-ca">Fresno County</a> and <a href="/research/tulare-county-ca">Tulare County</a>, show what a county profile looks like.</li>
<li><strong>Use census tracts for neighborhoods.</strong> The CSV has a census tract field. Counting originations by tract shows which parts of a county are most active.</li>
<li><strong>Map tracts to ZIP codes with care.</strong> Because HMDA has no ZIP code field, any ZIP code estimate is a translation from tracts. Treat it as approximate and confirm with local knowledge.</li>
<li><strong>Add the trend.</strong> Our <a href="/reports/quarterly-mortgage-demand">quarterly mortgage demand report</a> tracks direction between annual HMDA releases.</li>
</ol>
<p>If you plan to market one ZIP code exclusively, the companion guide on <a href="/blog/exclusive-zip-code-territories-vs-shared-mortgage-leads">exclusive ZIP code territories vs shared mortgage leads</a> covers how to choose and work one. In YPN USA, one loan officer holds each ZIP code and it is locked only by the first payment on a paid plan; you can <a href="/check-zip">check whether a ZIP code is open</a>.</p>

<h2 id="limits-and-pitfalls">Limits and pitfalls</h2>
<ul>
<li><strong>Lag.</strong> The newest year in the Data Browser is always at least a year old.</li>
<li><strong>MSA vs metropolitan division.</strong> Some large metros are split into divisions. "Dallas-Plano-Irving" is a division, and Fort Worth is reported separately, so the table above is not the whole Dallas-Fort Worth market.</li>
<li><strong>Boundary changes.</strong> The FFIEC's <a href="https://www.ffiec.gov/data/census/latest-updates" target="_blank" rel="noopener nofollow">census data updates</a> show that OMB Bulletin 23-01 metro boundary changes, and Connecticut's switch from 8 counties to 9 planning regions, were built into 2024 data. Compare years only where the area did not change.</li>
<li><strong>Small counts.</strong> In a small county, a few dozen loans can swing a share by many points. Use two or three years together before drawing a conclusion.</li>
<li><strong>Missing lenders.</strong> Lenders under the reporting thresholds are not in the data, so rural and small-town totals can understate activity.</li>
<li><strong>Purchased loans.</strong> Including action taken 6 can count some loans twice, once by the originator and once by the buyer.</li>
<li><strong>Dollar totals are rounded.</strong> Loan amounts are banded to $10,000 midpoints, so averages are close but not exact.</li>
</ul>

<h2 id="checklist-before-you-commit">Checklist before you commit to a market</h2>
<ul>
<li>You pulled the two newest years for each county, not just the metro.</li>
<li>You know the purchase share, refinance share and FHA and VA shares, and they fit the loans you do best.</li>
<li>You know the top lenders by count and whether your company competes well against them.</li>
<li>You checked that your state license and your company's approvals cover the area.</li>
<li>You compared HMDA with current listing activity and talked to at least two local agents.</li>
<li>You have a plan for local pages, a Google Business Profile and fast follow-up, such as <a href="/cerebro">Cerebro</a>, which answers borrower questions in chat, follows up with borrowers who opted in and books appointments without quoting rates.</li>
<li>You wrote down a baseline so you can measure results in 90 days.</li>
</ul>

<h2 id="common-mistakes">Common mistakes</h2>
<ul>
<li><strong>Choosing the biggest metro by default.</strong> More loans usually means more competitors, too.</li>
<li><strong>Reading HMDA as current.</strong> It describes the past. Confirm with today's listings and partners.</li>
<li><strong>Mixing metros and divisions.</strong> Compare like with like, and note when a division is only part of a metro.</li>
<li><strong>Treating application counts as people.</strong> One borrower can apply with several lenders.</li>
<li><strong>Expecting loan officer names.</strong> The public data removes the originator's NMLS ID. It ranks lenders only.</li>
<li><strong>Guessing ZIP code volume.</strong> HMDA has no ZIP code field. Tract counts are a rough guide, not a ZIP code total.</li>
</ul>

<h2 id="more-on-this-topic">More on this topic</h2>
<ul>
<li><a href="/blog/how-to-look-up-a-loan-officers-production">How to look up a loan officer's production</a>: what HMDA, NMLS Consumer Access and recorded documents can and cannot show.</li>
<li><a href="/blog/how-many-mortgage-loan-officers-are-there">How many mortgage loan officers are there?</a>: NMLS and BLS counts side by side, and what they mean for competition.</li>
<li><a href="/blog/leveraging-local-housing-market-data-to-win-exclusive-borrower-leads">Leveraging local housing market data</a>: turning local data into content and offers borrowers respond to.</li>
<li><a href="/blog/local-zip-code-market-intelligence">Local ZIP code market intelligence</a>: which local signals help you decide where to focus.</li>
<li><a href="/blog/how-mlos-can-track-60-day-homebuyer-demand-by-zip-code">How to track 60-day homebuyer demand by ZIP code</a>: watching short-term buyer activity between annual HMDA releases.</li>
</ul>
<p>More marketing guides are on the <a href="/topics/loan-officer-marketing">loan officer marketing topic page</a>. Our <a href="/research-methodology">research methodology</a> explains how the market pages are built, the <a href="/editorial-policy">editorial policy</a> explains how we source guides, and licensing details are on the <a href="/licensing-disclosures">licensing disclosures page</a>.</p>`,
  faq: [
    {
      q: "What is HMDA data?",
      a: "It is the public record of mortgage applications that covered lenders report each year under Regulation C (12 CFR part 1003). The public version shows each application's area, loan type, purpose, outcome and lender, with borrower-identifying details removed.",
    },
    {
      q: "Is HMDA data free to use?",
      a: "Yes. The FFIEC Data Browser lets anyone filter the data by year, geography and up to two variables, view a summary table and download a CSV, with no login.",
    },
    {
      q: "What is the newest year of HMDA data?",
      a: "As of December 2026 it is 2025. The FFIEC published the 2025 data on June 23, 2026, and 2026 activity will not be public until 2027.",
    },
    {
      q: "Does HMDA data show ZIP codes?",
      a: "No. The public data removes the property ZIP code, street address and city. The smallest public area is the census tract, so any ZIP code estimate is an approximation.",
    },
    {
      q: "Can I see a specific loan officer's production in HMDA?",
      a: "No. The public data removes the loan officer's NMLS ID, so it shows lenders, not individual originators.",
    },
    {
      q: "Which lenders have to report HMDA data?",
      a: "Generally, banks and nonbanks that originated at least 25 closed-end mortgage loans or 200 open-end lines in each of the two prior years, subject to other tests. Banks and credit unions at or below an asset threshold, $59 million for 2026 data collection, are exempt.",
    },
  ],
  closingHtml: `<p><strong>Found a market that fits?</strong> <a href="/check-zip">Check your ZIP code free</a>, or see <a href="/cerebro">how Cerebro follows up with borrowers</a>.</p>
<p class="text-sm">Marketing technology only &mdash; not a commitment to lend. Educational information, not legal, tax, credit or rate advice.</p>`,
};
