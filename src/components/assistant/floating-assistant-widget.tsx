"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { OPEN_ASSISTANT_EVENT } from "./open-assistant-button";
import { FREE_SIGNUP_HREF } from "@/lib/checkout";
import { LanguageToggle } from "@/components/language-toggle";
import { savedLang, type Lang } from "@/lib/lang";
import { track } from "@/lib/track";
import { LOAN_OFFICER_CHALLENGE_QUESTION, LOAN_OFFICER_CHALLENGE_STARTERS, type SiteAssistantAudience } from "@/lib/site-assistant";

/** First questions a home buyer or homeowner can tap. */
const BORROWER_STARTERS = [
  "I'd like a local loan officer to contact me",
  "How much home can I afford?",
  "What documents do I need for a mortgage?",
  "Can I buy with a low down payment?",
] as const;

const BORROWER_STARTERS_ES = [
  "Quiero que un oficial de préstamos local me contacte",
  "¿Cuánta casa puedo pagar?",
  "¿Qué documentos necesito para una hipoteca?",
  "¿Puedo comprar con un pago inicial bajo?",
] as const;

// The chat bundle is only needed once the full chat opens, so keep it out of the initial page JS.
const AssistantChat = dynamic(() => import("./assistant-chat").then((mod) => mod.AssistantChat), {
  ssr: false,
  loading: () => (
    <div role="status" className="min-h-[20rem] p-5 text-sm text-slate-700">
      Loading Cerebro…
    </div>
  ),
});

type View = "launcher" | "greeting" | "chat";

/**
 * Site-wide floating Cerebro for the public site. It loads as a small launcher pill in the
 * bottom-right corner and stays that way until the visitor taps it: nothing here opens by
 * itself, so no card can land on the ZIP code check, the sticky ZIP bar or a pricing button.
 * A tap on the pill opens the greeting card (three one-tap next steps plus "Ask Cerebro");
 * any "Ask Cerebro" button on the page opens the chat at once. Closing it returns to the pill,
 * and it stays closed for the rest of the visit.
 *
 * Mounted once in the root layout through SiteAssistant, which keeps it off the signed-in app,
 * sign-in pages and officers' own pages. On pages for home buyers and homeowners it greets
 * borrowers and offers home-loan questions instead of ZIP code territories.
 */
export function FloatingAssistantWidget({
  startInChat = false,
  audience = "loan_officer",
  funnelSource = "homepage_floating_widget",
  pageLang,
}: { startInChat?: boolean; audience?: SiteAssistantAudience; funnelSource?: string; pageLang?: Lang } = {}) {
  const borrower = audience === "borrower";
  // Home buyers can switch to Spanish. A Spanish page opens in Spanish; otherwise the last choice on this device.
  const [picked, setPicked] = useState<Lang | undefined>(pageLang);
  useEffect(() => {
    if (!borrower || pageLang) return;
    const timer = window.setTimeout(() => setPicked((current) => current ?? savedLang()), 0);
    return () => window.clearTimeout(timer);
  }, [borrower, pageLang]);
  const lang: Lang = borrower ? (picked ?? "en") : "en";
  const say = (en: string, es: string) => (lang === "es" ? es : en);
  const [view, setView] = useState<View>(startInChat ? "chat" : "launcher");
  const router = useRouter();
  const launcherRef = useRef<HTMLButtonElement>(null);
  // True while the launcher pill would sit on the hero's ZIP code card (its field, result or
  // checkout buttons). The pill steps aside then, so it can never cover that card on any screen.
  const [overZipCard, setOverZipCard] = useState(false);
  // True while the page is scrolling and for a moment after; phones hide the launcher meanwhile.
  const [scrolling, setScrolling] = useState(false);

  useEffect(() => {
    let timer = 0;
    const onScroll = () => {
      setScrolling(true);
      window.clearTimeout(timer);
      timer = window.setTimeout(() => setScrolling(false), 700);
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.clearTimeout(timer);
    };
  }, []);

  useEffect(() => {
    const card = document.getElementById("claim");
    // The ZIP code card (homepage hero only carries this id), plus any block the page marks as
    // "keep the pill off this" (data-cerebro-avoid: TerritoryClaim and ZipDemandCheck's own root,
    // used on /claim-territory, /pricing, /check-zip and every state/metro/market/compare page).
    // Bailing out here just because id="claim" is missing used to skip the data-cerebro-avoid
    // check too, so the pill only ever avoided the ZIP card on the one page that has both.
    const avoid = [...(card ? [card] : []), ...document.querySelectorAll<HTMLElement>("[data-cerebro-avoid]")];
    if (avoid.length === 0) return;
    let frame = 0;
    const measure = () => {
      frame = 0;
      const pill = launcherRef.current?.getBoundingClientRect();
      if (!pill) return;
      // Inset by the card's own padding: brushing its empty edge is not covering it.
      const inset = 16;
      setOverZipCard(
        avoid.some((element) => {
          const area = element.getBoundingClientRect();
          if (area.width === 0 || area.height === 0) return false;
          return !(
            pill.right < area.left + inset ||
            pill.left > area.right - inset ||
            pill.bottom < area.top + inset ||
            pill.top > area.bottom - inset
          );
        }),
      );
    };
    const schedule = () => {
      if (!frame) frame = window.requestAnimationFrame(measure);
    };
    schedule();
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);
    const observer = typeof ResizeObserver === "function" ? new ResizeObserver(schedule) : null;
    for (const element of avoid) observer?.observe(element);
    return () => {
      if (frame) window.cancelAnimationFrame(frame);
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
      observer?.disconnect();
    };
  }, [view]);

  useEffect(() => {
    const openFromCta = () => setView("chat");
    window.addEventListener(OPEN_ASSISTANT_EVENT, openFromCta);
    return () => window.removeEventListener(OPEN_ASSISTANT_EVENT, openFromCta);
  }, []);

  function close() {
    setView("launcher");
  }

  function checkZip() {
    track("assistant_next_step", { step: "check_zip" });
    close();
    const target = document.getElementById("claim") ?? document.getElementById("territories");
    if (target) {
      target.scrollIntoView({ behavior: "smooth", block: "center" });
      window.setTimeout(() => target.querySelector<HTMLInputElement>("input")?.focus({ preventScroll: true }), 600);
    } else {
      router.push("/claim-territory");
    }
  }

  const closeButton = (
    <button
      type="button"
      onClick={close}
      aria-label={say("Close Cerebro", "Cerrar Cerebro")}
      className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-slate-700 transition hover:bg-slate-100 hover:text-slate-900"
    >
      <svg viewBox="0 0 20 20" fill="none" className="h-4 w-4" aria-hidden>
        <path d="M5 5l10 10M15 5L5 15" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" />
      </svg>
    </button>
  );

  return (
    // Sits above the sticky ZIP bar when that bar is showing (it publishes its height as a CSS variable).
    <div lang={lang} className="fixed bottom-[calc(var(--ypn-sticky-zip-bar,0px)+1rem)] right-4 z-40 flex flex-col items-end gap-3 md:bottom-[calc(var(--ypn-sticky-zip-bar,0px)+1.5rem)] md:right-6">
      {view === "chat" ? (
        <div className="flex max-h-[calc(100dvh-8rem)] w-[calc(100vw-2rem)] max-w-sm flex-col overflow-hidden rounded-3xl border border-slate-300 bg-white shadow-2xl shadow-slate-900/20">
          <div className="flex items-center justify-between border-b border-slate-200 px-4 py-2">
            <p className="mr-auto text-sm font-semibold text-slate-900">Cerebro · YPN USA</p>
            {borrower ? <LanguageToggle lang={lang} onChange={setPicked} className="mr-1 min-h-9" /> : null}
            {closeButton}
          </div>
          <div className="overflow-y-auto">
            <AssistantChat
              mode="public_site"
              funnelSource={funnelSource}
              title={say("Ask Cerebro", "Pregunte a Cerebro")}
              language={borrower ? picked : undefined}
              placeholder={borrower ? say("Ask any home-loan question…", "Escriba su pregunta…") : "Ask about your ZIP code, pricing, or how it works…"}
              starterPrompts={borrower ? (lang === "es" ? BORROWER_STARTERS_ES : BORROWER_STARTERS) : LOAN_OFFICER_CHALLENGE_STARTERS}
              starterHeading={borrower ? undefined : LOAN_OFFICER_CHALLENGE_QUESTION}
              tone="light"
            />
          </div>
        </div>
      ) : null}

      {view === "greeting" ? (
        <div
          role="dialog"
          aria-label="Cerebro"
          className="ypn-rise-in w-[calc(100vw-2rem)] max-w-[20rem] rounded-3xl border border-slate-300 bg-white p-4 text-slate-900 shadow-2xl shadow-slate-900/20"
        >
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.22em] text-violet-800">Cerebro</p>
              <p className="mt-1 text-[15px] font-semibold leading-snug">
                {borrower
                  ? say(
                      "Hi! I answer home-loan questions and can connect you with a licensed local loan officer.",
                      "¡Hola! Contesto preguntas sobre préstamos para casa y puedo conectarle con un oficial de préstamos local con licencia.",
                    )
                  : "Hi! I help loan officers get exclusive local leads. What do you want to do?"}
              </p>
            </div>
            {closeButton}
          </div>
          {borrower ? (
            <div className="mt-3 grid gap-2">
              <button
                type="button"
                onClick={() => {
                  track("assistant_next_step", { step: "borrower_ask" });
                  setView("chat");
                }}
                className="rounded-2xl bg-violet-700 px-4 py-2.5 text-left text-sm font-bold text-white transition hover:bg-violet-800"
              >
                {say("Ask a home-loan question →", "Hacer una pregunta →")}
              </button>
              <button
                type="button"
                onClick={() => {
                  track("assistant_next_step", { step: "borrower_loan_officer" });
                  setView("chat");
                }}
                className="rounded-2xl border border-slate-300 bg-slate-50 px-4 py-2.5 text-left text-sm font-semibold text-slate-900 transition hover:bg-slate-100"
              >
                {say("Talk to a local loan officer", "Hablar con un oficial de préstamos local")}
              </button>
              <LanguageToggle lang={lang} onChange={setPicked} className="min-h-11 justify-self-start px-4" />
            </div>
          ) : (
          <div className="mt-3 grid gap-2">
            <button
              type="button"
              onClick={checkZip}
              className="rounded-2xl bg-emerald-700 px-4 py-2.5 text-left text-sm font-bold text-white transition hover:bg-emerald-800"
            >
              Check if my ZIP code is open →
            </button>
            <Link
              href="/pricing"
              onClick={() => track("assistant_next_step", { step: "pricing" })}
              className="rounded-2xl border border-slate-300 bg-slate-50 px-4 py-2.5 text-sm font-semibold text-slate-900 transition hover:bg-slate-100"
            >
              See plans &amp; pricing
            </Link>
            <a
              href={FREE_SIGNUP_HREF}
              onClick={() => track("assistant_next_step", { step: "start_free" })}
              className="rounded-2xl border border-slate-300 bg-slate-50 px-4 py-2.5 text-sm font-semibold text-slate-900 transition hover:bg-slate-100"
            >
              Start free (no card)
            </a>
            <button
              type="button"
              onClick={() => {
                track("assistant_next_step", { step: "ask" });
                setView("chat");
              }}
              className="rounded-2xl px-4 py-2 text-left text-sm font-semibold text-violet-800 underline underline-offset-2 hover:text-violet-950"
            >
              Ask Cerebro a question
            </button>
          </div>
          )}
        </div>
      ) : null}

      {view === "launcher" ? (
        <button
          type="button"
          ref={launcherRef}
          onClick={() => {
            track("assistant_launcher_click", { source: funnelSource });
            setView("greeting");
          }}
          aria-haspopup="dialog"
          aria-hidden={overZipCard || undefined}
          tabIndex={overZipCard ? -1 : undefined}
          aria-label={say("Ask Cerebro", "Pregunte a Cerebro")}
          // On phones it is a small round button that steps aside while the page scrolls, so it
          // never sits on top of what the visitor is reading; from sm up it is the labeled pill.
          className={`flex min-h-[44px] min-w-[44px] items-center justify-center gap-2 rounded-full border border-slate-300 bg-white p-1.5 text-sm font-semibold text-slate-900 shadow-lg shadow-slate-900/15 transition duration-200 hover:bg-slate-50 sm:px-4 sm:py-2 ${
            overZipCard ? "pointer-events-none opacity-0" : scrolling ? "max-sm:pointer-events-none max-sm:translate-y-2 max-sm:opacity-0" : ""
          }`}
        >
          <span aria-hidden className="flex h-7 w-7 items-center justify-center rounded-full bg-violet-700 text-white">
            <svg viewBox="0 0 20 20" fill="none" className="h-4 w-4">
              <path
                d="M2.5 10a7.5 7.5 0 1 1 3.4 6.28L2.5 17.5l1.22-3.4A7.46 7.46 0 0 1 2.5 10Z"
                stroke="currentColor"
                strokeWidth="1.5"
                strokeLinejoin="round"
              />
            </svg>
          </span>
          <span className="max-sm:sr-only">{say("Ask Cerebro", "Pregunte a Cerebro")}</span>
        </button>
      ) : null}
    </div>
  );
}
