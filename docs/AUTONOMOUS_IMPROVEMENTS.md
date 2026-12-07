# Autonomous nightly improvements (no human review before merge)

Decided 2026-12-02 by the site owner, explicitly: a scheduled AI session makes
small, bounded improvements to this repo every night and **merges straight to
`main` with no human approval step**. This document is what makes that safe
enough to run unattended, and what it is NOT allowed to touch.

It layers on top of infrastructure that already existed and is unchanged by
this decision: `scripts/aws-auto-update.sh` already polls GitHub every 10
minutes and installs any new `app-build-<sha7>` release with a pre-deploy
backup, a post-deploy `/api/health` check, and automatic rollback if that
check fails (see `aws/README.md`). Before this decision, the model was
"anything merged to main goes live in ~10 minutes, but a human reviews before
merge." This document removes the human-review step for the specific run
described below; it does not change the deploy/rollback mechanics themselves.

## What the nightly run is allowed to do

1. Pull `main` fresh. Refuse to run on a dirty tree or if `main` doesn't match
   the live `build.commit` from `https://ypnus.com/api/health` (means a
   previous run is still rolling out, or something else is mid-deploy).
2. Propose a **small, specific** set of changes — copy fixes, SEO metadata,
   broken links, accessibility fixes, small styling/polish, dead code removal,
   doc updates. Not a redesign, not a new feature, not a schema change.
3. Apply the change, then run, in order: `npm run lint`, `npm run build`,
   `npm test`. **Any failure aborts the run** — nothing is committed, nothing
   is pushed. Write the failure to `ops/daily-improvements/<date>.md` and stop.
4. If all three pass, commit with a clear message and `git push origin main`
   directly. No PR, no approval wait — that absence is the point of this
   document existing, so it has to be earned by the gate in step 3.
5. Write `ops/daily-improvements/<date>.md` (and update `latest.md`) with:
   what changed and why, the lint/build/test results, the commit SHA, and
   (once available, a few minutes later) whether `/api/health` on production
   ever reported that commit or whether the auto-updater rolled it back.

## What it must never touch

Treat these as a hard denylist, not a judgment call, regardless of how
compelling the proposed change seems:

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

If a genuinely good idea falls in this list, write it up in the day's report
as a recommendation for a human to pick up — do not find a workaround to
touch the file anyway.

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
explicit user approval" line predates both the AWS migration and this
decision. For the narrow, denylisted scope above, this document is the
current rule.
