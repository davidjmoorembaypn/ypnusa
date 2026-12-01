import type { BorrowerLeadRecord } from "./types";

/**
 * Reserved test domains, and leads marked as tests ("(claude test)" in the name, or a name that
 * starts with the word "Test"), never get a real email and never count in an officer's catch-up.
 */
export function isTestLead(lead: Pick<BorrowerLeadRecord, "answers">): boolean {
  const domain = lead.answers.email?.split("@")[1]?.toLowerCase() ?? "";
  if (/(^|\.)(example\.(com|org|net)|test|invalid|localhost)$/.test(domain)) return true;
  const name = lead.answers.name?.trim() ?? "";
  return /\(claude test\)/i.test(name) || /^test\b/i.test(name);
}
