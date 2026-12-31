"use client";

import Link from "next/link";
import { Fragment, useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { marketingUrl } from "@/lib/site";
import type { Lang } from "@/lib/lang";
import type { AssistantMode, ChatCapturedFields } from "@/lib/types";
import { CitationTrajectoryDrawer } from "@/components/cerebro/citation-trajectory-drawer";
import { FeedbackAndQuotaBar } from "@/components/cerebro/feedback-and-quota-bar";
import { HitlApprovalCard } from "@/components/cerebro/hitl-approval-card";
import type { CerebroTurnMeta } from "@/components/cerebro/types";
import { RichText } from "./rich-text";

type BubbleRole = "user" | "assistant" | "system";

interface Bubble {
  id: string;
  role: BubbleRole;
  body: string;
  /** Sources, trace, approval card and rating for a governed Cerebro turn (dashboard only). */
  cerebro?: CerebroTurnMeta;
}

interface ChatApiSuccess {
  ok: true;
  sessionId: string;
  reply: string;
  capturedFields: ChatCapturedFields;
  summary?: string;
  leadScore?: number;
  recommendedAction?: string;
  status: "active" | "qualified" | "closed";
  borrowerLeadId?: string;
  crmLeadId?: string;
  providerConfigured: boolean;
  cerebro?: CerebroTurnMeta;
  autopilot?: {
    summaryForMlo: string;
    autoAppliedCount: number;
    needsApprovalCount: number;
    dryRun: boolean;
    topChanges: Array<{ title: string; status: string; riskLevel: string; expectedBenefit: string }>;
  };
}

interface ChatApiFailure {
  ok: false;
  error: string;
  code?: string;
  cerebro?: CerebroTurnMeta;
}


type ChatApiResponse = ChatApiSuccess | ChatApiFailure;

function makeId(prefix: string) {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return `${prefix}_${crypto.randomUUID()}`;
  }
  return `${prefix}_${Math.random().toString(36).slice(2, 11)}`;
}

const CAPTURED_FIELD_ROWS: Array<{ key: keyof ChatCapturedFields; label: string }> = [
  { key: "name", label: "Name" },
  { key: "email", label: "Email" },
  { key: "phone", label: "Phone" },
  { key: "city", label: "City" },
  { key: "state", label: "State" },
  { key: "leadType", label: "Lead type" },
  { key: "urgency", label: "Urgency" },
  { key: "consent", label: "Consent" },
];

function formatCapturedValue(value: string | boolean | undefined): string {
  if (value === undefined || value === "") return "—";
  if (typeof value === "boolean") return value ? "Yes" : "No";
  return value;
}

/** Window event other dashboard widgets fire to send Cerebro a message: detail = { prompt }. */
export const CEREBRO_ASK_EVENT = "ypn:cerebro-ask";

/** Window event fired after each Cerebro reply on the dashboard, since it may have changed a borrower or a draft. */
export const CEREBRO_REPLIED_EVENT = "ypn:cerebro-replied";

/** Where a request waits while the browser moves to the page with the chat on it. */
const PENDING_ASK_KEY = "ypn_cerebro_pending_ask";

/**
 * Hands Cerebro a request: right here when the chat is on this page, otherwise on the dashboard.
 * `navigate` (e.g. a Next.js router's `push`) does the cross-page move, so this stays a client-side
 * transition instead of a full page reload.
 */
export function askCerebroFrom(prompt: string, navigate: (path: string) => void, chatAnchorId = "cerebro-chat"): void {
  const chat = document.getElementById(chatAnchorId);
  if (chat) {
    chat.scrollIntoView({ behavior: "smooth", block: "start" });
    window.dispatchEvent(new CustomEvent(CEREBRO_ASK_EVENT, { detail: { prompt } }));
    return;
  }
  try {
    window.sessionStorage.setItem(PENDING_ASK_KEY, prompt);
  } catch {
    // Nothing to remember it in: they still land on the chat and can ask themselves.
  }
  navigate("/dashboard#cerebro-chat");
}

const DEFAULT_MLO_STARTERS = [
  "Help me get visible in my ZIP code",
  "Write my Google Business Profile post",
  "Draft a follow-up text for a new lead",
  "What should I do first?",
] as const;

const RETRY_NOTICE = "Cerebro didn't get a reply through just now. Tap Retry to send it again.";

/** Per-mode localStorage key so the three tabs on /assistant never cross-resume each other's session. */
function storageKeyFor(mode: AssistantMode): string {
  return `ypn_assistant_session_${mode}`;
}

export function AssistantChat(props: {
  mode: AssistantMode;
  funnelSource?: string;
  title?: string;
  placeholder?: string;
  /** One-tap first messages shown while the conversation is empty. */
  starterPrompts?: readonly string[];
  /** Keep the message area short until the first message, so an empty chat doesn't fill a phone screen. */
  compactWhenEmpty?: boolean;
  /** A question shown above the starter prompts, when they answer one. */
  starterHeading?: string;
  /** "light" is the public floating widget's white surface; the dashboard and embed stay dark. */
  tone?: "dark" | "light";
  /** The listing form the officer has open (free listings page), so Cerebro answers about that step. */
  listingStep?: { site: string; label?: string };
  /** Shown in the empty chat instead of "Say hello to start the conversation." */
  emptyText?: string;
  /** The language the visitor picked on a public chat. Unset, Cerebro answers in whatever language they write in. */
  language?: Lang;
}) {
  const { mode, funnelSource } = props;
  const light = props.tone === "light";
  const say = (en: string, es: string) => (props.language === "es" ? es : en);
  const title = props.title ?? "Assistant";
  const placeholder = props.placeholder ?? "Type a message…";
  const starterPrompts = props.starterPrompts ?? (mode === "mlo_dashboard" ? DEFAULT_MLO_STARTERS : []);
  const [lastFailed, setLastFailed] = useState<string | null>(null);

  const [msgs, setMsgs] = useState<Bubble[]>([]);
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [authRequired, setAuthRequired] = useState(false);
  const [providerConfigured, setProviderConfigured] = useState<boolean | null>(null);

  const [capturedFields, setCapturedFields] = useState<ChatCapturedFields>({});
  const [summary, setSummary] = useState<string | undefined>(undefined);
  const [leadScore, setLeadScore] = useState<number | undefined>(undefined);
  const [recommendedAction, setRecommendedAction] = useState<string | undefined>(undefined);
  const [status, setStatus] = useState<ChatApiSuccess["status"] | undefined>(undefined);
  const [borrowerLeadId, setBorrowerLeadId] = useState<string | undefined>(undefined);
  const [crmLeadId, setCrmLeadId] = useState<string | undefined>(undefined);
  const [autopilot, setAutopilot] = useState<ChatApiSuccess["autopilot"]>(undefined);

  const sessionIdRef = useRef<string | null>(null);
  /** Counts "New chat" presses, so a saved conversation still loading is dropped instead of restored. */
  const resetCountRef = useRef(0);
  const hasHydratedRef = useRef(false);
  const scrollerRef = useRef<HTMLDivElement>(null);
  const inputId = `assistant-chat-input-${mode}`;

  useEffect(() => {
    if (hasHydratedRef.current) return;
    hasHydratedRef.current = true;
    let stored: string | null = null;
    try {
      stored = window.localStorage.getItem(storageKeyFor(mode));
      if (stored) sessionIdRef.current = stored;
    } catch {
      /** noop — private browsing / disabled storage just means no resume */
    }
    if (!stored) return;
    const resetsAtStart = resetCountRef.current;

    // Show the earlier conversation after a reload. Failure just means a blank chat.
    const params = new URLSearchParams({ mode, sessionId: stored });
    // No abort on cleanup: the hydrate guard above means a StrictMode re-run would never refetch.
    fetch(`/api/assistant/chat?${params.toString()}`)
      .then(async (res) => {
        if (!res.ok) return;
        const body = (await res.json()) as { ok?: boolean; messages?: Array<{ role: string; content: string }> };
        if (!body.ok || !Array.isArray(body.messages) || body.messages.length === 0) return;
        const restored: Bubble[] = body.messages
          .filter((message) => (message.role === "user" || message.role === "assistant") && message.content.trim())
          .map((message) => ({ id: makeId("hi"), role: message.role as BubbleRole, body: message.content.trim() }));
        // "New chat" was pressed while this loaded: the earlier conversation must not come back.
        if (resetCountRef.current !== resetsAtStart) return;
        // Only fill an empty chat, so a message sent while this loaded isn't overwritten.
        setMsgs((prev) => (prev.length === 0 ? restored : prev));
      })
      .catch(() => {
        /** noop */
      });
  }, [mode]);

  useEffect(() => {
    const el = scrollerRef.current;
    if (!el) return;
    queueMicrotask(() => {
      el.scrollTop = el.scrollHeight;
    });
  }, [msgs, busy]);

  const rememberSession = useCallback(
    (id: string) => {
      sessionIdRef.current = id;
      try {
        window.localStorage.setItem(storageKeyFor(mode), id);
      } catch {
        /** noop */
      }
    },
    [mode],
  );

  function pushBubble(role: BubbleRole, body: string, cerebro?: CerebroTurnMeta) {
    const trimmed = body.trim();
    if (!trimmed) return;
    setMsgs((prev) => [...prev, { id: makeId(role.slice(0, 2)), role, body: trimmed, cerebro }]);
  }

  // Lets other widgets on the page (e.g. the Local Visibility Score) hand Cerebro a task.
  const sendMessageRef = useRef<(message: string) => void>(() => undefined);
  useEffect(() => {
    if (mode !== "mlo_dashboard") return;
    function onAsk(event: Event) {
      const prompt = (event as CustomEvent<{ prompt?: string }>).detail?.prompt;
      if (typeof prompt === "string" && prompt.trim()) sendMessageRef.current(prompt.trim());
    }
    window.addEventListener(CEREBRO_ASK_EVENT, onAsk);
    // A request handed over from another dashboard page (askCerebroFrom).
    try {
      const pending = window.sessionStorage.getItem(PENDING_ASK_KEY)?.trim();
      if (pending) {
        window.sessionStorage.removeItem(PENDING_ASK_KEY);
        setTimeout(() => sendMessageRef.current(pending), 0);
      }
    } catch {
      /** noop */
    }
    return () => window.removeEventListener(CEREBRO_ASK_EVENT, onAsk);
  }, [mode]);

  async function sendMessage(message: string, options: { retry?: boolean } = {}) {
    if (!message || busy || authRequired) return;

    if (!options.retry) pushBubble("user", message);
    setDraft("");
    setLastFailed(null);
    setBusy(true);

    try {
      const res = await fetch("/api/assistant/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode,
          message,
          sessionId: sessionIdRef.current ?? undefined,
          funnelSource,
          language: props.language,
          listingStep: props.listingStep,
        }),
      });

      // A proxy timeout or crash returns an HTML error page, not JSON — check before parsing.
      let body: ChatApiResponse | null = null;
      if (res.headers.get("content-type")?.includes("application/json")) {
        try {
          body = (await res.json()) as ChatApiResponse;
        } catch {
          body = null;
        }
      }

      if (res.status === 401 && body && !body.ok && body.code === "UNAUTHENTICATED") {
        setAuthRequired(true);
        return;
      }
      // A refusal from Cerebro's governed checks (plan, limits, maintenance): show the server's own words, with no Retry.
      if (body && !body.ok && (body.cerebro || body.code === "MAINTENANCE")) {
        pushBubble("assistant", body.error, body.cerebro);
        return;
      }
      if (res.status === 429) {
        // A long Retry-After is a daily or hourly allowance, not a burst limit: say what the server said.
        const retryAfter = Number(res.headers.get("retry-after"));
        const longWait = Number.isFinite(retryAfter) && retryAfter > 120;
        pushBubble(
          "system",
          longWait && body && !body.ok && body.error
            ? body.error
            : say("You're sending messages a little fast — give it a few seconds, then tap Retry.", "Está enviando mensajes muy rápido. Espere unos segundos y toque Reintentar."),
        );
        setLastFailed(message);
        return;
      }
      if (!res.ok || !body || !body.ok) {
        pushBubble("system", say(RETRY_NOTICE, "Cerebro no pudo contestar. Toque Reintentar para mandar su mensaje otra vez."));
        setLastFailed(message);
        return;
      }

      rememberSession(body.sessionId);
      pushBubble("assistant", body.reply, mode === "mlo_dashboard" ? body.cerebro : undefined);
      setProviderConfigured(body.providerConfigured);
      if (mode === "mlo_dashboard") window.dispatchEvent(new Event(CEREBRO_REPLIED_EVENT));

      if (mode === "lead_qualification") {
        setCapturedFields(body.capturedFields);
        setSummary(body.summary);
        setLeadScore(body.leadScore);
        setRecommendedAction(body.recommendedAction);
        setStatus(body.status);
        setBorrowerLeadId(body.borrowerLeadId);
        setCrmLeadId(body.crmLeadId);
      }
      if (mode === "mlo_dashboard" && body.autopilot) {
        setAutopilot(body.autopilot);
      }
    } catch {
      pushBubble("system", say("Couldn't reach Cerebro — check your connection, then tap Retry.", "No pudimos conectar con Cerebro. Revise su conexión y toque Reintentar."));
      setLastFailed(message);
    } finally {
      setBusy(false);
    }
  }

  /** Forgets the saved conversation on this device and starts an empty one (the transcript stays on the server). */
  function startNewChat() {
    if (busy) return;
    resetCountRef.current += 1;
    sessionIdRef.current = null;
    try {
      window.localStorage.removeItem(storageKeyFor(mode));
    } catch {
      /** noop */
    }
    setMsgs([]);
    setDraft("");
    setLastFailed(null);
    setCapturedFields({});
    setSummary(undefined);
    setLeadScore(undefined);
    setRecommendedAction(undefined);
    setStatus(undefined);
    setBorrowerLeadId(undefined);
    setCrmLeadId(undefined);
    setAutopilot(undefined);
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    const message = draft.trim();
    await sendMessage(message);
  }

  const showCapturedPanel = mode === "lead_qualification";

  useEffect(() => {
    sendMessageRef.current = (message: string) => {
      if (!busy) void sendMessage(message);
    };
  });

  return (
    // Solid background: the floating widget places this over page content.
    <div className={light ? "bg-white p-4 text-slate-900" : "rounded-3xl border border-white/10 bg-slate-950 p-4 shadow-2xl shadow-black/20 sm:p-6"}>
      <div className="flex items-start justify-between gap-3">
        <h3 className={`text-lg font-semibold ${light ? "text-slate-900" : "text-white"}`}>{title}</h3>
        {msgs.length > 0 ? (
          <button
            type="button"
            onClick={startNewChat}
            disabled={busy}
            className={`ml-auto min-h-11 shrink-0 rounded-full px-3 text-xs font-semibold underline underline-offset-4 disabled:opacity-50 ${light ? "text-slate-700 hover:text-slate-900" : "text-white/70 hover:text-white"}`}
          >
            {say("New chat", "Chat nuevo")}
          </button>
        ) : null}
        {status ? (
          <span className={`rounded-full border px-3 py-1 text-xs font-semibold uppercase tracking-wide ${light ? "border-slate-300 bg-slate-50 text-slate-700" : "border-white/15 bg-white/5 text-white/60"}`}>
            {status}
          </span>
        ) : null}
      </div>

      {providerConfigured === false ? (
        <p className={`mt-2 text-xs leading-5 ${light ? "text-amber-900" : "text-amber-200/70"}`}>
          {say("Cerebro is offline for a moment. Your messages are saved — please try again shortly.", "Cerebro no está disponible en este momento. Sus mensajes quedan guardados. Intente de nuevo en un rato.")}
        </p>
      ) : null}

      <div className={`mt-4 grid gap-4 ${showCapturedPanel ? "lg:grid-cols-[1.3fr_0.9fr]" : ""}`}>
        <div className="flex min-w-0 flex-col gap-3">
          <div
            ref={scrollerRef}
            className={`flex ${props.compactWhenEmpty && msgs.length === 0 ? "h-24" : "h-[55vh] max-h-[34rem] min-h-[14rem]"} flex-col gap-3 overflow-y-auto rounded-2xl border p-4 ${light ? "border-slate-200 bg-slate-50" : "border-white/10 bg-black/20"}`}
          >
            {msgs.length === 0 ? (
              <p className={`m-auto max-w-xs text-center text-sm ${light ? "text-slate-700" : "text-white/60"}`}>
                {props.emptyText ?? say("Say hello to start the conversation.", "Escriba hola para empezar.")}
              </p>
            ) : null}

            {msgs.map((bubble) => (
              <Fragment key={bubble.id}>
              <article
                className={`max-w-[85%] break-words rounded-2xl px-4 py-2.5 text-sm leading-relaxed ${
                  bubble.role === "assistant"
                    ? light
                      ? "self-start rounded-bl-[4px] bg-white text-slate-900 ring-1 ring-slate-300"
                      : "self-start rounded-bl-[4px] bg-white/10 text-white ring-1 ring-white/10"
                    : bubble.role === "user"
                      ? light
                        ? "self-end whitespace-pre-wrap rounded-br-[4px] bg-violet-700 text-white"
                        : "self-end whitespace-pre-wrap rounded-br-[4px] bg-gradient-to-br from-violet-500 to-violet-700 text-white shadow-md shadow-violet-950/30"
                      : `self-center text-center text-xs italic ${light ? "text-slate-700" : "text-white/60"}`
                }`}
              >
                {bubble.role === "assistant" ? (
                  <RichText text={bubble.body} linkClassName={`font-semibold underline underline-offset-2 ${light ? "text-violet-800" : "text-violet-200"}`} />
                ) : (
                  bubble.body
                )}
              </article>
              {bubble.cerebro ? (
                <>
                  {bubble.cerebro.hitl ? <HitlApprovalCard action={bubble.cerebro.hitl} /> : null}
                  <CitationTrajectoryDrawer citations={bubble.cerebro.citations} trace={bubble.cerebro.trace} />
                  <FeedbackAndQuotaBar auditId={bubble.cerebro.auditId} quota={bubble.cerebro.quota} />
                </>
              ) : null}
              </Fragment>
            ))}

            {busy ? (
              <article className={`self-start rounded-2xl rounded-bl-[4px] px-4 py-2.5 text-sm ring-1 ${light ? "bg-white text-slate-600 ring-slate-300" : "bg-white/10 text-white/50 ring-white/10"}`}>
                <span className="inline-flex gap-1">
                  <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-current [animation-delay:-0.3s]" />
                  <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-current [animation-delay:-0.15s]" />
                  <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-current" />
                </span>
              </article>
            ) : null}
          </div>

          {authRequired ? (
            <div className={`rounded-2xl border px-4 py-3 text-sm ${light ? "border-amber-300 bg-amber-50 text-amber-950" : "border-amber-300/25 bg-amber-400/10 text-amber-100"}`}>
              Sign in to use this assistant.{" "}
              <Link href="/login" className="font-semibold underline underline-offset-2">
                Go to login
              </Link>
              .
            </div>
          ) : null}

          {lastFailed && !busy ? (
            <button
              type="button"
              onClick={() => sendMessage(lastFailed, { retry: true })}
              className={`self-start rounded-full border px-4 py-2 text-xs font-semibold transition ${light ? "border-amber-400 bg-amber-50 text-amber-950 hover:bg-amber-100" : "border-amber-300/40 bg-amber-400/10 text-amber-100 hover:bg-amber-400/20"}`}
            >
              {say("Retry", "Reintentar")}
            </button>
          ) : null}

          {starterPrompts.length > 0 && msgs.length === 0 && !authRequired ? (
            <div role="group" aria-label={props.starterHeading ?? say("Suggested first messages", "Primeras preguntas")} className="flex flex-wrap gap-2">
              {props.starterHeading ? (
                <p className={`w-full text-sm font-semibold ${light ? "text-slate-900" : "text-white"}`}>{props.starterHeading}</p>
              ) : null}
              {starterPrompts.map((prompt) => (
                <button
                  key={prompt}
                  type="button"
                  disabled={busy}
                  onClick={() => sendMessage(prompt)}
                  className={`rounded-full border px-4 py-2 text-left text-sm font-semibold transition disabled:opacity-50 ${light ? "border-violet-300 bg-violet-50 text-violet-900 hover:bg-violet-100" : "border-violet-400/40 bg-violet-500/10 text-violet-100 hover:bg-violet-500/20"}`}
                >
                  {prompt}
                </button>
              ))}
            </div>
          ) : null}

          <form onSubmit={submit} className="flex gap-2">
            <label htmlFor={inputId} className="sr-only">
              {say("Message", "Mensaje")}
            </label>
            <input
              id={inputId}
              value={draft}
              onChange={(event) => setDraft(event.target.value)}
              disabled={busy || authRequired}
              type="text"
              placeholder={placeholder}
              className={`h-11 min-w-0 flex-1 rounded-full border px-4 text-base outline-none focus:ring-2 disabled:opacity-50 ${light ? "border-slate-400 bg-white text-slate-900 placeholder:text-slate-600 focus:border-violet-700 focus:ring-violet-700/30" : "border-white/10 bg-black/20 text-white placeholder:text-white/60 focus:border-violet-400 focus:ring-violet-400/20"}`}
            />
            <button
              type="submit"
              disabled={busy || authRequired || !draft.trim()}
              className={`h-11 shrink-0 rounded-full px-5 text-sm font-semibold text-white transition disabled:cursor-not-allowed ${light ? "bg-violet-700 hover:bg-violet-800 disabled:bg-slate-500" : "bg-gradient-to-r from-violet-500 to-violet-700 shadow-lg shadow-violet-950/30 hover:brightness-110 disabled:opacity-40"}`}
            >
              {busy ? say("Sending…", "Enviando…") : say("Send", "Enviar")}
            </button>
          </form>

          {mode !== "mlo_dashboard" ? (
            <p className={`text-xs leading-4 ${light ? "text-slate-700" : "text-white/60"}`}>
              {say(
                "Chats are answered by AI and saved so we can respond. Please don’t share sensitive personal or financial details.",
                "Una inteligencia artificial contesta estos chats y los guardamos para poder responderle. No comparta datos personales o financieros delicados. Algunos correos y documentos del préstamo pueden llegar en inglés.",
              )}{" "}
              <a
                href={marketingUrl("/privacy-policy")}
                target="_blank"
                rel="noopener noreferrer"
                className={`underline ${light ? "hover:text-slate-900" : "hover:text-white/70"}`}
              >
                {say("Privacy Policy", "Política de privacidad (en inglés)")}
              </a>
            </p>
          ) : null}

          {mode === "mlo_dashboard" && autopilot ? (
            <div className="flex flex-col gap-2 rounded-2xl border border-white/10 bg-slate-950 p-4 text-sm">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-semibold uppercase tracking-[0.2em] text-violet-300">
                  Website Autopilot
                </p>
                {autopilot.dryRun ? (
                  <span className="shrink-0 rounded-full border border-sky-300/30 bg-sky-400/10 px-2 py-0.5 text-xs font-semibold uppercase tracking-wide text-sky-200">
                    Preview only — no live changes made
                  </span>
                ) : null}
              </div>
              <p className="text-white/85">{autopilot.summaryForMlo}</p>
              <p className="text-white/60">
                <span className="font-semibold text-emerald-300">{autopilot.autoAppliedCount}</span> ready to
                approve ·{" "}
                <span className="font-semibold text-amber-300">{autopilot.needsApprovalCount}</span> need a careful
                compliance read ·{" "}
                <Link href="/dashboard/autopilot" className="font-semibold text-violet-200 underline underline-offset-2">
                  Review drafts
                </Link>
              </p>
              {autopilot.topChanges.length > 0 ? (
                <ul className="mt-1 space-y-1">
                  {autopilot.topChanges.map((change, idx) => (
                    <li key={idx} className="text-white/70">
                      <div className="flex items-center justify-between gap-2">
                        <span className="truncate">{change.title}</span>
                        <span className="shrink-0 rounded-full border border-white/15 px-2 py-0.5 text-xs uppercase tracking-wide text-white/50">
                          {change.status.replace("_", " ")}
                        </span>
                      </div>
                      <p className="truncate text-xs text-white/60">{change.expectedBenefit}</p>
                    </li>
                  ))}
                </ul>
              ) : null}
            </div>
          ) : null}
        </div>

        {showCapturedPanel ? (
          <div className="flex flex-col gap-3 rounded-2xl border border-white/10 bg-black/20 p-4">
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-violet-300">
              Captured fields
            </p>
            <dl className="grid grid-cols-2 gap-x-3 gap-y-2 text-sm">
              {CAPTURED_FIELD_ROWS.map((row) => (
                <div key={row.key} className="contents">
                  <dt className="text-white/60">{row.label}</dt>
                  <dd className="truncate text-white/90">{formatCapturedValue(capturedFields[row.key])}</dd>
                </div>
              ))}
            </dl>

            {leadScore !== undefined || summary || recommendedAction ? (
              <div className="mt-1 space-y-2 border-t border-white/10 pt-3 text-sm">
                {leadScore !== undefined ? (
                  <p>
                    <span className="text-white/60">Lead score: </span>
                    <span className="font-semibold text-white">{leadScore}/100</span>
                  </p>
                ) : null}
                {summary ? (
                  <p>
                    <span className="text-white/60">Summary: </span>
                    <span className="text-white/85">{summary}</span>
                  </p>
                ) : null}
                {recommendedAction ? (
                  <p>
                    <span className="text-white/60">Recommended action: </span>
                    <span className="text-white/85">{recommendedAction}</span>
                  </p>
                ) : null}
              </div>
            ) : null}

            {borrowerLeadId || crmLeadId ? (
              <div className="mt-1 space-y-1 rounded-xl border border-emerald-400/20 bg-emerald-400/10 px-3 py-2 text-sm">
                <p className="font-semibold text-emerald-200">Lead linked</p>
                {borrowerLeadId ? (
                  <p className="text-emerald-100/80">
                    Lead type: Borrower Lead
                    <br />
                    ID: <span className="font-mono text-xs">{borrowerLeadId}</span>
                  </p>
                ) : null}
                {crmLeadId ? (
                  <p className="text-emerald-100/80">
                    Lead type: CRM/MLO Lead
                    <br />
                    ID: <span className="font-mono text-xs">{crmLeadId}</span>
                  </p>
                ) : null}
              </div>
            ) : null}
          </div>
        ) : null}
      </div>
    </div>
  );
}
