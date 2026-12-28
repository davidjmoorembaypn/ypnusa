# Nightly autonomous improvements — 2026-12-28

## Pre-flight checks
- Read `docs/AUTONOMOUS_IMPROVEMENTS.md` and `docs/HANDS_OFF_OPERATIONS.md` fresh, in full, before touching anything.
- `git status` on a fresh pull of `main`: clean. `git pull origin main` reported already up to date.
- `main` HEAD (`2af1f89`) matched the live `build.commit` from `https://ypnus.com/api/health` (also `2af1f89`, built 2026-12-27T11:00:59.670Z). No sign of a stuck or mid-deploy state.
- AWS SSM `ypnusa-auto-update status` check (`ROLLBACK_FAILED` detection): **could not run.** The AWS MCP tool in this session needs re-authentication ("needs you to sign in again") and that cannot be done from an unattended run. Per this run's own instructions, I proceeded on the git/health checks alone rather than treating the missing tool as a reason to stop. No other evidence of a `ROLLBACK_FAILED` state was found (production `/api/health` looks fully healthy — see below).

## What changed
**Nothing in application code.** After a thorough search (details below), I found no change that was both genuinely useful and clearly inside the allowlist (copy, SEO metadata, broken links, accessibility, small styling, dead code, docs) without a judgment call outside that scope. Per the run's own instructions ("if nothing qualifies... it is fine to write a report saying so and make no change that night"), I made no commit to `src/` or any other application file. This report and `latest.md` are the only files changed tonight — a docs/ops update, itself in the allowlist.

## What I looked at and found nothing worth changing
- `npm run lint`: 0 errors, 0 warnings, on a clean install (`node_modules` wasn't present at session start; ran `npm install` from the committed `package-lock.json` first — no lockfile diff resulted).
- `npm run build`: succeeded, full route manifest generated, no errors or warnings.
- `PAGE_SEO` (`src/lib/seo/page-seo.ts`) and `src/content/blog-seo-titles.ts`: every title ≤60 chars, every description ≤155 chars (checked programmatically); no duplicate titles.
- Internal links: every static `href="/..."` found in `src/components/**` and `src/app/**` resolves to a real route (checked programmatically against the actual `src/app` route tree, including dynamic segments).
- `target="_blank"` links: every one already carries a `rel` attribute (an earlier naive grep looked otherwise because `rel` sits on its own JSX line; a proper tag-aware check found zero missing).
- Images: no bare `<img>` tags without `alt`; no `next/image` usage without `alt`.
- Icon-only `<button>` elements with no visible text and no `aria-label`: none found.
- Dead code / TODO markers: the one hit (`src/lib/ai/provider.ts`) is an intentional "how to extend this" doc comment, not a stale marker. `depcheck` flagged `tailwindcss` and `@tailwindcss/postcss` as unused devDependencies, but that's a well-known false positive (they're wired through `postcss.config`/Tailwind's CSS pipeline, not a JS import) — removing them would break the build, so left alone.
- `<html lang="en">` present; no other obvious a11y gaps found via static search.
- Re-ran `scripts/live-seo-check.mjs` against production (the same 577-URL sitemap/redirect check prior nights have used) — see the urgent finding below, which is what it turned up.

## Urgent finding for a human (not a code fix — needs investigation with server access)
`scripts/live-seo-check.mjs` timed out on one URL: **`https://ypnus.com/research/central-valley-housing-monitor`** (listed in `sitemap.xml`). I confirmed this by hand, independent of the script:
- Direct `curl -v` to `https://ypnus.com/research/central-valley-housing-monitor`: full TLS handshake completes against the real `ypnus.com` certificate, an HTTP/2 GET is sent, and **zero bytes come back** after repeated attempts at 20s, 30s, and 45s. This is not a DNS/TLS/proxy problem — the connection is real and the server simply never responds to this one route.
- Every other page checked in the same way (`/`, `/pricing`, `/markets`, `/research`, `/research/mortgage-denial-rates`) returned a normal `200` in under 1 second.
- This is not something the application code can explain: `npm run build` locally prerenders `/research/central-valley-housing-monitor` as a **static (`○`)** page (confirmed in tonight's build output), and the server-side logic it depends on (`loadMonitor()` in `src/lib/central-valley-monitor.ts`) has its own 5-second `AbortSignal` timeout with a `try/catch` fallback to bundled data, so a hang shouldn't be possible from that code path even on a dynamic render. Since the page is supposed to be static, a request hanging indefinitely in production points at something at the server/cache layer (an Apache routing issue like the one already logged in `docs/STATUS.md`'s "Page errors, part 2", or a stuck ISR/static-asset cache entry) — not a line of code I can safely change tonight without server access.
- I do not have working AWS SSM access this run (see above) to check the instance directly, so I could not confirm whether this is affecting just this one route or is a symptom of something broader.
- **Action needed:** someone with AWS console/SSM access should check the production host directly (Apache error log, Next.js process health, whether this one static file is present/served correctly) and confirm whether Google/Bing are also failing to crawl this URL. This violates the sitemap guardrail in `CLAUDE.md` ("every URL in sitemap.xml must return a direct 200 OK ... with zero redirects") and is worth fixing soon since it's a real, indexed, borrower-facing page.

## Recommendations for a human (not acted on, as before)
- `docs/STATUS.md`'s SEO queue item 2 ("confirm `/embed/calculator` snippet has a plain 'Powered by YPN USA' link and decide on an indexable share page") — I re-confirmed the attribution link is present and correct (`src/app/embed/calculator/page.tsx`, `src/components/embed/embed-attribution.tsx`), but "decide on an indexable share page" is a product decision, not a mechanical fix.
- Item 3 (dated "Mortgage Opportunity Index" report page) stays blocked on David's own review before any `reviewedBy` is added, per `CLAUDE.md`.
- The two factual/legal accuracy notes still open from the pillar-guides work (`mortgage-trigger-leads-how-they-work` calling trigger leads legal — out of date since the Homebuyers Privacy Protection Act, March 2026 — and `text-message-marketing-for-loan-officers` stating "$1,500 per message" where the statute is $500 per violation, trebled only if willful) are legal/compliance-adjacent content corrections. `CLAUDE.md` requires owner approval for "any new or reworded compliance, licensing or pricing text," and this run has no review step at all, so I left both untouched rather than reword legal claims unreviewed. Flagging again since they're still open.

## Gate results
No code change was made, so the commit/push gate (`npm run lint` → `npm run build` → `npm test`) was not exercised end-to-end for a diff. For due diligence I did run, on the unmodified tree:
- `npm run lint` — 0 errors, 0 warnings.
- `npm run build` — succeeded.
- `npm test` — did not finish within this run's time budget (5+ minutes, still running); not a failure, just not completed. No code was changed either way, so this has no bearing on anything being merged tonight.

## Commit
This report + `latest.md` pointer, pushed directly to `main` (a docs update, in the allowlist). No application code touched.

## Live verification
Not applicable — no deploy-affecting change was made tonight. Production remains on `2af1f89`, which `https://ypnus.com/api/health` already confirmed as live before this run started.
