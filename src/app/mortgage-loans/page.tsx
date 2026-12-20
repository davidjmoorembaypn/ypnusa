import type { Metadata } from "next";
import { SiloNav } from "@/components/silo-nav";
import Link from "next/link";
import { Breadcrumbs } from "@/components/seo/breadcrumbs";
import { MortgageLoansFinancialProductSchema } from "@/components/seo/silo-schema";
import { BORROWER_INTAKE_HREF } from "@/components/program-page";
import { PROGRAM_LIST } from "@/lib/programs";
import { PROGRAM_CONTENT } from "@/content/mortgage-programs";
import { marketingMetadata } from "@/lib/seo";
import { LIFE_EVENT_HUB_PATH } from "@/content/life-event-mortgages";
import { BANK_STATEMENT_CONTENT, BANK_STATEMENT_PATH, SELF_EMPLOYED_HUB_PATH } from "@/content/self-employed-loans";

export const metadata: Metadata = marketingMetadata({
  title: "Mortgage Loan Programs",
  description:
    "FHA, VA, conventional, DSCR, bank statement, HELOC, refinance, and jumbo — program overviews from a licensed loan officer with 25+ years in mortgage lending.",
  path: "/mortgage-loans",
});

const BREADCRUMB_ITEMS = [
  { name: "Home", href: "/" },
  { name: "Mortgage Loans", href: "/mortgage-loans" },
];

export default function MortgageLoansPage() {
  return (
    <div className="mx-auto max-w-5xl px-6 py-12">
      <Breadcrumbs items={BREADCRUMB_ITEMS} />
      <MortgageLoansFinancialProductSchema />

      <p className="mt-6 text-xs font-semibold uppercase tracking-[0.25em] text-violet-300">
        Program directory
      </p>
      <h1 className="mt-3 text-3xl font-semibold tracking-tight sm:text-4xl">
        Mortgage loan programs
      </h1>
      <p className="mt-4 max-w-2xl text-sm leading-7 text-white/60">
        Educational overviews of the loan programs supported on the YPN USA platform, written for
        borrowers evaluating their options before talking to a licensed loan officer.
      </p>

      <ul className="mt-10 grid gap-4 sm:grid-cols-2">
        {PROGRAM_LIST.map((program) => (
          <li key={program}>
            <Link
              href={`/mortgage-loans/${program.toLowerCase()}`}
              className="block rounded-2xl border border-white/10 bg-white/5 p-5 transition hover:bg-white/10"
            >
              <p className="text-sm font-semibold text-white">{PROGRAM_CONTENT[program].label}</p>
              <p className="mt-1 text-xs text-white/50">{PROGRAM_CONTENT[program].summary}</p>
            </Link>
          </li>
        ))}
        <li>
          <Link
            href={BANK_STATEMENT_PATH}
            className="block rounded-2xl border border-white/10 bg-white/5 p-5 transition hover:bg-white/10"
          >
            <p className="text-sm font-semibold text-white">{BANK_STATEMENT_CONTENT.label}</p>
            <p className="mt-1 text-xs text-white/50">{BANK_STATEMENT_CONTENT.summary}</p>
          </Link>
        </li>
      </ul>

      <p className="mt-6 text-sm text-white/70">
        Self-employed or buying a rental in the Central Valley?{" "}
        <Link href={SELF_EMPLOYED_HUB_PATH} className="text-violet-300 underline hover:text-violet-200">
          See bank statement and DSCR options by county
        </Link>
        .
      </p>

      <p className="mt-3 text-sm text-white/70">
        Wondering how much a conforming or FHA loan can be where you live?{" "}
        <Link href="/mortgage-loans/loan-limits" className="text-violet-300 underline hover:text-violet-200">
          See the 2026 and 2027 loan limits by county
        </Link>
        .
      </p>

      <p className="mt-3 text-sm text-white/70">
        Divorce, an inherited home, a new job or retirement?{" "}
        <Link href={LIFE_EVENT_HUB_PATH} className="text-violet-300 underline hover:text-violet-200">
          See the mortgage guides for life changes
        </Link>
        .
      </p>

      <SiloNav silo="mortgage" currentPath="/mortgage-loans" className="mt-10" />

      <p className="mt-8 text-sm">
        <Link href={BORROWER_INTAKE_HREF} className="text-violet-300 underline hover:text-violet-200">
          Talk to a licensed loan officer
        </Link>
      </p>
    </div>
  );
}
