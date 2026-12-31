"use client";

import { googleCalendarUrl, outlookCalendarUrl } from "@/lib/calendar-links";
import type { BorrowerAnswers, LoanProgram } from "@/lib/types";
import type { AssistantStep, IntakeTickResponse } from "@/lib/intake-contracts";
import { PROGRAM_LIST, coerceLoanProgram } from "@/lib/programs";
import { useStageTracking } from "@/lib/hooks/useStageTracking";
import { postJson } from "@/lib/client-api";
import { greetingForProgram } from "@/lib/flows";
import { formatDateTime } from "@/lib/format";
import { funnelSourceLabel } from "@/lib/funnel-label";
import { marketingUrl } from "@/lib/site";
import { track } from "@/lib/track";
import { intakeText } from "@/lib/intake-es";
import { savedLang, type Lang } from "@/lib/lang";
import { LanguageToggle } from "@/components/language-toggle";
import { useCallback, useEffect, useRef, useState, type RefObject } from "react";

type Bubble = { id: string; role: "assistant" | "user" | "system"; body: string };
type IncomingPayload = { field: keyof BorrowerAnswers; rawValue: string };
type BookedAppointment = {
  id: string;
  start?: string;
  provider?: string;
  end?: string;
  meetingUrl?: string;
  externalBookingUrl?: string;
  callPhone?: string;
  googleUrl?: string;
  outlookUrl?: string;
};

function makeId(prefix: string) {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return `${prefix}_${crypto.randomUUID()}`;
  }
  return `${prefix}_${Math.random().toString(36).slice(2, 11)}`;
}

const ANON_ID_KEY = "ypn_anon_id_v1";

/** One stable per-browser id for pre-session funnel tracking (see useStageTracking). */
function resolveAnonId(): string {
  try {
    const existing = window.localStorage.getItem(ANON_ID_KEY);
    if (existing) return existing;
    const created = makeId("anon");
    window.localStorage.setItem(ANON_ID_KEY, created);
    return created;
  } catch {
    return makeId("anon");
  }
}

function slotPretty(iso: string, lang: Lang) {
  return formatDateTime(iso, { weekday: "short" }, lang === "es" ? "es-US" : undefined);
}

type IntakeBrand = "loanpilot" | "ypn";
type IntakeVariant = "fab" | "embed";

export function MortgageIntakeChat(props: {
  funnelSource?: string;
  brand?: IntakeBrand;
  variant?: IntakeVariant;
  /** ?zip= from the opening page (validated server-side); offered as a one-tap answer. */
  prefillZip?: string;
  /** ?lo= from a loan officer's /lo/[slug] page, so the lead routes to that officer. */
  officerSlug?: string;
  /** ?program= from a loan program page: the lane a new session starts on (default FHA). A resumed session keeps its own. */
  initialProgram?: LoanProgram;
  /** ?lang= from a page in that language. Without it, the visitor's last choice on this device, then English. */
  lang?: Lang;
}) {
  const brand = props.brand ?? "loanpilot";
  const variant = props.variant ?? "fab";
  const funnel =
    props.funnelSource ??
    (brand === "ypn" ? "ypn_embed_canonical" : "loanpilot_ai_surface");
  const { prefillZip, officerSlug } = props;

  // An officer's page keeps its own session, so a borrower who started elsewhere doesn't
  // resume a conversation that would route somewhere else.
  const STORAGE_KEY = `${brand === "ypn" ? "ypn_intake_sess_v1" : "loanpilot_session_v2"}${
    officerSlug ? `_lo_${officerSlug}` : ""
  }`;
  const LANE_STORAGE_KEY = `${STORAGE_KEY}_lane`;

  const [loanProgram, setLoanProgram] = useState<LoanProgram>(props.initialProgram ?? "FHA");
  /** The lane locks on the first borrower answer, not on session creation. */
  const [laneLocked, setLaneLocked] = useState(false);
  const [open, setOpen] = useState(variant !== "fab");

  const [sessionIdState, setSessionIdState] = useState<string | null>(() =>
    typeof window === "undefined" ? null : null,
  );
  const sessionIdRef = useRef<string | null>(null);
  /** Ticks read the lane from a ref so a resumed session never posts a stale program. */
  const loanProgramRef = useRef<LoanProgram>(props.initialProgram ?? "FHA");

  const [lang, setLang] = useState<Lang>(props.lang ?? "en");
  const langRef = useRef<Lang>(props.lang ?? "en");
  /** Every line on screen goes through here; Spanish lives in src/lib/intake-es.ts. */
  const t = (text: string) => intakeText(text, lang);

  const hasHydratedFsRef = useRef(false);
  const embedBootedRef = useRef(false);

  const [anonIdState, setAnonIdState] = useState<string | null>(null);
  const viewedTrackedRef = useRef(false);
  const startedTrackedRef = useRef(false);
  const completedTrackedRef = useRef(false);

  const [msgs, setMsgs] = useState<Bubble[]>([]);
  const [pct, setPct] = useState(8);
  const [counts, setCounts] = useState({ done: 0, total: 1 });
  const [phase, setPhase] = useState<IntakeTickResponse["phase"]>("collecting");
  const [step, setStep] = useState<AssistantStep | null>(null);
  const [crm, setCrm] = useState<IntakeTickResponse["crmArtifacts"]>();
  const [slots, setSlots] = useState<NonNullable<IntakeTickResponse["slotPreview"]>>([]);
  const [draft, setDraft] = useState("");
  const [booked, setBooked] = useState<BookedAppointment | null>(null);
  const [busy, setBusy] = useState(false);
  const [lastError, setLastError] = useState<string | null>(null);

  const scrollerRef = useRef<HTMLDivElement>(null);
  const rootRef = useRef<HTMLDivElement>(null);

  const surfaceOpen = variant === "embed" || open;
  const trackingId = sessionIdState ?? anonIdState ?? "";
  const { trackStage, trackCtaClick } = useStageTracking(trackingId);

  useEffect(() => {
    if (hasHydratedFsRef.current) return;
    hasHydratedFsRef.current = true;
    const chosen = props.lang ? undefined : savedLang();
    if (chosen === "es") {
      langRef.current = chosen;
      // eslint-disable-next-line react-hooks/set-state-in-effect -- one-time post-mount hydration from localStorage; the initial render must match SSR output.
      setLang(chosen);
    }
    try {
      const stored = window.localStorage.getItem(STORAGE_KEY);
      if (stored) {
        sessionIdRef.current = stored;
        setSessionIdState(stored);

        const storedLane = coerceLoanProgram(window.localStorage.getItem(LANE_STORAGE_KEY));
        if (storedLane) {
          loanProgramRef.current = storedLane;
          setLoanProgram(storedLane);
        }
      }
    } catch {
      /** noop */
    }
    setAnonIdState(resolveAnonId());
  }, [STORAGE_KEY, LANE_STORAGE_KEY, props.lang]);

  /** Pre-lead funnel stage: fires once the borrower actually sees the intake surface. */
  useEffect(() => {
    if (!surfaceOpen || !trackingId || viewedTrackedRef.current) return;
    viewedTrackedRef.current = true;
    void trackStage("viewed_borrower_page");
  }, [surfaceOpen, trackingId, trackStage]);

  useEffect(() => {
    const el = scrollerRef.current;
    if (!el) return;

    queueMicrotask(() => {
      el.scrollTop = el.scrollHeight;
    });
  }, [msgs, open, phase, busy, variant, lastError]);

  const pushAssistant = useCallback((t: string) => {
    const b = t.trim();
    if (!b) return;

    setMsgs((prev) => [...prev, { id: makeId("as"), role: "assistant", body: b }]);
  }, []);

  const pushUser = useCallback((t: string) => {
    const b = t.trim();
    if (!b) return;

    setMsgs((prev) => [...prev, { id: makeId("us"), role: "user", body: b }]);
  }, []);

  const pushSys = useCallback((t: string) => {
    const b = t.trim();
    if (!b) return;

    setMsgs((prev) => [...prev, { id: makeId("sy"), role: "system", body: b }]);
  }, []);

  const rememberSession = useCallback((id: string, program: LoanProgram) => {
    sessionIdRef.current = id;
    setSessionIdState(id);
    loanProgramRef.current = program;
    setLoanProgram(program);
    try {
      window.localStorage.setItem(STORAGE_KEY, id);
      window.localStorage.setItem(LANE_STORAGE_KEY, program);
    } catch {
      /** noop */
    }
  }, [STORAGE_KEY, LANE_STORAGE_KEY]);

  const purgeSession = useCallback(() => {
    sessionIdRef.current = null;
    setSessionIdState(null);
    try {
      window.localStorage.removeItem(STORAGE_KEY);
      window.localStorage.removeItem(LANE_STORAGE_KEY);
    } catch {
      /** noop */
    }
  }, [STORAGE_KEY, LANE_STORAGE_KEY]);

  async function hydrateSlots(preview?: IntakeTickResponse["slotPreview"], officerId?: string | null) {
    if (preview?.length) {
      setSlots(preview.slice(0, 3));
    }
    if (!officerId) {
      setSlots([]);
      return;
    }
    try {
      const res = await fetch(`/api/calendar/slots?loId=${encodeURIComponent(officerId)}`);
      if (!res.ok) {
        throw new Error(`Calendar slots request failed with HTTP ${res.status}.`);
      }
      const payload = (await res.json()) as { slots?: NonNullable<IntakeTickResponse["slotPreview"]> };

      setSlots((payload.slots ?? []).slice(0, 3));
    } catch (error) {
      console.error("[loanpilot-assistant] Could not load consultation slots.", error);
      setSlots([]);
      pushSys(t("Consultation times are unavailable right now — try again in a moment."));
    }
  }

  async function applySnapshot(snapshot: IntakeTickResponse, opts?: { silent?: boolean }) {
    if (!opts?.silent) {
      setLastError(snapshot.ok ? null : snapshot.error ?? t("The intake tick could not complete."));
    }
    rememberSession(snapshot.sessionId, snapshot.loanProgram);

    const denominator = Math.max(1, snapshot.progress.totalApplicable);
    const numerator = snapshot.progress.completed;
    const derivedPct =
      snapshot.progress.totalApplicable === 0
        ? snapshot.progress.pct
        : Math.max(6, Math.min(100, Math.round((numerator / denominator) * 100)));

    setPct(derivedPct);
    setCounts({ done: numerator, total: snapshot.progress.totalApplicable || denominator });
    setPhase(snapshot.phase);

    if (numerator > 0 || snapshot.phase !== "collecting") {
      setLaneLocked(true);
    }

    if (snapshot.phase === "crm_synced") {
      setStep(null);
      setCrm(snapshot.crmArtifacts);
      await hydrateSlots(snapshot.slotPreview, snapshot.crmArtifacts?.assignedOfficer?.id);
      setBooked(null);
      if (snapshot.ok && !completedTrackedRef.current) {
        completedTrackedRef.current = true;
        void trackStage("completed_signup");
        // GA4 key event: a borrower finished the intake (lead created and routed).
        track("generate_lead", { method: "borrower_intake", source: funnel, zip: prefillZip, brand });
      }
    } else {
      setSlots([]);
      setCrm(undefined);
      setStep(snapshot.activeStep ?? null);
    }

    if (!opts?.silent) {
      if (snapshot.ok && snapshot.assistantMessage.trim()) {
        pushAssistant(snapshot.assistantMessage);
      }
      if (!snapshot.ok && snapshot.error) {
        pushSys(snapshot.error);
      }
    }
  }

  async function postTick(
    payload?: IncomingPayload,
    opts?: { silent?: boolean; programOverride?: LoanProgram },
  ) {
    if (payload && !startedTrackedRef.current) {
      startedTrackedRef.current = true;
      void trackStage("started_signup");
    }
    setBusy(true);
    if (!opts?.silent) setLastError(null);
    try {
      const sessionId = sessionIdRef.current ?? undefined;
      const { response, data } = await postJson<IntakeTickResponse>("/api/intake/tick", {
        sessionId,
        loanProgram: opts?.programOverride ?? loanProgramRef.current,
        funnelSource: funnel,
        language: langRef.current,
        // Only a new session reads page context; the server re-validates both values.
        prefill: !sessionId && (prefillZip || officerSlug) ? { zip: prefillZip, officerSlug } : undefined,
        incoming: payload,
      });

      if (!response.ok || !data) {
        throw new Error("Intake service unavailable.");
      }

      await applySnapshot(data, opts);
      return data;
    } catch (error) {
      const message =
        brand === "ypn"
          ? t("Connection glitch — retry when you’re back online.")
          : t("We couldn't reach the server. Please check your connection and try again.");
      if (!opts?.silent) {
        setLastError(error instanceof Error && error.message && lang === "en" ? `${message} ${error.message}` : message);
        pushSys(message);
      }
      return null;
    } finally {
      setBusy(false);
    }
  }

  async function bootConversation() {
    if (msgs.length > 0) return;
    await postTick();
  }

  useEffect(() => {
    if (variant !== "embed") return;
    if (embedBootedRef.current) return;
    embedBootedRef.current = true;
    void (async () => {
      await postTick();
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [variant]);

  useEffect(() => {
    if (variant !== "embed") return;
    const el = rootRef.current;
    if (!el || typeof window === "undefined") return;
    if (window.parent === window) return;

    const notify = () => {
      const h = Math.ceil(el.getBoundingClientRect().height);
      window.parent.postMessage({ type: "ypn-intake-height", height: h }, "*");
    };

    notify();
    const ro = new ResizeObserver(notify);
    ro.observe(el);
    return () => ro.disconnect();
  }, [variant, surfaceOpen, msgs.length, phase, open, booked, slots.length]);

  function handleOpen() {
    setOpen(true);
    void trackCtaClick("start_intake");
    void bootConversation();
  }

  function clearConversation() {
    purgeSession();
    setMsgs([]);
    setDraft("");
    setBooked(null);
    setPhase("collecting");
    setStep(null);
    setCrm(undefined);
    setSlots([]);
    setLastError(null);
    setLaneLocked(false);
    setContactDraft({ name: "", phone: "", email: "" });
    setContactConsent(false);
  }

  function handleReset() {
    clearConversation();
    void postTick();
  }

  /** Asks the current question again in the other language; answers already given are kept. */
  function handleLang(next: Lang) {
    if (next === lang || busy) return;
    langRef.current = next;
    setLang(next);
    setLastError(null);
    if (!msgs.some((bubble) => bubble.role === "user")) setMsgs([]);
    if (phase === "collecting") void postTick();
  }

  /** Switching lanes before the first answer restarts intake on the new program. */
  function handleLoanProgram(next: LoanProgram) {
    if (next === loanProgram || laneLocked || busy) return;
    loanProgramRef.current = next;
    setLoanProgram(next);
    clearConversation();
    void postTick(undefined, { programOverride: next });
  }

  async function submitAnswer(field: AssistantStep, raw: string, label?: string) {
    setLaneLocked(true);
    pushUser(label ?? raw);
    await postTick({ field: field.field, rawValue: raw });
    setDraft("");
  }

  // Contact info (name, phone, email) collapses into a single visual step:
  // the backend still ticks one field at a time, but we chain all three
  // silently and only surface one combined user bubble + the final reply.
  const CONTACT_GROUP_FIELDS = ["name", "phone", "email"] as const;
  const isContactGroupField = Boolean(step && (CONTACT_GROUP_FIELDS as readonly string[]).includes(step.field));
  const [contactDraft, setContactDraft] = useState({ name: "", phone: "", email: "" });
  const [contactGroupError, setContactGroupError] = useState<string | null>(null);
  const [contactGroupBusy, setContactGroupBusy] = useState(false);
  const [contactConsent, setContactConsent] = useState(false);

  async function submitContactGroup() {
    const name = contactDraft.name.trim();
    const phone = contactDraft.phone.trim();
    const email = contactDraft.email.trim();

    if (!name || !phone || !email) {
      setContactGroupError(t("Fill in name, phone, and email to continue."));
      return;
    }
    if (!contactConsent) {
      setContactGroupError(t("Please confirm you agree to be contacted."));
      return;
    }

    setContactGroupError(null);
    setContactGroupBusy(true);
    pushUser(`${name} · ${phone} · ${email}`);

    const nameRes = await postTick({ field: "name", rawValue: name }, { silent: true });
    if (!nameRes?.ok) {
      setContactGroupError(nameRes?.error ?? t("Couldn't save your name — try again."));
      setContactGroupBusy(false);
      return;
    }

    const phoneRes = await postTick({ field: "phone", rawValue: phone }, { silent: true });
    if (!phoneRes?.ok) {
      setContactGroupError(phoneRes?.error ?? t("Couldn't save your phone — check the format."));
      setContactGroupBusy(false);
      return;
    }

    const emailRes = await postTick({ field: "email", rawValue: email }, { silent: true });
    if (!emailRes?.ok) {
      setContactGroupError(emailRes?.error ?? t("Couldn't save your email — check the format."));
      setContactGroupBusy(false);
      return;
    }

    if (emailRes.assistantMessage.trim()) pushAssistant(emailRes.assistantMessage);
    setContactDraft({ name: "", phone: "", email: "" });
    setContactGroupBusy(false);
  }

  async function handleBook(startIso: string, loId: string) {
    if (!crm?.borrowerLeadId || !crm?.assignedOfficer?.id) {
      pushSys(t("Please finish the questions above before booking a call."));
      return;
    }

    setBusy(true);
    try {
      const { data: body } = await postJson<{
        ok?: boolean;
        error?: string;
        appointment?: BookedAppointment;
      }>("/api/calendar/book", {
        borrowerLeadId: crm.borrowerLeadId,
        loId,
        startIso,
        notes: "AI intake booking",
      });

      if (!body?.ok) {
        pushSys(t("That time was just taken or is no longer open. Please pick another time."));
        return;
      }

      const appt: BookedAppointment | null = body.appointment ?? null;
      if (appt?.start && appt.end) {
        const officer = crm.assignedOfficer.name;
        const spanish = lang === "es";
        const event = {
          title: spanish ? `Llamada sobre hipoteca con ${officer}` : `Mortgage call with ${officer}`,
          startIso: appt.start,
          endIso: appt.end,
          details: appt.callPhone
            ? spanish
              ? `${officer} le llamará al ${appt.callPhone}.`
              : `${officer} will call you at ${appt.callPhone}.`
            : appt.meetingUrl
              ? `${spanish ? "Entrar" : "Join"}: ${appt.meetingUrl}`
              : undefined,
          location: appt.callPhone ? (spanish ? `Llamada al ${appt.callPhone}` : `Phone call to ${appt.callPhone}`) : appt.meetingUrl,
        };
        appt.googleUrl = googleCalendarUrl(event);
        appt.outlookUrl = outlookCalendarUrl(event);
      }
      setBooked(appt);
      const when = body.appointment?.start ? slotPretty(body.appointment.start, lang) : null;
      const name = crm.assignedOfficer.name;
      pushAssistant(
        lang === "es"
          ? when
            ? `Su cita es el ${when}. ${name} le llamará a esa hora. Le enviaremos una confirmación por correo electrónico (en inglés).`
            : `Su cita está programada. ${name} le contactará. Le enviaremos una confirmación por correo electrónico (en inglés).`
          : when
            ? `You're booked for ${when}. ${name} will call you then, and a confirmation is on its way.`
            : `You're booked. ${name} will reach out, and a confirmation is on its way.`,
      );
    } catch (error) {
      console.error("[loanpilot-assistant] Booking request failed.", error);
      pushSys(t("We couldn't book that time just now. Please try again in a moment."));
    } finally {
      setBusy(false);
    }
  }

  // Amounts are intentionally rendered as text so borrowers can enter natural
  // values such as "$500,000" or "500k"; coercion normalizes them server-side.
  const inputKind =
    step?.kind === "email" ? "email" : step?.kind === "tel" ? "tel" : "text";

  const shellPanel =
    variant === "fab"
      ? "shadow-2xl md:h-[min(820px,calc(100vh-48px))] md:rounded-[28px] md:shadow-cyan-200/70 md:border-white md:bg-white"
      : "min-h-[min(720px,94vh)] w-full rounded-none border shadow-xl md:h-[min(820px,calc(100vh-32px))] md:rounded-[28px]";

  const ambientSurface =
    brand === "ypn"
      ? "border-[#09152a]/10 bg-[#fcfcfb] md:border md:bg-[#fdfcf7]"
      : "border-white bg-[#f6fbff] md:bg-white md:border";

  const markBubble =
    brand === "ypn"
      ? "bg-gradient-to-br from-[#c8a84b] to-[#a88935] text-[#09152a] shadow-md shadow-yellow-950/15"
      : "bg-gradient-to-br from-cyan-500 via-sky-500 to-teal-600 text-white shadow-lg shadow-cyan-500/35";

  const progressFillTone =
    brand === "ypn"
      ? "bg-gradient-to-r from-[#09152a] to-[#17335f]"
      : "bg-gradient-to-r from-cyan-500 to-teal-500";

  const labelTone =
    brand === "ypn"
      ? "text-xs font-semibold uppercase tracking-[0.16em] text-[#09152a]/60"
      : "text-xs font-semibold uppercase tracking-[0.16em] text-slate-500";

  const sendGradient =
    brand === "ypn"
      ? "bg-gradient-to-r from-[#09152a] to-[#1c3a66] text-white shadow-xl shadow-black/35"
      : "bg-gradient-to-r from-cyan-500 to-teal-600 text-white shadow-lg shadow-cyan-500/40";

  const chipHover = brand === "ypn" ? "hover:border-[#c8a84b]" : "hover:border-cyan-400";

  const chipSlot = brand === "ypn" ? "border-[#c8a84b]/55 hover:border-[#c8a84b]" : "border-cyan-200 hover:border-cyan-400";

  const ringFocus =
    brand === "ypn"
      ? "border-slate-200 outline-none ring-[#f3e9c9] focus:ring-2"
      : "border-slate-200 outline-none ring-cyan-200 focus:ring";

  const fabGradient =
    brand === "ypn"
      ? "bg-gradient-to-r from-[#09152a] to-[#1c3a66] shadow-black/40"
      : "bg-gradient-to-r from-cyan-500 to-teal-600 shadow-cyan-500/40";

  const brandMark = brand === "ypn" ? "YPN" : "LP";
  const brandLine = brand === "ypn" ? "YPN AI" : "LoanPilot AI";
  const titleLine = brand === "ypn" ? t("Borrower intake") : t("Mortgage intake assistant");
  const progressNote =
    phase === "crm_synced"
      ? brand === "ypn"
        ? t("All set — your loan officer will follow up")
        : t("Your loan officer will follow up")
      : t("Quick conversational intake");

  const closedFooter = t("Thanks! Your loan officer will follow up by phone or email.");

  return (
    <div ref={rootRef} lang={lang} className="relative">
      {variant === "fab" && !surfaceOpen ? (
        <button
          type="button"
          onClick={handleOpen}
          className={`fixed bottom-24 right-4 z-40 flex items-center gap-3 rounded-full px-6 py-3 text-sm font-semibold text-white shadow-2xl transition duration-200 hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-200 md:bottom-6 md:right-8 ${fabGradient}`}
        >
          <span className="text-lg" aria-hidden>
            {brand === "ypn" ? "✦" : "⚡️"}
          </span>
          {brand === "ypn" ? "Start intake" : "AI intake concierge"}
        </button>
      ) : null}

      {surfaceOpen ? (
        variant === "fab" ? (
          <div className="fixed inset-0 z-50 md:inset-auto md:bottom-6 md:right-6 md:flex md:justify-end">
            <button
              type="button"
              aria-label="Backdrop"
              className="absolute inset-0 bg-black/45 backdrop-blur-sm md:bg-transparent md:backdrop-blur-none"
              onClick={() => setOpen(false)}
            />

            <section
              className={`relative flex h-[100dvh] w-full max-w-lg flex-col overflow-hidden md:border ${shellPanel} ${ambientSurface}`}
            >
              <InnerChrome
                brandMark={brandMark}
                brandLine={brandLine}
                titleLine={titleLine}
                funnel={funnel}
                variant={variant}
                busy={busy}
                lastError={lastError}
                counts={counts}
                pct={pct}
                phase={phase}
                progressFillTone={progressFillTone}
                labelTone={labelTone}
                progressNote={progressNote}
                loanProgram={loanProgram}
                laneLocked={laneLocked}
                onLoanProgram={handleLoanProgram}
                lang={lang}
                onLang={handleLang}
                onClose={() => setOpen(false)}
                onReset={handleReset}
                onRetry={() => void postTick()}
                markBubble={markBubble}
                scrollerRef={scrollerRef}
                msgs={msgs}
                slots={slots}
                booked={booked}
                handleBook={handleBook}
                step={step}
                phaseForChips={phase}
                chipSlot={chipSlot}
                chipHover={chipHover}
                busyFlag={busy}
                submitAnswer={submitAnswer}
                inputKind={inputKind}
                draft={draft}
                setDraft={setDraft}
                ringFocus={ringFocus}
                sendGradient={sendGradient}
                closedFooter={closedFooter}
                isContactGroupField={isContactGroupField}
                contactDraft={contactDraft}
                setContactDraft={setContactDraft}
                contactConsent={contactConsent}
                setContactConsent={setContactConsent}
                contactGroupError={contactGroupError}
                contactGroupBusy={contactGroupBusy}
                submitContactGroup={() => void submitContactGroup()}
              />
            </section>
          </div>
        ) : (
          <section className={`relative mx-auto flex w-full max-w-lg flex-col overflow-hidden border md:border ${shellPanel} ${ambientSurface}`}>
            <InnerChrome
              brandMark={brandMark}
              brandLine={brandLine}
              titleLine={titleLine}
              funnel={funnel}
              variant={variant}
              busy={busy}
              lastError={lastError}
              counts={counts}
              pct={pct}
              phase={phase}
              progressFillTone={progressFillTone}
              labelTone={labelTone}
              progressNote={progressNote}
              loanProgram={loanProgram}
              laneLocked={laneLocked}
              onLoanProgram={handleLoanProgram}
              lang={lang}
              onLang={handleLang}
              onClose={() => setOpen(false)}
              onReset={handleReset}
              onRetry={() => void postTick()}
              markBubble={markBubble}
              scrollerRef={scrollerRef}
              msgs={msgs}
              slots={slots}
              booked={booked}
              handleBook={handleBook}
              step={step}
              phaseForChips={phase}
              chipSlot={chipSlot}
              chipHover={chipHover}
              busyFlag={busy}
              submitAnswer={submitAnswer}
              inputKind={inputKind}
              draft={draft}
              setDraft={setDraft}
              ringFocus={ringFocus}
              sendGradient={sendGradient}
              closedFooter={closedFooter}
              isContactGroupField={isContactGroupField}
              contactDraft={contactDraft}
              setContactDraft={setContactDraft}
              contactConsent={contactConsent}
              setContactConsent={setContactConsent}
              contactGroupError={contactGroupError}
              contactGroupBusy={contactGroupBusy}
              submitContactGroup={() => void submitContactGroup()}
            />
          </section>
        )
      ) : null}
    </div>
  );
}

function InnerChrome(props: {
  brandMark: string;
  brandLine: string;
  titleLine: string;
  funnel: string;
  variant: IntakeVariant;
  busy: boolean;
  lastError: string | null;
  counts: { done: number; total: number };
  pct: number;
  phase: IntakeTickResponse["phase"];
  progressFillTone: string;
  labelTone: string;
  progressNote: string;
  loanProgram: LoanProgram;
  laneLocked: boolean;
  onLoanProgram: (p: LoanProgram) => void;
  lang: Lang;
  onLang: (lang: Lang) => void;
  onClose: () => void;
  onReset: () => void;
  onRetry: () => void;
  markBubble: string;
  scrollerRef: RefObject<HTMLDivElement | null>;
  msgs: Bubble[];
  slots: NonNullable<IntakeTickResponse["slotPreview"]>;
  booked: BookedAppointment | null;
  handleBook: (startIso: string, loId: string) => Promise<void>;
  step: AssistantStep | null;
  phaseForChips: IntakeTickResponse["phase"];
  chipSlot: string;
  chipHover: string;
  busyFlag: boolean;
  submitAnswer: (field: AssistantStep, raw: string, label?: string) => Promise<void>;
  inputKind: string;
  draft: string;
  setDraft: (v: string) => void;
  ringFocus: string;
  sendGradient: string;
  closedFooter: string;
  isContactGroupField: boolean;
  contactDraft: { name: string; phone: string; email: string };
  setContactDraft: (updater: (d: { name: string; phone: string; email: string }) => { name: string; phone: string; email: string }) => void;
  contactConsent: boolean;
  setContactConsent: (value: boolean) => void;
  contactGroupError: string | null;
  contactGroupBusy: boolean;
  submitContactGroup: () => void;
}) {
  const {
    brandMark,
    brandLine,
    titleLine,
    funnel,
    variant,
    busy,
    lastError,
    counts,
    pct,
    phase,
    progressFillTone,
    labelTone,
    progressNote,
    loanProgram,
    laneLocked,
    onLoanProgram,
    lang,
    onLang,
    onClose,
    onReset,
    onRetry,
    markBubble,
    scrollerRef,
    msgs,
    slots,
    booked,
    handleBook,
    step,
    phaseForChips,
    chipSlot,
    chipHover,
    busyFlag,
    submitAnswer,
    inputKind,
    draft,
    setDraft,
    ringFocus,
    sendGradient,
    closedFooter,
    isContactGroupField,
    contactDraft,
    setContactDraft,
    contactConsent,
    setContactConsent,
    contactGroupError,
    contactGroupBusy,
    submitContactGroup,
  } = props;
  const t = (text: string) => intakeText(text, lang);
  const place = funnelSourceLabel(funnel, lang);

  return (
    <>
      <header className="border-b border-slate-100 px-5 pb-4 pt-4">
        <div className="flex items-start gap-4">
          <div className={`flex h-12 w-12 items-center justify-center rounded-2xl text-sm font-bold ${markBubble}`}>
            {brandMark}
          </div>

          <div className="flex-1 space-y-1">
            <p className={labelTone}>{brandLine}</p>
            <h2 className="text-xl font-semibold text-slate-950">{titleLine}</h2>
            {/* The funnel source is an internal tag: show a place name when it has one, otherwise nothing. */}
            {place ? <p className="text-sm text-slate-600">{place}</p> : null}
          </div>

          <div className="flex flex-col items-end gap-2 text-xs text-slate-500">
            <LanguageToggle lang={lang} onChange={onLang} disabled={busy} />
            {variant === "fab" ? (
              <button
                type="button"
                className="rounded-full px-3 py-1 transition hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-300"
                onClick={onClose}
              >
                {t("Close")}
              </button>
            ) : null}
            <button
              type="button"
              className="rounded-full px-3 py-1 transition hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-300 disabled:opacity-50"
              onClick={onReset}
              disabled={busy}
            >
              {t("Reset")}
            </button>
          </div>
        </div>

        <div className="mt-4 space-y-1">
          <div className={`flex items-center justify-between ${labelTone}`}>
            <span>{t("Progress")}</span>
            <span>
              {counts.done}/{counts.total} · {pct}%
            </span>
          </div>
          <div className="h-2 rounded-full bg-slate-100">
            <div
              className={`h-2 rounded-full transition-all duration-300 ${progressFillTone}`}
              style={{ width: `${Math.max(6, Math.min(100, pct))}%` }}
            />
          </div>
          <p className="text-xs text-slate-500">{progressNote}</p>
        </div>

        <label className={`mt-4 block ${labelTone}`}>
          {t("Loan type")}
          <select
            className="mt-1 w-full rounded-2xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 shadow-inner disabled:opacity-55"
            value={loanProgram}
            disabled={laneLocked || busy}
            onChange={(evt) => onLoanProgram(evt.target.value as LoanProgram)}
          >
            {PROGRAM_LIST.map((p) => (
              <option key={p} value={p}>
                {p}
              </option>
            ))}
          </select>
        </label>
        <p className="mt-2 text-xs text-slate-500">{t("You can change this until you start answering.")}</p>
      </header>

      <div ref={scrollerRef} className="flex flex-1 flex-col gap-3 overflow-y-auto px-5 py-4">
        {msgs.length === 0 && !lastError && (busy || !step) ? <IntakeOpening greeting={t(greetingForProgram(loanProgram))} note={t("Getting your first question…")} /> : null}

        {lastError ? (
          <div className="rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-950">
            <p className="font-semibold">{t("The intake assistant paused.")}</p>
            <p className="mt-1 text-amber-900/80">{lastError}</p>
            <button
              type="button"
              className="mt-3 rounded-full bg-slate-950 px-4 py-2 text-xs font-semibold uppercase tracking-wide text-white transition hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300 disabled:translate-y-0 disabled:opacity-50"
              onClick={onRetry}
              disabled={busy}
            >
              {busy ? t("Retrying…") : t("Retry intake")}
            </button>
          </div>
        ) : null}

        {msgs.map((bubble) => (
          <article
            key={bubble.id}
            className={`max-w-[90%] rounded-2xl px-4 py-3 text-sm leading-relaxed whitespace-pre-wrap transition ${
              bubble.role === "assistant"
                ? "self-start bg-white text-slate-900 shadow-sm ring-1 ring-slate-200/80 rounded-bl-[6px]"
                : bubble.role === "user"
                  ? "self-end bg-slate-900 text-white shadow-md rounded-br-[6px]"
                  : "self-center text-center text-xs italic text-slate-500"
            }`}
          >
            {bubble.body}
          </article>
        ))}
      </div>

      <footer className="space-y-3 border-t border-slate-100 px-5 py-4">
        {phase === "crm_synced" ? (
          <div className="space-y-2">
            <p className={labelTone}>{t("Book a call")}</p>
            <div className="flex flex-wrap gap-2">
              {(slots ?? []).map((slot) => (
                <button
                  key={`${slot.loId}-${slot.start}`}
                  type="button"
                  disabled={busyFlag || Boolean(booked)}
                  onClick={() => void handleBook(slot.start, slot.loId)}
                  className={`min-h-[48px] rounded-full border bg-white px-3 py-2 text-xs font-semibold text-slate-900 shadow-xs transition hover:-translate-y-0.5 disabled:translate-y-0 disabled:cursor-not-allowed disabled:opacity-40 ${chipSlot}`}
                >
                  {slotPretty(slot.start, lang)}
                </button>
              ))}
            </div>
            {booked ? (
              <div className="space-y-1 text-xs text-emerald-700">
                <p>{t("Your call is booked. Check your email for the confirmation.")}</p>
                {booked.callPhone ? (
                  <p>{lang === "es" ? `Le llamaremos al ${booked.callPhone}. No necesita ninguna aplicación ni enlace.` : `We’ll call you at ${booked.callPhone}. No app or link needed.`}</p>
                ) : null}
                {booked.googleUrl ? (
                  <p className="flex flex-wrap gap-x-3">
                    <a className="font-semibold underline underline-offset-2" href={booked.googleUrl} target="_blank" rel="noreferrer">
                      {t("Add to Google Calendar")}
                    </a>
                    {booked.outlookUrl ? (
                      <a className="font-semibold underline underline-offset-2" href={booked.outlookUrl} target="_blank" rel="noreferrer">
                        {t("Add to Outlook")}
                      </a>
                    ) : null}
                  </p>
                ) : null}
                {booked.meetingUrl || booked.externalBookingUrl ? (
                  <a
                    className="font-semibold underline underline-offset-2"
                    href={booked.meetingUrl ?? booked.externalBookingUrl}
                    target="_blank"
                    rel="noreferrer"
                  >
                    {booked.meetingUrl ? t("Open meeting link") : t("Continue in calendar")}
                  </a>
                ) : null}
              </div>
            ) : null}
          </div>
        ) : null}

        {step?.chips && step.kind !== "number" && !isContactGroupField ? (
          <div className="flex flex-wrap gap-2">
            {step.chips.map((chip) => (
              <button
                key={chip.value}
                type="button"
                disabled={busyFlag || phaseForChips === "crm_synced"}
                className={`min-h-[48px] rounded-full border border-slate-200 bg-white px-3 py-2 text-[13px] text-slate-900 shadow-xs transition hover:-translate-y-0.5 disabled:translate-y-0 disabled:opacity-40 ${chipHover}`}
                onClick={() => step && submitAnswer(step, chip.value, chip.label)}
              >
                {chip.label}
              </button>
            ))}
          </div>
        ) : null}

        {phase === "collecting" && isContactGroupField ? (
          <div className="space-y-2">
            <div className="grid gap-2 sm:grid-cols-3">
              <input
                disabled={busyFlag || contactGroupBusy}
                value={contactDraft.name}
                onChange={(evt) => setContactDraft((d) => ({ ...d, name: evt.target.value }))}
                type="text"
                autoComplete="name"
                aria-label={t("Full name")}
                className={`min-h-[48px] rounded-2xl border bg-white/90 px-3 py-2 text-sm ${ringFocus}`}
                placeholder={t("Full name")}
              />
              <input
                disabled={busyFlag || contactGroupBusy}
                value={contactDraft.phone}
                onChange={(evt) => setContactDraft((d) => ({ ...d, phone: evt.target.value }))}
                type="tel"
                autoComplete="tel"
                aria-label={t("Phone")}
                className={`min-h-[48px] rounded-2xl border bg-white/90 px-3 py-2 text-sm ${ringFocus}`}
                placeholder="(555) 123-9876"
              />
              <input
                disabled={busyFlag || contactGroupBusy}
                value={contactDraft.email}
                onChange={(evt) => setContactDraft((d) => ({ ...d, email: evt.target.value }))}
                onKeyDown={(evt) => {
                  if (evt.key === "Enter" && !evt.shiftKey) {
                    evt.preventDefault();
                    void submitContactGroup();
                  }
                }}
                type="email"
                autoComplete="email"
                aria-label={t("Email")}
                className={`min-h-[48px] rounded-2xl border bg-white/90 px-3 py-2 text-sm ${ringFocus}`}
                placeholder={t("name@example.com")}
              />
            </div>
            <label className="flex items-start gap-2 text-xs leading-4 text-slate-600">
              <input
                type="checkbox"
                checked={contactConsent}
                onChange={(evt) => setContactConsent(evt.target.checked)}
                disabled={busyFlag || contactGroupBusy}
                required
                className="mt-0.5 accent-violet-600"
              />
              {t(
                "YPN USA and an assigned loan officer may contact me by email or phone about this request. Texts are asked about separately on the next step.",
              )}
            </label>
            {contactGroupError ? (
              <p className="text-xs font-medium text-amber-700">{contactGroupError}</p>
            ) : null}
            <button
              type="button"
              disabled={busyFlag || contactGroupBusy}
              onClick={() => void submitContactGroup()}
              className={`min-h-[48px] w-full rounded-2xl px-4 py-2 text-sm font-semibold transition hover:-translate-y-0.5 disabled:translate-y-0 disabled:opacity-35 ${sendGradient}`}
            >
              {contactGroupBusy ? t("Sending…") : t("Continue")}
            </button>
          </div>
        ) : null}

        {phase === "collecting" && !isContactGroupField ? (
          <div className="flex gap-2">
            <input
              disabled={busyFlag || !step}
              value={draft}
              onChange={(evt) => setDraft(evt.target.value)}
              onKeyDown={(evt) => {
                if (!step) return;
                if (evt.key === "Enter" && !evt.shiftKey) {
                  evt.preventDefault();
                  submitAnswer(step, draft);
                }
              }}
              type={inputKind}
              inputMode={step?.kind === "number" ? "decimal" : step?.kind === "zip" ? "numeric" : undefined}
              autoComplete={step?.kind === "zip" ? "postal-code" : undefined}
              maxLength={step?.kind === "zip" ? 10 : undefined}
              aria-label={step?.prompt ?? t("Your answer")}
              className={`min-h-[48px] flex-1 rounded-2xl border bg-white/90 px-3 py-2 text-sm ${ringFocus}`}
              placeholder={step?.placeholder ?? t("Answer the intake assistant")}
            />
            <button
              type="button"
              disabled={busyFlag || !step}
              onClick={() => step && submitAnswer(step, draft)}
              className={`min-h-[48px] rounded-2xl px-4 py-2 text-sm font-semibold transition hover:-translate-y-0.5 disabled:translate-y-0 disabled:opacity-35 ${sendGradient}`}
            >
              {busyFlag ? t("Sending…") : t("Send")}
            </button>
          </div>
        ) : null}

        {phase !== "collecting" ? (
          <p className="text-xs text-slate-500">{closedFooter}</p>
        ) : null}
        <p className="text-xs leading-4 text-slate-500">
          {t("Chats are answered by AI and saved so we can respond. Please don’t share sensitive personal or financial details.")}{" "}
          {lang === "es" ? "Algunos correos y documentos del préstamo pueden llegar en inglés. " : ""}
          <a href={marketingUrl("/privacy-policy")} target="_blank" rel="noopener noreferrer" className="underline">
            {t("Privacy Policy")}
          </a>
        </p>
      </footer>
    </>
  );
}

/**
 * Shown from the first paint until the first question arrives: the assistant's real greeting (the
 * same words the first reply opens with), so a borrower reads something useful straight away
 * instead of grey placeholder bars.
 */
function IntakeOpening({ greeting, note }: { greeting: string; note: string }) {
  return (
    <div className="space-y-3">
      <article className="max-w-[90%] self-start rounded-2xl rounded-bl-[6px] bg-white px-4 py-3 text-sm leading-relaxed text-slate-900 shadow-sm ring-1 ring-slate-200/80">
        {greeting}
      </article>
      <p role="status" className="flex items-center gap-2 px-1 text-xs text-slate-500">
        <span aria-hidden="true" className="h-2 w-2 animate-pulse rounded-full bg-slate-400 motion-reduce:animate-none" />
        {note}
      </p>
    </div>
  );
}

export function LoanPilotFloatingIntake(props: { funnelSource?: string }) {
  return <MortgageIntakeChat brand="loanpilot" variant="fab" funnelSource={props.funnelSource} />;
}

export function YpnEmbedIntake(props: { funnelSource?: string; prefillZip?: string; officerSlug?: string; initialProgram?: LoanProgram; lang?: Lang }) {
  return (
    <MortgageIntakeChat
      brand="ypn"
      variant="embed"
      funnelSource={props.funnelSource}
      prefillZip={props.prefillZip}
      officerSlug={props.officerSlug}
      initialProgram={props.initialProgram}
      lang={props.lang}
    />
  );
}
