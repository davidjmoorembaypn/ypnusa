# Nightly autonomous improvements — 2026-12-27

## Pre-flight checks
- `git status` on a fresh pull of `main`: clean. Repo was in a detached-HEAD state at session start; re-pointed `main` at `origin/main` (`f34be3b`) before touching anything.
- `main` HEAD (`f34be3b`) matched the live `build.commit` from `https://ypnus.com/api/health` (also `f34be3b`, built 2026-12-27T03:23:59.588Z). No sign of a stuck or mid-deploy state.
- AWS SSM `ypnusa-auto-update status` check (`ROLLBACK_FAILED` detection): **ran successfully this time** (via the AWS MCP tool against instance `i-0fc561aea198051bb`). Output: `Auto-update paused: no`, `Live build: app-build-f34be3b`, `Last result: 2026-12-27T03:33:41Z INSTALLED app-build-f34be3b`. No `ROLLBACK_FAILED` state. Clear to proceed.

## What changed
One small, verifiable SEO/schema fix, fully in the allowlist (SEO metadata):

- **`src/lib/author.ts`**: added `https://www.saashub.com/ypnus` to both `FOUNDER_OTHER_PROFILES` (founder `sameAs`) and `BUSINESS_OTHER_PROFILES` (Organization `sameAs`). This directly completes the "ORCID, LinkedIn, SaaSHub" `sameAs` set called for in `CLAUDE.md`'s entity-loop rule, and was the first item queued in `docs/STATUS.md`'s "SEO / LLM visibility" section ("add SaaSHub to Organization and founder sameAs + test").
  - Verification standard: the repo's own `link-engine-data` branch (`latest.md`, dated 2026-12-26, written by `.github/workflows/link-engine.yml`'s own code-based `checkListing()` function, not a human claim) recorded this listing as `state: live` with the link back to ypnus.com `followed`. That is the same bar this file already uses for every other entry ("checked live on Dec 15, 2026").
  - Did **not** touch anything else from that link-engine report: the "New chances" (dead-link outreach opportunities) and the cold-outreach email template are out of scope for a nightly code change — they need a human to actually send something, and the template's NMLS mention is exactly the kind of license-number text this project currently keeps off the site until the owner supplies a verified number. Left alone, as instructed.
- **`src/lib/business-profile.test.ts`**: updated the `sameAs` assertion to match, with a comment explaining the verification source (mirrors the file's existing style for prior entries).

No application code, pricing, compliance copy, or anything in `docs/AUTONOMOUS_IMPROVEMENTS.md`'s denylist was touched.

## Gate results
Run in order on the exact changed state, nothing skipped:
1. `npm run lint` — **0 errors, 0 warnings**.
2. `npm run build` — succeeded, full route manifest generated, no errors.
3. `npm test` — **2559/2559 tests passed**, 0 failures, 0 skipped. (A baseline run on the clean pre-change tree was also 100% green, with the same 0-failure result, confirming the fix didn't rely on an already-broken suite.)

(Note: `node_modules` wasn't present at session start, so `npm install` ran first from the committed `package-lock.json`. As in prior nights, this produced a cosmetic `package-lock.json` diff — metadata only, no dependency changes — which was discarded with `git checkout -- package-lock.json` before committing. Only `src/lib/author.ts` and `src/lib/business-profile.test.ts` were committed.)

## What I looked at and found nothing worth changing
- **Sitemap/redirect audit** (`scripts/live-seo-check.mjs` against production, per `CLAUDE.md`'s sitemap guardrail): 577 URLs checked across every sitemap `robots.txt` advertises. Zero problems — every URL returns a direct `200` with matching canonical trailing slash and HTTPS.
- **`PAGE_SEO` title/description lengths**: 19 entries, all within the 60/155-character limits (confirmed programmatically, not by eye).
- **Missing `alt` text**: every `<Image>` component in `src/` that I could find has an `alt=` prop; no bare `<img>` tags.
- **`target="_blank"` without `rel`**: none found.
- **Common typos / doubled words** (recieve, seperate, "the the", etc.) across `src/content` and `src/app`: none found.
- **Dead-code/TODO markers**: the one real hit (`src/lib/ai/provider.ts`) is an intentional "how to extend this" doc comment, not a stale marker.
- Considered the dead-link "New chances" from the link engine's report (swapping competitor outreach targets in third-party blog posts), but that's outreach work for the owner to send, not a code change — correctly out of scope.

## Recommendations for a human (not acted on)
- `docs/STATUS.md`'s SEO queue item 2 ("confirm `/embed/calculator` snippet has a plain 'Powered by YPN USA' link and decide on an indexable share page") and item 3 (a dated "Mortgage Opportunity Index" report page, held until David reviews it live) are still open and need a judgment call, not a mechanical fix — left for a human.
- The link engine's "New chances" (dead-link outreach to third-party blog posts) and its daily cold-email draft are ready for a human to review and decide whether to send; nothing there is a site change.
- Everything else flagged in prior nights (License numbers / Linkable assets branches awaiting owner approval, compliance-wording PRs awaiting sign-off) is unchanged and correctly out of this run's scope.

## Commit
`c9f6f36` — pushed directly to `main` (no PR), per `docs/AUTONOMOUS_IMPROVEMENTS.md`.

## Live verification
Confirmed live. `https://ypnus.com/api/health` reported `build.commit: f34be3b` (unchanged, pre-run) at +4 minutes after pushing `917382b`, then `build.commit: 917382b`, `builtAt: 2026-12-27T10:54:22.860Z`, at +~12 minutes. No rollback — the auto-updater installed and kept both of tonight's commits (`c9f6f36` the code/test change, `917382b` the docs/report commit).
