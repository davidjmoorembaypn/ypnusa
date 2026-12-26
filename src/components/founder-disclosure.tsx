import { AUTHOR_NAME } from "@/lib/author";
import { FOUNDER_LICENSE, type FounderLicense } from "@/lib/founder-license";

interface Props {
  /** Class for the link to the public license record, when there is a verified number. */
  linkClassName?: string;
  /** Tests only; pages always use the numbers in src/lib/founder-license.ts. */
  license?: FounderLicense;
}

/** " · NMLS #123" linked to the public record. Renders nothing while there is no verified number. */
export function FounderLicenseText({ linkClassName = "underline", license = FOUNDER_LICENSE }: Props) {
  if (!license.label) return null;
  return (
    <>
      {" · "}
      {license.nmlsUrl ? (
        <a href={license.nmlsUrl} target="_blank" rel="noopener noreferrer" className={linkClassName}>
          {license.label}
        </a>
      ) : (
        license.label
      )}
    </>
  );
}

/**
 * The founder part of every disclosure line: "David Jonathan Moore, MBA · Equal Housing
 * Opportunity", with his license between the two once src/lib/founder-license.ts has a verified
 * number. The page adds its own not-a-lender wording after it.
 */
export function FounderDisclosure(props: Props) {
  return (
    <>
      {AUTHOR_NAME}
      <FounderLicenseText {...props} /> · Equal Housing Opportunity
    </>
  );
}
