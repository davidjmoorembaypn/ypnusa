# Linkable assets audit

Checked December 26, 2026 by loading every page in the live sitemap (571 pages), plus reading the code. "Fixed" means changed on branch `feat/linkable-assets`; none of it is live until that is merged.

## Site-wide result

| Check | Live result |
| --- | --- |
| Pages that load (200) | 571 of 571 |
| Self-referencing canonical | 571 of 571 |
| Open Graph title and image | 571 of 571 |
| JSON-LD present and readable | 571 of 571 |
| One H1 | 571 of 571 |
| Titles over 60 characters | 0 |
| Pages no other page links to | 0 |
| Share links | None on any page before this. Added to the posts, guides, data pages, tools directory, embed page and ZIP code checker |
| Bare "ZIP" in visible text | 218 pages, mostly one button that said "Check ZIP Availability". Fixed in the shared buttons, posts and FAQs |

## The pages

Canonical, Open Graph tags and JSON-LD were already in place on every row, so the columns show only what differs.

| Page | Why a mortgage or real estate site would link to it | What was missing | Now |
| --- | --- | --- | --- |
| `/research/mortgage-denial-rates` (built in PR #505) | 100 metro areas, 2025 against 2024, with a CSV. A reporter or trainer can quote it | Embed, share links, feed entry | Fixed |
| `/research/central-valley-housing-monitor` (new) | One monthly table of permits and unemployment for eight counties. Local reporters look these up by hand | Did not exist | Built |
| `/tools/loan-officers` (rebuilt) | One list of official lookups that loan officers use every week | Was four links on a dark page, with no list schema, embed or share links | Rebuilt |
| `/research` and 8 county pages | County home loan counts, loan types and average loan | Hub and 6 counties stopped at 2024. No share links | 2025 data added to all 8, share links added |
| `/embed` | Free widgets for a loan officer's or Realtor's site | Dark page, no list schema, no share links, 3 widgets | Light page, list schema, 6 widgets |
| `/embed/calculator` (loan comparison and payment calculator) | A calculator a site can carry with its own name and NMLS number | Nothing. It already compares three loan options and had copy-paste code | No change |
| `/mortgage-payment-calculator` | A plain payment calculator | Public embed is offered on `/embed`, not here | No change: homeowner page |
| `/check-zip` | Free availability check | Share links. No embed on purpose: it is our sign-up step | Share links added |
| 8 pillar guides | Sourced, long, with FAQ and video | Share links, and links to the data pages and tools | Both added |
| `/reports/quarterly-mortgage-demand` | ZIP code demand estimates with a method | More inbound links | Already linked from 129 pages |
| `/markets/metro` and metro pages | Loan mix by metro | Nothing | No change |
| `/investors` | Company deck and progress | Linked only from the footer, and has no page-specific schema | Left alone: PR #512 is changing it, and it is not a page loan officers need |
| `/feed.xml` | Lets sites and readers follow new work | Listed posts only | Data pages and tools added |

## Internal links to the money pages

Counts are pages that link from their main content, menus and footers left out.

| Target | Pages linking to it before |
| --- | --- |
| `/pricing` | 376 |
| `/check-zip` | 167 |
| Compliance guide | 26 |
| Exclusive ZIP code guide | 23 |
| Probate guide | 21 |
| DSCR and bank statement guide | 19 |
| Agentic AI guide | 17 |
| Asset depletion guide | 17 |
| HMDA guide | 14 |
| Hard money guide | 14 |

All eight guides, and every blog post, already link to `/pricing` or `/check-zip` in the text. No money page is orphaned.

Weakest before this change:

- `/tools/loan-officers` was in the top menu, but only 4 pages linked to it from their content. It is now in the "More in" block on the loan officer pages and in five of the guides.
- `/research/mortgage-denial-rates` and the new housing monitor are in the footer, the "More in" block, the research hub and at least two guides each.
- Four legal and media pages have one content link, which is normal.
- 21 state loan limit pages, `/loan-officers/san-luis-obispo-ca`, two book pages and four older articles (`/2026-mortgage-rate-forecast-mlo-strategies`, `/best-ai-mortgage-marketing-2026`, `/local-seo-strategies-for-mortgage-leads-in-2026`, `/ypnus-vs-real-geeks`) have three content links each. They are reachable and none needs a push.

Homeowner pages are kept from linking to loan officer pages on purpose, so they were not given new links.

## The three assets chosen

| Candidate | Effort | Link potential | Decision |
| --- | --- | --- | --- |
| Monthly Central Valley housing data page | Medium | High for local news, colleges and associations | Built |
| Denial rates by metro, with a lookup widget | Low, because the page exists in PR #505 | High for trade press. Several already write about denial rates | Built the widget, share links and feed entry on top of that page |
| Free tools directory for loan officers | Low | Medium to high for resource pages, schools and associations | Rebuilt from a thin page |
| Embeddable calculator widget | None | Visitors only. Widget links are `nofollow` | Already existed |
| Interactive ZIP code availability map | High | Low. Outside sites have little reason to link to our availability | Not built. The checker exists |
| Original survey | High | High | Not possible yet: it needs real answers from loan officers. Never invent them |

## Data sources

- Building permits: U.S. Census Bureau, Building Permits Survey monthly county files, https://www2.census.gov/econ/bps/County/
- Unemployment: Bureau of Labor Statistics, Local Area Unemployment Statistics, not seasonally adjusted, https://www.bls.gov/lau/
- Home loans: CFPB and FFIEC HMDA Data Browser, https://ffiec.cfpb.gov/data-browser/

`scripts/build-central-valley-monitor.mjs` downloads all three and stops if any county or month is missing. After a merge, a weekly GitHub job writes new months to the `site-data` branch and the page reads it once a day. It never pushes to `main`. If the repository becomes private, the page can no longer read that branch and falls back to the copy in the last release.
