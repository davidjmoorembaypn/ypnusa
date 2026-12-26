import { createHash } from "node:crypto";
import { FOUNDER_LICENSE_NUMBERS } from "./founder-license";
import type { AgentOnboardingRecord, LoanOfficerRecord } from "./types";

/**
 * License numbers the owner took off the site because he had not verified them (Dec 25 2026).
 * Kept as fingerprints so the numbers themselves appear nowhere in the code.
 *
 * A saved profile that still carries one is loaded without it (src/lib/db.ts), so the number leaves
 * the public page, messages and the dashboard, and the next save drops it from the data file. The
 * profile then behaves like any profile with no NMLS ID: its /lo page is offline and the compliance
 * check holds its borrower messages. Typing a different, verified number on the profile brings both
 * back. If David verifies one of these after all, adding it to src/lib/founder-license.ts releases it.
 */
const RETIRED = new Set([
  "dfb4715f6295999ffca9e79ae651cdac639a009fae4278aed32f034c0f72925b",
  "2bfb44b74fc04913dac40a6e71153902b58d4ca19e1ecc00cd9a062e7879fb6b",
]);

export function isRetiredLicenseNumber(value: unknown): boolean {
  if (typeof value !== "string") return false;
  const digits = value.replace(/\D/g, "");
  if (!digits || digits === FOUNDER_LICENSE_NUMBERS.nmlsId || digits === FOUNDER_LICENSE_NUMBERS.caDre) return false;
  return RETIRED.has(createHash("sha256").update(digits).digest("hex"));
}

type Licensed = Pick<LoanOfficerRecord, "nmlsId" | "companyNmlsId" | "licenses">;

/** The same record without any retired number. Returned as is when it has none. */
function withoutRetired<T extends Licensed>(record: T): T {
  const licenses = Array.isArray(record.licenses) ? record.licenses : undefined;
  const inLicenses = licenses?.some((license) => isRetiredLicenseNumber(license?.number)) ?? false;
  if (!isRetiredLicenseNumber(record.nmlsId) && !isRetiredLicenseNumber(record.companyNmlsId) && !inLicenses) return record;
  return {
    ...record,
    ...(isRetiredLicenseNumber(record.nmlsId) ? { nmlsId: "" } : {}),
    ...(isRetiredLicenseNumber(record.companyNmlsId) ? { companyNmlsId: undefined } : {}),
    ...(inLicenses
      ? { licenses: licenses!.map((license) => (isRetiredLicenseNumber(license.number) ? { ...license, number: undefined } : license)) }
      : {}),
  };
}

export function officerWithoutRetiredLicense(officer: LoanOfficerRecord): LoanOfficerRecord {
  return withoutRetired(officer);
}

export function onboardingWithoutRetiredLicense(record: AgentOnboardingRecord): AgentOnboardingRecord {
  if (!record?.officerProfile) return record;
  const officerProfile = withoutRetired(record.officerProfile);
  return officerProfile === record.officerProfile ? record : { ...record, officerProfile };
}
