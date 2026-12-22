# Aurora → RDS cutover runbook (Steps 2–4)

Moves the site's PostgreSQL database from the Aurora cluster `database-1` to the RDS instance `ypnus-pg`.
Written 2026-12-22. **Nothing in this file has been run.** The owner approves the window before Step 2 starts.

Everything here comes from [POSTGRES_PHASE1.md](POSTGRES_PHASE1.md), [OPERATIONS.md](OPERATIONS.md),
[aws/README.md](../aws/README.md) and `src/lib/persistence/schema.ts`. Commands run on the server through
SSM Session Manager ([aws/README.md](../aws/README.md)). **Never paste a database address, user name or password
into GitHub, a chat, an email or this file.** Settings are named below, never their values.

## Why this is a small job

The site is on step 3 of [POSTGRES_PHASE1.md](POSTGRES_PHASE1.md) (`/api/health`: `"ledger":"postgres"`,
`"subscriptions":"shadow"`). On that step **the data file (`store.json`) decides every payment and ZIP code
lock**, and PostgreSQL holds a copy. When the site starts with a database, it creates any missing tables and
copies the store in charge in full to the other one before it answers anything.

So the cutover moves no data by hand. It points the site at the empty `ypnus-pg`, restarts, and lets the site's
own start-up copy fill it from the data file. The data file keeps taking every write the whole time. No writes are
frozen, nothing has to be reconciled afterwards, and going back to Aurora is the same change in reverse.

What lives in PostgreSQL today (`schema.ts`):

| Migration | Tables | Where the truth is |
| --- | --- | --- |
| `0001_subscriptions_and_zip_claims` | `revenue_subscriptions`, `zip_claims`, `persistence_state` | The data file (copied in at start) |
| `0002_event_pipeline` | `events` (monthly parts), `event_keys`, `event_outbox`, `user_daily_metrics`, `territory_daily_metrics`, `revenue_daily_metrics`, `aggregation_state` | Only PostgreSQL. The event pipeline is off (`/api/health` `events.recording: false`, no workers), so these should be empty. Step 2.3 checks this. |
| (bookkeeping) | `schema_migrations` | Re-created at start |

**Users, loan officers, leads and chats are not in PostgreSQL at all.** They stay in the data file until Phase 2
([POSTGRES_PHASE1.md](POSTGRES_PHASE1.md) section 5), so the cutover does not touch them. What moves is the paid
plans (`revenue_subscriptions`) and the ZIP code ledger (`zip_claims`), both copied in from the data file.

**Why not DMS or dump/restore:** both would copy a copy. The data file is the truth on step 3, and the site
already knows how to fill an empty database from it and check the result. A `pg_dump` of Aurora is still taken as
an archive (3.4), and is the fallback only if 2.3 finds data that exists only in Aurora.

## Step 2 — Preconditions (any day before the window)

Every line must be true. If one is not, stop and tell the owner.

| # | Check | How | Pass |
| --- | --- | --- | --- |
| 2.1 | AWS past-due balance paid | Owner checks AWS Settings → Billing | Owner says yes |
| 2.2 | Data-file backups are healthy | `curl -s https://ypnus.com/api/health` | `backup.status` `ok`, `backup.offHost` `ok`, `ageHours` under 2 |
| 2.3 | The live database is Aurora and its event tables are empty | On the server, read only the host name part of `DATABASE_URL` in `/etc/ypnusa/app.env` (never print the line). Then, through `psql` with that setting, count rows in `events`, `event_outbox`, `event_keys` and the three `*_daily_metrics` tables | Host is the `database-1` cluster address; every count is `0`. **If any count is above 0, stop**: that data exists only in Aurora and needs `pg_dump`/`pg_restore` of those tables (owner decision). |
| 2.4 | `ypnus-pg` is ready | AWS console or CLI: instance `available`; same subnet group and security group as Aurora (`DISCOVERY.md` in the private infra repo says it is); automated backups on, with point-in-time restore of at least 7 days | All true |
| 2.5 | The site's login exists on `ypnus-pg` | From the server: connect with a `ypnus-pg` address for the site's own login (`ypnusa_app`) to database `ypnusa`, using the same certificate file (`DATABASE_CA_FILE`) | Connects. The login must own database `ypnusa` (the site creates its tables at start). |
| 2.6 | The concurrency tests pass against `ypnus-pg` | `POSTGRES_PHASE1.md` section 0, item 4, against a scratch database on `ypnus-pg` (for example `ypnusa_test`) | `postgres-concurrency.test.ts` and `sql-client.test.ts` all pass, none skipped |
| 2.7 | `psql` and `pg_dump` 17 are on the server | `psql --version`, `pg_dump --version` | 17.x (both databases are PostgreSQL 17.9). Needed for 2.3, the archive copy in 3.4 and the counts in 3.7. |
| 2.8 | PR #458 is still unmerged | `gh pr view 458 --json state` | `OPEN` |
| 2.9 | The data is clean | `/api/health` `database` part | `parityClean` `true`; `parityMismatches`, `unstorableRecords`, `refusedClaims`, `duplicateStripeSubscriptions`, `driftDetected` all `0` |

The new address goes into `/etc/ypnusa/app.env` only during the window, typed on the server. It is never saved
anywhere else.

## Step 3 — The window

### Length and what visitors see

- **Book 60 minutes.** The work is about 15 minutes: two restarts, the start-up copy, then counts and smoke tests.
  The rest is time to watch and room for one rollback. The data file is 2.3 MB (`/api/health` `storage.sizeMb`),
  so the start-up copy takes seconds.
- **Visitors see two short blips.** Each restart takes a few seconds, during which pages can fail to load (the same
  as a normal install). There is no maintenance page and none is needed, because writes are never frozen.
- **The site has no site-wide maintenance mode.** The only switch of that kind is Cerebro's kill switch, and this
  plan does not use it.
- **Payments keep working.** On step 3 the data file decides. A Stripe event that arrives during a restart is
  refused and Stripe sends it again.
- **Best time:** the quietest hour for loan officers and borrowers. Weekday business hours US time are the busiest,
  so a weekday evening after 9 pm Pacific (midnight Eastern) or a weekend morning is the likely choice. This has not
  been checked against analytics: see open question 3.

### 3.1 Freeze deploys

```bash
sudo ypnusa-auto-update pause
sudo ypnusa-auto-update status
```

No PR merges to `main` during the window.

### 3.2 Fresh backups

```bash
sudo /usr/local/sbin/ypnusa-backup pre-deploy
```

In the AWS console, take a manual snapshot of Aurora `database-1` named
`database-1-before-rds-cutover-<yyyy-mm-dd>`, and wait until it shows `available`.

### 3.3 Write down the starting point

```bash
curl -s https://ypnus.com/api/health
```

Note `build.commit`, `database.ledger`, `database.subscriptions` and `parityClean`.

### 3.4 Archive copy of Aurora (reference only)

`pg_dump` the live `ypnusa` database on Aurora to a custom-format file, saved where only root can read it
(for example `/var/lib/ypnusa/db-archive/aurora-<date>.dump`, `chmod 600`). This copy is **not** loaded into
`ypnus-pg`; it is kept in case a question comes up later. Delete it 30 days after Step 6.

### 3.5 First start on `ypnus-pg`, with the data file deciding everything

1. Copy the settings file first: `sudo cp -p /etc/ypnusa/app.env /etc/ypnusa/app.env.before-rds`. That copy
   holds the Aurora address for the rollback. It stays root-only and is deleted in Step 6.
2. Edit `/etc/ypnusa/app.env`:
   - `DATABASE_URL`: the `ypnus-pg` address for the `ypnusa_app` login and database `ypnusa`.
   - `YPN_LEDGER_STORE`: `shadow` (one step back from today's `postgres`, so the data file answers ZIP code
     checks until the new copy is proven).
   - `YPN_SUBSCRIPTION_STORE`: stays `shadow`.
   - `DATABASE_CA_FILE`: unchanged (`/etc/ypnusa/rds-us-east-2-bundle.pem` covers both, and both use the
     `rds-ca-rsa2048-g1` certificate authority).
3. Restart:

```bash
sudo systemctl restart ypnusa
sleep 20
curl -s https://ypnus.com/api/health
sudo journalctl -u ypnusa --since "5 minutes ago" | grep "\[persistence\]"
```

Pass: `database.configured` and `ready` are `true`; `ledger` `shadow`, `subscriptions` `shadow`; `parityClean`
`true`; `parityMismatches`, `unstorableRecords`, `refusedClaims`, `mirrorFailures` all `0`. The log shows the
tables being created and the copy finishing, with no errors. `ypnus-pg` is always on, so there is no cold-start
delay like Aurora's.

### 3.6 Back to step 3 values

Set `YPN_LEDGER_STORE` to `postgres` (`YPN_SUBSCRIPTION_STORE` stays `shadow`). Restart and check as in 3.5.

Pass: `ledger` `postgres`, `subscriptions` `shadow`, `parityClean` `true`, `ledgerRefreshFailures` `0`.

### 3.7 Row counts, old against new

With `psql`, count these on both databases. The numbers must match, except for rows written since 3.4
(look for a payment in the Stripe dashboard during the window):

- `revenue_subscriptions`
- `zip_claims` where `released_at is null` (live ZIP code locks)
- `zip_claims` (all)
- `schema_migrations` versions: `0001_subscriptions_and_zip_claims` and `0002_event_pipeline` on both

Both are also checked against the data file by the site's own comparison every 5 minutes (`parityCheckedAt`).

### 3.8 Smoke tests

| Test | Pass |
| --- | --- |
| `curl -s "https://ypnus.com/api/territory/check?zip=<a ZIP code the admin dashboard shows as locked>"` | Says claimed |
| Same with a ZIP code that is open | Says open |
| `https://ypnus.com/login`: request a sign-in link to the owner's address and open it | Signs in; the dashboard shows the right plan and ZIP code |
| Admin dashboard → plans | Same list and count as in 3.3 |
| `/api/health` after 10 minutes | Still `parityClean` `true`; `parityCheckedAt` recent; `driftDetected` `0` |

`build.commit` should not have changed: the cutover is a setting change, not a deploy.

### 3.9 Unfreeze deploys

```bash
sudo ypnusa-auto-update resume
```

### 3.10 Watch for 48 hours

Check `/api/health` the next morning and again after 48 hours: `ready` `true`, `parityClean` `true`,
`mirrorFailures` `0`, `ledgerRefreshFailures` `0`. Keep Aurora running untouched for this whole time.

## Step 4 — The switch is done when

- `/api/health`: `database.ready` `true`, `ledger` `postgres`, `subscriptions` `shadow`, `parityClean` `true`,
  `parityMismatches` `0`, `mirrorFailures` `0`, `ledgerRefreshFailures` `0`, `driftDetected` `0`.
- Every row count in 3.7 matches, and every smoke test in 3.8 passed.
- Aurora `database-1` shows no new connections after the restart in 3.5 (CloudWatch `DatabaseConnections`).

**Subscriptions stay `shadow`.** Moving them to `postgres` is step 4 of [POSTGRES_PHASE1.md](POSTGRES_PHASE1.md),
a separate change with its own checks. It is not part of the cutover and is not done here.

## Step 5 — Rollback

**Go back when, within the 48 hours:** `ready` is `false` for two checks in a row (more than a minute); or
`parityClean` is `false` twice; or `mirrorFailures` or `ledgerRefreshFailures` keep climbing; or a smoke test fails;
or a ZIP code check gives a wrong answer you can reproduce.

**How:**

1. `sudo ypnusa-auto-update pause`.
2. Put the Aurora `DATABASE_URL` back in `/etc/ypnusa/app.env`, from `/etc/ypnusa/app.env.before-rds`. Set
   `YPN_LEDGER_STORE` to `shadow` for the first start.
3. `sudo systemctl restart ypnusa`, then check as in 3.5. The data file decides, so the site copies it in full to
   Aurora at start: any payments taken on `ypnus-pg` reach Aurora too.
4. Once `parityClean` is `true`, set `YPN_LEDGER_STORE` back to `postgres`, restart, and check as in 3.6.
5. `sudo ypnusa-auto-update resume`, then tell the owner what failed.

**When rollback starts to lose data:** while `subscriptions` stays `shadow`, never. The data file holds every
payment and ZIP code lock, and either database can be filled again from it. Going back gets harder only after:

- **Aurora is deleted.** Do not delete it until Step 6 is done and the owner says so. Keep the final snapshot.
- **PR #458 is merged** (Step 6). Its `cerebro_*` tables exist only on `ypnus-pg`. They stay empty until the
  Cerebro worker is turned on, so nothing is lost if rollback happens before that.
- **Phase 1 step 4** (`subscriptions` `postgres`). From then on PostgreSQL decides payments, and a rollback has to
  hand its copy back to the data file first ([POSTGRES_PHASE1.md](POSTGRES_PHASE1.md) section 3).

## Step 6 — After the switch is done (Step 4 passed and 48 hours clean)

1. Confirm #458 is still current with `main` and its checks pass. Merge it (with the owner's approval) and wait for
   `/api/health` `build.commit` to show it.
2. Check that the tables exist on `ypnus-pg`: `cerebro_jobs`, `cerebro_daily_spend`, `cerebro_audit_log`, and that
   `schema_migrations` lists `0003_cerebro_jobs`. On the same restart, `ready` must still be `true`.
3. Update `docs/STATUS.md`: "RDS migration: Step 4 cutover done <date>, live database `ypnus-pg`; Aurora
   `database-1` kept until <date>."
4. Update the "Where the live server stands" part of [POSTGRES_PHASE1.md](POSTGRES_PHASE1.md): database `ypnus-pg`
   (RDS PostgreSQL 17.9, `db.t4g.micro`). The Aurora cold-start notes no longer apply.
5. Delete `/etc/ypnusa/app.env.before-rds` and, after 30 days, the archive dump from 3.4.
6. Aurora `database-1`: the owner decides when to delete it (open question 5). After that, the private infra repo
   re-checks databases and security groups before any Terraform import, as its README says.

## Cutover log (2026-12-22)

Run on 2026-12-22, 14:28-14:30 UTC (06:28 Pacific, earlier than the 9 pm window, at the owner's request), with the
owner approving each gate.

- Backups: Aurora snapshot `database-1-before-rds-cutover-2026-12-22`; data-file backups at 12:08 and 14:26 UTC
  (off-host copies in S3); Aurora archive dumps in `/var/lib/ypnusa/db-archive/`.
- `ypnus-pg` admin password: reset and stored as SecureString `/ypnusa/YPNUS_PG_MASTER_PASSWORD`.
- `ypnusa_app` login: already existed; new password set (sent as a SCRAM verifier, never as plain text);
  database `ypnusa` now owned by `ypnusa_app`. Its connection address is in root-only `/etc/ypnusa/ypnus-pg.env`.
- 3.5 and 3.6 passed; counts matched (5 `revenue_subscriptions`, 1 live `zip_claims`, migrations 0001-0002).
  `zip_claims.claimed_at` differs from Aurora by design (set at copy time; nothing reads it).
- Smoke tests passed: ZIP checks (locked and open), sign-in and dashboard (owner), admin plans (5), `feed.xml` 200,
  health after 10 minutes. Aurora shows 0 connections since the switch. Deploys resumed.
- `ledgerFallbacks` in `/api/health` counts ZIP checks answered from the data file while the in-memory copy was
  older than 2 minutes (after quiet periods). Harmless; `ledgerRefreshFailures` is what matters.

### Cleanup after the cutover (owner decides each)

1. Remove the temporary IAM inline policy `TEMP-rds-cutover-read-ypnus-pg-master-password` from
   `ypnusa-app-s3-backup-role` (it lets the server read only `/ypnusa/YPNUS_PG_MASTER_PASSWORD`).
2. Decide whether to delete `/ypnusa/YPNUS_PG_MASTER_PASSWORD` (the RDS admin password can be reset again from
   the console whenever needed).
3. Fix Parameter Store access for `ypnusa-load-secrets`: commands on the server run with no permission to read
   `/ypnusa/*`, so changed keys in Parameter Store do not reach the site. Needs a scoped `ssm:GetParameter` grant on
   `/ypnusa/*` for the role the script runs as.
4. Step 6 items above (after 48 hours clean): #458, `app.env.before-rds`, the dumps after 30 days, Aurora deletion.

## Owner decisions (2026-12-22)

| # | Decision |
| --- | --- |
| 1 | AWS past-due balance **not paid yet**. Payment planned Wednesday 2026-12-23. The cutover waits until it is paid (precondition 2.1). |
| 2 | Whether `ypnusa_app` and database `ypnusa` exist on `ypnus-pg` is **not known**. It is checked read-only as precondition 2.5, through SSM, not assumed. |
| 3 | Window: a weekday after 9 pm Pacific, 60 minutes. First choice Thursday 2026-12-24 after 9 pm, else Monday 2026-12-28; after AWS is paid and before January traffic. GA4 hourly traffic is checked first to confirm the quietest hour. |
| 4 | The owner watches. Claude runs the commands, and the owner says yes at each pass/fail check before the next step. |
| 5 | Aurora `database-1` keeps running for **7 days** after the cutover as the rollback. Its final snapshot is kept **30 days**, then deleted. |
| 6 | PR #458 is merged the same week, after the cutover has run **24 to 48 hours** clean. |
| 7 | Phase 1 step 4 (subscriptions to `postgres`) is planned as its own later change, after #458 has settled. Not in the cutover week. |

Effect on the steps above: rollback (Step 5) stays possible for the whole 7 days Aurora runs. Step 6.6 deletes
Aurora on day 7 and its final snapshot on day 30.

## Open questions only the owner can answer (answered above)

1. **Billing:** is the past-due AWS balance paid (precondition 2.1)?
2. **`ypnus-pg` set-up:** "Step 1 done" is recorded, but not what was set up. Does the `ypnusa_app` login exist
   on `ypnus-pg` with database `ypnusa`, and where is the `ypnus-pg` admin password kept?
3. **Window time:** which day and hour? Is there a time loan officers or borrowers use the site least that you
   know of, or should the analytics be checked first?
4. **Who runs it:** you with Claude on the call, or Claude alone with your approval at each pass/fail check?
5. **Aurora afterwards:** how long to keep `database-1` running after the switch (it costs money every hour), and
   whether to keep its final snapshot, and for how long.
6. **Cerebro afterwards:** should #458 be merged in the same week as the cutover, or later?
7. **Phase 1 step 4:** moving subscriptions from `shadow` to `postgres` is separate. Do you want it planned
   after the cutover, and when?
