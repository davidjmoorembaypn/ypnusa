import { generateId } from "./id";
import type { BorrowerLeadRecord, ChatSessionRecord } from "./types";

/**
 * A Cerebro conversation with someone who is already a lead, by text or on a call we placed. It
 * starts out linked to that lead, and knows only what Cerebro needs to not ask twice.
 */
export function newLeadConversation(input: { lead: BorrowerLeadRecord; officer: { userId: string; slug: string }; source: string; now?: Date }): ChatSessionRecord {
  const { lead, officer } = input;
  const at = (input.now ?? new Date()).toISOString();
  const { name, phone, zip, purchaseRefiIntent: intent, contactConsent } = lead.answers;
  return {
    id: generateId("chat"),
    mode: "lead_qualification",
    createdAt: at,
    updatedAt: at,
    funnelSource: input.source,
    officerUserId: officer.userId,
    officerSlug: officer.slug,
    borrowerLeadId: lead.id,
    ...(lead.crmLeadId ? { crmLeadId: lead.crmLeadId } : {}),
    messages: [],
    capturedFields: {
      ...(name ? { name } : {}),
      ...(phone ? { phone } : {}),
      ...(zip ? { zip } : {}),
      ...(intent === "purchase" ? { leadType: "buyer" as const } : intent === "refinance" ? { leadType: "refinance" as const } : {}),
      ...(contactConsent === true ? { consent: true } : {}),
    },
    status: "qualified",
  };
}
