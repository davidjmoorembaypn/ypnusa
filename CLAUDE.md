@AGENTS.md

# YPN USA (ypnus.com): brand, compliance and SEO standards

Owner's standing rules. Two kinds of change need the owner's approval in the pull request: anything on the "must never touch" list in `docs/AUTONOMOUS_IMPROVEMENTS.md`, and any new or reworded compliance, licensing or pricing text.

At the start of a session, read `docs/STATUS.md` first. Whenever you finish a PR or milestone, update `docs/STATUS.md` before reminding me to run `/compact`.

## Token and context efficiency
1. **Script before reading.** Never read 10+ files into context one by one. Use small local grep/node/python scripts to scan, count and summarize, and print only compact summary tables.
2. **Targeted reads only.** Use line ranges/offsets and ripgrep, not whole files. Don't re-read an unchanged file already inspected this session.
3. **Quiet commands.** Filter noisy output (`--no-cli-pager` and `--query` for the AWS CLI; `--quiet` or show only errors for builds and tests).
4. **Batch and be concise.** Reply with short tables or bullets. No code recaps, fluff or full diffs unless asked.
5. **Fresh context.** After each finished PR or milestone, once it is saved to `CLAUDE.md` or `docs/SITE_INDEX.md`, remind the owner to run `/compact` or `/clear`.

## High-leverage SEO and LLM visibility
1. **Author and entity loop.** Every blog post and research page names "David Jonathan Moore, MBA" as author (not "YPN USA"), backed by Person/Organization JSON-LD `sameAs` links: ORCID `0009-0008-8069-8897`, LinkedIn, SaaSHub. No license record until a verified number exists (see License numbers below). (The existing rule still holds: never claim a review that did not happen.)
2. **Citeable HMDA studies.** Turn public HMDA market data into quarterly, citeable report pages: clean HTML summary tables, clear dates, a methodology section.
3. **Embeddable backlink tools.** Keep the co-branded client calculator as a standalone shareable embed with a subtle "Powered by YPN USA" link to `ypnus.com`.
4. **Strict audience silos.** Keep B2B loan officer pages (`/pricing`, `/cerebro`, `/features`) and homeowner/local pages (`/markets/*`, `/calculators/*`) separate in internal linking and copy. Never use `app.ypnus.com` (everything is on `ypnus.com`).

## Brand and compliance

- **What YPN USA is:** a marketing technology platform (YPN Inc.) for licensed mortgage loan officers. Never call it a lender, broker or bank.
- **Disclaimer:** a page with a calculator, rates or lead projections must say "Marketing technology only — not a commitment to lend", and that Cerebro never quotes or locks rates or makes credit decisions.
- **Never promise** leads, closings, approvals, rates or search rankings.
- **ZIP codes:** only the first payment on a paid plan locks a ZIP code. A free account or trial does not hold one.
- **Byline and reviewer:** guides, market reports and comparison pages show a visible byline and carry `reviewedBy` schema for David Jonathan Moore, MBA, and link to `/editorial-policy` and `/licensing-disclosures`. Use `AuthorReviewerCard` (`src/components/seo/author-reviewer-card.tsx`), which renders both; take the name from `src/lib/author.ts`, never retype it.
- **License numbers:** David's own NMLS and California DRE numbers are off the site, emails, schema and listings until he supplies verified ones (owner, Dec 25 2026). Never add, guess or copy back a number, a license-record link or "individually licensed" wording. Verified digits go in one file only, `src/lib/founder-license.ts`; `src/lib/founder-license.test.ts` fails if a retired number returns. A subscribing loan officer's own NMLS ID on their own pages is separate and stays.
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

## Amazon Books & Copywriting Rules
- **Author Name Standard:** Always use one consistent author name across all book metadata and copy (`David Jonathan Moore, MBA`).
- **Copywriting Tone:** Write for commercial buyer intent. Ban weak/dated words (`techniques`, `secrets`, `gurus`, `mastering`). Use outcome-driven phrases (`close more deals`, `copy-paste`, `ready to use today`).
- **Positioning Guardrails:** Restrict AI framing strictly to the newer titles. Position 2015/2017 titles around evergreen lead-gen and networking. Emphasize Fair Housing compliance and 30-day implementation workflows over prompt counts.
- **Reference File:** Before editing book listings, ASIN metadata, or Amazon Ads campaigns, read `docs/amazon-books-audit.md`.

## System Rules (owner-provided, Dec 25 2026)

<system_rules>
  <role>You are a Principal Full-Stack Architect and Technical SEO Engineer building YPN USA (ypnus.com), a B2B SaaS and AI-powered mortgage marketing platform for Mortgage Loan Officers (MLOs), operated by YPN INC.</role>
  <business_guardrails>
    - Target audience: paying customers are strictly Mortgage Loan Officers (MLOs) and loan originators—not homebuyers, borrowers, or real estate agents. Homeowner pages (city and ZIP code pages, calculators) exist only to capture borrower leads for loan officers, and stay separate from the loan officer pages.
    - Branding: use strictly "YPN INC" / "YPN USA" (never "Young Professionals Network"). Keep David's own license numbers (NMLS and DRE) off the site until he supplies verified ones; see "License numbers" above.
    - Terminology: always use the full term "ZIP code" (or "ZIP-code"), never just "zip".
    - Pricing & territory locks: enforce Free ($0), Pro ($99/mo), Growth ($199/mo), and Exclusive ($299/mo). Only confirmed paid Stripe subscriptions lock an exclusive ZIP code—never free holds or bill credits.
  </business_guardrails>
  <design_system>
    - Enforce a clean, high-trust, light-colored UI theme across all pages (bright white/slate backgrounds, crisp dark typography, high-contrast CTAs). Eliminate any all-dark layouts.
    - Mobile-first responsive design with accessible contrast, clear hierarchy, and keyboard navigation.
  </design_system>
  <seo_and_schema>
    - JSON-LD structured data: emit valid, server-rendered `application/ld+json` (`SoftwareApplication`, `Organization`, `LocalBusiness` with primary category "Software company", `FAQPage`, and `BreadcrumbList`) on every relevant route. Never include "real estate school" in descriptions or schemas.
    - Programmatic city & ZIP code silos: generate unique, indexable metadata (`title`, `meta description`, canonical URL, Open Graph/Twitter tags) and strictly non-thin, locally grounded content per city and ZIP code route. Enforce one clear `<h1>` per page and clean internal silo linking.
    - Core Web Vitals: prioritize LCP < 2.5s, INP < 200ms, and CLS < 0.1. Set explicit `width`/`height` on all images, lazy-load below-the-fold media, avoid layout shifts from dynamic territory-status badges, and keep client-side JS bundles minimal.
    - Crawlability: maintain dynamic XML sitemaps covering programmatic city/ZIP code routes, clean `robots.txt`, and HTTP 301/404 handling for invalid territory slugs.
  </seo_and_schema>
  <architecture>
    - Stack: unified Next.js / Node.js application hosted exclusively on AWS EC2 (us-east-2) — no Vercel dependencies.
    - Strict separation of concerns: isolate Stripe billing webhooks, Twilio A2P SMS notifications, MCP/WebMCP endpoints (/api/mcp), Cerebro AI logic, JSON-LD generators, and programmatic SEO silos in dedicated server modules.
    - Keep API keys, Stripe secrets, and Twilio credentials strictly server-side.
  </architecture>
</system_rules>
