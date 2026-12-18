import { loanStageOf, type LoanStage } from "../loan-stage";
import type { AppointmentRecord, BorrowerLeadRecord, CerebroQueuedActionRecord, ChatSessionRecord, CrmLeadRecord, DbShape } from "../types";

/** Everything the platform holds about one lead, gathered once so signals and scoring read the same records. */
export interface LeadContext {
  lead: BorrowerLeadRecord;
  crm?: CrmLeadRecord;
  chat?: ChatSessionRecord;
  /** Every appointment for the lead, cancelled ones included. */
  appointments: AppointmentRecord[];
  actions: CerebroQueuedActionRecord[];
  stage: LoanStage;
}

export type LeadContextSource = Pick<DbShape, "crmLeads" | "chatSessions" | "appointments" | "cerebroActions">;

export function leadContext(db: LeadContextSource, lead: BorrowerLeadRecord): LeadContext {
  const crm = db.crmLeads.find((item) => item.borrowerLeadId === lead.id);
  return {
    lead,
    crm,
    chat: db.chatSessions.find((item) => item.borrowerLeadId === lead.id),
    appointments: db.appointments.filter((item) => item.borrowerLeadId === lead.id),
    actions: db.cerebroActions.filter((item) => item.borrowerLeadId === lead.id),
    // A lead with no CRM record is a new lead, the same as everywhere else (loan-stage.ts).
    stage: loanStageOf(crm?.status),
  };
}

/** True when the lead has an appointment that is not cancelled. */
export function hasBookedCall(ctx: LeadContext): boolean {
  return ctx.appointments.some((item) => item.status !== "cancelled");
}
