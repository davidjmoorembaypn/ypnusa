# YPN USA build progress

**The current status lives in [`docs/STATUS.md`](STATUS.md). Read that first.** It is the
single source of truth for what is merged, what is live, what is open and what is next.

This file used to hold a running build and release log. It was last updated 2026-11-10 and
had gone stale, so the old build, release and "waiting to go live" notes were removed. Full
history is in git (`git log -- docs/PROGRESS.md`) and in the merged pull requests.

## Where to look

- Where the site is hosted and how it deploys: `aws/README.md` (host is the AWS EC2 box in
  us-east-2; merging to `main` publishes a release build that the server installs on its own).
- Live build: `https://ypnus.com/api/health`, field `build.commit`.
- Rules for unreviewed changes: `docs/AUTONOMOUS_IMPROVEMENTS.md`.
- Plans: `docs/plans/`.

## Standing rules

- Merging to `main` deploys the live site, so merge only on the owner's explicit yes.
- Update `docs/STATUS.md` after every PR or milestone.
