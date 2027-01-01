"use client";

import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { LanguageToggle } from "@/components/language-toggle";
import { savedLang, type Lang } from "@/lib/lang";
import { marketingUrl } from "@/lib/site";
import { AgentShareCard, type AgentShare } from "./agent-share-card";
import { RichText } from "./rich-text";

/**
 * Borrower chat on a loan officer's own page (/lo/[slug]). Cerebro answers as the officer's
 * AI assistant; when the officer takes over (Live Takeover), Cerebro goes quiet and this
 * chat polls every 5 seconds for the officer's replies.
 */

type From = "borrower" | "cerebro" | "officer" | "system";

interface Bubble {
  id: string;
  from: From;
  body: string;
  /** Who typed an officer message (the chat may have moved to another officer). */
  authorName?: string;
}

interface HistoryMessage {
  role: string;
  content: string;
  author?: string;
  authorName?: string;
}

/** While the officer has the chat: check for their replies every 5 seconds. */
const POLL_MS = 5_000;
/** While Cerebro has it: check every 10 seconds whether the officer has stepped in. */
const IDLE_POLL_MS = 10_000;

function makeId(prefix: string) {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) return `${prefix}_${crypto.randomUUID()}`;
  return `${prefix}_${Math.random().toString(36).slice(2, 11)}`;
}

function toBubbles(messages: HistoryMessage[]): Bubble[] {
  return messages
    .filter((message) => (message.role === "user" || message.role === "assistant") && message.content.trim())
    .map((message, index) => ({
      id: `h${index}`,
      from: message.role === "user" ? "borrower" : message.author === "officer" ? "officer" : "cerebro",
      body: message.content.trim(),
      ...(message.author === "officer" && message.authorName ? { authorName: message.authorName } : {}),
    }));
}

export function OfficerPageChat(props: {
  officerSlug: string;
  officerFirstName: string;
  /** Disclosure lines from the compliance engine (name + NMLS, company NMLS, Equal Housing). */
  disclosures: string[];
  /** Set on an open house page: the lead source, which also tells the server which home it is. */
  funnelSource?: string;
  /** Shown before the first message. */
  intro?: string;
  introEs?: string;
  /** Questions to tap before the first message. */
  starters?: readonly string[];
  startersEs?: readonly string[];
  /** The language of the page around the chat, used until the visitor picks one. */
  pageLang?: Lang;
}) {
  const { officerSlug, officerFirstName, disclosures } = props;
  const funnelSource = props.funnelSource ?? `lo-chat-${officerSlug}`.slice(0, 64);
  // Each open house keeps its own chat, so questions about one home never mix with another.
  const storageKey = `ypn_officer_chat_${props.funnelSource ?? officerSlug}`;
  const [msgs, setMsgs] = useState<Bubble[]>([]);
  // Unset until the visitor picks one: Cerebro then answers in whatever language they write in.
  const [picked, setPicked] = useState<Lang | undefined>(undefined);
  const lang: Lang = picked ?? props.pageLang ?? "en";
  /** Each line in both languages, side by side. */
  const say = (en: string, es: string) => (lang === "es" ? es : en);
  const starters = lang === "es" ? (props.startersEs ?? []) : (props.starters ?? []);
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [humanMode, setHumanMode] = useState(false);
  // The officer answering now: the page owner unless the chat moved to a licensed officer.
  const [handlerName, setHandlerName] = useState<string | null>(null);
  const liveName = handlerName ?? officerFirstName;
  const [failed, setFailed] = useState<string | null>(null);
  const [hasSession, setHasSession] = useState(false);
  const [agentShare, setAgentShare] = useState<AgentShare | null>(null);
  const sessionIdRef = useRef<string | null>(null);
  // A poll must not replace the bubbles while a message is on its way.
  const busyRef = useRef(false);
  const scrollerRef = useRef<HTMLDivElement>(null);
  const inputId = `officer-chat-${officerSlug}`;

  const refresh = useCallback(async () => {
    const sessionId = sessionIdRef.current;
    if (!sessionId || busyRef.current) return;
    const params = new URLSearchParams({ mode: "lead_qualification", sessionId });
    try {
      const res = await fetch(`/api/assistant/chat?${params.toString()}`);
      if (!res.ok) return;
      const body = (await res.json()) as { ok?: boolean; messages?: HistoryMessage[]; handledBy?: string; handlerName?: string; agentShare?: AgentShare | null };
      if (!body.ok || !Array.isArray(body.messages) || busyRef.current) return;
      const restored = toBubbles(body.messages);
      if (restored.length > 0) setMsgs(restored);
      setAgentShare(body.agentShare ?? null);
      setHumanMode(body.handledBy === "officer");
      if (typeof body.handlerName === "string" && body.handlerName) setHandlerName(body.handlerName);
    } catch {
      // Offline for a moment: the next poll tries again.
    }
  }, []);

  useEffect(() => {
    try {
      sessionIdRef.current = window.localStorage.getItem(storageKey);
    } catch {
      sessionIdRef.current = null;
    }
    const timer = window.setTimeout(() => {
      setHasSession(Boolean(sessionIdRef.current));
      setPicked((current) => current ?? savedLang());
    }, 0);
    void refresh();
    return () => window.clearTimeout(timer);
  }, [storageKey, refresh]);

  // Poll whenever this borrower has a chat, so an officer who takes over (and their replies)
  // shows up without the borrower sending another message. Skipped while the tab is hidden.
  useEffect(() => {
    if (!hasSession) return;
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") void refresh();
    }, humanMode ? POLL_MS : IDLE_POLL_MS);
    return () => window.clearInterval(timer);
  }, [hasSession, humanMode, refresh]);

  useEffect(() => {
    const el = scrollerRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [msgs, busy]);

  async function send(message: string) {
    if (!message || busy) return;
    setMsgs((prev) => [...prev, { id: makeId("u"), from: "borrower", body: message }]);
    setDraft("");
    setFailed(null);
    setBusy(true);
    busyRef.current = true;
    try {
      const res = await fetch("/api/assistant/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: "lead_qualification",
          message,
          sessionId: sessionIdRef.current ?? undefined,
          officerSlug,
          funnelSource,
          language: picked ?? (props.pageLang === "es" ? "es" : undefined),
        }),
      });
      const body = res.headers.get("content-type")?.includes("application/json")
        ? ((await res.json()) as { ok?: boolean; sessionId?: string; reply?: string; humanMode?: boolean; handlerName?: string; agentShare?: AgentShare | null })
        : null;
      if (!res.ok || !body?.ok || !body.sessionId) {
        setFailed(message);
        setMsgs((prev) => [
          ...prev,
          { id: makeId("s"), from: "system", body: say("That didn't go through. Tap Retry to send it again.", "No se pudo enviar. Toque Reintentar para mandarlo otra vez.") },
        ]);
        return;
      }
      sessionIdRef.current = body.sessionId;
      setHasSession(true);
      try {
        window.localStorage.setItem(storageKey, body.sessionId);
      } catch {
        // Private browsing: the chat just won't resume after a reload.
      }
      setAgentShare(body.agentShare ?? null);
      setHumanMode(body.humanMode === true);
      if (typeof body.handlerName === "string" && body.handlerName) setHandlerName(body.handlerName);
      if (body.reply?.trim()) {
        setMsgs((prev) => [...prev, { id: makeId("a"), from: "cerebro", body: body.reply!.trim() }]);
      }
    } catch {
      setFailed(message);
      setMsgs((prev) => [
        ...prev,
        { id: makeId("s"), from: "system", body: say("Couldn't connect. Check your connection, then tap Retry.", "No pudimos conectar. Revise su conexión y toque Reintentar.") },
      ]);
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    void send(draft.trim());
  }

  return (
    <section
      lang={lang}
      aria-label={say(`Chat with ${officerFirstName}'s assistant`, `Chat con el asistente de ${officerFirstName}`)}
      className="rounded-3xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-semibold text-slate-900">{say(`Questions? Chat with ${officerFirstName}'s assistant`, `¿Preguntas? Hable con el asistente de ${officerFirstName}`)}</h2>
        <LanguageToggle lang={lang} onChange={setPicked} disabled={busy} className="min-h-9" />
        {humanMode ? (
          <span className="shrink-0 rounded-full bg-emerald-100 px-3 py-1 text-xs font-semibold text-emerald-800">
            {say(`${liveName} is here`, `${liveName} está aquí`)}
          </span>
        ) : null}
      </div>

      <div
        ref={scrollerRef}
        className="mt-4 flex h-80 flex-col gap-3 overflow-y-auto rounded-2xl border border-slate-200 bg-slate-50 p-4"
      >
        {msgs.length === 0 ? (
          <p className="m-auto max-w-xs text-center text-sm text-slate-500">
            {say(
              props.intro ?? "Ask about buying, selling or refinancing. Say hello to start.",
              props.introEs ?? "Pregunte sobre comprar, vender o refinanciar. Escriba hola para empezar.",
            )}
          </p>
        ) : null}
        {msgs.map((bubble) => (
          <article
            key={bubble.id}
            className={`max-w-[85%] break-words rounded-2xl px-4 py-2.5 text-sm leading-relaxed ${
              bubble.from === "borrower"
                ? "self-end whitespace-pre-wrap rounded-br-[4px] bg-violet-700 text-white"
                : bubble.from === "system"
                  ? "self-center text-center text-xs italic text-slate-500"
                  : "self-start rounded-bl-[4px] bg-white text-slate-900 ring-1 ring-slate-200"
            }`}
          >
            {bubble.from === "officer" ? (
              <p className="mb-1 text-xs font-semibold text-emerald-700">{bubble.authorName ?? liveName}</p>
            ) : null}
            {bubble.from === "cerebro" ? (
              <RichText text={bubble.body} linkClassName="font-semibold text-violet-700 underline underline-offset-2" />
            ) : (
              <span className="whitespace-pre-wrap">{bubble.body}</span>
            )}
          </article>
        ))}
        {busy && !humanMode ? (
          <article className="self-start rounded-2xl bg-white px-4 py-2.5 text-sm text-slate-400 ring-1 ring-slate-200">
            {say("Typing...", "Escribiendo...")}
          </article>
        ) : null}
      </div>

      {msgs.length === 0 && starters.length > 0 ? (
        <div className="mt-3 flex flex-wrap gap-2">
          {starters.map((question) => (
            <button key={question} type="button" disabled={busy} onClick={() => void send(question)} className="min-h-11 rounded-full border border-violet-200 bg-violet-50 px-4 text-left text-sm font-semibold text-violet-900 hover:bg-violet-100">
              {question}
            </button>
          ))}
        </div>
      ) : null}

      <AgentShareCard offer={agentShare} sessionId={() => sessionIdRef.current} storageKey={`${storageKey}_agent`} lang={lang} />

      {failed && !busy ? (
        <button
          type="button"
          onClick={() => void send(failed)}
          className="mt-3 min-h-11 rounded-full border border-amber-300 bg-amber-50 px-4 text-sm font-semibold text-amber-900"
        >
          {say("Retry", "Reintentar")}
        </button>
      ) : null}

      <form onSubmit={submit} className="mt-3 flex gap-2">
        <label htmlFor={inputId} className="sr-only">
          {say("Message", "Mensaje")}
        </label>
        <input
          id={inputId}
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          disabled={busy}
          type="text"
          placeholder={say("Type your question...", "Escriba su pregunta...")}
          className="h-11 min-w-0 flex-1 rounded-full border border-slate-300 bg-white px-4 text-base text-slate-900 outline-none focus:border-violet-500 focus:ring-2 focus:ring-violet-500/20 disabled:opacity-50"
        />
        <button
          type="submit"
          disabled={busy || !draft.trim()}
          className="h-11 shrink-0 rounded-full bg-violet-700 px-5 text-sm font-semibold text-white hover:bg-violet-600 disabled:opacity-40"
        >
          {say("Send", "Enviar")}
        </button>
      </form>

      <p className="mt-3 text-xs leading-4 text-slate-500">
        {humanMode
          ? say(`You're chatting with ${liveName}. `, `Está hablando con ${liveName}. `)
          : say(
              `You're chatting with ${officerFirstName}'s AI assistant, not ${officerFirstName}. `,
              `Está hablando con el asistente de inteligencia artificial de ${officerFirstName}, no con ${officerFirstName}. `,
            )}
        {say(
          `Chats are saved so ${humanMode ? liveName : officerFirstName} can follow up. This isn't a loan offer or a rate quote. Please don't share Social Security or account numbers.`,
          `Los chats se guardan para que ${humanMode ? liveName : officerFirstName} pueda darle seguimiento. Esto no es una oferta de préstamo ni una cotización de tasa. No comparta números de Seguro Social ni de cuentas. Algunos correos y documentos del préstamo pueden llegar en inglés.`,
        )}{" "}
        <a href={marketingUrl("/privacy-policy")} target="_blank" rel="noopener noreferrer" className="underline">
          {say("Privacy Policy", "Política de privacidad (en inglés)")}
        </a>
      </p>
      {disclosures.length > 0 ? (
        <p className="mt-1 text-xs leading-4 text-slate-500">{disclosures.join(" · ")}</p>
      ) : null}
    </section>
  );
}
