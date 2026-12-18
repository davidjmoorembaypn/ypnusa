export interface BlogPost {
  slug: string;
  title: string;
  description: string;
  date: string; // ISO
  /** ISO date of the last substantial edit, when later than `date` (dateModified in the post's JSON-LD). */
  updated?: string;
  author: string;
  readingMinutes: number;
  html: string;
  /** Full <title> when it differs from the H1 (used as-is, no brand suffix added). */
  metaTitle?: string;
  /** Credentials line shown under the H1. */
  byline?: string;
  /** Pillar slug (src/lib/seo/clusters.ts) when the post's cluster is fixed by the plan, not keyword-scored. */
  cluster?: string;
  /** Visible FAQ (rendered after the body and mirrored as FAQPage JSON-LD). `html` may add links to `a`. */
  faq?: ReadonlyArray<{ q: string; a: string; html?: string }>;
  /** HTML shown after the FAQ, e.g. the closing call to action. */
  closingHtml?: string;
  /**
   * The post's FAQ is already visible inside `html` (an imported post), so it is not rendered again.
   * Mirrored as FAQPage JSON-LD only; every question and answer must appear verbatim in `html`
   * (checked by src/content/wp-import/playbook-seo.test.ts).
   */
  schemaFaq?: ReadonlyArray<{ q: string; a: string }>;
}

/** The FAQ to emit as FAQPage JSON-LD: the rendered `faq`, else the one already visible in the body. */
export function faqForSchema(post: Pick<BlogPost, "faq" | "schemaFaq">): ReadonlyArray<{ q: string; a: string }> {
  return post.faq?.length ? post.faq : (post.schemaFaq ?? []);
}

export const BLOG_POSTS: readonly BlogPost[] = [
  {
    slug: "realtor-co-marketing-playbook",
    title: "Realtor Co-Marketing Playbook for Loan Officers (2026 Guide)",
    description:
      "Build a structured, repeatable co-marketing system with 4-6 high-producing real estate agents — the playbook top-producing loan officers use instead of chasing 30 casual referral sources.",
    date: "2026-06-01",
    author: "David Jonathan Moore, MBA",
    readingMinutes: 9,
    html: `<p>If you're waiting for realtors to send you business out of the goodwill of their hearts, you're going to wait a long time.</p>

<p>The loan officers who consistently close the most units a month have one thing in common: they've built a <strong>structured, repeatable co-marketing system with a handful of growing real estate agents</strong>. Not 30 relationships you can barely maintain. Four to six partners who know exactly how you work, trust your process, and send you pre-qualified borrowers - week after week.</p>

<p>This playbook shows you how to build that system in 2026, whether you're starting from zero or trying to get more volume out of partnerships you already have.</p>

<h2>Why Most Realtor-Loan Officer Partnerships Fail</h2>

<p>Before we get into tactics, let's address the real reason most co-marketing relationships stall:</p>

<p><strong>There's no system.</strong> The realtor sends you a lead, you close it (maybe), say thank you, and then three months of silence follow before the cycle repeats. That's not a partnership - it's a one-sided favor.</p>

<p>The realtors worth building a system with - the ones closing a meaningful, growing number of deals a year - don't have time to wonder if you're going to perform. They need predictability. They need to know that when they hand you a borrower, that borrower will have an exceptional experience that reflects well on the agent.</p>

<p>The loan officers they keep coming back to are the ones who:</p>
<ul>
<li>Communicate proactively without being asked</li>
<li>Make the agent look good to their buyers</li>
<li>Bring <strong>value to the agent's business</strong>, not just their own</li>
</ul>

<p>That last point is the whole game. When you become someone who actively helps a realtor grow their pipeline - through co-branded content, joint marketing, shared open house events, or mutual referrals - the relationship shifts from transactional to deeply reciprocal.</p>

<h2>Step 1: Identify the Right Realtor Partners</h2>

<p>Not every realtor is worth pursuing - and neither is the market's very top producer. A realtor doing a handful of deals a year at entry-level prices won't generate the volume you need, but the busiest agents in your market usually already have a preferred lender (or two) they're loyal to, and little time to vet a new one. The sweet spot is the agent in between: closing a meaningful, growing number of deals, but not yet locked into an exclusive mortgage relationship. You want agents who:</p>

<ul>
<li>Close a meaningful and growing number of transactions annually</li>
<li>Work in your target price range and loan types (if you focus on FHA and first-time buyers, find agents who work that niche)</li>
<li>Are <strong>active on social media</strong> (more exposure for co-branded content)</li>
<li>Don't already have an exclusive mortgage partner locked in</li>
<li>Serve markets where you can actually lend</li>
</ul>

<p><strong>Where to find them:</strong></p>
<ul>
<li>Your local MLS statistics (most MLSs publish top agent lists)</li>
<li>Realtor.com and Zillow agent profiles (look for consistent reviews and listing volume)</li>
<li>Facebook Groups for local real estate professionals</li>
<li>Local NAR chapter events and broker open houses</li>
</ul>

<p>Target 10-15 candidates. You only need to close 4-6 to hit your referral goals.</p>

<h2>Step 2: The First Contact Framework</h2>

<p>The first outreach message is everything. Most loan officers blow it with generic "I'd love to be your preferred lender" emails that agents delete without reading.</p>

<p>Instead, lead with something specific and valuable. Two approaches that work:</p>

<p><strong>The Insight Approach:</strong></p>
<blockquote><p>"Hi [Name], I've been following your listings in [Neighborhood]. I noticed a lot of your buyers are likely FHA-eligible given the price range - I put together a one-page guide on FHA down payment assistance in [City] that I'm sharing with a few agents this month. Happy to send it over if it would be useful for your buyers."</p></blockquote>

<p><strong>The Offer Approach:</strong></p>
<blockquote><p>"Hi [Name], I help a few local agents build co-branded content for their listings - things like buyer guides, rate explainers, and neighborhood loan calculators. Wanted to see if something like that would be valuable for your business. No pitch, just genuinely trying to add value."</p></blockquote>

<p>Both of these work because they're <strong>specific, non-generic, and focused on the agent's business</strong> - not yours. You're not asking for referrals yet. You're offering something first.</p>

<h2>Step 3: Build the Co-Marketing Infrastructure</h2>

<p>Once you have a realtor interested, move fast to establish the co-marketing foundation. This is where most loan officers lose momentum - they have a good conversation and then never follow up with actual materials.</p>

<p>The minimum viable co-marketing package for a new realtor partner:</p>

<h3>Co-Branded Buyer Guide</h3>
<p>A 1-3 page PDF (or landing page) that includes both your headshots, contact info, and the local market context. Topics to cover:</p>
<ul>
<li>Current mortgage rates for the target market</li>
<li>Down payment assistance programs available in the area</li>
<li>Step-by-step buying timeline (pre-approval, offer, closing)</li>
<li>"Why work with [Agent Name] + [Your Name]" section</li>
</ul>
<p>A simple design tool like Canva works fine for putting this together quickly.</p>

<h3>Shared Social Content Calendar</h3>
<p>Commit to posting 2-4 co-branded social posts per month. These can be:</p>
<ul>
<li>"Market update" posts with rate info from you + listing stats from the agent</li>
<li>Buyer tips from both perspectives</li>
<li>Closed deal celebrations ("Congratulations to our buyers!")</li>
<li>Educational content (FHA vs. Conventional, VA loan basics, etc.)</li>
</ul>
<p>Set a monthly rhythm: first Monday of the month, you send the agent draft content for the month ahead. Takes 20 minutes and keeps the relationship warm without constant calls.</p>

<h3>Co-Branded Landing Page</h3>
<p>If you're running digital ads together, you need a shared landing page that captures both buyer and seller leads and tracks attribution. The page should have:</p>
<ul>
<li>Both names and photos prominent</li>
<li>Clear market stats</li>
<li>A simple lead capture form</li>
<li>Individual contact options for each professional</li>
</ul>

<h2>Step 4: Build the Referral Handoff System</h2>

<p>The fastest way to kill a realtor partnership is to leave them in the dark about a borrower's status. Every agent has a nightmare story about a loan officer who went silent, surprised them at the closing table, or let a deal fall through without warning.</p>

<p>Build a communication system your partners can count on:</p>

<p><strong>The 24-Hour Rule:</strong> Any time a borrower's status changes - pre-approval issued, documents received, appraisal ordered, underwriting decision - the agent hears from you within 24 hours. Not when you get around to it. Within 24 hours.</p>

<p><strong>Weekly Status Emails:</strong> For every active deal in the pipeline, send the referring agent a one-sentence status update every Friday. "John + Maria's loan is in underwriting, no issues, on track for July 15th closing." Takes 90 seconds. Builds enormous trust.</p>

<p><strong>The 'Make Them Look Good' Protocol:</strong> When you close a deal, send the borrower a brief message with the agent's name prominently featured: "Working with [Agent Name] made this process so smooth - she really advocated for you at every step." You're making the agent look like a hero to their own client. They'll send you the next one.</p>

<h2>Step 5: Measure and Optimize Monthly</h2>

<p>Most co-marketing partnerships drift because no one is tracking what's working. Set a monthly 20-minute check-in with each active partner to review:</p>

<ul>
<li><strong>Leads generated:</strong> How many borrowers did each co-marketing channel produce?</li>
<li><strong>Conversion rate:</strong> What percentage of co-branded leads are converting to pre-approvals?</li>
<li><strong>Deal outcomes:</strong> How many co-referred deals closed, fell through, or are still active?</li>
<li><strong>Content performance:</strong> Which social posts drove the most engagement or inbound inquiries?</li>
</ul>

<p>Use this data to double down on what's working and stop doing what isn't.</p>

<h2>The 90-Day Launch Plan</h2>

<p>If you're starting from zero, here's a realistic 90-day timeline to build a working co-marketing system:</p>

<p><strong>Days 1-14:</strong> Research and identify 10-15 target realtor partners. Reach out to all of them using the frameworks above. Expect 3-5 responses.</p>

<p><strong>Days 15-30:</strong> Have discovery conversations with interested agents. Build the co-marketing package (buyer guide + social content) for the 1-2 most promising relationships.</p>

<p><strong>Days 31-60:</strong> Launch co-branded content together. Execute the communication system religiously on every shared deal. Host one joint event (buyer seminar, open house networking session) if possible.</p>

<p><strong>Days 61-90:</strong> Review results. Deepen the 2-3 relationships showing the most promise. Begin recruiting 1-2 more agents to replace those who aren't engaged.</p>

<p>By day 90, you should have 2-4 active co-marketing relationships producing consistent referrals. That's your foundation.</p>

<h2>Where YPN USA Fits In</h2>

<p>Co-marketing gets a Realtor's referral to call or text you. What happens in the next sixty seconds decides whether it becomes a funded loan or a cold trail. That's the part YPN USA actually handles: the AI borrower intake agent captures and qualifies that referral the moment they reach out — day or night — and starts the nurture sequence automatically, so a referral never goes cold waiting on a callback.</p>

<p>And because your exclusive ZIP code territory and every lead it produces are yours, not your brokerage's, the relationships you build in this playbook stay your relationships even if you change companies.</p>

<p><a href="/pricing" class="btn-primary">See plans and pricing →</a></p>

<h2>Frequently Asked Questions</h2>

<p><strong>Q: How many realtor partners do I actually need?</strong><br>
A: Most high-volume loan officers work with a handful of active referral partners. Quality beats quantity every time. Four deeply invested partners will outproduce 30 casual acquaintances.</p>

<p><strong>Q: What do I offer a realtor who already has a preferred lender?</strong><br>
A: Lead with what that relationship likely lacks: consistent co-branded content, a formal communication system, and shared attribution tracking. Most realtor/lender relationships are informal. Offer structure.</p>

<p><strong>Q: How do I split leads from co-branded campaigns?</strong><br>
A: Mortgage leads (buyer leads) go to you. Seller/listing leads go to the realtor. Define this upfront in writing. Clarity prevents resentment.</p>

<p><strong>Q: What if the realtor partner sends me unqualified leads?</strong><br>
A: This is where a strong pre-qualification step pays off — an AI intake assistant that screens leads before they reach you also trains realtors, over time, to understand your target borrower profile.</p>

<p><em>David Moore is a licensed mortgage loan officer (NMLS #787257) and the founder of YPN USA, an AI-powered mortgage growth platform for loan officers.</em></p>`,
  },
  {
    slug: "how-to-get-realtor-referrals",
    title: "How to Get Realtor Referrals in 2026: A 7-Step System",
    description:
      "Struggling to build realtor relationships that actually send you deals? This 7-step system shows loan officers how to get realtor referrals consistently in 2026 — without cold calling or awkward drop-ins.",
    date: "2026-06-05",
    author: "David Jonathan Moore, MBA",
    readingMinutes: 10,
    html: `<p>If you ask most loan officers how they get business, the honest answer is: "Mostly referrals from Realtors." And if you ask them how they get those Realtors to refer them, most will shrug and say something vague about "relationship building" or "just staying in touch."</p>

<p>The problem? That strategy stopped working years ago.</p>

<p>Today's top-producing Realtors have multiple loan officers texting them every Monday morning. They get invited to coffee twice a week. They've stopped returning calls from MLOs they don't know.</p>

<p>The loan officers who break through aren't the ones who try harder. They're the ones who offer real value - systems, tools, content, and co-marketing that makes the Realtor's business better. This guide gives you the 7-step system to do exactly that.</p>

<h2>Why Realtor Referrals Are Still the Highest-ROI Lead Source in Mortgage</h2>

<p>Before we get into tactics, let's address the obvious: why focus on Realtors when there are lead-buying platforms and paid ads?</p>

<p>Simple math.</p>

<p>A single Realtor who sends you even half of their annual transactions can be worth a dozen funded loans a year - with no ad spend, no lead cost, and no competition.</p>

<p>Compare that to buying leads from a lead aggregator, where close rates are typically low single digits. Generating the same loan volume from purchased leads usually costs far more in lead fees than the relationship-building time a Realtor partnership requires.</p>

<p>The ROI math on Realtor partnerships isn't even close.</p>

<h2>Step 1: Stop Targeting the Wrong Realtors</h2>

<p>Most loan officers go after the top producers in their market. This is the wrong move.</p>

<p>Top producers already have a preferred lender - usually two or three. They're loyal, skeptical of new MLOs, and protective of their buyer pipeline.</p>

<p><strong>Your target: mid-volume Realtors who are growing but not yet locked in.</strong></p>

<p>These agents are:</p>
<ul>
<li>Growing and motivated to scale</li>
<li>Open to new lender relationships</li>
<li>Less bombarded by MLO outreach</li>
<li>Grateful for genuine business help</li>
</ul>

<p>Use your MLS access, Realtor.com, or Zillow agent profiles to identify agents in that range in your target ZIP codes. Build a list of 50.</p>

<h2>Step 2: Know Their Business Before You Contact Them</h2>

<p>The #1 mistake MLOs make in Realtor outreach: leading with "I'd love to work with you. I have great rates and fast closings."</p>

<p>Every loan officer says this. It means nothing.</p>

<p>Before reaching out to any Realtor on your list, spend 10 minutes researching them:</p>
<ul>
<li>What ZIP codes do they specialize in?</li>
<li>What types of buyers do they work with (first-time, move-up, investors)?</li>
<li>What do their listings look like - price point, days on market?</li>
<li>Do they have a team or work solo?</li>
<li>Are they active on social media? What content do they post?</li>
</ul>

<p>Now when you reach out, you can say something specific: "I saw you just had a first-time buyer client in Scottsdale - I specialize in FHA and down payment assistance programs for that area. I'd love to share a resource that could help your next buyer in that price range."</p>

<p>That's a reason to respond.</p>

<h2>Step 3: Lead With Value, Not Your Business Card</h2>

<p>The most effective first contact with a Realtor isn't a sales pitch - it's a gift.</p>

<p>What can you offer that actually helps their business?</p>

<p>High-value offers for Realtor outreach:</p>
<ul>
<li>A hyper-local mortgage market update for their ZIP code (rates, qualifying amounts, recent buyer profiles)</li>
<li>A co-branded buyer's guide they can share with open house prospects</li>
<li>A free "buyer readiness" link where they can send clients to get pre-qualified</li>
<li>A market heat map showing where purchasing activity is highest in their farm area</li>
</ul>

<p>The goal of first contact isn't to get a referral. It's to get a response. Value does that. Pitches don't.</p>

<h2>Step 4: Build the System - Not Just the Relationship</h2>

<p>Most MLOs treat Realtor relationships like friendships. They grab coffee, they text on birthdays, they drop off gift cards at the holidays.</p>

<p>That's nice. But the Realtors who send consistent referrals aren't sending them because they like you. They're sending them because you make their life easier.</p>

<p>Build a Realtor support system:</p>

<p><strong>Fast, reliable intake for their referrals.</strong> When a Realtor sends you a buyer, the worst thing that can happen is silence. An always-on AI borrower intake assistant captures and qualifies that referral the moment they reach out, so the agent never wonders whether their referral fell through the cracks.</p>

<p><strong>Automated buyer updates.</strong> Send real-time loan status updates to the Realtor throughout the transaction. No more "where are we with the loan?" texts. They see every milestone.</p>

<p><strong>Shared results.</strong> Show Realtors data: how many buyers from their referrals closed, average loan amount, average timeline. This makes them feel like a business partner, not just a referral source.</p>

<p>When you build systems that make a Realtor's business better, they stop thinking about referring you as a favor - and start thinking of it as a business decision.</p>

<h2>Step 5: Create a Co-Marketing Program They Can't Say No To</h2>

<p>The most underused tool in any loan officer's arsenal: co-marketing content.</p>

<p>Here's how it works:</p>

<p>You and a Realtor partner produce content together - a neighborhood spotlight, a buyer FAQ video, a "How to buy your first home in [City]" guide - and both of you share it to your audiences. The Realtor gets polished content without the work. You get exposure to their buyer audience.</p>

<p>Content formats that work:</p>
<ul>
<li>Short-form video (30-60 seconds) for Instagram Reels, TikTok, Facebook</li>
<li>Email newsletter: "This Month in [Neighborhood]: Market Update from [Realtor] + [Your Name]"</li>
<li>Blog posts optimized for local search (e.g., "First-Time Buyer Guide for Scottsdale")</li>
<li>Co-branded social media graphics for listing announcements</li>
</ul>

<p>The beauty of this approach: every piece of content creates another touchpoint with a potential buyer - and deepens your relationship with the Realtor at the same time.</p>

<h2>Step 6: Stay Visible Without Being Annoying</h2>

<p>Consistency is the difference between being the loan officer they call first and the one they forgot about.</p>

<p>But there's a right way and a wrong way to stay top of mind.</p>

<p><strong>Wrong way:</strong> Calling every Monday. Dropping by the office unannounced. Generic "just checking in" texts.</p>

<p><strong>Right way:</strong> Delivering consistent, useful touchpoints on a schedule:</p>
<ul>
<li>Weekly: Local rate update + 1 buyer scenario tip (text or email)</li>
<li>Monthly: Co-branded market report for their ZIP code (PDF or email)</li>
<li>Quarterly: Business planning conversation (coffee or video call)</li>
<li>Annually: Referral review + goal setting (in person)</li>
</ul>

<p>Use your own CRM to automate the weekly and monthly touches. The quarterly and annual conversations should be personal.</p>

<h2>Step 7: Track, Measure, and Optimize the Partnership</h2>

<p>Treat your Realtor relationships like a portfolio.</p>

<p>Every quarter, review:</p>
<ul>
<li>How many referrals did each Realtor send?</li>
<li>How many converted to funded loans?</li>
<li>What was the average loan amount?</li>
<li>What content or offers drove the most engagement?</li>
</ul>

<p>Rank your Realtors into tiers:</p>
<ul>
<li><strong>Tier 1 (most referrals):</strong> White-glove service, co-marketing investment, quarterly reviews</li>
<li><strong>Tier 2 (occasional referrals):</strong> Regular content, monthly check-ins, conversion optimization</li>
<li><strong>Tier 3 (no recent referrals):</strong> One last high-value outreach, then deprioritize</li>
</ul>

<p>Double down on Tier 1. Pour energy into converting Tier 2. Don't waste time on relationships that aren't moving.</p>

<h2>The One Thing Most Loan Officers Get Wrong</h2>

<p>They treat Realtor outreach as a one-time campaign instead of a continuous system.</p>

<p>You reach out once, get ignored, and move on. Or you get a referral, fund the loan, say thank you - and disappear until you need another one.</p>

<p>The MLOs who build real referral businesses think differently. They ask: How do I become so valuable to this Realtor that referring me is an obvious business decision?</p>

<p>Answer that question for 10 Realtors, and you'll never buy a lead again.</p>

<p>And once those referrals are coming in, an exclusive ZIP code territory and an AI intake agent that never misses an after-hours inquiry make sure none of that hard-won goodwill goes to waste on a slow follow-up.</p>

<p><a href="/features" class="btn-primary">See how the AI agent works →</a> &nbsp; <a href="/pricing">View plans and pricing →</a></p>`,
  },
] as const;

export function getBlogPost(slug: string): BlogPost | undefined {
  return BLOG_POSTS.find((post) => post.slug === slug);
}
