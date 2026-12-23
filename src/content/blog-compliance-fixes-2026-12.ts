import type { BlogPost } from "@/content/blog";
import { AUTHOR_NAME } from "@/lib/author";

/**
 * Corrected versions of two imported posts that conflicted with the mortgage marketing compliance
 * pillar (flagged in PR #485; the flagged lines were first fixed in #488). Each replaces the imported post of the same slug. Every legal
 * statement matches the pillar and links a primary source; there are no industry statistics,
 * because the imported ones had no source. Educational, not legal advice.
 */
const UPDATED = "2026-12-23";
const PILLAR = "/blog/mortgage-marketing-compliance-guide-for-loan-officers";

const HPPA = "https://www.congress.gov/119/plaws/publ36/PLAW-119publ36.htm";
const FCRA_1681B = "https://www.law.cornell.edu/uscode/text/15/1681b";
const FCRA_1681M = "https://www.law.cornell.edu/uscode/text/15/1681m";
const FTC_PRESCREEN = "https://consumer.ftc.gov/articles/prescreened-credit-insurance-offers";
const TCPA = "https://www.law.cornell.edu/uscode/text/47/227";
const FCC_RULE = "https://www.ecfr.gov/current/title-47/section-64.1200";
const IMC_V_FCC = "https://media.ca11.uscourts.gov/opinions/pub/files/202410277.pdf";
const REG_Z_ADS = "https://www.consumerfinance.gov/rules-policy/regulations/1026/24/";

function ext(url: string, label: string): string {
  return `<a href="${url}" target="_blank" rel="noopener nofollow">${label}</a>`;
}

/** The same framing the pillar opens with. */
const NOT_LEGAL_ADVICE = `<p><em>Educational information only. Marketing technology only &mdash; not a commitment to lend. Nothing here is legal, tax, credit or rate advice.</em></p>
<p>Laws change, states add rules and your company may be stricter. Confirm anything you plan to buy, publish or send with your compliance team or counsel. For the full picture, start with the <a href="${PILLAR}">mortgage marketing compliance guide for loan officers</a>.</p>`;

const CLOSING = `<p><strong>Want follow-up tools built around consent, quiet hours and opt-outs?</strong> <a href="/check-zip">Check your ZIP code free</a>, or see <a href="/cerebro">how Cerebro follows up with borrowers</a>.</p>
<p class="text-sm">Marketing technology only &mdash; not a commitment to lend. Educational information, not legal, tax, credit or rate advice.</p>`;

export const TRIGGER_LEADS: BlogPost = {
  slug: "mortgage-trigger-leads-how-they-work",
  title: "Mortgage Trigger Leads: How They Work",
  description:
    "How mortgage trigger leads work, who can still receive them under the federal law that took effect in March 2026, and what loan officers can do instead.",
  date: "2026-08-16",
  updated: UPDATED,
  author: AUTHOR_NAME,
  readingMinutes: 7,
  cluster: "exclusive-mortgage-leads",
  html: `<p><strong>Short answer:</strong> a mortgage trigger lead is a consumer's information that a credit bureau sells to another company because a lender just requested that consumer's credit for a mortgage. Since early March 2026, federal law blocks most of those sales. A bureau may share the information only for a firm offer of credit, and only with a company that has the consumer's documented authorization, made or services the consumer's current mortgage, or is a bank or credit union where the consumer has a current account.</p>

${NOT_LEGAL_ADVICE}

<h2 id="what-are-trigger-leads">What are mortgage trigger leads?</h2>
<p>When a borrower applies for a mortgage, the lender requests a credit report. That request tells the credit bureau the person is shopping for a home loan. A trigger lead is a report the bureau provides to a different company because of that request.</p>
<p>The borrower did not ask to hear from the second company, and often does not know why it is calling. That is why the practice drew complaints, and why Congress limited it.</p>

<h2 id="how-they-worked-before">How trigger leads worked before March 2026</h2>
<p>Trigger leads grew out of prescreening, the part of the Fair Credit Reporting Act that lets a bureau share consumer reports for offers the consumer did not ask for. Under ${ext(FCRA_1681B, "15 U.S.C. 1681b(c)")}, the offer has to be a "firm offer of credit or insurance," and consumers who opted out must be left off the list.</p>
<p>Within those limits, any lender could use mortgage inquiries as a source of prospects. That is the part that changed.</p>

<h2 id="what-the-law-says-now">What the law says now</h2>
<p>The ${ext(HPPA, "Homebuyers Privacy Protection Act (Public Law 119-36)")} was signed on September 5, 2025 and took effect 180 days later, in early March 2026. When a credit bureau gets a request for a report in connection with a residential mortgage loan, it may not use that request to furnish a report to someone else unless two things are true.</p>
<p><strong>First,</strong> the transaction is a firm offer of credit or insurance. <strong>Second,</strong> the company receiving the report fits one of these descriptions:</p>
<table><thead><tr><th scope="col">Who can still receive one</th><th scope="col">What it means for a loan officer</th></tr></thead><tbody>
<tr><th scope="row">A company with the consumer's documented authorization</th><td>It must certify to the bureau that it has the consumer's authorization</td></tr>
<tr><th scope="row">The originator of the consumer's current residential mortgage</th><td>Your company made the loan the consumer has now</td></tr>
<tr><th scope="row">The servicer of the consumer's current residential mortgage</th><td>Your company services the loan the consumer has now</td></tr>
<tr><th scope="row">An insured bank or credit union with a current account for the consumer</th><td>The consumer is already your institution's depositor or member</td></tr>
</tbody></table>
<p>For most loan officers, that ends trigger leads as a way to reach strangers. Brokers and non-bank lenders with no existing relationship generally have only the first path, the consumer's own authorization.</p>
<p>Some states also have their own trigger lead rules, so check the states where you hold a license.</p>

<h2 id="if-a-vendor-offers-them">If a vendor still offers you trigger leads</h2>
<p>Ask these questions before you pay for anything described as "trigger," "credit inquiry" or "in-market mortgage shopper" data:</p>
<ol>
<li>Does any of this data come from a mortgage credit inquiry?</li>
<li>If so, which of the permitted paths above does my company meet, and what documents show it?</li>
<li>If the answer is consumer authorization, can I see the exact wording the consumer agreed to?</li>
<li>Who makes the firm offer of credit, and how is it documented?</li>
<li>Does the written offer include the prescreen opt-out notice that ${ext(FCRA_1681M, "15 U.S.C. 1681m(d)")} requires?</li>
</ol>
<p>Send the answers to compliance before you buy. If the vendor cannot say which path applies, do not use the list.</p>

<h2 id="calls-and-texts">A permitted lead is not permission to call or text</h2>
<p>The credit reporting law decides whether you may receive the data. Separate laws decide whether you may call or text the person.</p>
<ul>
<li><strong>Consent.</strong> Under the FCC's rule, ${ext(FCC_RULE, "47 CFR 64.1200")}, marketing calls and texts to a cell phone that use an autodialer or an artificial or prerecorded voice need the consumer's prior express written consent. A trigger lead does not supply it.</li>
<li><strong>The one-to-one consent rule never took effect.</strong> It was due to start in January 2025, but a federal appeals court struck it down that month in ${ext(IMC_V_FCC, "Insurance Marketing Coalition v. FCC")}. Consent must still clearly cover you as the seller.</li>
<li><strong>Do Not Call.</strong> Telephone solicitations to numbers on the national registry are barred without an exception, such as the consumer's permission or an established business relationship.</li>
<li><strong>What a violation can cost.</strong> Under the ${ext(TCPA, "Telephone Consumer Protection Act")}, a consumer can sue for actual loss or $500 per violation, and a court may increase that up to three times if the violation was willful or knowing.</li>
</ul>
<p>Our post on <a href="/blog/text-message-marketing-for-loan-officers">text message marketing for loan officers</a> covers consent and opt-outs in more detail.</p>

<h2 id="what-to-tell-borrowers">What to tell your borrowers</h2>
<p>Borrowers should see fewer surprise calls than before, but some companies can still reach them legally, including their current servicer or bank. A short heads-up before you request credit helps:</p>
<blockquote><p>"After I request your credit, you may hear from your current mortgage company or your bank. They do not work with me. If anyone says they are calling about the application you made with us, call me first."</p></blockquote>
<p>Borrowers can also opt out of prescreened offers. According to the ${ext(FTC_PRESCREEN, "FTC")}, they can opt out for five years at optoutprescreen.com or by calling 1-888-567-8688. A permanent opt-out starts the same way and needs a signed form. Requests are processed within five days, but it can take several weeks for offers to stop, so earlier is better.</p>

<h2 id="what-to-do-instead">What to do instead</h2>
<ul>
<li><strong>Your own past clients.</strong> They know you, and staying in touch does not depend on a credit bureau. Start with <a href="/blog/how-to-get-more-mortgage-referrals-beyond-realtors">getting more referrals beyond Realtors</a>.</li>
<li><strong>Inquiries that come to you.</strong> Local pages and search bring borrowers who chose to contact you. See <a href="/blog/how-to-get-mortgage-leads-without-buying-them-a-loan-officers-2026-playbook">how to get mortgage leads without buying them</a>.</li>
<li><strong>Bought leads with clear consent.</strong> If you buy, know where the lead came from. Compare <a href="/blog/aged-mortgage-leads-roi-math-cadence-compliance">aged mortgage leads</a> and <a href="/blog/what-do-mortgage-leads-cost-pricing-benchmarks-by-source">what mortgage leads cost by source</a>.</li>
</ul>

<h2 id="sources">Sources</h2>
<ul>
<li>${ext(HPPA, "Congress.gov: Homebuyers Privacy Protection Act, Public Law 119-36")}</li>
<li>${ext(FCRA_1681B, "Fair Credit Reporting Act, 15 U.S.C. 1681b: when a report may be furnished")}</li>
<li>${ext(FCRA_1681M, "Fair Credit Reporting Act, 15 U.S.C. 1681m: notices with prescreened offers")}</li>
<li>${ext(FTC_PRESCREEN, "FTC: prescreened credit and insurance offers")}</li>
<li>${ext(TCPA, "Telephone Consumer Protection Act, 47 U.S.C. 227")}</li>
<li>${ext(FCC_RULE, "eCFR: FCC telemarketing rules, 47 CFR 64.1200")}</li>
<li>${ext(IMC_V_FCC, "Eleventh Circuit: Insurance Marketing Coalition v. FCC, January 24, 2025")}</li>
</ul>`,
  faq: [
    {
      q: "Are mortgage trigger leads legal?",
      a: "Only in narrow cases. Since early March 2026, a credit bureau may share a mortgage-inquiry report only for a firm offer of credit, and only with a company that has the consumer's documented authorization, made or services the consumer's current mortgage, or is a bank or credit union where the consumer has a current account.",
    },
    {
      q: "Can a mortgage broker still buy trigger leads?",
      a: "Generally only with the consumer's documented authorization, unless the broker's company fits another permitted path. Ask your compliance team before you buy any data that comes from credit inquiries.",
    },
    {
      q: "Does a trigger lead let me call or text the borrower?",
      a: "No. Whether you may receive the data and whether you may call or text are separate questions. Consent, Do Not Call and state rules still apply to the outreach.",
    },
    {
      q: "Can borrowers opt out of prescreened credit offers?",
      a: "Yes. They can opt out for five years, or start a permanent opt-out, at optoutprescreen.com or 1-888-567-8688. The FTC says requests are processed within five days but it can take several weeks for offers to stop.",
    },
    {
      q: "Is this post legal advice?",
      a: "No. It is educational information for licensed loan officers. Confirm your plans with your compliance team or counsel.",
    },
  ],
  closingHtml: CLOSING,
};

export const TEXT_MESSAGE_MARKETING: BlogPost = {
  slug: "text-message-marketing-for-loan-officers",
  title: "Text Message Marketing for Loan Officers (Compliant Scripts)",
  description: "How loan officers can use text messages to follow up with leads: TCPA consent basics, opt-out rules, quiet hours and ten sample scripts.",
  date: "2026-06-26",
  updated: UPDATED,
  author: AUTHOR_NAME,
  readingMinutes: 8,
  cluster: "loan-officer-marketing",
  html: `<p><strong>Short answer:</strong> text people who agreed to hear from you, say who you are, keep it short, leave out rates and payments, and stop as soon as they ask. For marketing texts sent with an autodialer, federal rules require prior express written consent. A consumer can sue for actual loss or $500 per violation, and a court may raise that up to three times if the violation was willful or knowing.</p>

${NOT_LEGAL_ADVICE}

<h2 id="tcpa-basics">TCPA basics for loan officers</h2>
<p>The ${ext(TCPA, "Telephone Consumer Protection Act (47 U.S.C. 227)")} and the FCC's rule at ${ext(FCC_RULE, "47 CFR 64.1200")} treat a text message as a call.</p>
<ul>
<li><strong>Written consent.</strong> Marketing texts sent with an autodialer need prior express written consent. That is a signed agreement, electronic signatures included, that authorizes you to send marketing to that number and says consent is not a condition of buying anything.</li>
<li><strong>Texts you type yourself.</strong> The law defines an autodialer narrowly, so a text you send by hand to one person may fall outside that rule. Do Not Call rules and state laws can still apply, so consent is the safer habit for every marketing text.</li>
<li><strong>Consent must cover you.</strong> The FCC's planned one-to-one consent rule was struck down in January 2025 in ${ext(IMC_V_FCC, "Insurance Marketing Coalition v. FCC")}. Even so, a form that lists dozens of unnamed "partners" is weak proof that the person agreed to hear from you.</li>
<li><strong>Quiet hours.</strong> No telephone solicitations before 8am or after 9pm in the recipient's local time. Some states set shorter hours.</li>
<li><strong>Do Not Call.</strong> Numbers on the national registry are off limits for solicitations without an exception, such as the person's permission or an established business relationship. You must also keep your own do-not-call list.</li>
</ul>

<h2 id="what-violations-cost">What a violation can cost</h2>
<p>You may see a flat "$1,500 fine per text" quoted online. That is not what the law says. The main figures are damages a consumer can win in a lawsuit, not a set fine:</p>
<table><thead><tr><th scope="col">Type of violation</th><th scope="col">What a consumer can sue for</th><th scope="col">If willful or knowing</th></tr></thead><tbody>
<tr><th scope="row">Autodialer or prerecorded-voice rules, 47 U.S.C. 227(b)(3)</th><td>Actual loss or $500 per violation, whichever is greater</td><td>The court may award up to three times that amount</td></tr>
<tr><th scope="row">Do Not Call rules, 47 U.S.C. 227(c)(5)</th><td>Actual loss or up to $500 per violation, whichever is greater, after more than one call in 12 months from the same company</td><td>The court may award up to three times that amount</td></tr>
</tbody></table>
<p>Each text can count as its own violation, so a campaign to a bad list can add up quickly. The FCC can also bring its own enforcement action, and states can add penalties under their own laws.</p>

<h2 id="consent-and-opt-outs">Getting consent and handling opt-outs</h2>
<ol>
<li><strong>Use a separate, unchecked box</strong> on your lead form. Name you or your company, say texts may be automated and include marketing, and say consent is not required to get a loan. Our <a href="/sms-opt-in">SMS opt-in page</a> shows one way to word it.</li>
<li><strong>Keep the record:</strong> phone number, date and time, the page, and the exact wording the person saw.</li>
<li><strong>Say who you are</strong> in the first text, and tell people they can reply STOP.</li>
<li><strong>Honor every opt-out quickly.</strong> The federal limit is a reasonable time, no more than ten business days. Doing it right away is better.</li>
<li><strong>Accept plain language.</strong> The rule lists words such as stop, quit, end, revoke, opt out, cancel and unsubscribe. Unless you have clearly set one exclusive way to opt out, you must accept any reasonable request, so treat "please don't text me" the same way.</li>
</ol>

<h2 id="scripts">10 text message scripts for loan officers</h2>
<p>These are starting points, not pre-approved wording. Replace the brackets, add your NMLS ID if your company or state requires it, and get compliance to approve them. None of them mentions a rate, payment or approval, because ${ext(REG_Z_ADS, "Regulation Z")} adds disclosure duties when an ad states certain loan terms.</p>
<h3>New and open conversations</h3>
<ol>
<li><strong>New web inquiry:</strong> Hi [First name], this is [Your name] with [Company]. You asked about a home loan on my site. When is a good time to talk? Reply STOP to opt out.</li>
<li><strong>Referral from a Realtor, once the person has agreed to texts:</strong> Hi [First name], this is [Your name] with [Company]. [Agent] said you would like to talk about financing. Would today or tomorrow work? Reply STOP to opt out.</li>
<li><strong>After an event, with consent:</strong> Hi [First name], [Your name] with [Company]. Good to meet you at [Event]. Want me to send the homebuyer checklist I mentioned? Reply STOP to opt out.</li>
<li><strong>Checking back in:</strong> Hi [First name], [Your name] with [Company]. Are you still thinking about buying or refinancing? Happy to answer questions. Reply STOP to opt out.</li>
<li><strong>Market update:</strong> Hi [First name], [Your name] with [Company]. I put together a short update on the [City] housing market. Want the link? Reply STOP to opt out.</li>
</ol>
<h3>During the loan</h3>
<ol>
<li><strong>Application follow-up:</strong> Hi [First name], [Your name] with [Company]. I have a few questions about your application. Can you talk this afternoon?</li>
<li><strong>Document request:</strong> Hi [First name], [Your name] with [Company]. We still need two items for your file. Please upload them in your secure portal, not by text.</li>
<li><strong>Before closing:</strong> Hi [First name], [Your name] with [Company]. Your closing is set for [Date]. Call me at my office number with any questions, and never act on wire instructions sent by text.</li>
</ol>
<h3>After closing</h3>
<ol>
<li><strong>Yearly check-in, with consent:</strong> Hi [First name], [Your name] with [Company]. It has been a year since you closed. Want to set up a quick mortgage review? Reply STOP to opt out.</li>
<li><strong>Referral request, with consent:</strong> Hi [First name], [Your name] with [Company]. If a friend asks about buying a home, I would be glad to help. Reply STOP to opt out.</li>
</ol>
<p>Offer nothing of value in return for referrals. RESPA Section 8 covers that, and the <a href="${PILLAR}">compliance guide</a> explains it.</p>

<h2 id="timing-and-follow-up">Timing and follow-up</h2>
<p>Reply to a new inquiry as soon as you can within allowed hours, while the person still remembers asking. After that, mix channels instead of sending text after text:</p>
<ul>
<li><strong>Day 1:</strong> a personal text and a call.</li>
<li><strong>Day 2:</strong> an email with something useful, such as a document checklist.</li>
<li><strong>Day 4:</strong> one short text asking a question.</li>
<li><strong>Day 7:</strong> a call.</li>
<li><strong>After that:</strong> about once a month, mostly by email, until they reply or opt out.</li>
</ul>
<p>Track your own reply and opt-out numbers and adjust. For the email side, see <a href="/blog/email-follow-up-sequences-for-loan-officers-with-templates">email follow-up sequences with templates</a>. For setting up the steps in software, see <a href="/blog/crm-drip-workflows-for-mlo-follow-up">CRM drip workflows for loan officers</a>.</p>

<h2 id="choosing-a-tool">What to look for in a texting tool</h2>
<ul>
<li>Stores proof of consent for each contact.</li>
<li>Stops all marketing texts when someone opts out, not only the current campaign.</li>
<li>Sends by the recipient's local time.</li>
<li>Handles carrier registration for business texting.</li>
<li>Keeps message records for as long as your company requires.</li>
</ul>
<p>Our comparison of the <a href="/best-crm-for-loan-officers">best CRMs for loan officers</a> is a good place to start. If you use YPN USA, <a href="/cerebro">Cerebro</a> texts borrowers only with consent, uses quiet hours of 8am to 9pm and handles STOP. If you market into a state with shorter hours, confirm timing with your compliance team.</p>

<h2 id="sources">Sources</h2>
<ul>
<li>${ext(TCPA, "Telephone Consumer Protection Act, 47 U.S.C. 227")}</li>
<li>${ext(FCC_RULE, "eCFR: FCC telemarketing rules, 47 CFR 64.1200")}</li>
<li>${ext(IMC_V_FCC, "Eleventh Circuit: Insurance Marketing Coalition v. FCC, January 24, 2025")}</li>
<li>${ext(REG_Z_ADS, "CFPB: Regulation Z, 12 CFR 1026.24, advertising")}</li>
</ul>`,
  faq: [
    {
      q: "Do loan officers need consent to text leads?",
      a: "For marketing texts sent with an autodialer, yes: federal rules require prior express written consent that covers you. State laws can add more, so consent is the safer habit for every marketing text.",
    },
    {
      q: "How much can a TCPA violation cost?",
      a: "A consumer can sue for actual loss or $500 per violation, whichever is greater, and a court may increase that up to three times if the violation was willful or knowing. For Do Not Call violations the figure is up to $500. These are damages in a lawsuit, not a flat fine per text.",
    },
    {
      q: "What hours can I text a mortgage lead?",
      a: "Federal rules bar telephone solicitations before 8am and after 9pm in the recipient's local time. Some states set shorter hours, so use the shortest window that applies.",
    },
    {
      q: "How fast do I have to honor an opt-out?",
      a: "Within a reasonable time, and no more than ten business days under the FCC's rule. Stopping right away is the safer habit.",
    },
    {
      q: "Can I put a mortgage rate in a text?",
      a: "Stating a rate or certain loan terms in an ad triggers extra disclosures under Regulation Z that are hard to fit in a text. Invite the person to talk instead, and ask compliance before you send any loan terms.",
    },
    {
      q: "Are these text scripts legal advice?",
      a: "No. They are educational examples for licensed loan officers. Have your compliance team or counsel approve your wording before you send anything.",
    },
  ],
  closingHtml: CLOSING,
};

export const COMPLIANCE_FIX_POSTS: readonly BlogPost[] = [TRIGGER_LEADS, TEXT_MESSAGE_MARKETING];
