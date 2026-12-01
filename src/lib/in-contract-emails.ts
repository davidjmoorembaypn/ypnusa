import { generateId } from "./id";
import { normalizeZip } from "./territory";
import type { LoanStage } from "./loan-stage";
import type { BorrowerLeadRecord, FollowUpPlan, LoanOfficerRecord, ScheduledFollowUpRecord } from "./types";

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

// --- Status updates ------------------------------------------------------------------------------

/**
 * While the officer is busy, Cerebro keeps the borrower posted: one short note when the officer
 * moves the loan to Processing, Underwriting or Clear to close. It says only what the stage means
 * and what the borrower can do; it never promises a date, an approval or a rate. Same switch, same
 * consent and unsubscribe checks as the other in-contract emails, and it is dropped at send time
 * if the loan has moved to another stage by then.
 */
export const STATUS_UPDATE_PLANS = {
  processing: "in_contract_status_processing",
  underwriting: "in_contract_status_underwriting",
  clear_to_close: "in_contract_status_clear_to_close",
} as const satisfies Partial<Record<LoanStage, FollowUpPlan>>;

export type StatusUpdatePlan = (typeof STATUS_UPDATE_PLANS)[keyof typeof STATUS_UPDATE_PLANS];
export type StatusUpdateStage = keyof typeof STATUS_UPDATE_PLANS;

export function isStatusUpdatePlan(plan: string): plan is StatusUpdatePlan {
  return (Object.values(STATUS_UPDATE_PLANS) as string[]).includes(plan);
}

/** The stage a status note is about. */
export function statusUpdateStage(plan: StatusUpdatePlan): StatusUpdateStage {
  return (Object.keys(STATUS_UPDATE_PLANS) as StatusUpdateStage[]).find((stage) => STATUS_UPDATE_PLANS[stage] === plan)!;
}

export const STATUS_UPDATE_SUMMARY: Record<StatusUpdatePlan, string> = {
  in_contract_status_processing: "Status update: the file is in processing.",
  in_contract_status_underwriting: "Status update: the file is with the underwriter.",
  in_contract_status_clear_to_close: "Status update: clear to close.",
};

export function statusUpdateSubject(plan: StatusUpdatePlan, officerName: string): string {
  if (plan === "in_contract_status_clear_to_close") return `Good news on your loan, from ${officerName}`;
  return `Your loan update from ${officerName}`;
}

export function statusUpdateBody(plan: StatusUpdatePlan, firstName: string, officerName: string): string {
  const close = `Questions? Just reply to this email and ${officerName} will get back to you.`;
  switch (plan) {
    case "in_contract_status_processing":
      return [
        `Hi ${firstName}, a quick update from ${officerName}'s office: your loan file is now in processing.`,
        "",
        "Processing means your documents are being checked and organized for the underwriter. If anything else is needed, you'll be asked for it.",
        "",
        "- Send any requested documents as soon as you can.",
        "- Keep holding off on new credit and large money moves.",
        "",
        close,
      ].join("\n");
    case "in_contract_status_underwriting":
      return [
        `Hi ${firstName}, a quick update from ${officerName}'s office: your loan file is now with the underwriter.`,
        "",
        "The underwriter reviews the whole file. It's common for them to ask for a letter of explanation or one more document. That's normal, and quick answers keep things on schedule.",
        "",
        close,
      ].join("\n");
    case "in_contract_status_clear_to_close":
      return [
        `Hi ${firstName}, good news from ${officerName}'s office: your loan is clear to close.`,
        "",
        "Next comes your closing disclosure and signing. Read the closing disclosure when it arrives and ask about anything that doesn't look right.",
        "",
        "- Bring a valid photo ID to signing.",
        "- Confirm how your closing funds are being sent before you send them. Call a number you already know, never one from an unexpected email.",
        "",
        close,
      ].join("\n");
    default:
      return plan satisfies never;
  }
}

/**
 * The status note to queue when the officer moves a loan to one of those stages: none if
 * in-contract emails are off, the borrower gave no consent or email, or this stage's note was
 * already queued for this lead.
 */
export function statusUpdateJobFor(
  lead: BorrowerLeadRecord,
  officer: LoanOfficerRecord | undefined,
  stage: LoanStage,
  existing: readonly ScheduledFollowUpRecord[],
  now: Date,
): ScheduledFollowUpRecord[] {
  if (!(stage in STATUS_UPDATE_PLANS)) return [];
  const plan = STATUS_UPDATE_PLANS[stage as StatusUpdateStage];
  if (!inContractEmailsOn(officer)) return [];
  if (lead.answers.contactConsent !== true) return [];
  const email = lead.answers.email?.trim();
  if (!email) return [];
  if (existing.some((job) => job.borrowerLeadId === lead.id && job.plan === plan)) return [];
  return [
    {
      id: generateId("fu"),
      borrowerLeadId: lead.id,
      plan,
      channel: "email",
      recipient: email,
      scheduledAt: now.toISOString(),
      status: "pending",
      bodySummary: STATUS_UPDATE_SUMMARY[plan],
      createdAt: now.toISOString(),
    },
  ];
}
