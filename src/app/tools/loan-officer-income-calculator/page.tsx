import { CalculatorDisclaimer } from "@/components/calculator-disclaimer";
import type { Metadata } from "next";
import { NextStepBlock } from "@/components/next-step";
import { ZIP_STEP } from "@/lib/cta/next-steps";
import Link from "next/link";
import { SiteHeader } from "@/components/site-header";
import { SiteFooter } from "@/components/site-footer";
import { Breadcrumbs } from "@/components/seo/breadcrumbs";
import { LoPipelineCalculator } from "@/components/lo-pipeline-calculator";
import { ORGANIZATION_ID, faqJsonLd, jsonLdScript, marketingMetadata } from "@/lib/seo";
import { homeTrail } from "@/lib/seo/breadcrumbs";
import { MARKETING_SITE_URL } from "@/lib/site";

const PATH = "/tools/loan-officer-income-calculator";
const TITLE = "Loan Officer Income Calculator: Loans & Leads You Need | YPN USA";
const DESCRIPTION =
  "Free calculator for mortgage loan officers: enter your income goal, loan size and comp to see how many loans and leads a month you need. No sign-up.";

export async function generateMetadata(): Promise<Metadata> {
  return marketingMetadata({ title: TITLE, description: DESCRIPTION, path: PATH, absoluteTitle: true });
}

const FAQ = [
  {
    q: "How many loans does a loan officer need to close a year?",
    a: "Divide your yearly income goal by what you earn per loan. At 100 basis points on a $350,000 loan you earn $3,500 a loan, so a $150,000 goal takes 43 closed loans a year, about 3.6 a month. The calculator does this with your own numbers.",
  },
  {
    q: "How many leads does a loan officer need?",
    a: "Loans needed a month divided by your close rate. If 3% of your leads close and you need 3.6 loans a month, you need about 120 leads a month. Your own close rate matters more than any average, so use yours.",
  },
  {
    q: "What does compensation in basis points mean?",
    a: "A basis point is one hundredth of a percent of the loan amount. 100 basis points is 1%, so 100 bps on a $350,000 loan is $3,500.",
  },
  {
    q: "Is this a forecast of what I will earn with YPN USA?",
    a: "No. It is simple math with the numbers you type in. YPN USA does not promise a number of leads, loans or income.",
  },
];

export default function LoanOfficerIncomeCalculatorPage() {
  const url = `${MARKETING_SITE_URL}${PATH}`;
  const appJsonLd = {
    "@context": "https://schema.org",
    "@type": "WebApplication",
    "@id": `${url}#calculator`,
    name: "Loan Officer Income Calculator",
    url,
    applicationCategory: "FinanceApplication",
    operatingSystem: "Web",
    isAccessibleForFree: true,
    description: DESCRIPTION,
    offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
    publisher: { "@id": ORGANIZATION_ID },
  };

  return (
    <div className="flex min-h-full flex-col bg-[#09081b] text-white">
      <SiteHeader />
      <main id="main-content" className="flex-1">
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdScript(appJsonLd) }} />
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdScript(faqJsonLd(FAQ)) }} />

        <section className="relative isolate overflow-hidden">
          <div className="ypn-aurora pointer-events-none absolute inset-0" aria-hidden />
          <div className="relative z-10 mx-auto w-full max-w-6xl px-4 py-10 sm:px-6 sm:py-14">
            <Breadcrumbs items={homeTrail({ name: "Free tools", href: "/tools/loan-officers" }, { name: "Loan officer income calculator", href: PATH })} />
            <p className="mt-6 text-xs font-semibold uppercase tracking-[0.25em] text-violet-300">Free tool for loan officers</p>
            <h1 className="mt-3 max-w-3xl text-balance text-4xl font-semibold leading-[1.08] lg:text-5xl">
              How many loans and leads do you need to hit your income goal?
            </h1>
            <p className="mt-4 max-w-2xl text-lg text-white/85">
              Type your goal, loan size and comp. You see your loans a year and a month right away, free, no sign-up.
            </p>
            <div className="mt-8">
              <LoPipelineCalculator source="tool_page" />
            </div>
            <CalculatorDisclaimer className="mt-4 text-white/80" />
          </div>
        </section>

        <section className="bg-white py-14 text-slate-900 sm:py-16">
          <div className="mx-auto w-full max-w-4xl px-4 sm:px-6">
            <h2 className="text-3xl font-semibold">How the math works</h2>
            <ol className="mt-6 list-decimal space-y-3 pl-5 text-slate-700">
              <li><strong className="text-slate-900">You earn per loan</strong> = average loan amount × basis points ÷ 10,000.</li>
              <li><strong className="text-slate-900">Loans a year</strong> = income goal ÷ what you earn per loan, rounded up to a whole loan.</li>
              <li><strong className="text-slate-900">Leads a month</strong> = loans a month ÷ your close rate, rounded up.</li>
              <li><strong className="text-slate-900">Yearly lead cost</strong> = leads a month × 12 × what one bought lead costs you.</li>
            </ol>
            <h2 className="mt-12 text-3xl font-semibold">Questions loan officers ask</h2>
            <dl className="mt-6 space-y-6">
              {FAQ.map((item) => (
                <div key={item.q}>
                  <dt className="text-lg font-semibold text-slate-900">{item.q}</dt>
                  <dd className="mt-2 text-slate-700">{item.a}</dd>
                </div>
              ))}
            </dl>
            <p className="mt-10 text-slate-700">
              Want leads that cost nothing per lead? See how an{" "}
              <Link href="/#claim" className="font-semibold text-violet-800 underline underline-offset-2">exclusive ZIP code</Link>{" "}
              and{" "}
              <Link href="/cerebro" className="font-semibold text-violet-800 underline underline-offset-2">Cerebro</Link>{" "}
              work, or check{" "}
              <Link href="/roi" className="font-semibold text-violet-800 underline underline-offset-2">how many loans pay for a plan</Link>.
            </p>
          </div>
        </section>
        <div className="mx-auto w-full max-w-3xl px-6 pb-14">
          <NextStepBlock step={ZIP_STEP} source="tools_income_calculator" tone="dark" />
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
