import Link from "next/link";
import type { ReactNode } from "react";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import { NMLS_ID } from "@/lib/author";
import { DATA_NOTES, LIMIT_SOURCES } from "@/lib/territories";

/** Light page frame shared by every /territories page: white header, white body, light footer. */
export function TerritoryShell({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-full flex-col bg-white text-[#0f172a]">
      <SiteHeader tone="light" />
      <main id="main-content" className="flex-1 bg-white">
        {children}
      </main>
      <SiteFooter tone="light" />
    </div>
  );
}

export const wrap = "mx-auto w-full max-w-6xl px-4 sm:px-6";
export const h2 = "text-2xl font-semibold text-[#0f172a] sm:text-3xl";
export const primaryButton =
  "inline-flex min-h-11 items-center justify-center rounded-full bg-[#0f172a] px-6 py-3 text-sm font-semibold text-white transition hover:bg-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 focus-visible:ring-offset-2";
export const secondaryButton =
  "inline-flex min-h-11 items-center justify-center rounded-full border border-slate-400 bg-white px-6 py-3 text-sm font-semibold text-[#0f172a] transition hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 focus-visible:ring-offset-2";
export const textLink = "font-semibold text-[#0f172a] underline underline-offset-2 hover:text-slate-700";

/** Sources and the standing disclosures, shown at the foot of every territory page. */
export function SourcesNote({ checkedOn }: { checkedOn?: string }) {
  return (
    <section aria-label="Sources and disclosures" className="border-t border-slate-200 bg-[#f8fafc] py-10">
      <div className={`${wrap} space-y-3 text-sm leading-relaxed text-slate-700`}>
        <p>
          <strong className="text-[#0f172a]">Sources.</strong> {DATA_NOTES.loans}{" "}
          <a href={DATA_NOTES.loansSourceUrl} target="_blank" rel="noopener noreferrer" className={textLink}>
            HMDA Data Browser
          </a>
          . {DATA_NOTES.values} Loan limits: {" "}
          <a href={LIMIT_SOURCES.conforming.url} target="_blank" rel="noopener noreferrer" className={textLink}>
            {LIMIT_SOURCES.conforming.name}
          </a>{" "}
          and{" "}
          <a href={LIMIT_SOURCES.fha.url} target="_blank" rel="noopener noreferrer" className={textLink}>
            {LIMIT_SOURCES.fha.name}
          </a>
          {checkedOn ? `, read on ${checkedOn}` : ""}. Confirm a limit for the loan&rsquo;s own dates before quoting it.
        </p>
        <p>
          YPN USA provides marketing technology and territory tools to licensed mortgage loan officers. It is not a lender, does not make
          loans, and this page is not a commitment to lend. No results are promised. NMLS #{NMLS_ID}. Equal Housing Opportunity.{" "}
          <Link href="/licensing-disclosures" className={textLink}>
            Licensing and disclosures
          </Link>
          .
        </p>
      </div>
    </section>
  );
}
