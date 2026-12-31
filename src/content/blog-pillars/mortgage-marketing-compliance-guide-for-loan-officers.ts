import { AUTHOR_NAME } from "@/lib/author";
import type { PillarPost } from "@/content/blog-pillars/types";

/**
 * Pillar guide: mortgage marketing compliance for licensed loan officers (Dec 23 2026). Covers
 * RESPA Section 8 and co-marketing, Reg Z and Reg N advertising, NMLS ID and Equal Housing
 * disclosures, TCPA and texting (one-to-one rule vacated, revised revocation rule), Do Not Call,
 * state mini-TCPA laws, CAN-SPAM, trigger leads under the Homebuyers Privacy Protection Act, Fair
 * Housing Act advertising, and FTC review and endorsement rules. AI-specific rules are in the
 * agentic AI pillar, which this one links to. Educational, not legal advice. No penalty amounts
 * beyond those stated in the cited statutes.
 */
export const PILLAR_MARKETING_COMPLIANCE: PillarPost = {
  pillar: true,
  slug: "mortgage-marketing-compliance-guide-for-loan-officers",
  title: "Mortgage Marketing Compliance Guide for Loan Officers",
  metaTitle: "Mortgage Marketing Compliance for Loan Officers: 2026 Guide",
  description:
    "Mortgage marketing compliance for loan officers: RESPA co-marketing, Reg Z ad rules, TCPA text consent, trigger leads, fair housing and reviews.",
  date: "2026-12-23",
  updated: "2026-12-26",
  author: AUTHOR_NAME,
  readingMinutes: 14,
  cluster: "loan-officer-marketing",
  children: [
    "respa-compliant-realtor-co-marketing-ideas-for-loan-officers",
    "co-marketing-compliance-how-mlos-and-agents-can-legally-share-lead-costs",
    "text-message-marketing-for-loan-officers",
    "mortgage-trigger-leads-how-they-work",
    "how-to-get-more-google-reviews-as-a-loan-officer",
    "aged-mortgage-leads-roi-math-cadence-compliance",
    "managing-regulatory-friction-staying-audit-ready-in-2026",
  ],
  html: `<p><strong>Short answer:</strong> mortgage marketing compliance comes down to a handful of federal rules plus your state's: RESPA Section 8 for anything of value exchanged with referral sources, Regulation Z and Regulation N for what an ad says, the TCPA and Do Not Call rules for calls and texts, CAN-SPAM for email, the Fair Housing Act for who you target and how, and FTC rules for reviews and endorsements. Get consent before you text, disclose fully when you mention terms, pay partners only for real work at fair value, and keep records of it all.</p>

<p><em>Educational information only. Marketing technology only &mdash; not a commitment to lend. Nothing here is legal, tax, credit or rate advice.</em></p>
<p>This guide is educational, not legal advice. Laws change, states add rules and your company may be stricter. Confirm anything you plan to publish or send with your compliance team or counsel.</p>

<h2 id="rules-map">The rules map: which law covers which marketing</h2>
<p>Most marketing compliance trouble comes from a short list of laws applied to everyday work: a co-branded flyer, a post with a payment example, a text to an old lead. This table is the map for the rest of the guide.</p>
<table><thead><tr><th scope="col">Activity</th><th scope="col">Main rule</th><th scope="col">The question to ask</th></tr></thead><tbody>
<tr><th scope="row">Co-marketing with Realtors, builders, title</th><td>RESPA Section 8, Regulation X</td><td>Is anyone giving or getting value for referrals?</td></tr>
<tr><th scope="row">Ads, posts, landing pages, videos</th><td>Regulation Z 1026.24, Regulation N</td><td>Does it state terms that trigger more disclosure, or mislead?</td></tr>
<tr><th scope="row">Texts and calls</th><td>TCPA, FCC rules, Do Not Call, state laws</td><td>Do I have the right consent, at the right time, with a working opt-out?</td></tr>
<tr><th scope="row">Email</th><td>CAN-SPAM</td><td>Is the sender honest, is there an address, does unsubscribe work?</td></tr>
<tr><th scope="row">Buying or using credit-based leads</th><td>FCRA as amended by the Homebuyers Privacy Protection Act</td><td>Does this source fit one of the permitted paths?</td></tr>
<tr><th scope="row">Ad targeting and wording</th><td>Fair Housing Act, ECOA</td><td>Could this exclude or discourage a protected group?</td></tr>
<tr><th scope="row">Reviews, testimonials, influencers</th><td>FTC Endorsement Guides, FTC review rule</td><td>Is it real, and is any connection disclosed?</td></tr>
<tr><th scope="row">AI chat and automated follow-up</th><td>All of the above, plus bot disclosure laws</td><td>Does the tool follow every rule a person would?</td></tr>
</tbody></table>

<h2 id="respa-section-8">RESPA Section 8: referrals, co-marketing and MSAs</h2>
<p><a href="https://www.law.cornell.edu/uscode/text/12/2607" target="_blank" rel="noopener nofollow">RESPA Section 8 (12 U.S.C. 2607)</a> bars giving or accepting any fee, kickback or thing of value under an agreement or understanding to refer settlement service business on a federally related mortgage loan, and bars splitting fees except for services actually performed. Regulation X, at 12 CFR 1024.14, defines "thing of value" broadly: money, discounts, services at special rates and more, without any actual transfer of cash. It also says payments for goods or services are allowed only when the goods or services are actually furnished, and any amount above market value is treated as something other than payment for them. The statute provides criminal penalties and civil liability of three times the charge paid for the settlement service.</p>
<p>The everyday risk is co-marketing. Splitting a joint ad with a Realtor is fine when each party pays its fair share. It becomes a problem when you pay more than your share or pay for "marketing" that is really a referral.</p>
<h3>Marketing services agreements</h3>
<p>In October 2020 the CFPB <a href="https://www.consumerfinance.gov/about-us/blog/cfpb-provides-clearer-rules-road-respa-marketing-service-agreements" target="_blank" rel="noopener nofollow">rescinded its 2015 compliance bulletin on marketing services agreements</a> and published RESPA Section 8 FAQs. It said plainly that MSAs remain subject to scrutiny. Many companies still avoid MSAs or allow them only with documented services and fair-market-value reviews.</p>
<table><thead><tr><th scope="col">Co-marketing practice</th><th scope="col">Generally safer</th><th scope="col">Risky</th></tr></thead><tbody>
<tr><th scope="row">Joint ad or mailer</th><td>Each party pays its share, based on space or prominence</td><td>You pay most or all of an ad that mainly promotes the partner</td></tr>
<tr><th scope="row">Open house or seminar</th><td>You present, you pay a share tied to your actual participation</td><td>You pay for the event and get no real role</td></tr>
<tr><th scope="row">Shared leads from a co-branded page</th><td>Costs split by use, documented in writing</td><td>Paying per lead or per closing a partner sends</td></tr>
<tr><th scope="row">Gifts and meals</th><td>Modest, occasional, not tied to referrals; follow company limits</td><td>Regular gifts that track referral volume</td></tr>
<tr><th scope="row">Marketing services agreement</th><td>Only if compliance approves, with services actually performed at market value</td><td>A flat monthly fee with vague or unverified "services"</td></tr>
<tr><th scope="row">Desk or office space</th><td>Market rent, documented, used</td><td>Below-market or unused space as a favor</td></tr>
</tbody></table>
<p>For ideas that stay on the right side of this line, see our <a href="/realtor-co-marketing">Realtor co-marketing page</a> and the posts listed at the end of this guide.</p>

<h2 id="advertising-rules">Advertising rules: Regulation Z, Regulation N, NMLS ID and Equal Housing</h2>
<h3>Regulation Z triggering terms</h3>
<p>Under <a href="https://www.law.cornell.edu/cfr/text/12/1026.24" target="_blank" rel="noopener nofollow">12 CFR 1026.24</a>, an ad that states a rate of finance charge must state it as an annual percentage rate, and say if it can increase. An ad that uses any "triggering term" must also disclose the down payment, the repayment terms over the full loan term, and the APR. The triggering terms are:</p>
<ul>
<li>The amount or percentage of any down payment.</li>
<li>The number of payments or period of repayment.</li>
<li>The amount of any payment.</li>
<li>The amount of any finance charge.</li>
</ul>
<p>So a post that says, for example, "only 5 percent down" or "30-year terms available" brings the full disclosure duty with it. General statements such as "low down payment options" or "flexible terms" usually do not, but they still cannot mislead. The same section lists prohibited acts for home-secured ads, including misleading use of "fixed," comparisons with rates that apply only part of the term, implying government endorsement when it is not true, using a borrower's current lender's name without saying you are unaffiliated, and calling yourself a "counselor."</p>
<h3>Regulation N: the Mortgage Acts and Practices rule</h3>
<p><a href="https://www.law.cornell.edu/cfr/text/12/1014.3" target="_blank" rel="noopener nofollow">Regulation N (12 CFR 1014.3)</a> bars material misrepresentations in any commercial communication about a mortgage product. Its list covers rates, fees, "no cost" claims, taxes and insurance, prepayment penalties, whether terms can change, government affiliation, who the sender is, and whether a consumer is preapproved or guaranteed. It applies to any person, not only lenders. It also requires that you keep copies of materially different ads, scripts and training materials for 24 months after you last used them.</p>
<h3>NMLS ID and Equal Housing</h3>
<p>Federal Regulation Z requires your name and NMLS ID on specific <a href="https://www.ecfr.gov/current/title-12/chapter-X/part-1026/subpart-E/section-1026.36" target="_blank" rel="noopener nofollow">loan documents</a>: the credit application, the Loan Estimate and Closing Disclosure, the note and the security instrument. It does not by itself require the ID on ads. Many states do, often along with the company's license number and a specific legend, and many companies require the NMLS ID on every piece of marketing, social profiles included. Confirm your state and company rules and put the ID everywhere if in doubt.</p>
<p>Banks supervised by the FDIC must include the Equal Housing Lender logo or legend in residential lending ads under 12 CFR 338.3, and other regulators and many investors and states have similar expectations. Using the Equal Housing Opportunity or Equal Housing Lender logo, as your company directs, is standard practice.</p>

<h2 id="tcpa-texting">Calls and texts: TCPA, Do Not Call and state laws</h2>
<p>The <a href="https://www.law.cornell.edu/uscode/text/47/227" target="_blank" rel="noopener nofollow">Telephone Consumer Protection Act (47 U.S.C. 227)</a> lets consumers sue for actual loss or $500 per violation, and a court may increase that up to three times for willful or knowing violations. The FCC's rules are at <a href="https://www.law.cornell.edu/cfr/text/47/64.1200" target="_blank" rel="noopener nofollow">47 CFR 64.1200</a>.</p>
<ul>
<li><strong>Consent.</strong> Telemarketing calls or texts to wireless numbers using an autodialer or an artificial or prerecorded voice need prior express written consent: a signed agreement, electronic signatures included, that authorizes that seller to send marketing to that number and says consent is not a condition of purchase. Texts count as calls for these rules.</li>
<li><strong>The one-to-one rule is gone.</strong> The FCC had adopted a rule requiring consent to be given to one seller at a time. The Eleventh Circuit vacated it in Insurance Marketing Coalition v. FCC in January 2025. Consent must still clearly name or cover you, so lead forms that list dozens of "marketing partners" remain a risk.</li>
<li><strong>Quiet hours.</strong> No telephone solicitations before 8am or after 9pm in the called party's local time under 64.1200(c)(1).</li>
<li><strong>Do Not Call.</strong> Numbers on the National Do Not Call Registry cannot receive telephone solicitations without an exception, such as consent or an established business relationship, and you must keep an internal do-not-call list.</li>
<li><strong>Revoking consent.</strong> The FCC revised its revocation rules in an order published in October 2026. Under the current text, a consumer can revoke by any reasonable means unless you designate an exclusive method and disclose it clearly, a request must be honored within a reasonable time not to exceed ten business days, and revoking telemarketing consent covers all of your future marketing calls and texts. The FCC also asked for comment on further changes, so check the current rule with compliance.</li>
<li><strong>AI voices.</strong> The FCC ruled in 2024 that AI-generated voices are "artificial" voices. Details are in our <a href="/blog/agentic-ai-assistants-for-loan-officers">guide to agentic AI assistants for loan officers</a>.</li>
</ul>
<h3>State "mini-TCPA" laws</h3>
<p>Several states add their own rules. Florida requires prior express written consent for sales calls using an automated system for selecting and dialing numbers, and limits commercial telephone solicitation calls to 8am to 8pm and three per 24 hours on the same subject. Oklahoma's Telephone Solicitation Act has similar hour and frequency limits. Whether each applies to your company depends on its definitions and exemptions, so ask compliance, and use the narrowest window of any state you market into.</p>
<table><thead><tr><th scope="col">Text consent checklist</th><th scope="col">What good looks like</th></tr></thead><tbody>
<tr><th scope="row">Consent wording</th><td>Names you or your company, says texts may be automated and marketing, says consent is not required to get a loan, explains STOP and HELP</td></tr>
<tr><th scope="row">Checkbox</th><td>Unchecked by default, separate from the submit button and terms acceptance</td></tr>
<tr><th scope="row">Record</th><td>Phone number, timestamp, page or source, exact wording shown, IP or device data where available</td></tr>
<tr><th scope="row">First message</th><td>Identifies you and your company, includes opt-out instructions</td></tr>
<tr><th scope="row">Timing</th><td>Borrower's local time, inside the narrowest window of the federal and state rules</td></tr>
<tr><th scope="row">Opt-out</th><td>STOP and plain-language requests honored and logged promptly, within the federal limit</td></tr>
<tr><th scope="row">Old or purchased lists</th><td>Not texted unless the consent covers you and is documented</td></tr>
<tr><th scope="row">Registration</th><td>Your texting provider's carrier registration for business messaging is complete</td></tr>
</tbody></table>
<p>Our <a href="/sms-opt-in">SMS opt-in page</a> shows one way to present consent wording to borrowers.</p>

<h2 id="email-can-spam">Email: CAN-SPAM in five lines</h2>
<p>The <a href="https://www.ftc.gov/business-guidance/resources/can-spam-act-compliance-guide-business" target="_blank" rel="noopener nofollow">FTC's CAN-SPAM compliance guide</a> sums up the law for commercial email:</p>
<ol>
<li>Accurate "From," "To" and routing information, and a subject line that matches the content.</li>
<li>Identify the message as an ad when it is one.</li>
<li>Include a valid physical postal address.</li>
<li>Give a clear way to opt out, and honor it within 10 business days.</li>
<li>Stay responsible for email that a vendor sends for you.</li>
</ol>
<p>Penalties are assessed per email and adjusted for inflation; the FTC guide lists the current figure. Transactional emails, such as a loan-stage update, have lighter requirements, but adding a sales pitch can change that.</p>

<h2 id="trigger-leads">Trigger leads after the Homebuyers Privacy Protection Act</h2>
<p>Trigger leads were lists of consumers whose credit had just been pulled for a mortgage, sold by credit bureaus to other lenders. The <a href="https://www.congress.gov/119/plaws/publ36/PLAW-119publ36.htm" target="_blank" rel="noopener nofollow">Homebuyers Privacy Protection Act (Public Law 119-36)</a>, signed September 5, 2025, amended the Fair Credit Reporting Act and took effect 180 days later, in early March 2026. A credit bureau may now furnish a report triggered by a mortgage inquiry to another party only for a firm offer of credit and only if that party:</p>
<ul>
<li>has documented authorization from the consumer, or</li>
<li>originated the consumer's current residential mortgage, or</li>
<li>services the consumer's current residential mortgage, or</li>
<li>is a bank or credit union that holds a current account for the consumer.</li>
</ul>
<p>For most loan officers that ends trigger leads as a prospecting source, except for your own past borrowers or your own depository customers where your company allows it. If a vendor still sells "trigger" or "credit inquiry" data, ask exactly which permitted path it relies on and get compliance to sign off. Firm-offer rules under the FCRA still apply when you do use prescreened data.</p>

<h2 id="fair-housing">Fair housing and fair lending in advertising</h2>
<p>The <a href="https://www.law.cornell.edu/uscode/text/42/3604" target="_blank" rel="noopener nofollow">Fair Housing Act, at 42 U.S.C. 3604(c)</a>, makes it unlawful to make or publish any notice, statement or ad about the sale or rental of a dwelling that indicates a preference, limitation or discrimination based on race, color, religion, sex, disability, familial status or national origin. Section 3605 covers residential real estate lending, and the Equal Credit Opportunity Act adds its own bar on discouraging applicants.</p>
<p>Two practical risks:</p>
<ul>
<li><strong>Words and images.</strong> Phrases such as "perfect for young couples" or "great for empty nesters," and imagery that shows only one kind of family, can signal a preference. Describe the property and the loan, not the ideal borrower.</li>
<li><strong>Targeting.</strong> Choosing ad audiences by age, gender, family status or ZIP codes that track race can exclude protected groups. HUD issued guidance on digital ad targeting in April 2024 and later withdrew it in a deregulatory review. The statute did not change. Use the housing or credit special ad category where your ad platform offers one, and target by geography and interest that make sense for the product.</li>
</ul>

<h2 id="reviews-social-ai">Reviews, social media and AI disclosures</h2>
<p>The FTC's <a href="https://www.ftc.gov/news-events/media-resources/truth-advertising/advertisement-endorsements" target="_blank" rel="noopener nofollow">Endorsement Guides (16 CFR 255)</a>, updated in 2023, require that endorsements reflect real experience and that any material connection, such as payment, a gift or a family or business tie, be disclosed clearly. The FTC's <a href="https://www.govinfo.gov/content/pkg/FR-2024-08-22/html/2024-18519.htm" target="_blank" rel="noopener nofollow">rule on consumer reviews and testimonials (16 CFR 465)</a>, effective October 21, 2024, bans fake reviews, including AI-generated ones, buying reviews conditioned on positive or negative sentiment, undisclosed insider reviews, company-controlled "independent" review sites, review suppression and fake social media followers or views.</p>
<ul>
<li>Ask every closed borrower for an honest review. Do not offer anything only for positive ones, and follow your review platform's rules on incentives.</li>
<li>Do not have staff, family or partners post reviews of you without disclosing the relationship.</li>
<li>Never write reviews for borrowers or "polish" theirs with AI before posting.</li>
<li>Treat every social post as an ad: NMLS ID per your company rules, no triggering terms without full disclosure, no "approved" or "guaranteed" language.</li>
<li>When an AI chat or follow-up tool talks to borrowers, it must disclose that it is AI and follow every rule above. Our <a href="/blog/agentic-ai-assistants-for-loan-officers">agentic AI assistants guide</a> covers the California and Utah bot laws, the FCC's AI-voice ruling and the guardrails to require.</li>
</ul>

<h2 id="pre-publish-checklist">Pre-publish workflow and checklist</h2>
<p>Run this before any ad, post, landing page, video, email or text campaign goes out.</p>
<ol>
<li><strong>Classify it.</strong> Ad, social post, email, text, co-marketing piece or review request. Each pulls in different rules from the map above.</li>
<li><strong>Scan for numbers.</strong> Any rate, payment, down payment, term or finance charge? Either remove it or add the full Regulation Z disclosures, then get approval.</li>
<li><strong>Scan for claims.</strong> "Approved," "guaranteed," "no cost," "fixed," "government program," "lowest." Prove it or cut it.</li>
<li><strong>Check identity.</strong> Your name, company, NMLS ID and any state-required license language and Equal Housing logo.</li>
<li><strong>Check the audience.</strong> Licensed states only, no protected-class targeting, housing or credit ad category where offered.</li>
<li><strong>Check consent and channel.</strong> For texts and calls, documented consent and time windows; for email, address and unsubscribe.</li>
<li><strong>Check partners.</strong> If anyone else appears or pays, confirm the cost split and keep the paperwork.</li>
<li><strong>Submit to compliance</strong> if your company requires it, and save the final version for at least 24 months.</li>
</ol>
<table><thead><tr><th scope="col">Pre-publish check</th><th scope="col">Pass when</th></tr></thead><tbody>
<tr><th scope="row">Triggering terms</th><td>None, or full down payment, repayment terms and APR disclosed</td></tr>
<tr><th scope="row">Rate stated</th><td>Stated as an APR with variability noted, and approved</td></tr>
<tr><th scope="row">Misleading words</th><td>No unsupported "fixed," "no cost," "approved," "guaranteed," "counselor" or government implication</td></tr>
<tr><th scope="row">Identity</th><td>Name, company, NMLS ID and state license language as required</td></tr>
<tr><th scope="row">Equal Housing</th><td>Logo or legend per company and regulator rules</td></tr>
<tr><th scope="row">Fair housing</th><td>Wording and imagery describe product, not ideal borrower; targeting reviewed</td></tr>
<tr><th scope="row">Co-marketing</th><td>Cost share matches each party's share of the piece, documented</td></tr>
<tr><th scope="row">Reviews or testimonials</th><td>Real, unaltered, any connection disclosed</td></tr>
<tr><th scope="row">Contact consent</th><td>Documented consent for texts and calls; working opt-out on every channel</td></tr>
<tr><th scope="row">Records</th><td>Final version and approvals saved for 24 months or longer if your company requires</td></tr>
</tbody></table>
<h3>What to verify before you buy or work a lead source</h3>
<ul>
<li>How the consumer gave consent, and whether the consent names your company.</li>
<li>A sample of the consent page and form, saved with the date.</li>
<li>Whether any of the data comes from credit inquiries, and if so which permitted path under the FCRA applies.</li>
<li>Whether the vendor targets by protected characteristics or proxies for them.</li>
<li>That leads are in states where you hold a license.</li>
</ul>

<h2 id="when-to-call-compliance">When to call your compliance team</h2>
<p>Call compliance or counsel before you:</p>
<ul>
<li>Sign any marketing services agreement, lead-sharing deal or paid partnership.</li>
<li>Publish an ad with a rate, payment example or other triggering term.</li>
<li>Text or call a list you did not build yourself, or one older than your company's consent policy allows.</li>
<li>Start using any AI tool that talks to borrowers or sends messages for you.</li>
<li>Buy data that comes from credit inquiries or prescreened lists.</li>
<li>Market into a new state, or run a campaign aimed at a specific community or language.</li>
<li>Receive a complaint, a demand letter or a regulator inquiry about marketing. Do not answer it yourself.</li>
</ul>

<h2 id="common-mistakes">Common mistakes</h2>
<ul>
<li><strong>Posting a payment example without disclosures.</strong> One payment figure is a triggering term.</li>
<li><strong>Paying a partner's ad bill.</strong> Covering more than your share is a thing of value, whatever the invoice calls it.</li>
<li><strong>Treating "they filled out a form" as consent.</strong> The consent must cover you, the channel and marketing, and you must be able to prove it.</li>
<li><strong>Using one time zone for every text.</strong> Quiet hours run on the borrower's local time.</li>
<li><strong>Ignoring "please stop" because it isn't the word STOP.</strong> Reasonable opt-out requests count.</li>
<li><strong>Buying trigger leads after March 2026</strong> without confirming which legal path the vendor relies on.</li>
<li><strong>Targeting ads by age or family status.</strong> Easy to click, hard to defend.</li>
<li><strong>Incentivizing only five-star reviews.</strong> That is now an FTC rule violation, not just a platform policy issue.</li>
<li><strong>Deleting old ads.</strong> Regulation N expects you to keep them for 24 months.</li>
</ul>

<h2 id="more-on-this-topic">More on this topic</h2>
<ul>
<li><a href="/blog/respa-compliant-realtor-co-marketing-ideas-for-loan-officers">RESPA-compliant co-marketing ideas for loan officers and Realtors</a>: practical joint marketing that keeps cost shares fair.</li>
<li><a href="/blog/co-marketing-compliance-how-mlos-and-agents-can-legally-share-lead-costs">Co-marketing compliance: how loan officers and agents can share lead costs</a>, with the documentation to keep.</li>
<li><a href="/blog/text-message-marketing-for-loan-officers">Text message marketing for loan officers</a>: scripts and timing for compliant texting.</li>
<li><a href="/blog/mortgage-trigger-leads-how-they-work">Mortgage trigger leads: how they work</a>, and why the rules changed in 2026.</li>
<li><a href="/blog/how-to-get-more-google-reviews-as-a-loan-officer">How to get more Google reviews as a loan officer</a>, the honest way.</li>
<li><a href="/blog/aged-mortgage-leads-roi-math-cadence-compliance">Aged mortgage leads: ROI math, cadence and compliance</a>, including consent questions on older leads.</li>
<li><a href="/blog/managing-regulatory-friction-staying-audit-ready-in-2026">Managing regulatory friction: staying audit-ready in 2026</a>, on documenting your marketing workflows.</li>
<li><a href="/tools/loan-officers">Free tools directory for loan officers</a>: NMLS Consumer Access, the Do Not Call Registry for businesses and other official lookups in one place.</li>
</ul>
<p>For terms used here, see the <a href="/mlo-marketing/mortgage-marketing-glossary">mortgage marketing glossary</a>, and browse the <a href="/topics/loan-officer-marketing">loan officer marketing topic hub</a>. If you use YPN USA, <a href="/cerebro">Cerebro</a> emails borrowers only with consent, adds unsubscribe links and your NMLS ID line, checks license states, and drafts texts for you to send. When you send a text yourself, the federal window is 8am to 9pm in the borrower's local time; some states are narrower, so confirm timing with your compliance team. Our research standards are in the <a href="/editorial-policy">editorial policy</a>, and license details are on the <a href="/licensing-disclosures">licensing disclosures</a> page.</p>`,
  faq: [
    {
      q: "Can a loan officer split the cost of an ad with a Realtor?",
      a: "Generally yes, if each party pays its fair share of a joint ad based on its use of the space and nothing is tied to referrals. Paying more than your share is a thing of value under RESPA Section 8. Confirm the arrangement with your compliance team.",
    },
    {
      q: "Do I need consent to text mortgage leads?",
      a: "For marketing texts sent with an autodialer or automated system, the TCPA rules require prior express written consent that covers you. Keep a record of the consent and honor opt-outs promptly; some states add their own consent and timing rules.",
    },
    {
      q: "What words in a mortgage ad trigger extra disclosures?",
      a: "Under Regulation Z, stating a down payment amount or percentage, the number of payments or repayment period, a payment amount or a finance charge amount requires you to also disclose the down payment, full repayment terms and the APR.",
    },
    {
      q: "Are trigger leads still legal in 2026?",
      a: "Since the Homebuyers Privacy Protection Act took effect in March 2026, a credit bureau may share a mortgage-inquiry report only for a firm offer to a party with the consumer's documented authorization, the current mortgage originator or servicer, or a bank or credit union with a current account. For most loan officers that ends trigger leads as cold prospecting.",
    },
    {
      q: "Do I have to show my NMLS ID in ads?",
      a: "Federal Regulation Z requires it on certain loan documents, not on ads. Many states and most companies require it on advertising and social media too, so confirm your state and company rules.",
    },
    {
      q: "Can I offer borrowers a gift card for a review?",
      a: "The FTC rule bans buying reviews conditioned on positive or negative sentiment, and review platforms set their own incentive policies. Ask every borrower for an honest review and check your company and platform rules before offering anything.",
    },
    {
      q: "Is this guide legal advice?",
      a: "No. It is educational information for licensed loan officers. Laws change and states add rules, so confirm specific plans with your compliance team or counsel.",
    },
  ],
  closingHtml: `<p><strong>Want follow-up tools built around consent, quiet hours and opt-outs?</strong> <a href="/check-zip">Check your ZIP code free</a>, or see <a href="/cerebro">how Cerebro follows up with borrowers</a>.</p>
<p class="text-sm">Marketing technology only &mdash; not a commitment to lend. Educational information, not legal, tax, credit or rate advice.</p>`,
};
