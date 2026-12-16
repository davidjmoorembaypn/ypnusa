# Cerebro: ask-for-leads chat tools and proof of value

Date: 2026-12-16. Status: approved by the owner on 2026-12-16 ("yes just approve it"), from a
summary in chat. This is step 3 of the Cerebro lead agent
(`2026-12-16-cerebro-lead-agent-design.md`), widened by the owner's direction the same day:
"cerebro has to actively get mlo's to want to keep buying it".

## Intent

A loan officer keeps paying when they can see Cerebro earning its fee. Today Cerebro does work
for them but never adds it up. This step lets the officer ask Cerebro who to call, and has
Cerebro show, in plain numbers from the platform's own records, what it did for them.

## What is built

1. **Two chat tools for the signed-in officer** (the original step 3), paid plans only, working
   only on the officer's own leads, and only while `CEREBRO_LEAD_AGENT_ENABLED=true`:
   - `todays_leads`: today's picks with reasons, the next step for each, and what waits for
     approval.
   - `work_my_leads`: runs the lead run now, at most once an hour, under the same caps as the
     morning run, and returns the same summary.
2. **"What Cerebro did for you"**: a 30-day summary of the officer's own figures:
   new borrowers, emails Cerebro sent for them, the usual time from a new borrower to Cerebro's
   first email, calls booked, drafts prepared, borrowers picked for them, and loans closed.
   - On `/dashboard/activity`, at the top, whenever there is something to show. No setting: it
     shows an officer only their own numbers.
   - In chat, through a `my_results` tool.
   - As one email on the first morning of each month, behind `CEREBRO_VALUE_SUMMARY_ENABLED=true`
     (ships off). Not sent to demo accounts, to an officer who turned the morning email off, or
     when there is nothing in it.

## Decisions made in review

- The heading is "Your last 30 days with Cerebro", not "What Cerebro did for you": new borrowers,
  booked calls and closed loans are counts on the account, not Cerebro's doing.
- "Emails sent" counts emails only (no text messages, no local demo sends). An email is never
  also counted as a draft: the drafts line is what waits for approval now.
- The speed line names how many new borrowers it covers ("emailed 3 of 10 new borrowers").
- The monthly email goes to live paid plans only, once per address, and the month is claimed
  before sending so the two schedulers cannot both send it.
- The once-an-hour limit counts every run, the morning one included.

## Rules

- Every figure is a count from this app's records. No estimate of hours or money saved, and no
  claim that Cerebro caused a closing: "loans closed" is the count, nothing more.
- First names only, no borrower contact details, test leads and the officer's own try-outs left
  out, the same as the morning catch-up.
- No change to pricing, plans, Stripe, sign-in or public copy.

## Not built, and why

- A separate nudge for an officer who has gone quiet: the morning catch-up already goes out on
  any day something waits for them, with the count in the subject line.
- The 90-day check-in for old leads, the fairness check on picks and conversion rates by score
  band: left for the next step with the learned score.
