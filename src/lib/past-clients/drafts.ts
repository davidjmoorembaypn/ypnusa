import { checkMarketingCompliance } from "../ai/marketing-compliance";
import { applyComplianceGuardrails, describeBlock, type ComplianceOfficer } from "../compliance/guardrails";
import type { PastClientRecord } from "../types";

/**
 * A check-in the loan officer sends from their own email or phone. It never mentions a rate, a
 * saving, equity or a payment, whatever made the client show up on the list: those numbers come
 * from the officer's own file and a public average, and are not an offer.
 */

export type PastClientDraft =
  | { ok: true; subject: string; body: string; text: string }
  | { ok: false; problem: string };

function firstName(name: string): string {
  // "Lee, Pat" is last name first.
  const part = name.includes(",") ? name.split(",")[1] : name;
  const first = part.trim().split(/\s+/)[0]?.replace(/[^\p{L}'-]/gu, "") ?? "";
  return first.length > 1 ? first : "there";
}

export function pastClientDraft(client: Pick<PastClientRecord, "borrowerName" | "zipCode">, officer: ComplianceOfficer, { stopLink = false }: { stopLink?: boolean } = {}): PastClientDraft {
  const hello = `Hi ${firstName(client.borrowerName)},`;
  const email = [
    hello,
    `It's ${officer.name}. I like to check in with past clients now and then.`,
    "Has anything changed since your home loan closed? If you're thinking about a move, a project at home, or just want to go over the loan you have, I'm glad to talk it through. There's no cost and no obligation.",
    "Reply to this email with a good time to talk.",
    // An email Cerebro sends has an unsubscribe link under it instead.
    stopLink ? "This is not a commitment to lend." : "This is not a commitment to lend. If you'd rather not get emails like this from me, reply \"stop\" and I won't send more.",
  ].join("\n\n");
  const sms = `${hello} it's ${officer.name}. Checking in since your home loan closed. Has anything changed, or would you like to go over it? Happy to talk anytime. Reply STOP to opt out.`;

  const problems = checkMarketingCompliance({ fields: { Message: email, Text: sms }, nmlsId: officer.nmlsId, companyNmlsId: officer.companyNmlsId });
  if (problems.length > 0) return { ok: false, problem: problems[0] };
  const checked = applyComplianceGuardrails({ text: email, channel: "email", officer, zip: client.zipCode });
  const text = applyComplianceGuardrails({ text: sms, channel: "sms", officer, zip: client.zipCode });
  if (checked.blocked) return { ok: false, problem: describeBlock(checked.reasons[0], checked.state) };
  return { ok: true, subject: "Checking in", body: checked.text, text: text.text };
}
