import type { Metadata } from "next";
import Link from "next/link";
import { MoneyBackGuarantee } from "@/components/money-back-guarantee";
import { PlanStepUps } from "@/components/plan-step-ups";
import { SiteHeader } from "@/components/site-header";
import { SiteFooter } from "@/components/site-footer";
import { FounderTrustCard } from "@/components/founder-trust-card";
import { FounderTrustStrip } from "@/components/founder-trust-strip";
import { TestimonialsSection } from "@/components/testimonials-section";
import {
  CURRENT_PAID_TIER_IDS,
  PREPAID_5Y,
  PUBLIC_MONTHLY_PRICE_CENTS,
  PREPAID_5Y_REFUND_WINDOW_DAYS,
  MONEY_BACK_TERMS,
  PREPAID_5Y_YEARS,
  PLAN_ENTITLEMENTS,
  PUBLIC_PRICING_TIERS,
  getPricingTier,
} from "@/lib/pricing";
import { formatUsd } from "@/lib/format";
import { TerritoryClaim } from "@/components/territory-claim";
import { PricingCta } from "@/components/pricing-cta";
import { PricingRoiCalculator } from "@/components/pricing-roi-calculator";
import { Breadcrumbs } from "@/components/seo/breadcrumbs";
import { STRIPE_PLANS, stripePlanCheckoutUrl } from "@/lib/stripe-plans";
import { faqJsonLd, jsonLdScript, marketingMetadata, softwareApplicationJsonLd } from "@/lib/seo";
import { PAGE_SEO } from "@/lib/seo/page-seo";
import { homeTrail } from "@/lib/seo/breadcrumbs";
import { MARKETING_SITE_URL } from "@/lib/site";

export async function generateMetadata(): Promise<Metadata> {
  const origin = MARKETING_SITE_URL;
  return marketingMetadata({
    ...PAGE_SEO.pricing,
    absoluteTitle: true,
    path: "/pricing",
    origin,
  });
}


/** Offered only once their Stripe Payment Links exist (src/lib/stripe-plans.ts). */
const PRO_YEARLY_LIVE = stripePlanCheckoutUrl("pro_yearly") !== null;
const FOUNDING_INTRO_LIVE = stripePlanCheckoutUrl("pro_founding_intro") !== null;
const FOUNDING_INTRO = STRIPE_PLANS.pro_founding_intro.intro!;
const FOUNDING_INTRO_PRICE = formatUsd(FOUNDING_INTRO.priceCents / 100);
const FOUNDING_RENEWAL_PRICE = formatUsd(STRIPE_PLANS.pro_founding_intro.priceCents / 100);
const EXTRA_ZIP_LIVE = stripePlanCheckoutUrl("extra_zip_monthly") !== null;
const PRO_YEARLY_PRICE = formatUsd(STRIPE_PLANS.pro_yearly.priceCents / 100);
const EXTRA_ZIP_PRICES = `${formatUsd(STRIPE_PLANS.extra_zip_monthly.priceCents / 100)} a month or ${formatUsd(STRIPE_PLANS.extra_zip_yearly.priceCents / 100)} a year`;

const PRICING_FAQ = [
  {
    q: "How much does it cost to start?",
    a: "Nothing. Run the Cerebro growth diagnostic and preview borrower intake free, with no credit card. Paid plans are Pro $99/mo, Growth $199/mo, and Exclusive $299/mo. Every paid plan offers a 15-day free trial so you can try the tools. Neither the Free plan nor the trial locks a ZIP code: your ZIP code locks when your first payment goes through.",
  },
  {
    q: "Does the 15-day trial lock my ZIP code?",
    a: `No. The trial lets you try the tools; your ZIP code locks at your first payment. If another loan officer pays for the same ZIP code before you do, it's theirs. To lock your ZIP code today, choose \"Pay now & lock my ZIP code today\" (same monthly price, no trial) or a 5-year plan${PRO_YEARLY_LIVE ? `, or Pro billed yearly at ${PRO_YEARLY_PRICE}` : ""}.`,
  },
  {
    q: "What happens after the 15-day trial?",
    a: "Your card is charged at your plan's monthly rate once the trial ends, and that first payment locks your ZIP code if it's still available. You can cancel anytime before day 15 and you won't be charged.",
  },
  {
    q: "How does the 5-year plan work?",
    a: `You pay once: Pro ${formatUsd(PREPAID_5Y.growth.priceCents / 100)}, Growth ${formatUsd(PREPAID_5Y.pro.priceCents / 100)}, or Exclusive ${formatUsd(PREPAID_5Y.elite.priceCents / 100)}. Your ZIP code is locked to you, and your plan stays active, for ${PREPAID_5Y_YEARS} years from the payment date. Full refund within ${PREPAID_5Y_REFUND_WINDOW_DAYS} days of purchase; no refunds after ${PREPAID_5Y_REFUND_WINDOW_DAYS} days. A refund releases your ZIP code.`,
  },
  {
    q: "Is there a money-back guarantee?",
    a: `Yes, on every paid plan. ${MONEY_BACK_TERMS} Later monthly charges are not refunded, and you can cancel anytime so you're never charged again.`,
  },
  {
    q: "What do I need to get started?",
    a: "A work email. You sign in with a one-time link, with no password, and a five-step setup walks you through your profile, what Cerebro should handle first, where it may act, a safe test with a made-up borrower, and activation, which gives you your borrower page. The safe test contacts nobody. Live lead delivery and outside automations start with a paid plan.",
  },
  ...(FOUNDING_INTRO_LIVE
    ? [
        {
          q: "What is the Founding Member Intro?",
          a: `A new-customer offer on Pro: ${FOUNDING_INTRO_PRICE} for your first month, then ${FOUNDING_RENEWAL_PRICE} a month, cancel anytime. You pay at checkout, so your exclusive ZIP code locks as soon as payment clears. It is for first-time customers only and does not change anyone's existing subscription.`,
        },
      ]
    : []),
  {
    q: "How do borrower inquiries reach me?",
    a: "Borrowers who use your YPN USA pages for your ZIP code talk to Cerebro, which answers their questions and gathers their goal, timeline and contact preference. The inquiry is then handed to you in your dashboard with Cerebro's summary and a drafted follow-up. Cerebro never quotes rates or makes credit decisions; you, the licensed loan officer, take it from there.",
  },
  {
    q: "Are leads or loans guaranteed?",
    a: "No. YPN USA gives you an exclusive ZIP code within YPN USA, local pages and Cerebro to answer and follow up with borrowers, but it does not promise a number of leads, appointments or closed loans. Results depend on your market and how you work the inquiries you get.",
  },
  {
    q: "Can I change plans later?",
    a: "Yes. You can upgrade at any time to add capability. Your included ZIP code carries with you — upgrading buys more automation and priority, not a second ZIP code.",
  },
  {
    q: "Do I keep my leads if I cancel?",
    a: "Yes. Every borrower your AI captures belongs to you, exported and portable, on every plan. Canceling stops new capture and your ZIP code exclusivity — it never takes back what you already own.",
  },
  {
    q: "What's an exclusive ZIP code?",
    a: `One YPN USA loan officer holds a given ZIP code at a time, and borrower inquiries from YPN USA pages for that ZIP code route to them. Exclusivity applies within YPN USA. Each paid plan includes one ZIP code; additional ZIP codes are available as paid add-ons, subject to availability.${EXTRA_ZIP_LIVE ? ` An extra ZIP code is ${EXTRA_ZIP_PRICES}, added from your dashboard.` : ""}`,
  },
];

const PAID_CARD_TRIAL_NOTE = "Free for 15 days, but the trial does NOT lock your ZIP code. Another loan officer who pays first can take it.";

const NO_ZIP_NOTE = "No ZIP code checked yet. Check yours at the top of this page first, or pick an open one right after checkout.";
const PAY_NOW_NOTE = "Charged today at the same monthly price, no trial. Your ZIP code locks to you as soon as payment clears.";

const PREPAID_5Y_TERMS = `Full refund within ${PREPAID_5Y_REFUND_WINDOW_DAYS} days of purchase; no refunds after ${PREPAID_5Y_REFUND_WINDOW_DAYS} days. A refund releases your ZIP code.`;

export default function PricingPage() {
  return (
    <div className="flex min-h-full flex-col bg-[#09081b] text-white">
      <SiteHeader zipCtaHref="#check-zip" />

      <main id="main-content" className="flex-1">
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdScript(softwareApplicationJsonLd()) }} />
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdScript(faqJsonLd(PRICING_FAQ)) }} />
        <section className="relative isolate overflow-hidden">
          <div className="ypn-aurora pointer-events-none absolute inset-0" aria-hidden />
          <div className="relative z-10 mx-auto w-full max-w-4xl px-6 py-16 text-center sm:py-20">
            <Breadcrumbs items={homeTrail({ name: "Pricing", href: "/pricing" })} className="mb-8 flex justify-center" />
            <span className="inline-flex rounded-full border border-white/25 bg-white/10 px-4 py-2 text-[11px] font-semibold uppercase tracking-[0.28em] text-violet-100">
              Pricing
            </span>
            <h1 className="mt-6 text-balance text-4xl font-semibold leading-[1.08] lg:text-5xl">
              Start free. Lock your territory when you&apos;re ready.
            </h1>
            <p className="mx-auto mt-5 max-w-2xl text-lg text-white/85">
              Run the Cerebro growth diagnostic and preview borrower intake free, with no credit card. Live lead delivery starts with a paid subscription.
            </p>
            <p className="mx-auto mt-4 max-w-2xl rounded-2xl border border-amber-300/40 bg-amber-300/10 px-5 py-3 text-base font-medium text-amber-50">
              Only paying locks your ZIP code. The 15-day free trial lets you try the tools, but it does not hold your ZIP code. To lock it today, choose
              &ldquo;Pay now &amp; lock my ZIP code today&rdquo; or a 5-year plan.
            </p>
            <div id="check-zip" className="mx-auto mt-8 max-w-md scroll-mt-24 text-left">
              <TerritoryClaim source="pricing_hero" />
              <p className="mt-3 text-center text-xs text-white/70">
                Checking availability is free &mdash; locking a ZIP code takes your first payment on a paid plan.
              </p>
            </div>
          </div>
        </section>

        <section aria-label="Who you are buying from" className="bg-white pt-8 text-slate-900 sm:pt-10">
          <div className="mx-auto w-full max-w-3xl px-6">
            <FounderTrustCard />
          </div>
        </section>

        {FOUNDING_INTRO_LIVE ? (
          <section id="founding-member" aria-labelledby="founding-heading" className="scroll-mt-24 bg-white pt-16 text-slate-900 sm:pt-20">
            <div className="mx-auto w-full max-w-4xl rounded-3xl border-2 border-violet-600 bg-white px-6 py-8 shadow-lg sm:px-10 sm:py-10">
              <p className="inline-flex rounded-full bg-violet-700 px-3 py-1 text-xs font-bold uppercase tracking-wide text-white">Founding Member Intro</p>
              <h2 id="founding-heading" className="mt-4 text-balance text-3xl font-semibold text-slate-900 lg:text-4xl">
                Lock your exclusive ZIP code for {FOUNDING_INTRO_PRICE}
              </h2>
              <p className="mt-3 max-w-2xl text-lg text-slate-800">
                {FOUNDING_INTRO_PRICE} for your first month on Pro, then {FOUNDING_RENEWAL_PRICE} a month. Cancel anytime. Your ZIP code locks the moment
                payment clears.
              </p>
              <ul className="mt-6 grid gap-4 text-base text-slate-800 sm:grid-cols-3">
                <li className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
                  <strong className="block text-slate-900">One ZIP code, one loan officer</strong>
                  No other loan officer holds your ZIP code within YPN USA, so the borrowers who find your local pages are yours to help.
                </li>
                <li className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
                  <strong className="block text-slate-900">No racing other lenders to the phone</strong>
                  Inquiries from YPN USA pages for your ZIP code go to you, not to a list that several lenders call at once.
                </li>
                <li className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
                  <strong className="block text-slate-900">Cerebro works while you sleep</strong>
                  Cerebro, your AI assistant, answers borrowers 24/7, qualifies them, follows up and hands the ready ones to you. Calendar booking is coming soon.
                </li>
              </ul>
              <div className="mt-8 flex flex-col items-start gap-3">
                <PricingCta
                  tierId="growth"
                  variant="intro"
                  zipLabel={`Lock {zip} for ${FOUNDING_INTRO_PRICE}`}
                  requireZip={{ needZipLabel: "Check your ZIP code to start", checkerHref: "#check-zip" }}
                  noZipNote="Check that your ZIP code is open first, so the one you pay for is the one you lock."
                  noZipNoteClassName="text-sm text-slate-700"
                  className="inline-flex min-h-[52px] items-center justify-center rounded-full bg-violet-700 px-8 py-3 text-base font-semibold text-white transition duration-200 hover:-translate-y-0.5 hover:bg-violet-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-700"
                >
                  Start for {FOUNDING_INTRO_PRICE}
                </PricingCta>
                <p className="max-w-2xl text-sm text-slate-700">
                  New customers only. After your first month Pro renews at {FOUNDING_RENEWAL_PRICE} a month until you cancel. Existing subscriptions do not change.
                  Cerebro never quotes rates or makes credit decisions; you, the licensed loan officer, take every borrower from there. Marketing technology only
                  &mdash; not a commitment to lend.
                </p>
              </div>
            </div>
          </section>
        ) : null}

        <section id="paid-plans" className="scroll-mt-24 bg-white py-16 text-slate-900 sm:py-20">
          <div className="mx-auto w-full max-w-6xl px-6">
            <MoneyBackGuarantee className="mx-auto mb-8 max-w-3xl" />
            <div className="grid gap-6 md:grid-cols-2 xl:grid-cols-4">
              {PUBLIC_PRICING_TIERS.map((tier) => (
                <article
                  key={tier.id}
                  className={`flex min-h-full flex-col rounded-3xl border p-6 transition duration-200 hover:-translate-y-1 md:p-8 ${
                    tier.highlight
                      ? "border-violet-400 bg-[#09081b] text-white shadow-2xl shadow-violet-500/20 ring-2 ring-violet-400/40"
                      : "border-slate-200 bg-white text-slate-900 shadow-sm"
                  }`}
                >
                  {tier.highlight ? (
                    <span className="mb-3 inline-flex w-fit rounded-full bg-amber-400 px-3 py-1 text-[11px] font-bold uppercase tracking-wide text-[#09081b]">
                      Most popular
                    </span>
                  ) : null}
                  <h2 className="text-lg font-semibold">{tier.name}</h2>
                  <p className={`mt-1 text-sm ${tier.highlight ? "text-white/70" : "text-slate-500"}`}>{tier.tagline}</p>
                  <div className="mt-5 flex items-end gap-1">
                    <span className="text-4xl font-bold">{tier.price}</span>
                    <span className={`pb-1 text-sm ${tier.highlight ? "text-white/70" : "text-slate-500"}`}>{tier.cadence}</span>
                  </div>
                  <ul className="mt-6 flex-1 space-y-3 text-sm">
                    {tier.features.map((f) => (
                      <li key={f} className="flex items-start gap-2">
                        <span aria-hidden className={tier.highlight ? "text-amber-300" : "text-violet-600"}>✓</span>
                        <span className={tier.highlight ? "text-white/90" : "text-slate-600"}>{f}</span>
                      </li>
                    ))}
                  </ul>
                  <PricingCta
                    tierId={tier.id}
                    className={`mt-8 inline-flex min-h-[48px] items-center justify-center rounded-full px-6 py-3 text-sm font-semibold transition duration-200 hover:-translate-y-0.5 hover:brightness-105 focus-visible:outline-none focus-visible:ring-2 ${
                      tier.highlight
                        ? "bg-amber-400 text-[#09081b] shadow-lg shadow-amber-500/30"
                        : "bg-[#09081b] text-white"
                    }`}
                    aria-describedby={tier.priceMonthlyCents > 0 ? `trial-note-${tier.id}` : undefined}
                    aria-label={tier.priceMonthlyCents > 0 ? `${tier.cta}, ${tier.name} plan` : undefined}
                  >
                    {tier.cta}
                  </PricingCta>
                  {tier.priceMonthlyCents > 0 ? (
                    <>
                      <p
                        id={`trial-note-${tier.id}`}
                        className={`mt-2 text-center text-xs leading-snug ${tier.highlight ? "text-white/75" : "text-slate-600"}`}
                      >
                        {PAID_CARD_TRIAL_NOTE}
                      </p>
                      <PricingCta
                        tierId={tier.id}
                        variant="pay_now"
                        className={`mt-3 inline-flex min-h-[48px] items-center justify-center rounded-full border-2 px-6 py-3 text-center text-sm font-semibold transition duration-200 hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 ${
                          tier.highlight
                            ? "border-amber-300 text-amber-200 hover:bg-white/10 focus-visible:ring-amber-200"
                            : "border-[#09081b] text-[#09081b] hover:bg-slate-50 focus-visible:ring-violet-500"
                        }`}
                        aria-label={`Pay now & lock my ZIP code today, ${tier.name} plan`}
                        zipLabel="Pay now & lock ZIP code {zip} today"
                        noZipNote={NO_ZIP_NOTE}
                        noZipNoteClassName={`mt-2 text-center text-xs font-semibold leading-snug ${tier.highlight ? "text-amber-200" : "text-amber-800"}`}
                      >
                        Pay now &amp; lock my ZIP code today
                      </PricingCta>
                      <p className={`mt-2 text-center text-xs leading-snug ${tier.highlight ? "text-white/75" : "text-slate-600"}`}>
                        {PAY_NOW_NOTE}
                      </p>
                    </>
                  ) : null}
                  <a
                    href="#check-zip"
                    className={`mt-3 text-center text-xs font-semibold underline-offset-4 transition hover:underline focus-visible:outline-none focus-visible:ring-2 ${
                      tier.highlight ? "text-white/75 focus-visible:ring-violet-300" : "text-violet-700 focus-visible:ring-violet-500"
                    }`}
                  >
                    Check ZIP code availability first
                  </a>
                </article>
              ))}
            </div>
            <div className="mt-8 flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-sm text-slate-600">
              {["Free plan needs no card (no ZIP code lock)", "Cancel anytime", "You keep every lead you capture"].map((item) => (
                <span key={item} className="flex items-center gap-1.5">
                  <span aria-hidden className="text-emerald-600">✓</span>
                  {item}
                </span>
              ))}
            </div>
            <p className="mt-4 text-center text-xs text-slate-600">
              ZIP code availability is limited: the first loan officer to pay for a ZIP code locks it. Prices shown are launch rates.
            </p>
            <div className="mx-auto mt-8 max-w-3xl rounded-2xl border border-slate-200 bg-slate-50 p-5 text-sm leading-6 text-slate-700" aria-label="Other ways to pay and what costs extra">
              <h3 className="text-base font-semibold text-slate-900">The full cost, in one place</h3>
              <ul className="mt-2 list-disc space-y-1 pl-5">
                <li>Each paid plan includes one exclusive ZIP code. Plans are billed monthly at the prices above.</li>
                {FOUNDING_INTRO_LIVE ? (
                  <li>
                    New customers can start Pro with the Founding Member Intro: {FOUNDING_INTRO_PRICE} for the first month, then {FOUNDING_RENEWAL_PRICE} a month.
                  </li>
                ) : null}
                {PRO_YEARLY_LIVE ? <li>Pro can be billed yearly instead: {PRO_YEARLY_PRICE} a year.</li> : null}
                {EXTRA_ZIP_LIVE ? <li>Each extra ZIP code is a separate add-on: {EXTRA_ZIP_PRICES}.</li> : null}
                <li>Or pay once for 5 years, with the ZIP code locked for the whole term (see the 5-year prices below).</li>
              </ul>
              <p className="mt-3 text-xs text-slate-600">Payments are processed by Stripe. Prices are in US dollars.</p>
            </div>
          </div>
        </section>

        {/* 5-YEAR PREPAID */}
        <section aria-labelledby="prepaid-5y-heading" className="bg-slate-50 py-16 text-slate-900 sm:py-20">
          <div className="mx-auto w-full max-w-6xl px-6">
            <div className="mx-auto max-w-2xl text-center">
              <p className="text-xs font-semibold uppercase tracking-[0.3em] text-violet-700">5-year exclusive</p>
              <h2 id="prepaid-5y-heading" className="mt-3 text-3xl font-semibold lg:text-4xl">
                Lock your ZIP code for {PREPAID_5Y_YEARS} years with one payment
              </h2>
              <p className="mt-4 text-base text-slate-600">
                Same plans, paid once. Your ZIP code locks the day you pay and stays yours for {PREPAID_5Y_YEARS} years.
              </p>
            </div>
            <div className="mt-10 grid gap-6 md:grid-cols-3">
              {CURRENT_PAID_TIER_IDS.map((tierId) => {
                const tier = getPricingTier(tierId);
                const plan = PREPAID_5Y[tierId];
                return (
                  <article key={tierId} className="flex flex-col rounded-3xl border border-slate-200 bg-white p-6 shadow-sm md:p-8">
                    <h3 className="text-lg font-semibold">{tier.name} &middot; 5 years</h3>
                    <div className="mt-4 flex items-end gap-1">
                      <span className="text-4xl font-bold">{formatUsd(plan.priceCents / 100)}</span>
                      <span className="pb-1 text-sm text-slate-500">one-time</span>
                    </div>
                    <p className="mt-2 text-sm text-slate-600">
                      vs {formatUsd(plan.monthlyEquivalentCents / 100)} paid monthly &mdash; save about a third
                    </p>
                    <ul className="mt-5 flex-1 space-y-2 text-sm text-slate-700">
                      <li className="flex items-start gap-2">
                        <span aria-hidden className="text-violet-600">✓</span>
                        <span>ZIP code locked to you for {PREPAID_5Y_YEARS} years from payment</span>
                      </li>
                      <li className="flex items-start gap-2">
                        <span aria-hidden className="text-violet-600">✓</span>
                        <span>Everything in {tier.name}, for {PREPAID_5Y_YEARS} years</span>
                      </li>
                    </ul>
                    <PricingCta
                      tierId={tierId}
                      variant="prepaid_5y"
                      aria-describedby="prepaid-5y-terms"
                      zipLabel={`Lock ZIP code {zip} for ${PREPAID_5Y_YEARS} years`}
                      noZipNote={NO_ZIP_NOTE}
                      noZipNoteClassName="mt-2 text-center text-xs font-semibold leading-snug text-amber-800"
                      className="mt-6 inline-flex min-h-[48px] items-center justify-center rounded-full bg-[#09081b] px-6 py-3 text-center text-sm font-semibold text-white transition duration-200 hover:-translate-y-0.5 hover:brightness-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500"
                    >
                      Lock my ZIP code for {PREPAID_5Y_YEARS} years
                    </PricingCta>
                  </article>
                );
              })}
            </div>
            <p id="prepaid-5y-terms" className="mx-auto mt-6 max-w-2xl text-center text-sm text-slate-600">
              {PREPAID_5Y_TERMS} See the{" "}
              <Link href="/terms-of-service" className="font-semibold text-violet-700 underline underline-offset-2">
                Terms of Service
              </Link>
              .
            </p>
          </div>
        </section>

        {PRO_YEARLY_LIVE ? (
          <section aria-labelledby="pro-yearly-heading" className="bg-white pt-16 text-slate-900 sm:pt-20">
            <div className="mx-auto flex w-full max-w-3xl flex-col items-center gap-4 rounded-3xl border border-violet-200 bg-violet-50 px-6 py-8 text-center sm:px-10">
              <p className="text-xs font-semibold uppercase tracking-[0.3em] text-violet-700">Pro, billed yearly</p>
              <h2 id="pro-yearly-heading" className="text-2xl font-semibold lg:text-3xl">
                {PRO_YEARLY_PRICE} a year: two months free, ZIP code locked today
              </h2>
              <p className="max-w-xl text-sm text-slate-600">
                Everything in Pro for {formatUsd((PUBLIC_MONTHLY_PRICE_CENTS.growth * 12) / 100)} worth of monthly billing.
                Your ZIP code locks the day you pay. Renews yearly; cancel anytime.
              </p>
              <PricingCta
                tierId="growth"
                variant="yearly"
                className="inline-flex min-h-[48px] items-center justify-center rounded-full bg-[#09081b] px-6 py-3 text-sm font-semibold text-white transition duration-200 hover:-translate-y-0.5 hover:brightness-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500"
              >
                Get Pro yearly for {PRO_YEARLY_PRICE}
              </PricingCta>
              {EXTRA_ZIP_LIVE ? (
                <p className="text-xs text-slate-600">Need more than one ZIP code? Add one for {EXTRA_ZIP_PRICES} from your dashboard.</p>
              ) : null}
            </div>
          </section>
        ) : null}

        {/* ROI */}
        <section aria-labelledby="roi-heading" className="bg-white py-16 text-slate-900 sm:py-20">
          <div className="mx-auto w-full max-w-5xl px-6">
            <div className="mx-auto max-w-2xl text-center">
              <p className="text-xs font-semibold uppercase tracking-[0.3em] text-violet-700">Do the math</p>
              <h2 id="roi-heading" className="mt-3 text-3xl font-semibold lg:text-4xl">
                One extra closed loan pays for YPN many times over
              </h2>
              <p className="mt-4 text-base text-slate-600">
                Enter your own numbers to compare one year&apos;s extra commission with what each plan costs per year.
              </p>
            </div>
            <div className="mt-10">
              <PricingRoiCalculator />
            </div>
            <p className="mt-6 text-center text-sm text-slate-700">
              Prefer to start from loan size and basis points?{" "}
              <Link href="/roi" className="font-semibold text-violet-700 underline">
                Use the loans-to-cover calculator
              </Link>
              .
            </p>
          </div>
        </section>

        {/* COMPARISON TABLE */}
        <section id="compare" className="scroll-mt-20 bg-[#0d0b26] py-16 sm:py-20">
          <div className="mx-auto w-full max-w-5xl px-6">
            <div className="mx-auto max-w-2xl text-center">
              <p className="text-xs font-semibold uppercase tracking-[0.3em] text-violet-300">Compare plans</p>
              <h2 className="mt-3 text-3xl font-semibold lg:text-4xl">What each step up adds</h2>
              <p className="mt-3 text-white/70">Each plan includes everything in the one before it, plus:</p>
            </div>
            <div className="mt-10">
              <PlanStepUps />
            </div>
            <h3 className="mt-14 text-center text-2xl font-semibold">Every feature, plan by plan</h3>
            <div className="mt-8 overflow-x-auto rounded-3xl border border-white/10">
              <table className="w-full min-w-[640px] border-collapse text-sm">
                <thead>
                  <tr className="bg-white/5 text-left text-xs font-semibold uppercase tracking-wide text-white/60">
                    <th className="px-5 py-4">Feature</th>
                    <th className="px-5 py-4 text-center">Free</th>
                    <th className="px-5 py-4 text-center text-violet-200">Pro</th>
                    <th className="px-5 py-4 text-center">Growth</th>
                    <th className="px-5 py-4 text-center">Exclusive</th>
                  </tr>
                </thead>
                <tbody>
                  {PLAN_ENTITLEMENTS.map((row) => (
                    <tr key={row.label} className="border-t border-white/10">
                      <td className="px-5 py-3 text-white/80">{row.label}</td>
                      <td className="px-5 py-3 text-center text-white/60">{row.free}</td>
                      <td className="px-5 py-3 text-center text-emerald-300">{row.growth}</td>
                      <td className="px-5 py-3 text-center text-white/60">{row.pro}</td>
                      <td className="px-5 py-3 text-center text-white/60">{row.elite}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </section>

        <FounderTrustStrip />
        <TestimonialsSection tone="dark" />

        {/* FAQ */}
        <section className="bg-slate-50 py-16 text-slate-900 sm:py-20">
          <div className="mx-auto w-full max-w-3xl px-6">
            <h2 className="text-center text-3xl font-semibold lg:text-4xl">Pricing questions</h2>
            <div className="mt-10 space-y-4">
              {PRICING_FAQ.map((item) => (
                <details key={item.q} className="group rounded-2xl border border-slate-200 bg-white p-5 [&_summary]:cursor-pointer">
                  <summary className="flex items-center justify-between text-base font-semibold text-slate-900 marker:content-none">
                    {item.q}
                    <span aria-hidden className="ml-4 text-violet-600 transition group-open:rotate-45">＋</span>
                  </summary>
                  <p className="mt-3 text-sm leading-relaxed text-slate-600">{item.a}</p>
                </details>
              ))}
            </div>
          </div>
        </section>

        {/* FINAL CTA */}
        <section className="relative isolate overflow-hidden bg-[#09081b] py-20">
          <div className="ypn-aurora pointer-events-none absolute inset-0" aria-hidden />
          <div className="relative z-10 mx-auto max-w-3xl px-6 text-center">
            <h2 className="text-3xl font-semibold lg:text-4xl">Lock your ZIP code before a competitor does.</h2>
            <p className="mt-4 text-lg text-white/85">
              Check availability free. Paying locks your ZIP code today. The 15-day trial lets you try the tools first, but it does not lock your ZIP
              code.
            </p>
            <a
              href="#check-zip"
              className="mt-8 inline-flex items-center justify-center rounded-full bg-amber-400 px-8 py-4 text-base font-semibold text-[#09081b] shadow-xl shadow-amber-500/30 transition duration-200 hover:-translate-y-0.5 hover:brightness-105 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-200"
            >
              Check your ZIP code — free
            </a>
          </div>
        </section>
      </main>

      <SiteFooter />
    </div>
  );
}
