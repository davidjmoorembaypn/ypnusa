"use client";

import { useMemo, useState } from "react";
import { DraftLoanFile } from "@/components/portal/draft-loan-file";
import { postJson } from "@/lib/client-api";
import type { TrackedBorrower, TrackerSettings, TrackerView } from "@/lib/borrower-tracker";
import type { LoanStage } from "@/lib/loan-stage";

interface StageOption {
  id: LoanStage;
  label: string;
  hint: string;
}

interface BorrowerTrackerProps {
  initial: TrackerView;
  stages: StageOption[];
  /** Paid plans can download a lead for their CRM or loan origination system. */
  canExport: boolean;
}

type Filter = "all" | "due" | LoanStage;

interface SaveResponse {
  ok?: boolean;
  error?: string;
  borrower?: Pick<TrackedBorrower, "leadId" | "stage" | "note" | "followUpOn" | "outreachPausedAt">;
}

const STAGE_TONE: Record<LoanStage, string> = {
  new_lead: "bg-sky-100 text-sky-900",
  contacted: "bg-violet-100 text-violet-900",
  application: "bg-amber-100 text-amber-900",
  processing: "bg-amber-100 text-amber-900",
  underwriting: "bg-orange-100 text-orange-900",
  clear_to_close: "bg-lime-100 text-lime-900",
  closed: "bg-emerald-100 text-emerald-900",
  lost: "bg-slate-200 text-slate-700",
};

const receivedFormat = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric" });
const dayFormat = new Intl.DateTimeFormat("en-US", { weekday: "short", month: "short", day: "numeric", timeZone: "UTC" });

function received(iso: string): string {
  const at = Date.parse(iso);
  return Number.isNaN(at) ? "" : receivedFormat.format(new Date(at));
}

function day(date: string): string {
  return dayFormat.format(new Date(`${date}T00:00:00Z`));
}

function dueOf(followUpOn: string | undefined, today: string, stage: LoanStage): TrackedBorrower["due"] {
  if (!followUpOn || stage === "closed" || stage === "lost") return undefined;
  if (followUpOn < today) return "overdue";
  if (followUpOn === today) return "today";
  return "later";
}

export function BorrowerTracker({ initial, stages, canExport }: BorrowerTrackerProps) {
  const [rows, setRows] = useState<TrackedBorrower[]>(initial.borrowers);
  const [filter, setFilter] = useState<Filter>(initial.dueNow > 0 ? "due" : "all");
  const today = initial.today;
  const labelOf = useMemo(() => new Map(stages.map((stage) => [stage.id, stage.label])), [stages]);

  const counts = useMemo(() => {
    const result = new Map<LoanStage, number>(stages.map((stage) => [stage.id, 0]));
    for (const row of rows) result.set(row.stage, (result.get(row.stage) ?? 0) + 1);
    return result;
  }, [rows, stages]);
  const dueNow = rows.filter((row) => row.due === "today" || row.due === "overdue").length;

  const shown = rows.filter((row) => {
    if (filter === "all") return true;
    if (filter === "due") return row.due === "today" || row.due === "overdue";
    return row.stage === filter;
  });

  function applySaved(saved: NonNullable<SaveResponse["borrower"]>) {
    setRows((current) =>
      current.map((row) =>
        row.leadId === saved.leadId
          ? { ...row, stage: saved.stage, note: saved.note, followUpOn: saved.followUpOn, outreachPausedAt: saved.outreachPausedAt, due: dueOf(saved.followUpOn, today, saved.stage) }
          : row,
      ),
    );
  }

  if (rows.length === 0) {
    return (
      <div className="flex flex-col gap-5">
        <section className="rounded-2xl border border-slate-200 bg-white p-6">
          <h2 className="text-lg font-semibold">No borrowers yet</h2>
          <p className="mt-2 text-slate-700">
            When a borrower asks for help on your page or in your ZIP code, they show up here at New lead.
          </p>
        </section>
        <EmailSettings initial={initial.settings} />
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-5">
      <section aria-label="Borrowers by stage" className="flex flex-wrap gap-2">
        <FilterChip active={filter === "due"} onClick={() => setFilter("due")} tone={dueNow > 0 ? "bg-rose-600 text-white" : undefined}>
          Follow up today · {dueNow}
        </FilterChip>
        <FilterChip active={filter === "all"} onClick={() => setFilter("all")}>
          All · {rows.length}
        </FilterChip>
        {stages.map((stage) => (
          <FilterChip key={stage.id} active={filter === stage.id} onClick={() => setFilter(stage.id)}>
            {stage.label} · {counts.get(stage.id) ?? 0}
          </FilterChip>
        ))}
      </section>

      {shown.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-slate-300 bg-white px-5 py-6 text-center text-sm text-slate-600">
          {filter === "due" ? "Nobody to follow up with today." : "No borrowers at this stage."}
        </p>
      ) : (
        <ul className="flex flex-col gap-3">
          {shown.map((row) => (
            <BorrowerCard key={row.leadId} row={row} stages={stages} today={today} stageLabel={labelOf.get(row.stage) ?? ""} canExport={canExport} onSaved={applySaved} />
          ))}
        </ul>
      )}

      <EmailSettings initial={initial.settings} />
    </div>
  );
}

function EmailSettings({ initial }: { initial: TrackerSettings }) {
  const [settings, setSettings] = useState(initial);
  const [reviewDraft, setReviewDraft] = useState(initial.reviewUrl);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  async function change(next: Partial<Pick<TrackerSettings, "inContractEmails" | "partnerOffers" | "dailyRecap" | "reviewUrl">>) {
    setSaving(true);
    setMessage(null);
    try {
      const { response, data } = await postJson<{ settings?: TrackerSettings; error?: string }>("/api/borrower-tracker/settings", next);
      if (!response.ok || !data?.settings) {
        setMessage({ ok: false, text: data?.error ?? "Couldn't save. Try again." });
        return;
      }
      setSettings(data.settings);
      setReviewDraft(data.settings.reviewUrl);
      setMessage({ ok: true, text: "Saved." });
    } catch {
      setMessage({ ok: false, text: "No connection. Try again." });
    } finally {
      setSaving(false);
    }
  }

  return (
    <section aria-label="Emails while a loan is in contract" className="rounded-2xl border border-slate-200 bg-white p-5">
      <h2 className="text-lg font-semibold">Emails while a loan is in contract</h2>
      <p className="mt-1 text-sm text-slate-600">
        When you move a borrower to Application, Cerebro emails them a closing checklist (no new credit, moving to-dos),
        and ten days later a short list of small items for the new home. Only borrowers who agreed to emails get them,
        and every email has an unsubscribe link.
      </p>
      {!settings.canChange ? (
        <p className="mt-3 text-sm text-amber-800">Finish your loan officer profile to change these.</p>
      ) : null}
      <label className="mt-4 flex min-h-11 items-start gap-3 text-sm">
        <input
          type="checkbox"
          checked={settings.inContractEmails}
          disabled={saving || !settings.canChange}
          onChange={(event) => change({ inContractEmails: event.target.checked })}
          className="mt-0.5 h-5 w-5 accent-violet-700"
        />
        <span>
          <span className="font-semibold">Send in-contract emails</span>
          <span className="block text-slate-600">On by default.</span>
        </span>
      </label>
      <label className="mt-3 flex min-h-11 items-start gap-3 text-sm">
        <input
          type="checkbox"
          checked={settings.partnerOffers}
          disabled={saving || !settings.canChange || !settings.inContractEmails}
          onChange={(event) => change({ partnerOffers: event.target.checked })}
          className="mt-0.5 h-5 w-5 accent-violet-700"
        />
        <span>
          <span className="font-semibold">Add the remodel partner line</span>
          <span className="block text-slate-600">
            Off by default. Adds one labeled line about Home Deck Handyman and Remodeling (ahandyremodel.com) to the
            new-home email, only for borrowers in Fresno, Clovis, Sanger, Kingsburg or Dinuba. Nobody is paid for it.
          </span>
        </span>
      </label>
      <label className="mt-3 flex min-h-11 items-start gap-3 text-sm">
        <input
          type="checkbox"
          checked={settings.dailyRecap}
          disabled={saving || !settings.canChange}
          onChange={(event) => change({ dailyRecap: event.target.checked })}
          className="mt-0.5 h-5 w-5 accent-violet-700"
        />
        <span>
          <span className="font-semibold">Email me a morning catch-up</span>
          <span className="block text-slate-600">
            On by default. At 7 AM, on days there&rsquo;s something in it: what waits for you, today&rsquo;s appointments,
            new borrowers and what Cerebro handled. Cerebro also sends each borrower a short status note when you move
            their loan to Processing, Underwriting or Clear to close, if in-contract emails are on.
          </span>
        </span>
      </label>
      <form
        className="mt-4 text-sm"
        onSubmit={(event) => {
          event.preventDefault();
          void change({ reviewUrl: reviewDraft });
        }}
      >
        <label htmlFor="review-url" className="font-semibold">
          Your review page
        </label>
        <span className="block text-slate-600">
          Paste your Google, Zillow or other review link. When you move a borrower to Closed, Cerebro drafts a short
          thank-you asking for a review and puts it in your approvals. It only goes out when you approve it. Leave it
          empty to turn this off.
        </span>
        <div className="mt-2 flex flex-col gap-2 sm:flex-row">
          <input
            id="review-url"
            type="url"
            inputMode="url"
            placeholder="https://g.page/r/..."
            value={reviewDraft}
            maxLength={300}
            disabled={saving || !settings.canChange}
            onChange={(event) => setReviewDraft(event.target.value)}
            className="min-h-11 flex-1 rounded-lg border border-slate-300 px-3"
          />
          <button
            type="submit"
            disabled={saving || !settings.canChange || reviewDraft.trim() === settings.reviewUrl}
            className="min-h-11 rounded-full bg-violet-700 px-5 font-semibold text-white disabled:opacity-40"
          >
            Save link
          </button>
        </div>
      </form>
      {message ? (
        <p role="status" className={`mt-2 text-sm ${message.ok ? "text-emerald-700" : "text-rose-700"}`}>
          {message.text}
        </p>
      ) : null}
    </section>
  );
}

function FilterChip({ active, onClick, tone, children }: { active: boolean; onClick: () => void; tone?: string; children: React.ReactNode }) {
  const look = active ? "border-violet-700 bg-violet-700 text-white" : tone ? `border-transparent ${tone}` : "border-slate-300 bg-white text-slate-800";
  return (
    <button type="button" onClick={onClick} aria-pressed={active} className={`min-h-11 rounded-full border px-4 text-sm font-semibold ${look}`}>
      {children}
    </button>
  );
}

function BorrowerCard({
  row,
  stages,
  today,
  stageLabel,
  canExport,
  onSaved,
}: {
  row: TrackedBorrower;
  stages: StageOption[];
  today: string;
  stageLabel: string;
  canExport: boolean;
  onSaved: (saved: NonNullable<SaveResponse["borrower"]>) => void;
}) {
  const [note, setNote] = useState(row.note);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const hint = stages.find((stage) => stage.id === row.stage)?.hint;

  async function save(change: { stage?: LoanStage; note?: string; followUpOn?: string | null; resumeOutreach?: true }, done: string) {
    setSaving(true);
    setMessage(null);
    try {
      const { response, data } = await postJson<SaveResponse>("/api/borrower-tracker", { leadId: row.leadId, ...change });
      if (!response.ok || !data?.borrower) {
        setMessage({ ok: false, text: data?.error ?? "Couldn't save. Try again." });
        return;
      }
      onSaved(data.borrower);
      if (change.note !== undefined) setNote(data.borrower.note);
      setMessage({ ok: true, text: done });
    } catch {
      setMessage({ ok: false, text: "No connection. Try again." });
    } finally {
      setSaving(false);
    }
  }

  const dueBadge =
    row.due === "overdue" ? (
      <span className="rounded-full bg-rose-600 px-2.5 py-1 text-xs font-semibold text-white">Follow-up past due</span>
    ) : row.due === "today" ? (
      <span className="rounded-full bg-rose-600 px-2.5 py-1 text-xs font-semibold text-white">Follow up today</span>
    ) : null;

  return (
    <li className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <h2 className="text-lg font-semibold">{row.name}</h2>
          <p className="text-sm text-slate-600">
            {row.loanType}
            {row.zip ? ` · ${row.zip}` : ""} · came in {received(row.receivedAt)}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {dueBadge}
          <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${STAGE_TONE[row.stage]}`}>{stageLabel}</span>
        </div>
      </div>

      {row.phone || row.email ? (
        <div className="mt-3 flex flex-wrap gap-2 text-sm">
          {row.phone ? (
            <a href={`tel:${row.phone.replace(/[^\d+]/g, "")}`} className="inline-flex min-h-11 items-center rounded-full border border-slate-300 px-4 font-semibold text-violet-800">
              Call {row.phone}
            </a>
          ) : null}
          {row.email ? (
            <a href={`mailto:${row.email}`} className="inline-flex min-h-11 max-w-full items-center truncate rounded-full border border-slate-300 px-4 font-semibold text-violet-800">
              Email {row.email}
            </a>
          ) : null}
        </div>
      ) : null}

      {row.outreachPausedAt ? (
        <div className="mt-4 rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-950">
          <p className="font-semibold">Follow-ups are paused</p>
          <p className="mt-1">
            This borrower sent a message that may be asking us to stop. Read it in your alerts first. Resume only if they
            still want to hear from you.
          </p>
          <button
            type="button"
            disabled={saving}
            onClick={() => save({ resumeOutreach: true }, "Follow-ups resumed.")}
            className="mt-2 min-h-11 rounded-full border border-amber-700 bg-white px-4 font-semibold text-amber-950 disabled:opacity-60"
          >
            Resume follow-ups
          </button>
        </div>
      ) : null}

      <HandoffDetails row={row} canExport={canExport} />

      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        <label className="flex flex-col gap-1 text-sm font-semibold text-slate-800">
          Loan stage
          <select
            value={row.stage}
            disabled={saving}
            onChange={(event) => save({ stage: event.target.value as LoanStage }, "Stage saved.")}
            className="min-h-11 rounded-xl border border-slate-300 bg-white px-3 text-base font-normal"
          >
            {stages.map((stage) => (
              <option key={stage.id} value={stage.id}>
                {stage.label}
              </option>
            ))}
          </select>
          {hint ? <span className="text-xs font-normal text-slate-500">{hint}</span> : null}
        </label>

        <label className="flex flex-col gap-1 text-sm font-semibold text-slate-800">
          Follow up on
          <span className="flex gap-2">
            <input
              type="date"
              value={row.followUpOn ?? ""}
              min={today}
              disabled={saving}
              onChange={(event) => save({ followUpOn: event.target.value || null }, event.target.value ? `Follow-up set for ${day(event.target.value)}.` : "Follow-up cleared.")}
              className="min-h-11 w-full rounded-xl border border-slate-300 bg-white px-3 text-base font-normal"
            />
            {row.followUpOn ? (
              <button
                type="button"
                disabled={saving}
                onClick={() => save({ followUpOn: null }, "Follow-up cleared.")}
                className="min-h-11 shrink-0 rounded-xl border border-slate-300 px-3 text-sm font-semibold text-slate-700"
              >
                Clear
              </button>
            ) : null}
          </span>
        </label>
      </div>

      <label className="mt-3 flex flex-col gap-1 text-sm font-semibold text-slate-800">
        Note
        <textarea
          value={note}
          maxLength={500}
          rows={2}
          placeholder="Example: waiting on pay stubs"
          onChange={(event) => setNote(event.target.value)}
          className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-base font-normal"
        />
      </label>
      <div className="mt-2 flex flex-wrap items-center gap-3">
        {note !== row.note ? (
          <button
            type="button"
            disabled={saving}
            onClick={() => save({ note }, "Note saved.")}
            className="min-h-11 rounded-xl bg-violet-700 px-4 text-sm font-semibold text-white hover:bg-violet-800 disabled:opacity-60"
          >
            Save note
          </button>
        ) : null}
        {message ? (
          <p role="status" className={`text-sm ${message.ok ? "text-emerald-700" : "text-rose-700"}`}>
            {message.text}
          </p>
        ) : null}
      </div>
    </li>
  );
}

const BAND_LABEL: Record<TrackedBorrower["handoff"]["band"], string> = { hot: "Call first", warm: "Warm", nurture: "Early" };

/** What the borrower told us, what is still to ask, and the lead as a file. */
function HandoffDetails({ row, canExport }: { row: TrackedBorrower; canExport: boolean }) {
  const { handoff } = row;
  const exportUrl = `/api/leads/${encodeURIComponent(row.leadId)}/export`;
  const download = "inline-flex min-h-11 items-center rounded-full border border-slate-300 px-4 font-semibold text-violet-800";
  return (
    <details className="mt-4 rounded-xl border border-slate-200 bg-slate-50 text-sm">
      <summary className="flex min-h-11 cursor-pointer items-center justify-between gap-3 px-4 py-2 font-semibold text-slate-900">
        <span>Handoff card</span>
        <span className="text-slate-700">
          Readiness {handoff.readiness}/100 · {BAND_LABEL[handoff.band]}
        </span>
      </summary>
      <div className="flex flex-col gap-4 border-t border-slate-200 p-4">
        {handoff.summary ? <p className="text-slate-800">{handoff.summary}</p> : null}
        {handoff.facts.length > 0 ? (
          <dl className="grid gap-x-6 gap-y-2 sm:grid-cols-2">
            {handoff.facts.map((fact) => (
              <div key={fact.label}>
                <dt className="text-slate-600">{fact.label}</dt>
                <dd className="font-semibold text-slate-900">{fact.value}</dd>
              </div>
            ))}
          </dl>
        ) : null}
        {handoff.missing.length > 0 ? (
          <div>
            <p className="font-semibold text-slate-900">Still to ask</p>
            <ul className="mt-1 list-disc pl-5 text-slate-700">
              {handoff.missing.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          </div>
        ) : null}
        {handoff.reasons.length > 0 ? (
          <div>
            <p className="font-semibold text-slate-900">Why this score</p>
            <ul className="mt-1 list-disc pl-5 text-slate-700">
              {handoff.reasons.map((reason) => (
                <li key={reason.label}>
                  {reason.label} (+{reason.points})
                </li>
              ))}
            </ul>
            <p className="mt-1 text-slate-600">
              Fixed points that only order who to call first. Not a credit decision.
            </p>
          </div>
        ) : null}
        {canExport ? (
          <>
            <DraftLoanFile leadId={row.leadId} borrowerName={row.name} />
            <div className="flex flex-wrap gap-2">
              <a href={`${exportUrl}?format=json`} download className={download}>
                Download JSON
              </a>
            </div>
          </>
        ) : (
          <p className="text-slate-600">Lead downloads for your CRM or loan software come with a paid plan.</p>
        )}
      </div>
    </details>
  );
}
