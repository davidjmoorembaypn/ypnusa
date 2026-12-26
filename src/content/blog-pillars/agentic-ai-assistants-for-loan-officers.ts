import { AUTHOR_NAME } from "@/lib/author";
import type { PillarPost } from "@/content/blog-pillars/types";

/**
 * Pillar guide: agentic AI assistants for licensed loan officers (Dec 23 2026). Covers chatbot vs
 * agent, what an agent may do versus what stays with a licensed human, guardrails, AI-specific
 * rules (CFPB chatbot spotlight, withdrawn CFPB circulars, FCC AI-voice ruling, California and
 * Utah bot disclosure laws), an evaluation table, a rollout plan and metrics. Broad marketing law
 * (RESPA, Reg Z ads, TCPA, CAN-SPAM, fair housing) lives in the marketing compliance pillar.
 */
export const PILLAR_AGENTIC_AI: PillarPost = {
  pillar: true,
  slug: "agentic-ai-assistants-for-loan-officers",
  title: "Agentic AI Assistants for Loan Officers: What to Hand Off Safely",
  metaTitle: "Agentic AI Assistants for Loan Officers: A Practical Guide",
  description:
    "Agentic AI assistants for loan officers can answer, book, follow up and route borrowers. Rates, terms and credit decisions stay with you. Here is how.",
  date: "2026-12-23",
  updated: "2026-12-26",
  author: AUTHOR_NAME,
  readingMinutes: 13,
  cluster: "ai-lead-automation",
  children: [
    "can-an-ai-chatbot-talk-to-mortgage-borrowers",
    "mortgage-ai-follow-up-without-rate-promises",
    "what-ai-lead-follow-up-should-do-before-handoff",
    "ai-borrower-intake-for-loan-officers",
    "mortgage-crm-vs-ai-assistant",
    "will-ai-replace-mortgage-loan-officers",
    "ai-lead-capture-tools-for-loan-officers",
  ],
  video: {
    id: "-e0bkXctbtQ",
    title: "AI Mortgage Leads in 2026: How Loan Officers Stop Losing Leads to Slow Follow-Up",
    description:
      "A short clip from David Jonathan Moore, MBA on why slow follow-up loses mortgage leads and how an AI assistant answers borrowers right away.",
    uploadDate: "2026-06-11T17:37:36Z",
    duration: "PT25S",
  },
  html: `<p><strong>Short answer:</strong> an agentic AI assistant is software that does not just answer questions, it takes actions for you: it books appointments, sends follow-ups to borrowers who opted in, routes hot conversations to you and updates loan stages. It can safely own the first conversation and the busywork around it. Anything that counts as taking an application, offering or negotiating loan terms, quoting a rate or deciding credit stays with you, the licensed loan officer.</p>

<p><em>Educational information only. Marketing technology only &mdash; not a commitment to lend. Nothing here is legal, tax, credit or rate advice.</em></p>

<h2 id="chatbot-vs-agent">Chatbot vs agent: what "agentic" actually means</h2>
<p>A chatbot talks. An agent talks and then does something. That difference sounds small, but it changes how you should buy, set up and supervise the tool.</p>
<p>A classic website chatbot answers questions from a script or a knowledge base and maybe collects a name and phone number. When the chat ends, a person has to pick it up. An agentic assistant is given goals and permission to use tools: your calendar, your email and text system, your pipeline. It can decide that a borrower who asked about a purchase in a new city should get a booking link, send it, confirm the meeting, send a reminder and stop the nurture emails once the meeting is on the calendar.</p>
<p>Because an agent acts, its mistakes also act. A chatbot that gives a vague answer wastes a minute. An agent that texts the wrong person, books over your closing or keeps emailing someone who said stop creates a real problem. So the questions shift from "how smart is it?" to "what is it allowed to do, who approves it, and what is the record?"</p>

<table><thead><tr><th scope="col">Tool</th><th scope="col">What it does</th><th scope="col">Who acts next</th><th scope="col">Main risk</th></tr></thead><tbody>
<tr><th scope="row">Scripted chatbot</th><td>Answers set questions, captures contact info</td><td>You, by hand</td><td>Lead sits untouched until you see it</td></tr>
<tr><th scope="row">CRM automation</th><td>Sends fixed drips on fixed triggers</td><td>The rule fires the same way for everyone</td><td>Wrong message at the wrong stage</td></tr>
<tr><th scope="row">Agentic assistant</th><td>Reads the conversation, picks the next step, uses your tools</td><td>The agent, inside the limits you set</td><td>Acting outside its lane without a record</td></tr>
</tbody></table>
<p>If you are still deciding whether you need a CRM, an assistant or both, start with <a href="/blog/mortgage-crm-vs-ai-assistant">our comparison of a mortgage CRM and an AI assistant</a>.</p>

<h2 id="what-to-hand-off">What an agent can own, and what stays with a licensed human</h2>
<p>The line is set by licensing law, not by what the software can technically do. Under the SAFE Act rules, a person who <a href="https://www.ecfr.gov/current/title-12/chapter-X/part-1008/subpart-B/section-1008.103" target="_blank" rel="noopener nofollow">takes a residential mortgage loan application or offers or negotiates loan terms for compensation</a> is doing loan originator work. The same section explains that offering or negotiating includes presenting particular loan terms to a borrower and communicating with a borrower to reach an understanding about those terms. That work belongs to a licensed or registered loan originator.</p>
<p>A practical rule: if the borrower could reasonably walk away thinking "they offered me this loan on these terms," a human with a license should have said it.</p>

<table><thead><tr><th scope="col">Task</th><th scope="col">Agent can own it?</th><th scope="col">Why</th></tr></thead><tbody>
<tr><th scope="row">Answer general program questions (what FHA is, how a DSCR loan is underwritten in general)</th><td>Yes, with approved content</td><td>Education, not an offer of terms</td></tr>
<tr><th scope="row">Collect intake: goal, timeline, area, contact preferences</th><td>Yes</td><td>Prepares the file for you without deciding anything</td></tr>
<tr><th scope="row">Book, confirm and remind appointments</th><td>Yes</td><td>Pure logistics</td></tr>
<tr><th scope="row">Follow up with opted-in borrowers on a timed journey</th><td>Yes, with consent and opt-out</td><td>Marketing contact rules still apply</td></tr>
<tr><th scope="row">Send loan-stage updates ("appraisal ordered")</th><td>Yes, from your system of record</td><td>Factual status, no new terms</td></tr>
<tr><th scope="row">Quote or lock a rate, estimate a payment</th><td>No</td><td>Offer of terms, plus Regulation Z advertising disclosures</td></tr>
<tr><th scope="row">Say a borrower is approved, prequalified or "will qualify"</th><td>No</td><td>Credit decision and eligibility claims belong to underwriting and to you</td></tr>
<tr><th scope="row">Negotiate fees, credits or loan terms</th><td>No</td><td>Core loan originator activity</td></tr>
<tr><th scope="row">Take a full loan application</th><td>No</td><td>Taking an application is loan originator work</td></tr>
<tr><th scope="row">Recommend one product over another for this borrower</th><td>No</td><td>Product choice depends on full facts you must review</td></tr>
</tbody></table>
<p>For a longer treatment of where the license line sits in chat, see <a href="/blog/can-an-ai-chatbot-talk-to-mortgage-borrowers">can an AI chatbot talk to mortgage borrowers</a>.</p>

<h2 id="ai-rules">The AI-specific rules and guidance to know</h2>
<p>An agent inherits every rule that applies to your marketing and your borrower contact. Those general rules, including RESPA, Regulation Z advertising, TCPA texting and CAN-SPAM, are covered in our <a href="/blog/mortgage-marketing-compliance-guide-for-loan-officers">mortgage marketing compliance guide for loan officers</a>. This section covers what is specific to AI and automation.</p>
<h3>CFPB on chatbots</h3>
<p>In June 2023 the CFPB published an <a href="https://www.consumerfinance.gov/about-us/newsroom/cfpb-issue-spotlight-analyzes-artificial-intelligence-chatbots-in-banking" target="_blank" rel="noopener nofollow">issue spotlight on chatbots in consumer finance</a>. It flagged inaccurate answers, failure to recognize when a consumer is raising a dispute or invoking legal rights, "doom loops" with no way out, privacy and data security gaps, and customers who cannot reach a human. It is a report, not a rule, but it is a clear list of what examiners and plaintiffs look for. Every item on it maps to a guardrail below.</p>
<h3>AI and adverse action</h3>
<p>The CFPB issued Circular 2022-03 on adverse action notices for credit decisions based on complex algorithms, and Circular 2023-03 saying lenders using AI models must still give specific, accurate reasons for a denial. In May 2025 the CFPB <a href="https://www.govinfo.gov/content/pkg/FR-2025-05-12/html/2025-08286.htm" target="_blank" rel="noopener nofollow">withdrew both circulars along with 65 other guidance documents</a>, saying it would not rely on them while it reviews them. The withdrawal removed guidance, not the underlying Equal Credit Opportunity Act and Regulation B duty to explain adverse action. For a loan officer the takeaway is simple: a marketing agent should not be making or explaining credit decisions at all. Keep it out of that lane and the question never comes up.</p>
<h3>AI voices count as "artificial" under the TCPA</h3>
<p>In February 2024 the FCC issued a <a href="https://www.fcc.gov/node/261899" target="_blank" rel="noopener nofollow">declaratory ruling (FCC 24-17)</a> confirming that voices generated by AI are "artificial" voices under the Telephone Consumer Protection Act. An outbound call that uses an AI voice needs the same prior express consent as a prerecorded call, and telemarketing calls need prior express written consent. If an agent places outbound voice calls, treat every one as a robocall for consent purposes. An inbound-only voice assistant, where the borrower calls you, avoids the outbound-call question.</p>
<h3>State bot disclosure laws</h3>
<ul>
<li><strong>California.</strong> <a href="https://california.public.law/codes/business_and_professions_code_section_17941" target="_blank" rel="noopener nofollow">Business and Professions Code section 17941</a> (from SB 1001) makes it unlawful to use a bot to communicate with a person in California online with intent to mislead them about its artificial identity in order to influence a purchase or sale. A clear and conspicuous disclosure that it is a bot avoids liability.</li>
<li><strong>Utah.</strong> The Artificial Intelligence Policy Act, as amended in 2025, requires a business using generative AI with consumers to disclose that the consumer is talking with AI when the consumer clearly asks. People in regulated occupations must disclose prominently at the start of a "high-risk" interaction. See <a href="https://le.utah.gov/xcode/Title13/Chapter77/C13-77-S103_2025050720250507.pdf" target="_blank" rel="noopener nofollow">Utah Code 13-77-103</a>.</li>
</ul>
<p>The easy way to satisfy all of these at once: the assistant says it is an AI assistant in its first message, every time, and never claims to be a person. Other states have proposed similar rules, so ask your compliance team whether your license states add anything.</p>

<h2 id="guardrails">Guardrails every mortgage agent needs</h2>
<p>These are the controls that turn an agent from a liability into a tool you can defend in an audit. If a vendor cannot show you each one in the product, assume it is missing.</p>
<ul>
<li><strong>Human approval mode.</strong> The agent drafts messages and actions, and you approve them before anything goes out. Run in this mode first, then move to live mode only for message types you have reviewed many times.</li>
<li><strong>No rate, payment or approval language.</strong> Hard blocks, not just instructions, on rates, payment estimates, "pre-approved," "guaranteed" and similar claims. Rate and payment questions get a hand-off to you.</li>
<li><strong>AI disclosure.</strong> It identifies itself as an AI assistant at the start and never pretends to be human.</li>
<li><strong>Consent before marketing texts.</strong> Texts only to borrowers who gave consent, with the consent record (time, page, wording) stored.</li>
<li><strong>Quiet hours.</strong> No marketing texts outside 8am to 9pm in the borrower's local time, the federal window in <a href="https://www.law.cornell.edu/cfr/text/47/64.1200" target="_blank" rel="noopener nofollow">47 CFR 64.1200(c)(1)</a>. Some states set a narrower window, so confirm yours.</li>
<li><strong>Opt-out that works.</strong> STOP ends texts, an unsubscribe link ends emails, and a "please stop" typed in plain words gets the same treatment.</li>
<li><strong>License-state check.</strong> The agent does not market to borrowers in states where you are not licensed, and your NMLS ID appears in its messages.</li>
<li><strong>Escalation triggers.</strong> Complaints, disputes, mentions of a lawyer, hardship, discrimination concerns, confusion or a request for a person go straight to you, with the conversation attached.</li>
<li><strong>Audit log.</strong> Every message, action, approval and opt-out is recorded with a timestamp you can export.</li>
<li><strong>Stop rules.</strong> Follow-ups stop when a borrower books, opts out, or tells you they went elsewhere.</li>
</ul>

<h2 id="evaluation-checklist">How to evaluate an AI assistant: a checklist</h2>
<p>Use this table in vendor demos. Ask the vendor to show each item live, not describe it. For a wider market view, see our roundup of <a href="/best-ai-assistants-for-loan-officers">AI assistants for loan officers</a> and the <a href="/compare/homebot-vs-cerebro-ai">Homebot vs Cerebro comparison</a>.</p>
<table><thead><tr><th scope="col">Question</th><th scope="col">Good answer</th><th scope="col">Red flag</th></tr></thead><tbody>
<tr><th scope="row">Can I approve messages before they send?</th><td>Yes, per message type, with a live switch</td><td>Only "on" or "off" for the whole system</td></tr>
<tr><th scope="row">How does it handle "what's my rate?"</th><td>Explains it can't quote rates and offers a time with you</td><td>Gives a number or a range</td></tr>
<tr><th scope="row">Where is consent stored?</th><td>Per borrower, with time, source page and wording</td><td>"The form handles it"</td></tr>
<tr><th scope="row">What happens after STOP?</th><td>Texts end at once; you can see the opt-out in the record</td><td>Manual removal or a delay</td></tr>
<tr><th scope="row">Does it respect quiet hours by the borrower's time zone?</th><td>Yes, automatically</td><td>Uses your time zone or none</td></tr>
<tr><th scope="row">Does it check license states?</th><td>Yes, before any outreach</td><td>No state logic</td></tr>
<tr><th scope="row">Does it disclose it is AI?</th><td>First message, every time</td><td>Uses a human name with no disclosure</td></tr>
<tr><th scope="row">Does it place outbound calls?</th><td>No, or only with documented written consent</td><td>Outbound AI calls to purchased lists</td></tr>
<tr><th scope="row">Can I export the full log?</th><td>Yes, conversations and actions</td><td>Only summary dashboards</td></tr>
<tr><th scope="row">Where does borrower data go?</th><td>Clear answer on storage, access and model training</td><td>Vague answer or no data terms</td></tr>
<tr><th scope="row">Can my compliance team review the content it uses?</th><td>Yes, the knowledge base is editable and versioned</td><td>Content is a black box</td></tr>
</tbody></table>

<h2 id="rollout-plan">A step-by-step rollout plan</h2>
<ol>
<li><strong>Get your company's written position first.</strong> Ask compliance which AI tools are allowed, which states you can market in, and whether they need to approve message templates. Many companies have a short AI or vendor policy already.</li>
<li><strong>Write the "never" list.</strong> Rates, payments, approvals, fees, credits, product recommendations, legal or tax advice. Load it into the tool and test it.</li>
<li><strong>Load approved content.</strong> Your program explanations, your licensed states, your NMLS ID, your office hours and your booking calendar. Remove anything with numbers you can't stand behind.</li>
<li><strong>Turn on consent capture.</strong> Make sure every form and chat that leads to texting has clear consent wording and a link to your terms. Our <a href="/sms-opt-in">SMS opt-in page</a> shows one format.</li>
<li><strong>Run in approval mode for at least two weeks.</strong> Read every draft. Fix the knowledge base each time it is wrong or vague.</li>
<li><strong>Red-team it.</strong> Ask it for a rate. Tell it you are in a state you are not licensed in. Say you want to file a complaint. Type "stop texting me" without the word STOP. Confirm each response.</li>
<li><strong>Go live for low-risk actions only.</strong> Booking confirmations and reminders first, then follow-ups, then loan-stage updates. Keep anything new in approval mode until it has a clean record.</li>
<li><strong>Review weekly.</strong> Read a sample of conversations, every escalation and every opt-out. Keep notes. That review is your evidence of supervision.</li>
</ol>

<h2 id="talk-tracks">Talk tracks: what the agent says, and what you say</h2>
<p>Good agents are boring on purpose. These are examples of wording that keeps the conversation useful without crossing the line. Have compliance approve your versions.</p>
<blockquote>Borrower: "What rate can I get?"<br>Assistant: "I'm an AI assistant for [Loan Officer], NMLS [ID]. I can't quote rates, because they depend on your full details and the day's pricing. [Loan Officer] can walk you through options. Want me to find a time today or tomorrow?"</blockquote>
<blockquote>Borrower: "Am I approved?"<br>Assistant: "I can't make any approval decision. What I can do is get a few basics to [Loan Officer] so your first call is quick. What's your timeline for buying?"</blockquote>
<blockquote>Borrower: "This is ridiculous, I want to complain."<br>Assistant: "I'm sorry this has been frustrating. I'm sending this conversation to [Loan Officer] now so a person can help you directly."</blockquote>
<p>When the hand-off lands on your desk, open with what you already know so the borrower doesn't repeat themselves: "I saw you told my assistant you're buying in the spring and want to keep your payment comfortable. Let's start there." Our post on <a href="/blog/what-ai-lead-follow-up-should-do-before-handoff">what AI follow-up should do before the hand-off</a> covers the fields worth collecting.</p>
<h3>Referral-partner angle</h3>
<p>Realtors care about one thing in this area: that their buyer is answered quickly and politely. You can tell partners, accurately, that your assistant answers their buyers right away, books time with you and never quotes numbers, so the buyer hears pricing only from you. Do not promise partners faster closings or approvals.</p>

<h2 id="metrics">Metrics to track</h2>
<p>Measure the agent like you would measure a new assistant on your team. Track these from your own data. No tool can promise a number, and you should be wary of any vendor that does.</p>
<ul>
<li><strong>Speed to first response.</strong> Time from inquiry to the first useful reply. The reason agents exist. See <a href="/blog/speed-to-lead-for-mortgage-loan-officers">speed to lead for loan officers</a>.</li>
<li><strong>Booked appointments.</strong> How many conversations turn into a scheduled call with you, and how many show up.</li>
<li><strong>Hand-off rate.</strong> Share of conversations escalated to you. Too low may mean it is answering things it shouldn't. Too high may mean the content is thin.</li>
<li><strong>Hand-off reasons.</strong> Rate questions, complaints, out-of-state borrowers, confusion. Each pattern tells you what to fix.</li>
<li><strong>Opt-out and complaint counts.</strong> A rising opt-out rate means the cadence or content is off.</li>
<li><strong>Approval edits.</strong> In approval mode, how often you change a draft. Falling edits are your signal to trust a message type more.</li>
<li><strong>Your time saved.</strong> Rough hours per week you no longer spend on scheduling, reminders and status updates.</li>
</ul>

<h2 id="verify-before-live">What to verify before an agent touches a borrower</h2>
<ul>
<li>Your company has approved the tool in writing, including how borrower data is stored and used.</li>
<li>The AI disclosure appears in the first message on every channel.</li>
<li>Rate, payment and approval requests trigger a hand-off in testing, every time.</li>
<li>Consent wording, timestamp and source are saved for every texting borrower.</li>
<li>Quiet hours use the borrower's time zone, and you know whether any of your states are stricter.</li>
<li>STOP, unsubscribe and plain-language opt-outs all work and are logged.</li>
<li>Your NMLS ID and required license disclosures appear where your company requires them.</li>
<li>License-state rules block outreach to states you are not licensed in.</li>
<li>Escalations reach you by a channel you actually watch.</li>
<li>You can export the full conversation and action log.</li>
</ul>

<h2 id="common-mistakes">Common mistakes</h2>
<ul>
<li><strong>Going live on day one.</strong> Skipping approval mode is the fastest way to learn what the agent says when nobody is watching.</li>
<li><strong>Giving it a human name and no disclosure.</strong> It invites the exact deception that California and Utah law target.</li>
<li><strong>Loading old rate sheets or payment examples into the knowledge base.</strong> If the content has numbers, the agent will use them.</li>
<li><strong>Texting purchased or old lists.</strong> An agent sends faster than you can, so a consent gap becomes a large problem quickly.</li>
<li><strong>Outbound AI calls without written consent.</strong> After the FCC's 2024 ruling, these are artificial-voice calls under the TCPA.</li>
<li><strong>No owner for escalations.</strong> A complaint routed to an inbox nobody reads is worse than no agent.</li>
<li><strong>Promising partners or borrowers results.</strong> The agent can make you faster. It cannot guarantee approvals, closings or pricing.</li>
</ul>

<h2 id="cerebro-example">One example: how Cerebro is set up</h2>
<p>As one example of these guardrails in a product, <a href="/cerebro">Cerebro</a>, the AI assistant inside YPN USA, answers borrower questions in chat on your pages and takes borrower intake. It sends follow-up emails on a timed journey to borrowers who opted in, and texts only with consent, with quiet hours of 8am to 9pm, STOP handling, unsubscribe links, your NMLS ID line and a license-state check. It books appointments with confirmation and reminder emails and stops follow-ups once a borrower books. It sends loan-stage update emails. Its voice assistant is inbound only and places no outbound calls. It can run in live mode or wait for your approval. It never quotes or locks rates and never makes credit decisions. YPN USA is marketing technology, not a lender. You can read more about its <a href="/features/ai-lead-follow-up">AI lead follow-up features</a>, and the same evaluation checklist above applies to it as to any other tool.</p>

<h2 id="more-on-this-topic">More on this topic</h2>
<ul>
<li><a href="/blog/can-an-ai-chatbot-talk-to-mortgage-borrowers">Can an AI chatbot talk to mortgage borrowers?</a> The licensing and disclosure rules that apply to chat, in plain words.</li>
<li><a href="/blog/mortgage-ai-follow-up-without-rate-promises">Mortgage AI follow-up without rate promises</a>: how to judge text and email tools that stay away from pricing claims.</li>
<li><a href="/blog/what-ai-lead-follow-up-should-do-before-handoff">What AI follow-up should do before the hand-off</a>: the information worth collecting before a borrower reaches you.</li>
<li><a href="/blog/ai-borrower-intake-for-loan-officers">AI borrower intake for loan officers</a>: owning the first conversation without taking an application.</li>
<li><a href="/blog/mortgage-crm-vs-ai-assistant">Mortgage CRM vs AI assistant</a>: which one solves which problem, and when you need both.</li>
<li><a href="/blog/will-ai-replace-mortgage-loan-officers">Will AI replace mortgage loan officers?</a> What changes and what stays human.</li>
<li><a href="/blog/ai-lead-capture-tools-for-loan-officers">AI lead capture tools for loan officers</a>: how capture and routing fit into a busy pipeline.</li>
<li><a href="/tools/loan-officers">Free tools directory for loan officers</a>: license records, loan limits and market data you can check yourself instead of trusting an AI answer.</li>
</ul>
<p>Browse everything in the <a href="/topics/ai-lead-automation">AI lead automation topic hub</a>. How we research and update these guides is explained in our <a href="/editorial-policy">editorial policy</a>, and our license information is on the <a href="/licensing-disclosures">licensing disclosures</a> page.</p>`,
  faq: [
    {
      q: "What is the difference between an AI chatbot and an agentic AI assistant?",
      a: "A chatbot answers questions. An agentic assistant also takes actions with your tools, such as booking appointments, sending follow-ups to opted-in borrowers and updating loan stages, inside limits you set.",
    },
    {
      q: "Can an AI assistant quote mortgage rates or tell a borrower they are approved?",
      a: "It should not. Offering loan terms is loan originator work under the SAFE Act rules, and approvals are credit decisions. A well-built assistant hands rate and approval questions to the licensed loan officer.",
    },
    {
      q: "Does an AI assistant have to say it is not a human?",
      a: "California law bars using a bot online to mislead people about its artificial identity to influence a sale, and Utah requires disclosure when a consumer asks and, for regulated occupations, at the start of high-risk interactions. The simplest approach is to disclose it is an AI assistant in the first message every time.",
    },
    {
      q: "Can an AI assistant make outbound phone calls to borrowers?",
      a: "The FCC ruled in February 2024 that AI-generated voices are artificial voices under the TCPA, so outbound AI calls need prior express consent, and prior express written consent for telemarketing. Many loan officers avoid the issue by using inbound-only voice assistants.",
    },
    {
      q: "What metrics show whether an AI assistant is working?",
      a: "Track speed to first response, booked and attended appointments, hand-off rate and reasons, opt-outs and complaints, and how often you edit drafts in approval mode. Use your own data; no tool can promise a result.",
    },
    {
      q: "Should I run an AI assistant in live mode right away?",
      a: "No. Start in approval mode, review every draft for a few weeks, test it with hard questions, and move only low-risk message types such as booking reminders to live mode first.",
    },
  ],
  closingHtml: `<p><strong>Want an assistant that answers borrowers fast and leaves rates and credit to you?</strong> <a href="/check-zip">Check your ZIP code free</a>, or see <a href="/cerebro">how Cerebro follows up with borrowers</a>.</p>
<p class="text-sm">Marketing technology only &mdash; not a commitment to lend. Educational information, not legal, tax, credit or rate advice.</p>`,
};
