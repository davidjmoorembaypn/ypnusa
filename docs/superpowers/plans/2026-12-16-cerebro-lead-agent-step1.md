# Cerebro lead agent, step 1: signals, readiness and the day-7 snapshot: Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add the pure building blocks the daily lead run will use (signals per lead, one readiness call) and start silently recording a day-7 snapshot on each lead so a learned score has honest data later.

**Architecture:** A new folder `src/lib/lead-agent/` of small pure modules that read records already in the data store. One writer, `recordDueSnapshots`, is called from the existing five-minute automation route. Nothing here sends, drafts or shows anything.

**Tech Stack:** TypeScript, Next.js 16 app, the app's own file store (`src/lib/db.ts`), `node:test` run through `tsx`.

**Spec:** `docs/superpowers/specs/2026-12-16-cerebro-lead-agent-design.md` (sections 1 and 2, build order step 1).

## Global Constraints

- No new npm package and no outside service.
- No database migration; new data is one optional field on the lead record.
- Nothing in this step sends an email, queues a draft, changes a page, or changes any stored score.
- `scoreLead` in `src/lib/scoring/lead-score.ts` keeps the same output for the same input.
- Never read, rank on or store: ZIP code, name, age, marital or family status, sex, race, national origin, religion, disability, public assistance, veteran status, income.
- Demo officers (`isDemoOfficer`) and test leads (`isTestLead`) are skipped.
- Do not touch Stripe, webhooks, `src/lib/repositories/**`, the ZIP code ledger, auth, entitlements, workflows or deploy scripts.
- Comments and copy in plain words; no em dashes in new text.
- Tests: `npx tsx --test <files>` on Windows (the `npm test` script needs bash `find`); Linux CI is the gate. Also `npx tsc --noEmit -p .` and `npm run lint` must pass.
- Work in the worktree `C:\Users\davem\ypnusa-wt-lead-agent` on branch `design/cerebro-lead-agent`. One pull request for this step.

## Review Focus

1. A lead with no CRM record, no chat and no appointments: treated as a New lead; signals and readiness return without throwing.
2. Missing or unparseable dates (`stageUpdatedAt` absent on a Closed loan, a bad `createdAt`): that signal is simply absent.
3. A cancelled appointment never produces `booked` or `missed_call` and never counts as a booked call.
4. The snapshot is written once: a second run leaves it unchanged, and a lead older than 14 days never gets one.
5. Rate alerts the borrower opted out of, and a chat holding only Cerebro's messages, produce no signal.
6. A failure inside the snapshot step never fails the automation tick.

---

## File Structure

| File | Responsibility |
|---|---|
| `src/lib/lead-agent/context.ts` (create) | Gather the records that belong to one lead. |
| `src/lib/lead-agent/signals.ts` (create) | Work out the signals for one lead. |
| `src/lib/lead-agent/readiness.ts` (create) | The single readiness call, with its kind label. |
| `src/lib/lead-agent/snapshot.ts` (create) | Record the day-7 snapshot. |
| `src/lib/scoring/lead-score.ts` (modify) | Export the per-group points the snapshot stores. |
| `src/lib/types.ts` (modify) | `readinessSnapshot` on `BorrowerLeadRecord`. |
| `src/app/api/automation/process/route.ts` (modify) | Call `recordDueSnapshots` each tick. |

---

### Task 1: Lead context and the readiness call

**Files:**
- Create: `src/lib/lead-agent/context.ts`, `src/lib/lead-agent/readiness.ts`
- Test: `src/lib/lead-agent/readiness.test.ts`

**Interfaces:**
- Produces:

```ts
// context.ts
export interface LeadContext {
  lead: BorrowerLeadRecord;
  crm?: CrmLeadRecord;
  chat?: ChatSessionRecord;
  /** Every appointment for the lead, cancelled ones included. */
  appointments: AppointmentRecord[];
  actions: CerebroQueuedActionRecord[];
  stage: LoanStage;
}
export type LeadContextSource = Pick<DbShape, "crmLeads" | "chatSessions" | "appointments" | "cerebroActions">;
export function leadContext(db: LeadContextSource, lead: BorrowerLeadRecord): LeadContext;
/** True when the lead has an appointment that is not cancelled. */
export function hasBookedCall(ctx: LeadContext): boolean;

// readiness.ts
export type ReadinessKind = "rule_based" | "learned";
export interface Readiness extends LeadScore { kind: ReadinessKind }
export function readinessFor(ctx: LeadContext, now: Date): Readiness;
```

- [ ] **Step 1: Write the failing tests** in `readiness.test.ts` (build records inline, no data store needed):

```ts
it("gives the same score as scoreLead called with the lead, its chat and the booked call", () => {
  const ctx = leadContext(db, lead); // db has a chat with 3 user messages and one booked appointment
  const direct = scoreLead({ lead, chat, hasAppointment: true, now });
  assert.deepEqual(readinessFor(ctx, now), { ...direct, kind: "rule_based" });
});
it("does not count a cancelled appointment as a booked call", () => {
  const ctx = leadContext({ ...db, appointments: [{ ...appointment, status: "cancelled" }] }, lead);
  assert.equal(hasBookedCall(ctx), false);
  assert.ok(!readinessFor(ctx, now).reasons.some((r) => r.label === "Booked a call"));
});
it("treats a lead with no CRM record, chat or appointment as a new lead", () => {
  const ctx = leadContext({ crmLeads: [], chatSessions: [], appointments: [], cerebroActions: [] }, lead);
  assert.equal(ctx.stage, "new_lead");
  assert.equal(readinessFor(ctx, now).kind, "rule_based");
});
it("picks only this lead's records", () => {
  // db also holds a chat, appointment and action for another lead id
  const ctx = leadContext(db, lead);
  assert.ok(ctx.appointments.every((a) => a.borrowerLeadId === lead.id));
  assert.ok(ctx.actions.every((a) => a.borrowerLeadId === lead.id));
});
```

- [ ] **Step 2: Run** `npx tsx --test src/lib/lead-agent/readiness.test.ts`. Expected: FAIL, modules not found.
- [ ] **Step 3: Implement** `context.ts` and `readiness.ts` to the interfaces above. `stage` comes from `loanStageOf(crm?.status)`. `chat` is the session whose `borrowerLeadId` is the lead's id. `readinessFor` always returns `kind: "rule_based"` in this step.
- [ ] **Step 4: Run** the test file. Expected: PASS.
- [ ] **Step 5: Commit** `git add src/lib/lead-agent && git commit -m "Lead agent: lead context and the single readiness call"`.

---

### Task 2: Signals

**Files:**
- Create: `src/lib/lead-agent/signals.ts`
- Test: `src/lib/lead-agent/signals.test.ts`

**Interfaces:**
- Consumes: `LeadContext`, `hasBookedCall` (Task 1); `dueMilestone` from `src/lib/past-client-checkins.ts`; `isTestLead`.
- Produces:

```ts
export type LeadSignalType = "returned" | "asked_for_rates" | "asked_for_prequal" | "booked" | "missed_call" | "gone_quiet" | "loan_milestone";
export interface LeadSignal {
  leadId: string;
  officerId: string;
  type: LeadSignalType;
  occurredAt: string; // ISO
  source: "platform";
  /** loan_milestone only: the milestone id ("6mo", "1yr"). */
  detail?: string;
}
export const SIGNAL_FRESH_DAYS = 3;
export const QUIET_DAYS = 7;
export const QUIET_MAX_DAYS = 30;
export const MISSED_CALL_MAX_DAYS = 14;
/** Latest of: an officer-typed chat message, a queue item sent to the borrower, a stage change. */
export function officerContactAt(ctx: LeadContext): string | undefined;
export function signalsForLead(ctx: LeadContext, now: Date): LeadSignal[];
```

Rules (all times against `now`; "fresh" means within `SIGNAL_FRESH_DAYS`):

| Type | Fires when | `occurredAt` |
|---|---|---|
| `returned` | a borrower (`role: "user"`) chat message is fresh and the message before it in the same chat is at least `QUIET_DAYS` older | that message |
| `asked_for_rates` | `rateAlerts.optedInAt` is fresh and `optedOutAt` is not set | `optedInAt` |
| `asked_for_prequal` | `prequalRequest.requestedAt` is fresh | `requestedAt` |
| `booked` | an appointment that is not cancelled was created fresh and starts after `now` | its `createdAt` |
| `missed_call` | stage is `new_lead`; an appointment that is not cancelled started more than 1 day and at most `MISSED_CALL_MAX_DAYS` ago; no officer contact after its start | its `start` |
| `gone_quiet` | stage is `new_lead` or `contacted`; the later of the lead's `createdAt` and the borrower's last chat message is between `QUIET_DAYS` and `QUIET_MAX_DAYS` ago; no officer contact in the last `QUIET_DAYS` | that last activity plus `QUIET_DAYS` |
| `loan_milestone` | stage is `closed` and `dueMilestone(new Date(crm.stageUpdatedAt), now)` returns one | its `dueAt`; `detail` is its `id` |

Stage gate: `new_lead` and `contacted` may produce every type except `loan_milestone`; `closed` may produce only `loan_milestone`; every other stage returns `[]`. A test lead returns `[]`.

- [ ] **Step 1: Write the failing tests** in `signals.test.ts`, one `it` per row above with `now = new Date("2026-12-16T18:00:00Z")`, asserting `signalsForLead(ctx, now).map((s) => s.type)` contains the type, plus:

```ts
it("returns nothing for a test lead, an in-contract loan or a lost one", ...); // name "Test Borrower"; stages "underwriting", "lost"
it("ignores a cancelled appointment for booked and missed_call", ...);
it("ignores rate alerts the borrower opted out of", ...);
it("does not call a chat with only Cerebro's messages a return", ...);
it("drops missed_call once the officer made contact after the call time", ...); // a chat message with author "officer" dated after appointment.start; stage still new_lead
it("stops gone_quiet after 30 days and when the officer was in touch this week", ...);
it("gives no loan_milestone when the closing date is missing or unreadable", ...); // stageUpdatedAt undefined, then "not a date"; must not throw
it("does not throw on an unreadable createdAt", ...); // lead.createdAt = "garbage" -> no gone_quiet
it("stamps each signal with the lead id, the assigned officer id and source platform", ...);
```

- [ ] **Step 2: Run** `npx tsx --test src/lib/lead-agent/signals.test.ts`. Expected: FAIL, module not found.
- [ ] **Step 3: Implement** `signals.ts` to the table. Every date goes through `Date.parse`; a `NaN` means that rule does not fire. `officerId` is `lead.assignedLoId`.
- [ ] **Step 4: Run** the test file. Expected: PASS.
- [ ] **Step 5: Commit** `git commit -am "Lead agent: signals from data the platform already holds"` (add the new files first).

---

### Task 3: Day-7 snapshot

**Files:**
- Modify: `src/lib/scoring/lead-score.ts`, `src/lib/types.ts`
- Create: `src/lib/lead-agent/snapshot.ts`
- Test: `src/lib/lead-agent/snapshot.test.ts`, and one added case in `src/lib/scoring/lead-score.test.ts` (create the file if it does not exist)

**Interfaces:**
- Consumes: `leadContext`, `hasBookedCall` (Task 1).
- Produces:

```ts
// lead-score.ts (added; scoreLead unchanged)
export interface LeadScoreGroups { timeline: number; engagement: number; booked: number; reachable: number; readiness: number; recency: number }
/** The same points scoreLead adds up, by group. The groups always sum to scoreLead(input).score. */
export function leadScoreGroups(input: LeadScoreInput): LeadScoreGroups;

// types.ts, on BorrowerLeadRecord
/** The lead's readiness facts when it was seven days old, for the learned score. Written once, never shown. */
readinessSnapshot?: { takenAt: string; timeline: number; engagement: number; booked: number; reachable: number; readiness: number };

// snapshot.ts
export const SNAPSHOT_MIN_AGE_DAYS = 7;
export const SNAPSHOT_MAX_AGE_DAYS = 14;
export interface SnapshotSummary { recorded: number }
export function recordDueSnapshots(now?: Date): SnapshotSummary;
```

Recency is left out of the stored snapshot: at day 7 it is the same for every lead.

- [ ] **Step 1: Write the failing tests.**

`lead-score.test.ts`:

```ts
it("groups sum to the score", () => {
  const groups = leadScoreGroups(input); // a lead with timeline lt_30, phone+email+consent, credit 740-850, 6 chat messages, booked
  const sum = Object.values(groups).reduce((a, b) => a + b, 0);
  assert.equal(sum, scoreLead(input).score);
  assert.equal(groups.timeline, 25);
  assert.equal(groups.booked, 15);
});
```

`snapshot.test.ts` (uses a temp `LOANPILOT_DATA_DIR`, same setup as `src/lib/past-client-checkins.test.ts`):

```ts
it("records a snapshot for a lead between 7 and 14 days old", ...);        // createdAt = now - 8 days -> recorded: 1, fields equal leadScoreGroups minus recency, takenAt = now ISO
it("leaves a lead younger than 7 days or older than 14 days alone", ...);   // 6 days, 15 days -> recorded: 0, no readinessSnapshot
it("never overwrites a snapshot", ...);                                     // run twice a day apart -> second run recorded: 0, takenAt unchanged
it("skips test leads and demo officers' leads", ...);
it("skips a lead with an unreadable createdAt without throwing", ...);
it("stores no ZIP code, name or contact detail", () => {
  assert.deepEqual(Object.keys(stored.readinessSnapshot!).sort(), ["booked", "engagement", "readiness", "reachable", "takenAt", "timeline"]);
});
```

- [ ] **Step 2: Run** `npx tsx --test src/lib/lead-agent/snapshot.test.ts src/lib/scoring/lead-score.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement.** In `lead-score.ts`, compute the groups once and have `scoreLead` keep building its reasons exactly as today (do not change its output). `recordDueSnapshots` does one `writeDb` pass: for each lead with no `readinessSnapshot`, an age in the window, not a test lead and not a demo officer's, store the five group points from `leadScoreGroups({ lead, chat, hasAppointment: hasBookedCall(ctx), now })`.
- [ ] **Step 4: Run** both test files, then every existing test that imports `lead-score`: `npx tsx --test src/lib/nurture-dashboard.test.ts src/lib/push-alerts.test.ts` (skip a file that does not exist). Expected: PASS.
- [ ] **Step 5: Commit** `git commit -am "Lead agent: silent day-7 readiness snapshot"` (add the new files first).

---

### Task 4: Run the snapshot on the automation tick

**Files:**
- Modify: `src/app/api/automation/process/route.ts`
- Test: the route's existing test if there is one (`src/app/api/automation/process/route.test.ts`); otherwise `src/lib/lead-agent/snapshot.test.ts` gains the failure case below.

**Interfaces:**
- Consumes: `recordDueSnapshots` (Task 3).
- Produces: the route's JSON gains `leadSnapshots: number`.

- [ ] **Step 1: Write the failing test:** the route's response includes `leadSnapshots` as a number; and when `recordDueSnapshots` throws, the route still answers 200 with `leadSnapshots: 0` (follow how the route already guards `runDueMonthlyWebsiteChecks`).
- [ ] **Step 2: Run** it. Expected: FAIL.
- [ ] **Step 3: Implement:** call `recordDueSnapshots()` after the past-client check-ins, inside a try/catch that logs with `logApiError("/api/automation/process lead-snapshots", error)` and yields 0. Add a two-line comment saying it sends and shows nothing and has no setting.
- [ ] **Step 4: Run** the test, then `npx tsc --noEmit -p .` and `npm run lint`. Expected: all pass.
- [ ] **Step 5: Commit**, push the branch and open one pull request titled "Cerebro lead agent, step 1: signals, readiness call and silent day-7 snapshot". The description says: nothing is sent, drafted or shown; one optional field is added to lead records; the design and plan are in `docs/superpowers/`.

---

## After this step

Step 2 (the daily run, the `lead_pick_draft` kind, Activity and recap lines, behind `CEREBRO_LEAD_AGENT_ENABLED`) gets its own plan once this is merged.
