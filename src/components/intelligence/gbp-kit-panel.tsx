"use client";

import { useRouter } from "next/navigation";
import { type FormEvent, type ReactNode, useRef, useState } from "react";
import { GBP_POST_TOPICS } from "@/lib/gbp-kit-topics";
import { Card, ErrorNote } from "./dashboard-shell";

type Kind = "post" | "review_reply" | "description";

interface Draft {
  draft: string;
  length: number;
  limit: number;
  warnings: string[];
}

const GOOGLE_PROFILE_URL = "https://business.google.com/";
const field =
  "mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-base text-slate-900 focus:border-violet-500 focus:outline-none";
const labelText = "block text-sm font-semibold text-slate-800";

/** Set only when posting to Google is switched on and this officer has connected and picked a profile. */
export interface GoogleLink {
  connected: boolean;
  locationTitle: string | null;
  /** The chosen profile as Google names it. Sent with each publish so it can only go where the page says. */
  target: string | null;
}

interface PublishAction {
  /** Where it goes, in plain words: "your profile, Acme Home Loans". */
  target: string;
  note?: string;
  body: Record<string, unknown>;
  /** Told the text that went out, once Google has accepted it. */
  onPublished?: (text: string) => void;
}

async function googleProfile<T>(body: Record<string, unknown>): Promise<T> {
  const response = await fetch("/api/google-profile", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || "Google didn't accept that.");
  return data as T;
}

/** One press sends the exact text shown, after the officer ticks that they read it. Never automatic. */
function PublishToGoogle({ text, action }: { text: string; action: PublishAction }) {
  const [read, setRead] = useState(false);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function send() {
    setBusy(true);
    setError(null);
    try {
      const data = await googleProfile<{ post?: { state: string } }>({ ...action.body, text, confirmed: true });
      const state = data.post?.state;
      if (state !== "REJECTED") action.onPublished?.(text);
      setDone(
        state === "REJECTED"
          ? "Google rejected this post. Nothing was published."
          : state && state !== "LIVE"
            ? "Sent. Google is checking it, which can take a few minutes. Look at your profile to confirm."
            : "Sent to Google. Look at your profile to confirm it reads the way you want.",
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : "Google didn't accept that.");
    } finally {
      setBusy(false);
    }
  }

  if (done) {
    return (
      <p className="mt-3 rounded-xl border border-emerald-300 bg-emerald-50 p-3 text-sm text-emerald-900" role="status">
        {done}
      </p>
    );
  }
  return (
    <div className="mt-3 rounded-xl border border-slate-300 bg-white p-3">
      <label className="flex items-start gap-3 text-sm text-slate-800">
        <input type="checkbox" checked={read} onChange={(e) => setRead(e.target.checked)} className="mt-1 h-5 w-5 shrink-0" />
        <span>
          I have read this and I want it published on {action.target}, where the public can see it.
          {action.note ? <span className="mt-1 block text-amber-800">{action.note}</span> : null}
        </span>
      </label>
      <button
        type="button"
        disabled={!read || busy}
        onClick={send}
        className="mt-3 min-h-11 rounded-full bg-emerald-700 px-5 py-2.5 text-sm font-semibold text-white disabled:opacity-50"
      >
        {busy ? "Sending…" : "Publish on Google"}
      </button>
      <ErrorNote error={error} />
    </div>
  );
}

function DraftResult({ result, where, publish }: { result: Draft | null; where: string; publish?: PublishAction }) {
  const [copied, setCopied] = useState(false);
  if (!result) return null;
  return (
    <div className="mt-4 rounded-2xl border border-slate-200 bg-slate-50 p-4" aria-live="polite">
      <p className="whitespace-pre-wrap break-words text-sm leading-6 text-slate-900">{result.draft}</p>
      <p className="mt-2 text-xs text-slate-600">
        {result.length} of {result.limit} characters
      </p>
      {result.warnings.length ? (
        <div className="mt-3 rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900" role="alert">
          <p className="font-semibold">Fix before you post</p>
          <ul className="mt-1 list-disc pl-5">
            {result.warnings.map((w) => (
              <li key={w}>{w}</li>
            ))}
          </ul>
        </div>
      ) : null}
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={() => {
            void navigator.clipboard?.writeText(result.draft).then(() => setCopied(true));
          }}
          className="min-h-11 rounded-full bg-violet-700 px-5 py-2.5 text-sm font-semibold text-white hover:bg-violet-800"
        >
          {copied ? "Copied" : "Copy draft"}
        </button>
        <a
          href={GOOGLE_PROFILE_URL}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex min-h-11 items-center rounded-full border border-slate-300 bg-white px-5 py-2.5 text-sm font-semibold text-slate-800 hover:border-violet-400"
        >
          Open Google Business Profile
        </a>
      </div>
      <p className="mt-2 text-xs leading-5 text-slate-600">
        Then paste it into {where}. Read it first: you are responsible for what you post.
      </p>
      {publish && !result.warnings.length ? <PublishToGoogle key={result.draft} text={result.draft} action={publish} /> : null}
    </div>
  );
}

function KitForm({
  kind,
  identity,
  button,
  where,
  children,
  publish,
  extra,
}: {
  kind: Kind;
  identity: { businessName: string; market: string };
  button: string;
  where: string;
  children: ReactNode;
  publish?: PublishAction;
  /** Sent with the form fields, for values that are not inputs. */
  extra?: Record<string, string>;
}) {
  const [result, setResult] = useState<Draft | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!identity.businessName.trim() || !identity.market.trim()) {
      setError("Add your business name and your city at the top of the page first.");
      return;
    }
    setBusy(true);
    setError(null);
    setResult(null);
    const body = { ...Object.fromEntries(new FormData(event.currentTarget).entries()), ...extra, ...identity, kind };
    try {
      const response = await fetch("/api/tools/gbp-kit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not write a draft.");
      setResult(data as Draft);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not write a draft.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      {children}
      <button
        type="submit"
        disabled={busy}
        className="min-h-11 rounded-full bg-slate-950 px-5 py-2.5 text-sm font-semibold text-white disabled:opacity-60"
      >
        {busy ? "Writing…" : button}
      </button>
      <ErrorNote error={error} />
      <DraftResult result={result} where={where} publish={publish} />
    </form>
  );
}

interface LocationChoice {
  account: string;
  location: string;
  title: string;
}

interface GoogleReview {
  reviewId: string;
  reviewer: string;
  stars: number;
  comment: string;
  existingReply: string | null;
}

const quietButton =
  "min-h-11 rounded-full border border-slate-300 bg-white px-5 py-2.5 text-sm font-semibold text-slate-800 hover:border-violet-400 disabled:opacity-60";

/** Connect, pick a profile, disconnect. Shown only while posting to Google is switched on. */
function GoogleConnection({ google }: { google: GoogleLink }) {
  const [choices, setChoices] = useState<LocationChoice[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function run(work: () => Promise<void>) {
    setBusy(true);
    setError(null);
    try {
      await work();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Google didn't accept that.");
    } finally {
      setBusy(false);
    }
  }
  const router = useRouter();
  const reload = () => {
    setChoices(null);
    router.replace("/dashboard/google-profile");
    router.refresh();
  };

  if (!google.connected) {
    return (
      <Card title="Publish straight to Google (optional)">
        <p className="text-sm leading-6 text-slate-600">
          Connect your Google Business Profile and a button appears under each draft to publish it. Nothing is ever published by
          itself: each post and reply goes out only when you read it and press the button. You can disconnect at any time.
        </p>
        {/* A link, not a form: the security header (form-action 'self') blocks a form that ends up at Google. */}
        {/* eslint-disable-next-line @next/next/no-html-link-for-pages -- an API route that redirects to Google; <Link> would prefetch it */}
        <a href="/api/google-profile/connect" className={`mt-4 inline-flex items-center ${quietButton}`}>
          Connect Google Business Profile
        </a>
      </Card>
    );
  }
  return (
    <Card title="Your Google connection">
      <p className="text-sm text-slate-700">
        {google.locationTitle ? (
          <>
            Publishing to: <strong>{google.locationTitle}</strong>
          </>
        ) : (
          "Connected. Pick which profile to publish to."
        )}
      </p>
      <div className="mt-4 flex flex-wrap gap-3">
        <button
          type="button"
          disabled={busy}
          className={quietButton}
          onClick={() =>
            run(async () => setChoices((await googleProfile<{ locations: LocationChoice[] }>({ action: "locations" })).locations))
          }
        >
          {google.locationTitle ? "Change profile" : "Show my profiles"}
        </button>
        <button
          type="button"
          disabled={busy}
          className={quietButton}
          onClick={() =>
            run(async () => {
              const data = await googleProfile<{ revokedAtGoogle?: boolean }>({ action: "disconnect" });
              setChoices(null);
              // The page only shows a message while posting to Google is switched on, which it is here.
              router.replace(
                `/dashboard/google-profile?msg=${encodeURIComponent(
                  data.revokedAtGoogle
                    ? "Disconnected. YPN USA can no longer reach your Google Business Profile."
                    : "Disconnected here. Your Google account may still list YPN USA, for example for Google Calendar. To remove it fully, open your Google Account, then Security, then your connections to third-party apps.",
                )}`,
              );
              router.refresh();
            })
          }
        >
          Disconnect Google
        </button>
      </div>
      {choices ? (
        choices.length ? (
          <ul className="mt-4 space-y-2">
            {choices.map((choice) => (
              <li key={`${choice.account}/${choice.location}`}>
                <button
                  type="button"
                  disabled={busy}
                  className={`${quietButton} w-full text-left`}
                  onClick={() =>
                    run(async () => {
                      await googleProfile({ action: "choose", account: choice.account, location: choice.location });
                      reload();
                    })
                  }
                >
                  {choice.title}
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-4 text-sm text-slate-700">Google lists no profiles for that sign-in. Connect with the Google account that owns or manages your profile.</p>
        )
      ) : null}
      <ErrorNote error={error} />
    </Card>
  );
}

/** Recent reviews, read from Google when asked and not kept by YPN USA. */
function GoogleReviews({
  identity,
  target,
  targetId,
}: {
  identity: { businessName: string; market: string };
  target: string;
  targetId: string;
}) {
  const [reviews, setReviews] = useState<GoogleReview[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Counts loads, so an answer that arrives after a reply was published is dropped: it was read
  // before the reply went up and would put the old list back over it.
  const loadNumber = useRef(0);

  async function load() {
    const mine = ++loadNumber.current;
    setBusy(true);
    setError(null);
    try {
      const { reviews: latest } = await googleProfile<{ reviews: GoogleReview[] }>({ action: "reviews" });
      if (mine === loadNumber.current) setReviews(latest);
    } catch (e) {
      if (mine === loadNumber.current) setError(e instanceof Error ? e.message : "Google didn't accept that.");
    } finally {
      if (mine === loadNumber.current) setBusy(false);
    }
  }

  function replyPublished(reviewId: string, sent: string) {
    loadNumber.current += 1;
    setBusy(false);
    setReviews((list) => (list ?? []).map((item) => (item.reviewId === reviewId ? { ...item, existingReply: sent } : item)));
  }

  return (
    <div className="mb-6 rounded-2xl border border-slate-200 p-4">
      <p className="text-sm text-slate-600">
        Or load your latest reviews from Google. They are shown here once and not saved by YPN USA. A review you write a reply
        for is sent to our AI provider to write that one draft.
      </p>
      <button type="button" onClick={load} disabled={busy} className={`${quietButton} mt-3`}>
        {busy ? "Loading…" : "Load my latest reviews"}
      </button>
      <ErrorNote error={error} />
      {reviews && !reviews.length ? <p className="mt-3 text-sm text-slate-700">No reviews yet.</p> : null}
      <ul className="mt-4 space-y-5">
        {(reviews ?? []).map((review) => (
          <li key={review.reviewId} className="border-t border-slate-200 pt-4">
            <p className="text-sm font-semibold text-slate-900">
              {review.reviewer} · {review.stars ? `${review.stars} of 5 stars` : "no star rating"}
            </p>
            <p className="mt-1 whitespace-pre-wrap break-words text-sm text-slate-700">{review.comment || "(No words, only a rating.)"}</p>
            {review.existingReply ? (
              <p className="mt-2 rounded-xl bg-slate-50 p-3 text-sm text-slate-700">
                <span className="font-semibold">Your reply now: </span>
                {review.existingReply}
              </p>
            ) : null}
            <div className="mt-3">
              <KitForm
                kind="review_reply"
                identity={identity}
                button={review.existingReply ? "Write a new reply" : "Write a reply"}
                where="the reply box under that review"
                extra={{ ...(review.stars ? { stars: String(review.stars) } : {}), reviewText: review.comment }}
                publish={{
                  target: `${target}, as your reply to ${review.reviewer}`,
                  note: review.existingReply ? "This replaces the reply that is there now." : undefined,
                  body: { action: "reply", reviewId: review.reviewId, target: targetId },
                  // So a second reply to the same review warns that it replaces this one.
                  onPublished: (sent) => replyPublished(review.reviewId, sent),
                }}
              >
                {null}
              </KitForm>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function GbpKitPanel({
  defaultBusinessName,
  defaultMarket,
  google,
}: {
  defaultBusinessName: string;
  defaultMarket: string;
  /** Left out while posting to Google is switched off: the page is then the copy-and-paste kit only. */
  google?: GoogleLink;
}) {
  const [businessName, setBusinessName] = useState(defaultBusinessName);
  const [market, setMarket] = useState(defaultMarket);
  const identity = { businessName, market };
  const targetId = google?.connected ? google.target : null;
  const target = targetId && google?.locationTitle ? `your Google profile, ${google.locationTitle}` : null;

  return (
    <>
      <Card title="Your business">
        <p className="text-sm text-slate-600">Used in every draft below. Write them as they appear on your Google profile.</p>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <label className={labelText}>
            Business name
            <input value={businessName} onChange={(e) => setBusinessName(e.target.value)} maxLength={120} className={field} autoComplete="organization" />
          </label>
          <label className={labelText}>
            City you serve
            <input value={market} onChange={(e) => setMarket(e.target.value)} maxLength={120} placeholder="Visalia, CA" className={field} />
          </label>
        </div>
      </Card>

      {google ? <GoogleConnection google={google} /> : null}

      <Card title="1. This week's post">
        <p className="mb-4 text-sm text-slate-600">One post a week is plenty. Pick a topic and get a short draft, ending with your licence lines.</p>
        <KitForm
          kind="post"
          identity={identity}
          button="Write this week's post"
          where="a new post on your profile"
          publish={target && targetId ? { target, body: { action: "post", target: targetId } } : undefined}
        >
          <label className={labelText}>
            Topic
            <select name="topic" defaultValue="first_time_buyer" className={field}>
              {GBP_POST_TOPICS.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.label}
                </option>
              ))}
            </select>
          </label>
          <label className={labelText}>
            Anything you want it to say (optional)
            <textarea name="notes" rows={3} maxLength={600} className={field} placeholder="For example: we now offer Saturday appointments." />
          </label>
        </KitForm>
      </Card>

      <Card title="2. Reply to a review">
        <p className="mb-4 text-sm text-slate-600">
          Paste the review. The reply thanks the person without repeating anything about their loan. The review is sent to our AI
          provider to write this one draft, and YPN USA does not save it.
        </p>
        {/* Keyed by profile: choosing another one clears the reviews loaded for the last. */}
        {target && targetId ? <GoogleReviews key={targetId} identity={identity} target={target} targetId={targetId} /> : null}
        <KitForm kind="review_reply" identity={identity} button="Write a reply" where="the reply box under that review">
          <label className={labelText}>
            Star rating
            <select name="stars" defaultValue="5" className={field}>
              {[5, 4, 3, 2, 1].map((n) => (
                <option key={n} value={n}>
                  {n} {n === 1 ? "star" : "stars"}
                </option>
              ))}
            </select>
          </label>
          <label className={labelText}>
            The review
            <textarea name="reviewText" rows={4} maxLength={2000} className={field} placeholder="Paste what the customer wrote." />
          </label>
        </KitForm>
      </Card>

      <Card title="3. Your profile description">
        <p className="mb-4 text-sm text-slate-600">A clear description, written to fit in 750 characters. Do this once, then refresh it when your services change.</p>
        <KitForm kind="description" identity={identity} button="Write my description" where="the description on your profile">
          <label className={labelText}>
            Loan types you offer (optional)
            <input name="services" maxLength={600} className={field} placeholder="Purchase, refinance, FHA, VA, conventional" />
          </label>
          <label className={labelText}>
            Anything else to include (optional)
            <textarea name="notes" rows={3} maxLength={600} className={field} placeholder="For example: Spanish spoken, evening appointments." />
          </label>
        </KitForm>
      </Card>
    </>
  );
}
