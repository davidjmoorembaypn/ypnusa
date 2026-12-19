import Link from "next/link";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import { Breadcrumbs } from "@/components/seo/breadcrumbs";
import { homeTrail } from "@/lib/seo/breadcrumbs";
import { marketingMetadata } from "@/lib/seo";

export const metadata = marketingMetadata({
  title: "Free Mortgage Marketing Tools for Loan Officers",
  description: "Check mortgage demand in your ZIP code, calculate how many loans you need to close, and improve your Google Business Profile with YPN USA’s free tools.",
  path: "/tools/loan-officers",
});

const tools = [
  {
    href: "/check-zip",
    name: "ZIP Code Demand Check",
    description: "See an estimate of local housing activity and check if your ZIP code is open within YPN USA.",
    action: "Check your ZIP",
  },
  {
    href: "/tools/loan-officer-income-calculator",
    name: "Loan Officer Income Calculator",
    description: "Use your commission and close rate to work out how many loans and leads your income goal takes.",
    action: "Calculate my goal",
  },
  {
    href: "/tools/gbp-optimizer",
    name: "Google Business Profile Optimizer",
    description: "Draft your profile description and Google Posts, and see which local SEO improvements to make first.",
    action: "Optimize my profile",
  },
  {
    href: "/rate-sheets",
    name: "Rate Sheet and Lock Desk Directory",
    description: "See where to check the market and which lender rate sheets and lock desks set real prices, by loan type. Sources only, no rate quotes.",
    action: "Open the directory",
  },
];

export default function FreeToolsPage() {
  return (
    <div className="flex min-h-screen flex-col bg-[#09081b] text-white">
      <SiteHeader />
      <main id="main-content" className="flex-1">
        <section className="mx-auto w-full max-w-6xl px-5 py-12 sm:px-8 sm:py-20">
          <Breadcrumbs items={homeTrail({ name: "Free tools", href: "/tools/loan-officers" })} />
          <h1 className="mt-6 max-w-3xl text-balance text-4xl font-semibold tracking-tight sm:text-5xl">
            Free mortgage marketing tools for loan officers
          </h1>
          <p className="mt-5 max-w-3xl text-base leading-7 text-slate-300">
            These tools are free and need no credit card. Use them to see how much housing activity your ZIP code has, work out how many
            loans a month your income goal takes, and tidy up your Google Business Profile. They give estimates to plan with, not a
            promise of leads, loans or results.
          </p>
          <ul className="mt-9 grid gap-4 md:grid-cols-3">
            {tools.map(({ href, name, description, action }) => (
              <li key={href} className="flex flex-col items-start rounded-2xl border border-white/15 bg-white/5 p-6">
                <h2 className="text-xl font-semibold">{name}</h2>
                <p className="mb-6 mt-2 text-sm leading-6 text-slate-300">{description}</p>
                <Link href={href} className="mt-auto inline-flex min-h-11 items-center rounded-full bg-amber-400 px-4 text-sm font-semibold text-[#09081b] hover:bg-amber-300 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white">
                  {action}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}
