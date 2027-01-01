# Autonomous nightly improvements (no human review before merge)

## Current scope (owner, Dec 31 2026 — supersedes "What it must never touch" below)

On 2026-12-31 the owner replaced the narrower "small fixes only" scope that
this document opened with (history kept below) with this, verbatim:

> Run ypnus.com on your own. Don't wait for me and don't ask me what to do
> next.
>
> Main goal: turn visiting mortgage loan officers (MLOs) into paying
> customers, then bring borrowers to each MLO's own ypnus.com page so they
> get leads and stay.
>
> Each time you run:
> 1. Check the live site, the sign-up steps and the MLO pages on a phone and
>    on a computer. Find what is costing the most sign-ups or borrower
>    leads.
> 2. Make the best improvement you can. Design, features, wording, SEO,
>    speed and code are all open to you, including big changes.
> 3. Before you change anything, save a restore point: a tagged version of
>    the code and a fresh copy of the data. Write down how to put it back.
> 4. Run the tests, put it live, and check it on the live site. If anything
>    breaks or sign-ups drop, put the old version back yourself, then try
>    another way.
> 5. Keep a change log: the date, what changed, why, the result, and the
>    restore point.
> 6. Tell me in two plain sentences what you did.
>
> Only stop for what a backup can't undo: spending money, charging or
> refunding customers, emailing or texting people, and deleting customer
> data. Never publish a license number I haven't verified, or a claim the
> site can't back up.

This replaces the "small, specific" scope limit in step 2 of "What the
nightly run is allowed to do" (below) — big changes, redesigns and new
features are in scope now, not just copy/SEO/accessibility polish — and it
replaces the file-path denylist in "What it must never touch" (below) with
the narrower stop-list quoted above.

**What still stands unchanged, because nothing here lifted it:**
- The hard constraints at the top of `CLAUDE.md` (brand name, audience,
  "ZIP code" wording, the four prices, AWS-only hosting, never adding
  David's own license number, author name) — these are the site's
  foundational identity and compliance rules, not part of the old nightly
  denylist, and the new wording's own stop-list ("never publish a license
  number I haven't verified, or a claim the site can't back up") is
  consistent with them, not a replacement for them.
- `docs/COMPLIANCE_MESSAGING.md` and `docs/CEREBRO_COMPLIANCE.md` and the
  Cerebro/borrower-data/messaging rules in `CLAUDE.md` — not mentioned in
  the new wording, and "big changes... open to you" does not read as
  license to loosen what Cerebro is allowed to say or do with borrower
  data. New or reworded compliance/licensing/pricing text still needs the
  owner's OK in the PR per `CLAUDE.md`'s own opening rule — but note that
  rule assumed a PR step; see "No PR step anymore" below for how that OK
  now has to work in practice.
- The one-case-stops-everything `ROLLBACK_FAILED` rule, and the deploy
  scripts themselves (`scripts/aws-install-release.sh`,
  `scripts/aws-auto-update.sh`, `scripts/hostinger-install-release.sh`) —
  the safety net a bigger-changes policy leans on harder, not less.
- `app/.env`, `hostinger/server-preamble.js`, anything holding a secret —
  spending money and charging/refunding are on the new stop-list, and
  nothing here could do either without secrets this run was never given
  access to anyway.

**No PR step anymore, so "needs the owner's OK in the pull request" means:**
for anything that still requires approval (new/reworded compliance,
licensing or pricing text, or anything on the "must never touch" items that
survive above), the right move is the same as the stop-list: do the
preparatory work, write up exactly what needs a yes and why, and leave it
undone in the day's report — not find a way to ship it unreviewed because
there's no PR to hold it.

**Restore points, this environment's actual constraint:** step 3 above says
"a tagged version of the code." In this session's sandboxed git setup,
`git push` of a tag ref (`refs/tags/...`) or any branch/ref **delete** is
rejected by the outbound proxy with HTTP 403 (confirmed 2027-01-01: normal
branch creation pushes fine; tag pushes and `--delete` do not, including via
`gh api` against `git/refs`, which the proxy also refuses for this purpose).
So the restore point for a night's change is a **pushed branch**, not a
tag: `git checkout -b restore-YYYY-MM-DD <commit-that-was-live>` then
`git push origin restore-YYYY-MM-DD`. To restore: `git checkout main && git
reset --hard restore-YYYY-MM-DD && git push origin main` (or open a PR from
the restore branch if `reset --hard` ever isn't wanted). These restore
branches accumulate since they can't be deleted from here; that's expected
— a human can delete old ones from GitHub directly once they're no longer
needed. For the data side of the restore point: confirm `backup.status` is
`"ok"` and `backup.lastSuccessAt` is under 2 hours old in
`https://ypnus.com/api/health`, and record that timestamp in the report;
if it's not fresh enough, change no code that writes or reshapes stored
data that night (an unattended run should never be the first thing to
touch data-shape code right after a backup gap).

## What the nightly run is allowed to do

1. Pull `main` fresh. Refuse to run on a dirty tree or if `main` doesn't match
   the live `build.commit` from `https://ypnus.com/api/health` (means a
   previous run is still rolling out, or something else is mid-deploy).
2. ~~Propose a **small, specific** set of changes...~~ Superseded 2026-12-31
   above: big changes, new features, design and copy are all in scope now.
   Still not in scope: anything on the "what still stands unchanged" list
   above, or the stop-list quoted at the top of this file.
3. Apply the change, then run, in order: `npm run lint`, `npx tsc --noEmit`,
   `npm run build`, `npm test` (`CLAUDE.md`'s documented order is lint,
   typecheck, tests, build — run typecheck and tests next to any file you
   touch as you go, and run the full `npm test` and `npm run build` before
   pushing, per `CLAUDE.md`). **Any failure aborts the run** — nothing is
   committed, nothing is pushed. Write the failure to
   `ops/daily-improvements/<date>.md` and stop.
4. If all pass, commit with a clear message and `git push origin main`
   directly. No PR, no approval wait — that absence is the point of this
   document existing, so it has to be earned by the gate in step 3.
5. Write `ops/daily-improvements/<date>.md` (and update `latest.md`) with:
   what changed and why, the lint/build/test results, the commit SHA, the
   restore point (branch name + data-backup timestamp), and (once available,
   a few minutes later) whether `/api/health` on production ever reported
   that commit or whether the auto-updater rolled it back.

## What it must never touch (history — narrowed by "Current scope" above)

This was the original, stricter denylist from the 2026-12-02 decision below.
As of 2026-12-31 it no longer applies as a blanket file-path ban — see
"Current scope" at the top of this file for what actually governs now (the
items under "what still stands unchanged" there are the parts of this list
that do still apply). Kept here for history, not as current instructions:

- `src/app/api/webhooks/**`, anything Stripe-related, `src/lib/repositories/**`
- `src/lib/territory-ledger.ts` and `src/app/api/territory/**` (ZIP locking —
  this is the product's core paid guarantee; a bug here is a billing dispute)
- Auth (`src/lib/auth*`), anything under `src/lib/entitlements*`
- `app/.env`, `hostinger/server-preamble.js`, any file holding a secret or key
- Compliance/legal copy: NMLS/DRE license numbers, `docs/COMPLIANCE_MESSAGING.md`
  and any page it governs, pricing figures shown to the public, the "what
  Cerebro never does" copy (it's a regulatory promise, not marketing copy)
- Database migrations, anything under `infra/aws/`, CI/CD workflow files
  (`.github/workflows/**`), and this document and the deploy scripts it
  depends on
- `scripts/aws-install-release.sh`, `scripts/aws-auto-update.sh`,
  `scripts/hostinger-install-release.sh` — the safety net itself

If a genuinely good idea needs one of the things on the current stop-list
(spending money, charging/refunding, emailing/texting people, deleting
customer data, an unverified license number, or a claim the site can't back
up), write it up in the day's report as something for a human to pick up —
do not find a workaround to do it anyway.

## The one case that stops everything

Production auto-install records a failed rollback as `ROLLBACK_FAILED` (exit
code 4 from `aws-install-release.sh` — the new build failed AND restoring the
previous one also failed). If a nightly run's own commit is the one that leads
to that state, or if `ypnusa-auto-update status` ever shows it for any reason,
**the next scheduled run must refuse to make or push any further change** and
instead write a report saying exactly that, until a human clears it. A stuck
site is not something another autonomous commit should try to fix.

## Reports

`ops/daily-improvements/<YYYY-MM-DD>.md`, one per run, plus `latest.md`
pointing at the most recent. These are the only record of what an unreviewed
change was and why — keep every one, don't prune the history.

## Superseded guidance

`docs/HANDS_OFF_OPERATIONS.md`'s "Any deployment or redeploy... requires
explicit user approval" line predates the AWS migration and both the
2026-12-02 and 2026-12-31 decisions above. For the scope above, this
document is the current rule.

It layers on top of infrastructure that already existed and is unchanged by
either decision: `scripts/aws-auto-update.sh` already polls GitHub every 10
minutes and installs any new `app-build-<sha7>` release with a pre-deploy
backup, a post-deploy `/api/health` check, and automatic rollback if that
check fails (see `aws/README.md`). This document only ever changed the
human-review step before merge; it has never changed the deploy/rollback
mechanics themselves.

## History

- 2026-12-02: the owner decided a scheduled AI session makes small, bounded
  improvements to this repo every night and merges straight to `main` with
  no human approval step, within the narrow denylist above.
- 2026-12-31: the owner replaced that scope with the broader, explicitly
  "big changes... open to you" wording quoted at the top of this file,
  narrowing the denylist to the short stop-list it contains instead. See
  "Current scope" above.
