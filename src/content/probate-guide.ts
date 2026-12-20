/**
 * Copy for /guides/probate-mortgage-lending-and-heir-transfers.
 *
 * Every legal statement below was checked against the source listed in PROBATE_SOURCES on
 * PROBATE_CHECKED_ON. The cost and time ranges in DEADLOCK_PATHS are the owner's rough planning
 * figures, not sourced statistics, and the page labels them that way.
 */
export const PROBATE_PATH = "/guides/probate-mortgage-lending-and-heir-transfers";
export const PROBATE_TITLE = "Probate Mortgage Lending & Heir Property Transfers | YPN USA";
export const PROBATE_DESCRIPTION =
  "Inherited a house in probate? Learn Garn-St. Germain rules, Successor in Interest steps, sibling buyout loans, and how to handle a family property dispute.";
export const PROBATE_H1 = "Probate Mortgage Lending and Heir Property Transfers";
export const PROBATE_CHECKED_ON = "2026-12-19";
/** Deliberately does not say what the borrower read about: the tag is saved on the lead. */
export const PROBATE_FUNNEL_SOURCE = "homeowner-guides";

/**
 * Set to true only after David has read the finished page. It then shows "Reviewed by David
 * Jonathan Moore, MBA" and adds reviewedBy to the structured data (CLAUDE.md: only claim a review
 * that happened).
 */
export const PROBATE_REVIEWED_BY_DAVID = false;

export const PROBATE_DISCLAIMER =
  "Educational information only — YPN USA (YPN Inc.) is a mortgage marketing technology platform, not a law firm, CPA, or mortgage lender. Nothing on this page is legal, tax, or financial advice, or a commitment to lend.";

export const FIRST_30_DAYS: readonly [string, string][] = [
  ["Keep the mortgage paid", "A death or an open probate case does not pause the monthly payment. Missed payments can still lead to late fees and foreclosure. If the estate has no cash yet, call the loan servicer early and ask what options exist."],
  ["Keep taxes and HOA dues current", "Property taxes and homeowners association dues keep coming due. Check whether the mortgage payment includes taxes and insurance through an escrow account."],
  ["Call the insurance company", "Tell the insurer the owner has died and ask how to keep the home covered. If nobody is living there, ask about a vacant-home policy: a standard policy may limit or exclude claims on an empty house."],
  ["Order certified death certificates", "Banks, the loan servicer, the court and the county recorder may each want their own certified copy."],
  ["Find out who has authority", "Look for a will or a living trust. Ask a probate attorney whether the estate needs a court case, and who can sign for the home until it is settled."],
  ["Write to the loan servicer", "Ask to be confirmed as a successor in interest (explained below), and ask which documents they need. Keep copies of everything you send."],
  ["Secure the home and keep records", "List what is in the home, save every receipt, and don't remove or give away belongings before someone has the authority to do so."],
];

export const SUCCESSOR_DOCUMENTS = [
  "A certified copy of the death certificate",
  "Proof of your authority or ownership: Letters Testamentary, Letters of Administration, or a certification of trust",
  "Your government-issued photo ID",
  "The loan number or a recent mortgage statement, if you have one",
];

export const PATHS: readonly { name: string; what: string; loan: string; watch: string }[] = [
  {
    name: "1. Keep the existing loan, or formally assume it",
    what: "You take over the home and keep paying the current mortgage.",
    loan: "A relative who inherits and lives in the home is generally protected from a due-on-sale demand. A formal assumption is a separate step that puts the loan in your name. FHA, VA and USDA loans can often be assumed with approval.",
    watch: "Without a formal assumption you may keep the payments without being personally responsible for the note, but the lender can still foreclose if payments stop.",
  },
  {
    name: "2. Refinance to buy out a sibling or co-heir",
    what: "One heir gets a new loan, pays off the old one and pays the others their share.",
    loan: "Usually a limited cash-out or cash-out refinance once title is in the borrowing heir's name. Normal income, credit and appraisal rules apply.",
    watch: "How much you can borrow depends on how you will use the home. Limits are usually tighter for a second home or a rental (including DSCR loans) than for a primary residence.",
  },
  {
    name: "3. Buy the home from the estate during probate",
    what: "An heir, or anyone else, buys while title is still in the estate.",
    loan: "A purchase loan. The executor or administrator signs as the seller.",
    watch: "The representative must have authority to sell. In California, one with full authority can generally sell without a court hearing; one with limited authority needs court supervision.",
  },
  {
    name: "4. Sell the home and split what's left",
    what: "The home is sold and the mortgage and other liens are paid at closing.",
    loan: "No new loan for the heirs.",
    watch: "Inherited property is generally valued for tax purposes at its worth on the date of death (a “stepped-up basis”), which can reduce tax on the sale. Ask a CPA before you list.",
  },
];

export const DEADLOCK_PATHS: readonly { name: string; how: string; time: string; cost: string; note: string }[] = [
  {
    name: "1. Negotiated sibling buyout",
    how: "Get an independent appraisal, subtract the mortgage and other liens, and divide what is left by each person's share. The buying sibling pays the others with cash, other estate assets, a probate or estate loan, or a cash-out refinance.",
    time: "1 to 3 months",
    cost: "Appraisal, loan and closing costs",
    note: "Often the simplest outcome when one person wants to stay. In California, a sibling-to-sibling buyout does not qualify for the Proposition 19 parent-to-child exclusion, so the share that changes hands can be reassessed for property tax.",
  },
  {
    name: "2. Written co-ownership or rental agreement",
    how: "A tenancy-in-common (TIC) agreement says who lives there, who pays what, how rent is split, and what triggers a future buyout or sale.",
    time: "2 to 4 weeks",
    cost: "Attorney drafting fees",
    note: "Works only if everyone signs and the bills really do get paid.",
  },
  {
    name: "3. Mediation",
    how: "A neutral probate or real estate mediator helps settle the price or the move-out terms without a trial.",
    time: "1 to 3 months",
    cost: "About $2,000 to $5,000 or more, split among the heirs",
    note: "Nothing is binding until everyone signs an agreement.",
  },
  {
    name: "4. Court partition action (last resort)",
    how: "A co-owner asks a court to divide or sell the property. Many states have adopted the Uniform Partition of Heirs Property Act, and California has its own Partition of Real Property Act (CCP §§ 874.311–874.323). It generally has the court set the value, usually by appraisal, then gives co-owners who did not ask for a sale 45 days after the court's notice to elect to buy the share of those who did, before any sale on the open market.",
    time: "6 to 18 months or more",
    cost: "About $10,000 to $30,000 or more in legal and referee fees, which can come out of the equity",
    note: "California's act covers tenants in common with no written agreement about partition.",
  },
];

export const PROBATE_FAQS: readonly { q: string; a: string }[] = [
  {
    q: "Can the lender call the mortgage due because the owner died?",
    a: "Generally not when a relative inherits a home with fewer than five units and lives in it or will live in it. The federal Garn-St. Germain Act stops a lender from using the due-on-sale clause for a transfer to a relative after a borrower's death. The monthly payments still have to be made. Reverse mortgages work differently and generally come due when the last borrower dies.",
  },
  {
    q: "What is a confirmed successor in interest?",
    a: "It is someone the loan servicer has confirmed as a new owner of the home, for example after an inheritance. A confirmed successor is treated as a borrower under federal mortgage servicing rules, so they can get information about the loan and ask about help with payments. Confirmation alone does not make them personally responsible for the debt; that depends on state law and on whether they assume the loan.",
  },
  {
    q: "What if my sibling refuses to sell the inherited house?",
    a: "Start with who has authority. During probate or trust administration, the executor, administrator or trustee generally decides, under the will, the trust and state law. Once the siblings own the home together, the usual options are a buyout, a written co-ownership agreement, mediation or, as a last resort, asking a court for a partition. A probate attorney can tell you which fits.",
  },
  {
    q: "Can I change the locks or evict a sibling who co-owns the home?",
    a: "Generally not on your own. Co-owners each have a right to possession, so locking one out or shutting off utilities can expose you to a legal claim. If the estate still holds title, the court-appointed representative or trustee handles possession. Talk to a probate attorney before you act.",
  },
  {
    q: "Does a sibling living in the inherited house have to pay rent?",
    a: "Not automatically in many states. A co-owner living in the home often owes rent to the others only if they have shut the others out, which the law calls an ouster, or if there is an agreement. In California, a co-owner can serve a written demand for shared possession under Civil Code section 843, and an ouster is established if it is not offered within 60 days. Rules differ by state.",
  },
  {
    q: "How do I get a loan to buy out my siblings?",
    a: "Most heirs use a limited cash-out or cash-out refinance in their own name. The new loan pays off the old mortgage and pays the siblings their shares. You will usually need an appraisal, a signed agreement among the heirs, proof that title is or will be in your name, and the usual income and credit documents. A licensed loan officer can tell you what you may be able to apply for.",
  },
  {
    q: "Does California's Proposition 19 cover a transfer between siblings?",
    a: "No. The Proposition 19 exclusion covers certain transfers between parents and children, and in limited cases grandparents and grandchildren. It does not cover transfers between siblings. When one sibling buys out another, the share that changes hands can be reassessed for property tax. Check with the county assessor or a CPA before you sign.",
  },
  {
    q: "Does probate stop the mortgage payments?",
    a: "No. The payments, property taxes, insurance and any HOA dues continue while the estate is open. If the estate cannot cover them, contact the loan servicer early.",
  },
];

export const PROBATE_SOURCES: readonly [string, string][] = [
  ["12 U.S.C. § 1701j-3, due-on-sale clauses (Garn-St. Germain Act)", "https://www.law.cornell.edu/uscode/text/12/1701j-3"],
  ["12 CFR § 191.5, limits on due-on-sale clauses", "https://www.law.cornell.edu/cfr/text/12/191.5"],
  ["12 CFR § 1024.31, definitions (successor in interest)", "https://www.consumerfinance.gov/rules-policy/regulations/1024/31/"],
  ["12 CFR § 1024.30(d), treatment of confirmed successors in interest", "https://www.consumerfinance.gov/rules-policy/regulations/1024/30/"],
  ["Fannie Mae Selling Guide B2-1.3-02, limited cash-out refinances", "https://selling-guide.fanniemae.com/sel/b2-1.3-02/limited-cash-out-refinance-transactions"],
  ["24 CFR § 206.125, reverse mortgages: sale of the property", "https://www.law.cornell.edu/cfr/text/24/206.125"],
  ["IRS Publication 551, Basis of Assets", "https://www.irs.gov/publications/p551"],
  ["California Probate Code § 10501, when court supervision is required", "https://california.public.law/codes/probate_code_section_10501"],
  ["California Civil Code § 843, establishing an ouster", "https://california.public.law/codes/civil_code_section_843"],
  ["California Code of Civil Procedure § 874.311, Partition of Real Property Act", "https://california.public.law/codes/code_of_civil_procedure_section_874.311"],
  ["California Code of Civil Procedure § 874.317, co-owner buyout", "https://california.public.law/codes/code_of_civil_procedure_section_874.317"],
  ["California Board of Equalization, Publication 800-1 (Proposition 19)", "https://boe.ca.gov/pdf/pub800-1.pdf"],
];
