import type { Metadata } from "next";
import Link from "next/link";
import { SeatProvider } from "@/components/claim-zip/seat-context";
import { SeatChecker } from "@/components/claim-zip/seat-checker";
import { ShareClaim } from "@/components/claim-zip/share-claim";
import { TerritoryMap } from "@/components/claim-zip/territory-map";
import { BreadcrumbSchema } from "@/components/seo/breadcrumbs";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import { AUTHOR_NAME } from "@/lib/author";
import { CURRENT_PAID_TIER_IDS, getPricingTier } from "@/lib/pricing";
import { faqJsonLd, jsonLdScript, marketingMetadata } from "@/lib/seo";
import { CHECKER_INPUT_ID, CLAIM_PAGE_PATH } from "@/lib/zip-seat";

/**
 * "Claim Your ZIP Code" territory map page. The wording is the owner's own (Dec 31 2026): do not
 * reword it without asking. It says every paid plan locks the ZIP code, because that is how the lock
 * works (owner, same day: "Change the wording"). Seat status comes only from the paid ledger (see src/lib/zip-seat.ts).
 * No license number belongs on this page, so it does not use FounderDisclosure, which would add one
 * as soon as a verified number is on file.
 */
export async function generateMetadata(): Promise<Metadata> {
  return marketingMetadata({
    title: "Claim Your ZIP Code | YPN USA Territory Map for Mortgage Loan Officers",
    description:
      "One exclusive Mortgage Loan Officer seat per ZIP code on YPN USA. Check whether your ZIP code is open, claimed, or waitlist-only — free, in 30 seconds.",
    absoluteTitle: true,
    path: CLAIM_PAGE_PATH,
  });
}

const STEPS = [
  ["Check your ZIP code.", "See in seconds whether the seat is open, claimed, or not open yet."],
  ["Claim your seat.", "Pick Pro ($99/month), Growth ($199/month) or Exclusive ($299/month). Each paid plan locks one ZIP code at your first payment."],
  ["Post your claim.", "Share your “I claimed [city]” card so borrowers, Realtors, and other Mortgage Loan Officers can see the seat is yours."],
] as const;

const SEAT_BENEFITS = [
  "The only paid YPN USA profile shown for that ZIP code",
  "Your own public YPN USA page with your name and ZIP code, once you complete your profile",
  "A ready-to-post share card: “I claimed [city] on YPN USA”",
  "Inquiries from your YPN USA profile routed to you, under the features included in your plan",
] as const;

const FAQ = [
  {
    q: "What does Exclusive mean?",
    a: "You are the only paid YPN USA subscriber shown for that ZIP code while your subscription is active. It does not stop anyone else from lending or advertising in that area.",
  },
  {
    q: "What if my ZIP code is already claimed?",
    a: "Join the waitlist for that ZIP code, or check a neighboring ZIP code you also serve.",
  },
  {
    q: "Do you guarantee leads?",
    a: "No. No honest platform can. You are claiming visibility and territory on YPN USA, plus the tools in your plan.",
  },
  {
    q: "Can I start smaller?",
    a: "Yes. Pro is $99/month and Growth is $199/month. Each one locks your ZIP code at your first payment, the same as Exclusive at $299/month.",
  },
] as const;

const H2 = "text-balance text-3xl font-semibold tracking-tight text-slate-900 md:text-4xl";

export default function ClaimYourZipCodePage() {
  return (
    <div className="ypn-light flex min-h-full flex-col bg-white text-slate-900">
      <SiteHeader variant="focused" tone="light" />
      <BreadcrumbSchema items={[{ name: "Home", href: "/" }, { name: "Claim Your ZIP Code", href: CLAIM_PAGE_PATH }]} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdScript(faqJsonLd(FAQ)) }} />
      <SeatProvider>
        <main id="main-content" className="flex-1">
          <section className="border-b border-slate-200 bg-slate-50">
            <div className="mx-auto grid w-full max-w-6xl gap-8 px-4 py-6 sm:px-6 md:py-14 lg:grid-cols-2 lg:items-center lg:gap-12">
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.22em] text-violet-800">YPN USA TERRITORY MAP</p>
                <h1 className="mt-2 text-balance text-4xl font-semibold leading-tight tracking-tight md:mt-3 md:text-5xl lg:text-6xl">Claim Your ZIP Code</h1>
                <p className="mt-3 max-w-xl text-base leading-6 text-slate-800 md:mt-4 md:text-lg md:leading-8">
                  One exclusive Mortgage Loan Officer seat per ZIP code on YPN USA. Check yours in 30 seconds. If it is open, claim it
                  before another Mortgage Loan Officer does. If it is grey, it is gone.
                </p>
                <div className="mt-5 max-w-xl md:mt-7">
                  <SeatChecker />
                </div>
              </div>
              <TerritoryMap />
            </div>
          </section>

          <section aria-labelledby="how-heading" className="mx-auto w-full max-w-6xl px-4 py-14 sm:px-6 md:py-20">
            <h2 id="how-heading" className={H2}>
              How it works
            </h2>
            <ol className="mt-8 grid gap-4 md:grid-cols-3">
              {STEPS.map(([title, body], index) => (
                <li key={title} className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
                  <span aria-hidden className="flex h-10 w-10 items-center justify-center rounded-full bg-violet-700 text-base font-bold text-white">
                    {index + 1}
                  </span>
                  <h3 className="mt-4 text-xl font-semibold">{title}</h3>
                  <p className="mt-2 text-base leading-7 text-slate-700">{body}</p>
                </li>
              ))}
            </ol>
            <div className="mt-10">
              <ShareClaim />
            </div>
          </section>

          <section aria-labelledby="seat-heading" className="border-y border-slate-200 bg-slate-50">
            <div className="mx-auto w-full max-w-6xl px-4 py-14 sm:px-6 md:py-20">
              <h2 id="seat-heading" className={H2}>
                What your seat gets you
              </h2>
              <ul className="mt-6 grid gap-4 text-base leading-7 text-slate-800 md:grid-cols-2 md:gap-x-10">
                {SEAT_BENEFITS.map((item) => (
                  <li key={item} className="flex gap-3">
                    <span aria-hidden className="font-bold text-emerald-700">
                      ✓
                    </span>
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
              {/* Plan names, prices and features come from the pricing page's own list, never retyped here. */}
              <div className="mt-10 grid gap-4 md:grid-cols-3">
                {CURRENT_PAID_TIER_IDS.map((id) => {
                  const plan = getPricingTier(id);
                  return (
                    <div key={id} className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
                      <h3 className="text-xl font-semibold">
                        {plan.name}, {plan.price}/month
                      </h3>
                      <p className="mt-1 text-sm text-slate-700">{plan.tagline}</p>
                      <ul className="mt-4 space-y-2 text-sm leading-6 text-slate-800">
                        {plan.features.map((feature) => (
                          <li key={feature} className="flex gap-2">
                            <span aria-hidden className="text-violet-700">
                              ✓
                            </span>
                            <span>{feature}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  );
                })}
              </div>
              <p className="mt-5 text-sm">
                <Link href="/pricing" className="inline-flex min-h-[44px] items-center font-semibold text-violet-800 underline underline-offset-2">
                  Compare Pro, Growth and Exclusive
                </Link>
              </p>
            </div>
          </section>

          <section aria-labelledby="why-heading" className="mx-auto w-full max-w-3xl px-4 py-14 text-center sm:px-6 md:py-20">
            <h2 id="why-heading" className={H2}>
              When a ZIP code turns grey, it is gone
            </h2>
            <p className="mt-5 text-lg leading-8 text-slate-700">
              Every claim turns a ZIP code grey on the map. Each one has a single paid seat, so once another Mortgage Loan Officer
              claims it, you cannot claim it while their plan is active. Checking is free — waiting is the risk.
            </p>
          </section>

          <section aria-labelledby="faq-heading" className="border-t border-slate-200 bg-slate-50">
            <div className="mx-auto w-full max-w-3xl px-4 py-14 sm:px-6 md:py-20">
              <h2 id="faq-heading" className={H2}>
                Questions
              </h2>
              <div className="mt-8 space-y-3">
                {FAQ.map((item, index) => (
                  <details key={item.q} open={index === 0} className="group rounded-2xl border border-slate-200 bg-white px-5 py-4">
                    <summary className="flex min-h-[44px] cursor-pointer items-center justify-between gap-4 text-base font-semibold marker:content-none">
                      {item.q}
                      <span aria-hidden className="text-xl text-violet-800 transition group-open:rotate-45 motion-reduce:transition-none">
                        +
                      </span>
                    </summary>
                    <p className="pb-2 pt-1 text-base leading-7 text-slate-700">{item.a}</p>
                  </details>
                ))}
              </div>
            </div>
          </section>

          <section aria-labelledby="final-heading" className="border-t border-slate-200 bg-violet-50">
            <div className="mx-auto w-full max-w-3xl px-4 py-14 text-center sm:px-6 md:py-20">
              <h2 id="final-heading" className={H2}>
                Is your ZIP code still open?
              </h2>
              <a
                href={`#${CHECKER_INPUT_ID}`}
                className="mt-7 inline-flex min-h-[52px] items-center justify-center rounded-full bg-emerald-700 px-8 py-3 text-base font-bold text-white shadow-lg shadow-emerald-900/20 transition hover:bg-emerald-800"
              >
                Check My ZIP Code
              </a>
              <p className="mt-8 text-sm font-semibold text-slate-800">YPN USA does not guarantee leads, loan volume, or income.</p>
              <p className="mt-2 text-xs leading-6 text-slate-700">
                YPN Inc. &middot; {AUTHOR_NAME} &middot; Equal Housing Opportunity &middot; Marketing technology only — not a commitment to
                lend.
              </p>
            </div>
          </section>
        </main>
      </SeatProvider>
      <SiteFooter tone="light" />
    </div>
  );
}
