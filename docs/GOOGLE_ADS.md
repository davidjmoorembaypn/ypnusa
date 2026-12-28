# Google Ads conversion tracking

Tells Google Ads which ad clicks became a free account, a trial or a paid plan, so Maximize Conversion Value can bid on what each one is worth. **Off until three public ids are filled in** (see "Turn it on"). While it is off, no Google Ads code runs, no click is saved and nothing is recorded.

## How it works

1. **Ad click.** A visitor lands with `?gclid=` (or `gbraid`, `wbraid`). `captureAdClick()` keeps it for 90 days in a first-party cookie, `ypn_ad_click`, with `localStorage` as the fallback. The newest click wins.
2. **Sign-up.** The first sign-in of a new account saves the click on the account and records a sign-up. The browser asks `/api/google-ads/conversion` and sends the conversion Google counts.
3. **Checkout.** Plans are sold through fixed Stripe Payment Links, which take no metadata per visitor. The click travels in the one value a link does carry, `client_reference_id`, behind the ZIP code: `93618_gclid_Cj0KC...` (`00000_gclid_...` when no ZIP code was checked). `parseCheckoutReference()` splits it again before the ZIP code is locked. With `STRIPE_SECRET_KEY` set, the click is also copied to the Stripe subscription's metadata.
4. **After checkout.** Stripe sends the buyer to `/checkout/complete?session_id={CHECKOUT_SESSION_ID}`. The server confirms that session, from Stripe's signed webhook or by asking Stripe, and only then does the browser send the conversion.

## What counts

| What happened | Sent as | Value | Transaction id |
| --- | --- | --- | --- |
| New free account | Sign-up | $15 | account id |
| $0 trial started at Stripe | Sign-up (once per account) | $15 | account id |
| Checkout that charged the card | Purchase | the amount paid: $99, $199, $299, or the yearly, 5-year or $19 intro price | checkout session id |
| A trial's first charge on day 15 | **Not sent.** Kept in our records with its click | the amount paid | invoice id |
| Extra ZIP code add-on, renewal, unpaid checkout | Not counted | | |

- **A $0 trial is not sent as a $99 purchase.** Google would learn to buy trials that never pay.
- **A trial's first charge has no browser open**, so the tag cannot report it. It is kept as `first_payment` with its click for an offline upload to Google Ads. That upload is not built.
- **Counted once:** `localStorage` stops a reload, the server stops offering a conversion once it is reported sent, and Google drops a repeated transaction id.
- **Email:** sent only as a SHA-256 hash (trimmed, lowercased, Gmail dots removed).

Records are `adConversions` in the data file (`AdConversionRecord` in `src/lib/types.ts`). Accounts and payment records already live only there, so nothing changes in PostgreSQL. A missing `sentAt` means Google was not told.

## Privacy

- Runs on public marketing pages, the sign-up landing and the checkout confirmation. Never on `/lo/...` borrower pages, the dashboard or admin.
- Off in a browser that sends Global Privacy Control, as the Privacy Policy promises.
- Ad personalization is off (`allow_ad_personalization_signals: false`): clicks measure ads and build no audiences.
- Site Analytics events do not go to Google Ads (the Ads tag has its own `groups` name).

### Privacy Policy wording, for the owner to approve

Today the policy says the site does "not use third-party advertising cookies". That stops being true the day this is on, so `src/lib/googleAds.test.ts` fails the release build if the ids are set while that sentence is still there. Proposed text (not legal advice; worth a lawyer's look):

**Section 2.3, replace from "We use a single first-party" to the end:**

> We use a first-party session cookie to keep you signed in. We also use analytics tools, Google Analytics and Microsoft Clarity, to understand how visitors use the site and improve it. Clarity may record how you interact with pages (for example, clicks, scrolling, and navigation). These tools set cookies and receive device and usage information such as IP address, browser type, and pages viewed.
>
> If you reach us from a Google ad, we keep that ad's click ID in a first-party cookie for up to 90 days, and Google Ads sets its own cookies. When you create a loan officer account or buy a plan, we tell Google Ads that it happened, its value, and a scrambled (hashed) form of your email address, so we can measure which ads work. We turn off ad personalization for this data. We do not run Google Ads tags on loan officers' borrower pages, and we do not send borrower inquiries to Google Ads. If your browser sends a Global Privacy Control signal, we do not do any of this.

**Section 5, add to the list:**

> **Google Ads** measures which of our ads lead to loan officer accounts and purchases (see Section 2.3).

The sentence "We do not sell personal information or share it for cross-context behavioral advertising" stays, because ad personalization is off and nothing is used to build audiences. That is the sentence to have a lawyer confirm.

## Turn it on

1. In Google Ads, create two website conversion actions: one for sign-ups (category Sign-up) and one for purchases (category Purchase). Set each to count **One** and to **use different values for each conversion**.
2. Copy three values: Goals, then Conversions, then Summary, open the conversion action, then Tag setup, then **Use Google Tag Manager**. The Conversion ID is the same for both; each action has its own Conversion label.
3. In Google Ads, turn on enhanced conversions (Goals, then Settings) with **Google tag** as the method. This asks the owner to accept Google's customer data terms.
4. Update the Privacy Policy with the approved wording.
5. Fill in `NEXT_PUBLIC_GOOGLE_ADS_ID` (`AW-` and the Conversion ID), `NEXT_PUBLIC_GADS_SIGNUP_LABEL` and `NEXT_PUBLIC_GADS_PURCHASE_LABEL` in `.github/workflows/release-build.yml`. They are read when the site is built; setting them on the server does nothing. Merge, and let the release install.
6. **Only after that release is live**, change "After payment" on each plan's Stripe Payment Link from `https://ypnus.com/login?next=/dashboard` to `https://ypnus.com/checkout/complete?session_id={CHECKOUT_SESSION_ID}`. Until then purchases are recorded here but not sent to Google. The links are in `src/lib/checkout.ts` and `src/lib/stripe-plans.ts`.
7. Optional: give `STRIPE_SECRET_KEY` read access to Checkout Sessions, for the rare case where the buyer arrives before Stripe's webhook for longer than about 6 seconds.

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
