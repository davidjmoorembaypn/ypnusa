@AGENTS.md

# YPN USA (ypnus.com): brand, compliance and SEO standards

Owner's standing rules. Two kinds of change need the owner's approval in the pull request: anything on the "must never touch" list in `docs/AUTONOMOUS_IMPROVEMENTS.md`, and any new or reworded compliance, licensing or pricing text.

## Brand and compliance

- **What YPN USA is:** a marketing technology platform (YPN Inc.) for licensed mortgage loan officers. Never call it a lender, broker or bank.
- **Disclaimer:** a page with a calculator, rates or lead projections must say "Marketing technology only — not a commitment to lend", and that Cerebro never quotes or locks rates or makes credit decisions.
- **Never promise** leads, closings, approvals, rates or search rankings.
- **ZIP codes:** only the first payment on a paid plan locks a ZIP code. A free account or trial does not hold one.
- **Byline and reviewer:** guides, market reports and comparison pages show a visible byline and carry `reviewedBy` schema for David Jonathan Moore, MBA (NMLS #787257), and link to `/editorial-policy` and `/licensing-disclosures`. Use `AuthorReviewerCard` (`src/components/seo/author-reviewer-card.tsx`), which renders both; take the name and number from `src/lib/author.ts`, never retype them.
- **Only claim a review that happened.** Do not add `reviewedBy` or a "last reviewed" date to a page David has not reviewed. Say so in the pull request instead.

## Next.js and SEO

- **Server first:** the H1, main copy, FAQs and internal links of public pages are server-rendered. Keep `"use client"` to the interactive part.
- **Metadata:** every indexable route exports `metadata` or `generateMetadata` with a unique title, description, Open Graph tags and a canonical on `https://ypnus.com`. Use `marketingMetadata()` from `src/lib/seo.ts`. Aim for titles of 50 to 60 characters; 60 is the limit. Descriptions in `PAGE_SEO` stop at 155. `/embed/*` pages are noindex on purpose.
- **Market pages:** never a page that only swaps the city name. See the `ypn-market-page` skill.
- **Speed:** `next/image` with dimensions, `next/font`, and cache rules in `headers()` in `next.config.ts`.
- **Hosting:** production is one AWS server running Apache in front of Next.js. There is **no CloudFront** or other CDN, so do not write CDN invalidations or assume an edge cache.

## Skills

| Skill | Use it when |
| --- | --- |
| `ypn-ymyl-audit` | Checking a page or a change against the compliance and SEO rules above |
| `ypn-market-page` | Adding or editing a city, metro, county or ZIP code page |
| `/ypn-compare-page <competitor>` | Building or upgrading a "YPN USA vs" page. Runs only when typed |
| `ypn-aws-preflight` | Before merging to `main` (merging deploys), and to confirm a deploy |
## GitHub PR & Sitemap Guardrails (Must Follow)
- Always follow all rules and skills in `AGENTS.md` (`ypn-ymyl-audit`, `ypn-market-page`, `ypn-aws-preflight`).
- NEVER commit or push directly to `main` (merging to `main` deploys to production). Always work on a new branch and open a Pull Request.
- Write every PR description in plain English for a non-coder, listing what changed and what needs owner approval.
- Sitemap & Redirects: Every URL in `sitemap.xml` must return a direct `200 OK` status on `https://ypnus.com` with zero redirects (matching canonical trailing slashes and HTTPS).
- Blog Internal Links: Every new blog post must link to at least 3 existing YPN USA pages (`/markets`, `/vs`, or related `/blog/` posts) and be linked from `/blog` so there are no orphan pages.

##  Act as a senior conversion copywriter and Amazon Ads strategist. Review what I already made below and audit it strictly for commercial buyer intent.

Tell me:
1. Where it reads too informational, vague, or educational instead of driving a purchase or click.
2. Which specific words, headlines, or keywords to remove or replace with high-intent buyer phrases.
3. Exact rewritten versions of my headline, hook, and CTA ready to paste back in.
4. Any missing trust signals, pricing/offer clarity, or Amazon policy risks.


## Amazon Books & Copywriting Rules
- **Author Name Standard:** Always use one consistent author name across all book metadata and copy (`David Jonathan Moore, MBA`).
- **Copywriting Tone:** Write for commercial buyer intent. Ban weak/dated words (`techniques`, `secrets`, `gurus`, `mastering`). Use outcome-driven phrases (`close more deals`, `copy-paste`, `ready to use today`).
- **Positioning Guardrails:** Restrict AI framing strictly to the newer titles. Position 2015/2017 titles around evergreen lead-gen and networking. Emphasize Fair Housing compliance and 30-day implementation workflows over prompt counts.
- **Reference File:** Before editing book listings, ASIN metadata, or Amazon Ads campaigns, read `docs/amazon-books-audit.md`.

# Amazon Book Catalog, Copywriting Rules & Ads Reference

## 1. Catalog & ASINs
*Standardize author name across all 6 ASINs to consolidate search equity and "customers also bought" clustering.*

1. **The AI Real Estate Advantage (Paperback)** — `B0HW77PL85` *(Note: Formerly "The AI Mortgage Lender")*
2. **The AI Real Estate Advantage (Hardcover)** — `B0HW2XTCMG`
3. **AI-Powered Real Estate (Kindle)** — `B0HPY5DNFX`
4. **9 Proven Online Lead Sources for Real Estate Agents and Loan Officers (Kindle, 2017)** — `B074CR6WLL` *(Formerly "Top 9 Secret Online Real Estate Leads")*
5. **How to Generate Real Estate Leads in a Low-Inventory Market (Kindle, 2017)** — `B072QDMNY2` *(Differentiated from B074CR6WLL to prevent duplicate flags)*
6. **Insider Lead-Generation Networking Strategies for Real Estate Agents and Loan Officers (Kindle, 2015)** — `B018NZK5OY` *(Formerly "Real Estate Agent Business Networking Secrets")*

---

## 2. Copywriting & Positioning Guidelines

### Vocabulary Replacements
* **Remove:** `Techniques` -> **Use:** `Scripts`, `Playbook`, `System`
* **Remove:** `Secrets` / `Secret` -> **Use:** `Proven`, `High-Converting`, `Exclusive`
* **Remove:** `Gurus` -> **Use:** `Top Producers`, `Competing Agents`
* **Remove:** `Mastering` -> **Use:** `Close More Deals With`, `Win More Listings Using`
* **Remove:** `Inside one loan officer's experience` -> **Use:** `The System Top Producers Use To...`
* **High-Intent Phrases:** `close more deals`, `convert leads faster`, `AI scripts that sell`, `done-for-you`, `copy-paste`, `ready to use today`, `before your competitor does`.

### Category & Market Guardrails
* **Format Positioning:** Position Paperback/Hardcover (`B0HW77PL85`, `B0HW2XTCMG`) as a "desk reference" for branch managers/offices. Position Kindle titles as fast-action tactical guides.
* **Publication Year Alignment:** Do not use AI framing on the 2015/2017 titles (creates credibility mismatch). Keep AI strictly on the newer releases.
* **Differentiators vs. Free Prompts:** Always emphasize **organization**, **Fair Housing/compliance guardrails**, and the **30-day implementation plan + CRM workflows** over raw prompt counts.
* **Trust Signals:** Include author credentials (years in mortgage/real estate, agents coached) alongside `MBA`, and surface bonus stacks in front-facing bullets/titles rather than burying them on the back cover.

---

## 3. Approved Listing Copy

### 1 & 2. The AI Real Estate Advantage (`B0HW77PL85` / `B0HW2XTCMG`)
* **Subtitle:** 14 AI Scripts, Prompts & Workflows to Capture, Follow Up, and Convert More Real Estate and Mortgage Leads
* **Hook/Description:** Every slow response is a deal your competitor just closed. This book hands real estate agents and mortgage loan officers 14 ready-to-use AI scripts, prompts, and follow-up workflows that turn cold inquiries into booked appointments — starting the same day you open it. Includes a 30-day step-by-step rollout plan, copy-paste AI prompts (no tech skills required), sample CRM workflows, and a bonus mortgage loan officer playbook.
* **CTA:** Buy now and start converting your next inquiry before it goes cold.
* **Bullets:**
  * CLOSE MORE DEALS, FASTER — 14 field-tested AI scripts and workflows built to speed up lead response and increase conversion for real estate and mortgage professionals
  * COPY-PASTE AI PROMPTS INCLUDED — Skip the trial and error; use done-for-you prompts to write listings, scripts, and follow-ups in minutes
  * BUILT FOR AGENTS AND LOAN OFFICERS — Mapped directly to the real estate and mortgage client pipeline
  * 30-DAY IMPLEMENTATION PLAN — A day-by-day rollout so you're using AI in your business this month, not someday
  * BONUS MORTGAGE PLAYBOOK — Extra lead-conversion framework included at no additional cost

### 3. AI-Powered Real Estate (`B0HPY5DNFX`)
* **Subtitle:** The AI Tools Top Agents and Investors Use to Buy, Sell, and Close Faster
* **Hook/Description:** Stop losing deals to the agent who responded first. This guide gives real estate professionals and investors the exact AI tools and prompts top performers already use to move faster at every stage of a transaction — no technical background required.
* **CTA:** Download now and start closing with AI today.
* **Bullets:**
  * CLOSE DEALS FASTER WITH AI — Practical tools and prompts for buying, selling, and investing — not theory
  * NO TECH BACKGROUND NEEDED — Step-by-step instructions anyone can follow and apply immediately
  * FOR AGENTS, INVESTORS, AND LOAN OFFICERS — Covers the full transaction lifecycle, from lead to close
  * SPOT OPPORTUNITIES BEFORE COMPETITORS DO — AI-powered workflows for deal analysis and market research
  * READY TO USE TODAY — Actionable prompts and workflows you can apply the same day you read them

### 4. 9 Proven Online Lead Sources (`B074CR6WLL`)
* **Title:** 9 Proven Online Lead Sources for Real Estate Agents and Loan Officers
* **Hook/Description:** Most agents are fishing in the same crowded lead pools — and paying too much for too little. This guide reveals 9 proven online lead sources real estate agents and loan officers can start using today to generate more qualified inquiries without increasing ad spend.
* **CTA:** Get instant access and start generating leads this week.
* **Bullets:**
  * 9 PROVEN LEAD SOURCES — Specific, actionable online channels to generate real estate and mortgage leads
  * LOW-COST LEAD GENERATION — Reduce dependence on expensive paid lead platforms
  * SETUP STEPS INCLUDED — Clear instructions for each lead source, not just a list of ideas
  * BUILT FOR AGENTS AND LOAN OFFICERS — Applies directly to both real estate and mortgage pipelines
  * START THIS WEEK — Designed for fast implementation, not long-term study

### 5. How to Generate Real Estate Leads in a Low-Inventory Market (`B072QDMNY2`)
* **Title:** How to Generate Real Estate Leads in a Low-Inventory Market: Agent Guide
* **Hook/Description:** When inventory is tight, the agents who win are the ones generating their own leads — not waiting on the MLS. This guide shows real estate agents how to find and convert online leads even when listings are scarce, using lead sources most competing agents overlook.
* **CTA:** Get the strategies built specifically for low-inventory markets and start generating leads your competitors are missing.
* **Bullets:**
  * BUILT FOR LOW-INVENTORY MARKETS — Lead strategies designed specifically for tight housing markets
  * FIND LEADS COMPETITORS MISS — Online sources that aren't flooded with agent competition
  * ACTIONABLE, NOT THEORETICAL — Clear steps you can apply to your business this week
  * FOR REAL ESTATE AGENTS AT ANY EXPERIENCE LEVEL — No prior lead-gen experience required
  * WRITTEN BY A PRACTICING MBA AND REAL ESTATE PROFESSIONAL — Strategies grounded in real transaction experience

### 6. Insider Lead-Generation Networking Strategies (`B018NZK5OY`)
* **Title:** Insider Lead-Generation Networking Strategies for Real Estate Agents and Loan Officers
* **Hook/Description:** The best leads rarely come from ads — they come from the referral network your competitors haven't built yet. This book reveals the insider networking strategies used to generate a consistent stream of real estate referrals, broken down into tactics any agent or loan officer can apply immediately.
* **CTA:** Buy now and start building a referral pipeline that generates leads on its own.
* **Bullets:**
  * INSIDER NETWORKING TACTICS — Real strategies used to generate consistent real estate and mortgage referrals
  * BUILD A REFERRAL-BASED LEAD PIPELINE — Reduce reliance on paid leads by generating your own
  * FOR AGENTS AND LOAN OFFICERS — Tactics apply directly to both sides of the real estate transaction
  * PROVEN IN THE FIELD — Based on direct mortgage and real estate industry experience, not theory
  * REPEATABLE SYSTEM — Learn a process you can run continuously, not a one-time tactic

---

## 4. Amazon Sponsored Products Structure

### Ad Hooks & Visual Concepts
* **Hooks:**
  1. *"The AI prompts are free. The system that makes them convert isn't."*
  2. *"Built for loan officers, not just realtors."*
  3. *"Where AI actually helps in real estate — and where it doesn't."*
* **Creative Studio Concepts:**
  1. **Desk Reference:** Hardcover book on a desk beside a laptop/CRM screen (targets branch managers/office buyers).
  2. **Compliance-Safe AI:** Split visual comparing a messy raw ChatGPT prompt vs. a clean Fair Housing-safe workflow checklist.

### Campaign Structure & Keywords
* **Campaign 1: AI Real Estate Advantage (`B0HW77PL85`, `B0HW2XTCMG`)**
  * *Ad Group 1 (Agent Intent):* `ai scripts for real estate agents`, `ai for real estate lead generation`, `real estate agent crm workflow`
  * *Ad Group 2 (Loan Officer Intent):* `ai prompts for loan officers`, `mortgage lead follow up system`
* **Campaign 2: AI-Powered Real Estate (`B0HPY5DNFX`)**
  * *Single Ad Group:* `ai tools for real estate investing`, `ai real estate deal analysis`, `how to use ai to buy real estate`
* **Campaign 3: Lead Generation Cluster (`B074CR6WLL`, `B072QDMNY2`)**
  * *Ad Group 1 (`B074CR6WLL`):* `online real estate lead generation`, `low cost real estate leads`, `real estate agent lead sources`
  * *Ad Group 2 (`B072QDMNY2`):* `real estate leads low inventory market`, `how to find leads as a realtor`
* **Campaign 4: Insider Networking (`B018NZK5OY`)**
  * *Single Ad Group:* `real estate agent networking strategies`, `loan officer referral partners`, `real estate agent referral pipeline`
* **Shared Negative Keywords (All Campaigns):**
  * `free ai prompts`, `chatgpt prompts free`, `free real estate leads`, `zillow leads`, `crm software`, `real estate ai tool`, `underwriting software`, `deal screening platform`, `real estate license course`, `mortgage broker license`, `real estate exam prep`, `first time home buyer`, `how to buy a house`, `mortgage calculator`, `networking events near me`

