# Handoff status (2026-12-20)

Read this first each session. Update it after every PR or milestone, before the `/compact` reminder.

## Merged to `main`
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
- #455 B2B conversion and trust: "over 1,000 loans closed" everywhere (was 2,000+, guard test added), ZIP checker moved to the top of metro HMDA pages (light, open/locked only, no counter), compact light trust strip on /claim-territory (under the H1) and /pricing (under the ZIP check). Awaits owner approval of the credential wording; removes the Amazon book link from /pricing.
- #458 Cerebro Phase 1 database: `cerebro_jobs`, `cerebro_daily_spend`, append-only `cerebro_audit_log` (migration 0003) plus queue helpers; no worker started. Merge only after the RDS cutover is done and checked (migrations run at server start). Next, each needing approval: start the worker behind an off-by-default setting, then the job handlers.
- #457 (draft) Cerebro Phase 1 migration `0003_cerebro_phase1`: jobs, approvals, insert-only audit log and daily spend caps, with its own tests. Held until after the Dec 21 RDS cutover (migrations run at server start). It overlaps #458 (`0003_cerebro_jobs`, same table names): merge one of them, never both, or the second migration fails at start.
- #463 SEO audit item 4: the 46 /loan-officers/<city> pages get a FAQ built from their own Census/HMDA data instead of three generic FAQs (median page overlap ~46% -> ~33%). HELD: merge only after the RDS cutover is verified. Owner decided (2026-12-21): keep the Cerebro cards and Plans table on city pages unchanged. After cutover: verify the 5 live city pages (200s, Clovis noindex, sitemap), reconcile #458 vs #457 (keep one 0003 migration, worker off by default), merge #463, update this file. SEO / LLM items 1-3 stay separate small PRs.
- #422 probate guide at /guides/...: competes with /mortgage-loans/life-events/inherited-home and conflicts with #448. Hold; reuse its ZIP form and heir buyout estimator in the existing guide if wanted. Stacked on #421.
- Next: verify the live city pages (200s, Clovis noindex, sitemap).

## Infrastructure
- AWS support case 179779092200533 (open).
- RDS migration: Step 0 approved; Step 1 done (`ypnus-pg` built and verified). Steps 2-3 need a maintenance window (pending); Step 4 cutover not done.
- Stripe live webhook `charge.refunded` still to add (staged, not live).

## SEO / LLM visibility
- Audit done. Pending, in order: (1) add SaaSHub to Organization and founder `sameAs` + test, (2) confirm /embed/calculator snippet has a plain "Powered by YPN USA" link and decide on an indexable share page, (3) dated "Mortgage Opportunity Index" report page (no `reviewedBy` until David reviews it live).

- Audit 2026-12-21 (Moz DA 7, 14 keywords): sitemap (563 URLs) all 200, no stray noindex, unique titles/descriptions/H1s, server-rendered, WP redirects one hop. Holding rankings back: spam-heavy link profile (ops/backlinks/disavow.txt), recovery from the 30,800 thin ZIP pages and WP move, B2B vs homeowner split. Code items left: 5 page weight (inline CSS appears twice, ~550 KB HTML), 6 45 pages with <=2 internal links, 7 widget credit link nofollow (optional), 8 /feed and /author/admin 404, 9 /lo/david-moore-2b72f101 indexable but not in sitemap; also repeated text on /self-employed-mortgage, /research, indexed /zip pages (mostly required source/disclaimer lines).

## Next queue
1. Verify the five city pages and the sitemap live.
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
