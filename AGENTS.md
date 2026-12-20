<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

## Cursor Cloud specific instructions

### Project overview

YPN USA product app (Next.js 16 App Router) for exclusive ZIP territories + AI borrower intake.

| Host | Role |
| --- | --- |
| `https://ypnus.com` | This app. WordPress is retired (Nov 2026); the whole site is served from here |
| `https://app.ypnus.com` | Resolves to the AWS host but 301s every request to `ypnus.com` (verified 2026-11-19); the app is served from `https://ypnus.com` |

Local demo state persists to `data/store.json`. ZIP code availability is answered from this app's own paid ledger (`src/lib/territory-ledger.ts`); there is no WordPress or other external lookup. See `hostinger/README.md` for the Hostinger standby.

### Running services

| Command | Purpose |
|---------|---------|
| `npm run dev` | Start dev server on port 3000 |
| `npm run lint` | ESLint (flat config, no args needed) |
| `npm run build` | Production build (uses Turbopack) |

### Key caveats

- The project uses **Next.js 16.3.8** with React 19 and Tailwind CSS 4. Consult `node_modules/next/dist/docs/` for API guidance rather than relying on training-data assumptions.
- No `.env` file is required; the app runs fully without environment variables. `INTAKE_EXTERNAL_WEBHOOK_URL` is optional for Zapier-style integrations.
- The file-based DB at `data/store.json` is auto-created on first write. It can be deleted to reset state.
- PostgreSQL is optional and off by default. Paid subscriptions and the ZIP code ledger go through `src/lib/repositories` (`subscriptionRepository()`, `territoryLedger()`); with no `DATABASE_URL` they use `data/store.json` as before. See `docs/POSTGRES_PHASE1.md`. `npm test` needs no database (tests use an in-process PostgreSQL).
- The event pipeline (`src/lib/events`: transactional outbox, daily rollups, monthly partitions) is also off by default and needs `DATABASE_URL` plus `YPN_EVENT_WORKERS`. When on, the app records sign-ins, leads, bookings, loan stages, ZIP code checks and plan changes through `src/lib/events/app-events.ts` (background, never blocking a request). See `docs/EVENT_PIPELINE.md`.
- The `package-lock.json` is the lockfile; use `npm install` (not yarn/pnpm/bun).

## Deploying app.ypnus.com (any agent or tool)

- **Production moved to AWS (verified 2026-10-15; deploy path documented 2026-10-16).** `app.ypnus.com` resolved to an AWS host (Apache on Amazon Linux), not Hostinger. **See `aws/README.md` for the host details, how to get a shell (SSM Session Manager — no SSH key, and not blocked by the org's quarantine SCP), and how to run `scripts/aws-install-release.sh` to deploy a new release.** Also read "Correction: where the app runs today" in `docs/AWS_MIGRATION.md` for migration history. To confirm a deploy, run `curl https://ypnus.com/api/health` and check `build.commit` (not `app.ypnus.com`, which now only redirects). The Hostinger steps below now only update the standby copy.
- Hostinger (standby): merge to `main`, let `.github/workflows/release-build.yml` publish `app-build-<sha7>`, then run `scripts/hostinger-install-release.sh` on the server (see `hostinger/README.md`). It verifies the checksum, keeps the previous release for rollback, and rolls back automatically if `/api/health` doesn't report the new `build.commit`.
- Never use hPanel's Node.js "Deploy"/"Rebuild", Hostinger's Node.js build API, or an uploaded archive for this app. On 2026-09-26 that replaced production with an old bundle (no California compliance pages, no `app/.env` loader) and deleted the installed releases.
- Secrets live only in `app/.env` on the server; `hostinger/server-preamble.js` loads them and is injected into every release bundle.

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
