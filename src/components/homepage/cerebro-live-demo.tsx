"use client";

import { useId, useState } from "react";
import { trackCerebroDemoStarted } from "@/lib/conversion-events";
import type { DemoScenario, Handoff, HandoffKey } from "@/lib/demo-scenarios";
import { track } from "@/lib/track";

/** Mirrors DEMO_MAX_TURNS in src/lib/ai/borrower-demo.ts (the server enforces it too). */
const MAX_TURNS = 10;
const MAX_CHARS = 400;
const DEMO_TIMEOUT_MS = 60_000;

interface Turn {
  role: "user" | "assistant";
  content: string;
}

const HANDOFF_LABELS: readonly [HandoffKey, string][] = [
  ["goal", "Goal"],
  ["program", "Program interest"],
  ["priceRange", "Price range"],
  ["area", "Area"],
  ["timeline", "Timeline"],
];

/** Share of the five handoff details the borrower has given, as 0 to 100. Informational, never a credit score. */
function readinessScore(handoff: Handoff): number {
  const filled = HANDOFF_LABELS.filter(([key]) => Boolean(handoff[key])).length;
  return Math.round((filled / HANDOFF_LABELS.length) * 100);
}

/**
 * The homepage's live Cerebro sandbox. The visitor plays a borrower for up to three messages
 * (or taps a scenario to start), Cerebro answers live through /api/cerebro-demo, and the dashboard
 * handoff card fills in as they go: details, a readiness score and a drafted text for the loan
 * officer. Nothing is saved. If the live demo can't answer the opening message, a made-up sample of
 * the same scenario is shown instead, clearly labeled.
 */
export function CerebroLiveDemo({ scenarios, source = "home" }: { scenarios: readonly DemoScenario[]; source?: string }) {
  const inputId = useId();
  const [turns, setTurns] = useState<Turn[]>([]);
  const [handoff, setHandoff] = useState<Handoff>({});
  const [followUp, setFollowUp] = useState("");
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const [sample, setSample] = useState(false);
  const asked = turns.filter((turn) => turn.role === "user").length;
  const finished = (asked >= MAX_TURNS && !sending) || sample;
  const score = readinessScore(handoff);

  function startOver() {
    setTurns([]);
    setHandoff({});
    setFollowUp("");
    setDraft("");
    setError("");
    setSample(false);
    track("cerebro_live_demo_restart", { sample });
  }

  function showSample(scenario: DemoScenario, sample: NonNullable<DemoScenario["sample"]>) {
    setTurns([
      { role: "user", content: scenario.opener },
      { role: "assistant", content: sample.reply },
    ]);
    setHandoff(sample.handoff);
    setFollowUp(sample.followUp);
    setSample(true);
    setError("");
    track("cerebro_live_demo_sample", { scenario: scenario.id });
  }

  async function send(text: string, scenario?: DemoScenario) {
    const message = text.trim().slice(0, MAX_CHARS);
    if (!message || sending || asked >= MAX_TURNS) return;
    const previous = turns;
    const next: Turn[] = [...previous, { role: "user", content: message }];
    setTurns(next);
    setDraft("");
    setError("");
    setSending(true);
    if (previous.length === 0) trackCerebroDemoStarted(source, scenario?.id);
    track("cerebro_live_demo_send", { turn: next.filter((turn) => turn.role === "user").length, scenario: scenario?.id });
    const fail = (message_: string) => {
      if (scenario?.sample && previous.length === 0) {
        showSample(scenario, scenario.sample);
        return;
      }
      // Give the visitor their message back so a retry doesn't lose it.
      setTurns(previous);
      setDraft(message);
      setError(message_);
    };
    try {
      const response = await fetch("/api/cerebro-demo", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ messages: next }),
        // Longer than the server's own AI limit, so this only ends a connection that has really died.
        signal: AbortSignal.timeout(DEMO_TIMEOUT_MS),
      });
      const body = (await response.json().catch(() => null)) as
        | { ok: true; reply: string; handoff: Handoff; followUp?: string }
        | { ok: false; error?: string }
        | null;
      if (!response.ok || !body || !body.ok) {
        fail((body && !body.ok && typeof body.error === "string" && body.error) || "The live demo isn't answering right now. Try again in a moment.");
        return;
      }
      setTurns([...next, { role: "assistant", content: body.reply }]);
      setHandoff((current) => ({ ...current, ...body.handoff }));
      // Always replace the draft: when this reply has none that passed the checks, clear the old one.
      setFollowUp(body.followUp ?? "");
    } catch {
      fail("The live demo isn't answering right now. Try again in a moment.");
    } finally {
      setSending(false);
    }
  }

  return (
    <div>
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2" data-clarity-mask="true">
        <div className="flex flex-col rounded-3xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
          <div className="flex items-center justify-between gap-3 border-b border-slate-200 pb-3">
            <h3 className="text-sm font-semibold text-slate-900">Borrower chat</h3>
            <span className={`rounded-full px-3 py-1 text-xs font-semibold ${sample ? "bg-amber-100 text-amber-950" : "bg-emerald-100 text-emerald-900"}`}>
              {sample ? "Sample" : "Live AI"}
            </span>
          </div>

          {turns.length === 0 ? (
            <div className="mt-4 flex flex-col gap-2">
              <p className="text-sm text-slate-700">{scenarios.length ? "Tap a borrower to start, or type your own question below." : "Type a borrower's question below."}</p>
              {scenarios.map((scenario) => (
                <button
                  key={scenario.id}
                  type="button"
                  onClick={() => void send(scenario.opener, scenario)}
                  className="min-h-11 rounded-2xl border border-slate-300 px-4 py-2.5 text-left text-sm font-semibold text-slate-900 hover:border-violet-400 hover:bg-violet-50"
                >
                  {scenario.label}
                </button>
              ))}
            </div>
          ) : (
            <ol className="mt-4 flex flex-col gap-3" aria-live="polite">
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
                    {turn.role === "user" ? "Borrower" : "Cerebro"}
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
              {sample ? <p className="mb-2 text-xs text-emerald-900">The live demo is busy, so this is a made-up sample of the same conversation.</p> : null}
              <a
                href="#claim"
                onClick={() => track("cerebro_live_demo_zip_cta", { sample })}
                className="font-semibold text-emerald-950 underline decoration-emerald-600 underline-offset-4 hover:text-emerald-800"
              >
                Want Cerebro qualifying borrowers like this 24/7 in your ZIP code? Check your ZIP above →
              </a>
              <button
                type="button"
                onClick={startOver}
                className="mt-3 block min-h-11 rounded-full border border-emerald-400 bg-white px-4 py-2 text-sm font-semibold text-emerald-950 hover:bg-emerald-100"
              >
                {sample ? "Try the live demo again" : "Start a new conversation"}
              </button>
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
                placeholder={asked ? "Reply as the borrower…" : "Type a borrower question…"}
                disabled={sending}
                className="min-h-11 min-w-0 flex-1 rounded-full border border-slate-300 px-4 text-base text-slate-900 focus:border-violet-500 focus:outline-none"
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
          {finished ? null : (
            <p className="mt-2 text-xs text-slate-600">
              {MAX_TURNS - asked} of {MAX_TURNS} messages left. This is a demo: use made-up details only. Nothing you type is saved, and no real name, phone number, email or Social Security number belongs here.
            </p>
          )}
          <p role="alert" className="text-xs text-rose-700">
            {error}
          </p>
        </div>

        <div className="rounded-3xl border border-emerald-300 bg-white p-4 shadow-sm sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3">
            <h3 className="text-sm font-semibold text-slate-900">In your dashboard: instant handoff</h3>
            <span className="rounded-full bg-violet-100 px-3 py-1 text-xs font-semibold text-violet-900">Updates as Cerebro replies</span>
          </div>
          <dl className="mt-4 grid grid-cols-[minmax(0,7.5rem)_minmax(0,1fr)] gap-x-3 gap-y-2 text-sm">
            {HANDOFF_LABELS.map(([key, label]) => (
              <div key={key} className="contents">
                <dt className="font-medium text-slate-600">{label}</dt>
                <dd className={`break-words font-semibold ${handoff[key] ? "text-slate-900" : "text-slate-500"}`}>{handoff[key] ?? "Waiting…"}</dd>
              </div>
            ))}
            <div className="contents">
              <dt className="font-medium text-slate-600">Readiness score</dt>
              <dd className="font-semibold text-slate-900">
                {score}/100
                <span
                  className="mt-1 block h-2 w-full overflow-hidden rounded-full bg-slate-100"
                  role="progressbar"
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={score}
                  aria-label="Readiness score"
                >
                  <span className="block h-full rounded-full bg-gradient-to-r from-violet-500 to-emerald-500" style={{ width: `${score}%` }} />
                </span>
              </dd>
            </div>
          </dl>
          <p className="mt-1 text-[11px] text-slate-500">Readiness counts the details shared so far. It is not a credit decision.</p>

          <div className="mt-4 rounded-2xl border border-slate-200 bg-slate-50 p-4">
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-700">SMS follow-up Cerebro writes</p>
            <p className={`mt-2 text-sm leading-relaxed ${followUp ? "text-slate-900" : "text-slate-500"}`}>{followUp || "Waiting…"}</p>
            <p className="mt-3 inline-flex items-center gap-2 rounded-full bg-amber-100 px-3 py-1 text-xs font-semibold text-amber-950">
              <span aria-hidden className="h-2 w-2 rounded-full bg-amber-600" />
              Cerebro texts borrowers who opted in, so you can stay with your signings. Prefer to approve each one first? Switch that on anytime.
            </p>
          </div>
        </div>
      </div>

      <p className="mt-4 text-center text-xs text-slate-600">
        Marketing technology only — not a commitment to lend. The live demo saves nothing, and the samples use made-up borrowers. Not a promise of leads or loans. Cerebro never quotes or locks rates and
        never makes credit decisions; every borrower is handed to you, the licensed loan officer.
      </p>
    </div>
  );
}
