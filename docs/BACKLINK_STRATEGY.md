# Backlink strategy for ypnus.com

ypnus.com earns links from assets that already exist on the site (data pages and free tools) and from a ranked queue of places where competitors are listed and YPN USA is not. Tooling in this repo builds the lists and drafts; a person reviews and sends everything. The daily run is described in `docs/LINK_ENGINE.md`.

Baseline measured 2026-12-06. Rules for outreach and directory listings are in `docs/BACKLINK_OUTREACH_DRAFTS.md` and apply to everything here: no paid or traded links, the same name, address and phone everywhere, only claims the product supports, founder disclosed, one email and at most one follow-up.

## Where the site stands

| Measure | ypnus.com | Note |
| --- | --- | --- |
| Domain Rating (Ahrefs free checker) | 3.4 | Competitors: Homebot 75, Real Geeks 72, Surefire 69, leadPops 64, BNTouch 57, Jungo 53, Mortgage Coach 47, loanofficer.ai 45, Shape 43, Empower LO 39 |
| Live inbound links (backlink index) | 103 from 88 sites | `ops/backlinks/snapshots/backlinks-2026-12-06.json` |
| Sites that are real listings | 3 | saashub.com (2 alternatives pages), realtorlookup.org, tellows.com |
| Sites that advertise paid links, gambling or pills | 79 | Anchor text such as "Buy Backlinks Online Cheap". YPN USA did not buy them |
| Sites linking to 3 or more of 10 competitors, not to ypnus.com | 102 | 46 worth acting on, 56 scraper or off-topic sites |

The gap is authority, not on-page work: the site's titles, descriptions, canonicals, schema and internal links are clean (`AUDIT-2026-12-05.md`).

## The six sources of links

| # | Source | What earns the link | Scale | Tooling |
| --- | --- | --- | --- | --- |
| 1 | Embeddable widgets | Not a ranking source. The credit line under each widget is `nofollow`, because Google lists widget links spread across many sites as link spam. It can still bring visitors | Visitors only; do not count toward the link goal | `src/lib/embed-branding.ts` |
| 2 | Data pages | 8 county HMDA pages and the hub at `/research`, `/reports/quarterly-mortgage-demand`, and `/research/mortgage-denial-rates` (100 metro areas, 2025 vs 2024). Each has a "Cite this page" box with a paste-ready credit line | One pitch per county, refreshed when new HMDA data is published | `npm run backlinks -- pitches` |
| 3 | Profiles and directories | Free company, product and founder profiles where competitors are already listed | 22 in the current queue | `npm run backlinks -- prospects` |
| 4 | Mortgage and CRM sites | A free tool suggested for a resources page, or a guest article | 10 in the current queue | Templates 1 and 2 in `BACKLINK_OUTREACH_DRAFTS.md` |
| 5 | Industry press | An expert quote or a data story for HousingWire, Inman, National Mortgage Professional, Chrisman Commentary | 6 in the current queue | Template 3 |
| 6 | The book | Author pages (Amazon Author Central, Goodreads), podcast and webinar guest spots, and the reader tools list at `/book` | Ongoing | Printed links: `src/content/book-links.json` |

Integration directories (Zapier and similar, 4 in the queue) become a seventh source once a public integration exists. Until then they are parked.

## Commands

All four read and write files under `ops/backlinks/`. None submits a form or sends an email.

```bash
npm run backlinks -- disavow
```

```bash
npm run backlinks -- prospects
```

```bash
npm run backlinks -- pitches
```

```bash
npm run backlinks -- check
```

| Command | Reads | Writes |
| --- | --- | --- |
| `disavow` | Newest `snapshots/backlinks-<date>.json`, `keep.txt` | `disavow.txt` |
| `prospects` | Newest `snapshots/link-gap-<date>.json`, `rules.json` | `prospects.csv` (keeps the status, date, live_url and notes you filled in) |
| `pitches` | `src/content/market-report.ts` | `pitches/<county>.md`, one draft email per county with that county's own numbers |
| `check` | `placements.csv` | Console report: for each page, whether the link to ypnus.com is still there and whether it is followed |

## Files

| File | Edited by | Purpose |
| --- | --- | --- |
| `snapshots/backlinks-<date>.json` | Snapshot refresh | Every live inbound link with its anchor text and spam score |
| `snapshots/link-gap-<date>.json` | Snapshot refresh | Sites linking to 3 or more competitors but not to ypnus.com |
| `keep.txt` | Hand | Referring domains that must never be disavowed |
| `rules.json` | Hand | One decision per gap domain: tier, what to do, which page to point at |
| `disavow.txt` | `disavow` command | The file to upload in Search Console |
| `prospects.csv` | `prospects` command, then hand | The work queue. Fill in status, date, live_url, notes |
| `placements.csv` | Hand | Pages known to link to ypnus.com, watched by `check` |
| `pitches/*.md` | `pitches` command | Draft emails. Fill in the square brackets and send them yourself |

## Step 1: clean up (once, about 30 minutes)

1. Open Search Console, Security and Manual Actions, Manual actions. If it reports "Unnatural links to your site", upload the disavow file the same day.
2. Read `ops/backlinks/disavow.txt`. It lists 79 domains, each a page that advertises paid links or is gambling or pill spam. Six more are listed as comments for you to look at.
3. Upload it at https://search.google.com/search-console/disavow-links for the ypnus.com property. An upload replaces the previous file, so always upload the whole file.
4. Google says most sites never need this tool because it already ignores links like these. It is recommended here only because the anchor text on these pages literally advertises paid links to ypnus.com, and the file is limited to those pages. If there is no manual action and you would rather leave it, that is a reasonable choice too.
5. realtorlookup.org lists the business under an old name with a Reedley address and an `http://` link. Ask them to update it to the details in `BACKLINK_OUTREACH_DRAFTS.md`, or leave it.

## Step 2: profiles (week 1, about 3 hours)

Work `prospects.csv` from the top; the `profile` rows are first. For each row:

1. Open the site and confirm the listing is free and that comparable companies are listed. Skip it if a followed link costs money.
2. Paste the business details and the description named in the `template` column from `BACKLINK_OUTREACH_DRAFTS.md`.
3. Link to the page in the `target` column, with no tracking tags on the address.
4. Fill in `status` (submitted, live, declined, skipped), `date` and `live_url`. Add each live page to `placements.csv`.

The rules in `rules.json` were written from the domain names and what those sites are generally known for. Nobody has opened each one yet, so step 1 is not optional.

## Step 3: data pitches (weeks 2 to 4, two a week)

1. Run `npm run backlinks -- pitches`.
2. For one county, find a real person in one of the four roles the draft lists, and read what they published recently.
3. Fill in every square bracket, check the numbers against the county page, and send it from your own mailbox.
4. Log it in the tracking sheet in `BACKLINK_OUTREACH_DRAFTS.md`.

The statistics sites in the `data` tier (Gitnux, WorldMetrics, ZipDo, WifiTalents) compile figures and credit the source. Send them the quarterly demand report rather than a county page.

## Step 4: tools, guest articles and press (month 2 onward, one or two a week)

Use the `niche` and `press` rows with the template named in each row. A reporter gets a quote and a primary source, never a product pitch.

## Every month

| Task | How |
| --- | --- |
| Check that earned links are still live | `npm run backlinks -- check` |
| Refresh both snapshots | Pull the backlink list and the competitor link gap again, save them as `snapshots/backlinks-<date>.json` and `snapshots/link-gap-<date>.json` in the same shape as the current files, then run `disavow` and `prospects` |
| Add a rule for each new gap domain | `rules.json`. The test suite fails until every gap domain has one |
| Compare against the baseline | Referring sites that are real listings (3 today), and Search Console's Links report |

The competitor set for the link gap is leadPops, Shape, Zeitro, LenderHomePage, MLO Flo, BankingBridge, Kaleidico, Floify, Maxwell, Jungo, loanofficer.ai, BNTouch, Empower LO and BombBomb, with these filters: links to at least 3 competitors, authority 200 or more on a 0 to 1000 scale, spam score under 30.

## What to count

Count what you control: profiles submitted and live, pitches sent, replies, and links live in `placements.csv`. A link count or a Domain Rating figure is a result of that work, not a target anyone can promise. Do not buy links to move it faster: the 79 sites in the disavow file are what bought links look like.

## Adding a county or a report

A new county in `src/content/market-report.ts` gets its page, its citation box and its pitch draft with no further work. A new edition of the quarterly demand report is a reason to write to the statistics sites and the trade press again.
