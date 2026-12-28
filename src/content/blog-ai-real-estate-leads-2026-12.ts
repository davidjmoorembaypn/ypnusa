import { FOUNDER_NMLS_SUFFIX } from "@/lib/founder-license";
import type { BlogPost } from "@/content/blog";

/**
 * "AI real estate leads", the owner's own draft (Nov 2026), checked and moved to the site on
 * Dec 28 2026. It owns that search; the posts it links to own their narrower topics.
 * Facts were read on Dec 28 2026 from the pages in the Sources list. Trigger leads are restricted
 * by the 2026 law, not banned. YPN USA claims are limited to what /cerebro and /pricing say.
 */

function src(url: string, label: string): string {
  return `<li><a href="${url}" target="_blank" rel="noopener nofollow">${label}</a></li>`;
}

export const AI_REAL_ESTATE_LEADS: BlogPost = {
  slug: "ai-real-estate-leads",
  title: "AI Real Estate Leads: What Mortgage Loan Officers Need to Know",
  metaTitle: "AI Real Estate Leads: A Guide for Loan Officers",
  description:
    "What AI real estate leads are, how loan officers use them without an ad budget, the consent and fair lending rules, and how to judge an AI lead tool.",
  date: "2026-12-28",
  author: "David Jonathan Moore, MBA",
  byline: `By David Jonathan Moore, MBA · 25+ years as a loan officer, over 1,000 home loans closed${FOUNDER_NMLS_SUFFIX}`,
  readingMinutes: 10,
  cluster: "ai-lead-automation",
  html: `<p><strong>Short answer:</strong> AI real estate leads are buyers, sellers and homeowners that software helps you find, answer or rank. For a loan officer that means three things: an assistant that answers borrowers on your website, scoring that shows which past contacts to call first, and AI-assisted local content that brings people to you. You can start all three without buying leads or running ads, as long as consent, fair lending and advertising rules are covered first.</p>

<h2>In this guide</h2>
<ul>
<li><a href="#what-it-means">What AI real estate leads mean for a loan officer</a></li>
<li><a href="#adoption">How many mortgage brokers use AI today</a></li>
<li><a href="#channels">Where AI is changing lead generation</a></li>
<li><a href="#choose-a-tool">How to choose an AI lead tool</a></li>
<li><a href="#compliance">Compliance guardrails</a></li>
<li><a href="#zero-ad-spend">How to start with no ad spend</a></li>
<li><a href="#example">A worked example</a></li>
<li><a href="#mistakes">Common mistakes</a></li>
<li><a href="#measure">What to measure</a></li>
<li><a href="#glossary">Glossary</a></li>
</ul>

<h2 id="what-it-means">What AI real estate leads mean for a loan officer</h2>
<p>It isn't one product. It's three separate jobs that software can do before you pick up the phone:</p>
<ul>
<li><strong>Conversational AI (chatbots):</strong> an assistant on your website that answers general loan questions, asks a few qualifying questions and books a call at any hour. The first reply matters most, as our guide to <a href="/blog/speed-to-lead-for-mortgage-loan-officers">speed to lead for loan officers</a> explains.</li>
<li><strong>Predictive lead scoring:</strong> software that ranks people already in your database by how likely they are to buy or refinance soon, using signals such as past inquiries and loan age. The same thinking is behind <a href="/blog/how-mlos-can-track-60-day-homebuyer-demand-by-zip-code">tracking 60-day homebuyer demand by ZIP code</a>.</li>
<li><strong>AI-assisted content and local search:</strong> using AI to draft the posts, FAQ pages and local market pages that Google and AI answer tools read when someone asks for a lender nearby.</li>
</ul>
<figure><img src="/images/diagrams/ai-lead-channels.svg" width="800" height="400" loading="lazy" decoding="async" alt="Diagram: your database, a website assistant and local content all feed one follow-up list, which leads to a booked call"><figcaption>Three AI lead channels, one pipeline.</figcaption></figure>
<p>The practical change is that more borrowers arrive with their first questions already answered. On <a href="/">YPN USA</a>, each paid plan includes one ZIP code that no other YPN USA loan officer can claim, so borrowers who come in through your page there go to you and not to a pool of loan officers. Other companies can still market in the same ZIP code.</p>

<h2 id="adoption">How many mortgage brokers use AI today</h2>
<p>Adoption is real but uneven. A 2026 AD Mortgage survey of 250 mortgage brokers, <a href="https://www.scotsmanguide.com/news/survey-finds-mortgage-brokers-are-receptive-to-ai-but-slow-to-adopt/" target="_blank" rel="noopener nofollow">reported by Scotsman Guide</a>, found:</p>
<table>
<thead><tr><th>Question</th><th>Share of brokers</th></tr></thead>
<tbody>
<tr><td>Use AI tools every day</td><td>35%</td></tr>
<tr><td>Use AI tools regularly, but not daily</td><td>20%</td></tr>
<tr><td>Use a mortgage-specific AI tool</td><td>Less than a third</td></tr>
<tr><td>Use e-signatures</td><td>87.3%</td></tr>
<tr><td>Use a loan origination system or CRM</td><td>82.7%</td></tr>
<tr><td>Say they need more training on their tools</td><td>57%</td></tr>
</tbody>
</table>
<p>More than three-quarters used general assistants such as ChatGPT or Gemini. The gap is less about interest than about training, which is good news for a solo loan officer: learning one or two tools well is a small project.</p>

<h2 id="channels">Where AI is changing lead generation</h2>
<table>
<thead><tr><th>Channel</th><th>What's changing</th><th>Why it matters to you</th></tr></thead>
<tbody>
<tr><td>Local search and AI answers</td><td>Google and AI chat tools answer "best mortgage broker in my city" directly, drawing on specific local pages.</td><td>Useful local content can be found without an ad budget.</td></tr>
<tr><td>Website assistants</td><td>They answer after-hours questions, ask about goals and timeline, and schedule calls.</td><td>Visitors who would have left can become booked calls.</td></tr>
<tr><td>Content drafting</td><td>AI writes first drafts of posts, captions and follow-up emails.</td><td>Steady publishing becomes realistic for one person.</td></tr>
<tr><td>Lead scoring</td><td>Database tools flag past clients and old inquiries worth a call now.</td><td>A contact list becomes a ranked call sheet.</td></tr>
</tbody>
</table>
<p>None of these need bought leads. They get more from the traffic and contacts you already have. For the wider picture beyond AI, see <a href="/blog/7-ways-to-find-better-real-estate-leads-today">how to find better real estate leads</a> and <a href="/blog/how-to-automate-real-estate-leads">how to automate real estate leads</a>.</p>

<h2 id="choose-a-tool">How to choose an AI lead tool</h2>
<p>Most pitches sound alike. Ask every vendor these six questions before you pay:</p>
<table>
<thead><tr><th>Topic</th><th>Ask the vendor</th><th>Red flag</th></tr></thead>
<tbody>
<tr><td>Fair lending</td><td>What data feeds the score, and has it been tested for unequal impact on protected groups?</td><td>They can't name the data behind a score</td></tr>
<tr><td>Consent</td><td>Does it record written consent, with the date and the wording shown, before marketing texts go out?</td><td>Consent is assumed, not logged</td></tr>
<tr><td>Records</td><td>Are chats and AI-written messages kept the way my company and state regulator require?</td><td>No audit trail or export</td></tr>
<tr><td>CRM connection</td><td>Do leads go straight into my CRM?</td><td>Manual file exports only</td></tr>
<tr><td>Cost</td><td>Is it a flat monthly price, or does it rise with leads or messages?</td><td>Usage pricing with no cap</td></tr>
<tr><td>Leaving</td><td>Can I export my contacts and leave without a penalty?</td><td>The contract keeps your data</td></tr>
</tbody>
</table>
<p>Not sure which kind of tool you need? Compare a <a href="/blog/mortgage-crm-vs-ai-assistant">mortgage CRM and an AI assistant</a> first, then read about <a href="/blog/ai-lead-capture-tools-for-loan-officers">AI lead capture tools</a>.</p>

<h2 id="compliance">Compliance guardrails</h2>
<p>AI tools don't remove your obligations. Before you turn one on, check these:</p>
<ul>
<li><strong>Consent to call and text.</strong> Marketing calls and texts sent with automated systems need prior express written consent, and opt-outs must be honored. "The AI sent it" isn't a defense.</li>
<li><strong>Fair lending.</strong> A score must not use a protected trait, or a stand-in for one. ZIP codes can be a stand-in, so ask how location is used.</li>
<li><strong>Advertising rules.</strong> If a bot or an AI-written post states a payment, a down payment or a finance charge, Regulation Z can require more disclosure with it. The simplest rule is that the bot never quotes a rate. See <a href="/blog/can-an-ai-chatbot-talk-to-mortgage-borrowers">what an AI chatbot can say to borrowers</a>.</li>
<li><strong>A way to reach a person.</strong> The Consumer Financial Protection Bureau has warned about chatbots that give wrong answers or keep people from a human.</li>
<li><strong>Records.</strong> Keep chat transcripts and AI-written messages the way you keep emails.</li>
</ul>
<p>One change in 2026 matters most. The Homebuyers Privacy Protection Act took effect in March 2026. Credit bureaus can now sell a "trigger lead" only for a firm offer of credit or insurance, and only to a company the consumer has authorized, one that made or services their current mortgage, or a bank or credit union where they hold an account. That makes your own database, website and content more valuable. Read <a href="/blog/mortgage-trigger-leads-how-they-work">how trigger leads work now</a> and <a href="/blog/managing-regulatory-friction-staying-audit-ready-in-2026">how to stay audit-ready in 2026</a>.</p>
<p>This is general education, not legal advice. Bring in your compliance team before any AI tool talks to borrowers, not after.</p>

<h2 id="zero-ad-spend">How to start with no ad spend</h2>
<ol>
<li><strong>Work your database first.</strong> List past clients and old inquiries, then rank them with the scoring or filters in your CRM. Our guide to <a href="/blog/aged-mortgage-leads-roi-math-cadence-compliance">working aged mortgage leads</a> has the math and the call schedule.</li>
<li><strong>Publish one local post a week.</strong> Let AI draft it, then add what only you know: local price trends, a question a client asked, a plain explanation of rate locks. Generic drafts help nobody.</li>
<li><strong>Put an assistant on your site.</strong> Some chat tools have a free tier. The real cost is the time to write good answers. Here is <a href="/blog/24-7-mortgage-assistant">what a 24/7 mortgage assistant should do</a>.</li>
<li><strong>Automate the reminder, not the relationship.</strong> AI can draft follow-ups to people who agreed to hear from you. Once someone replies, you take over. These <a href="/blog/crm-drip-workflows-for-mlo-follow-up">five CRM drip workflows</a> are a good start.</li>
<li><strong>Track what turns into applications.</strong> Put your time where the results are.</li>
</ol>
<p>Check the tools you already pay for before buying new ones. Some CRMs include lead scoring, but often only in certain plans.</p>

<h2 id="example">A worked example</h2>
<p>This is an illustration, not a forecast. Say you have 400 past contacts and no ad budget. You filter the list for loans older than three years and for people who asked a question in the last six months, which leaves 20 names. You call four a day for a week. The same week you publish one post about buying in your city and turn on a website assistant for evening visitors. By Friday you have worked a ranked list, published a page that can be found and set up a way to answer at 9 PM, and you have spent time instead of ad money.</p>

<h2 id="mistakes">Common mistakes</h2>
<ul>
<li><strong>Buying a tool before fixing the process.</strong> A score built on contact details that are five years old won't beat a simple phone call.</li>
<li><strong>Letting the bot talk about rates.</strong> Review its answers the way you'd review a printed ad.</li>
<li><strong>Skipping the consent record.</strong> If you can't show when and how someone agreed, don't text them.</li>
<li><strong>Publishing drafts untouched.</strong> A post with no local facts gives readers and search tools no reason to pick it.</li>
<li><strong>Counting clicks.</strong> Visits and chats aren't a pipeline. Applications and funded loans are.</li>
</ul>

<h2 id="measure">What to measure</h2>
<table>
<thead><tr><th>Measure</th><th>How to work it out</th><th>What it tells you</th></tr></thead>
<tbody>
<tr><td>Database reply rate</td><td>Past clients who reply ÷ past clients contacted</td><td>Whether your ranking works</td></tr>
<tr><td>Chat to booked call</td><td>Calls booked ÷ chat conversations</td><td>Whether the assistant asks the right questions</td></tr>
<tr><td>Content to lead</td><td>Leads from search ÷ visits from search</td><td>Which pages bring borrowers, not only readers</td></tr>
<tr><td>Cost per funded loan</td><td>Tool cost ÷ loans funded from that channel</td><td>Whether to keep paying</td></tr>
<tr><td>Time to first reply</td><td>Minutes from inquiry to first answer</td><td>Whether borrowers are left waiting</td></tr>
</tbody>
</table>

<h2 id="glossary">Glossary</h2>
<ul>
<li><strong>Answer engine optimization (AEO):</strong> writing pages so that AI answer tools can find and cite them.</li>
<li><strong>Predictive lead scoring:</strong> ranking contacts by how likely they are to act soon.</li>
<li><strong>Trigger lead:</strong> a borrower's details sold by a credit bureau after a mortgage credit check, sharply limited since March 2026.</li>
<li><strong>Speed to lead:</strong> the time between a borrower's question and your first reply.</li>
<li><strong>Database reactivation:</strong> getting back in touch with past clients and old inquiries.</li>
<li><strong>Prior express written consent:</strong> the recorded agreement needed before automated marketing calls or texts.</li>
</ul>

<h2>Where YPN USA fits</h2>
<p>YPN USA is marketing technology for licensed loan officers. We aren't a lender or a broker. <a href="/cerebro">Cerebro</a>, our AI assistant, answers borrowers on your own page at any hour, records their goal, timeline and consent, and hands them to you with a summary. It never quotes or locks rates and never makes credit decisions. Your ZIP code locks at the first payment on a paid plan. <a href="/check-zip">Check whether your ZIP code is open</a> or <a href="/pricing">compare plans</a>.</p>

<h2>Sources</h2>
<ul>
${src("https://www.scotsmanguide.com/news/survey-finds-mortgage-brokers-are-receptive-to-ai-but-slow-to-adopt/", "Scotsman Guide, May 1, 2026: AD Mortgage survey of 250 brokers")}
${src("https://www.congress.gov/119/plaws/publ36/PLAW-119publ36.htm", "Congress.gov: Homebuyers Privacy Protection Act, Public Law 119-36")}
${src("https://www.law.cornell.edu/cfr/text/47/64.1200", "47 CFR 64.1200: TCPA consent and opt-out rules")}
${src("https://www.law.cornell.edu/cfr/text/12/1026.24", "Cornell LII: Regulation Z §1026.24, advertising")}
${src("https://files.consumerfinance.gov/f/documents/cfpb_chatbot-issue-spotlight_2023-06.pdf", "CFPB: Chatbots in consumer finance (June 2023)")}
</ul>`,
  faq: [
    {
      q: "What are AI real estate leads?",
      a: "They are buyers, sellers or homeowners that software helps you find, answer or rank. For loan officers the main forms are website assistants, lead scoring on your own database, and AI-assisted local content.",
    },
    {
      q: "Do I need to buy an AI lead tool to start?",
      a: "No. Start with the contacts you already have and the filters or scoring in your current CRM. Pay for a tool once you know which channel turns into applications.",
    },
    {
      q: "Will an AI chatbot hurt my relationship with borrowers?",
      a: "Not if its job is clear. Let it say it's a bot, answer general questions and book the call, then handle the loan conversation yourself.",
    },
    {
      q: "Is it legal to use AI to text or call leads automatically?",
      a: "Marketing calls and texts sent with automated systems need prior express written consent, and opt-outs must be honored. Using AI doesn't change that. Ask your compliance team before you start.",
    },
    {
      q: "Are trigger leads banned in 2026?",
      a: "Not completely. Since March 2026 credit bureaus can sell them only for firm offers of credit or insurance, and only to companies the consumer authorized, their current mortgage lender or servicer, or a bank or credit union where they have an account.",
    },
    {
      q: "How much should a solo loan officer spend on AI lead tools?",
      a: "Start near zero with tools you already have. Add a paid tool only for a specific gap, such as slow replies, and judge it by cost per funded loan.",
    },
  ],
  closingHtml: `<p><strong>Want to see it on your own market?</strong> <a href="/check-zip">Check your ZIP code free</a>, no login needed.</p>
<p class="text-sm">Written by <a href="/about-david-moore" rel="author">David Jonathan Moore, MBA</a>, founder of YPN USA (YPN Inc.), a loan officer for 25+ years${FOUNDER_NMLS_SUFFIX}. Marketing technology only, not a commitment to lend.</p>`,
};
