/**
 * Long-form intros for the topic pillars (Nov 2026 SEO plan, section 13: "Add a 600 to
 * 900 word intro above the guide list that answers the cluster's main question, link
 * each supporting post in context, and keep the FAQ").
 *
 * Plain, accurate copy: no invented statistics, prices or results. Every /blog link must
 * point at an indexable post (checked in topic-guides.test.ts).
 */
export interface TopicGuideSection {
  heading: string;
  html: string;
}

export const TOPIC_GUIDES: Readonly<Record<string, readonly TopicGuideSection[]>> = {
  "exclusive-mortgage-leads": [
    {
      heading: "Choose your first lead generation channel",
      html: `<ul class="list-disc space-y-2 pl-5">
<li><strong>Past clients and referral partners.</strong> Start here if you already know people who can introduce buyers. Track introductions, conversations and funded loans by partner.</li>
<li><strong>Local search.</strong> Build around one market and the questions you hear from its borrowers. Use the <a href="/tools/website-seo-check">free loan officer website check</a> to decide which pages to improve first.</li>
<li><strong>Paid leads.</strong> Set a test budget before you buy and confirm that someone can respond promptly. Compare spend and funded loans with the other channels before raising your budget.</li>
</ul>`,
    },
    {
      heading: "Exclusive vs shared leads",
      html: `<p>A <a href="/blog/what-are-mortgage-leads">mortgage lead</a> is a person who asked about a loan and agreed to be contacted. The difference between lead types is who else gets that same person. A <strong>shared lead</strong> is sold to several loan officers at once, so the borrower often hears from three or four lenders within minutes. An <strong>exclusive lead</strong> goes to one loan officer only.</p>
<p>Shared leads usually cost less per lead, but you pay in other ways: you race to call first, the borrower is tired of calls by the time you reach them, and conversations tend to start with rate shopping instead of advice. Exclusive leads cost more per lead, but you get time to have a real conversation. Neither is automatically better. What matters is your cost per closed loan, not your cost per lead. We walk through that math in <a href="/blog/exclusive-vs-shared-mortgage-leads-real-cost-math">exclusive vs shared mortgage leads: real cost math</a>.</p>`,
    },
    {
      heading: "What mortgage leads cost",
      html: `<p>Lead prices vary by source, loan type, state and how fresh the lead is, and they change often, so treat any price list as a starting point. Our guide to <a href="/blog/what-do-mortgage-leads-cost-pricing-benchmarks-by-source">what mortgage leads cost by source</a> covers the common pricing models: per lead, per live transfer, monthly subscriptions and pay-per-click advertising you run yourself.</p>
<p>To compare sources fairly, use one formula for all of them: <strong>total spend ÷ loans closed = cost per funded loan</strong>. Include your time, any software you need to work the leads, and the leads that never answer. A cheap source with a low closing rate can cost more per loan than an expensive one. <a href="/blog/mortgage-lead-channels-ranked-for-2026">Loan officer leads, ranked by source</a> has a free calculator, and our <a href="/roi">ROI calculator</a> shows how many extra loans would cover a YPN USA plan.</p>`,
    },
    {
      heading: "How to judge a mortgage leads company",
      html: `<p>Before you sign with any lead company, ask how leads are generated, whether each one is sold once or several times, how consent to contact is collected and stored, what happens to bad or duplicate leads, and whether there is a long contract. Be careful with any pricing tied to closed loans: paying a fee that depends on a loan closing can raise RESPA questions, so check with your compliance team. Our checklist on <a href="/blog/how-to-evaluate-the-best-mortgage-lead-generation-companies">how to evaluate mortgage lead generation companies</a> compares ten of them by name. Independent brokers can start with <a href="/blog/mortgage-broker-leads">how mortgage brokers get leads</a>.</p>`,
    },
    {
      heading: "Trigger, aged and live transfer leads",
      html: `<p>Three lead types come up often. <strong>Trigger leads</strong> come from credit bureaus when someone applies for a mortgage elsewhere; they are fast but competitive and come with their own rules, explained in <a href="/blog/mortgage-trigger-leads-how-they-work">how mortgage trigger leads work</a>. <strong>Aged leads</strong> are older inquiries sold at a discount; they reward a patient, compliant follow-up plan, covered in <a href="/blog/aged-mortgage-leads-roi-math-cadence-compliance">aged mortgage leads: ROI math, cadence and compliance</a>. <strong>Live transfer leads</strong> connect a borrower to you by phone in real time, at a higher price; see <a href="/blog/live-transfer-mortgage-leads-worth-the-premium">whether live transfers are worth the premium</a>.</p>
<p>Refinance leads follow the same rules with their own signals and timing. Our guide to <a href="/blog/mortgage-refinance-leads-types-signals-and-qualifying">mortgage refinance leads</a> covers the types and how to qualify them.</p>`,
    },
    {
      heading: "Owning a ZIP code",
      html: `<p>Buying leads means renting demand: when you stop paying, the flow stops. The other path is to build demand you keep, with local pages, a Google Business Profile, referral partners and fast follow-up. That's the idea behind YPN USA's exclusive ZIP codes. Each paid plan (Pro $99, Growth $199 or Exclusive $299 a month) includes one ZIP code. While you hold it, no other YPN USA loan officer can claim it, and borrower inquiries that come through YPN USA pages for that ZIP code route to you. It's exclusive within YPN USA; other lenders can still market in your area. The ZIP code locks when your first payment goes through; a 15-day free trial lets you try the tools first.</p>
<p>Cerebro, the AI assistant included with YPN USA, answers and qualifies borrowers who reach your pages, day or night, and hands the ready ones to you. To compare the two approaches side by side, read <a href="/blog/exclusive-zip-code-territories-vs-shared-mortgage-leads">exclusive ZIP code territories vs shared mortgage leads</a> or <a href="/blog/direct-to-borrower-pipeline-stop-buying-shared-leads">building a direct-to-borrower pipeline</a>. When you're ready, <a href="/claim-territory">check whether your ZIP code is open</a>; checking is free.</p>`,
    },
  ],
  "ai-lead-automation": [
    {
      heading: "Mortgage CRM or AI assistant?",
      html: `<p>A <strong>mortgage CRM</strong> is a system of record: it stores your borrowers, past clients and referral partners, tracks each loan from pre-approval to closing, and sends scheduled emails and texts. An <strong>AI assistant</strong> is a front door: it answers a new borrower in conversation, asks the questions you would ask, records the answers and hands the borrower to you. Most growing loan officers end up using both. We compare them in detail in <a href="/blog/mortgage-crm-vs-ai-assistant">mortgage CRM vs AI assistant</a>.</p>
<p>Whatever CRM you choose, ask who owns the data if you change companies, whether it tracks texting consent, how it connects to your loan origination system (LOS), and whether pricing is per seat or per lead. See how <a href="/platform/loan-officer-crm">YPN USA tracks contacts, loan stages and follow-up dates</a> for borrowers it routes to you.</p>`,
    },
    {
      heading: "Speed to lead",
      html: `<p>The first useful answer a borrower gets often decides who they work with, which is why response time matters so much. Fast does not have to mean you answer every call at 10 PM. It means someone, or something, answers right away and a licensed loan officer follows up while the borrower still remembers asking. <a href="/blog/speed-to-lead-for-mortgage-loan-officers">Speed to lead for loan officers</a> explains how to measure and improve it, and <a href="/blog/can-an-ai-chatbot-talk-to-mortgage-borrowers">adding an AI chat assistant to your site</a> covers the setup.</p>`,
    },
    {
      heading: "AI borrower intake",
      html: `<p>AI intake replaces a long web form with a short conversation: purchase or refinance, timeline, price range, area and how the borrower would like to be contacted. Done well, the borrower gets answers right away and you start the first call already knowing the basics. Read <a href="/blog/ai-borrower-intake-for-loan-officers">AI borrower intake for loan officers</a> and <a href="/blog/ai-lead-capture-tools-for-loan-officers">AI lead qualification</a> for what to ask and what to leave to you.</p>
<p>An assistant should never quote rates as offers, make credit decisions or give legal or tax advice. Every borrower should be handed to a licensed loan officer. Cerebro, YPN USA's assistant, is built on those rules; <a href="/cerebro">see what Cerebro does today</a>.</p>`,
    },
    {
      heading: "Follow-up automation",
      html: `<p>Most deals are won in follow-up, not on the first call. Automation keeps follow-up consistent: a confirmation right after an inquiry, reminders for documents, check-ins for borrowers who aren't ready yet, and rate-watch or anniversary notes for past clients. Start with <a href="/blog/crm-drip-workflows-for-mlo-follow-up">five CRM drip workflows</a> and <a href="/blog/email-follow-up-sequences-for-loan-officers-with-templates">email follow-up sequences with templates</a>. For the plumbing between tools, <a href="/blog/tech-automation-pipeline-scale">CRM webhooks and instant lead routing</a> shows how new inquiries reach the right person in seconds, and a <a href="/blog/24-7-mortgage-assistant">24/7 mortgage assistant</a> covers nights and weekends.</p>`,
    },
    {
      heading: "What to automate first",
      html: `<p>Automate the steps that are the same every time and leave judgment to people. A good order for most loan officers: first, an instant reply to every new inquiry, day or night; second, a short qualifying conversation so you know who is ready; third, reminders and status updates during the loan; fourth, long-term nurture for borrowers who aren't ready yet and for past clients. Keep a human review on anything that sounds like advice, a rate or a credit decision. Start small, check the hand-offs every week for a month, and only then add more. <a href="/blog/mlo-marketing-automation">Marketing automation for loan officers</a> and <a href="/blog/crm-drip-workflows-for-mlo-follow-up">follow-up for borrowers who aren't ready</a> show what that looks like in practice.</p>`,
    },
    {
      heading: "TCPA and RESPA compliance",
      html: `<p>Automation only scales safely when consent and disclosures are built in. Marketing texts and automated calls generally require the borrower's prior express written consent under the TCPA, and you must honor opt-outs quickly. RESPA Section 8 bars paying or accepting anything of value for referrals of settlement-service business, which matters for lead-sharing and co-marketing arrangements. Our guides to <a href="/blog/text-message-marketing-for-loan-officers">TCPA compliance and automated consent</a> and <a href="/blog/managing-regulatory-friction-staying-audit-ready-in-2026">staying audit-ready</a> cover the basics. They are educational, not legal advice; confirm your process with your compliance team or counsel.</p>
<p>When you want the assistant without building it yourself, YPN USA includes Cerebro on every plan, with paid plans from $99 a month. <a href="/pricing">Compare plans</a> or <a href="/claim-territory">check your ZIP code</a> first.</p>`,
    },
  ],
  "loan-officer-marketing": [
    {
      heading: "What a loan officer marketing strategy needs",
      html: `<p>Marketing that works for a loan officer is consistent, local and measurable. Consistent, because borrowers and referral partners remember the loan officer they keep seeing. Local, because people buy homes in a place, and the loan officer who knows that place earns trust faster. Measurable, because you should know which activities bring conversations and which only bring likes. A simple plan covers five areas: being found locally, useful content, referral partners, your past-client database, and fast follow-up on every inquiry. <a href="/blog/loan-officer-marketing-in-2026-the-complete-strategy-guide">The complete loan officer marketing strategy guide</a> walks through each one.</p>
<p>If you're starting from zero, pick one activity in each area and do it every week for three months before judging it. For a list of options that cost nothing but time, see <a href="/blog/mortgage-marketing-ideas-for-loan-officers">27 mortgage marketing ideas for loan officers</a>. New to the business with no database? Start with <a href="/blog/how-to-get-clients-as-a-new-loan-officer-no-database-no-budget">how to get clients as a new loan officer</a>.</p>`,
    },
    {
      heading: "Local content and video",
      html: `<p>The best content answers the questions borrowers already ask you: how much they need to buy in your town, how assistance programs work, what happens after pre-approval. Each answer can become a short video, a blog post and a social post. Phone video with captions is fine; clear and helpful beats polished. <a href="/blog/video-marketing-for-loan-officers-ideas-and-simple-scripts">Video marketing for loan officers</a> has simple scripts, and content repurposing shows how one answer becomes several pieces.</p>`,
    },
    {
      heading: "Social media",
      html: `<p>Social media works best as a place to be useful in public, not a place to post rates. Two to four helpful posts a week is plenty if you can keep it up. Our guides on <a href="/blog/social-media-marketing-for-loan-officers-what-actually-works-in-2026">social media marketing for loan officers</a>, <a href="/blog/how-often-should-a-loan-officer-post-on-social-media">how often to post</a> and <a href="/blog/30-social-media-post-ideas-for-loan-officers-copy-use">30 post ideas</a> give you a starting calendar, and the free <a href="/tools/social-writer">AI social post writer</a> drafts local posts you can edit. Instagram and Facebook each have their own playbook: see <a href="/blog/instagram-for-loan-officers-how-to-get-clients-not-just-likes">Instagram for loan officers</a> and <a href="/blog/facebook-marketing-for-loan-officers-the-2026-step-by-step-playbook">the Facebook playbook</a>.</p>`,
    },
    {
      heading: "Referral partners",
      html: `<p>Real estate agents, CPAs, financial planners and attorneys all have clients who need financing. The loan officers they refer to are the ones who make their clients' experience easy: quick pre-approvals, clear communication and no surprises at closing. Teach a short financing update at an agent office, offer a co-branded one-pager for a listing, or host a free homebuyer class together. Keep every arrangement RESPA-compliant: no payments or gifts for referrals, and split shared marketing costs by actual use. <a href="/blog/5-ways-loan-officers-can-pitch-value-to-top-producing-real-estate-agents">Five ways to pitch value to agents</a> and the <a href="/topics/realtor-referral-partnerships">referral partnerships guides</a> go deeper.</p>`,
    },
    {
      heading: "Email, text and your database",
      html: `<p>Your past clients and partners are the cheapest source of your next loan. A short monthly email, an annual mortgage review call and a note on each home anniversary keep you top of mind. Text messages need written consent before you send marketing, and every marketing email needs an unsubscribe link and your physical address. <a href="/blog/text-message-marketing-for-loan-officers">Text message marketing for loan officers</a> includes compliant scripts. Put your NMLS ID on every ad, post and page that promotes your services, and include the required disclosures whenever you mention rates or payment terms.</p>`,
    },
    {
      heading: "Measuring what works",
      html: `<p>Track one number per channel: conversations started, not impressions. Then compare what each channel costs in money and time against the loans it produces. Our <a href="/roi">ROI calculator</a> shows how many extra closed loans a year would cover a YPN USA plan, using your own loan size and compensation. When marketing starts producing inquiries, make sure none go unanswered: <a href="/cerebro">Cerebro</a> answers and qualifies borrowers on your site day or night and hands the ready ones to you. You can <a href="/claim-territory">check whether your ZIP code is open</a> for free.</p>`,
    },
  ],
  "loan-officer-websites": [
    {
      heading: "What your website is for",
      html: `<p>Most borrowers find a loan officer somewhere else first: a Google search, a map result, a referral from an agent, a social post. Then they look you up. Your website is where that first impression turns into a conversation or quietly ends. It doesn't need to be large. It needs to answer three questions fast: can this person help someone like me, do they work where I live, and how do I start?</p>
<p>Your profile on your company's site helps, but it is usually one page among hundreds and it stays with the company if you move. Pages you control, built around the borrowers and areas you serve, are what rank locally and what keep working for you over time.</p>`,
    },
    {
      heading: "The pages that matter",
      html: `<p>Start with a homepage that says plainly who you help ("first-time buyers and VA borrowers in Tulare County", not "your dream home awaits"), with your photo, a short bio and one clear button. Add a page for each city or ZIP code you serve with real local detail, a page for each loan program you focus on, and an about page that shows your experience and your NMLS ID.</p>
<p>Every page should end in one obvious next step. A short pre-qualification form, a booking link or a chat window all work; what fails is a page with five competing buttons or none at all. Our walkthrough of <a href="/blog/how-to-build-a-mortgage-lead-capture-page-no-designer-needed">building a mortgage lead capture page without a designer</a> covers the basics, and <a href="/blog/9-mortgage-landing-page-examples-that-convert-and-why-they-work">nine mortgage landing page examples</a> shows the patterns that keep coming up. For a single campaign or ad, use a focused landing page; the <a href="/blog/loan-officer-landing-page-checklist">loan officer landing page checklist</a> lists what to put on it.</p>`,
    },
    {
      heading: "Speed and mobile",
      html: `<p>Most borrowers will see your site on a phone, often on a slow connection. Google's Core Web Vitals give you concrete targets: the main content should load within about 2.5 seconds (Largest Contentful Paint), the page should respond to a tap within about 200 milliseconds (Interaction to Next Paint), and things shouldn't jump around while it loads (Cumulative Layout Shift under 0.1). Large uncompressed images, autoplay video and piles of plugins are the usual culprits. <a href="/blog/loan-officer-landing-page-checklist">Site speed and Core Web Vitals for loan officer websites</a> goes through the fixes.</p>`,
    },
    {
      heading: "Forms people finish",
      html: `<p>Ask for as little as you need to start the conversation: name, how to reach them, what they want to do and roughly when. You can collect the rest once you're talking. Say what happens after they submit and when they'll hear from you, then keep that promise. <a href="/blog/how-to-build-a-mortgage-lead-capture-page-no-designer-needed">Designing landing pages without code</a> and optimizing intake forms go deeper.</p>
<p>A form only works if someone answers it. Inquiries that sit until the next morning often go to whoever replied first. That is why many loan officers add a chat assistant that can answer common questions and collect details after hours; see <a href="/blog/can-an-ai-chatbot-talk-to-mortgage-borrowers">adding an AI chat assistant to a mortgage website</a>.</p>`,
    },
    {
      heading: "Disclosures and compliance",
      html: `<p>Your website is advertising, so the same rules apply as anywhere else. Show your NMLS ID and your company's name and license information, link to NMLS Consumer Access, and include an Equal Housing Opportunity statement or logo. If a page mentions a rate or payment, Regulation Z's advertising rules require the APR and other disclosures, so many loan officers simply leave rates off. If you'll text or call people who fill in a form, get clear written consent first; <a href="/blog/text-message-marketing-for-loan-officers">TCPA consent for mortgage lead forms</a> explains why. Add a privacy policy that says what you collect and how you use it. Most lenders also require compliance approval before a loan officer site goes live, so ask first.</p>`,
    },
    {
      heading: "Getting found",
      html: `<p>A good site still needs to be found. Connect it to your Google Business Profile, use the same name, address and phone everywhere, and add structured data so search engines understand who you are; <a href="/blog/the-generative-engine-optimization-geo-playbook-for-2026">schema markup for loan officers</a> shows how. Local pages with real detail are what let a single loan officer compete with national portals, as covered in <a href="/blog/hyper-local-mortgage-marketing-how-to-target-high-intent-buyers-in-specific-neighborhoods">how local landing pages outrank lead portals</a>.</p>
<p>YPN USA's <a href="/features/branded-mlo-website">branded loan officer website</a> is built on these ideas: your name and NMLS ID, local pages for your market, a compliance footer, and Cerebro answering borrowers on every page. Each paid plan also includes one ZIP code that's exclusive within YPN USA. <a href="/claim-territory">Check whether your ZIP code is open</a>; it's free.</p>`,
    },
  ],
  "local-seo-for-loan-officers": [
    {
      heading: "Why local SEO matters for loan officers",
      html: `<p>When someone searches for a mortgage lender or loan officer near them, Google shows a map with a few local profiles and a list of pages. Showing up there brings borrowers who are already looking, and it keeps working without paying for each click. Local SEO for loan officers comes down to four things: a complete Google Business Profile, a useful page for each area you serve, a fast and well-structured website, and content that answers real local questions. None of it is quick, but all of it builds on itself.</p>
<p>It also outlasts any one job. Your company profile page belongs to your employer, but a profile, pages and reviews built under your own name stay with your career. Start with the profile, add one local page a month, and check your progress in Google Search Console every few weeks.</p>`,
    },
    {
      heading: "Google Business Profile",
      html: `<p>Your Google Business Profile is the most valuable free listing you have. Fill in every field: categories, service areas, hours, photos, your NMLS ID in the description and a booking link. Post a short update every week and ask every closed borrower for a review the day after closing. <a href="/blog/how-to-optimize-your-google-business-profile-as-a-loan-officer-2026-checklist">The Google Business Profile checklist for loan officers</a> covers each field, and <a href="/blog/20-google-business-profile-post-ideas-for-loan-officers">20 post ideas</a> keeps the updates coming. The free <a href="/tools/gbp-optimizer">Google Business Profile optimizer</a> drafts a description, post ideas and next steps from what you tell it; it does not log in to or change your profile.</p>`,
    },
    {
      heading: "Local pages that rank",
      html: `<p>A page for each city or ZIP code you serve gives Google and borrowers a clear answer to "loan officer in [place]." Each page needs local details a template can't fake: neighborhoods, typical buyers, local programs and how you help. Thin pages with only the city name swapped tend to do poorly. See <a href="/blog/hyper-local-mortgage-marketing-how-to-target-high-intent-buyers-in-specific-neighborhoods">how localized mortgage pages compete with national portals</a> and hyper-local SEO silos for structure. Our own <a href="/loan-officers/visalia-ca">Visalia loan officer page</a> is an example, and the <a href="/loan-officers">loan officer markets hub</a> lists every city page.</p>`,
    },
    {
      heading: "Schema and site speed",
      html: `<p>Structured data (schema) tells search engines what a page is about: your business, your services, your FAQ. It can make your results more informative, but only when it matches what's visible on the page. <a href="/blog/the-generative-engine-optimization-geo-playbook-for-2026">Schema markup for loan officers</a> covers the types that matter. Speed matters too, especially on phones: compress images, avoid heavy scripts above the fold and keep pages simple. <a href="/blog/loan-officer-landing-page-checklist">Site speed and Core Web Vitals</a> explains what to measure, and technical SEO audits gives you a checklist.</p>`,
    },
    {
      heading: "Content that answers local questions",
      html: `<p>Local pages rank better when the rest of your site supports them. Write short articles that answer the questions people in your area actually ask: how much they need to buy in a given town, which assistance programs apply, how long a purchase usually takes. Publish a monthly market snapshot with inventory and days on market, and include the required disclosures if you mention rates or payment terms. Link each article to the matching local page so search engines see how your site fits together. <a href="/blog/how-to-create-local-homebuyer-market-snapshots-that-convert-cold-prospects">How to create local market snapshots</a> and <a href="/blog/hyper-local-mortgage-marketing-how-to-target-high-intent-buyers-in-specific-neighborhoods">hyper-local mortgage marketing</a> show the format.</p>`,
    },
    {
      heading: "Showing up in AI search answers",
      html: `<p>More people now ask AI assistants and AI search results where to find a loan officer or how a program works. Those answers draw on pages that state facts plainly, answer one question at a time, and show who wrote them and why they're qualified. Clear headings, a visible FAQ, your NMLS ID and an author bio help. <a href="/blog/the-generative-engine-optimization-geo-playbook-for-2026">The generative engine optimization (GEO) playbook</a> and <a href="/blog/the-generative-engine-optimization-geo-playbook-for-2026">local content for AI and voice search</a> go further.</p>
<p>YPN USA builds on the same ideas: each paid plan includes an exclusive ZIP code within YPN USA, local pages, and Cerebro to answer the borrowers those pages bring in. <a href="/claim-territory">Check your ZIP code</a> for free.</p>`,
    },
  ],
};
