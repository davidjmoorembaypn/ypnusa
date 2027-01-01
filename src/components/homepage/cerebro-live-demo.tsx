"use client";

import { useId, useState } from "react";
import { trackCerebroDemoStarted } from "@/lib/conversion-events";
import { track } from "@/lib/track";
import { whisperText } from "@/lib/voice/whisper";

/** Mirrors DEMO_MAX_TURNS in src/lib/ai/borrower-demo.ts (the server enforces it too). */
const MAX_TURNS = 10;
const MAX_CHARS = 400;
const DEMO_TIMEOUT_MS = 60_000;

interface Turn {
  role: "user" | "assistant";
  content: string;
}

type HandoffKey = "goal" | "program" | "priceRange" | "area" | "timeline";
type Handoff = Partial<Record<HandoffKey, string>>;

const HANDOFF_LABELS: readonly [HandoffKey, string][] = [
  ["goal", "Goal"],
  ["program", "Program interest"],
  ["priceRange", "Price range"],
  ["area", "Area"],
  ["timeline", "Timeline"],
];

interface Scenario {
  id: string;
  label: string;
  /** The borrower's opening line, sent to the live demo when the button is tapped. */
  opener: string;
  /** Shown only when the live demo can't answer: a made-up example of the same conversation. */
  sample: { reply: string; handoff: Handoff; followUp: string };
}

const SCENARIOS: readonly Scenario[] = [
  {
    id: "fha",
    label: "FHA First-Time Buyer",
    opener: "We've never bought a home and don't have much saved. We're looking around $380,000 in Visalia and want to move by summer. Can we buy this year?",
    sample: {
      reply:
        "Many first-time buyers look at FHA loans, which are designed for smaller down payments. Your loan officer will confirm what fits you. Is this your first home, and is it OK for them to reach out tomorrow?",
      handoff: { goal: "First home purchase", program: "FHA", priceRange: "About $380,000", area: "Visalia, CA", timeline: "By summer" },
      followUp: "Hi, this is [Your Name], your local loan officer. Thanks for asking about a first home in Visalia. Do you have 15 minutes today to go over your options?",
    },
  },
  {
    id: "va",
    label: "VA Zero-Down Inquiry",
    opener: "I served six years in the Army. Somebody told me I can buy with nothing down. I'm renting in Clovis and my lease ends in about 90 days. Thinking $450,000.",
    sample: {
      reply:
        "Thank you for your service. VA loans are a benefit for eligible veterans and service members, and many are made with no down payment. Your loan officer will check your eligibility. Do you have your Certificate of Eligibility yet?",
      handoff: { goal: "Purchase, currently renting", program: "VA", priceRange: "About $450,000", area: "Clovis, CA", timeline: "About 90 days" },
      followUp: "Hi, this is [Your Name], your local loan officer. Thank you for your service. I can help you request your Certificate of Eligibility. OK if I call after 4 today?",
    },
  },
  {
    id: "dscr",
    label: "DSCR Real Estate Investor",
    opener: "I own two rentals and I'm self-employed, so my tax returns make it hard. I want a duplex in Fresno around $520,000 in the next 30 days. Any options?",
    sample: {
      reply:
        "Some investors use DSCR loans, where the lender looks mainly at the property's rental income compared with its payment. Your loan officer will tell you what's available. What rent do you expect the duplex to bring in?",
      handoff: { goal: "Investment purchase (third rental)", program: "DSCR", priceRange: "About $520,000", area: "Fresno, CA", timeline: "Next 30 days" },
      followUp: "Hi, this is [Your Name], your local loan officer. I work with investors on DSCR and other options. Can I call you tomorrow morning about the Fresno duplex?",
    },
  },
];

/**
 * What the card shows before anyone types: a real reply the live demo gave (Dec 29 2026) to the
 * FHA first-time buyer opener, with its handoff and drafted text exactly as returned. The borrower
 * is made up. It is in the first HTML, so the card never opens on empty "Waiting" rows.
 */
const EXAMPLE = {
  turns: [
    { role: "user", content: SCENARIOS[0].opener },
    {
      role: "assistant",
      content:
        "Congratulations on starting this journey! Many first-time buyers with limited savings look at programs like FHA, USDA (depending on the location), or conventional loans with low down payment options, and there can also be down payment assistance programs in California. I can't say whether you'll qualify, but a summer move is a reasonable timeline to start working toward, and the loan officer can look at your full picture and tell you what fits. Do you have a rough idea of how much you've saved, and are you both working steady jobs right now?",
    },
  ] as Turn[],
  handoff: { goal: "First home purchase", priceRange: "About $380,000", area: "Visalia, CA", timeline: "By summer" } as Handoff,
  followUp:
    "Hi, this is [Your Name]. Thanks for reaching out about buying your first home in Visalia by summer. I'd love to walk through your options on a quick call. What time works best for you?",
};

type Mode = "example" | "live" | "sample";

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
export function CerebroLiveDemo() {
  const inputId = useId();
  const [mode, setMode] = useState<Mode>("example");
  const [turns, setTurns] = useState<Turn[]>(EXAMPLE.turns);
  const [handoff, setHandoff] = useState<Handoff>(EXAMPLE.handoff);
  const [followUp, setFollowUp] = useState(EXAMPLE.followUp);
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const sample = mode === "sample";
  const example = mode === "example";
  // The opening example is not the visitor's conversation, so it uses none of their messages.
  const liveTurns = example ? [] : turns;
  const asked = liveTurns.filter((turn) => turn.role === "user").length;
  const finished = (asked >= MAX_TURNS && !sending) || sample;
  const score = readinessScore(handoff);
  // Until the first live reply lands, the dashboard keeps showing the example rather than blank rows.
  const handoffIsExample = example || (mode === "live" && !turns.some((turn) => turn.role === "assistant"));

  function startOver() {
    setMode("example");
    setTurns(EXAMPLE.turns);
    setHandoff(EXAMPLE.handoff);
    setFollowUp(EXAMPLE.followUp);
    setDraft("");
    setError("");
    track("cerebro_live_demo_restart", { sample });
  }

  function showSample(scenario: Scenario) {
    setTurns([
      { role: "user", content: scenario.opener },
      { role: "assistant", content: scenario.sample.reply },
    ]);
    setHandoff(scenario.sample.handoff);
    setFollowUp(scenario.sample.followUp);
    setMode("sample");
    setError("");
    track("cerebro_live_demo_sample", { scenario: scenario.id });
  }

  async function send(text: string, scenario?: Scenario) {
    const message = text.trim().slice(0, MAX_CHARS);
    if (!message || sending || asked >= MAX_TURNS) return;
    const previous = liveTurns;
    const next: Turn[] = [...previous, { role: "user", content: message }];
    setMode("live");
    setTurns(next);
    setDraft("");
    setError("");
    setSending(true);
    if (previous.length === 0) trackCerebroDemoStarted("home", scenario?.id);
    track("cerebro_live_demo_send", { turn: next.filter((turn) => turn.role === "user").length, scenario: scenario?.id });
    const fail = (message_: string) => {
      if (scenario && previous.length === 0) {
        showSample(scenario);
        return;
      }
      // Give the visitor their message back so a retry doesn't lose it.
      if (previous.length === 0) {
        setMode("example");
        setTurns(EXAMPLE.turns);
      } else {
        setTurns(previous);
      }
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
      // The first live reply replaces the example's details; later ones add to the visitor's own.
      setHandoff((current) => (previous.length === 0 ? { ...body.handoff } : { ...current, ...body.handoff }));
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
            <span className={`rounded-full px-3 py-1 text-xs font-semibold ${mode === "live" ? "bg-emerald-100 text-emerald-900" : "bg-amber-100 text-amber-950"}`}>
              {mode === "live" ? "Live AI" : sample ? "Sample" : "Example"}
            </span>
          </div>

          {turns.length === 0 ? null : (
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
                  <span className={`block text-xs font-semibold uppercase tracking-wide ${turn.role === "user" ? "text-slate-200" : "text-violet-800"}`}>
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

          {example ? (
            <div className="mt-5 border-t border-slate-200 pt-4">
              <p className="text-sm font-semibold text-slate-900">Try it live with a made-up borrower</p>
              <div className="mt-2 flex flex-wrap gap-2">
                {SCENARIOS.map((scenario) => (
                  <button
                    key={scenario.id}
                    type="button"
                    onClick={() => void send(scenario.opener, scenario)}
                    className="min-h-11 rounded-full border border-slate-300 px-4 py-2 text-left text-sm font-semibold text-slate-900 hover:border-violet-400 hover:bg-violet-50"
                  >
                    {scenario.label}
                  </button>
                ))}
              </div>
            </div>
          ) : null}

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
                placeholder={asked ? "Reply as the borrower…" : "Or type your own borrower question…"}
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
              {asked ? `${MAX_TURNS - asked} of ${MAX_TURNS} messages left. ` : ""}Use made-up details only. Nothing you type is saved, and no real name, phone number, email or Social Security number belongs here.
            </p>
          )}
          {mode === "live" && asked > 0 && !sending ? (
            <button type="button" onClick={startOver} className="mt-2 self-start text-xs font-semibold text-violet-800 underline underline-offset-2 hover:text-violet-950">
              Back to the example
            </button>
          ) : null}
          <p role="alert" className="text-xs text-rose-700">
            {error}
          </p>
        </div>

        <div className="rounded-3xl border border-emerald-300 bg-white p-4 shadow-sm sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3">
            <h3 className="text-sm font-semibold text-slate-900">In your dashboard: instant handoff</h3>
            <span className="rounded-full bg-violet-100 px-3 py-1 text-xs font-semibold text-violet-900">
              {handoffIsExample ? "Example handoff" : sample ? "Sample handoff" : "From your chat"}
            </span>
          </div>
          <dl className="mt-4 grid grid-cols-[minmax(0,7.5rem)_minmax(0,1fr)] gap-x-3 gap-y-2 text-sm">
            {HANDOFF_LABELS.map(([key, label]) => (
              <div key={key} className="contents">
                <dt className="font-medium text-slate-600">{label}</dt>
                <dd className={`break-words font-semibold ${handoff[key] ? "text-slate-900" : "text-slate-500"}`}>{handoff[key] ?? "Not shared yet"}</dd>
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
          <p className="mt-1 text-xs text-slate-500">Readiness counts the details shared so far. It is not a credit decision.</p>

          <div className="mt-4 rounded-2xl border border-slate-200 bg-slate-50 p-4">
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-700">Text Cerebro drafts for you</p>
            <p className={`mt-2 text-sm leading-relaxed ${followUp ? "text-slate-900" : "text-slate-500"}`}>{followUp || "No text drafted for this reply yet."}</p>
            {/* A rounded box, not a pill: the note runs to several lines on phones, and a full
                pill bulged around it and squashed the dot into a line. */}
            <p className="mt-3 flex items-start gap-2 rounded-xl bg-amber-100 px-3 py-2 text-xs font-semibold leading-5 text-amber-950">
              <span aria-hidden className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-amber-600" />
              Cerebro follows up by email with borrowers who opted in, and drafts texts for you to send. Prefer to approve each email first? Switch that on anytime.
            </p>
          </div>
        </div>
      </div>

      <div className="mt-5 rounded-3xl border border-dashed border-slate-300 bg-slate-50 p-4 sm:p-5">
        <div className="flex flex-wrap items-center gap-2">
          <h3 className="text-sm font-semibold text-slate-900">Next: the same handoff by phone</h3>
          <span className="rounded-full bg-amber-100 px-3 py-1 text-xs font-semibold text-amber-950">Coming soon</span>
        </div>
        <p className="mt-2 text-sm leading-relaxed text-slate-700">
          When a caller asks for you, your phone rings and this is what you hear before you pick up the call:{" "}
          <q className="font-semibold text-slate-900">{whisperText({ leadType: /refinanc/i.test(handoff.goal ?? "") ? "refinance" : "buyer" })}</q>
        </p>
      </div>

      <p className="mt-4 text-center text-xs text-slate-600">
        Marketing technology only — not a commitment to lend. The live demo saves nothing, and the example and samples use made-up borrowers. Not a promise of leads or loans. Cerebro never quotes or locks rates and
        never makes credit decisions; every borrower is handed to you, the licensed loan officer.
      </p>
    </div>
  );
}
