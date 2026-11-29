import { generateId } from "./id";
import { normalizeZip } from "./territory";
import type { BorrowerLeadRecord, LoanOfficerRecord, ScheduledFollowUpRecord } from "./types";

/**
 * Emails a borrower gets while their loan is in contract (Application through Clear to close).
 *
 * The officer moving a loan to Application on /dashboard/borrowers queues two emails, once per
 * lead: a closing checklist that day, and a short "ready for your new home" list ten days later.
 * They go through the same journey sender as every other follow-up (src/lib/automation.ts), so
 * consent, opt-out, quiet hours, the officer's NMLS and license checks and the unsubscribe link
 * all apply unchanged. At send time each one is dropped if the loan has left contract (Closed or
 * Lost, or back to New lead/Contacted) or the officer turned in-contract emails off.
 *
 * The home list suggests small, inexpensive items only and says to wait on furniture and
 * appliances until after closing. It carries no shopping or affiliate links.
 *
 * Partner offer: an officer who turns it on (off by default) has one line about Home Deck
 * Handyman and Remodeling added to the home list, only for a borrower whose ZIP code that
 * business serves. The line says it is a partner offer, that the business shares an owner with
 * YPN USA, that the borrower may use any contractor, and that the officer is not paid for it.
 */

export const IN_CONTRACT_PLANS = ["in_contract_checklist_email", "in_contract_home_prep_email"] as const;
export type InContractPlan = (typeof IN_CONTRACT_PLANS)[number];

export function isInContractPlan(plan: string): plan is InContractPlan {
  return (IN_CONTRACT_PLANS as readonly string[]).includes(plan);
}

/** Days after the officer marks the application, per email. */
export const IN_CONTRACT_DELAY_DAYS: Record<InContractPlan, number> = {
  in_contract_checklist_email: 0,
  in_contract_home_prep_email: 10,
};

export const IN_CONTRACT_SUMMARY: Record<InContractPlan, string> = {
  in_contract_checklist_email: "Closing checklist: keep documents coming, no new credit, moving to-dos.",
  in_contract_home_prep_email: "Small new-home items to have on day one; big purchases wait until after closing.",
};

/** In-contract emails are on unless the officer turned them off. */
export function inContractEmailsOn(officer: Pick<LoanOfficerRecord, "inContractEmails"> | undefined): boolean {
  return officer?.inContractEmails !== false;
}

/** The partner line is off unless the officer turned it on. */
export function partnerOffersOn(officer: Pick<LoanOfficerRecord, "partnerOffers"> | undefined): boolean {
  return officer?.partnerOffers === true;
}

export const PARTNER = {
  name: "Home Deck Handyman and Remodeling",
  site: "https://ahandyremodel.com",
  areaLabel: "Fresno, Clovis, Sanger, Kingsburg and Dinuba",
} as const;

/** ZIP codes Home Deck Handyman and Remodeling serves: Fresno, Clovis, Sanger, Kingsburg and Dinuba. */
export const PARTNER_SERVICE_ZIPS: ReadonlySet<string> = new Set([
  // Fresno
  "93650", "93701", "93702", "93703", "93704", "93705", "93706", "93710", "93711", "93720", "93721",
  "93722", "93723", "93725", "93726", "93727", "93728", "93730", "93737",
  // Clovis
  "93611", "93612", "93619",
  // Sanger
  "93657",
  // Kingsburg
  "93631",
  // Dinuba
  "93618",
]);

export function inPartnerServiceArea(zip: string | undefined): boolean {
  return PARTNER_SERVICE_ZIPS.has(normalizeZip(zip));
}

export function inContractSubject(plan: InContractPlan, officerName: string): string {
  return plan === "in_contract_checklist_email"
    ? `Your checklist until closing, from ${officerName}`
    : `Getting ready for your new home`;
}

export function inContractBody(
  plan: InContractPlan,
  firstName: string,
  officerName: string,
  options: { partnerLine?: boolean } = {},
): string {
  if (plan === "in_contract_checklist_email") {
    return [
      `Hi ${firstName}, congratulations on getting your loan application started with ${officerName}. A few things keep your file moving smoothly until closing:`,
      "",
      "- Send documents as soon as they're asked for. Quick answers keep things on schedule.",
      "- Hold off on new credit: no new credit cards, car loans or store financing until after closing.",
      `- Keep your job and income steady, and check with ${officerName} before any change.`,
      "- Ask before moving large amounts of money between accounts.",
      "- Everyday purchases are fine. Save big ones, like furniture and appliances, for after closing.",
      "",
      "Getting ready to move:",
      "- Book movers or a truck, and start packing one room at a time.",
      "- Set up utilities and internet at the new address.",
      `- Line up homeowners insurance. ${officerName} will tell you when it's needed.`,
      "- Forward your mail and update your address.",
      "",
      "Questions? Just reply to this email.",
    ].join("\n");
  }
  const lines = [
    `Hi ${firstName}, while your loan moves toward closing, here are a few small things most new homeowners are glad to have on day one:`,
    "",
    "- A basic tool kit, tape measure and stud finder",
    "- Fresh batteries for smoke and carbon monoxide detectors",
    "- A kitchen fire extinguisher",
    "- Furnace and air conditioner filters in the right size",
    "- Light bulbs, extension cords and painter's tape",
    "- A plan to rekey or change the locks on move-in day",
    "",
    "Keep the bigger purchases, like furniture and appliances, for after closing.",
  ];
  if (options.partnerLine) {
    lines.push(
      "",
      `Partner offer: planning repairs or a remodel after you move in? ${PARTNER.name} serves the ${PARTNER.areaLabel} area: ${PARTNER.site}. It shares an owner with YPN USA. You're free to use any contractor, and ${officerName} isn't paid for this mention.`,
    );
  }
  lines.push("", `${officerName} is here if anything comes up before closing. Just reply to this email.`);
  return lines.join("\n");
}

/**
 * The in-contract emails to queue when a loan reaches Application: none if the officer turned
 * them off, the borrower gave no consent or email, or this lead already had them queued.
 */
export function inContractJobsFor(
  lead: BorrowerLeadRecord,
  officer: LoanOfficerRecord | undefined,
  existing: readonly ScheduledFollowUpRecord[],
  now: Date,
): ScheduledFollowUpRecord[] {
  if (!inContractEmailsOn(officer)) return [];
  if (lead.answers.contactConsent !== true) return [];
  const email = lead.answers.email?.trim();
  if (!email) return [];
  if (existing.some((job) => job.borrowerLeadId === lead.id && isInContractPlan(job.plan))) return [];
  return IN_CONTRACT_PLANS.map((plan) => ({
    id: generateId("fu"),
    borrowerLeadId: lead.id,
    plan,
    channel: "email" as const,
    recipient: email,
    scheduledAt: new Date(now.getTime() + IN_CONTRACT_DELAY_DAYS[plan] * 86_400_000).toISOString(),
    status: "pending" as const,
    bodySummary: IN_CONTRACT_SUMMARY[plan],
    createdAt: now.toISOString(),
  }));
}
