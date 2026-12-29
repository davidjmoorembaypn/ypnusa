# Google Ads conversion tracking

Tells Google Ads which ad clicks became a free account, a trial or a paid plan, so Maximize Conversion Value can bid on what each one is worth. **Off until three public ids are filled in** (see "Turn it on"). While it is off, no Google Ads code runs, no click is saved and nothing is recorded.

## How it works

1. **Ad click.** A visitor lands with `?gclid=` (or `gbraid`, `wbraid`). `captureAdClick()` keeps it for 90 days in a first-party cookie, `ypn_ad_click`, with `localStorage` as the fallback. The newest click wins. The sign-in page counts as a landing page.
2. **Sign-up.** The emailed sign-in link remembers the click of the browser that asked for it, so opening the link in a mail app or on another device keeps it: the click is put back on the address the person lands on. The first sign-in of a new account saves the click on the account and records a sign-up. The browser asks `/api/google-ads/conversion` and sends the conversion Google counts.
3. **Checkout.** Plans are sold through fixed Stripe Payment Links, which take no metadata per visitor. The click travels in the one value a link does carry, `client_reference_id`, behind the ZIP code: `93618_gclid_Cj0KC...` (`00000_gclid_...` when no ZIP code was checked). `parseCheckoutReference()` splits it again before the ZIP code is locked. With `STRIPE_SECRET_KEY` set, the click is also copied to the Stripe subscription's metadata.
4. **After checkout.** Stripe sends the buyer to `/checkout/complete?session_id={CHECKOUT_SESSION_ID}`. The server confirms that session, from Stripe's signed webhook or by asking Stripe, and only then does the browser send the conversion.

## What counts

| What happened | Sent as | Value | Transaction id |
| --- | --- | --- | --- |
| New free account | Sign-up | $15 | account id |
| $0 trial started at Stripe | Sign-up (once per account) | $15 | account id |
| Checkout that charged the card | Purchase | the amount paid before sales tax: $99, $199, $299, or the yearly, 5-year or $19 intro price | checkout session id |
| A trial's first charge on day 15 | First payment, by file: Google Ads collects it daily (see "First payments after a trial") | the amount paid before sales tax | invoice id |
| Extra ZIP code add-on, renewal, unpaid checkout | Not counted | | |

- **A $0 trial is not sent as a $99 purchase.** Google would learn to buy trials that never pay.
- **A trial's first charge has no browser open**, so the tag cannot report it. It is kept as `first_payment` with its click, and Google Ads collects it as a file.
- **Counted once:** `localStorage` stops a reload, the server stops offering a conversion once it is reported sent, and Google drops a repeated transaction id.
- **Email:** sent only as a SHA-256 hash (trimmed, lowercased, Gmail dots removed).

Records are `adConversions` in the data file (`AdConversionRecord` in `src/lib/types.ts`). Accounts and payment records already live only there, so nothing changes in PostgreSQL. A missing `sentAt` means the browser did not send it (always so for a `first_payment`).

## First payments after a trial

`https://ypnus.com/api/google-ads/first-payments.csv` lists the first payment of each trial from the last 90 days that came from an ad: click id, time, amount before sales tax and Stripe invoice id. No name, email or account. Google Ads signs in with a username and password; the address answers "Not found" until `GOOGLE_ADS_UPLOAD_PASSWORD` is set. Google drops rows it already has, so the same row can be collected every day.

Limits:

- Only clicks with a `gclid`. Google documents that column alone for this kind of file, so a payment whose click has just a `gbraid` or `wbraid` (some iPhone traffic) stays in our records and is not reported.
- Google refuses a payment more than 90 days after the ad click.
- A refund is not taken back from Google Ads.
- Google calls file imports "legacy" and recommends Data Manager. They still work, with no end date given (help page 7014069, read Dec 29 2026).

## Privacy

- Runs on public marketing pages, the sign-up landing and the checkout confirmation. Never on `/lo/...` borrower pages, the dashboard or admin.
- Off in a browser that sends Global Privacy Control, as the Privacy Policy promises.
- Ad personalization is off (`allow_ad_personalization_signals: false`): clicks measure ads and build no audiences.
- Site Analytics events do not go to Google Ads (the Ads tag has its own `groups` name).

### Privacy Policy wording

The owner approved the Google Ads wording on 2026-12-28. It is in Sections 2.3 and 5 of `src/app/privacy-policy/page.tsx`. `src/lib/googleAds.test.ts` fails the release build if the ids are set while the policy still rules out advertising cookies.

The sentence "We do not sell personal information or share it for cross-context behavioral advertising" stays, because ad personalization is off and nothing is used to build audiences. That is the sentence to have a lawyer confirm.

## Turn it on

1. In Google Ads, create two website conversion actions: one for sign-ups (category Sign-up) and one for purchases (category Purchase). Set each to count **One** and to **use different values for each conversion**.
2. Copy three values: Goals, then Conversions, then Summary, open the conversion action, then Tag setup, then **Use Google Tag Manager**. The Conversion ID is the same for both; each action has its own Conversion label.
3. In Google Ads, turn on enhanced conversions (Goals, then Settings) with **Google tag** as the method. This asks the owner to accept Google's customer data terms.
4. Privacy Policy wording: done, it ships with this feature.
5. Fill in `NEXT_PUBLIC_GOOGLE_ADS_ID` (`AW-` and the Conversion ID), `NEXT_PUBLIC_GADS_SIGNUP_LABEL` and `NEXT_PUBLIC_GADS_PURCHASE_LABEL` in `.github/workflows/release-build.yml`. They are read when the site is built; setting them on the server does nothing. Merge, and let the release install.
6. **Only after that release is live**, change "After payment" on each plan's Stripe Payment Link from `https://ypnus.com/login?next=/dashboard` to `https://ypnus.com/checkout/complete?session_id={CHECKOUT_SESSION_ID}`. Until then purchases are recorded here but not sent to Google. The links are in `src/lib/checkout.ts` and `src/lib/stripe-plans.ts`.
7. First payments after a trial:
   1. In Google Ads, create a third conversion action that **imports conversions from clicks**, category Purchase, count One, different values, named exactly `YPN first payment after trial`.
   2. Make a random password of at least 24 letters and numbers. Save it in Parameter Store as `/ypnusa/GOOGLE_ADS_UPLOAD_PASSWORD` (SecureString) and run `ypnusa-load-secrets` on the server. The server's own copy of that script must be the version that lists this name (`aws/ops/ypnusa-load-secrets.sh`); a release does not update it.
   3. Wait about 6 hours after creating the action. Then in Google Ads: Goals, Conversions, Uploads, Schedules, plus button, source **HTTPS**. Enter the address above, username `google-ads` and the password. Set it to daily.
8. Optional: give `STRIPE_SECRET_KEY` read access to Checkout Sessions, for the rare case where the buyer arrives before Stripe's webhook for longer than about 6 seconds.

**On Hostinger:** a `Content-Security-Policy` in its `.htaccess` replaces the app's own. The Google hosts that `next.config.ts` adds must be added there too, or the browser blocks the tag silently.

## Check it works

On the live site:

1. Open `https://ypnus.com/pricing?gclid=test_gclid_123` in a private window, in a browser without an ad blocker or Global Privacy Control.
2. Press F12, open **Application**, then **Cookies**: `ypn_ad_click` is there and holds `test_gclid_123`.
3. Open **Network**, filter on `AW-`: the Google tag loads for the account.
4. Click a trial button and look at the Stripe address: it ends in `client_reference_id=00000_gclid_test_gclid_123` (or your ZIP code first). Go back without paying.
5. Create a free account with an email that has none yet. In **Network**, filter on `pagead/conversion`: one request, with `value=15` and the sign-up label. Reload: no second request.
6. In Google Ads, the sign-up action goes from "Unverified" to "Recording" within about a day.

Purchase, in Stripe test mode, on a developer's computer (the live site only accepts live payments):

1. Build with the three ids set, and start it with a test `STRIPE_WEBHOOK_SECRET` and `STRIPE_SECRET_KEY`.
2. Make a test Payment Link whose metadata has `ypnus_tier` = `pro` and `pricing` = `2026-11`, returning to `http://localhost:3000/checkout/complete?session_id={CHECKOUT_SESSION_ID}`.
3. Open it with `?client_reference_id=93618_gclid_test_gclid_123` and pay with card 4242 4242 4242 4242.
4. In **Network**, filter on `pagead/conversion`: one request with the amount paid and the session id. Reload the confirmation page: none.
