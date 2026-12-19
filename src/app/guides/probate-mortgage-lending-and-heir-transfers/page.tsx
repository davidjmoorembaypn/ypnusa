import type { Metadata } from "next";
import Link from "next/link";
import { CALCULATOR_DISCLAIMER } from "@/components/calculator-disclaimer";
import { Breadcrumbs } from "@/components/seo/breadcrumbs";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import { SponsoredAttorneys } from "@/components/sponsored-attorneys";
import { SPONSOR_PAGE, activeSponsors } from "@/lib/admin-controls";
import { marketingMetadata } from "@/lib/seo";

/**
 * Probate lending guide, and the home of the flat-rate attorney ads managed at /admin/sponsors.
 *
 * Noindex and out of the sitemap until David has read it: it names no reviewer and nothing links
 * to it yet. Facts repeat the sourced "Inherited home" guide (src/content/life-event-mortgages.ts).
 */
export const metadata: Metadata = {
  ...marketingMetadata({
    title: "Probate Mortgage Lending and Heir Transfers",
    description: "How a home loan is handled when the owner has died: who can sign, what the loan servicer needs from an heir, and how an heir can keep or buy the home.",
    path: SPONSOR_PAGE,
  }),
  robots: { index: false, follow: false },
};

const SECTIONS: { heading: string; body: string[] }[] = [
  {
    heading: "Who can act for the property",
    body: [
      "Before a home that belonged to someone who has died can be sold or refinanced, somebody has to have the legal authority to sign. That may be an executor or administrator appointed by a probate court, a trustee if the home was in a trust, or a surviving co-owner. Some states also allow a simpler affidavit for certain estates.",
      "Which one applies is a question of state law and how the home was titled. A probate or estate attorney answers it; a loan officer can't.",
    ],
  },
  {
    heading: "What happens to the existing mortgage",
    body: [
      "The loan stays attached to the home, and the payments still have to be made. Federal law (the Garn-St Germain Act) stops a lender from demanding the full balance when a home of fewer than five units passes to a relative because the borrower died. The federal regulation adds that the relative must live in the home or be moving in.",
      "Mortgage servicing rules call an heir a “successor in interest.” After the heir writes to the servicer, it must say in writing which documents it reasonably needs to confirm who they are and that they own the home. Once confirmed, the heir is treated as a borrower for servicing purposes and doesn't have to assume the loan first.",
    ],
  },
  {
    heading: "When one heir wants to keep the home",
    body: [
      "If several people inherit and one wants to stay, that person often needs a new loan to pay the others their share. Under Fannie Mae's rules this can be treated as a limited cash-out refinance when everyone signs a written agreement on the transfer and the proceeds.",
      "A cash-out refinance is another route. Fannie Mae waives its six-month title wait when the home was inherited. These are the agency's rules; an individual lender can be stricter.",
    ],
  },
  {
    heading: "For loan officers: how to help without overstepping",
    body: [
      "Families in probate are often grieving and dealing with a deadline. Explain the loan side clearly, put it in writing, and send every question about the will, title or taxes to their attorney or tax professional.",
      "Ask early whether someone already has the authority to sign. A loan file can't move until that is settled.",
    ],
  },
];

const SOURCES = [
  ["12 U.S.C. 1701j-3, due-on-sale clauses (Garn-St Germain Act)", "https://www.law.cornell.edu/uscode/text/12/1701j-3"],
  ["12 CFR 191.5, limitation on exercise of due-on-sale clauses", "https://www.law.cornell.edu/cfr/text/12/191.5"],
  ["12 CFR 1024.31, Regulation X definitions (successor in interest)", "https://www.consumerfinance.gov/rules-policy/regulations/1024/31/"],
  ["Fannie Mae Selling Guide B2-1.3-02, Limited Cash-Out Refinance Transactions", "https://selling-guide.fanniemae.com/sel/b2-1.3-02/limited-cash-out-refinance-transactions"],
  ["Fannie Mae Selling Guide B2-1.3-03, Cash-Out Refinance Transactions", "https://selling-guide.fanniemae.com/sel/b2-1.3-03/cash-out-refinance-transactions"],
] as const;

export default function ProbateLendingGuidePage() {
  return (
    <div className="ypn-light flex min-h-full flex-col bg-slate-50 text-slate-900">
      <SiteHeader tone="light" />
      <main id="main-content" className="mx-auto w-full max-w-3xl px-4 py-12 sm:px-6">
        <Breadcrumbs
          items={[
            { name: "Home", href: "/" },
            { name: "Mortgage Loans", href: "/mortgage-loans" },
            { name: "Probate lending", href: SPONSOR_PAGE },
          ]}
        />
        <h1 className="mt-6 text-3xl font-semibold tracking-tight sm:text-4xl">Probate mortgage lending and heir transfers</h1>
        <p className="mt-5 text-base leading-7 text-slate-700">
          When a homeowner dies, the loan, the title and the family&rsquo;s plans all have to be sorted out together. This guide covers the mortgage side in plain words. For the rights of an heir in more detail, see{" "}
          <Link href="/mortgage-loans/life-events/inherited-home" className="font-semibold text-violet-800 underline">mortgages on an inherited home</Link>.
        </p>
        {SECTIONS.map((section) => (
          <section key={section.heading} className="mt-10">
            <h2 className="text-xl font-semibold">{section.heading}</h2>
            {section.body.map((text) => (
              <p key={text} className="mt-3 leading-7 text-slate-700">{text}</p>
            ))}
          </section>
        ))}

        <SponsoredAttorneys sponsors={activeSponsors()} />

        <section className="mt-12">
          <h2 className="text-lg font-semibold">Sources</h2>
          <ul className="mt-3 space-y-2 text-sm">
            {SOURCES.map(([label, url]) => (
              <li key={url}>
                <a href={url} rel="noopener noreferrer" className="text-violet-800 underline">{label}</a>
              </li>
            ))}
          </ul>
        </section>
        <p className="mt-10 rounded-lg border border-slate-200 bg-white px-4 py-3 text-xs leading-5 text-slate-700">
          {CALCULATOR_DISCLAIMER} Educational overview only, not legal, tax or financial advice. Talk to an attorney or tax professional about your own situation. See{" "}
          <Link href="/licensing-disclosures" className="underline">Licensing &amp; Disclosures</Link>.
        </p>
      </main>
      <SiteFooter tone="light" />
    </div>
  );
}
