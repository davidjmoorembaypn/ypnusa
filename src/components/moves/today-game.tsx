"use client";

import { useEffect, useState } from "react";
import { CEREBRO_REPLIED_EVENT } from "@/components/assistant/assistant-chat";
import { track } from "@/lib/track";
import type { GameState, Move, MoveOutcome } from "@/lib/moves";
import type { PayResult, ProgressView } from "@/lib/progress";
import { MoveCard } from "./move-card";

/**
 * The loan officer's "Today": how they're doing, then one move at a time, already prepared by
 * Cerebro. Finishing one pays points and brings up the next. Everything shown comes from the
 * server's own list (src/lib/moves.ts), so a reload never changes what counts.
 */
export function TodayGame({ initial, firstName }: { initial: GameState; firstName?: string }) {
  const [state, setState] = useState(initial);
  const [win, setWin] = useState<PayResult | null>(initial.pay.gained > 0 || initial.pay.newBadges.length > 0 ? initial.pay : null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function show(next: GameState, celebrate = true) {
    setState(next);
    setWin(celebrate && (next.pay.gained > 0 || next.pay.goalMet || next.pay.newBadges.length > 0) ? next.pay : null);
  }

  // Cerebro may have just moved a borrower or a draft in the chat below: show the list as it is now.
  useEffect(() => {
    async function reload() {
      const latest = (await fetch("/api/moves").then((res) => (res.ok ? res.json() : null)).catch(() => null)) as { state?: GameState } | null;
      if (latest?.state) show(latest.state);
    }
    window.addEventListener(CEREBRO_REPLIED_EVENT, reload);
    return () => window.removeEventListener(CEREBRO_REPLIED_EVENT, reload);
  }, []);

  /** Runs one step on the server; resolves to true when it was saved. */
  async function call(url: string, init: RequestInit | undefined, celebrate: boolean): Promise<boolean> {
    setBusy(true);
    setError(null);
    try {
      const response = await fetch(url, init);
      const data = (await response.json().catch(() => ({}))) as { ok?: boolean; error?: string; state?: GameState; problems?: string[] };
      if (!response.ok || !data.ok) {
        setError([data.error ?? "Couldn't save that. Please try again.", ...(data.problems ?? [])].join(" "));
        // Handled somewhere else, or rewritten since this page loaded: bring the list up to date.
        if (response.status === 404 || response.status === 409) {
          const latest = (await fetch("/api/moves").then((res) => (res.ok ? res.json() : null)).catch(() => null)) as { state?: GameState } | null;
          if (latest?.state) show(latest.state, false);
        }
        return false;
      }
      if (data.state) show(data.state, celebrate);
      return true;
    } catch {
      setError("Couldn't reach YPN USA. Check your connection and try again.");
      return false;
    } finally {
      setBusy(false);
    }
  }

  const post = (url: string, body: unknown, celebrate = true) =>
    call(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }, celebrate);

  function finish(move: Move, outcome: MoveOutcome) {
    const done = outcome !== "not_now" && outcome !== "not_for_me";
    track(done ? "move_done" : "move_later", { kind: move.kind, outcome });
    return post("/api/moves", { key: move.key, outcome }, done);
  }

  async function decide(move: Extract<Move, { kind: "approve" }>, decision: "approve" | "dismiss", text: string) {
    track("move_done", { kind: move.kind, outcome: decision });
    const saved = await post("/api/cerebro/approvals", {
      actionId: move.actionId,
      version: move.version,
      decision,
      ...(decision === "approve" && text !== move.body ? { body: text } : {}),
    });
    // The decision is recorded; this reads the new list and pays for it.
    if (saved) await call("/api/moves", undefined, true);
    return saved;
  }

  async function saveReviewLink(reviewUrl: string) {
    const saved = await post("/api/borrower-tracker/settings", { reviewUrl });
    if (saved) await call("/api/moves", undefined, true);
    return saved;
  }

  const [current, ...rest] = state.moves;
  const progress = state.pay.progress;

  return (
    <>
      <ProgressPanel progress={progress} firstName={firstName} />
      <SetupTrail state={state} />

      <div aria-live="polite">
        {win ? <WinBanner win={win} /> : null}
      </div>

      <section aria-labelledby="move-title" className="mt-5">
        {current ? (
          <>
            <MoveCard key={cardKey(current)} move={current} busy={busy} error={error} onFinish={finish} onDecide={decide} onSaveReviewLink={saveReviewLink} />
            {rest.length > 0 ? (
              <div className="mt-3 rounded-2xl border border-slate-200 bg-white px-5 py-4">
                <h3 className="text-sm font-semibold text-slate-700">Up next</h3>
                <ol className="mt-2 space-y-2 text-sm text-slate-700">
                  {rest.slice(0, 2).map((move) => (
                    <li key={move.key} className="flex items-baseline justify-between gap-3">
                      <span>{move.title}</span>
                      <span className="shrink-0 font-semibold text-violet-700">+{move.points}</span>
                    </li>
                  ))}
                </ol>
                {rest.length > 2 ? <p className="mt-2 text-sm text-slate-500">and {rest.length - 2} more, one at a time</p> : null}
              </div>
            ) : null}
          </>
        ) : (
          <div className="rounded-3xl border border-emerald-300 bg-emerald-50 p-6 text-emerald-950">
            <h2 id="move-title" className="text-xl font-semibold">
              {state.snoozed > 0 ? "That's all for now" : "You're all caught up"}
            </h2>
            <p className="mt-1 text-sm">
              {state.snoozed > 0
                ? `${state.snoozed} ${state.snoozed === 1 ? "move you put off comes" : "moves you put off come"} back in a day or so. Cerebro keeps working until then.`
                : "Nothing needs you. Cerebro keeps answering borrowers and brings you the next move when there is one."}
            </p>
          </div>
        )}
      </section>
    </>
  );
}

/** A draft rewritten since it was shown gets a fresh card, so the old words can't be approved over the new ones. */
const cardKey = (move: Move) => (move.kind === "approve" ? `${move.key}:${move.version}` : move.key);

function ProgressPanel({ progress, firstName }: { progress: ProgressView; firstName?: string }) {
  const filled = progress.weekDone ? 100 : Math.min(100, Math.round((progress.weekMoves / progress.weekGoal) * 100));
  const earned = progress.badges.filter((badge) => badge.earned);
  return (
    <section aria-label="Your progress" className="rounded-3xl bg-[#13254a] p-5 text-white shadow-sm sm:p-6">
      <div className="flex items-center gap-4 sm:gap-6">
        <div className="relative h-20 w-20 shrink-0 sm:h-24 sm:w-24" role="img" aria-label={progress.weekDone ? "Weekly goal reached" : `${progress.weekMoves} of ${progress.weekGoal} moves this week`}>
          <svg viewBox="0 0 36 36" className="h-full w-full -rotate-90" aria-hidden>
            <circle cx="18" cy="18" r="15.5" fill="none" stroke="rgba(255,255,255,0.18)" strokeWidth="3.5" />
            <circle
              cx="18"
              cy="18"
              r="15.5"
              fill="none"
              stroke={progress.weekDone ? "#34d399" : "#fbbf24"}
              strokeWidth="3.5"
              strokeLinecap="round"
              pathLength={100}
              strokeDasharray={`${filled} 100`}
              className="transition-[stroke-dasharray] duration-700 motion-reduce:transition-none"
              opacity={filled === 0 ? 0 : 1}
            />
          </svg>
          <span aria-hidden className="absolute inset-0 flex flex-col items-center justify-center leading-none">
            <span className="text-xl font-bold sm:text-2xl">{progress.weekDone ? "✓" : `${progress.weekMoves}/${progress.weekGoal}`}</span>
            <span className="mt-1 text-xs text-white/80">moves</span>
          </span>
        </div>
        <div className="min-w-0 flex-1">
          <h1 className="text-xl font-semibold tracking-tight sm:text-2xl">{firstName ? `Hi ${firstName}` : "Today"}</h1>
          <p className="mt-1 text-sm text-white/85">
            Level {progress.levelNumber}: <span className="font-semibold text-white">{progress.level}</span> · {progress.points.toLocaleString("en-US")} points
          </p>
          <div className="mt-2 h-2 overflow-hidden rounded-full bg-white/20" aria-hidden>
            <div className="h-full rounded-full bg-gradient-to-r from-amber-300 to-emerald-400 transition-[width] duration-700 motion-reduce:transition-none" style={{ width: `${progress.levelPercent}%` }} />
          </div>
          <p className="mt-1.5 text-sm text-white/85">
            {progress.nextLevel ? `${progress.toNext} points to ${progress.nextLevel}` : "Top level reached"}
            {progress.streak > 0 ? ` · ${progress.streak} ${progress.streak === 1 ? "week" : "weeks"} in a row` : ""}
          </p>
        </div>
      </div>
      <details className="group mt-4 border-t border-white/15 pt-3 text-sm">
        <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-3 text-white/90 [&::-webkit-details-marker]:hidden">
          <span>
            Badges: {earned.length} of {progress.badges.length}
          </span>
          <span className="font-semibold underline group-open:hidden">See all</span>
          <span className="hidden font-semibold underline group-open:inline">Hide</span>
        </summary>
        <ul className="mt-2 grid gap-2 sm:grid-cols-2">
          {progress.badges.map((badge) => (
            <li key={badge.id} className={`rounded-xl px-3 py-2 ${badge.earned ? "bg-white/15" : "bg-white/5 text-white/70"}`}>
              <span className="font-semibold">
                {badge.earned ? "★ " : "☆ "}
                {badge.name}
              </span>
              <span className="block text-white/80">{badge.earned ? "Earned" : badge.how}</span>
            </li>
          ))}
        </ul>
        <p className="mt-3 text-white/75">
          Reach {progress.weekGoal} moves a week, or clear them all, to keep your streak. Points, levels and badges are just for you: they have no cash value and aren&rsquo;t credentials to advertise.
        </p>
      </details>
    </section>
  );
}

/** The one-time setup as a short trail. Gone for good once every step is done. */
function SetupTrail({ state }: { state: GameState }) {
  const { steps, doneCount } = state.setup;
  if (doneCount === steps.length) return null;
  const nextId = steps.find((step) => !step.done)?.id;
  return (
    <section aria-label="Setup" className="mt-4 rounded-2xl border border-slate-200 bg-white px-4 py-3 sm:px-5">
      <p className="text-sm font-semibold text-slate-700">
        Setup: {doneCount} of {steps.length} done
      </p>
      <ol className="mt-3 flex">
        {steps.map((step, index) => (
          <li key={step.id} className="relative flex flex-1 flex-col items-center text-center">
            {index > 0 ? <span aria-hidden className={`absolute right-1/2 top-3.5 h-0.5 w-full ${step.done && steps[index - 1].done ? "bg-emerald-500" : "bg-slate-200"}`} /> : null}
            <span
              aria-hidden
              className={`relative z-10 flex h-7 w-7 items-center justify-center rounded-full text-xs font-bold ${
                step.done ? "bg-emerald-600 text-white" : step.id === nextId ? "bg-violet-700 text-white ring-4 ring-violet-100" : "bg-slate-200 text-slate-700"
              }`}
            >
              {step.done ? "✓" : index + 1}
            </span>
            <span className="mt-1.5 text-xs font-medium text-slate-700">
              {step.short}
              <span className="sr-only">{step.done ? ", done" : ", to do"}</span>
            </span>
          </li>
        ))}
      </ol>
    </section>
  );
}

function WinBanner({ win }: { win: PayResult }) {
  const lines = [
    win.levelUp ? `Level up: you're now ${win.levelUp}` : null,
    win.goalMet ? `Weekly goal reached${win.progress.streak > 1 ? `, ${win.progress.streak} weeks in a row` : ""}` : null,
    win.newBadges.length ? `New badge${win.newBadges.length === 1 ? "" : "s"}: ${win.newBadges.join(", ")}` : null,
  ].filter(Boolean);
  return (
    <div className="ypn-pop mt-4 flex items-center gap-3 rounded-2xl border border-emerald-300 bg-emerald-50 px-4 py-3 text-emerald-950" role="status">
      <span className="rounded-full bg-emerald-700 px-3 py-1 text-sm font-bold text-white">{win.gained > 0 ? `+${win.gained}` : "★"}</span>
      <span className="text-sm font-semibold">{lines.length ? lines.join(". ") + "." : "Nice work. That one's done."}</span>
    </div>
  );
}
