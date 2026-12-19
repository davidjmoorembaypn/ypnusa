# Moving to PostgreSQL, Phase 1: paid plans and the ZIP code ledger

Phase 1 moves two things from the single data file (`store.json`) to a PostgreSQL database: the paid plans
(subscriptions) and the list of which ZIP code is locked by whom. Everything else stays in the data file for now.

It is built so that:

- **Nothing changes until a setting is switched.** With no database configured the site runs exactly as before.
- **There is no downtime and no data freeze.** Each step is one setting and a restart (the same few seconds as a
  normal install).
- **The data file stays as the fallback the whole time.** It receives a copy of every write, and rolling back is
  setting the value back.
- **A ZIP code cannot be sold twice.** In PostgreSQL the rule is enforced by the database itself, not only by the app.

Code: [src/lib/repositories](../src/lib/repositories) and [src/lib/persistence](../src/lib/persistence).

---

## 0. Before `DATABASE_URL` is set (pre-activation checklist)

Every line must be true. None of them is done by the code.

1. **A managed PostgreSQL 16 database exists** in the same AWS region as the app server (us-east-2), not
   reachable from the internet, with its security group allowing only the app server.
2. **Automated backups are on** for it, with point-in-time restore and at least 7 days kept, and one restore
   has been tried into a scratch database.
3. **Its certificate bundle is on the server** (for Amazon RDS, the regional bundle) and `DATABASE_CA_FILE`
   points at it.
4. **The concurrency tests have passed against that database** from a machine that can reach it:
   `TEST_DATABASE_URL=<address of a scratch database on the same server> npm test`, with
   `postgres-concurrency.test.ts`, `sql-client.test.ts` and `review-findings.test.ts` all passing (none skipped).
5. **The data-file backup is running**: `/api/health` shows `backup.status` = `ok`
   ([OPERATIONS.md](OPERATIONS.md) section 4).
6. **A fresh before-change backup is taken** just before the first restart with the setting:
   `sudo /usr/local/sbin/ypnusa-backup pre-deploy`.
7. **The site is on a build that includes PRs #217 and #220** (`build.commit` in `/api/health`) and the hand-over
   guard: the `database` part of `/api/health` lists `handoverBlocked`.
8. **Something will tell you when it goes wrong**: one of the alerts in section 4 is set up and has been seen to
   fire once (point it at a wrong keyword to try it).

---

## Where the live server stands (Nov 29, 2026)

- **Step 1 since Nov 29, 2026, 01:58 UTC.** `DATABASE_URL` and `DATABASE_CA_FILE` are set; both stores are on `json`.
- **Database:** Aurora PostgreSQL 17.9 cluster `database-1` (us-east-2), serverless v2, 0 to 2 capacity units,
  deletion protection on, 7-day point-in-time restore. A restore into a scratch cluster was tried on Nov 28 and worked.
- **Login:** the site uses its own login `ypnusa_app`, owner of the databases `ypnusa` (live) and `ypnusa_test`
  (scratch, for the concurrency tests). Its password was made on the server and exists only in `app.env`. The admin
  login's password stays in Secrets Manager (`ypnus/aurora-postgres/master`); the server has no access to it.
- **Certificate:** `/etc/ypnusa/rds-us-east-2-bundle.pem` (the RDS us-east-2 bundle).
- **Checklist item 4 passed on Nov 29** against `ypnusa_test`: `postgres-concurrency.test.ts` 6 of 6 and
  `sql-client.test.ts` 7 of 7 (the tests were bundled and run on the server, which can reach the database).
- **Cold start:** the cluster pauses after 5 idle minutes and takes 15 to 20 seconds or more to wake, longer than the
  connect limit (5 seconds), so the first connection after a pause fails (`database not ready: Connection terminated
  due to connection timeout`) and a later try succeeds. In steps 1 and 2 that is harmless. From step 4 a payment event
  that meets a sleeping database is retried a few times (section 2a) and, if the database is still not answering, refused
  with a 500 so Stripe sends it again. **Decision (Dec 2026): keep the minimum at 0 capacity units (auto-pause stays on)
  and accept Stripe's retry delay.** The threshold for changing that is in section 2a.

## 1. The three settings

They live in the server settings file (`/etc/ypnusa/app.env`, see [OPERATIONS.md](OPERATIONS.md) section 6).

| Setting | Values | What it does |
| --- | --- | --- |
| `DATABASE_URL` | a PostgreSQL connection address | Connects the site to the database. **Treat it as a password: it is never put in GitHub, a chat, an email or a document.** Without it the two settings below are ignored. |
| `YPN_LEDGER_STORE` | `json` (default), `shadow`, `postgres` | Which store answers "is this ZIP code open?" |
| `YPN_SUBSCRIPTION_STORE` | `json` (default), `shadow`, `postgres` | Which store decides and records payments and ZIP code locks. |

Optional: `DATABASE_CA_FILE` (path to the certificate bundle, needed for Amazon RDS), `DATABASE_POOL_SIZE`
(default 5), `DATABASE_STATEMENT_TIMEOUT_MS` (default 5000), `DATABASE_CONNECT_TIMEOUT_MS` (default 5000, was 3000). With `DATABASE_CA_FILE` set, any `sslmode` in
`DATABASE_URL` is ignored and the server's certificate is always checked against that file (the driver would
otherwise drop the file when the address names an `sslmode`, and the first connection to RDS would fail).

What the values mean:

| Value | Who decides | The other store |
| --- | --- | --- |
| `json` | The data file. | PostgreSQL is not read or written. |
| `shadow` | The data file. | PostgreSQL receives a copy of every write, and its answers are compared with the data file's in the background. A database problem never affects a visitor or a payment. |
| `postgres` | PostgreSQL. | The data file receives a copy of every write. If the database cannot be reached, ZIP code checks and dashboards keep answering from that copy, and a payment event is refused so Stripe sends it again later. |

Combinations that make no sense are corrected at start and logged (for example the ledger on `postgres` while
subscriptions are on `json`).

The tables are created automatically the first time the site starts with `DATABASE_URL` set. There is no script
to run on the server.

---

## 2. The steps, in order

After each step, wait for the check to pass before taking the next one. Do not skip a step.

| Step | `YPN_LEDGER_STORE` | `YPN_SUBSCRIPTION_STORE` | Stay here | Check before moving on |
| --- | --- | --- | --- | --- |
| 1. Connect | `json` | `json` | 1 day | `database.configured` and `database.ready` are `true` |
| 2. Shadow | `shadow` | `shadow` | 7 days, including at least one real payment | `parityClean` is `true`; `mirrorFailures`, `readMismatches`, `ledgerMismatches`, `driftDetected` are `0`; `unstorableRecords`, `refusedClaims` and `duplicateStripeSubscriptions` are `0` (fix the data until they are: step 4 will not start otherwise) |
| 3. Ledger first | `postgres` | `shadow` | 3 to 5 days | same as step 2, and `ledgerRefreshFailures` is `0` |
| 4. Subscriptions second | `postgres` | `postgres` | from here on | `ready` is `true` and `handoverBlocked` is `false`; `parityClean` is `true`; `writeFailures` is `0` |

To take a step:

1. Edit `/etc/ypnusa/app.env` and set the two values for that step.
2. Restart the site:

```bash
sudo systemctl restart ypnusa
```

3. Check it:

```bash
curl -s https://ypnus.com/api/health
```

### 2a. When PostgreSQL is in charge (step 4): a sleeping or unreachable database

Only payment-flow reads and writes (the Stripe webhook, `claimReplacementZip`) are affected; ZIP code checks and dashboards
keep answering from the data file's copy as before. When PostgreSQL decides:

1. A request finds the database unreachable (asleep, restarting, connection dropped). It tries again, up to **3 tries in
   all**, waiting about 0.4 s and then 0.8 s, each wait plus 0 to 30% at random (so retries do not line up), and never
   starting a new try that would pass **12 seconds** in total. Each try that has to connect waits up to 5 seconds.
2. A statement the database rejects (a bad value, a stale write) is **not** retried: the answer would not change.
3. If every try fails, the request is **refused** (`DatabaseUnavailableError`, which the webhook answers with a 500), so
   Stripe sends the event again. **It never falls back to deciding from the data file**: that would split the two stores.
4. Repeating a write is safe: saves are upserts, and a write decided from an expected copy is refused as stale if an
   earlier try had in fact committed, so the event is read and decided again and finds it already done.

`connectionRetries` in `/api/health` counts the retries; `writeFailures` counts the requests refused after the last try.

**When to pay to keep the database awake.** Keep the minimum at 0 capacity units until the production numbers say
otherwise. Raise it to **0.5 capacity units** (always on; costs money every hour) if **any** of these holds over a week
on step 4, after the first week of settling in:

- `writeFailures` is above **3** (more than 3 payment events refused in a week), or
- `connectionRetries` is above **a fifth of the Stripe payment events that week** (count them in the Stripe dashboard), or
- Stripe's dashboard shows a webhook delivery to `/api/webhooks/stripe` that took longer than **1 hour** to succeed, or a
  customer reports a payment that did not show up on their dashboard within a few minutes.

These are starting numbers; change them in this file when real traffic shows better ones. Change the minimum in the AWS
console (RDS, the cluster, Modify, Serverless v2 capacity range): no code change or restart.

The `database` part of the answer:

| Field | Healthy value | What it means |
| --- | --- | --- |
| `configured` | `true` | `DATABASE_URL` is set. |
| `ready` | `true` | Connected, tables in place, and the two stores brought in line since the last restart. `false` for more than a minute means the database cannot be reached. A database that sleeps when idle (Aurora Serverless with a minimum capacity of 0) takes 15 to 20 seconds to wake, so `false` is normal for the first half minute after a restart: the site tries again every 30 seconds until it answers. |
| `ledger`, `subscriptions` | the step you are on | The values in use. If they differ from what you set, the server log says why. |
| `parityClean` | `true` | Both stores hold the same plans and the same locked ZIP codes. `null` in step 1. |
| `parityMismatches` | `0` | How many records or ZIP codes differ. The server log lists them. A difference found by the 5-minute comparison is repaired by copying again from the store in charge, so a number that stays above `0` is something a copy cannot fix (a plan only the other store holds, or one it cannot store) and needs a person. |
| `driftDetected` | `0` | Differences the 5-minute comparison found after start-up, counted before they were repaired. Above `0` means something changed one store without going through the site (a hand edit, a restored backup, a bug). Find out what before taking the next step. |
| `parityCheckedAt` | within the last 5 minutes | When the two stores were last compared. They are compared at every start and every 5 minutes while PostgreSQL is kept in step (steps 2 to 4). |
| `mirrorFailures` | `0` | Copies to the other store that failed since the last restart. They are re-copied automatically; a number that keeps climbing means the database is unstable. |
| `writeFailures` | `0` | Payment events refused because PostgreSQL was in charge (or, after a rollback, still owed its hand-over) and unreachable, after the bounded retries of section 2a. Stripe sends each one again. |
| `connectionRetries` | `0`, or a few after a quiet spell | Payment-flow tries that found PostgreSQL asleep or unreachable and tried again (section 2a). Many of them is the signal to raise the minimum capacity. |
| `dataFileBehind` | `false` | On step 4 only: the data file's copy of a payment could not be written to disk. It is re-copied on the next payment; `true` that stays means the server's disk needs attention. |
| `readMismatches`, `ledgerMismatches` | `0` | Times the two stores gave different answers to the same question in shadow mode. |
| `ledgerFallbacks` | a slow rise is normal | Times a ZIP code check was answered from the data file because PostgreSQL's copy of the list was missing or more than two minutes old. The copy is reloaded only when something asks, so on a quiet site the first check after a lull is counted here although nothing is wrong (about 6 to 8 an hour on 13 Dec 2026). It is not a reason to roll back. |
| `ledgerRefreshFailures` | `0` | Times reloading that list from PostgreSQL failed. This is the number that shows the database is not answering ZIP code checks. |
| `handoverBlocked` | `false` | `true` on step 4 means PostgreSQL was told to take charge and refused: the copy from the data file left plans it could not store, or ZIP code claims it refused. `ready` stays `false` and payment events wait (Stripe sends them again). See section 3. |
| `unstorableRecords` | `0` | Plans the last full copy could not store in the other store (for example an unreadable date). The server log names them. |
| `refusedClaims` | `0` | ZIP code claims the last full copy to PostgreSQL refused because another officer already holds that ZIP code there. In the data file two plans list the same ZIP code. The first keeps it; a person decides what the second gets. |
| `duplicateStripeSubscriptions` | `0` | Stripe subscriptions with more than one plan record. Cancel the extra record before step 4. |
| `latencyMs` | see section 4 | How long PostgreSQL writes, reads and copies have taken since the last restart: `count`, `avgMs`, `maxMs`, `lastMs` for each. |

Server log lines from this work start with `[persistence]`:

```bash
sudo journalctl -u ypnusa --since "1 hour ago" | grep "\[persistence\]"
```

---

## 3. Rolling back

Rolling back is setting the previous step's values and restarting. Nothing is lost in either direction: at start,
the store that was in charge is copied in full to the other one before the newly chosen store decides anything.

| You are on | Go back to | When |
| --- | --- | --- |
| Step 4 | Step 3 (`postgres` / `shadow`) | `handoverBlocked` is `true`; or `writeFailures` climbs for 15 minutes while `ready` is `true`; or `latencyMs.postgresWrite.avgMs` stays over 2000 for 15 minutes; or a payment locked the wrong ZIP code or none. |
| Step 3 | Step 2 (`shadow` / `shadow`) | A ZIP code check gives a wrong answer you can reproduce; or `ledgerRefreshFailures` climbs for 30 minutes while `ready` is `true`; or `driftDetected` keeps rising. |
| Step 2 | Step 1 (`json` / `json`) | `mirrorFailures` climbs for a day; or `unstorableRecords` or `refusedClaims` cannot be fixed yet. Nothing a visitor sees depends on step 2. |
| Any step, database gone for good | remove `DATABASE_URL` | The data file has a copy of every write and takes over alone. |

After a rollback, run the health check and confirm `parityClean` is `true` (or `null` on `json`).

Rolling back from step 4 while the database is down: payment events are refused (Stripe sends them again)
until the database is reachable and its copy has been handed over to the data file. This is on purpose:
an event the data file accepted before the hand-over would be overwritten by the database's older copy.
The data file keeps its own note of this in `persistence-authority.json` beside `store.json`. Removing
`DATABASE_URL` entirely skips the wait, and the data file then decides from the copy it has.

**If step 4 will not start (`handoverBlocked` is `true`).** PostgreSQL would have been missing a plan or a ZIP
code lock that the data file has, and could have sold a held ZIP code again, so it did not take charge. The data
file is still the truth and nothing was lost, but payment events wait while the setting says `postgres`.

1. Go back to step 3 and restart. Payments flow again at once: the data file was in charge all along.
2. Read what was refused:

```bash
sudo journalctl -u ypnusa --since "1 hour ago" | grep "left work for a person"
```

3. Fix each one in the admin dashboard (a plan with an unreadable date, two plans holding the same ZIP code).
4. Wait for `unstorableRecords` and `refusedClaims` to read `0`, then take step 4 again.

The hourly, daily and before-install backups of the data file continue unchanged through every step
([OPERATIONS.md](OPERATIONS.md) section 5), and they still contain the plans and ZIP code locks.

---

## 4. Monitoring

Nothing alerts by itself: set up one of these before step 2.

- **Simplest:** an uptime monitor with a keyword check on `https://ypnus.com/api/health`, every 5 minutes, alerting
  when the page does not contain `"parityClean":true` (steps 2 to 4) or contains `"handoverBlocked":true`.
- **On AWS:** the database's own alarms for CPU, free storage, connections and "instance not available".

| What to watch | Where | Alert when | First action |
| --- | --- | --- | --- |
| Dual-write failures | `mirrorFailures`, `dataFileBehind` | `mirrorFailures` above 0 and climbing; `dataFileBehind` `true` for 2 checks | Check the database's status, or on step 4 the server's disk. Nothing a visitor sees depends on it in steps 2 and 3. |
| Write latency | `latencyMs.postgresWrite` | `avgMs` over 500, or `maxMs` over 3000 | Check database CPU and connections. Stripe expects a quick answer to every webhook. |
| Read latency | `latencyMs.postgresRead` | `avgMs` over 250 | Same. |
| Copy latency | `latencyMs.mirror` | `avgMs` over 3000 on step 4 | The data file is getting large: see `storage.sizeMb`. |
| Drift | `driftDetected`, `parityClean` | `driftDetected` above 0, or `parityClean` `false` twice in a row | Read the log line that lists the differences. Do not take the next step. |
| Failed comparisons | `readMismatches`, `ledgerMismatches`, `parityCheckedAt` | either count above 0, or `parityCheckedAt` older than 15 minutes | The second means comparisons are not running: check `ready`. |
| PostgreSQL availability | `ready`, `writeFailures`, `ledgerRefreshFailures` | `ready` `false` for 2 checks; `writeFailures` above 0; `ledgerRefreshFailures` rising | Section 3. |
| Cold starts | `connectionRetries`, `writeFailures` | See the thresholds in section 2a | Raise the database's minimum capacity to 0.5. |
| Refused hand-over | `handoverBlocked` | `true` | Section 3. Payments are waiting. |
| Stripe | Stripe dashboard, webhook deliveries | any delivery failing for over 1 hour | The site is refusing events: find out which of the above is the cause. |

`latencyMs` counts from the last restart. The thresholds are starting points from a rehearsal on one machine, not
measurements from the live database: adjust them after the first week on step 2.

---

## 5. What Phase 1 does not do

- Borrower leads, accounts, loan officers and chats stay in the data file. They move in Phase 2.
- Dashboards and reports that list plans still read the data file's copy. That copy is updated on every write,
  so they stay correct on the one server the site runs on today.
- The site still runs on one server. Running two at once needs Phase 2.
- The data file is not removed. It is removed only after Phase 2, once every reader has moved.

---

## 6. For developers

- Callers use the interfaces in `src/lib/repositories/types.ts` (`SubscriptionRepository`,
  `TerritoryLedgerRepository`) through `subscriptionRepository()` and `territoryLedger()`. The payment path
  (`src/lib/fulfillment.ts`, `claimReplacementZip`) already does.
- `src/lib/repositories/contract.test.ts` runs one set of behaviour tests against both stores. Any change to who
  gets a ZIP code must pass on both.
- Schema changes go in `src/lib/persistence/schema.ts` as a new entry. Never edit one that has shipped.
- Tests use an in-process PostgreSQL, so `npm test` needs no database. The tests that need two real connections
  at once (`postgres-concurrency.test.ts`) run when `TEST_DATABASE_URL` points at a PostgreSQL server; CI starts one.
- The older `migrations/001-003*.sql` files are an earlier draft of the whole schema. They were never applied and
  are not used by Phase 1.
