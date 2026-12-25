# Handoff status (2026-12-20)

Read this first each session. Update it after every PR or milestone, before the `/compact` reminder.

## Merged to `main`
- 2026-12-25 nightly autonomous run (no PR, direct to `main` per `docs/AUTONOMOUS_IMPROVEMENTS.md`): `askCerebroFrom()` (Visibility Score card → `/dashboard#cerebro-chat` hand-off) used `window.location.href`, the repo's one standing ESLint warning; switched it to take a `navigate` callback so the one caller passes the Next.js router's `push`, making it a client-side transition instead of a full reload (commit `9967142`; same destination/behavior). Lint now 0 warnings, build clean, all 2399 tests pass. Verified live via `/api/health` `build.commit` (`6c8537a`, the follow-up report commit) ~13 min after push. Full report: `ops/daily-improvements/2026-12-25.md`. AWS SSM `ROLLBACK_FAILED` check skipped again tonight (AWS MCP needed interactive re-auth — 4th run in a row); flagged for a human to fix the auth or spot-check directly. Recommendation only, not acted on: two blog posts have stale legal-accuracy claims (trigger-lead legality, TCPA per-message fine amount) — adjacent to the compliance-copy approval rule, left for a human PR.
- 2026-12-24 nightly autonomous run (no PR, direct to `main` per `docs/AUTONOMOUS_IMPROVEMENTS.md`): removed three literal, unresolved git merge-conflict markers (`<<<<<<< HEAD` / `=======` / `>>>>>>> origin/main`) that had been committed into this file's `## Open` section, splitting the "Blog FAQs" bullet from "Pillar guides"/"Blog audit fixes" (commit `1195067`). Both sides' content kept, nothing reworded or dropped. AWS SSM `ROLLBACK_FAILED` check skipped tonight (AWS MCP needed interactive re-auth). Full report: `ops/daily-improvements/2026-12-24.md`.
- 2026-12-23 nightly autonomous run (no PR, direct to `main` per `docs/AUTONOMOUS_IMPROVEMENTS.md`): fixed `sites/README.md`'s stale references to a `sites/ypnus-com/` folder that was never actually committed to the repo, and its outdated "DNS stays on WordPress" claim (WordPress retired Nov 2026, ypnus.com fully served by this app). Flagged as a recommendation for 6+ prior nightly reports; fixed directly this time (commit `55f8b30`). Verified live via `/api/health` `build.commit` ~9.5 min after push. Full report: `ops/daily-improvements/2026-12-23.md`. AWS SSM `ROLLBACK_FAILED` check was skipped tonight (AWS MCP needed interactive re-auth); worth a human or a future run checking directly.
- #425, #426, #438-#442: launch fixes, $19 Founding Member Intro on /pricing, probate analytics post, plan docs.
- #443: dashboard "Get live in 3 steps" card (step 1 real; steps 2-3 "Coming soon") + ZIP-required intro button.
- #444: CLAUDE.md token-efficiency and SEO/LLM rules.
- #445: inherited-home guide: heirs' financing options, not-legal-advice note, ZIP call to action.
- #446: city market pages pilot (/markets/city: Visalia, Fresno, Bakersfield, Houston indexable; Clovis noindex until it has its own lending data). Merged 2026-12-20, deploying.
- #447: this STATUS.md + CLAUDE.md rule.
- #450: loan limits page /mortgage-loans/loan-limits (FHFA 2026 + 2027 by state, county, ZIP; builder script scripts/build-loan-limits-data.mjs; rerun when FHFA publishes the next year). #452: links to it from ZIP pages, /mortgage-loans hub, jumbo guide. #453: blog link fixes (src/content/blog-silo-links.ts; two /onboarding links fixed). Merged 2026-12-20, deploying.
- #448: inherited-home guide: ZIP box now opens the homeowner intake (#445 sent heirs to /check-zip, the loan officer sales page), options table (stacks on phones), "If an heir dies before the estate is settled" section, test that the guide never links to /pricing, /check-zip or /claim-territory. Merged 2026-12-20 on owner's go-ahead. Verified live 2026-12-20 (build `b584b5e`): 200 on `/mortgage-loans/life-events/inherited-home` and `/embed/intake?funnelSource=life-events`, new options table and heir-death section present. The no-`/check-zip`-link rule is covered by the test, not re-checked live.
- Deploys for #440 and #442-#446 not yet checked live (check `/api/health` `build.commit`; #448 is confirmed, see above).

## Open
- Random 502s (Dec 25, branch `fix/random-502-keepalive`): about 1 page load in 1,000 failed with "502 Proxy Error" and worked on reload. Reproduced locally with the real build behind Apache: Node closes idle connections after 5 to 6 s while Apache is reusing them. Fix: `hostinger/server-preamble.js` defaults `KEEP_ALIVE_TIMEOUT` to one hour. That file is on the never-touch list, so it awaits owner approval. Separate, not fixed: the install of `5606502` answered 503 for about 70 s, and four slow 502s about 50 s later look like the app restarting; both need the server's logs.
- Dashboard fixes (Dec 24, branch `claude/today-dashboard-fixes`): the four review findings on #496. Hand-finished callbacks no longer block follow-up drafts; Today reloads after a chat reply; a follow-up set after a same-day contact stays put (`followUpSetAt`); Cerebro looks through every borrower for a name, not the first 300. Awaits owner go-ahead.
- Dashboard as a game (Dec 24, #496, merged and live on the owner's go-ahead): `/dashboard` is now "Today": one prepared move at a time (`src/lib/moves.ts`), points, levels, badges and a weekly streak (`src/lib/progress.ts`, stored in `officerProgress`; no cash value). Menu went from nine items to five; everything else moved to `/dashboard/tools` ("More"), nothing deleted. `src/lib/cerebro-desk.ts` runs with the 5-minute sender: writes due follow-ups (always wait for approval), moves New lead to Contacted after real contact, sets the next follow-up day. Weekly borrower copy is fixed text in `src/lib/weekly-copy.ts`. Fix: officers with a company NMLS number could not approve or send Cerebro emails, because the advertising check refused the number the server itself adds.
- Blog FAQs (branch `blog-faqs-all-posts`): every one of the 113 indexable posts now emits FAQPage data. 39 imported posts already showed an FAQ in the body: their questions are copied word for word into `schemaFaq` by `scripts/build-blog-body-faqs.ts` (output `src/content/blog-body-faqs.json`; prices, rates, promises, license numbers and the repeated "FAQ for loan officers" boilerplate are left out). 45 posts got 3 to 5 written questions each (`src/content/blog-written-faqs.json`), rendered under the post. Guarded by `src/content/blog-faqs.test.ts`. Rerun the script after editing an imported post's FAQ.
- Pillar guides (Dec 23, branch content/pillar-guides-dec23): 8 long hub posts in src/content/blog-pillars (hard money, asset depletion, probate, DSCR + bank statement, agentic AI assistants, marketing compliance, exclusive ZIP code territories vs shared leads, HMDA data). Jump-link table of contents from `<h2 id>`, David's YouTube videos with VideoObject on 4, children show "Part of the complete guide" (one pillar per post, tested in pillars.test.ts). Follow-ups: mortgage-trigger-leads-how-they-work still calls trigger leads legal (out of date since the Homebuyers Privacy Protection Act, March 2026); text-message-marketing-for-loan-officers says "fines up to 1500 dollars per message" (statute: $500 per violation, up to treble if willful, as damages).
- Blog audit fixes (Dec 22): 113 indexable posts checked for anchors, internal links, images, alt text, breadcrumbs, structure. Before (live): links 28, alt 1, structure 37 (descriptions 156-159 chars) failing; after (local build): 0. Related posts moved inside the article; blog descriptions trimmed at 155; one alt text written. Audit script kept in the session scratchpad.
- #455 B2B conversion and trust: "over 1,000 loans closed" everywhere (was 2,000+, guard test added), ZIP checker moved to the top of metro HMDA pages (light, open/locked only, no counter), compact light trust strip on /claim-territory (under the H1) and /pricing (under the ZIP check). Awaits owner approval of the credential wording; removes the Amazon book link from /pricing.
- #458 Cerebro Phase 1 database: `cerebro_jobs`, `cerebro_daily_spend`, append-only `cerebro_audit_log` (migration 0003) plus queue helpers; no worker started. Merge only after the RDS cutover is done and checked (migrations run at server start). Next, each needing approval: start the worker behind an off-by-default setting, then the job handlers.
- #457 (draft) Cerebro Phase 1 migration `0003_cerebro_phase1`: jobs, approvals, insert-only audit log and daily spend caps, with its own tests. Held until after the Dec 21 RDS cutover (migrations run at server start). It overlaps #458 (`0003_cerebro_jobs`, same table names): merge one of them, never both, or the second migration fails at start.
- #422 probate guide at /guides/...: competes with /mortgage-loans/life-events/inherited-home and conflicts with #448. Hold; reuse its ZIP form and heir buyout estimator in the existing guide if wanted. Stacked on #421.
- Crawl fixes (Dec 21 Screaming Frog crawl), branch `fix/crawl-dec21`: the 502 blog thumbnail was a brief app hiccup (file present, all 188 thumbnails return 200 now); adds a test that every blog photo has all three image files, and a `/login` canonical so its `?next=` variants group. robots.txt confirmed unchanged.
- Next: verify the live city pages (200s, Clovis noindex, sitemap).

- Analytics: release build sends to one GA4 property, G-CXD3D62J2Q (YPN USA), instead of two (Lighthouse 2026-12-21: duplicate Google tags ~0.7 s main-thread time, speed 77-82). Owner: not running Google Ads now, so the blocked doubleclick/google.com beacons stay blocked; turn off Google signals / Ads links in GA admin to stop the console errors. Check GA_MEASUREMENT_API_SECRET belongs to the G-CXD3D62J2Q stream.

## Infrastructure
- AWS support case 179779092200533 (open).
- RDS migration: cutover done 2026-12-22 14:28-14:30 UTC (owner on hand, every check passed, no rollback). Live database is now `ypnus-pg` (ledger `postgres`, subscriptions `shadow`). Aurora `database-1` kept untouched for rollback until at least 2026-12-29 (deletion protection on; auto-paused); snapshot `database-1-before-rds-cutover-2026-12-22` kept 30 days. Rollback settings in root-only `/etc/ypnusa/app.env.before-rds`. Next: 48-hour watch (`/api/health`), then runbook Step 6 (merge #458 with owner approval). See `docs/RDS-CUTOVER-RUNBOOK.md` "Cutover log" for the cleanup list.
- Stripe live webhook `charge.refunded` still to add (staged, not live).

## SEO / LLM visibility
- Audit done. Pending, in order: (1) add SaaSHub to Organization and founder `sameAs` + test, (2) confirm /embed/calculator snippet has a plain "Powered by YPN USA" link and decide on an indexable share page, (3) dated "Mortgage Opportunity Index" report page (no `reviewedBy` until David reviews it live).

## Next queue
1. ~~Verify the five city pages and the sitemap live.~~ Done 2026-12-21 (nightly autonomous run):
   all five `/markets/city/<slug>` pages return a direct live `200` with no redirect; Visalia,
   Fresno, Bakersfield and Houston carry `index, follow` and are in `/sitemap.xml`; Clovis carries
   `noindex, follow` and is correctly absent from the sitemap, as #446 intended.
2. SEO items 1-3 above, one small PR each.
3. Refer 3 = Free build (plan: docs/plans/refer-3-free.md), test lead, text-alert verification (needs Twilio), Cerebro Phase 1 no-rates filter (docs/plans/cerebro-autonomy-phase-1.md).
4. Done: probate/inherited pillar request handled by upgrading the existing guide (#445, #448). No /mortgage-loans/probate-and-inherited-property page, on purpose.

## Held / needs owner
- Blog audit items not done (need audience call): `va-loan-fresno-ca-zero-down-payment` (borrower title, loan officer links), `buyer-migration-housing-markets`; `external-image-for-post-5/7` junk pages (ask before removing).
- "Written & Reviewed by David" card and `reviewedBy`: needs David's review first.
- Founding Member promo code has no cap or expiry.
- Compliance wording in #445, #446 and #448 still awaits owner approval (merged on the owner's go-ahead). #448: heir-death section, "When it may fit" column, and "If nobody holds yours yet, your request goes to David".
- Unclaimed-ZIP requests route to the house officer (David), whose record lists a California license only, so out-of-state homeowner requests reach David.
- Site header "Check my ZIP code" (to /claim-territory, a loan officer page) shows on homeowner pages too: audience silo leak, site-wide, needs a decision.

## Merged: PR #454 Trust above the fold + metro ZIP check
- New light `FounderTrustCard` under the ZIP check on /pricing and above the form on /claim-territory (now light theme). No award, no DRE number (removed in #375).
- Metro pages (/markets/metro/*): high-contrast "Check my ZIP code" button replaces the small pricing link; ZIP box is light with "one seat per ZIP, locks at first payment". Hub page gets a ZIP check section.
- "2,000+ loans" replaced by "over 1,000 home loans" (1,000+ when compact) everywhere incl. JSON-LD and imported content.
- Owner approval needed: new loan-count wording and the new trust and ZIP-seat copy.
- Held: dynamic og:image (separate PR), Quality Business Award (needs proof URL), $19 Founding Member untouched.
- Tests: 39 pre-existing failures on Windows only (aws installer/auto-update shell tests), same on clean main.

- Open PR (not merged): /feed.xml Atom feed (30 newest indexable posts, summary only), pricing buttons removed from homeowner mortgage-loan pages, image alt/no-src guards for imported content. Branch feed-atom-media-hardening.
