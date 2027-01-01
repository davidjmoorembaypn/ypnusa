import { formatUsPhone, type PublicOfficerPage } from "@/lib/officer-profile";

/**
 * Questions and answers on a loan officer's public page. Built only from what the officer entered
 * and how the page works, so nothing here can be a claim nobody made. The page shows the same list
 * it marks up as FAQPage data, so the NMLS ID is left out until the site owner has checked it, like
 * the rest of the page data (officer-json-ld.ts). The page itself always shows it as theirs.
 */
export function officerFaq({ profile, zips, nmlsCheckedAt }: Pick<PublicOfficerPage, "profile" | "zips" | "nmlsCheckedAt">): Array<{ q: string; a: string }> {
  const { fullName, company, nmlsId, phone } = profile;
  const states = [...new Set((profile.licenses ?? []).map((license) => license.state.toUpperCase()))].sort();
  const areas = `${zips.length === 1 ? "ZIP code" : "ZIP codes"} ${zips.join(", ")}`;
  return [
    {
      q: `Who is ${fullName}?`,
      a: `${fullName} is a mortgage loan officer${company ? ` with ${company}` : ""}${nmlsCheckedAt ? `, NMLS #${nmlsId}` : ""}. Mortgage requests that YPN USA receives for ${areas} go to ${fullName}.`,
    },
    ...(states.length > 0
      ? [{ q: `Where is ${fullName} licensed?`, a: `${fullName} lists licenses in: ${states.join(", ")}. You can check any loan officer's license at nmlsconsumeraccess.org with their NMLS number${nmlsCheckedAt ? `, ${nmlsId}` : ""}.` }]
      : []),
    {
      q: `How do I reach ${fullName}?`,
      a: `Call ${formatUsPhone(phone)}, start a short mortgage request on this page, or ask a question in the chat. You decide whether you may be contacted by text and email.`,
    },
    {
      q: "Can I get a rate or an approval on this page?",
      a: `No. The chat is an AI assistant: it explains loan programs in general terms and never quotes rates or makes credit decisions. ${fullName} goes over real numbers with you, and approval depends on the lender's review of your application.`,
    },
    {
      q: "Is a mortgage request here a loan application?",
      a: "No. It is a few questions about your goal, the property and your timing. Please don't enter a Social Security number, date of birth or account number.",
    },
  ];
}
