# Event pipeline: outbox, daily rollups, partitions

A record of what happens in the product (a lead created, a loan funded, a plan started), kept in PostgreSQL,
published to an AWS event bus, archived to S3, and rolled up into daily totals per loan officer and per ZIP code.

**It is off.** With no settings changed the site behaves exactly as before: the tables are created the next time
the site starts with `DATABASE_URL` set, and nothing reads or writes them.

Once it is switched on (section 3), the app records these as they happen:

| What happened | Event | Counted in |
| --- | --- | --- |
| A loan officer signed in | `user.login` | logins |
| A borrower lead was created | `lead.created` | leads, per officer and per ZIP code |
| A borrower booked a call | `lead.appointment.booked` | appointments |
| A lead reached "contacted" | `lead.contacted` | contacts |
| A lead reached "application" | `loan.application.completed` | applications |
| A lead reached "closed" | `loan.funded` | funded loans |
| Any other move between loan stages | `loan.stage.changed` | stored and published, not counted |
| A loan officer sent Cerebro a message | `cerebro.prompt` | AI interactions |
| Someone checked whether a ZIP code is open | `territory.viewed` | views, per ZIP code |
| A plan became active (paid) | `subscription.started` | plans started, monthly revenue |
| A paid plan was cancelled | `subscription.cancelled` | plans cancelled, monthly revenue |
| A trial started, or ended without paying | `subscription.trial_started`, `subscription.trial_cancelled` | stored and published, not counted |

A plan that is paused for non-payment counts as cancelled, and as started again when it is paid. Plan events
carry the plan's monthly price: its own when it has one (yearly plans, add-ons), otherwise its tier's.

An event carries ids and a ZIP code. It never carries a borrower's name, email, phone number, or anything
they typed, and a Cerebro event never carries the message.

Code: [src/lib/events](../src/lib/events). Tables: `0002_event_pipeline` in
[src/lib/persistence/schema.ts](../src/lib/persistence/schema.ts). AWS resources:
[infra/aws/events.tf](../infra/aws/events.tf).

---

## 1. How it works

```
the app, inside the business write's transaction
   └─ recordEvent ──► events          (one month per partition)
                  └─► event_outbox    (waiting to be published)

the app, after a write to the data file (leads, bookings, sign-ins, loan stages)
   └─ emitEvent ──► a small in-memory queue ──► the same two tables, in the background

outbox worker   ──► claims rows (for update skip locked) ──► event bus ──► Firehose ──► S3 archive
metrics worker  ──► events ──► user_daily_metrics, territory_daily_metrics, revenue_daily_metrics
maintenance     ──► creates month partitions ahead, removes delivered outbox rows, drops old months
```

The workers run inside the site's own server process. Each one is safe to run on several servers at once, so
there is no separate worker service to deploy, no scheduler and no leader to elect:

| Worker | What keeps two servers from doing the same work |
| --- | --- |
| `outbox` | Each worker locks the rows it picks; the others skip locked rows instead of waiting (`for update skip locked`). |
| `metrics` | A database lock per day being rebuilt. A server that does not get it does nothing. |
| `maintenance` | A lock on the table being changed, with a 5 second limit so it never queues in front of writers. |

---

## 2. Settings

In the server settings file (`/etc/ypnusa/app.env`, see [OPERATIONS.md](OPERATIONS.md) section 6). All of them
need `DATABASE_URL` ([POSTGRES_PHASE1.md](POSTGRES_PHASE1.md)); none of them depends on `YPN_LEDGER_STORE` or
`YPN_SUBSCRIPTION_STORE`.

| Setting | Values | What it does |
| --- | --- | --- |
| `YPN_EVENT_WORKERS` | empty (default), or any of `outbox`, `metrics`, `maintenance`, or `all` | Which workers this server runs. Empty: none. With any worker on, the app also records its events. |
| `YPN_EVENT_RECORDING` | `on` or `off` | Only to differ from the line above: `off` runs workers without recording, `on` records with no worker (events then wait). |
| `YPN_EVENT_BUS` | the event bus name or ARN | Where the outbox worker publishes. Without it the outbox worker does not start and events wait. |
| `YPN_EVENT_BUS_REGION` | an AWS region | Only when the bus is in another region than the server. |
| `YPN_EVENT_SOURCE` | default `ypnus.app` | The `source` on every published event. The publish permission matches on it. |
| `YPN_METRICS_TIMEZONE` | a time zone name, default `UTC` | What "a day" means in the rollups. `America/New_York` puts a 9pm Eastern event on that evening's day. |
| `YPN_EVENT_RETENTION_MONTHS` | empty (default), or a whole number from 1 | Months of events kept in PostgreSQL after the current one. Empty: keep everything. |
| `YPN_EVENT_REPLAY_DEAD` | `true` | At the next start, puts every given-up event back in the queue. Remove it afterwards. |

A setting that cannot be used as written is corrected at start and logged. Log lines start with `[events]`:

```bash
sudo journalctl -u ypnusa --since "1 hour ago" | grep "\[events\]"
```

---

## 3. Turning it on

1. `DATABASE_URL` is set and `/api/health` shows `database.ready` = `true`.
2. The event bus and archive exist (section 7) and the server may publish to the bus.
3. Set `YPN_EVENT_WORKERS=all` and `YPN_EVENT_BUS=<bus name>` in the settings file.
4. Restart the site:

```bash
sudo systemctl restart ypnusa
```

5. Check it:

```bash
curl -s https://ypnus.com/api/health
```

**A database that sleeps.** A database set to pause when idle (Aurora Serverless with a minimum capacity of 0)
takes 15 to 20 seconds to wake. Nothing is lost while it does: events wait in memory and the workers try again
every half minute. But the workers ask the database for work every few seconds, so with the pipeline on it
never goes idle and never pauses. Running the pipeline means paying for the database around the clock.

Turning it off again is removing `YPN_EVENT_WORKERS` and restarting. Recorded events stay in the outbox and
are published when the worker is next started.

---

## 4. What `/api/health` shows

The `events` part of the answer. Counts and times only.

| Field | Healthy value | What it means |
| --- | --- | --- |
| `workers` | the workers you set | Empty means the pipeline is off. |
| `recording` | `true` | The app is recording its events. |
| `queued` | `0` | Events held in memory because the database was busy or unreachable. They are written when it is back. |
| `dropped` | `0` | Events not recorded: more than 1,000 were waiting, or one was refused as invalid (the log says which kind). |
| `ready` | `true` | Connected, tables in place, this month's partition created. |
| `pending` | low, not climbing | Events waiting to be published. Climbing: the bus is unreachable or the server may not publish to it. |
| `oldestPendingSeconds` | under a few minutes | How long the oldest waiting event has waited. |
| `dead` | `0` | Events given up on after 8 attempts. They are kept, and replayed with `YPN_EVENT_REPLAY_DEAD=true`. |
| `lastPublishedAt` | recent, when events are being recorded | When an event was last published. |
| `metricsThrough` | yesterday | The last complete day in the rollups. |
| `failures` | `0`, or not climbing | Worker passes that failed since the last restart. |

---

## 5. What is guaranteed, and what is not

- **An event recorded with `recordEvent` exists exactly when its business write does.** The event, its outbox
  row and its idempotency key are written by one statement, in the caller's transaction.
- **The events the app records today are best effort.** Leads, bookings, sign-ins, loan stages and (until the
  move to PostgreSQL is finished) plans are written to the data file, which cannot share a transaction with
  PostgreSQL. Their events are written just after, in the background, and never slow down or fail what the
  visitor was doing. An event is lost if the server stops in the moment between the two, or if the database
  stays unreachable while more than 1,000 events wait. `dropped` in `/api/health` counts the second case.
- **The same idempotency key is recorded once**, even when a retry carries a different time, for as long as
  the event is kept. With a keep period set, a key is removed with its event, so a retry arriving later than
  the keep period is recorded as new. With no keep period, keys are kept for good.
- **Publishing is at least once, not exactly once.** A server can publish an event and stop before marking it;
  the event is then published again. Whatever reads the bus or the archive de-duplicates on the event `id`.
- **Order is roughly oldest first, not strict.** With more than one server publishing, two events can swap.
  Use each event's `time`, not its arrival order.
- **A failed publish is retried** after 30 seconds, then 1, 2, 4... minutes, at most an hour apart, 8 attempts
  in all. Then the event is kept as given up on, never deleted.
- **A server that stops mid-publish loses nothing.** Its claims are taken back after 5 minutes.
- **A day's rollup is rebuilt as a whole**, so running it twice gives the same rows. Yesterday and the day
  before are rebuilt every hour to pick up events recorded late. An event recorded more than two days late is
  stored and published, but its day's totals are not rebuilt.
- **A month is dropped only after every event in it was published.** A month with an event still waiting is
  kept past its keep period, and the log says so.
- **No borrower personal data in an event.** `recordEvent` refuses a payload value that looks like an email
  address or a long number, and anything over 8 KB. Events carry ids, not people.

---

## 6. For developers: recording an event

The events in the table at the top are emitted from [src/lib/events/app-events.ts](../src/lib/events/app-events.ts):
one small function per event, called from the one place each thing happens. To add an event for a write that
lives in the data file, add a function there and call it after the write. It returns at once and never throws.

For a write that lives in PostgreSQL, record the event inside the write's own transaction instead:

```ts
import { recordEvent } from "@/lib/events/record";
import { COUNTED_EVENTS } from "@/lib/events/types";

await client.transaction(async (tx) => {
  await saveTheLead(tx, lead);
  await recordEvent(tx, {
    idempotencyKey: `lead-created:${lead.id}`,
    type: COUNTED_EVENTS.leadCreated,
    source: "web",
    userId: lead.loanOfficerId,
    entityType: "lead",
    entityId: lead.id,
    territoryId: lead.zip,
  });
});
```

- Pass the transaction of the business write. Outside a transaction the event is still written atomically,
  but it is no longer tied to the write it describes.
- Only writes that already live in PostgreSQL can be tied to an event this way. Leads, sign-ins and chats are
  still in the data file until Phase 2, so their events go through `emitEvent` and are best effort.
- Money goes in `amountCents` (the loan amount on `loan.funded`, the monthly price on `subscription.*`).
- The rollups count the types in `COUNTED_EVENTS`. Any other type is stored and published, not counted.
- Tests: `npm test` covers the pipeline on an in-process PostgreSQL. The tests that need several connections
  at once (`outbox-concurrency.test.ts`) run when `TEST_DATABASE_URL` is set; CI sets it.

---

## 7. AWS resources

[infra/aws/events.tf](../infra/aws/events.tf) creates, when `event_pipeline_enabled = true`: the event bus, the
S3 archive bucket (private, encrypted, versioned), the Firehose stream that writes to it, the rule that sends
every app event to the stream, a dead-letter queue, and three alarms.

A published event has been accepted by the bus, which is not yet the archive. If the stream refuses an event
for a whole day, the bus puts it in the dead-letter queue (kept 14 days) and an alarm fires, so it can be sent
to the stream by hand. `events.tf` has the steps. It is part of the Terraform stack that has never been applied
(see [aws/README.md](../aws/README.md)); production is one EC2 server.

Permissions, each limited to one resource:

| Who | May do | On |
| --- | --- | --- |
| The app | `events:PutEvents`, only with `source` = `ypnus.app` | the one event bus |
| The bus's archive rule | `firehose:PutRecord`, `firehose:PutRecordBatch` | the one Firehose stream |
| Firehose | write objects, list the bucket, log errors | the one archive bucket and its log stream |
| The bus's archive rule | `sqs:SendMessage` | the one dead-letter queue |

To publish from the current EC2 server instead of ECS, the server's instance role needs the first row, as an
inline policy (replace the region, account and bus name):

```json
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Sid": "PublishAppEvents",
      "Effect": "Allow",
      "Action": "events:PutEvents",
      "Resource": "arn:aws:events:us-east-2:ACCOUNT_ID:event-bus/ypnusa-events",
      "Condition": {
        "ForAllValues:StringEquals": { "events:source": ["ypnus.app"] },
        "Null": { "events:source": "false" }
      }
    }
  ]
}
```

---

## 8. What this does not do

- It does not record the loan amount on `loan.funded`: the app does not hold one. Funded loans are counted;
  `funded_amount_cents` stays 0 until an amount is captured.
- It does not record page views. `territory.viewed` is an explicit ZIP code check, not a visit to a ZIP code page.
- It does not add Timestream, Redshift or machine-learning pipelines. The S3 archive is the starting point
  for those: one JSON event per line, under `events/year=/month=/day=/`.
- It does not publish metrics to CloudWatch from the app. The queue is in `/api/health`; the three alarms in
  `events.tf` cover the bus, the archive and the dead-letter queue.
