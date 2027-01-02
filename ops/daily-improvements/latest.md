# Nightly autonomous run — 2027-01-02

Under the owner's 2026-12-31 broader authorization ("Run ypnus.com on your
own... big changes... open to you"). See `docs/AUTONOMOUS_IMPROVEMENTS.md`.

## Pre-flight checks
- `git status` on a fresh `main`: clean. `main` HEAD `d9e55e3` matched live
  `build.commit` from `https://ypnus.com/api/health` (also `d9e55e3`): no
  previous run mid-deploy, no `ROLLBACK_FAILED`.
- `/api/health`: `ok: true`, `backup.status: "ok"`, `backup.lastSuccessAt`
  0.3–0.7h old throughout pre-flight (well under the 2h bar) — data restore
  point confirmed fresh.
- `npm ci` (fresh `node_modules`), Node v22.24.0 (>= required 20.9).

## Site check (phone + desktop)
Screenshotted the home, pricing, claim-territory, check-zip, features and
cerebro pages at 390×844 (phone) and 1440×900 (desktop). Walked the ZIP
check → sign-up path live (ZIP 93618, "Explore Free" → `/login`): last
night's ZIP-on-signup fix is live and working. Checked sitemap (594 URLs,
all direct 200s, no redirects) and internal links on key pages: clean.
Measured page timing under throttled mobile conditions (4x CPU, ~1.5 Mbps):
TTFB 180–420ms, DOMContentLoaded under 1s on home/pricing/claim-territory —
no speed problem found.

**What was costing both sign-ups and lead-quality impressions:** the
site-wide floating "Ask Cerebro" launcher (bottom-right pill on every
public page) is supposed to step aside — become invisible and
untappable — whenever it would otherwise sit on top of the ZIP code
check card, per its own code comment ("no card can land on the ZIP code
check"). Measuring its actual position against the ZIP card's on
`/claim-territory` at phone width found it did not: the 44×44 launcher
overlapped the "Check ZIP code" button by about 23×33px, fully visible
and tappable on top of it — the single primary action on a page built
entirely around checking a ZIP code.

Tracing the cause: the launcher's avoidance only ever worked on the
homepage. Its ZIP card there carries `id="claim"`; every other page that
reuses the same `TerritoryClaim` or `ZipDemandCheck` ZIP-check card
(`/claim-territory`, `/pricing`, `/check-zip`, and every state, metro,
market and compare page) does not, and those cards were never marked with
the widget's own `data-cerebro-avoid` opt-in either.

## Changes made (two commits, deployed in order; the first alone did not work)

1. **Commit `d4f6496`** — marked `TerritoryClaim`'s and `ZipDemandCheck`'s
   own root card `data-cerebro-avoid`, so every page that renders them
   opts in to the widget's existing avoidance, with no per-page changes.
   Deployed and re-checked live: the marker was present in the rendered
   HTML, but the launcher still sat on the button, fully visible.

2. **Commit `a57fa40`** — found why: the widget's effect did
   `const card = document.getElementById("claim"); if (!card) return;`
   *before* ever querying `data-cerebro-avoid` — so on every page
   without `id="claim"` (every page but the homepage), it returned before
   the new marker could matter at all. Fixed the effect to treat
   `id="claim"` as one optional item to avoid, bailing out only when
   there is truly nothing to avoid (no `id="claim"` and no
   `data-cerebro-avoid` element). This is the fix that actually changes
   live behavior; commit 1 was a necessary but, on its own, inert step.

Touches only the one shared widget component and the two shared ZIP-check
card components; no pricing, territory-locking, compliance, Stripe, or
auth code touched.

New test: `src/components/zip-card-avoids-assistant.test.ts` — asserts
both cards carry `data-cerebro-avoid`, and (as a regression guard against
exactly the bug found above) that the widget's effect no longer returns
early before checking `data-cerebro-avoid`.

## Gate results (run twice, once per commit; both clean)
1. `npm run lint` — clean, no errors or warnings.
2. `npx tsc --noEmit` — clean.
3. `npm test` — **2928/2928 tests passed** (818 suites), 0 failed, 0 skipped.
4. `npm run build` — succeeded, full route manifest generated, no errors.

## Live verification (after each deploy)
- `/api/health` `build.commit` matched each pushed commit within ~6–10
  minutes of the push (`d4f6496` in ~6 min; `a57fa40` in ~10–12 min, the
  GitHub Actions release build for it taking a little over 4 minutes on
  top of the usual wait). `ok: true`, `backup.status: "ok"` and
  `backup.lastSuccessAt` under 0.2h throughout; no `ROLLBACK_FAILED`.
- After `d4f6496`: confirmed the marker was live in the rendered HTML, but
  measured the launcher's computed style on `/claim-territory` (phone
  width) and found it still `opacity: 1`, `pointer-events: auto` —
  i.e. still fully on top of the button. This is what led to commit 2
  rather than stopping here and calling it done.
- After `a57fa40`: re-measured the same launcher on `/claim-territory`.
  It is now `opacity: 0`, `pointer-events: none`, `aria-hidden="true"`,
  `tabindex="-1"` while positioned over the ZIP card — invisible and
  untappable, not just visually behind it. Checked for a regression by
  scrolling `/claim-territory`, `/` and `/pricing` to the top: the
  launcher is hidden wherever the ZIP card genuinely occupies that
  screen position on any of the three, and visible on `/pricing` at the
  top (where the card is further down the page) — consistent with the
  intended design, not a new always-hidden bug.

## Restore point
- Code: branch `restore-2027-01-02`, pushed before any change, at commit
  `d9e55e3` (the commit live in production at the start of this run).
  To revert: `git fetch origin && git reset --hard origin/restore-2027-01-02
  && git push origin main --force-with-lease` (or simpler, since both
  changes are additive and isolated: `git revert a57fa40 d4f6496` on top
  of current `main` and push that).
- Data: server's own hourly backup, confirmed `ok` and 0–0.7h old at every
  check during this run (most recent confirmed-fresh read:
  `2027-01-02T11:06:14.397Z`, age 0h).

## Nothing on the stop list
No spending, charging, refunding, emailing, texting, customer-data
deletion, license numbers, or unsupportable claims touched.
