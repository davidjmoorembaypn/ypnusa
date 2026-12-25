"use client";

import Link from "next/link";
import { useId, useRef, useState } from "react";
import { askCerebroFrom } from "@/components/assistant/assistant-chat";
import type { SocialAnswers, SocialPlanView, SocialPostView } from "@/lib/social-plan";

const PRIMARY =
  "inline-flex min-h-12 items-center justify-center rounded-full bg-violet-700 px-6 py-3 text-base font-semibold text-white shadow-sm transition hover:bg-violet-800 disabled:opacity-60";
const SECONDARY =
  "inline-flex min-h-12 items-center justify-center rounded-full border border-slate-300 bg-white px-5 py-3 text-base font-semibold text-slate-800 transition hover:bg-slate-50 disabled:opacity-60";
const CARD = "rounded-3xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6";
const BLANK = /\[[^\]\n]{2,}\]/;

type Option<T extends string> = { id: T; name: string };
type Saved = { ok: true; view: SocialPlanView; gained: number } | { ok: false; error: string; problems?: string[] };

async function send(body: Record<string, unknown>): Promise<Saved> {
  try {
    const response = await fetch("/api/social-plan", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    const data = (await response.json()) as Saved & { error?: unknown };
    if (data.ok) return data;
    return { ok: false, error: typeof data.error === "string" ? data.error : "Couldn't save that. Try again.", problems: data.problems };
  } catch {
    return { ok: false, error: "Couldn't reach YPN USA. Check your connection and try again." };
  }
}

export function SocialCoach({
  initial,
  apps,
  audiences,
  maxText,
  freePosts,
}: {
  initial: SocialPlanView;
  apps: ReadonlyArray<Option<SocialAnswers["apps"][number]>>;
  audiences: ReadonlyArray<Option<SocialAnswers["audience"]>>;
  maxText: number;
  freePosts: number;
}) {
  const [view, setView] = useState(initial);
  const [asking, setAsking] = useState(!initial.answers);
  const [chosen, setChosen] = useState<string | null>(null);
  const [message, setMessage] = useState("");
  const top = useRef<HTMLDivElement>(null);

  function saved(result: Extract<Saved, { ok: true }>, text: string) {
    setView(result.view);
    setMessage(result.gained > 0 ? `${text} +${result.gained} points.` : text);
  }
  function show(key: string | null) {
    setChosen(key);
    top.current?.scrollIntoView({ block: "start" });
    top.current?.focus({ preventScroll: true });
  }

  const post = view.posts.find((item) => item.key === (chosen ?? view.nextKey) && item.detail);
  const weeks = [...new Set(view.posts.map((item) => item.week))];

  return (
    <div ref={top} tabIndex={-1} className="mt-6 scroll-mt-28 space-y-6 outline-none">
      <p role="status" className={message ? "rounded-xl bg-emerald-50 px-4 py-3 text-base font-semibold text-emerald-900" : "sr-only"}>
        {message}
      </p>

      {asking ? (
        <Questions
          answers={view.answers}
          apps={apps}
          audiences={audiences}
          onCancel={view.answers ? () => setAsking(false) : undefined}
          onSaved={(result) => {
            const first = !view.answers;
            saved(result, first ? "Your plan is ready. Here's your first post." : result.view.paid ? "Saved." : "Saved. Your three free posts stay the same.");
            setAsking(false);
            show(null);
          }}
        />
      ) : null}

      {!asking && post ? (
        <PostCard
          key={post.key}
          post={post}
          isNext={post.key === view.nextKey}
          maxText={maxText}
          onEdited={(next) => setView(next)}
          onFinished={(result, how) => {
            saved(result, how === "posted" ? "Nice work. Check back later and answer every comment." : "Skipped.");
            show(null);
          }}
        />
      ) : null}

      {!asking && !post && view.lockedCount > 0 ? (
        <section className="rounded-3xl border-2 border-violet-300 bg-white p-5 shadow-sm sm:p-6">
          <h2 className="text-xl font-semibold">You finished your free week</h2>
          <p className="mt-2 text-base text-slate-700">
            That&rsquo;s {freePosts} posts. A paid plan opens the other {view.lockedCount} in this plan, then a new set of 12 each time you finish one.
          </p>
          <Link href="/pricing" className={`mt-5 ${PRIMARY}`}>
            See plans
          </Link>
        </section>
      ) : null}

      {!asking && view.answers ? (
        <section aria-labelledby="social-plan-title" className={CARD}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 id="social-plan-title" className="text-xl font-semibold">
              Your 4-week plan
            </h2>
            <span className="text-sm text-slate-600">
              {view.doneCount} of {view.posts.length} done
            </span>
          </div>
          <p className="mt-1 text-sm text-slate-600">
            Three a week is plenty. Go at your own pace: nothing expires.
            {view.repeating ? " You've been through every topic, so they're coming round again. Give them a new first line." : ""}
          </p>
          {weeks.map((week) => (
            <div key={week} className="mt-5">
              <h3 className="text-sm font-semibold text-slate-700">Week {week}</h3>
              <ul className="mt-2 divide-y divide-slate-100 rounded-2xl border border-slate-200">
                {view.posts
                  .filter((item) => item.week === week)
                  .map((item) => (
                    <li key={item.key} className="flex min-h-14 items-center justify-between gap-3 px-4 py-2">
                      <span className="min-w-0">
                        <span className={`block text-base ${item.status === "locked" ? "text-slate-600" : "font-medium text-slate-900"}`}>{item.title}</span>
                        <span className="block text-sm text-slate-600">{item.typeLabel}</span>
                      </span>
                      {item.status === "locked" ? (
                        <span className="shrink-0 text-sm text-slate-600">Paid plan</span>
                      ) : item.key === post?.key ? (
                        <span className="shrink-0 text-sm font-semibold text-violet-700">Showing</span>
                      ) : (
                        <button type="button" onClick={() => show(item.key)} className="inline-flex min-h-11 shrink-0 items-center text-sm font-semibold text-violet-700 underline">
                          {item.status === "posted" ? "Posted" : item.status === "skipped" ? "Skipped" : "Open"}
                          <span className="sr-only">: {item.title}</span>
                        </button>
                      )}
                    </li>
                  ))}
              </ul>
            </div>
          ))}
          {!view.paid && view.lockedCount > 0 && post ? (
            <p className="mt-4 text-sm text-slate-700">
              Week 1 is free.{" "}
              <Link href="/pricing" className="font-semibold text-violet-700 underline">
                A paid plan opens the rest
              </Link>
              .
            </p>
          ) : null}
          <button type="button" onClick={() => { setMessage(""); setAsking(true); }} className="mt-4 inline-flex min-h-11 items-center text-sm font-semibold text-slate-700 underline">
            Change my answers
          </button>
        </section>
      ) : null}
    </div>
  );
}

function Questions({
  answers,
  apps,
  audiences,
  onSaved,
  onCancel,
}: {
  answers: SocialAnswers | null;
  apps: ReadonlyArray<Option<SocialAnswers["apps"][number]>>;
  audiences: ReadonlyArray<Option<SocialAnswers["audience"]>>;
  onSaved: (result: Extract<Saved, { ok: true }>) => void;
  onCancel?: () => void;
}) {
  const [picked, setPicked] = useState<string[]>(answers?.apps ?? ["facebook"]);
  const [audience, setAudience] = useState<string>(answers?.audience ?? "first_time");
  const [onCamera, setOnCamera] = useState(answers?.onCamera ?? false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const option = "flex min-h-12 cursor-pointer items-center gap-3 rounded-xl border border-slate-300 bg-white px-4 py-2 text-base has-[:checked]:border-violet-700 has-[:checked]:bg-violet-50";
  const box = "h-5 w-5 shrink-0 accent-violet-700";

  return (
    <form
      className={CARD}
      onSubmit={async (event) => {
        event.preventDefault();
        setBusy(true);
        setError(null);
        const result = await send({ action: "answers", apps: picked, audience, onCamera });
        setBusy(false);
        if (result.ok) onSaved(result);
        else setError(result.error);
      }}
    >
      <h2 className="text-xl font-semibold">{answers ? "Your answers" : "Three quick questions"}</h2>
      <fieldset className="mt-5">
        <legend className="text-base font-semibold">Where will you post?</legend>
        <p className="text-sm text-slate-600">Starting with one is fine.</p>
        <div className="mt-2 grid gap-2 sm:grid-cols-3">
          {apps.map((app) => (
            <label key={app.id} className={option}>
              <input
                type="checkbox"
                className={box}
                checked={picked.includes(app.id)}
                onChange={(event) => setPicked((now) => (event.target.checked ? [...now, app.id] : now.filter((id) => id !== app.id)))}
              />
              {app.name}
            </label>
          ))}
        </div>
      </fieldset>
      <fieldset className="mt-6">
        <legend className="text-base font-semibold">Who do you want to reach first?</legend>
        <div className="mt-2 grid gap-2 sm:grid-cols-2">
          {audiences.map((item) => (
            <label key={item.id} className={option}>
              <input type="radio" name="social-audience" className={box} checked={audience === item.id} onChange={() => setAudience(item.id)} />
              {item.name}
            </label>
          ))}
        </div>
      </fieldset>
      <fieldset className="mt-6">
        <legend className="text-base font-semibold">Will you go on camera?</legend>
        <div className="mt-2 grid gap-2 sm:grid-cols-2">
          <label className={option}>
            <input type="radio" name="social-camera" className={box} checked={onCamera} onChange={() => setOnCamera(true)} />
            Yes, give me short scripts
          </label>
          <label className={option}>
            <input type="radio" name="social-camera" className={box} checked={!onCamera} onChange={() => setOnCamera(false)} />
            Not yet, photos are fine
          </label>
        </div>
      </fieldset>
      {error ? (
        <p role="alert" className="mt-4 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-sm font-medium text-red-900">
          {error}
        </p>
      ) : null}
      <div className="mt-6 flex flex-wrap items-center gap-3">
        <button type="submit" disabled={busy || picked.length === 0} className={PRIMARY}>
          {busy ? "Saving..." : answers ? "Save my answers" : "Show my first post"}
        </button>
        {onCancel ? (
          <button type="button" onClick={onCancel} className={SECONDARY}>
            Cancel
          </button>
        ) : null}
        {picked.length === 0 ? <span className="text-sm text-slate-700">Pick at least one app.</span> : null}
      </div>
    </form>
  );
}

function PostCard({
  post,
  isNext,
  maxText,
  onEdited,
  onFinished,
}: {
  post: SocialPostView;
  isNext: boolean;
  maxText: number;
  onEdited: (view: SocialPlanView) => void;
  onFinished: (result: Extract<Saved, { ok: true }>, how: "posted" | "skipped") => void;
}) {
  const detail = post.detail!;
  const [app, setApp] = useState(detail.versions[0].app);
  const version = detail.versions.find((item) => item.app === app) ?? detail.versions[0];
  const [draft, setDraft] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<{ text: string; problems: string[] } | null>(null);
  const fieldId = useId();
  const open = post.status === "open";
  const full = `${version.text}${version.disclosures ? `\n\n${version.disclosures}` : ""}`;

  async function save(text: string) {
    setBusy(true);
    setError(null);
    const result = await send({ action: "edit", key: post.key, app: version.app, text });
    setBusy(false);
    if (!result.ok) return setError({ text: result.error, problems: result.problems ?? [] });
    onEdited(result.view);
    setDraft(null);
  }
  async function finish(how: "posted" | "skipped") {
    setBusy(true);
    setError(null);
    const result = await send({ action: "finish", key: post.key, how });
    setBusy(false);
    if (result.ok) onFinished(result, how);
    else setError({ text: result.error, problems: [] });
  }

  return (
    <section aria-labelledby="social-post-title" className="rounded-3xl border-2 border-violet-300 bg-white p-5 shadow-sm sm:p-6">
      <p className="text-sm font-semibold text-violet-700">
        {isNext ? "Your next post" : post.status === "posted" ? "Posted" : post.status === "skipped" ? "Skipped" : `Week ${post.week}`} · {post.typeLabel}
      </p>
      <h2 id="social-post-title" className="mt-1 text-xl font-semibold sm:text-2xl">
        {post.title}
      </h2>

      {detail.versions.length > 1 ? (
        <div role="group" aria-label="App" className="mt-4 flex flex-wrap gap-2">
          {detail.versions.map((item) => (
            <button
              key={item.app}
              type="button"
              aria-pressed={item.app === version.app}
              disabled={draft !== null}
              onClick={() => {
                setApp(item.app);
                setError(null);
              }}
              className={`inline-flex min-h-11 items-center rounded-full px-4 text-sm font-semibold disabled:opacity-60 ${item.app === version.app ? "bg-violet-700 text-white" : "border border-slate-300 bg-white text-slate-800"}`}
            >
              {item.appName}
            </button>
          ))}
        </div>
      ) : null}

      {draft !== null ? (
        <div className="mt-4">
          <label htmlFor={fieldId} className="block text-sm font-semibold text-slate-800">
            Your {version.appName} post
          </label>
          <textarea
            id={fieldId}
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            maxLength={maxText}
            rows={Math.min(18, Math.max(8, draft.split("\n").length + 3))}
            className="mt-1 w-full rounded-xl border border-slate-300 p-3 text-base leading-relaxed text-slate-900"
          />
          <p className="mt-1 text-sm text-slate-600">Your NMLS and Equal Housing lines are added for you.</p>
        </div>
      ) : (
        <div className="mt-4 rounded-xl bg-slate-50 p-4">
          <p className="whitespace-pre-wrap break-words text-base leading-relaxed text-slate-900">
            <WithBlanks text={version.text} />
          </p>
          {version.disclosures ? <p className="mt-4 whitespace-pre-wrap text-sm text-slate-600">{version.disclosures}</p> : null}
        </div>
      )}

      {error ? (
        <div role="alert" className="mt-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-900">
          <p className="font-semibold">{error.text}</p>
          {error.problems.length > 0 ? (
            <ul className="mt-1 list-disc pl-5">
              {error.problems.map((problem) => (
                <li key={problem}>{problem}</li>
              ))}
            </ul>
          ) : null}
        </div>
      ) : null}

      {draft !== null ? (
        <div className="mt-4 flex flex-wrap gap-3">
          <button type="button" disabled={busy || !draft.trim()} onClick={() => save(draft)} className={PRIMARY}>
            Save my wording
          </button>
          <button type="button" disabled={busy} onClick={() => { setDraft(null); setError(null); }} className={SECONDARY}>
            Cancel
          </button>
          {version.edited ? (
            <button type="button" disabled={busy} onClick={() => save("")} className="inline-flex min-h-12 items-center px-2 text-sm font-semibold text-slate-600 underline">
              Put Cerebro&rsquo;s wording back
            </button>
          ) : null}
        </div>
      ) : (
        <>
          {version.hasBlanks ? <p className="mt-3 text-sm font-medium text-amber-950">Fill in the highlighted parts first. Cerebro never makes up your story.</p> : null}
          <div className="mt-4 flex flex-wrap gap-3">
            {version.hasBlanks ? null : <CopyButton text={full} what="Copy post" primary />}
            <button type="button" disabled={busy} onClick={() => setDraft(version.text)} className={version.hasBlanks ? PRIMARY : SECONDARY}>
              {version.hasBlanks ? "Fill in the blanks" : "Edit"}
            </button>
            <button
              type="button"
              onClick={() => askCerebroFrom(`Help me with my ${version.appName} post "${post.title}". Show me what you have and ask me what to change.`)}
              className={SECONDARY}
            >
              Change it with Cerebro
            </button>
          </div>
        </>
      )}

      <div className="mt-6 border-t border-slate-100 pt-5">
        <h3 className="text-base font-semibold">{detail.script ? "Photo, or what to show on video" : "Photo idea"}</h3>
        <p className="mt-1 text-base text-slate-700">{detail.photo}</p>
        {detail.script ? (
          <details className="mt-4 rounded-2xl border border-slate-200">
            <summary className="flex min-h-12 cursor-pointer items-center px-4 text-base font-semibold">30-second video script</summary>
            <div className="border-t border-slate-100 p-4">
              <p className="text-base leading-relaxed text-slate-900">
                <WithBlanks text={detail.script} />
              </p>
              <p className="mt-3 text-sm text-slate-600">Hold your phone upright, face a window, and keep your name and NMLS number on screen.</p>
              <div className="mt-3">
                <CopyButton text={detail.script} what="Copy script" />
              </div>
            </div>
          </details>
        ) : null}
        {detail.note ? (
          <p className="mt-4 text-sm text-slate-700">
            <span className="font-semibold">Good to know:</span> {detail.note}
          </p>
        ) : null}
      </div>

      {open && draft === null ? (
        <div className="mt-6 flex flex-wrap items-center gap-3 border-t border-slate-100 pt-5">
          <button type="button" disabled={busy} onClick={() => finish("posted")} className={SECONDARY}>
            Done, I posted it
          </button>
          <a href={version.appUrl} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-12 items-center px-2 text-sm font-semibold text-violet-700 underline">
            Open {version.appName}
            <span className="sr-only"> (opens in a new tab)</span>
          </a>
          <button type="button" disabled={busy} onClick={() => finish("skipped")} className="inline-flex min-h-12 items-center px-2 text-sm font-semibold text-slate-600 underline">
            Skip this one
          </button>
        </div>
      ) : null}
    </section>
  );
}

/** Highlights the [parts the officer fills in]. */
function WithBlanks({ text }: { text: string }) {
  return (
    <>
      {text.split(/(\[[^\]\n]{2,}\])/).map((part, index) =>
        BLANK.test(part) ? (
          <mark key={index} className="rounded bg-amber-100 px-1 text-amber-950">
            {part}
          </mark>
        ) : (
          part
        ),
      )}
    </>
  );
}

function CopyButton({ text, what, primary }: { text: string; what: string; primary?: boolean }) {
  const [label, setLabel] = useState(what);
  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setLabel("Copied");
    } catch {
      setLabel("Press and hold the text to copy");
    }
    setTimeout(() => setLabel(what), 2500);
  }
  return (
    <button type="button" onClick={copy} className={primary ? PRIMARY : SECONDARY} aria-live="polite">
      {label}
    </button>
  );
}
