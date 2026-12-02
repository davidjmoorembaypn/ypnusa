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

/** First and last name, lower case, without middle initials, credentials or punctuation. */
function nameKey(name: string | undefined): string {
  const words = (name ?? "")
    .toLowerCase()
    .replace(/[.,]/g, " ")
    .split(/\s+/)
    .filter((word) => word && !/^(mba|jr|sr|ii|iii|iv|cpa|phd|esq|nmls)$/.test(word) && word.length > 1);
  return words.length >= 2 ? `${words[0]} ${words[words.length - 1]}` : "";
}

/**
 * A loan officer booking or chatting with themselves to try Cerebro: the lead has the officer's
 * own email address, or the officer's own first and last name. It doesn't count in their
 * catch-up.
 */
export function isSelfLead(
  lead: Pick<BorrowerLeadRecord, "answers">,
  officer: { name: string; email?: string },
): boolean {
  const email = lead.answers.email?.trim().toLowerCase();
  if (email && officer.email && email === officer.email.trim().toLowerCase()) return true;
  const key = nameKey(lead.answers.name);
  return Boolean(key) && key === nameKey(officer.name);
}
