# Blueprint: Cerebro Phase 1, more autonomous (draft for owner approval, nothing built)

Status: DRAFT. No code, migration, AWS change or message sending is part of this document.

## In plain English

Today Cerebro answers borrower questions and drafts follow-ups, and a loan officer approves or lets them go out. Phase 1 makes Cerebro **respond to a new lead in under a minute, ask a few simple questions, follow up on a schedule, offer calendar times, and send the loan officer a morning summary**, while staying inside strict rules: no texting at night, instant stop when someone says STOP, and never a rate, APR or "you're approved".

## What already exists (verified in the code)

| Piece | Where | State |
| --- | --- | --- |
| Consent ledger, STOP handling, quiet hours (no texts or calls 9pm to 8am recipient-local; email has none) | `src/lib/consent.ts`, `src/lib/sms-inbound.ts`, `src/app/api/webhooks/sms/route.ts` | Built. Inbound texts arrive from Twilio; STOP opts the person out of every channel and cancels queued messages. |
| Text sending through Twilio | `src/lib/outreach.ts` | Built; needs the `TWILIO_*` settings on the server (to confirm they are set and that the A2P 10DLC registration is approved). |
| Follow-up queue with a last-second check before every send (consent, stage, booked call) | `src/lib/automation.ts`, `/api/automation/process` | Built. It runs when a scheduler calls it, so its speed depends on how often that is (to confirm). |
| Cerebro email follow-ups, "live" or "approve" mode, advertising checks (no rates, payments, guarantees) | `src/lib/cerebro-dispatch.ts`, `src/lib/ai/reply-guard.ts`, `src/lib/ai/marketing-compliance.ts` | Built. |
| Approval queue | `src/lib/cerebro-queue.ts`, `/dashboard/approvals` | Built. |
| Google Calendar connection and booking | `src/lib/google-calendar.ts`, `src/lib/calendar*.ts`, `/book` | Built; needs `GOOGLE_OAUTH_*` settings (to confirm). |
| Weekly marketing drafts | `src/lib/cerebro-weekly-run.ts` | Built (drafts only). |
| Event pipeline with a transactional outbox and workers (Aurora) | `src/lib/events`, `docs/EVENT_PIPELINE.md` | Built, off by default. |
| **Daily morning digest** | none | **Missing.** |
| **Sub-60-second first response** | partly (instant acknowledgment exists, within a 10-minute quiet-hours window) | **Needs a real-time path.** |

## Hard rules (the guardrails, enforced in code, not just in the prompt)

1. **No binding numbers.** No rate, APR, payment, "pre-approved", "approved", "locked", "guaranteed". Enforced by a final output filter that rejects any message matching those patterns and falls back to a fixed safe template, plus tests that try to trick the model. The model never sees a rate sheet, so it cannot quote one.
2. **No sensitive data collection.** Cerebro never asks for SSN, date of birth, bank or card numbers, or a credit report. Qualification uses only: buy or refinance, rough timeline, ZIP code, how they like to be contacted, and a free-text goal.
3. **TCPA and carriers.** Texts only with recorded written consent, only 8am to 9pm in the borrower's local time (from the ZIP code; if the time zone is unknown, use the strictest assumption), STOP/STOPALL/UNSUBSCRIBE/CANCEL/END/QUIT and plain phrases like "stop texting me" opt out at once, a cap on touches, and the consent check repeated at the moment of sending (already how `automation.ts` works).
4. **Say it is AI.** The first message names Cerebro as the loan officer's AI assistant, and a person can take over any time (some states require the disclosure).
5. **The loan officer stays the licensed person.** Cerebro hands over; it does not take applications, give legal or tax advice, or make credit decisions.
6. **Kill switch.** One setting turns all automatic sending off instantly.

## Design (on the existing AWS EC2 server + Aurora Serverless v2)

### 1. Under-60-second response
* A new lead creates a **first-response job** in the event outbox (already in Aurora) with "run now". A small always-on worker process on the EC2 server (a systemd service, not a once-a-minute timer) picks it up within seconds.
* Channel order: text if consent exists and it is inside 8am to 9pm local; otherwise an **email right away**; a text goes at 8am local the next morning. Quiet hours are never bypassed in Phase 1 (the current 10-minute exception in `automation.ts` is removed or limited to email until counsel confirms it).
* Content: a short template personalised with the loan officer's name and the borrower's stated goal. The AI may phrase the question; the output filter above has the last word.
* **Risk:** Aurora can pause when idle and take several seconds to wake, which would break the 60-second goal. Phase 1 sets a small always-on minimum capacity. I will get the exact monthly cost from AWS before you decide.
* Measured: every lead stores `received_at` and `first_response_at`; a dashboard tile and an alarm on the 95th percentile.

### 2. Qualification
Rule-based first (no model needed): purchase or refinance, timeline, ZIP code, contact preference. Result: hot, warm or cold, with the reason in plain words, shown to the loan officer. Hot leads notify the officer at once (email, text to the officer if they opted in).

### 3. Multi-touch follow-up
Default cadence (editable per officer): day 0 first response, day 1, day 3, day 7, day 14, then stop. Maximum one text per day and 4 texts total. Each touch is a job; **before each send** the app re-checks opt-out, quiet hours, loan stage and booking. A reply, a booking, an application or STOP cancels the rest. New officers start in "approve" mode for 14 days, then can switch to "live".

### 4. Calendar booking
Messages offer the officer's next 2 or 3 free times (from Google free/busy) plus the booking link. A confirmed time creates the calendar event, sends confirmations, and cancels the remaining touches (this part exists). Needs the officer to connect Google Calendar; without it, messages carry the booking link only.

### 5. Daily morning digest
At 7:30 local time, one email to each officer: new leads overnight, hot leads, items waiting for approval, today's calls, anything that failed to send, and the 60-second response stat. Names and links only, no sensitive data. Needs: confirm the outbound email service in use (to confirm).

## Database changes (Aurora; written only after approval)
`cerebro_jobs` (type, lead, run_at, status, attempts, last_error), `touch_log` (every message sent or blocked, with the rule that decided), `officer_cerebro_settings` (mode, cadence, digest time, quiet-hour override = never), `lead_response_metrics` (received_at, first_response_at, channel). All new tables; the existing ones are not altered.

## Testing and rollout
1. Tests: filter blocks rates/APR/approval language (including prompt-injection attempts), STOP variants, quiet hours across time zones and daylight saving, consent changes between queueing and sending.
2. Staging with test phone numbers only. 3. Pilot with you as the only officer, "approve" mode. 4. Opt-in group of officers. 5. Widen.

## Needs from you / to confirm
* Twilio account is live and A2P 10DLC registration is approved (otherwise carriers block the texts).
* Google OAuth settings present (calendar offers).
* Which email service sends officer emails.
* A short review by a compliance attorney of the texting consent wording and the AI-disclosure line before any officer other than you is switched on. I am not giving legal advice here.
* Aurora minimum capacity (small monthly cost).

## Work breakdown (after approval)
1. Output filter + test suite (no-rates guarantee) — M
2. Real-time first-response worker + metrics — M
3. Qualification + hot-lead alert — S
4. Cadence engine on top of the existing queue — M
5. Calendar offers + confirmations — S/M
6. Morning digest — S
7. Staging, pilot, alarms, kill switch — M

**Approve?** Reply "approve" (or what to change). I'd start with step 1, the no-rates safety filter, in its own PR because everything else depends on it.
