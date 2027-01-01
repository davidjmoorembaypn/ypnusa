# Google Analytics events

Headline events, sent from `src/lib/conversion-events.ts`. To add one, add it there, list it here and call it from the component. The test in `conversion-events.test.ts` fails if an event or detail is missing from this page.

| Event | When it fires | Details sent |
| --- | --- | --- |
| `zip_code_checked` | A ZIP code check comes back with an answer | `source`, `available` |
| `cerebro_demo_started` | The first message of a live Cerebro demo chat (once per chat) | `source`, `scenario` |
| `calculator_embed_copied` | A calculator's embed code is copied | `source`, `branded` |
| `trial_started` | A click through to a 15-day trial checkout | `plan_id`, `plan_tier`, `plan_price_monthly`, `source` |
| `plan_lock_clicked` | A click on any "Lock ZIP code" button | `plan_id`, `plan_tier`, `plan_price_monthly`, `source`, `billing`, `has_zip` |
| `zip_seat_checked` | A check on `/claim-your-zip-code` comes back with an answer | `source`, `seat_status` |
| `zip_seat_claim_clicked` | A click on "Claim ... $299/month" there, which opens Stripe checkout | `source`, `seat_status` |
| `zip_seat_waitlist_joined` | A waitlist request from there is saved | `source`, `seat_status` |

## Read this before using the numbers

- **`trial_started` is a click, not a trial.** The visitor still has to finish checkout on Stripe. Paid customers are counted by `first_payment_succeeded`, which the server sends.
- **`plan_tier` is the public name.** The internal `plan_id` is older and does not match: `growth` is sold as **Pro** ($99), `pro` as **Growth** ($199), `elite` as **Exclusive** ($299). An extra ZIP code add-on is sent as `extra_zip`, **Extra ZIP code** ($79).
- **`billing`** is `monthly`, `yearly`, `prepaid_5y`, `extra_zip_monthly` or `extra_zip_yearly`.
- **`has_zip` is false** when the visitor clicked a lock button before checking a ZIP code. That click takes them to the ZIP code check, not to checkout.
- **`seat_status`** is `open`, `claimed`, `not_open`, or `not_checked` when the visitor changed the ZIP code in the waitlist form. The ZIP code itself is never sent.
- **`source`** says where on the site it happened, for example `home_sticky_zip_bar`, `zip_demand`, `pricing` or `upgrade_panel`.

## Set up in Google Analytics (once)

1. Admin → Events: mark `trial_started` and `plan_lock_clicked` as key events.
2. Admin → Custom definitions: add event-scoped dimensions for `plan_tier`, `billing`, `source` and `available`. Reports cannot show them until this is done.

Google Ads conversions are separate from these events: see `docs/GOOGLE_ADS.md`.

## Rules

- Never send a name, email, phone number, NMLS number, message text or ZIP code in these events.
- Older events (`zip_check`, `begin_checkout`, `embed_code_copied`, `cerebro_live_demo_send`) still fire beside the new ones so past reports stay comparable. Do not add the two together.
- **Page speed:** the Analytics library loads only after the page has finished loading. Events wait in a small in-page queue until then. Someone who leaves before that sends nothing, which is the accepted trade.
- Analytics is on only when `NEXT_PUBLIC_GA_ID` was set when the site was built. Without it every call does nothing.
