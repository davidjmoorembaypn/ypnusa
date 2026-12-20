# Plan: "Refer 3 = Free" (draft for owner approval, nothing built)

Status: DRAFT. No migration written, no Stripe webhook or Stripe setting changed. Needs owner approval before any work starts.

## In plain English

A loan officer with an active paid plan gets a personal referral link. For every **active, paying** loan officer they bring in, they get **33.3% off their own monthly bill**. Three active referrals = their plan is free. When a referral cancels, the credit for that referral stops on the very next bill. Credits come off the bill automatically (no cash). A switch in the database keeps the door open to cash payouts later.

## Rules (as you described them)

| Rule | How it works |
| --- | --- |
| 33.3% per active paid referral | Credit = 33.3% of the referrer's own invoice, per qualified referral, capped at 100% (never more than the bill). |
| Skip the $19 intro month | A referral does not count until it has paid a **full-price** invoice. The $19 Founding Member invoice never counts, so the first counted bill is day ~30. |
| Applied automatically as an invoice credit | When the referrer's next monthly invoice is created (a draft, before it is charged), we add one negative line "Refer 3 credit". |
| Stops immediately when a referral cancels | The credit is worked out fresh on every invoice from the referrals that are active at that moment, so a cancelled referral is simply not counted. Nothing to "turn off". |
| Cash payouts later | A `payout_method` flag per referrer (default `invoice_credit`, cash disabled) and a `paid_out_at` column on every credit row. |

## Decisions I need from you (reply with your choice)

1. **What is 33.3% of?** (a) The referrer's own plan price, so 3 referrals = free on any plan (recommended, matches "Refer 3 = Free"). (b) The referee's payment, so a Pro ($99) referrer who brings three Exclusive ($299) members would get more than a free month.
2. **Cap:** never above 100% of the referrer's invoice, and no carry-over of extra credit. OK?
3. **Who can refer / be referred:** referrer must have an active paid plan. A referral counts only on a paid plan of $99/mo or more (not Free).
4. **Referrers on a 5-year prepaid plan** have no monthly invoices. Options: they cannot earn credit (simplest), or credit is saved toward an extra ZIP code. Recommend: cannot earn, say so in the terms.
5. **Program terms page** (new, public) and a short legal read: the credit is for referring other professionals to a **software subscription**, never for referring borrowers or any settlement-service business (RESPA Section 8). Needs your approval of the wording before launch.
6. **Refunds:** if a referee is refunded, their referral ends and any credit already given for that month stays (no claw-back). OK?

## Database (Aurora PostgreSQL, new tables only; existing tables untouched)

```sql
-- one personal code per paying account
create table referral_codes (
  code            text primary key,            -- e.g. "J7K2QX", unguessable, case-insensitive
  account_id      text not null,               -- the referrer
  created_at      timestamptz not null default now(),
  disabled_at     timestamptz
);

-- who referred whom
create table referrals (
  id                       uuid primary key default gen_random_uuid(),
  code                     text not null references referral_codes(code),
  referrer_account_id      text not null,
  referee_account_id       text,
  referee_email_hash       text not null,        -- hashed, for matching and self-referral checks
  referee_stripe_customer  text,
  referee_stripe_sub       text,
  status                   text not null default 'pending'
                           check (status in ('pending','active','ended','blocked')),
  attributed_at            timestamptz not null default now(),
  qualified_at             timestamptz,          -- first full-price invoice paid
  ended_at                 timestamptz,
  end_reason               text,                 -- cancelled | refunded | payment_failed | blocked
  fraud_flags              jsonb not null default '[]',
  unique (referee_account_id)                    -- a person can be referred once
);
create index on referrals (referrer_account_id, status);

-- one row per credit we actually gave (also the audit trail)
create table referral_credits (
  id                   uuid primary key default gen_random_uuid(),
  referrer_account_id  text not null,
  stripe_invoice_id    text not null unique,     -- makes it safe to retry
  stripe_invoice_item  text,
  active_referrals     int  not null,
  percent_bps          int  not null,            -- 3333 per referral, capped at 10000
  amount_cents         int  not null,
  payout_method        text not null default 'invoice_credit'
                       check (payout_method in ('invoice_credit','cash')),
  paid_out_at          timestamptz,              -- for cash payouts later; null today
  created_at           timestamptz not null default now()
);

-- per-referrer settings, the "ready for cash later" flag
create table referral_accounts (
  account_id     text primary key,
  payout_method  text not null default 'invoice_credit',
  cash_enabled   boolean not null default false
);
```

## Stripe events (all verified by signature, all idempotent)

Already handled today: `checkout.session.completed`, `customer.subscription.created/updated/deleted`, `charge.refunded`.
New for this feature (the live webhook endpoint must be subscribed to them, which is a Stripe settings change I will **not** make until you approve):

| Event | What we do |
| --- | --- |
| `invoice.paid` | If this is a referee's first invoice at full price (amount paid at least the plan price), mark the referral `active` and set `qualified_at`. The $19 invoice does nothing. |
| `invoice.created` (draft, subscription renewals only) | Count the referrer's `active` referrals, work out the credit, add one negative invoice item to that draft invoice, write a `referral_credits` row. Skipped if there are zero active referrals. |
| `invoice.payment_failed` | Referee's referral goes `ended` (reason `payment_failed`); comes back on the next paid full-price invoice. |
| `customer.subscription.deleted` / `updated` (not active) | Referral `ended` at once. |
| `charge.refunded` | Referral `ended`, flagged for review. |

Timing note: Stripe leaves a renewal invoice as an editable draft for about an hour. If our server is down for that whole hour the credit is missed for that month, so a daily reconcile job re-checks the last 3 days of invoices and posts a one-time credit note for any missed credit. I will confirm the exact window from Stripe's docs before building.

## How a referral is recorded

1. Visiting `ypnus.com/r/CODE` stores the code in a cookie (60 days) and redirects to /pricing. The existing payment links are not changed (the ZIP code already uses Stripe's one `client_reference_id` field).
2. After checkout, Stripe sends the new member to the sign-in page. At first sign-in the app reads the cookie and, if the email is new, creates the `referrals` row. This keeps the webhook files untouched for attribution.
3. Blocked automatically: the referee's email matching the referrer's, the same card (Stripe card fingerprint) on both accounts, or a referrer without an active paid plan. Anything borderline is flagged for you to review, not silently decided.

## Dashboard changes

* **New page `/dashboard/referrals`:** your link with a Copy button, a progress bar "2 of 3 active", a list of referrals (first name or masked email, status: waiting for first full payment / active / ended), this month's credit and the next invoice preview. Plain, high-contrast.
* **Settings box:** "Payout: bill credit" (cash shown as "coming later", disabled).
* **Admin:** a referral panel on `/admin/accounts/[id]` with fraud flags and a manual "end referral" button.
* **Public pricing page:** the "Refer 3 = Free" line is added **only after** this ships and works. Nothing is advertised before then.

## Risks and how they are covered

* Wrong credit amounts: unit tests for every rule, and a dry-run mode that logs credits without writing them for the first billing cycle.
* Abuse (fake referrals): the blocks above, a per-referrer review flag when 3 referrals arrive within a day.
* Compliance: program terms page, RESPA wording, FTC-style disclosure that members get a bill credit for referrals.
* Tax/cash later: cash payouts would need W-9 collection and 1099 reporting; not part of this phase.

## Work breakdown (after approval)

1. Migration + repository code + tests (referral tables, credit calculator) — M
2. Webhook handlers for the new events + Stripe endpoint subscription — M (touches the webhook, owner-approval files)
3. Referral link, cookie and sign-in attribution — S
4. Dashboard page + admin panel — M
5. Terms page, pricing copy, rollout in dry-run — S

**Approve?** Reply "approve" with your answers to the six decisions (or "use your recommendations"), and I'll start with step 1 in its own PR.
