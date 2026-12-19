---
name: ypn-compare-page
description: Build a high-intent head-to-head comparison page for ypnus.com
argument-hint: [competitor-name-or-category]
disable-model-invocation: true
---

# YPN USA vs. $ARGUMENTS

Create or upgrade the head-to-head comparison of **YPN USA vs. $ARGUMENTS**, following `CLAUDE.md`. If no competitor was named, ask which one and stop.

## 0. Use what exists

- Pages come from data: add an entry to `COMPARE_PAGES` in `src/content/compare-pages.ts`. `src/app/compare/[slug]` and `src/components/compare/compare-page.tsx` render it. Do not create a new `page.tsx`.
- Every fact about a competitor lives in `src/content/comparison-guides.ts` with a source link and a checked date. No sourced entry for $ARGUMENTS? Research the company's own site, add one, then build the page. If nothing can be verified, stop and say so.
- Search `/compare`, `/vs` and `/ypnus-vs-*` for $ARGUMENTS first. If a page exists, upgrade it. Two pages for one competitor compete in search.

## 1. Search-intent opening

- Target "YPN USA vs $ARGUMENTS: Exclusive ZIP Leads vs Shared Leads (2026)". Titles stop at 60 characters, so shorten it when it runs over, keeping both names first.
- Say "shared leads" only if $ARGUMENTS really sells them. For a CRM, website or marketing tool, name the real difference instead.
- Self-referencing canonical on `https://ypnus.com`. Unique description of 155 characters or fewer.
- Open with a direct verdict: who each platform fits best, including when $ARGUMENTS is the better choice.

## 2. Fair, scannable table

Contrast YPN USA ($99 to $299 a month; take prices from `src/lib/pricing.ts`, never retype them) with $ARGUMENTS:

- **Territory:** one loan officer per ZIP code within YPN USA, or shared and non-exclusive.
- **Pricing:** flat monthly subscription, or per lead or per click.
- **Borrower qualification:** Cerebro around the clock, or manual follow-up. Reuse approved Cerebro sentences.
- **Calculator and leads:** co-branded client calculator, and whether leads stay with the loan officer when they change brokerage. Claim this for either side only if the site or a source already says so.

State clearly that competitor pricing and terms vary by market and tier. Never invent or estimate a competitor's price. "Not published" is a valid answer.

## 3. Interactive ROI calculator

- Embed the existing `LoPipelineCalculator` (`src/components/lo-pipeline-calculator.tsx`) with `CalculatorDisclaimer` beside it. Keep the rest of the page server-rendered.
- Show how many months of YPN USA one closed loan's commission could cover, next to paying per shared lead. The visitor enters the commission and cost per lead; label any starting number as an example.
- Never say or imply that a loan will close.

## 4. Compliance and trust

- Exact sentence on the page: "Marketing technology only — not a commitment to lend".
- Say that exclusivity applies within YPN USA: other lenders can still market in the ZIP code. Only the first payment on a paid plan locks it.
- Reviewer: David Jonathan Moore, MBA (NMLS #787257), through `AuthorReviewerCard`, which the template already renders. It claims a review, so ask David to read the page in the pull request, and do not merge until that has happened.

## 5. Links and schema

- Link to `/pricing`, `/cerebro` and two or three related comparisons, with descriptive link text. Five contextual links at most.
- `FAQPage` and `BreadcrumbList` JSON-LD rendered on the server. The FAQ markup must match the visible questions, and at least two must be specific to $ARGUMENTS.

## 6. Check and open a pull request

```bash
npx tsx --test src/content/compare-pages.test.ts src/content/comparison-guides.test.ts
npx tsc --noEmit && npm run lint && npm run build
```

Open the page at phone width, then run the `ypn-ymyl-audit` skill. In the pull request list every competitor claim with its source and date, anything that could not be verified, and the new wording that needs the owner's approval.
