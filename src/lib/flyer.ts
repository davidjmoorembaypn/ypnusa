import QRCode from "qrcode";
import { checkMarketingCompliance } from "@/lib/ai/marketing-compliance";
import { applyComplianceGuardrails, describeBlock } from "@/lib/compliance/guardrails";
import type { PublicOfficerPage } from "@/lib/officer-profile";
import { MARKETING_SITE_URL } from "@/lib/site";

/**
 * The open-house flyer a loan officer prints from /dashboard/flyer: their name, NMLS ID and
 * phone, an optional property address, an optional real estate agent partner line, and a QR
 * code that opens the borrower intake form tagged with the officer's own page.
 *
 * The lead a scan produces goes to the loan officer only, exactly as a lead from their page
 * does (routeLead, src/lib/crm.ts). It is never shared with the agent: the borrower's consent
 * names the loan officer and nobody else.
 *
 * Everything the officer types is untrusted text: it is cleaned here, checked against the
 * advertising rules, and rendered as text only.
 */

export const FLYER_HEADLINE = "Like this home? Ask about financing it.";
export const FLYER_SCAN_LINE = "Scan with your phone camera to ask a question or get started.";
export const FLYER_NO_QUOTE_LINE = "This flyer is not a rate quote, a loan offer or a commitment to lend.";

const MAX_ADDRESS = 80;
const MAX_PARTNER_NAME = 60;
const MAX_PARTNER_COMPANY = 60;
const MAX_PARTNER_LICENSE = 30;

export interface FlyerInput {
  /** The property's address or a short label ("Open house, Sunday 1 to 4"). */
  address?: string;
  /** The real estate agent hosting the open house. */
  partnerName?: string;
  /** Their brokerage. */
  partnerCompany?: string;
  /** Their license number, as they print it ("DRE #01234567"). */
  partnerLicense?: string;
}

function first(value: string | string[] | undefined): string {
  return (Array.isArray(value) ? value[0] : value) ?? "";
}

/** Letters, digits, spaces and . , ' & # - / only. Anything else is dropped, never repaired. */
export function cleanFlyerText(value: string | string[] | undefined, max: number): string | undefined {
  const text = first(value)
    .normalize("NFKC")
    .replace(/[^\p{L}\p{N} .,'&#/-]/gu, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, max)
    .trim();
  return text || undefined;
}

export function parseFlyerInput(params: Record<string, string | string[] | undefined>): FlyerInput {
  const address = cleanFlyerText(params.address, MAX_ADDRESS);
  const partnerName = cleanFlyerText(params.partner, MAX_PARTNER_NAME);
  // A brokerage or license number means nothing without the agent's name.
  const partnerCompany = partnerName ? cleanFlyerText(params.partnerCompany, MAX_PARTNER_COMPANY) : undefined;
  const partnerLicense = partnerName ? cleanFlyerText(params.partnerLicense, MAX_PARTNER_LICENSE) : undefined;
  return {
    ...(address ? { address } : {}),
    ...(partnerName ? { partnerName } : {}),
    ...(partnerCompany ? { partnerCompany } : {}),
    ...(partnerLicense ? { partnerLicense } : {}),
  };
}

/** "Hosted by Pat Lee · Valley Realty · DRE #01234567", or nothing without an agent. */
export function flyerPartnerLine(input: FlyerInput): string | undefined {
  if (!input.partnerName) return undefined;
  return [`Hosted by ${input.partnerName}`, input.partnerCompany, input.partnerLicense].filter(Boolean).join(" · ");
}

/** Where the QR code leads: the intake form, tagged so the lead routes to this officer. */
export function flyerScanUrl(page: Pick<PublicOfficerPage, "slug" | "zips">, origin: string = MARKETING_SITE_URL): string {
  const params = new URLSearchParams();
  params.set("lo", page.slug);
  if (page.zips[0]) params.set("zip", page.zips[0]);
  params.set("funnelSource", `flyer-${page.slug}`.slice(0, 64));
  return `${origin}/embed/intake?${params.toString()}`;
}

export interface QrDrawing {
  /** Modules per side, without the quiet zone. */
  size: number;
  /** SVG path data, one unit per module, drawn with a 1-unit stroke. */
  path: string;
}

/** The QR code for a link as path data the page draws itself, so no markup is injected. */
export function qrDrawing(text: string): QrDrawing {
  const { modules } = QRCode.create(text, { errorCorrectionLevel: "M" });
  const { size } = modules;
  const parts: string[] = [];
  for (let row = 0; row < size; row += 1) {
    let run = 0;
    for (let col = 0; col <= size; col += 1) {
      const dark = col < size && modules.get(row, col) === 1;
      if (dark) {
        run += 1;
      } else if (run > 0) {
        parts.push(`M${col - run} ${row + 0.5}h${run}`);
        run = 0;
      }
    }
  }
  return { size, path: parts.join("") };
}

export type FlyerResult =
  | {
      ok: true;
      headline: string;
      scanLine: string;
      address?: string;
      partnerLine?: string;
      scanUrl: string;
      qr: QrDrawing;
      /** Name and NMLS ID, company NMLS, state lines, Equal Housing: what the rules require in print. */
      disclosures: string[];
      noQuoteLine: string;
    }
  | { ok: false; problems: string[] };

/**
 * Builds the flyer for a live officer page, or says what to fix. Nothing is drawn when the
 * officer's wording breaks an advertising rule or the profile is missing its NMLS ID.
 * `scanTo` sends the code to a page of ours other than the intake form (an open house page).
 */
export function buildFlyer(page: PublicOfficerPage, input: FlyerInput, origin: string = MARKETING_SITE_URL, scanTo?: string): FlyerResult {
  const partnerLine = flyerPartnerLine(input);
  const fields: Record<string, string> = {};
  if (input.address) fields["Property line"] = input.address;
  if (partnerLine) fields["Agent line"] = partnerLine;
  const problems = checkMarketingCompliance({ fields, nmlsId: page.profile.nmlsId });
  if (problems.length > 0) return { ok: false, problems };

  const body = [FLYER_HEADLINE, input.address, FLYER_SCAN_LINE, partnerLine].filter(Boolean).join("\n");
  const checked = applyComplianceGuardrails({
    text: body,
    channel: "landing_footer",
    officer: {
      name: page.profile.fullName,
      nmlsId: page.profile.nmlsId,
      company: page.profile.company,
      companyNmlsId: page.profile.companyNmlsId,
      licenses: page.profile.licenses,
      equalHousing: page.profile.equalHousing,
    },
    zip: page.zips[0],
  });
  if (checked.blocked) return { ok: false, problems: checked.reasons.map((reason) => describeBlock(reason, checked.state)) };

  const scanUrl = scanTo ?? flyerScanUrl(page, origin);
  return {
    ok: true,
    headline: FLYER_HEADLINE,
    scanLine: FLYER_SCAN_LINE,
    ...(input.address ? { address: input.address } : {}),
    ...(partnerLine ? { partnerLine } : {}),
    scanUrl,
    qr: qrDrawing(scanUrl),
    disclosures: checked.appended,
    noQuoteLine: FLYER_NO_QUOTE_LINE,
  };
}
