# Cerebro lead agent: design

Date: 2026-12-16. Status: approved by the owner on 2026-12-16. Steps 1 and 2 of the build order are built; steps 3 and 4 are not.

## Intent

The owner's words: "Cerebro helps get and qualify leads with machine learning and predictive
analytics combined with life events", and he wants the chat assistant to be "a truly agentic
agent".

Today Cerebro answers when someone types and then waits. The owner wants Cerebro to do the lead
work itself for each paying loan officer: decide every day which borrowers are worth contacting,
say why, prepare the contact, and get better at that choice from real results.

Why (my reading, not the owner's words): a paying loan officer should feel Cerebro is working
their pipeline for them, and the product's "machine learning, predictive, life events" promise
should be true in the code.

## Where the code is today (main at 74ccb57)

- `src/lib/scoring/lead-score.ts`: a 0-100 readiness score from fixed points (timeline,
  engagement, booked call, reachable, readiness, recency). It deliberately ignores ZIP code, name,
  age, marital or family status, veteran status and income. The borrower list calls it with the
  chat and the booked call; push alerts and the CRM link call it with the lead only, so the same
  lead can already show two numbers.
- `src/lib/agents/predictiveAgent.ts` and `src/lib/area-data.ts`: an area score from public
  statistics (county births, deaths, migration; state marriage and divorce rates; a ZIP code's
  renter share and mover rate), plus the lead's own tags (investor, renter, first-time). The data
  is rebuilt from yearly public files, so it is context, not a daily event. The officer chat
  already reads area data through its local SEO tools.
- The borrower and public chat (`src/lib/ai/chat-agent.ts`) do not use the readiness score. The
  number saved on a chat lead is the one the AI model reports in `capture_lead_qualification`; it
  is stored as the lead's overall score and quality band, which new-lead alerts and the CRM read.
- Loan stages (`src/lib/loan-stage.ts`) end in `closed` or `lost`. That is the outcome a model
  can learn from.
- A server timer calls `POST /api/automation/process` every five minutes. It already runs the
  follow-up sender, the morning recap email (`src/lib/officer-recap.ts`, every non-demo officer
  and the house book, also sent from the in-process timer in `cerebro-dispatch.ts`), the weekly
  marketing drafts (paid officers only, `cerebro-weekly-run.ts`) and the past-client check-ins.
  The last two are off unless their setting is `true`.
- Drafts sit in the `cerebroActions` queue and show on `/dashboard/approvals`. Not all of them
  wait: for an officer in live reply mode (the default), the auto-send kinds (`follow_up_draft`,
  `nudge_draft`, `rate_alert_draft`) are emailed without approval. Only kinds in
  `APPROVAL_ONLY_KINDS` (`cerebro-dispatch.ts`) wait for the officer.
- The officer chat already has `run_follow_ups`, which drafts up to 25 check-ins per call as
  `nudge_draft`.
- `/dashboard/activity` lists queue items, sent follow-ups and website autopilot runs. It has no
  record of a "run" of this kind, and the admin Cerebro page has no scoring section.

## Goals

1. Once a day, for each loan officer on a live paid plan, Cerebro picks the borrowers most worth
   contacting today and gives a plain reason for each.
2. For each pick it prepares the next step as a draft in the officer's approval inbox.
3. The officer can ask Cerebro in chat who to contact today and why, and can ask it to run now.
4. Everywhere this feature ranks or shows a lead, chat leads included, it uses the readiness
   score, called one way (lead, chat and booked call), never the AI model's own number.
5. The readiness score learns from closed and lost loans once there are enough of them, and says
   plainly which kind of score it is showing.
6. Signals come in through one shape, so a bought life-event feed can be added later as one more
   source without rebuilding.

## Non-goals

- No bought or scraped data about people. That is the later option B and needs its own approval,
  budget and compliance review.
- Nothing is sent to a borrower by this feature without the officer approving it.
- No texts or calls made by Cerebro.
- No change to Stripe, ZIP code locking, sign-in, plan entitlements, pricing figures or
  compliance copy (the owner's denylist in `docs/AUTONOMOUS_IMPROVEMENTS.md`), and no change to
  public marketing copy.
- No change to the number stored on a chat lead, to new-lead alerts, or to what is sent to an
  officer's CRM.
- `run_follow_ups` and the past-client check-in runner stay as they are.
- No new outside service and no new npm package.

## Anti-goals (these make it a failure even if it works)

- Ranking, picking or wording anything about a person from a protected trait or a stand-in for
  one: marital or family status, age, sex, race, national origin, religion, disability, receipt of
  public assistance, or ZIP code.
- Saying something about a person from area statistics ("you may be getting divorced").
- Calling a score machine learning while it still runs on fixed points.
- Filling an officer's inbox: more than five lead drafts a day, or a second draft for a borrower
  who already has one waiting.
- Quoting a rate, payment, home value or saving, making a credit decision, or giving legal or tax
  advice.

## Constraints

- Ships switched off. One server setting, `CEREBRO_LEAD_AGENT_ENABLED=true`, turns on the daily
  run and both chat tools. With it off, the tools answer that the feature is not switched on. The
  owner decides when. The one thing that runs with it off is the silent day-7 snapshot in
  section 2, which sends and shows nothing.
- Paid officers only: the same live-subscription check as the weekly run. The house book is not
  covered.
- Every existing send-time check stays as it is: consent for the channel, opt-out, quiet hours,
  loan stage (`followUpsAllowed`), and the marketing compliance checker.
- Demo officers are skipped (as in the weekly run) and test leads are skipped (`isTestLead`, as in
  the check-ins and the recap).
- The data store is the app's own (`src/lib/db.ts`). No database migration.

## Approaches considered

- **A. Work the data the platform already holds (chosen).** Score every lead and past client, watch
  for events the platform can see itself, prepare the contact, learn from closed loans. No new
  cost, and it stays inside the fair-lending line the code already draws. Limit: it only works
  people who are already a lead or a past client.
- **B. Buy a life-event data feed.** New movers, listings, deed and probate filings bring in people
  the officer does not know yet. Monthly vendor cost, and a compliance review before use. Not
  chosen now.
- **C. Both.** A first, B added later as another signal source. The owner picked A, built so B can
  be added.

## The design

### 1. Signals

A signal is one thing that happened to one lead: `{ leadId, officerId, type, occurredAt, source,
detail }`. `source` is `platform` for everything in this design. Signals are worked out from data
already stored; they are not a new table of personal data.

Signal types for this build, each from data the platform already has:

| Type | Meaning | Read from |
|---|---|---|
| `returned` | The borrower wrote in chat again after seven or more quiet days | chat session messages |
| `asked_for_rates` | The borrower signed up for rate alerts | lead `rateAlerts` |
| `asked_for_prequal` | The borrower asked for a prequalification | lead `prequalRequest` |
| `booked` | A call is booked | appointments |
| `missed_call` | A booked call's time passed more than a day ago, the stage is still New lead, and there has been no officer contact since | appointments, CRM stage |
| `gone_quiet` | New lead or Contacted, no borrower message and no officer contact for seven days | chat, CRM lead |
| `loan_milestone` | A past client reaches six months or a loan anniversary | the existing check-in dates |

`loan_milestone` is the life event in this build. It is about the loan, not the person's family.

"Officer contact" means any of: a chat message the officer wrote during a takeover, a queue item
sent to that borrower, or a stage change. Nothing else records an officer's call or email, so a
call made outside the platform is not seen; the reason shown to the officer says "no contact
recorded", not "no contact".

Which leads are looked at: New lead and Contacted for every signal; Closed for `loan_milestone`
only. Application through Clear to close and Lost are never picked.

### 2. The readiness score

One function gives the score for a lead, with reasons, and a label for which kind it is:
`rule_based` or `learned`.

- `rule_based` is today's `scoreLead` in `lead-score.ts`, unchanged, always called with the lead,
  its chat and whether a call is booked.
- `learned` is a logistic regression fitted in plain TypeScript on the platform's own decided
  leads: outcome `closed` against `lost`. Its inputs are the same facts the fixed points use
  (timeline, engagement, booked call, reachable, readiness, recency) and nothing else. It is
  fitted across all officers together; only the weights are kept.
- What it learns from: a snapshot of those facts taken when a lead is seven days old. Today's
  values cannot be used for old leads, because they already reflect how the loan ended. So the
  automation tick records the day-7 snapshot on each lead from the day step 1 ships, whether or
  not the setting is on. Only leads that have a snapshot are used. Leads from before then are
  not.
- What counts as an outcome: `closed` is a yes. `lost` is a no, except when the borrower opted
  out or asked not to be contacted, which is left out. Test leads are left out.
- The learned score is used only when all of these hold: at least 200 decided leads, at least 40
  of them closed, and on a held-back fifth of them it orders leads better than the fixed points
  do. Otherwise the fixed points stay, and every screen and chat answer says "rule-based score".
- The fit runs inside the daily run, at most once a day. The weights, the counts and the
  comparison result are saved so the admin Cerebro page can show them.
- Reasons stay in plain English, largest first, as today.

The area score is not an input to the readiness score and never ranks a person. It stays where it
is, as market context for the officer.

### 3. The daily lead run

Runs once per paid officer per day, in the same morning window as the recap. The recap for an
officer must not go out before that officer's lead run for the day, from either timer that sends
recaps, so the run is started from the recap's own path. For each officer:

1. Work out signals and the readiness score for every open lead and due past client.
2. Rank: a lead with a fresh signal first, then by score. Keep the top five.
3. For each pick, decide the next step. If a message is allowed (stage, consent, opt-out), write a
   short draft and queue it as waiting for approval, with the reason as the note the officer
   sees. If no message is allowed, the pick is still listed with "call them" or "nothing to send:
   no consent on file". Whether the stage allows a message is decided here, when drafting,
   because an approved approval-only item is not checked against the stage again at send time.
4. Record the run: when, how many leads looked at, the five picks with reasons, the drafts
   queued, and which kind of score was used.

Rules:

- The drafts use a new queue kind, `lead_pick_draft`, which is added to `APPROVAL_ONLY_KINDS`. It
  must never be an auto-send kind: those are emailed without approval in live mode.
- At most five drafts per officer per day.
- No draft for a borrower who has any Cerebro item waiting (from this run, `run_follow_ups` or
  anything else), who was emailed by Cerebro in the last seven days (journey emails and auto-sent
  check-ins count), or who has a journey email due in the next seven days. Such a borrower can
  still be a pick; the pick says "follow-ups already scheduled".
- Every draft passes the compliance checker before it is queued.

Past-client check-ins keep their own runner and setting (`PAST_CLIENT_CHECKINS_ENABLED`). This
run never drafts one. A due milestone can be a pick: it points to the check-in draft when that
runner made one, and says "call them" when that setting is off.

### 4. In the chat

- Signed-in loan officer: two new tools, paid plans only like the other officer tools.
  `todays_leads` returns today's picks with reasons and what is waiting for approval.
  `work_my_leads` runs the daily run now for this officer, limited to once an hour, and returns
  the same summary. It obeys the same caps, so it cannot add a sixth draft that day. Both work
  only for the officer's own leads.
- Borrower and public chat: unchanged. The number the AI model saves on a chat lead stays as it
  is, because new-lead alerts and the CRM read it. Chat leads have no timeline or credit answers,
  so they will rank lower on readiness than form leads until the borrower gives more; a fresh
  signal still puts them at the top of the day's picks.

### 5. Where the officer sees it

- Approvals: the drafts, each with its reason.
- Activity: one line per run, opening to the five picks. This is a new kind of entry there.
- Morning recap email: a short "Cerebro's picks today" section when there are any.
- Admin Cerebro page: a new section with which score is in use, the lead counts, and the last
  comparison.

No new page.

## What the owner will notice

Nothing changes until the setting is turned on. After that, each paid officer gets up to five
borrowers a day to act on, with the reason and a ready draft for each, and can ask Cerebro "who
should I call today?" in the dashboard chat.

## Build order

Each step is its own pull request, with tests, and changes nothing a borrower receives.

1. Signals, the single readiness-score function (rule-based only), and the silent day-7 snapshot.
2. The daily lead run, the run record, the Activity and recap lines. Off by default.
3. The two officer chat tools.
4. The learned score, its thresholds and the admin display.

## Left to the builder

- Exact wording of the reasons and drafts, inside the fixed rules above.
- Where the run record and the saved weights live in the data store.
- How the held-back comparison is measured, as long as the learned score is adopted only when it
  orders leads better.

## Decisions made while building step 2

- A pick needs a fresh event, or a warm or hot readiness score with no contact recorded in the
  last seven days. A cold borrower with no event is never picked.
- "Fresh" means the event is at most three days old; a loan milestone stays on the list for seven.
- No second lead draft for the same borrower within seven days, whatever happened to the first,
  so a dismissed draft is not written again the next morning.
- The five-a-day cap counts every lead draft queued for the officer that day, across runs.
- A booked call is a pick with nothing to send. A due milestone never gets a draft from this run.
- The day-7 snapshot is taken any time from day 7 to day 14 with that day's values, and its date
  and points-table version are stored.
- Limits found in review, before switching on: at most two lead drafts per borrower, ever; no
  pick on score alone once a lead is more than 30 days old; a draft nobody approved in seven days
  is withdrawn, as is one whose borrower has since booked a call, opted out or moved past the
  early stages; an approved lead draft is checked against the loan stage and the calendar again
  when it is sent.
- No draft for a borrower with a call ahead or held in the last two days.
- "Already in hand" means this officer's own items: waiting or on hold in the last 14 days, or an
  email approved in the last two days. An old handled request does not block a borrower.
- The five places go first to borrowers the officer can act on.
- A draft is written only if it would pass the sender's own checks (NMLS ID, licensed state).
- The morning email is not sent only to repeat picks there is nothing to do about.
- The run record holds lead ids and reasons, no name or contact detail, keeps the last 60 runs
  per officer, and loses a borrower's picks when that borrower is erased.

## Open after this ships

- The public pages describe machine learning and a life-events engine. This work does not change
  that copy; whether and when to change it is the owner's decision.
- The learned score can only start once enough leads with a day-7 snapshot have closed or been
  lost. With today's lead volume that may take months; until then the score is rule-based and
  says so.
- Push alerts and the CRM link call the readiness score without the chat and booked call, so
  they can show a different number from the borrower list. Not changed here.
- Option B, a bought life-event feed.
