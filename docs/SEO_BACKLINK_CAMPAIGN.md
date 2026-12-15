# SEO and backlink campaign for ypnus.com

**Status: OPEN.** Neither target is met. This is the one running file for the campaign. Update it every session; do not start a second one.

Rules for outreach, the business details and the generic templates are in `docs/BACKLINK_OUTREACH_DRAFTS.md`. The tooling (`npm run backlinks -- ...`) and the directory queue are in `docs/BACKLINK_STRATEGY.md` and `ops/backlinks/`. This file holds the targets, the readings, the evidence and the editorial queue.

Last updated: 2026-12-15 (sprint 1 deployed; outreach not yet sent).

## Targets and where they stand

| Target | Goal | Today | Verified how |
| --- | --- | --- | --- |
| Independent, relevant referring domains with a live link | 50 | **1, provisional** (a nofollow directory listing; 0 editorial, 0 followed) | Each source page fetched on 2026-12-14, see "Referring-domain ledger" |
| Authority score, Ahrefs Domain Rating (0 to 100) | 50 | **3.4** | Ahrefs free Domain Rating API, 2026-12-14 |

Plain reading: the site is at the start. Domain Rating is a log-style scale, so 3.4 to 50 takes many strong, followed links from established sites over a long period. Sites at 45 to 65 in this niche (loanofficer.ai 45, Jungo 53, leadPops 64) have years of links. Expect the count target to be reachable in months with steady outreach and the rating target to trail it by a long way. Nobody can promise either number, and buying links to move faster is ruled out (`BACKLINK_OUTREACH_DRAFTS.md`, rule 1).

## Authority readings

Provider: **Ahrefs Domain Rating**, the metric the project already tracks (`BACKLINK_STRATEGY.md`). Keep this provider for every reading.

| Date | DR | Evidence |
| --- | --- | --- |
| 2026-12-06 | 3.4 | Ahrefs free checker, recorded in `docs/BACKLINK_STRATEGY.md` |
| 2026-12-14 | 3.4 | Ahrefs API `public-domain-rating-free`, target `ypnus.com/` |

Side reading, not the benchmark: the backlink index behind OpenRush reported 93 referring domains, 115 links, spam score 62 and domain rank 0 on 2026-12-14. Almost all of the 93 are spam (see below).

## Referring-domain ledger

Counting rules: one root domain counts once. It must be independent, relevant to mortgage, lending, real estate technology or loan officer education, and the link must be confirmed on the live source page. Nofollow links count but are flagged. Paid placements, scraped copies, link-shortener and "report" pages, default widget credits and anything in `ops/backlinks/disavow.txt` are not counted.

### Counted (1 of 50, provisional)

A directory listing YPN USA did not submit. It is counted because it is a real, relevant software directory with a live link, but it is not editorial. If the stricter reading applies, the count is 0. Either way the work ahead is the same.

| # | Root domain | Source page | Links to | Type | Follow | Checked | Note |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | saashub.com | https://www.saashub.com/surefire-crm-alternatives and https://www.saashub.com/shape-software-alternatives | https://ypnus.com | Software directory listing | nofollow | 2026-12-14, HTTP 200, link found in HTML | Listed as an alternative to mortgage CRMs |

### Not counted

| Domain or group | Why |
| --- | --- |
| realtorlookup.org | Scraped copy, excluded by rule. The owner confirmed on 2026-12-14 that he never listed there; the page (old name, Reedley address, `http://` link, nofollow) looks auto-generated from licence records. Live on 2026-12-14. Leave it alone |
| tellows.com | Phone-number lookup, not relevant; page returned HTTP 403 on 2026-12-14, so the link is unverified |
| About 88 other domains in the index (casino, pharmacy, ".shop" and "seo" sites) | Spam. YPN USA did not place them. See `ops/backlinks/disavow.txt` |
| sites.jake.eu, quero.party, urls-shortener.eu, buzzshrink.website, shortenurls.eu, screenshots.wiki, bye.fyi, anchorurl.cloud, ready.pro | Auto-generated "share" and "report" pages, most already gone |
| Embed widget credit lines | Default credits are outside the target by rule. Track them in `ops/backlinks/placements.csv` only |

Old YPN mentions with broken or outdated addresses: public search on 2026-12-14 for the domain and the brand found none. (realtorlookup.org carries an old name and address, but it is a scraped record, not a mention to fix.) With the owner's approval, three public searches by the founder's name (with YPN, the Central Valley towns, the book and ToInvested) were run on 2026-12-14. They found no podcast spots, bylines or articles; every result was a different person with a similar name. This route is closed unless the owner remembers a specific outlet.

## Topical search metrics (Search Console, via OpenRush)

Window: 2026-11-17 to 2026-12-14, web search, last three days preliminary.

| Scope | Clicks | Impressions | Avg position |
| --- | --- | --- | --- |
| Whole site | 5 | 664 | 68.4 |
| Landing page article, both addresses | 0 | 80 | 76.8 |

Brief's baseline for the article, 2026-11-14 to 2026-12-11: 56 impressions, 0 clicks, position about 76.

| Query | Page | Impressions | Position |
| --- | --- | --- | --- |
| mortgage landing pages | /blog/9-mortgage-landing-page-examples-... | 40 | 78.5 |
| mortgage landing page | /blog/9-mortgage-landing-page-examples-... | 11 | 73.7 |
| mortgage landing page | /mortgage-landing-page-examples-that-convert/ (old address) | 9 | 72.0 |
| mortgage landing pages | old address | 9 | 82.6 |
| mortgage landing page template | /blog/9-mortgage-landing-page-examples-... | 4 | 56.3 |
| high converting mortgage landing pages | /blog/9-mortgage-landing-page-examples-... | 3 | 89.7 |
| mortgage landing page templates | old address | 2 | 69.5 |
| mortgage lead landing pages | old address | 2 | 83.5 |

Notes:

- The target query "mortgage landing page examples for loan officers" does not appear yet. "Template" is the closest-ranking term (position 56), which is why the title now names the template.
- Google still shows the old WordPress address for some queries. It returns a 308 to the article (checked live 2026-12-14), so this should fade as Google recrawls.
- Page one for the target query on 2026-12-14 (public search, a clue only): perspective.co, convertflow.com, ppc.io, roarsolutions.com, bankingbridge.com, bntouch.com, loansites.com, lenderhomepage.com, leadcapture.io, instapage.com. Most show big-lender pages; none gives a solo loan officer copy to paste. That is the gap the new section fills.

Topics to add here as the campaign widens: loan officer websites, marketing strategy, borrower follow-up, Realtor co-marketing.

## Sprint 1 (2026-12-14): what was built

Branch `seo/landing-page-examples-upgrade`, pull request #374. Not merged, not deployed.

Page: https://ypnus.com/blog/9-mortgage-landing-page-examples-that-convert-and-why-they-work

- New section "Example you can copy: a first-time homebuyer landing page" (`#first-time-homebuyer-example`): phone preview, then headline, page copy, form labels, confirmation message and three follow-up emails, each with a copy button, plus "Copy the whole template". The preview is a picture, not a form.
- New section "What happens after the form: a simulated Cerebro conversation" with the loan officer handoff. Labeled simulated; fictional borrower (example.com address); not connected to intake.
- New "Check your ZIP code" box using the existing ZIP check form.
- Title: "Mortgage Landing Page Examples for Loan Officers + Template". H1 and description name the template. One FAQ added. `dateModified` 2026-12-14.
- Links added from: the new loan officer clients post, the email follow-up sequences post, and the marketing ideas post.
- Unchanged: URL, both legacy redirects, "Rules to check first", Sources, author and byline, homepage, hero video.
- The template states no rate, payment, down payment figure or approval promise, and leaves NMLS, licensing, consent and Equal Housing wording as placeholders. A test enforces this (`src/content/first-time-buyer-landing-example.test.ts`).

Checks:

| Check | Result |
| --- | --- |
| `eslint` | Pass |
| `tsc --noEmit` | Pass |
| Tests | 1,943 pass, 39 fail. All 39 are outside this change: the Windows-only shell-script suites, plus two database timing tests that pass when run alone, with and without this change |
| `npm run build` | Pass |
| Local production build: article | 200, canonical is the ypnus.com article URL, `index, follow`, new title and description present |
| Local: three legacy addresses | 308 to the article |
| Live: two legacy addresses | 308 to the article |
| Rendered HTML | Template, simulated conversation, handoff, ZIP form, rules, sources, author link all present; example sits between page type 9 and "Rules to check first" |
| Copy buttons | Six buttons, 44px tall; each shows "Copied" and copies the text shown; shows "Select the text and copy it" when the clipboard is blocked. Tested in Chrome with the clipboard call intercepted |
| Mobile layout | Emulated 375px phone viewport: page width 375, no element in the new section overflows, no sideways scroll, buttons 44px tall. Screenshots taken |
| Sitemap | `lastmod` for the article is 2026-12-14 |
| CI on the pull request | See PR #374 (`verify`, `validate`) |

## Sprint 2 (2026-12-15): Central Valley territory pages

Built on branch `feat/territories-hub` (draft PR, not merged, not live): 37 pages under
`/territories` for loan officers. One hub, one California page, seven city pages (Visalia, Clovis,
Bakersfield, Modesto, Stockton, Merced, Kingsburg) and four guides per city.

- Every number is looked up, not typed: county loans from HMDA 2024 and 2023, home values and
  owner occupancy from Census ACS 2019-2023, loan limits from FHFA and HUD (read 2026-12-13 and
  2026-12-15), plan prices from the price list.
- ZIP code status is read live from the ledger when a page loads. No page states that a ZIP code is
  open, and none gives a lead count, a search volume or a sale price.
- Only real residential ZIP codes are listed, so Visalia, Clovis and Merced show three each and
  Kingsburg one. Padding with neighbouring towns' ZIP codes would have been wrong.
- Each guide runs 721 to 773 words counting its takeaways, table, Cerebro steps and source note.
  The hand-written prose in each is 371 to 411 words; the brief asked for 650+.
- A test keeps each guide under 30% shared five-word phrases with every other guide (highest
  measured: 25%; the shared part is the Cerebro steps and the source note). A guide that ever fails is served noindex and dropped from the sitemap.
- `scripts/verify-territories-seo.mjs` checks all 37 pages after a deploy:
  `BASE_URL=https://ypnus.com node scripts/verify-territories-seo.mjs`.
- Open: `/loan-officers/visalia-ca` and `/territories/ca/visalia` both exist and link to each
  other. Decide with Search Console data at the next reading whether to fold one into the other.
- Risk to watch: this site has been in Google's "Crawled - currently not indexed" queue before for
  thin local pages. After release, check indexing of these 37 in Search Console before adding more
  cities.

## Editorial outreach queue (20)

Reason to link is specific to the template. "Verified" means the page was fetched and read on 2026-12-14. None of these overlap `ops/backlinks/prospects.csv`.

| # | Domain | Kind | Page | Why they would link | Contact route | Status |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | theceshop.com | NMLS CE school | https://www.theceshop.com/blog/the-ultimate-guide-to-mortgage-loan-officer-marketing/ (May 2025) | Tells loan officers to build a lead-capture site but shows no example copy | https://www.theceshop.com/contact/ (form) | Verified; pitch drafted |
| 2 | ayporealestate.com | CE provider | https://www.ayporealestate.com/career-central/loan-officer-success-tips (Dec 2023) | "Make Sure You're Easy to Find Online" says first-time buyers research online; already cites outside sources | https://www.ayporealestate.com/contact, aypohelp@certus.com shown there | Verified; pitch drafted |
| 3 | mortgagemarketingradio.com | Podcast | https://www.mortgagemarketingradio.com/only-19-of-gen-z-trust-loan-officers-heres-how-to-fix-that/ (Oct 2026) | Episode on first-time buyer trust; show notes link to guest resources | https://www.mortgagemarketingradio.com/contact/ (form) | Verified; pitch drafted |
| 4 | mortgage-education.com | NMLS school | https://blog.mortgage-education.com/how-mortgage-loan-officers-can-build-a-personal-brand-that-actually-generates-leads/ (Apr 2026) | "Optimize your LinkedIn profile like it's a landing page" never shows a landing page | info@mortgageeducation.com, shown on https://www.mortgage-education.com/contact | Verified; pitch drafted |
| 5 | mmi.io | Mortgage data vendor | https://mmi.io/blog/top-5-free-marketing-tools-for-loan-officers/ (Jan 2024) | Lists free landing page tools but no free page copy; 15 followed outbound links | https://mmi.io/contact-us/ (form) | Verified; pitch drafted |
| 6 | theclose.com | Real estate publisher | https://theclose.com/mortgage-lead-generation-ideas/ (updated Dec 2025) | Section "Generate Leads With a Website & Landing Page" has tool links, no mortgage copy | https://theclose.com/contribute/ (needs registration) | Page read; route needs an account |
| 7 | ppc.io | PPC agency blog | https://ppc.io/mortgage-landing-page-examples | Every example is a big lender; pitch only the solo loan officer template | stewart@ppc.io, shown on https://ppc.io/contact | Page read |
| 8 | mgic.com | Mortgage insurer, Loan Officer Hub | https://www.mgic.com/resources/loan-officer-hub/tools | "Host your own homebuyer seminar" kit needs a sign-up page. Low odds: links only to institutions | customer_service@mgic.com, shown on https://www.mgic.com/contact | Page read |
| 9 | aceable.com | NMLS school | https://mortgage.aceable.com/resources/pre-license/how-do-mortgage-loan-originators-get-leads/ (Feb 2026) | Compliance-minded piece for new loan officers; the Regulation Z and N note fits | https://mortgage.aceable.com/support/ | Page read |
| 10 | bombbomb.com | Video email vendor | https://bombbomb.com/mortgage-marketing-ideas-for-loan-officers/ | Tools list already names lead-capture vendors | No route found | Page read; find a route |
| 11 | scotsmanguide.com | Trade publisher | https://www.scotsmanguide.com/write-for-us/ | Accepts free contributed articles; offer one on compliant first-time buyer pages. Avoid their paid "Sponsored Content" | articles@scotsmanguide.com, shown on that page | Page read |
| 12 | blend.com | Loan software | https://blend.com/blog/challenges-solutions/loan-officer-marketing-tools/ (2022, edited 2024) | Recommends an advice-led site with no example | https://blend.com/contact/ (form) | Page read; old post |
| 13 | loanfactory.com | Broker blog | https://blog.loanfactory.com/12-proven-marketing-ideas-for-mortgage-loan-officers-to-close-more-loans-193.html | Their link to leadpops.com/top-digital-marketing-trends-for-mortgage-professionals-in-2024 returns 404. Tell them; mention the template beside their first-time buyer idea, not as a replacement (rule 7) | customer@loanfactory.com, shown on https://www.loanfactory.com/contact-us | Broken link confirmed twice |
| 14 | webtonic.io | Agency blog | https://www.webtonic.io/blog/mortgage-brokerage-landing-page-statistics (Jul 2026) | Cites BNTouch, Empower LO and Perspective landing page articles; nothing on compliant copy or follow-up | https://www.webtonic.io/contact (booking form) | Page read. Caution: the agency sells link building. Do not pay |
| 15 | totalmortgage.com | Lender's loan officer series | https://www.totalmortgage.com/learn/reaching-todays-first-time-homebuyers (2016) | On-topic but ten years old; a refresh suggestion only | info@totalmortgage.com, shown on https://www.totalmortgage.com/contact | Page read; low odds |
| 16 | buzzsprout.com/2110916 | Podcast "Mortgage and Mindset in Minutes" | https://www.buzzsprout.com/2110916/episodes/19103297-lead-magnets-to-convert-strangers-into-leads (May 2026) | A lead magnet needs a capture page and follow-up emails | No route found; host's own site timed out | Check later |
| 17 | realtorlookup.org | Removed from the queue | https://realtorlookup.org/agent/ypn-mortgage-loans-and-marketing-agency-reedley-ca | Scraped licence record the owner never created; no outreach | None | Dropped 2026-12-14. Find a replacement prospect |
| 18 | gustancho.com | Mortgage broker blog | https://gustancho.com/seo-marketing-for-financial-advisors ("Three Simple Marketing Ideas for Mortgage Loan Officers") | Marketing ideas for loan officers with first-time buyer mentions | https://gustancho.com/contact-us/ | Loaded (200); not read in full |
| 19 | loanofficerschool.com | NMLS school | https://www.loanofficerschool.com/blog | New-originator audience; pick one marketing post first | https://www.loanofficerschool.com/contact/ | Blog loads; no page chosen |
| 20 | loanofficerfreedom.com | Podcast | https://www.loanofficerfreedom.com/ | Prospecting and lead topics; offer the founder as a guest on compliant landing pages | No route found | Site loads; find a route |

Competitor link tracing: backlink lookups on eight competing landing page articles found only one real editorial page linking to them (item 14). That route is thin; coaches, schools and podcasts are the better source.

## Outreach drafts (first five)

Drafts only. Nothing has been sent. Send from the founder's own mailbox, one email, at most one follow-up a week or more later (template 5 in `BACKLINK_OUTREACH_DRAFTS.md`). **Send only after the page is live**, because every draft points at the new section. Fill in the first name where a person can be found; read their two or three latest posts first. Each draft says the sender read or listened to the piece it names: do that before sending, and cut any line that is not true for you.

Resource link used in all five: `https://ypnus.com/blog/9-mortgage-landing-page-examples-that-convert-and-why-they-work#first-time-homebuyer-example`

Footer under every email:

```
David J. Moore, MBA, founder, YPN USA (YPN Inc.)
247 N L St, Dinuba, CA 93618
If you'd rather not hear from me, reply "no thanks" and I won't write again.
```

### 1. The CE Shop (contact form)

**Subject:** A copyable landing page example for your loan officer marketing guide

```
Hi [First name],

Your "Ultimate Guide to Mortgage Loan Officer Marketing" tells new loan officers that a well-designed website should showcase their services and make lead generation easy. That's the right advice, and it's where most of them get stuck: they don't know what the page should actually say.

I wrote out one page in full for that reader: a first-time homebuyer landing page with the headline, page copy, form labels, confirmation message and three follow-up emails, all free to copy. It states no rate, payment or approval promise on purpose, and it leaves the NMLS, consent and Equal Housing lines as blanks for the loan officer's compliance team:

[resource link]

If it would help your students, you're welcome to link to it from the website section of the guide. I'm the founder of YPN USA and a loan officer of 25+ years (NMLS #787257), so weigh this as a suggestion from the author. If it isn't a fit, no problem.

Thanks,
David
[footer]
```

### 2. AYPO (aypohelp@certus.com or the contact form)

**Subject:** An example for "Make Sure You're Easy to Find Online"

```
Hi [First name, or "AYPO team"],

In Nate Bortz's piece on loan officer success tips, the section "Make Sure You're Easy to Find Online" points out that first-time buyers do their research online before they talk to anyone. The article already sends readers to outside sources, so I wanted to offer one more.

It's a first-time homebuyer landing page written out in full, free to copy: headline, page copy, form labels, a confirmation message and three follow-up emails. It avoids rate and payment claims and leaves the licensing and consent wording for the loan officer's compliance team:

[resource link]

I'm a loan officer of 25+ years (NMLS #787257) and the founder of YPN USA, so this is my own page. If it suits your readers, a link from that section would be welcome; if not, thanks for reading.

David
[footer]
```

### 3. Mortgage Marketing Radio (contact form)

**Subject:** A resource for your Gen Z trust episode

```
Hi Geoff,

Your episode with Nora Guerra is about why only 19% of Gen Z trust loan officers, and what it takes to earn a first-time buyer's trust before asking for anything.

I built something that fits it: a first-time homebuyer landing page loan officers can copy, where the only ask is a 15-minute conversation. It includes the page copy, form labels, the confirmation message and three follow-up emails, with no rate or approval promises anywhere:

[resource link]

If it's useful for your show notes or your listeners, please use it. I'd also be glad to come on and talk through what a trust-first page looks like and where loan officers get into advertising trouble. I've been a loan officer for 25+ years (NMLS #787257) and I run YPN USA, so I'm the author here.

Thanks for the show,
David
[footer]
```

### 4. Mortgage Education (info@mortgageeducation.com)

**Subject:** A landing page example for your personal brand article

```
Hi [First name],

Your article on building a personal brand that generates leads tells loan officers to "optimize your LinkedIn profile like it's a landing page." It's a good line, and it made me think many of your students have never seen what a mortgage landing page should say.

Here is one written out in full that they can copy: a first-time homebuyer page with the headline, copy, form labels, confirmation message and three follow-up emails. It leaves out rate and payment claims and marks where the NMLS ID, consent wording and Equal Housing statement go:

[resource link]

If it would help your readers, feel free to link to it from that step. I'm the founder of YPN USA and a loan officer of 25+ years (NMLS #787257), so I'm suggesting my own work. No problem at all if it isn't a fit.

Thanks,
David
[footer]
```

### 5. MMI (contact form)

**Subject:** A free addition to your "free marketing tools for loan officers" list

```
Hi [First name],

Your "Top 5 Free Marketing Tools for Loan Officers" post is a useful list. The tools on it can build a landing page, but a loan officer still has to decide what the page says.

In case it's a fit as a companion, I published a free first-time homebuyer landing page they can paste into any of those tools: headline, page copy, form labels, a confirmation message and three follow-up emails, written to avoid rate and payment claims:

[resource link]

I'm the founder of YPN USA (NMLS #787257), so please weigh this as coming from the author. If it doesn't suit the post, no worries.

Thanks for maintaining the list,
David
[footer]
```

## Approval batch: approved 2026-12-14, status of each action

The owner approved the batch on 2026-12-14 ("yes i approve"). The approval covered these actions only; anything new needs a new yes.

| # | Action | Status |
| --- | --- | --- |
| 1 | Merge pull request #374 (upgraded article) | **Done.** Squash-merged as `69c8530`. |
| 2 | Merge pull request #375 (California DRE number removed from the site; NMLS #787257 only) | **Done.** Squash-merged as `7bf651e`. |
| 3 | Send the five outreach pitches from the founder's mailbox or the sites' contact forms | **Three of five sent on 2026-12-15** (see the send log below). Mortgage Marketing Radio is filled in and waiting for the owner; The CE Shop has no contact form. |
| 4 | Ask Google to recrawl the article | **Not done.** The Search Console URL-inspection page would not load in the automated browser (two tries). The sitemap already reports the article as updated on 2026-12-14, so Google will pick it up without this; the request only speeds it up. |

### Live checks after the deploy (2026-12-15, release `app-build-7bf651e`)

| Check | Result |
| --- | --- |
| `https://ypnus.com/api/health` build commit | `7bf651e` |
| Article status, template section, simulated conversation, Check your ZIP section | 200; all three present |
| Title | "Mortgage Landing Page Examples for Loan Officers + Template" |
| Canonical | The article's own address |
| Two legacy addresses | 308 to the article |
| Sitemap last-modified for the article | 2026-12-14 |
| DRE number on `/`, `/about`, `/licensing-disclosures`, `/claim-territory`, the article | 0 occurrences; NMLS present on each |

### Send log (2026-12-15)

All went to general inboxes or forms, not named people. One follow-up is allowed per recipient, on or after 2026-12-22. Contact address for forms and listings from now on: support@ypnus.com.

| # | Recipient | Route | Status |
| --- | --- | --- | --- |
| 2 | AYPO | Email to aypohelp@certus.com, subject "An example for "Make Sure You're Easy to Find Online"" | Sent from the founder's mailbox |
| 4 | Mortgage Education | Email to info@mortgageeducation.com, subject "A landing page example for your personal brand article" | Sent from the founder's mailbox |
| 5 | MMI | Contact form at mmi.io/contact-us | Submitted; the form showed its thank-you message |
| 3 | Mortgage Marketing Radio | Contact form | **Not submitted.** The form has a reCAPTCHA; it was filled in and left open for the owner to tick the box and send |
| 1 | The CE Shop | none | **Not sent.** The site has phone and live chat only, no contact form. Needs a named editor's email |

Open question for the owner: the three sent pitches say "loan officer of 25+ years" (taken from the repo's outreach notes). Confirm it is accurate before it is used again.

Standing rule from the owner (2026-12-14): show NMLS #787257 only. No DRE number in site copy, schema, pitches or listings. He is a mortgage lender and the CEO of YPN, not a Realtor.

Before sending: draft 3 was reworded on 2026-12-15 so it no longer says the founder listened to the episode. Every pitch must only state what the target page says and what our page contains.

Still open from `BACKLINK_STRATEGY.md` and owned by the founder: the 22 free profile listings in `ops/backlinks/prospects.csv`. Those are the fastest way to move the count.

## Approval batch 2: waiting for the owner (opened 2026-12-15)

Nothing in this batch has been done. Each needs a yes.

| # | Action | Status |
| --- | --- | --- |
| 1 | Merge pull request #383 (the 37 `/territories` pages). Merging releases them to ypnus.com. | Draft. Waiting. |
| 2 | Put the founder's "Written & Reviewed by" card and author credit on the 28 guides | Off. They state FHA, VA, USDA and RESPA points he has not read yet; the company is the listed author until he has. |

## Next five actions, in priority order

0. Owner: answer approval batch 2 above. After a merge, run `BASE_URL=https://ypnus.com node scripts/verify-territories-seo.mjs`, then check a city page at phone width (not checked yet).
1. Owner: tick the reCAPTCHA and send the Mortgage Marketing Radio form. Find a named editor at The CE Shop and send draft 1 by email. On or after 2026-12-22, send one follow-up to AYPO, Mortgage Education and MMI if there is no reply; for later pitches, find a named editor first.
2. Owner: in Search Console, inspect the article's address and press "Request indexing".
3. Work the first ten `profile` rows in `ops/backlinks/prospects.csv` (Crunchbase, G2, BuiltIn and so on). Add each live page to `ops/backlinks/placements.csv` and to the ledger above once the link is confirmed on the page.
4. Finish verification for queue items 6 to 20: find a named editor and a route for 10, 16 and 20, pick the page for 19, find a replacement for the dropped item 17, and draft the next five pitches.
5. Take the next readings on or after 2026-12-28: Ahrefs DR, the Search Console table above for the same queries, and a live re-check of every counted link (`npm run backlinks -- check`).

## How to resume

1. Read this file top to bottom.
2. `git fetch`. Pull requests #374, #375 and #379 (founder and company profile links in schema) are merged and live; check the status table above for what is still open.
3. Re-fetch every source page in the ledger before changing the count. A link that is gone comes off the count.
4. Update the tables, the date at the top and the next five actions before ending the session.
