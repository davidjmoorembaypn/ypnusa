import { appendAnalytics, persistSession, readDb } from "./db";
import { generateId } from "./id";
import { finalizeIntakeArtifacts, type BorrowerFinalizeSnapshot } from "./intake-pipeline";
import { mergeStructuredAnswer } from "./intake-coercion";
import { findNextStep, greetingForProgram, summarizeFlowProgress, type FlowStepDescriptor } from "./flows";
import { listAvailableSlots } from "./calendar";
import type { AssistantStep, BorrowerFinalizeClientSnapshot, IntakeTickRequest, IntakeTickResponse } from "./intake-contracts";
import type { BorrowerAnswers, IntakeSessionRecord, LoanProgram } from "./types";
import { coerceLoanProgram } from "./programs";
import { CONSENT_CHANNELS_ES } from "./i18n-consent-es";
import { intakeText } from "./intake-es";

const FALLBACK_PROGRAM: LoanProgram = "FHA";

function resolveFunnel(candidate?: string): string {
  const trimmed = candidate?.trim();
  return trimmed && trimmed.length > 0 ? trimmed : "loanpilot_ai_surface";
}

function toSerializable(step: FlowStepDescriptor, session?: Pick<IntakeSessionRecord, "prefillZip">): AssistantStep {
  // A page that opened the intake with ?zip= gets that ZIP code as a one-tap answer;
  // the borrower can still type a different one.
  const chips =
    step.kind === "zip" && session?.prefillZip
      ? [{ label: `Yes, ${session.prefillZip}`, value: session.prefillZip }]
      : step.chips;
  return {
    id: step.id,
    field: step.fieldPath,
    prompt: step.prompt,
    placeholder: step.placeholder,
    hint: step.hint,
    chips,
    kind: step.kind,
  };
}

export function hydrateAnswers(session: IntakeSessionRecord): BorrowerAnswers {
  const answers = session.answers ?? {};
  return {
    ...answers,
    loanProgram: session.loanProgram,
    funnelSource: session.funnelSource,
  };
}

/**
 * The message the borrower sees when the intake finishes. Plain and friendly only: lead scores,
 * routing, queued follow-ups and the officer's email are for the loan officer's dashboard and
 * alerts, never for the borrower's screen.
 */
export function borrowerRecap(snapshot: BorrowerFinalizeSnapshot): string {
  const officer = snapshot.assignedOfficer?.name?.trim();
  if (snapshot.alreadyCompleted) {
    return `You're all set. ${officer ?? "Your loan officer"} already has your details. If you'd like to talk, pick a time below to book a call.`;
  }
  return `Thank you, you're all set! ${officer ?? "A local loan officer"} will look over your details and reach out soon. Want to talk sooner? Pick a time below to book a call.`;
}

/** Only what the borrower's browser needs to book a call: no scores, no officer email, no automation details. */
export function toClientSnapshot(snapshot: BorrowerFinalizeSnapshot): BorrowerFinalizeClientSnapshot {
  return {
    alreadyCompleted: snapshot.alreadyCompleted,
    borrowerLeadId: snapshot.borrowerLeadId,
    crmLeadId: snapshot.crmLeadId,
    ...(snapshot.assignedOfficer
      ? { assignedOfficer: { id: snapshot.assignedOfficer.id, name: snapshot.assignedOfficer.name } }
      : {}),
  };
}

function slotPreview(officerId: string): Array<{ start: string; end: string; loId: string }> {
  return listAvailableSlots(officerId, 9).slice(0, 10);
}

type FinalOutcome = BorrowerFinalizeSnapshot | { ok: false; message: string };

function isSyncedSnapshot(snapshot: FinalOutcome): snapshot is BorrowerFinalizeSnapshot {
  return "borrowerLeadId" in snapshot;
}

/** The form's one entry point: runs the step, then puts every line the borrower sees in their language. */
export async function intakeTick(payload: IntakeTickRequest, from: { ipAddress?: string } = {}): Promise<IntakeTickResponse> {
  const response = await runTick(payload, from);
  if (payload.language !== "es") return response;
  const es = (text: string) => intakeText(text, "es");
  const step = response.activeStep;
  return {
    ...response,
    ...(response.error ? { error: es(response.error) } : {}),
    assistantMessage: es(response.assistantMessage),
    ...(step
      ? {
          activeStep: {
            ...step,
            prompt: es(step.prompt),
            ...(step.placeholder ? { placeholder: es(step.placeholder) } : {}),
            ...(step.hint ? { hint: es(step.hint) } : {}),
            ...(step.chips ? { chips: step.chips.map((chip) => ({ ...chip, label: es(chip.label) })) } : {}),
          },
        }
      : {}),
  };
}

async function runTick(payload: IntakeTickRequest, from: { ipAddress?: string }): Promise<IntakeTickResponse> {
  const emptyProgress = { pct: 0, completed: 0, totalApplicable: 0 };

  const program = coerceLoanProgram(payload.loanProgram);
  const baseFail = (
    message: string,
    extras?: Partial<Omit<IntakeTickResponse, "ok" | "error">>,
  ): IntakeTickResponse => ({
    ok: false,
    error: message,
    sessionId: extras?.sessionId ?? "",
    phase: extras?.phase ?? "collecting",
    progress: extras?.progress ?? emptyProgress,
    assistantMessage: extras?.assistantMessage ?? message,
    answers: extras?.answers ?? { loanProgram: extras?.loanProgram ?? FALLBACK_PROGRAM },
    loanProgram: extras?.loanProgram ?? FALLBACK_PROGRAM,
    activeStep: extras?.activeStep,
  });

  if (!program) {
    return baseFail("Please choose the type of home loan you're interested in.", {
      loanProgram: FALLBACK_PROGRAM,
      answers: { loanProgram: FALLBACK_PROGRAM },
    });
  }

  let session: IntakeSessionRecord | undefined;
  let isFreshSession = false;

  if (payload.sessionId) {
    session = readDb().sessions.find((item) => item.id === payload.sessionId);
    if (!session) {
      return baseFail("This chat timed out. Please refresh the page to start again.", {
        loanProgram: program,
        answers: { loanProgram: program },
      });
    }

    if (session.loanProgram !== program) {
      return baseFail("This chat is already set up for a different loan type. Please refresh the page to start a new one.", {
        sessionId: session.id,
        loanProgram: session.loanProgram,
        answers: hydrateAnswers(session),
        phase: session.status === "crm_synced" ? "crm_synced" : "collecting",
        progress: summarizeFlowProgress(session.loanProgram, hydrateAnswers(session)),
      });
    }
  } else {
    isFreshSession = true;
    session = {
      id: generateId("sess"),
      createdAt: new Date().toISOString(),
      funnelSource: resolveFunnel(payload.funnelSource),
      loanProgram: program,
      status: "collecting",
      answers: { loanProgram: program },
      ...(payload.prefill?.zip && /^\d{5}$/.test(payload.prefill.zip) ? { prefillZip: payload.prefill.zip } : {}),
      ...(payload.prefill?.officerSlug ? { officerSlug: payload.prefill.officerSlug } : {}),
    };
    persistSession(session);

    appendAnalytics({
      type: "intake_started",
      payload: { program, funnel: session.funnelSource },
    });
  }

  if (payload.language === "es") session.language = "es";
  else if (payload.language === "en") delete session.language;

  if (session.status === "crm_synced") {
    if (payload.incoming) {
      return baseFail("You're all set. Pick a time below to book a call with your loan officer.", {
        sessionId: session.id,
        phase: "crm_synced",
        loanProgram: session.loanProgram,
        answers: hydrateAnswers(session),
        progress: summarizeFlowProgress(session.loanProgram, hydrateAnswers(session)),
        assistantMessage: "You're all set. Pick a time below to book a call with your loan officer.",
      });
    }

    const snapshot = await finalizeIntakeArtifacts(session);
    if (!isSyncedSnapshot(snapshot)) {
      return baseFail(snapshot.message, {
        sessionId: session.id,
        phase: "crm_synced",
        loanProgram: session.loanProgram,
        answers: hydrateAnswers(session),
        progress: summarizeFlowProgress(session.loanProgram, hydrateAnswers(session)),
      });
    }

    return {
      ok: true,
      sessionId: session.id,
      phase: "crm_synced",
      progress: summarizeFlowProgress(session.loanProgram, hydrateAnswers(session)),
      assistantMessage: borrowerRecap(snapshot),
      answers: hydrateAnswers(session),
      loanProgram: session.loanProgram,
      activeStep: null,
      crmArtifacts: toClientSnapshot(snapshot),
      slotPreview: snapshot.assignedOfficer ? slotPreview(snapshot.assignedOfficer.id) : [],
    };
  }

  let workingAnswers = hydrateAnswers(session);

  if (payload.incoming) {
    const awaiting = findNextStep(session.loanProgram, workingAnswers);
    if (!awaiting || awaiting.fieldPath !== payload.incoming.field) {
      const active = awaiting;
      return baseFail("Something got out of order. Please refresh the page and try again.", {
        sessionId: session.id,
        loanProgram: session.loanProgram,
        answers: workingAnswers,
        progress: summarizeFlowProgress(session.loanProgram, workingAnswers),
        assistantMessage: "Please answer the latest question above.",
        activeStep: active ? toSerializable(active, session) : null,
      });
    }

    const merged = mergeStructuredAnswer(workingAnswers, awaiting, payload.incoming.rawValue);
    if (!merged.ok) {
      return baseFail(merged.error, {
        sessionId: session.id,
        loanProgram: session.loanProgram,
        answers: workingAnswers,
        progress: summarizeFlowProgress(session.loanProgram, workingAnswers),
        assistantMessage: merged.error,
        activeStep: toSerializable(awaiting, session),
      });
    }

    session.answers = {
      ...merged.answers,
      loanProgram: session.loanProgram,
    };
    if (awaiting.fieldPath === "contactConsent") {
      // Keep the exact question they answered and when, for the consent ledger. The question
      // names text and email, so those are the channels a "yes" covers. The Spanish question asks
      // about email and calls, never texts.
      session.consentCapture =
        merged.answers.contactConsent === true
          ? { source: "intake_form", textShown: intakeText(awaiting.prompt, session.language), at: new Date().toISOString(), channels: session.language === "es" ? [...CONSENT_CHANNELS_ES] : ["email", "sms"], ...(from.ipAddress ? { ipAddress: from.ipAddress } : {}) }
          : undefined;
    }
    persistSession(session);

    appendAnalytics({
      type: "intake_progress",
      payload: {
        sessionId: session.id,
        program: session.loanProgram,
        field: payload.incoming.field,
      },
    });
  }

  workingAnswers = hydrateAnswers(session);
  const nextPrompt = findNextStep(session.loanProgram, workingAnswers);

  if (!nextPrompt) {
    const finalized = await finalizeIntakeArtifacts(session);
    if (!isSyncedSnapshot(finalized)) {
      return baseFail(finalized.message, {
        sessionId: session.id,
        loanProgram: session.loanProgram,
        answers: workingAnswers,
        progress: summarizeFlowProgress(session.loanProgram, workingAnswers),
      });
    }

    const refreshedSession = readDb().sessions.find((entry) => entry.id === session.id);
    workingAnswers = refreshedSession ? hydrateAnswers(refreshedSession) : workingAnswers;

    return {
      ok: true,
      sessionId: session.id,
      phase: "crm_synced",
      progress: summarizeFlowProgress(session.loanProgram, workingAnswers),
      assistantMessage: borrowerRecap(finalized),
      answers: workingAnswers,
      loanProgram: session.loanProgram,
      activeStep: null,
      crmArtifacts: toClientSnapshot(finalized),
      slotPreview: finalized.assignedOfficer ? slotPreview(finalized.assignedOfficer.id) : [],
    };
  }

  let assistantBubble = "";

  if (isFreshSession && !payload.incoming) {
    assistantBubble = `${greetingForProgram(session.loanProgram)}\n\n${nextPrompt.prompt}`;
  } else {
    assistantBubble = nextPrompt.prompt;
  }

  return {
    ok: true,
    sessionId: session.id,
    phase: "collecting",
    progress: summarizeFlowProgress(session.loanProgram, workingAnswers),
    assistantMessage: assistantBubble,
    answers: workingAnswers,
    loanProgram: session.loanProgram,
    activeStep: toSerializable(nextPrompt, session),
  };
}
