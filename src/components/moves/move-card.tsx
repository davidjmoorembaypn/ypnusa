"use client";

import Link from "next/link";
import { useId, useState } from "react";
import type { Move, MoveOutcome } from "@/lib/moves";

type ApproveMove = Extract<Move, { kind: "approve" }>;

const PRIMARY =
  "inline-flex min-h-12 items-center justify-center rounded-full bg-violet-700 px-6 py-3 text-base font-semibold text-white shadow-sm transition hover:bg-violet-800 disabled:opacity-60";
const SECONDARY =
  "inline-flex min-h-12 items-center justify-center rounded-full border border-slate-300 bg-white px-5 py-3 text-base font-semibold text-slate-800 transition hover:bg-slate-50 disabled:opacity-60";

/** One move: what it is, why, what Cerebro already did, and one or two buttons. */
export function MoveCard({
  move,
  busy,
  error,
  onFinish,
  onDecide,
  onSaveReviewLink,
}: {
  move: Move;
  busy: boolean;
  error: string | null;
  onFinish: (move: Move, outcome: MoveOutcome) => Promise<boolean>;
  onDecide: (move: ApproveMove, decision: "approve" | "dismiss", text: string) => Promise<boolean>;
  onSaveReviewLink: (url: string) => Promise<boolean>;
}) {
  // A draft is approved or skipped for good; anything else can wait.
  const canWait = move.kind !== "approve";
  return (
    <div className="ypn-rise-in rounded-3xl border-2 border-violet-300 bg-white p-5 shadow-sm sm:p-6">
      <div className="flex items-start justify-between gap-3">
        <p className="text-sm font-semibold text-violet-700">Your move</p>
        <span className="shrink-0 rounded-full bg-amber-100 px-3 py-1 text-sm font-bold text-amber-950">+{move.points} points</span>
      </div>
      <h2 id="move-title" className="mt-2 text-xl font-semibold text-slate-900 sm:text-2xl">
        {move.title}
      </h2>
      <p className="mt-1.5 text-base text-slate-700">{move.why}</p>
      {move.prepared ? (
        <p className="mt-3 inline-flex items-center gap-2 rounded-full bg-emerald-50 px-3 py-1 text-sm font-semibold text-emerald-900">
          <span aria-hidden>✓</span> {move.prepared}
        </p>
      ) : null}

      {move.kind === "approve" ? <Approve move={move} busy={busy} onDecide={onDecide} /> : null}
      {move.kind === "post" ? <Post body={move.body} busy={busy} onDone={() => onFinish(move, "posted")} /> : null}
      {move.kind === "review_link" ? <ReviewLink busy={busy} onSave={onSaveReviewLink} /> : null}
      {move.kind === "call" ? (
        <div className="mt-5 flex flex-wrap gap-3">
          <a href={`tel:${move.phone.replace(/[^\d+]/g, "")}`} className={PRIMARY}>
            Call {move.phone}
          </a>
          <button type="button" disabled={busy} onClick={() => onFinish(move, "talked")} className={SECONDARY}>
            We talked
          </button>
          <button type="button" disabled={busy} onClick={() => onFinish(move, "no_answer")} className={SECONDARY}>
            No answer
          </button>
        </div>
      ) : null}
      {move.kind === "stage" ? (
        <div className="mt-5 flex flex-wrap gap-3">
          <button type="button" disabled={busy} onClick={() => onFinish(move, "same_stage")} className={PRIMARY}>
            Still {move.stageLabel}
          </button>
          <button type="button" disabled={busy} onClick={() => onFinish(move, "next_stage")} className={SECONDARY}>
            Now {move.nextLabel}
          </button>
          <Link href="/dashboard/borrowers" className="inline-flex min-h-12 items-center text-sm font-semibold text-violet-700 underline">
            Something else
          </Link>
        </div>
      ) : null}
      {move.kind === "link" ? (
        <div className="mt-5 flex flex-wrap items-center gap-3">
          <Link href={move.href} className={PRIMARY}>
            {move.button}
          </Link>
          {move.minutes ? (
            <span className="text-sm text-slate-600">
              About {move.minutes} {move.minutes === 1 ? "minute" : "minutes"}
            </span>
          ) : null}
        </div>
      ) : null}

      {error ? (
        <p role="alert" className="mt-4 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-sm font-medium text-red-900">
          {error}
        </p>
      ) : null}
      {canWait ? (
        <button type="button" disabled={busy} onClick={() => onFinish(move, "not_now")} className="mt-3 inline-flex min-h-11 items-center text-sm font-semibold text-slate-600 underline hover:text-slate-900 disabled:opacity-60">
          Not now
        </button>
      ) : null}
      {move.kind === "link" && move.optional ? (
        <button type="button" disabled={busy} onClick={() => onFinish(move, "not_for_me")} className="ml-5 mt-3 inline-flex min-h-11 items-center text-sm font-semibold text-slate-600 underline hover:text-slate-900 disabled:opacity-60">
          Not for me
        </button>
      ) : null}
    </div>
  );
}

function Approve({ move, busy, onDecide }: { move: ApproveMove; busy: boolean; onDecide: (move: ApproveMove, decision: "approve" | "dismiss", text: string) => Promise<boolean> }) {
  const [text, setText] = useState(move.body);
  const [editing, setEditing] = useState(false);
  const fieldId = useId();
  return (
    <div className="mt-4">
      {move.note ? <p className="mb-3 rounded-xl bg-amber-50 px-3 py-2 text-sm font-medium text-amber-950">{move.note}</p> : null}
      {move.subject && !move.marketing ? <p className="text-sm font-semibold text-slate-800">Subject: {move.subject}</p> : null}
      {move.marketing && move.subject ? <p className="text-sm font-semibold text-slate-800">{move.subject}</p> : null}
      {editing ? (
        <>
          <label htmlFor={fieldId} className="sr-only">
            Message
          </label>
          <textarea
            id={fieldId}
            value={text}
            onChange={(event) => setText(event.target.value)}
            maxLength={2000}
            rows={Math.min(14, Math.max(6, text.split("\n").length + 2))}
            className="mt-1 w-full rounded-xl border border-slate-300 p-3 text-base leading-relaxed text-slate-900"
          />
        </>
      ) : (
        <p className="mt-1 max-h-72 overflow-y-auto whitespace-pre-wrap rounded-xl bg-slate-50 p-4 text-base leading-relaxed text-slate-800" tabIndex={0} aria-label="Message">
          {text}
        </p>
      )}
      <div className="mt-4 flex flex-wrap items-center gap-3">
        {move.cerebroSends ? null : <CopyButton text={text} primary />}
        <button
          type="button"
          disabled={busy || !text.trim()}
          onClick={() => onDecide(move, "approve", text)}
          className={move.cerebroSends ? PRIMARY : SECONDARY}
        >
          {move.cerebroSends ? "Approve and send" : move.doneLabel}
        </button>
        {editing ? null : (
          <button type="button" disabled={busy} onClick={() => setEditing(true)} className={SECONDARY}>
            Edit
          </button>
        )}
        <button type="button" disabled={busy} onClick={() => onDecide(move, "dismiss", text)} className="inline-flex min-h-12 items-center px-2 text-sm font-semibold text-slate-600 underline hover:text-slate-900 disabled:opacity-60">
          Skip it
        </button>
      </div>
      <p className="mt-2 text-sm text-slate-600">Skipping earns the same points, so only send what sounds like you.</p>
    </div>
  );
}

function Post({ body, busy, onDone }: { body: string; busy: boolean; onDone: () => void }) {
  return (
    <div className="mt-4">
      <p className="max-h-72 overflow-y-auto whitespace-pre-wrap rounded-xl bg-slate-50 p-4 text-base leading-relaxed text-slate-800" tabIndex={0} aria-label="This week's post">
        {body}
      </p>
      <div className="mt-4 flex flex-wrap gap-3">
        <CopyButton text={body} primary />
        <a href="https://business.google.com/" target="_blank" rel="noopener noreferrer" className={SECONDARY}>
          Open Google<span className="sr-only"> (opens in a new tab)</span>
        </a>
        <button type="button" disabled={busy} onClick={onDone} className={SECONDARY}>
          Done, I posted it
        </button>
      </div>
    </div>
  );
}

function ReviewLink({ busy, onSave }: { busy: boolean; onSave: (url: string) => Promise<boolean> }) {
  const [url, setUrl] = useState("");
  const fieldId = useId();
  return (
    <form
      className="mt-4"
      onSubmit={(event) => {
        event.preventDefault();
        void onSave(url.trim());
      }}
    >
      <label htmlFor={fieldId} className="block text-sm font-semibold text-slate-800">
        Your review link
      </label>
      <input
        id={fieldId}
        type="url"
        inputMode="url"
        required
        placeholder="https://g.page/r/..."
        value={url}
        onChange={(event) => setUrl(event.target.value)}
        className="mt-1 w-full rounded-xl border border-slate-300 p-3 text-base text-slate-900"
      />
      <p className="mt-2 text-sm text-slate-600">In your Google Business Profile, tap Ask for reviews and copy the link.</p>
      <button type="submit" disabled={busy || !url.trim()} className={`mt-4 ${PRIMARY}`}>
        Save my link
      </button>
    </form>
  );
}

function CopyButton({ text, primary }: { text: string; primary?: boolean }) {
  const [label, setLabel] = useState("Copy it");
  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setLabel("Copied");
    } catch {
      setLabel("Press and hold the text to copy");
    }
    setTimeout(() => setLabel("Copy it"), 2500);
  }
  return (
    <button type="button" onClick={copy} className={primary ? PRIMARY : SECONDARY} aria-live="polite">
      {label}
    </button>
  );
}
