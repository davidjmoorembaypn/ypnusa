/**
 * Credit-prep help for borrowers: the free federal baseline plus any paid partner YPN USA has
 * set up. Used by Cerebro's prompt and answer book and by the national guide pages.
 *
 * Partners come from four server settings. A partner shows only when BOTH its name and an https
 * link are set, so a missing setting never prints a blank, a bracketed placeholder or a broken
 * link to a borrower:
 *   CREDIT_MONITORING_PARTNER / CREDIT_MONITORING_URL
 *   CREDIT_REPAIR_PARTNER / CREDIT_REPAIR_URL
 *
 * Rules (also in .claude/rules/cerebro-compliance.md): the disclosure sits next to every partner
 * link, AnnualCreditReport.com is always named first, and nothing here promises approval or a
 * score change. Not legal advice; the owner approves the partner and the wording.
 */
export const ANNUAL_CREDIT_REPORT = { name: "AnnualCreditReport.com", url: "https://www.annualcreditreport.com" } as const;

/** Plain-English referral disclosure. Put it directly beside each partner link, not only in a footer. */
export const CREDIT_PARTNER_DISCLOSURE =
  "YPN USA may earn a commission if you sign up through this link, at no extra cost to you.";

/** Shown with the credit-prep help so a tool is never read as a promise. */
export const CREDIT_PREP_NO_PROMISE =
  "A credit tool does not guarantee loan approval or any change in your credit score.";

export type CreditPartnerKind = "monitoring" | "repair";

export interface CreditPartner {
  kind: CreditPartnerKind;
  name: string;
  url: string;
}

const SETTINGS: ReadonlyArray<{ kind: CreditPartnerKind; name: string; url: string }> = [
  { kind: "monitoring", name: "CREDIT_MONITORING_PARTNER", url: "CREDIT_MONITORING_URL" },
  { kind: "repair", name: "CREDIT_REPAIR_PARTNER", url: "CREDIT_REPAIR_URL" },
];

function httpsUrl(value: string | undefined): string | null {
  const text = value?.trim();
  if (!text) return null;
  try {
    const url = new URL(text);
    return url.protocol === "https:" ? url.toString() : null;
  } catch {
    return null;
  }
}

export function creditPartners(env: Record<string, string | undefined> = process.env): CreditPartner[] {
  const found: CreditPartner[] = [];
  for (const setting of SETTINGS) {
    const name = env[setting.name]?.trim().slice(0, 80);
    const url = httpsUrl(env[setting.url]);
    // A name with no link, or a link with no name, is treated as not set up.
    if (name && url && !/[<>[\]{}]/.test(name)) found.push({ kind: setting.kind, name, url });
  }
  return found;
}

const KIND_LABEL: Record<CreditPartnerKind, string> = { monitoring: "credit monitoring", repair: "help with report errors" };

/** One line per partner: name, link and the disclosure together, for chat replies. */
export function creditPartnerLines(partners: readonly CreditPartner[]): string[] {
  return partners.map((partner) => `${partner.name} (${KIND_LABEL[partner.kind]}): ${partner.url} ${CREDIT_PARTNER_DISCLOSURE}`);
}

/** The block added to Cerebro's borrower-facing prompts. */
export function creditPrepPromptBlock(partners: readonly CreditPartner[] = creditPartners()): string {
  const partnerRule = partners.length
    ? `Then offer these partners, each with its own disclosure right beside its link, in the same message:\n${creditPartnerLines(partners)
        .map((line) => `  - ${line}`)
        .join("\n")}\n  Offer them only as options. Never imply they are required.`
    : "There are no paid partners set up right now, so share only AnnualCreditReport.com. Do not mention or invent any other credit service.";
  return `Credit help: when a borrower asks how to check their credit, fix errors on a report or get credit-ready:
- Say plainly that you are an AI assistant who cannot look at their credit file or make credit decisions.
- Give ${ANNUAL_CREDIT_REPORT.name} (${ANNUAL_CREDIT_REPORT.url}) first. It is the free, federally authorized way to get their credit reports.
- ${partnerRule}
- Never say a tool, service or partner will get them approved or raise their score by any amount. If you give a partner link you must say "${CREDIT_PREP_NO_PROMISE}"
- Never ask for or accept a Social Security number, date of birth, account number or a copy of a credit report. If they offer one, tell them not to share it here and to use the partner's or credit bureau's own secure site, or their loan officer's secure portal.
- Then keep going: ask their goal and timeline, and ask the contact-consent question so their licensed loan officer can follow up.`;
}
