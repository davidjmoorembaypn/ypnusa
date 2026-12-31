"use client";

import { useState } from "react";
import { track } from "@/lib/track";
import type { ListingPack } from "@/lib/listing-packs";

const PRIMARY =
  "inline-flex min-h-12 items-center justify-center rounded-full bg-violet-700 px-6 text-base font-semibold text-white transition hover:bg-violet-800 disabled:opacity-60";
const QUIET = "min-h-11 text-sm font-semibold text-slate-700 underline underline-offset-4 disabled:opacity-60";

async function copyText(value: string, label: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(value);
    track("listings_detail_copied", { field: label });
    return true;
  } catch {
    return false; // clipboard blocked: the answer stays on screen and can be selected
  }
}

/**
 * Opens the site in its own window on the right half of a computer screen, so this page and the
 * site's form are both in view. False on a phone, or when the browser blocks it: the caller's
 * ordinary new-tab link then does the job.
 */
function openBeside(url: string): boolean {
  if (!window.matchMedia("(min-width: 1024px) and (pointer: fine)").matches) return false;
  const { availWidth, availHeight } = window.screen;
  const width = Math.max(520, Math.round(availWidth / 2));
  const opened = window.open(url, "ypn_listing_site", `popup,width=${width},height=${availHeight},left=${availWidth - width},top=0`);
  if (!opened) return false;
  try {
    opened.opener = null;
  } catch {
    /** already on another site */
  }
  return true;
}

/**
 * One listing site, one thing on screen at a time: open it, hand over each answer in turn, finish.
 * "Next" copies the next answer as it shows it, so each question on the site's form is one tap
 * here and one paste there.
 */
export function ListingGuide({
  pack,
  position,
  saving,
  onDone,
  onWait,
  onStep,
  onBeside,
}: {
  pack: ListingPack;
  /** "1 of 2" for the main sites, "Extra" for the rest. */
  position: string;
  saving: boolean;
  onDone: () => void;
  onWait: () => void;
  /** Tells Cerebro which form question is on screen. */
  onStep: (label: string | undefined) => void;
  /** The site opened in its own window, covering the right half of the screen. */
  onBeside: () => void;
}) {
  const shortName = pack.siteName.split(" ").slice(0, pack.siteId === "data-axle" ? 2 : 1).join(" ");
  const answers = pack.imports ? [] : pack.fields;
  const [phase, setPhase] = useState<"open" | "answers" | "finish">("open");
  const [index, setIndex] = useState(0);
  const [copied, setCopied] = useState(false);
  const [help, setHelp] = useState<number | null>(null);
  const field = answers[index];

  async function showAnswer(next: number) {
    const answer = answers[next];
    setPhase("answers");
    setIndex(next);
    setCopied(false);
    onStep(answer?.label);
    if (answer && !answer.choose) setCopied(await copyText(answer.value, answer.label));
  }

  function openSite(event: React.MouseEvent) {
    track("listings_site_opened", { site: pack.siteId });
    // Copy first: once the other window has the focus the browser refuses.
    void showAnswer(0);
    if (openBeside(pack.url)) {
      event.preventDefault();
      onBeside();
    }
  }

  function next() {
    if (index + 1 < answers.length) void showAnswer(index + 1);
    else {
      setPhase("finish");
      onStep(undefined);
    }
  }

  function back() {
    if (phase === "finish" && answers.length) void showAnswer(answers.length - 1);
    else if (phase === "answers" && index > 0) void showAnswer(index - 1);
    else {
      setPhase("open");
      onStep(undefined);
    }
  }

  const following = answers[index + 1];

  return (
    <section aria-labelledby="listing-now" className="rounded-3xl border-2 border-violet-300 bg-white p-5 sm:p-7">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="listing-now" className="text-xl font-semibold text-slate-900">
          {pack.siteName}
        </h2>
        <p className="text-sm text-slate-600">
          {position} · about {pack.minutes} minutes
        </p>
      </div>

      {phase === "open" ? (
        <div className="mt-4">
          <p className="text-base text-slate-800">{pack.yourPart[0]}</p>
          <a href={pack.url} target="_blank" rel="noopener noreferrer" onClick={openSite} className={`mt-5 w-full sm:w-auto ${PRIMARY}`}>
            Open {shortName}
            <span className="sr-only"> (opens in a new window)</span>
          </a>
          <p className="mt-3 text-sm text-slate-600 lg:hidden">On a phone, you switch between two tabs. It is quicker on a computer, where both fit side by side.</p>
          <p className="mt-3 hidden text-sm text-slate-600 lg:block">It opens in a window on the right. Keep this page on the left.</p>
        </div>
      ) : null}

      {phase === "answers" && field ? (
        <div className="mt-4">
          {index === 0 && pack.yourPart[1] ? <p className="mb-4 text-sm text-slate-700">{pack.yourPart[1]}</p> : null}
          <div aria-live="polite">
            <p className="text-sm font-semibold text-slate-600">
              When {shortName} asks for <span className="text-slate-900">{field.label}</span>
            </p>
            <div className="mt-2 max-h-60 overflow-y-auto whitespace-pre-line break-words rounded-2xl bg-violet-50 p-4 text-lg font-semibold text-slate-900">
              {field.value}
            </div>
            <p className="mt-2 text-sm font-medium text-emerald-800">
              {field.choose ? "Pick this one on the form." : copied ? "✓ Copied. Click the box on the form and paste." : "Type this in, or tap Copy again."}
            </p>
            {field.note ? <p className="mt-1 text-sm text-slate-600">{field.note}</p> : null}
          </div>
          <div className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-2">
            <button type="button" onClick={next} className={`w-full sm:w-auto ${PRIMARY}`}>
              {following ? `Next: ${following.label.length > 28 ? "one question" : following.label}` : "That's all of them"}
            </button>
            {field.choose ? null : (
              <button type="button" onClick={async () => setCopied(await copyText(field.value, field.label))} className={QUIET}>
                Copy again
              </button>
            )}
            <button type="button" onClick={back} className={QUIET}>
              Back
            </button>
          </div>
          <p className="mt-3 text-sm text-slate-600">
            Answer {index + 1} of {answers.length}. {shortName} didn&rsquo;t ask for this one? Just press Next.
          </p>
        </div>
      ) : null}

      {phase === "answers" && !field ? (
        <div className="mt-4">
          <p className="text-base text-slate-800">{pack.yourPart[1]}</p>
          <div className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-2">
            <button type="button" onClick={next} className={`w-full sm:w-auto ${PRIMARY}`}>
              Next
            </button>
            <button type="button" onClick={back} className={QUIET}>
              Back
            </button>
          </div>
        </div>
      ) : null}

      {phase === "finish" ? (
        <div className="mt-4">
          <p className="text-base text-slate-800">{pack.yourPart[2] ?? `Press the last button on ${shortName}'s form to save it.`}</p>
          <div className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-2">
            <button type="button" onClick={onDone} disabled={saving} className={`w-full sm:w-auto ${PRIMARY}`}>
              {saving ? "Saving…" : `I'm done with ${shortName}`}
            </button>
            <button type="button" onClick={onWait} disabled={saving} className={QUIET}>
              I&rsquo;m waiting for a code
            </button>
            <button type="button" onClick={back} className={QUIET}>
              Back
            </button>
          </div>
        </div>
      ) : null}

      {phase !== "open" ? (
        <div className="mt-6 border-t border-slate-200 pt-4">
          <p className="text-sm font-semibold text-slate-900">Something else on your screen?</p>
          <div className="mt-2 flex flex-wrap gap-2">
            {pack.help.map((item, position) => (
              <button
                key={item.question}
                type="button"
                aria-expanded={help === position}
                onClick={() => {
                  setHelp(help === position ? null : position);
                  track("listings_help_opened", { site: pack.siteId, question: item.question });
                }}
                className={`min-h-11 rounded-full border px-4 text-left text-sm font-semibold ${help === position ? "border-violet-700 bg-violet-700 text-white" : "border-violet-300 bg-violet-50 text-violet-900 hover:bg-violet-100"}`}
              >
                {item.question}
              </button>
            ))}
          </div>
          {help !== null ? (
            <p role="status" className="mt-3 rounded-2xl bg-slate-50 p-4 text-sm leading-6 text-slate-900">
              {pack.help[help]?.answer}
            </p>
          ) : null}
        </div>
      ) : null}

      <details className="mt-5">
        <summary className="cursor-pointer text-sm font-semibold text-slate-700">See all my answers</summary>
        <dl className="mt-2 divide-y divide-slate-200">
          {pack.fields.map((item) => (
            <div key={item.label} className="py-2">
              <dt className="text-sm text-slate-600">{item.label}</dt>
              <dd className="whitespace-pre-line break-words text-sm text-slate-900">{item.value}</dd>
            </div>
          ))}
        </dl>
      </details>
    </section>
  );
}
