---
name: ypn-ymyl-audit
description: Audit ypnus.com pages or a code change against YPN USA's mortgage compliance, trust (E-E-A-T) and SEO rules. Use when asked to audit, review or check a page, guide, calculator, market report or marketing copy, and before opening a pull request that changes public copy.
---

# YMYL audit

Mortgage pages affect people's money, so errors cost more here than elsewhere. This skill reports; it does not rewrite. Compliance, licensing and pricing text is the owner's to approve.

## 1. Pick the scope

- A change: `git diff origin/main...HEAD --name-only`, then every page those files render.
- A page: its route in `src/app`. If there is none, it is probably imported content: look in `src/content/wp-import` and `src/components/wp-imported-page.tsx`.

## 2. Check the served page, not only the source

```bash
(npm run dev -- -p 3100 > /dev/null 2>&1 &); sleep 15
curl -s http://localhost:3100/<path> > page.html
```

Use `https://ypnus.com/<path>` for a page that is already live (`curl -k` on the owner's Windows PC, where antivirus intercepts HTTPS). Text missing from this HTML is missing for crawlers.

## 3. Compliance (any failure blocks the change)

| Check | Fails when |
| --- | --- |
| Identity | YPN USA is described as a lender, broker or bank, or "we" lend, approve or fund |
| Disclaimer | A calculator, rate or lead-projection page lacks "Marketing technology only — not a commitment to lend", or does not say Cerebro never quotes or locks rates or makes credit decisions |
| Rates | A rate looks current or available instead of a labelled example |
| Promises | Leads, closings, approvals, income or rankings are guaranteed |
| ZIP codes | A free account or trial is said to hold or lock a ZIP code |
| Plans | A price or plan feature differs from the live `/pricing` page |
| Fair lending | Copy targets or steers by a protected trait, or uses a ZIP code as a stand-in for one |
| Messaging | It claims texts are sent, or contact without consent (see `docs/COMPLIANCE_MESSAGING.md`) |
| Advice | It gives the reader legal or tax advice |

## 4. Trust

- Guides, market reports and comparison pages: visible byline, `reviewedBy` in the JSON-LD, links to `/editorial-policy` and `/licensing-disclosures`. `AuthorReviewerCard` supplies the first two.
- The name comes from `src/lib/author.ts`. David's own license numbers live only in `src/lib/founder-license.ts` and stay empty until he supplies verified ones: report any license number of his, or link to his license record, found anywhere else. Do not suggest adding one.
- `reviewedBy` with no evidence that a review took place is a finding. Never add it to make the check pass.
- Every statistic names its source and period, and the source says what the page says. Open it; do not rely on memory.

## 5. SEO

- One H1 in the server HTML; FAQs and internal links there too.
- Unique title of 60 characters or fewer, unique description, Open Graph tags, self-referencing canonical on `https://ypnus.com`.
- JSON-LD parses and matches the visible text.
- Indexable pages are in the sitemap; `/embed/*` is not.

```bash
npx tsx --test src/lib/seo.test.ts src/lib/seo/*.test.ts src/lib/claim-copy.test.ts src/lib/compliance/*.test.ts src/lib/compliance-messaging.test.ts
```

## 6. Report

Lead with the verdict: **pass**, **pass with notes** or **blocked**. Then one table, worst first: severity, page, the exact words found, the rule, the suggested fix. Mark wording that needs the owner's approval. List what you could not check. This is not legal review, so never say a page "is compliant"; say which checks passed.
