import type { Metadata } from "next";
import Link from "next/link";
import { InvestorApplicationForm } from "@/components/investor-application-form";
import { InvestorProgressTracker } from "@/components/investor-progress-tracker";
import { Breadcrumbs } from "@/components/seo/breadcrumbs";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import { INVESTORS_DESCRIPTION, INVESTORS_HEADLINE, INVESTORS_NOTICE, INVESTORS_PATH, INVESTORS_TITLE, RAISE, USE_OF_FUNDS, WHY_NOW } from "@/content/investors";
import { AUTHOR_NAME, BUSINESS_EMAIL } from "@/lib/author";
import { PRICING_TIERS, TRIAL_DAYS } from "@/lib/pricing";
import { marketingMetadata } from "@/lib/seo";

export const metadata: Metadata = marketingMetadata({ title: INVESTORS_TITLE, description: INVESTORS_DESCRIPTION, path: INVESTORS_PATH, absoluteTitle: true });

// The progress tracker shows live totals, so the page is rendered per visit, not at build time.
export const dynamic = "force-dynamic";

const PLANS = PRICING_TIERS.filter((t) => ["Pro", "Growth", "Exclusive"].includes(t.name)).map((t) => `${t.name} ${t.price}`);
const H2 = "text-2xl font-semibold tracking-tight sm:text-3xl";
const A = "font-semibold text-violet-800 underline";

export default function InvestorsPage() {
  return (
    <div className="ypn-light flex min-h-full flex-col bg-slate-50 text-slate-900">
      <SiteHeader tone="light" />
      <main id="main-content" data-no-assistant-greeting className="mx-auto w-full max-w-5xl px-4 py-12 sm:px-6">
        <Breadcrumbs tone="light" items={[{ name: "Home", href: "/" }, { name: "For Investors", href: INVESTORS_PATH }]} />
        <p className="mt-6 text-sm font-semibold uppercase tracking-wide text-violet-800">For investors</p>
        <h1 className="mt-2 max-w-4xl text-balance text-3xl font-semibold tracking-tight sm:text-5xl">{INVESTORS_HEADLINE}</h1>
        <p className="mt-5 max-w-3xl text-lg leading-8 text-slate-700">
          YPN USA gives each loan officer an exclusive ZIP code territory, a ready-made territory page, borrower tools and calculators, and Cerebro, an AI assistant. We plan to bring the same model to real estate agents
          and insurance agents.
        </p>
        <p className="mt-4 max-w-3xl leading-7 text-slate-700">
          Customers pay a monthly subscription: {new Intl.ListFormat("en-US").format(PLANS)}, with a {TRIAL_DAYS}-day trial. <Link href="/pricing" className={A}>See current plans</Link>.
        </p>
        <a href="#apply" className="mt-7 inline-flex min-h-12 items-center rounded-full bg-slate-900 px-6 text-sm font-semibold text-white">Apply for the seed allocation</a>

        <section aria-labelledby="why-now" className="mt-14">
          <h2 id="why-now" className={H2}>Why now</h2>
          <ul className="mt-6 grid gap-4 sm:grid-cols-2">
            {WHY_NOW.map(([title, text]) => (
              <li key={title} className="rounded-2xl border border-slate-200 bg-white p-5">
                <h3 className="font-semibold">{title}</h3>
                <p className="mt-2 text-sm leading-6 text-slate-700">{text}</p>
              </li>
            ))}
          </ul>
        </section>

        <section aria-labelledby="seed" className="mt-14">
          <h2 id="seed" className={H2}>Early seed opportunity</h2>
          <p className="mt-3 max-w-3xl leading-7 text-slate-700">We plan a limited seed allocation for a small, select group of early investors, by application and a conversation with the founder.</p>
          <dl className="mt-6 grid gap-4 sm:grid-cols-3">
            {RAISE.map(([label, value]) => (
              <div key={label} className="rounded-2xl border border-slate-200 bg-white p-5">
                <dt className="text-sm text-slate-600">{label}</dt>
                <dd className="mt-1 text-2xl font-bold">{value}</dd>
              </div>
            ))}
          </dl>
          <h3 className="mt-8 text-xl font-semibold">Proposed structure: revenue share plus equity shares</h3>
          <p className="mt-2 max-w-3xl leading-7 text-slate-700">
            Investors would share in monthly gross revenue until a target multiple of their capital is returned, and would keep equity shares for any long-term upside. Any percentage or multiple we discuss is illustrative.
            Final terms are subject to definitive documents.
          </p>
        </section>

        <InvestorProgressTracker />

        <section aria-labelledby="funds" className="mt-14">
          <h2 id="funds" className={H2}>Planned use of funds</h2>
          <ul className="mt-6 max-w-3xl space-y-4">
            {USE_OF_FUNDS.map(([percent, label]) => (
              <li key={label}>
                <p className="flex justify-between gap-4"><span>{label}</span><span className="font-semibold">{percent}%</span></p>
                <div aria-hidden="true" className="mt-1 h-2 rounded-full bg-slate-200"><div className="h-2 rounded-full bg-violet-700" style={{ width: `${percent}%` }} /></div>
              </li>
            ))}
          </ul>
        </section>

        <section aria-labelledby="founder" className="mt-14">
          <h2 id="founder" className={H2}>Founder</h2>
          <p className="mt-3 max-w-3xl leading-7 text-slate-700">
            {AUTHOR_NAME}, is a mortgage industry veteran and the author of <cite>The AI Mortgage Lender</cite> and <cite>AI Powered Real Estate</cite>. <Link href="/about" className={A}>More about David</Link>.
          </p>
        </section>

        <section aria-labelledby="apply" className="mt-14">
          <h2 id="apply" className={`${H2} scroll-mt-24`}>Apply for the seed allocation</h2>
          <p className="mb-6 mt-3 text-slate-700">
            Tell us about yourself and what you&rsquo;d like to know. Serious applicants receive the full investor memo and deck — thesis, pricing, diligence status and the 90-day plan — by email after David reviews your application.
            Prefer email? Write to <a href={`mailto:${BUSINESS_EMAIL}?subject=Seed%20allocation`} className={A}>{BUSINESS_EMAIL}</a>.
          </p>
          <InvestorApplicationForm fallbackEmail={BUSINESS_EMAIL} />
          <p className="mt-6 text-sm leading-6 text-slate-700">{INVESTORS_NOTICE}</p>
        </section>
      </main>
      <SiteFooter tone="light" />
    </div>
  );
}
