import { trackerOfficerIds, type TrackerViewer } from "../borrower-tracker";
import { canContact, hasConsent } from "../consent";
import { readDb } from "../db";
import { leadContext } from "../lead-agent/context";
import { isNumberStopped } from "../sms-stops";
import type { DraftLoan } from "./draft-loan";
import { handoffCard } from "./handoff-card";
import { intakeState } from "./intake-state";
import { mismoLeadXml } from "./mismo";

export type LeadExportFormat = "json" | "mismo";

export interface LeadExportFile {
  body: string;
  contentType: string;
  filename: string;
}

/**
 * One lead as a file for the officer's own CRM or loan origination system. Null when the lead
 * isn't theirs, the same answer as for a lead that doesn't exist. `draft` holds what the officer typed
 * to make it a draft loan file; it goes into the MISMO file only and is not saved.
 */
export function exportLead(viewer: TrackerViewer, leadId: string, format: LeadExportFormat, now: Date = new Date(), draft?: DraftLoan): LeadExportFile | null {
  const db = readDb();
  const lead = db.borrowerLeads.find((item) => item.id === leadId);
  if (!lead || !trackerOfficerIds(viewer).has(lead.assignedLoId)) return null;
  const card = handoffCard(leadContext(db, lead), now);
  // No borrower name in the file name: it ends up in download lists and shared folders.
  const filename = `ypn-lead-${lead.id.replace(/[^a-z0-9_-]/gi, "")}`;

  const agreed = (channel: "email" | "sms" | "call" | "ai_voice") =>
    hasConsent(canContact({ db, borrowerLeadId: lead.id, channel, zip: lead.answers.zip, now }));
  // Only what is on record per channel, never the old single yes/no box. Check it again before each contact: it can change.
  const contactConsent = { email: agreed("email"), text: agreed("sms") && !isNumberStopped(db, lead.answers.phone), call: agreed("call"), automatedCall: agreed("ai_voice") };
  if (format === "mismo") return { body: mismoLeadXml(lead, card, contactConsent, now, draft), contentType: "application/xml; charset=utf-8", filename: `${filename}-mismo34.xml` };

  const { missing, ...said } = intakeState(lead.answers);
  const body = {
    schema: "ypn-lead-export/1",
    exportedAt: now.toISOString(),
    notice: "Lead information as stated by the borrower. Not a loan application, credit decision or commitment to lend.",
    lead: {
      id: lead.id,
      receivedAt: lead.createdAt,
      name: lead.answers.name,
      email: lead.answers.email,
      phone: lead.answers.phone,
      loanProgram: lead.answers.loanProgram,
      ...said,
      stillToAsk: missing,
    },
    readiness: { score: card.readiness, band: card.band, reasons: card.reasons },
    summary: card.summary,
    contactConsent,
  };
  return { body: `${JSON.stringify(body, null, 2)}\n`, contentType: "application/json; charset=utf-8", filename: `${filename}.json` };
}
