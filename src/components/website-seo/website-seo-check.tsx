"use client";

import Link from "next/link";
import { useState } from "react";
import { CEREBRO_ASK_EVENT } from "@/components/assistant/assistant-chat";
import { track } from "@/lib/track";
import { websiteCheckCampaignUrl } from "@/lib/website-check-campaign";
import type { CheckStatus } from "@/lib/website-seo/analyze";
import type { FixResult } from "@/lib/website-seo/fix-it";
import { FIX_FOR_CHECK, FREE_FIX_KINDS } from "@/lib/website-seo/fix-kinds";
import type { PresentedCheck, PresentedReport } from "@/lib/website-seo/officer";

const STATES =
  "AL AK AZ AR CA CO CT DE DC FL GA HI ID IL IN IA KS KY LA ME MD MA MI MN MS MO MT NE NV NH NJ NM NY NC ND OH OK OR PA PR RI SC SD TN TX UT VT VA WA WV WI WY".split(
    " ",
  );

const STATUS_STYLE: Record<CheckStatus, { dot: string; label: string; text: string }> = {
  fail: { dot: "bg-rose-500", label: "Fix this", text: "text-rose-700" },
  warn: { dot: "bg-amber-400", label: "Improve", text: "text-amber-700" },
  pass: { dot: "bg-emerald-500", label: "Good", text: "text-emerald-700" },
  skip: { dot: "bg-slate-300", label: "Not checked", text: "text-slate-500" },
};

function CopyButton({ value, label }: { value: string; label: string }) {
  const [copied, setCopied] = useState(false);
  async function copy() {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      track("website_seo_fix_copied", { fix: label });
      setTimeout(() => setCopied(false), 1500);
    } catch {
      /** clipboard blocked: the text is still selectable on the page */
    }
  }
  return (
    <button
      type="button"
      onClick={copy}
      aria-label={`Copy ${label}`}
      className="shrink-0 rounded-full border border-violet-300 px-3 py-1 text-xs font-semibold text-violet-800 transition hover:bg-violet-50"
    >
      {copied ? "Copied" : "Copy"}
    </button>
  );
}

function ScoreBadge({ score, grade }: { score: number; grade: string }) {
  const color = score >= 85 ? "text-emerald-600" : score >= 60 ? "text-amber-600" : "text-rose-600";
  const ring = score >= 85 ? "#059669" : score >= 60 ? "#d97706" : "#e11d48";
  const pct = Math.max(0, Math.min(100, score));
  return (
    <div className="flex items-center gap-4">
      <div
        className="grid h-20 w-20 shrink-0 place-items-center rounded-full"
        style={{ background: `conic-gradient(${ring} ${pct * 3.6}deg, #e2e8f0 0deg)` }}
        role="img"
        aria-label={`Score ${score} out of 100`}
      >
        <div className="grid h-16 w-16 place-items-center rounded-full bg-white">
          <span className={`text-2xl font-bold ${color}`}>{score}</span>
        </div>
      </div>
      <div>
        <p className={`text-lg font-semibold ${color}`}>{grade}</p>
        <p className="text-sm text-slate-500">Website SEO score out of 100</p>
      </div>
    </div>
  );
}

function ShareChecker({ partner }: { partner?: string }) {
  const [status, setStatus] = useState<"idle" | "copied" | "manual">("idle");
  const shareUrl = websiteCheckCampaignUrl(partner, "partner_share");

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setStatus("copied");
      track("website_seo_check_link_copied", { source: "public", partner });
    } catch {
      setStatus("manual");
    }
  }

  return (
    <div className="mt-5 rounded-2xl bg-violet-50 p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm font-semibold text-slate-900">Share the free checker with another loan officer</p>
        <button
          type="button"
          onClick={copyLink}
          className="min-h-11 rounded-full border border-violet-300 bg-white px-4 text-sm font-semibold text-violet-800 hover:bg-violet-100"
        >
          Copy checker link
        </button>
      </div>
      {status === "copied" ? <p role="status" className="mt-2 text-sm text-slate-700">Link copied.</p> : null}
      {status === "manual" ? (
        <label className="mt-3 block text-sm text-slate-700">
          Select and copy this link
          <input readOnly value={shareUrl} onFocus={(event) => event.currentTarget.select()} className="mt-1 w-full rounded border border-slate-300 bg-white px-2 py-1" />
        </label>
      ) : null}
    </div>
  );
}

function FixPanel({ fix }: { fix: FixResult }) {
  return (
    <div className="space-y-3 rounded-xl border border-violet-200 bg-white p-3">
      <p className="text-xs font-semibold uppercase tracking-wide text-violet-700">
        {fix.source === "cerebro" ? "Written by Cerebro for your site" : "Built from your profile"}
      </p>
      <p>{fix.where}</p>
      {fix.options.map((option) => (
        <div key={option.label + option.code.slice(0, 20)}>
          <div className="flex items-center justify-between gap-3">
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{option.label}</p>
            <CopyButton value={option.code} label={`${fix.checkId} ${option.label}`} />
          </div>
          <pre className="mt-1 max-h-72 overflow-auto whitespace-pre-wrap break-words rounded-xl border border-slate-200 bg-slate-50 p-3 font-mono text-xs text-slate-800">
            {option.code}
          </pre>
        </div>
      ))}
      <p className="text-xs text-slate-500">Read it over and change anything that isn&rsquo;t right for you before it goes on your site.</p>
    </div>
  );
}

function CheckRow(props: {
  check: PresentedCheck;
  unlockHref?: string;
  unlockLabel: string;
  canAskCerebro: boolean;
  siteUrl: string;
  /** Dashboard only: offer "Fix it for me". */
  fixEnabled?: boolean;
  paid?: boolean;
}) {
  const { check } = props;
  const style = STATUS_STYLE[check.status];
  const fixKind = FIX_FOR_CHECK[check.id];
  const canFix = Boolean(props.fixEnabled && fixKind && check.status !== "pass" && check.status !== "skip");
  const fixLocked = canFix && !props.paid && !FREE_FIX_KINDS.has(fixKind);
  const [open, setOpen] = useState(check.status === "fail");
  const [fix, setFix] = useState<FixResult | null>(null);
  const [fixBusy, setFixBusy] = useState(false);
  const [fixError, setFixError] = useState<string | null>(null);
  const hasMore = Boolean(check.fix || check.snippet || check.snippetLocked || canFix);

  async function fixIt() {
    if (fixBusy) return;
    setFixBusy(true);
    setFixError(null);
    track("website_seo_fix_it", { check: check.id });
    try {
      const res = await fetch("/api/website-seo/fix", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ checkId: check.id }),
      });
      const data = (await res.json().catch(() => null)) as { ok?: boolean; error?: string; fix?: FixResult } | null;
      if (!res.ok || !data?.ok || !data.fix) {
        setFixError(data?.error ?? "Something went wrong writing that fix. Please try again.");
        return;
      }
      setFix(data.fix);
    } catch {
      setFixError("We couldn't reach YPN USA just now. Check your connection and try again.");
    } finally {
      setFixBusy(false);
    }
  }

  function askCerebro() {
    const prompt = `My website ${props.siteUrl} failed the "${check.label}" check: ${check.found} Walk me through fixing it step by step in plain words. Ask me which website builder I use if you need to.`;
    window.dispatchEvent(new CustomEvent(CEREBRO_ASK_EVENT, { detail: { prompt } }));
    track("website_seo_ask_cerebro", { check: check.id });
    document.getElementById("cerebro-chat")?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  return (
    <li className="py-4">
      <button
        type="button"
        onClick={() => hasMore && setOpen((v) => !v)}
        className="flex w-full items-start gap-3 text-left"
        aria-expanded={hasMore ? open : undefined}
      >
        <span className={`mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full ${style.dot}`} aria-hidden />
        <span className="min-w-0 flex-1">
          <span className="flex flex-wrap items-baseline gap-x-2">
            <span className="font-semibold text-slate-900">{check.label}</span>
            <span className={`text-xs font-semibold uppercase tracking-wide ${style.text}`}>{style.label}</span>
          </span>
          <span className="mt-1 block text-sm leading-6 text-slate-600">{check.found}</span>
        </span>
        {hasMore ? (
          <span className="mt-1 text-xs font-semibold text-violet-700" aria-hidden>
            {open ? "Hide" : "How to fix"}
          </span>
        ) : null}
      </button>
      {open && hasMore ? (
        <div className="ml-5 mt-3 space-y-3 rounded-2xl bg-slate-50 p-4 text-sm leading-6 text-slate-700">
          {check.fix ? <p>{check.fix}</p> : null}
          {canFix && !fixLocked && !fix ? (
            <button
              type="button"
              onClick={fixIt}
              disabled={fixBusy}
              className="rounded-full bg-violet-700 px-4 py-2 text-xs font-semibold text-white transition hover:bg-violet-800 disabled:cursor-wait disabled:opacity-70"
            >
              {fixBusy ? "Writing your fix…" : "Fix it for me"}
            </button>
          ) : null}
          {fixError ? <p className="rounded-xl bg-rose-50 px-3 py-2 text-rose-800">{fixError}</p> : null}
          {fix ? <FixPanel fix={fix} /> : null}
          {check.snippet && !fix ? (
            <div>
              <div className="flex items-center justify-between gap-3">
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{check.snippet.label}</p>
                <CopyButton value={check.snippet.code} label={check.label} />
              </div>
              <pre className="mt-2 max-h-72 overflow-auto whitespace-pre-wrap break-words rounded-xl border border-slate-200 bg-white p-3 font-mono text-xs text-slate-800">
                {check.snippet.code}
              </pre>
            </div>
          ) : null}
          {(check.snippetLocked || fixLocked) && props.unlockHref ? (
            <p className="rounded-xl border border-violet-200 bg-violet-50 p-3 text-violet-900">
              A ready-to-paste fix for this is waiting for you.{" "}
              <Link href={props.unlockHref} className="font-semibold underline" onClick={() => track("website_seo_unlock_click", { check: check.id })}>
                {props.unlockLabel}
              </Link>
            </p>
          ) : null}
          {props.canAskCerebro && check.status !== "pass" ? (
            <button
              type="button"
              onClick={askCerebro}
              className="rounded-full border border-violet-300 px-4 py-2 text-xs font-semibold text-violet-800 transition hover:bg-violet-50"
            >
              Ask Cerebro to walk me through it
            </button>
          ) : null}
        </div>
      ) : null}
    </li>
  );
}

/**
 * Website SEO checker form and results. Used on the dashboard (full check, saved) and on the
 * public free tool (light check).
 */
export function WebsiteSeoCheck(props: {
  endpoint: string;
  initialUrl?: string;
  initialCity?: string;
  initialState?: string;
  initialReport?: PresentedReport | null;
  /** Ask for city and state in the form (when we don't already know where the officer works). */
  askPlace: boolean;
  /** Where the locked copy-paste fixes are unlocked, and the words for that link. */
  unlockHref?: string;
  unlockLabel?: string;
  canAskCerebro?: boolean;
  source: "dashboard" | "public";
  campaignPartner?: string;
  /** Dashboard: "Fix it for me" buttons, and whether the officer is on a paid plan. */
  fixEnabled?: boolean;
  paid?: boolean;
  /** Dashboard: the monthly re-check email setting. Undefined hides the switch. */
  monthlyEmail?: boolean;
  /** Called after each successful check (the dashboard refreshes the competitor section). */
  onReport?: (report: PresentedReport) => void;
}) {
  const [url, setUrl] = useState(props.initialUrl ?? "");
  const [city, setCity] = useState(props.initialCity ?? "");
  const [state, setState] = useState(props.initialState ?? "");
  const [report, setReport] = useState<PresentedReport | null>(props.initialReport ?? null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showPassed, setShowPassed] = useState(false);
  const [monthly, setMonthly] = useState(props.monthlyEmail ?? true);
  const [monthlyNote, setMonthlyNote] = useState<string | null>(null);

  async function toggleMonthly(next: boolean) {
    setMonthly(next);
    setMonthlyNote(null);
    try {
      const res = await fetch(props.endpoint, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ monthlyEmail: next }),
      });
      const data = (await res.json().catch(() => null)) as { ok?: boolean; error?: string } | null;
      if (!res.ok || !data?.ok) {
        setMonthly(!next);
        setMonthlyNote(data?.error ?? "We couldn't save that. Please try again.");
        return;
      }
      track("website_seo_monthly_toggle", { on: next });
    } catch {
      setMonthly(!next);
      setMonthlyNote("We couldn't save that. Please try again.");
    }
  }

  async function run(event: React.FormEvent) {
    event.preventDefault();
    if (busy) return;
    if (!url.trim()) {
      setError("Enter your website address, for example yourname.com.");
      return;
    }
    setBusy(true);
    setError(null);
    track("website_seo_check_started", { source: props.source, partner: props.campaignPartner });
    try {
      const res = await fetch(props.endpoint, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ url: url.trim(), ...(props.askPlace ? { city: city.trim(), state } : {}) }),
      });
      const data = (await res.json().catch(() => null)) as { ok?: boolean; error?: string; report?: PresentedReport } | null;
      if (!res.ok || !data?.ok || !data.report) {
        setError(data?.error ?? "Something went wrong checking that website. Please try again.");
        return;
      }
      setReport(data.report);
      props.onReport?.(data.report);
      setShowPassed(false);
      track("website_seo_check_done", { source: props.source, score: data.report.score, partner: props.campaignPartner });
    } catch {
      setError("We couldn't reach YPN USA just now. Check your connection and try again.");
    } finally {
      setBusy(false);
    }
  }

  const toFix = report?.checks.filter((c) => c.status === "fail" || c.status === "warn") ?? [];
  const passed = report?.checks.filter((c) => c.status === "pass") ?? [];
  const skipped = report?.checks.filter((c) => c.status === "skip") ?? [];

  return (
    <div className="space-y-6">
      <form onSubmit={run} className="rounded-3xl border border-slate-200 bg-white p-5 text-slate-900 shadow-sm sm:p-6">
        <label htmlFor="seo-url" className="text-sm font-semibold text-slate-900">
          Your website address
        </label>
        <div className="mt-2 flex flex-col gap-3 sm:flex-row">
          <input
            id="seo-url"
            type="text"
            inputMode="url"
            autoComplete="url"
            spellCheck={false}
            placeholder="yourname.com"
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            className="min-w-0 flex-1 rounded-2xl border border-slate-300 px-4 py-3 text-base outline-none focus:border-violet-500 focus:ring-2 focus:ring-violet-200"
            maxLength={300}
          />
          <button
            type="submit"
            disabled={busy}
            className="rounded-2xl bg-violet-700 px-6 py-3 text-base font-semibold text-white transition hover:bg-violet-800 disabled:cursor-wait disabled:opacity-70"
          >
            {busy ? "Checking…" : report ? "Check again" : "Check my website"}
          </button>
        </div>
        {props.askPlace ? (
          <div className="mt-4 grid gap-3 sm:grid-cols-[1fr_8rem]">
            <div>
              <label htmlFor="seo-city" className="text-sm font-semibold text-slate-900">
                City you serve <span className="font-normal text-slate-500">(optional)</span>
              </label>
              <input
                id="seo-city"
                type="text"
                autoComplete="address-level2"
                placeholder="Fresno"
                value={city}
                onChange={(e) => setCity(e.target.value)}
                className="mt-2 w-full rounded-2xl border border-slate-300 px-4 py-3 text-base outline-none focus:border-violet-500 focus:ring-2 focus:ring-violet-200"
                maxLength={60}
              />
            </div>
            <div>
              <label htmlFor="seo-state" className="text-sm font-semibold text-slate-900">
                State
              </label>
              <select
                id="seo-state"
                value={state}
                onChange={(e) => setState(e.target.value)}
                className="mt-2 w-full rounded-2xl border border-slate-300 bg-white px-3 py-3 text-base outline-none focus:border-violet-500 focus:ring-2 focus:ring-violet-200"
              >
                <option value="">—</option>
                {STATES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>
          </div>
        ) : null}
        <p className="mt-3 text-xs leading-5 text-slate-500">
          We read your public home page and ask Google&rsquo;s free speed test about it. We don&rsquo;t change anything on
          your site. {busy ? "This takes up to a minute." : ""}
        </p>
        {error ? (
          <p role="alert" className="mt-3 rounded-xl bg-rose-50 px-4 py-3 text-sm text-rose-800">
            {error}
          </p>
        ) : null}
      </form>

      {busy && !report ? (
        <div className="rounded-3xl border border-slate-200 bg-white p-6 text-center text-sm text-slate-600" aria-live="polite">
          Reading your page and running Google&rsquo;s mobile speed test… this usually takes 20 to 40 seconds.
        </div>
      ) : null}

      {report ? (
        <section className="rounded-3xl border border-slate-200 bg-white p-5 text-slate-900 shadow-sm sm:p-6" aria-live="polite">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <ScoreBadge score={report.score} grade={report.grade} />
            <div className="text-right text-xs text-slate-500">
              <p className="max-w-[16rem] truncate" title={report.finalUrl}>
                {report.finalUrl}
              </p>
              <p>Checked {new Date(report.checkedAt).toLocaleString()}</p>
            </div>
          </div>
          <p className="mt-4 text-sm text-slate-600">
            {toFix.length === 0
              ? "Nice work. Nothing on this page needs fixing right now."
              : `${report.counts.fail} to fix and ${report.counts.warn} to improve, most important first.`}
          </p>

          {toFix.length > 0 ? (
            <ul className="mt-2 divide-y divide-slate-100">
              {toFix.map((check) => (
                <CheckRow
                  key={check.id}
                  check={check}
                  unlockHref={props.unlockHref}
                  unlockLabel={props.unlockLabel ?? "Unlock it"}
                  canAskCerebro={Boolean(props.canAskCerebro)}
                  siteUrl={report.finalUrl}
                  fixEnabled={props.fixEnabled}
                  paid={props.paid}
                />
              ))}
            </ul>
          ) : null}

          {passed.length > 0 ? (
            <div className="mt-4 border-t border-slate-100 pt-4">
              <button type="button" onClick={() => setShowPassed((v) => !v)} className="text-sm font-semibold text-emerald-700">
                {showPassed ? "Hide" : "Show"} the {passed.length} things you&rsquo;re doing right
              </button>
              {showPassed ? (
                <ul className="mt-2 divide-y divide-slate-100">
                  {passed.map((check) => (
                    <CheckRow
                      key={check.id}
                      check={check}
                      unlockLabel=""
                      canAskCerebro={false}
                      siteUrl={report.finalUrl}
                    />
                  ))}
                </ul>
              ) : null}
            </div>
          ) : null}

          {skipped.length > 0 ? (
            <ul className="mt-4 space-y-1 border-t border-slate-100 pt-4 text-xs text-slate-500">
              {skipped.map((check) => (
                <li key={check.id}>
                  {check.label}: {check.found}
                </li>
              ))}
            </ul>
          ) : null}

          {props.monthlyEmail !== undefined ? (
            <div className="mt-5 rounded-2xl bg-slate-50 p-4 text-sm">
              <label className="flex items-start gap-3">
                <input
                  type="checkbox"
                  checked={monthly}
                  onChange={(e) => toggleMonthly(e.target.checked)}
                  className="mt-1 h-4 w-4 accent-violet-700"
                />
                <span>
                  <span className="font-semibold text-slate-900">Re-check my site every month</span>
                  <span className="block text-slate-600">We&rsquo;ll check this site again in about 30 days and email you the new score and what changed.</span>
                </span>
              </label>
              {monthlyNote ? <p className="mt-2 text-rose-700">{monthlyNote}</p> : null}
            </div>
          ) : null}

          {props.source === "public" ? <ShareChecker partner={props.campaignPartner} /> : null}

          <p className="mt-5 text-xs leading-5 text-slate-500">
            This score covers the basics search engines look for on one page. A higher score makes your site easier for
            Google and borrowers to understand, but no one can guarantee a ranking. Check your company&rsquo;s marketing
            rules before changing licensed wording.
          </p>
        </section>
      ) : null}
    </div>
  );
}
