import { qrDrawing, type QrDrawing } from "@/lib/flyer";
import { paymentExample } from "@/lib/open-house";
import { pastClientDraft } from "@/lib/past-clients/drafts";
import { flagLabel, pastClientFlags } from "@/lib/past-clients/rules";
import { MARKETING_SITE_URL } from "@/lib/site";

/**
 * Made-up data for the homepage sandbox, run through the same code a loan officer's dashboard uses,
 * so the sample can't promise something the product doesn't do. Built on the server.
 */

export interface SamplePastClient {
  name: string;
  loan: string;
  reasons: string[];
  subject: string;
  body: string;
}

export interface SampleOpenHouse {
  address: string;
  when: string;
  price: string;
  /** What the payment example is made of. No amounts: those come from the officer's own figures. */
  lines: string[];
  qr: QrDrawing;
}

const SAMPLE_AVERAGE = { ratePct: 6, date: "2026-12-01" };
/** Not a real NMLS ID: it is swapped for a placeholder before anything is shown. */
const NO_ID = "0000000";

const CLIENTS = [
  { borrowerName: "Alex Sample", zipCode: "93291", ratePct: 7.25, ltvPct: 88, loan: "Purchase, 2023" },
  { borrowerName: "Jordan Example", zipCode: "93611", ratePct: 5.5, ltvPct: 62, loan: "Refinance, 2020" },
  { borrowerName: "Casey Testcase", zipCode: "93720", ratePct: 6.125, ltvPct: 91, loan: "Purchase, 2025" },
] as const;

export function samplePastClients(): SamplePastClient[] {
  return CLIENTS.map((client) => {
    const draft = pastClientDraft(client, { name: "[Your Name]", nmlsId: NO_ID });
    const reasons = pastClientFlags(client, SAMPLE_AVERAGE).map(flagLabel);
    return {
      name: client.borrowerName,
      loan: client.loan,
      reasons,
      // No reason to call means no message is suggested.
      subject: draft.ok && reasons.length > 0 ? draft.subject : "",
      body: draft.ok && reasons.length > 0 ? draft.body.replaceAll(NO_ID, "[your NMLS ID]") : "",
    };
  });
}

export function sampleOpenHouse(): SampleOpenHouse {
  const example = paymentExample({ priceUsd: 425_000, downPaymentPct: 10, ratePct: 6, aprPct: 6, termYears: 30, taxYearlyUsd: 4_800, insuranceYearlyUsd: 1_500, hoaMonthlyUsd: 0, miMonthlyUsd: 100 });
  return {
    address: "123 Sample Street",
    when: "Saturday, 1 to 4 PM",
    price: "$425,000",
    lines: example.lines.map((line) => line.label),
    qr: qrDrawing(`${MARKETING_SITE_URL}/cerebro`),
  };
}
