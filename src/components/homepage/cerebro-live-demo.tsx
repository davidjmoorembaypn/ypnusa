"use client";

import { useId, useState } from "react";
import { track } from "@/lib/track";

/** Mirrors DEMO_MAX_TURNS in src/lib/ai/borrower-demo.ts (the server enforces it too). */
const MAX_TURNS = 3;
const MAX_CHARS = 400;

interface Turn {
  role: "user" | "assistant";
  content: string;
}

type Handoff = Partial<Record<"goal" | "program" | "priceRange" | "area" | "timeline", string>>;

const HANDOFF_LABELS: readonly [keyof Handoff, string][] = [
  ["goal", "Goal"],
  ["program", "Program interest"],
  ["priceRange", "Price range"],
  ["area", "Area"],
  ["timeline", "Timeline"],
];

const SUGGESTIONS = [
  "Can I buy my first home with a small down payment?",
  "I'm a veteran. Do I need a down payment?",
  "I'm self-employed. Can I still get a mortgage?",
];

/**
 * "Try it yourself": the visitor plays a borrower for up to three messages, Cerebro answers live,
 * and the handoff card a loan officer would get fills in as they go. Nothing is saved.
 */
export function CerebroLiveDemo() {
  const inputId = useId();
  const [turns, setTurns] = useState<Turn[]>([]);
  const [handoff, setHandoff] = useState<Handoff>({});
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const asked = turns.filter((turn) => turn.role === "user").length;
  const finished = asked >= MAX_TURNS && !sending;

  async function send(text: string) {
    const message = text.trim().slice(0, MAX_CHARS);
    if (!message || sending || asked >= MAX_TURNS) return;
    const next: Turn[] = [...turns, { role: "user", content: message }];
    setTurns(next);
    setDraft("");
    setError("");
    setSending(true);
    track("cerebro_live_demo_send", { turn: next.filter((turn) => turn.role === "user").length });
    try {
      const response = await fetch("/api/cerebro-demo", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ messages: next }),
      });
      const body = (await response.json().catch(() => null)) as
        | { ok: true; reply: string; handoff: Handoff }
        | { ok: false; error?: { message?: string } }
        | null;
      if (!response.ok || !body || !body.ok) {
        // Give the visitor their message back so a retry doesn't use up a turn.
        setTurns(turns);
        setDraft(message);
        setError((body && !body.ok && body.error?.message) || "The live demo isn't answering right now. Try again in a moment.");
        return;
      }
      setTurns([...next, { role: "assistant", content: body.reply }]);
      setHandoff((current) => ({ ...current, ...body.handoff }));
    } catch {
      setTurns(turns);
      setDraft(message);
      setError("The live demo isn't answering right now. Try again in a moment.");
    } finally {
      setSending(false);
    }
  }

  return (
    <section aria-labelledby={`${inputId}-title`} className="mt-10 rounded-3xl border border-violet-200 bg-violet-50/60 p-4 sm:p-6">
      <div className="text-center">
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-violet-800">Try it yourself</p>
        <h3 id={`${inputId}-title`} className="mt-2 text-xl font-semibold text-slate-900">
          Ask Cerebro what your borrowers ask
        </h3>
        <p className="mt-2 text-sm text-slate-700">
          Play the borrower for up to {MAX_TURNS} messages and watch the handoff card fill in. Nothing you type is saved.
        </p>
      </div>

      <div className="mt-5 grid gap-5 lg:grid-cols-2">
        <div className="rounded-3xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
          {turns.length === 0 ? (
            <div className="flex flex-col gap-2">
              {SUGGESTIONS.map((suggestion) => (
                <button
                  key={suggestion}
                  type="button"
                  onClick={() => send(suggestion)}
                  className="min-h-11 rounded-2xl border border-slate-300 px-4 py-2 text-left text-sm text-slate-900 hover:border-violet-400 hover:bg-violet-50"
                >
                  {suggestion}
                </button>
              ))}
            </div>
          ) : (
            <ol className="flex flex-col gap-3" aria-live="polite">
              {turns.map((turn, index) => (
                <li
                  key={index}
                  className={`max-w-[88%] rounded-2xl px-4 py-2.5 text-sm leading-relaxed ${
                    turn.role === "user"
                      ? "self-end rounded-br-md bg-slate-900 text-white"
                      : "self-start rounded-bl-md border border-slate-200 bg-slate-50 text-slate-900"
                  }`}
                >
                  <span className={`block text-[11px] font-semibold uppercase tracking-wide ${turn.role === "user" ? "text-slate-200" : "text-violet-800"}`}>
                    {turn.role === "user" ? "You (borrower)" : "Cerebro"}
                  </span>
                  {turn.content}
                </li>
              ))}
              {sending ? (
                <li className="self-start rounded-2xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-sm text-slate-600">Cerebro is typing…</li>
              ) : null}
            </ol>
          )}

          {finished ? (
            <div className="mt-4 rounded-2xl border border-emerald-300 bg-emerald-50 p-4 text-sm text-emerald-950">
              <p className="font-semibold">That&rsquo;s the demo.</p>
              <p className="mt-1">On a paid plan Cerebro has these conversations on your own page, day and night, and sends you the ready borrowers.</p>
              <a
                href="#claim"
                onClick={() => track("cerebro_live_demo_zip_cta", {})}
                className="mt-3 inline-flex min-h-11 items-center rounded-full bg-violet-800 px-5 text-sm font-semibold text-white hover:bg-violet-900"
              >
                Check my ZIP code
              </a>
            </div>
          ) : (
            <form
              className="mt-4 flex gap-2"
              onSubmit={(event) => {
                event.preventDefault();
                void send(draft);
              }}
            >
              <label htmlFor={inputId} className="sr-only">
                Your question as a borrower
              </label>
              <input
                id={inputId}
                value={draft}
                maxLength={MAX_CHARS}
                onChange={(event) => setDraft(event.target.value)}
                placeholder="Type a borrower question…"
                disabled={sending}
                className="min-h-11 min-w-0 flex-1 rounded-full border border-slate-300 px-4 text-sm text-slate-900 focus:border-violet-500 focus:outline-none"
              />
              <button
                type="submit"
                disabled={sending || !draft.trim()}
                className="min-h-11 shrink-0 rounded-full bg-violet-800 px-5 text-sm font-semibold text-white hover:bg-violet-900 disabled:opacity-50"
              >
                Send
              </button>
            </form>
          )}
          <p className="mt-2 text-xs text-slate-600">
            {finished ? "" : `${MAX_TURNS - asked} of ${MAX_TURNS} messages left. Please don't share real contact details.`}
          </p>
          <p role="alert" className="text-xs text-rose-700">
            {error}
          </p>
        </div>

        <div className="rounded-3xl border border-emerald-300 bg-white p-4 shadow-sm sm:p-5">
          <div className="flex items-center justify-between gap-3 border-b border-slate-200 pb-3">
            <h4 className="text-sm font-semibold text-slate-900">What the loan officer would get</h4>
            <span className="rounded-full bg-emerald-100 px-3 py-1 text-xs font-semibold text-emerald-900">Live</span>
          </div>
          <dl className="mt-4 grid grid-cols-[minmax(0,7.5rem)_minmax(0,1fr)] gap-x-3 gap-y-2 text-sm">
            {HANDOFF_LABELS.map(([key, label]) => (
              <div key={key} className="contents">
                <dt className="font-medium text-slate-600">{label}</dt>
                <dd className={`break-words font-semibold ${handoff[key] ? "text-slate-900" : "text-slate-400"}`}>{handoff[key] ?? "Waiting…"}</dd>
              </div>
            ))}
          </dl>
          <p className="mt-4 text-xs text-slate-600">
            In the real version Cerebro also asks how the borrower wants to be contacted and books a call with you.
          </p>
        </div>
      </div>
    </section>
  );
}
