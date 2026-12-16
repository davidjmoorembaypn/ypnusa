import type { AppointmentRecord, BorrowerLeadRecord, CerebroQueuedActionRecord, ChatMessageRecord, ChatSessionRecord, CrmLeadRecord } from "../types";

/** Record builders for the lead-agent tests only. */
export const DAY_MS = 24 * 60 * 60 * 1000;
export const NOW = new Date("2026-12-16T18:00:00Z");
export const daysAgo = (days: number, from: Date = NOW) => new Date(from.getTime() - days * DAY_MS).toISOString();

const qualification = { programScores: {}, leadQuality: "strong" as const, urgency: "high" as const, recommendedNextStep: "Call", rationale: [] };

export function leadRecord(id: string, overrides: Partial<BorrowerLeadRecord> = {}, answers: Partial<BorrowerLeadRecord["answers"]> = {}): BorrowerLeadRecord {
  return {
    id,
    createdAt: daysAgo(2),
    assignedLoId: "lo_1",
    qualification,
    crmLeadId: `crm_${id}`,
    answers: { loanProgram: "CONVENTIONAL", name: "Sam Buyer", email: "sam@borrowermail.com", phone: "5595550100", contactConsent: true, timeline: "lt_30", ...answers },
    ...overrides,
  } as BorrowerLeadRecord;
}

export function crmRecord(leadId: string, overrides: Partial<CrmLeadRecord> = {}): CrmLeadRecord {
  return {
    id: `crm_${leadId}`,
    createdAt: daysAgo(2),
    borrowerLeadId: leadId,
    assignedLoId: "lo_1",
    status: "new_lead",
    notes: [],
    qualificationSnapshot: qualification,
    ...overrides,
  } as CrmLeadRecord;
}

export function message(role: ChatMessageRecord["role"], createdAt: string, extra: Partial<ChatMessageRecord> = {}): ChatMessageRecord {
  return { id: `m_${createdAt}_${role}`, role, content: "hi", createdAt, ...extra };
}

export function chatRecord(leadId: string, messages: ChatMessageRecord[]): ChatSessionRecord {
  return {
    id: `chat_${leadId}`,
    mode: "lead_qualification",
    createdAt: messages[0]?.createdAt ?? daysAgo(2),
    updatedAt: messages.at(-1)?.createdAt ?? daysAgo(2),
    borrowerLeadId: leadId,
    messages,
    capturedFields: {},
    status: "qualified",
  };
}

export function appointmentRecord(leadId: string, overrides: Partial<AppointmentRecord> = {}): AppointmentRecord {
  const start = new Date(NOW.getTime() + 2 * DAY_MS).toISOString();
  return { id: `appt_${leadId}`, borrowerLeadId: leadId, loId: "lo_1", start, end: start, createdAt: daysAgo(1), ...overrides };
}

export function actionRecord(leadId: string, overrides: Partial<CerebroQueuedActionRecord> = {}): CerebroQueuedActionRecord {
  return {
    id: `cba_${leadId}`,
    createdAt: daysAgo(1),
    updatedAt: daysAgo(1),
    loId: "lo_1",
    borrowerLeadId: leadId,
    kind: "nudge_draft",
    status: "awaiting_approval",
    channel: "email",
    body: "Hi",
    source: "follow_up_run",
    ...overrides,
  };
}
