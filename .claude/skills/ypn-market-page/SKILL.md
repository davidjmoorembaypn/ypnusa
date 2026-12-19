---
name: ypn-market-page
description: Add or edit a ypnus.com city, metro, county or ZIP code page (/markets, /loan-officers, /territories) using real local data, without thin or duplicate pages. Use when asked to create a market, city, territory or local SEO page, or to expand to new areas.
---

# Market pages

These pages are built from data files, not written one route at a time. Add an entry to the right content file and let the existing route render it. Do not create a new `page.tsx` for one city.

## 1. Choose the right place

| Page | Route | Content |
| --- | --- | --- |
| California city, for loan officers | `/loan-officers/[market]` | `src/content/california-city-markets.ts` |
| Other loan officer market | `/loan-officers/[market]` | `src/content/mlo-markets.ts`, `src/content/hot-markets.ts` |
| Metro report | `/markets/metro/[slug]` | `src/content/metro-markets.ts`, `metro-markets-data.ts` |
| Territory city and nearby areas | `/territories/[state]/[city]/[spoke]` | `src/content/territories/` |

Read the comment at the top of the content file first. It holds that file's rules.

## 2. Make sure the page should exist

- **No second page for one city.** Two pages for one place compete in search. Search all the files above for the city name, including `/territories/ca`, before adding it.
- **No data, no page.** If the Census and loan data do not cover the place, stop and say so. A swapped city name on shared copy is not a page.

## 3. Use real figures

- ZIP codes, population, home values and income: `src/lib/geo/zip-geo`, `src/lib/zip-market`, `src/lib/zip-demand` (Census).
- Loan counts: `src/content/market-report.ts` and `metro-markets-data.ts` (federal HMDA loan data).
- Never type a figure from memory or estimate one. Derive it in code so the tests can check it.
- Say what a figure is: county loan figures are for the county, and Census home values are survey medians, not sale prices.

## 4. Write the copy

- Regional context and FAQs that are true of this place only. An FAQ that would fit any city does not count.
- No two pages may share more than 30% of their five-word runs. Tests enforce this.
- No rates, lead counts, ranking promises or new claims about Cerebro. Reuse the approved Cerebro sentences already in the file.
- Title of 60 characters or fewer, unique description, links to related markets and to the hub page.
- The brand, disclaimer and byline rules in `CLAUDE.md` apply.

## 5. Check

```bash
npx tsx --test src/content/*market*.test.ts src/content/metro-realtor-comarketing.test.ts
npx tsc --noEmit && npm run lint && npm run build
```

If a duplication or data test fails, fix the page. Do not raise the limit or edit the test. Then open the page locally and read it as a loan officer in that city would. Finish with the `ypn-ymyl-audit` skill.

## 6. Pull request

List the new URLs, the source and period of the data, and any place you left out and why. New URLs are sent to search engines automatically after deploy (IndexNow).
