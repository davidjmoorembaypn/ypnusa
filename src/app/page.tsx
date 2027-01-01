import Link from "next/link";
import type { Metadata } from "next";
import { TerritoryClaim } from "@/components/territory-claim";
import { HeroVideo } from "@/components/homepage/HeroVideo";
import { HowItWorks } from "@/components/homepage/how-it-works";
import { TestimonialsSection } from "@/components/testimonials-section";
import { SiteHeader } from "@/components/site-header";
import { SiteFooter } from "@/components/site-footer";
import { freeSignupHref } from "@/lib/checkout";
import { FaqAccordion } from "@/components/homepage/faq-accordion";
import { StickyZipBar } from "@/components/homepage/sticky-zip-bar";
import { TrackedAnchor } from "@/components/homepage/tracked-anchor";
import { EYEBROW, H2 } from "@/components/homepage/ui";
import { YouTubeFacade } from "@/components/youtube-facade";
import { EXPLAINER_VIDEO, explainerVideoJsonLd } from "@/lib/explainer-video";
import { FOUNDER_ID, faqJsonLd, jsonLdScript, liveHeadline, marketingMetadata, softwareApplicationJsonLd } from "@/lib/seo";
import { PAGE_SEO } from "@/lib/seo/page-seo";
import { MARKETING_SITE_URL } from "@/lib/site";
import { HOMEPAGE_HEADLINE } from "@/lib/homepage-copy";
import { AUTHOR_NAME } from "@/lib/author";
import { FOUNDER_LICENSE } from "@/lib/founder-license";
import { MONEY_BACK_TERMS } from "@/lib/pricing";
import { MoneyBackGuarantee } from "@/components/money-back-guarantee";
import { HomePricing } from "@/components/homepage/home-pricing";
import { CerebroSandbox } from "@/components/homepage/cerebro-sandbox";
import { sampleOpenHouse, samplePastClients } from "@/lib/sandbox-samples";

export async function generateMetadata(): Promise<Metadata> {
  return marketingMetadata({ ...PAGE_SEO.home, path: "/", absoluteTitle: true });
}

const NEVER = [
  "Offer or lock rates",
  "Make credit decisions",
  "Give legal or tax advice",
  "Send a borrower to another lender",
];

/** Proof strip under the hero. Every figure restates FOUNDER_CREDENTIALS and, once verified, his license. */
const HERO_PROOF: ReadonlyArray<[string, string]> = [
  ["Experience", "25+ years"],
  ["Loans closed", "1,000+"],
  ["Formerly", "Chase & Wells Fargo"],
  ...(FOUNDER_LICENSE.nmlsLabel ? [["Licensed", FOUNDER_LICENSE.nmlsLabel] as [string, string]] : []),
];

/** Trust row under the hero copy. Every line restates terms already on /pricing. */
const HERO_TRUST = [
  "1 loan officer per ZIP code within YPN USA",
  "15-day free trial on paid plans",
  "ZIP code locks at your first payment",
] as const;

/** Guides and pages the homepage links to, for visitors and for search. */
const LEARN_MORE: ReadonlyArray<[string, string]> = [
  ["What Cerebro does", "/cerebro"],
  ["Features", "/features"],
  ["Compare plans", "/pricing"],
  ["Find your market", "/loan-officers"],
  ["Mortgage lead generation and ZIP code territory", "/topics/exclusive-mortgage-leads"],
  ["Loan officer leads, ranked", "/blog/mortgage-lead-channels-ranked-for-2026"],
  ["Loan officer marketing guides", "/topics/loan-officer-marketing"],
  ["Local SEO for loan officers", "/topics/local-seo-for-loan-officers"],
  ["Mortgage CRM and AI guides", "/topics/ai-lead-automation"],
  ["Free loan officer income calculator", "/tools/loan-officer-income-calculator"],
  ["Full ROI calculator", "/roi"],
  ["About David", "/about"],
];

const FAQ = [
  {
    q: "What is YPN USA and who is it built for?",
    a: "YPN USA is an AI mortgage marketing and lead generation platform built for licensed Mortgage Loan Officers (MLOs) who want to own their local market rather than buy shared leads. Each paid plan includes an exclusive ZIP code, a local page for it and Cerebro, an AI assistant that answers and qualifies borrowers 24/7.",
  },
  {
    q: "What is Cerebro?",
    a: "Cerebro is YPN USA's AI inside sales agent (ISA) for mortgage loan officers. An inside sales agent is the person who answers new inquiries, asks the first questions and passes the ready ones on; Cerebro does that with AI. On your pages it answers borrower questions 24/7, qualifies them and hands the ready ones to you. Inside your dashboard it builds your growth plan, works your pipeline and drafts your marketing. It assists you as the licensed loan officer and never replaces you.",
  },
  {
    q: "How does the exclusive ZIP code territory model work?",
    a: "Each paid plan includes one 5-digit ZIP code. It locks to you at your first payment, and while you hold it no other YPN USA loan officer can claim it, so you never compete with another YPN USA lender for that ZIP code's traffic or leads. Borrower inquiries from YPN USA pages for that ZIP code route to you. Exclusivity applies within YPN USA; other lenders can still market in your area.",
  },
  {
    q: "Do I keep my leads if I switch brokerages?",
    a: "Yes. Borrowers Cerebro captures for you are recorded under your account and stay yours on every plan, including if you move to another company.",
  },
  {
    q: "Which loan programs can Cerebro talk borrowers through?",
    a: "Cerebro explains how FHA, VA, conventional, DSCR, HELOC, refinance and jumbo loans generally work, in plain language, and asks the questions a loan officer would ask about goal, timeline, price range and area. It never quotes or locks rates and never makes credit decisions: every borrower is handed to you, the licensed loan officer, to confirm what fits.",
  },
  {
    q: "How is YPN USA different from buying shared mortgage leads?",
    a: "Shared lead vendors often sell the same lead to several lenders, usually priced per lead, and you chase it yourself. With YPN USA each ZIP code goes to one YPN USA loan officer, Cerebro answers and qualifies borrowers on your pages 24/7, and borrowers it captures for you stay yours if you change companies. Exclusivity applies within YPN USA; other lenders can still market in your area.",
  },
  {
    q: "Is YPN USA a lender?",
    a: "No. YPN USA (YPN Inc.) is a marketing technology platform for licensed mortgage loan officers. It is not a lender, does not quote or lock rates and does not make credit decisions, and nothing on the site is a commitment to lend. Every borrower is handed to you, the licensed loan officer.",
  },
  {
    q: "How much does it cost to start?",
    a: "Nothing. Run Cerebro’s free growth diagnostic and preview borrower intake with no credit card. Live lead delivery starts with a paid subscription. Paid plans are Pro $99/mo, Growth $199/mo and Exclusive $299/mo, and every paid plan offers a 15-day free trial so you can try the tools. Neither the Free plan nor the trial locks a ZIP code: it locks at your first payment. You can cancel anytime in the Billing Portal.",
  },
  {
    q: "Is there a money-back guarantee?",
    a: `Yes, on every paid plan. ${MONEY_BACK_TERMS}`,
  },
  {
    q: "Where is YPN USA located and what areas do you serve?",
    a: "YPN USA is headquartered at 247 N L St in Dinuba, California, and serves licensed Mortgage Loan Officers nationwide across the United States.",
  },
];

/** WebPage node for the homepage, tied to the site-wide Organization and WebSite nodes in layout.tsx. */
const HOME_WEBPAGE_JSON_LD = {
  "@context": "https://schema.org",
  "@type": "WebPage",
  "@id": `${MARKETING_SITE_URL}/#webpage`,
  url: `${MARKETING_SITE_URL}/`,
  name: PAGE_SEO.home.title,
  description: PAGE_SEO.home.description,
  isPartOf: { "@id": `${MARKETING_SITE_URL}/#website` },
  about: { "@id": `${MARKETING_SITE_URL}/#app` },
  author: { "@type": "Person", "@id": FOUNDER_ID, name: AUTHOR_NAME },
  primaryImageOfPage: { "@type": "ImageObject", url: `${MARKETING_SITE_URL}/assets/hero/hero-poster-v1-1600.webp` },
  /** Bump when the homepage's visible content changes. */
  dateModified: "2026-12-31",
  inLanguage: "en-US",
};

/** Apple-style quiet text link with a chevron, used instead of extra buttons. */
const TEXT_LINK = "inline-flex min-h-11 items-center text-base font-semibold text-violet-800 hover:text-violet-950 hover:underline";

export default function Home() {
  return (
    // pb reserves room for the sticky ZIP bar, so it never covers the last line of the footer.
    <div className="ypn-light flex min-h-full flex-col overflow-x-clip bg-slate-50 pb-[4.5rem] text-slate-900">
      <SiteHeader tone="light" zipCtaHref="#claim" zipCtaOnPhones={false} />

      <main id="main-content" className="bg-white">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdScript(HOME_WEBPAGE_JSON_LD) }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdScript(softwareApplicationJsonLd()) }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdScript(faqJsonLd(FAQ)) }} />

      {/* HERO: the neighborhood video fills the whole section and plays behind the copy
          (a portrait loop on phones). A graded scrim keeps the side with the copy dark and
          the houses clear, and a light text shadow backs it up; the ink fill shows only
          until the poster paints. The ZIP code checker is the page's one main action. */}
      <section id="hero" className="relative isolate overflow-hidden bg-[#070a1a]">
        <div className="absolute inset-0 -z-10">
          <HeroVideo />
          <div aria-hidden className="ypn-hero-overlay pointer-events-none absolute inset-0" />
        </div>
        <div className="mx-auto grid w-full max-w-7xl grid-cols-[minmax(0,1fr)] items-center gap-8 px-5 pb-14 pt-12 sm:px-8 sm:py-20 lg:min-h-[42rem] lg:grid-cols-[minmax(0,1fr)_27rem] lg:gap-x-16 lg:px-14 lg:py-28">
          <div data-cerebro-avoid="" className="max-w-xl [text-shadow:0_1px_2px_rgb(2_6_23/0.6),0_2px_14px_rgb(2_6_23/0.45)]">
            <p className="text-sm font-semibold text-violet-100">For licensed mortgage loan officers</p>
            <h1 className="mt-3 text-balance text-[2rem] font-semibold leading-[1.1] tracking-tight text-white sm:text-[2.6rem] lg:text-5xl lg:leading-[1.06]">
              {liveHeadline("/") ?? HOMEPAGE_HEADLINE}
            </h1>
            <p className="mt-5 max-w-lg text-lg leading-8 text-white/90">
              Cerebro answers borrowers on your pages around the clock, asks what you would ask and hands the ready ones to you. Each ZIP code belongs to one YPN USA loan officer.
            </p>
            <TrackedAnchor
              href={freeSignupHref("home")}
              cta="hero_start_free"
              className="mt-4 inline-flex min-h-11 items-center font-semibold text-white underline decoration-white/40 underline-offset-4 hover:decoration-white"
            >
              Or try Cerebro free, no card &rsaquo;
            </TrackedAnchor>
          </div>

          <div id="claim" className="relative w-full max-w-md scroll-mt-24 rounded-[1.9rem] border border-white/25 bg-white/10 p-1.5 shadow-2xl shadow-black/40 backdrop-blur-sm lg:justify-self-end">
            {/* Older links across the site point at /#territories; they land on this ZIP code check. */}
            <span id="territories" aria-hidden className="absolute -top-24" />
            <TerritoryClaim source="hero" />
            <div className="px-3 pb-2 pt-3 text-white [text-shadow:0_1px_2px_rgb(2_6_23/0.6)]">
              <p className="text-[13px] font-semibold text-white/90">{HERO_TRUST.join(" · ")}</p>
              <p className="mt-2 text-xs font-semibold uppercase tracking-[0.16em] text-violet-100">Built by {AUTHOR_NAME}, a working loan officer</p>
              <ul className="mt-1.5 flex flex-wrap gap-x-3 gap-y-1 text-[13px] font-semibold" aria-label="Founder credentials">
                {HERO_PROOF.map(([label, value], i) => (
                  <li key={label} className="flex items-center gap-3">
                    {i > 0 ? <span aria-hidden className="text-white/40">·</span> : null}
                    {label === "Licensed" ? (
                      <a href={FOUNDER_LICENSE.nmlsUrl} target="_blank" rel="noopener noreferrer" className="underline decoration-white/40 underline-offset-2 hover:decoration-white">
                        {value}
                      </a>
                    ) : (
                      <span>{label === "Formerly" ? `Formerly ${value}` : label === "Loans closed" ? `${value} loans closed` : `${value} experience`}</span>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      </section>

      {/* LIVE CEREBRO: the demo opens on a finished example and shows what Cerebro does. */}
      <section id="cerebro" className="scroll-mt-24 bg-white py-20 md:py-28">
        <div className="mx-auto w-full max-w-6xl px-5 sm:px-6">
          <div className="mx-auto max-w-2xl text-center">
            <p className={EYEBROW}>Cerebro, live</p>
            <h2 className={`mt-3 ${H2}`}>From a borrower&rsquo;s first question to your next call.</h2>
            <p className="mt-5 text-lg leading-8 text-slate-600">
              Play a borrower and Cerebro answers live. Then see it find past clients worth a call, and turn an open house into conversations. All the people and homes are made up.
            </p>
          </div>
          <div className="mt-12">
            <CerebroSandbox pastClients={samplePastClients()} openHouse={sampleOpenHouse()} />
          </div>
          <ul className="mx-auto mt-10 flex max-w-3xl flex-wrap items-center justify-center gap-x-5 gap-y-2" aria-label="What Cerebro never does">
            {NEVER.map((item) => (
              <li key={item} className="flex items-center gap-1.5 text-sm text-slate-600">
                <span aria-hidden className="font-bold text-rose-700">✕</span>
                Never: {item.charAt(0).toLowerCase() + item.slice(1)}
              </li>
            ))}
          </ul>
          <p className="mt-8 text-center">
            <Link href="/cerebro" className={TEXT_LINK}>
              Meet Cerebro &rsaquo;
            </Link>
          </p>
        </div>
      </section>

      <HowItWorks />

      {/* BUILT BY A LOAN OFFICER (+ explainer video) */}
      <section id="how-it-works-video" className="bg-white py-20 md:py-28">
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdScript(explainerVideoJsonLd()) }} />
        <div className="mx-auto w-full max-w-5xl px-5 sm:px-6">
          <div className="mx-auto max-w-2xl text-center">
            <p className={EYEBROW}>Built by a loan officer</p>
            <h2 className={`mt-3 ${H2}`}>Built by a 25-year loan officer.</h2>
            <p className="mt-5 text-lg leading-8 text-slate-600">
              {AUTHOR_NAME} has closed over 1,000 home loans in 25 years, including time at Wells Fargo and JPMorgan Chase, and built YPN USA for loan officers who want to own their local market instead of buying shared leads.
            </p>
          </div>
          <figure className="mx-auto mt-12 max-w-4xl">
            <YouTubeFacade videoId={EXPLAINER_VIDEO.id} title={EXPLAINER_VIDEO.title} tone="light" />
            <figcaption className="mt-3 text-center text-sm text-slate-600">
              <span className="font-semibold text-slate-900">Watch: {EXPLAINER_VIDEO.title}.</span> David explains why holding a
              ZIP code that is exclusive within YPN USA beats renting clicks and shared leads.
            </figcaption>
          </figure>
          <p className="mt-8 flex flex-wrap items-center justify-center gap-x-6 gap-y-2">
            <Link href="/about" className={TEXT_LINK}>
              About David &rsaquo;
            </Link>
            <Link href="/book" className={TEXT_LINK}>
              Read David&rsquo;s book, free &rsaquo;
            </Link>
            <Link href="/consultation" className={TEXT_LINK}>
              Talk to the founder &rsaquo;
            </Link>
          </p>
        </div>
      </section>

      {/* PLANS */}
      <section id="pricing" className="bg-slate-50 py-20 md:py-28">
        <div className="mx-auto w-full max-w-6xl px-5 sm:px-6">
          <div className="mx-auto max-w-2xl text-center">
            <p className={EYEBROW}>Pricing</p>
            <h2 className={`mt-3 ${H2}`}>Simple pricing: $0, $99, $199 or $299 a month</h2>
            <p className="mt-5 text-lg leading-8 text-slate-600">
              Start free, or try any paid plan free for 15 days. Each paid plan includes one exclusive ZIP code within YPN USA,
              locked at your first payment.
            </p>
          </div>
          <div className="mt-12">
            <HomePricing />
          </div>
          <MoneyBackGuarantee className="mx-auto mt-10 max-w-3xl" />
          <p className="mt-8 flex flex-wrap items-center justify-center gap-x-6 gap-y-2">
            <Link href="/pricing" className={TEXT_LINK}>
              Compare plans &rsaquo;
            </Link>
            <Link href="/roi" className={TEXT_LINK}>
              Full ROI calculator &rsaquo;
            </Link>
          </p>
        </div>
      </section>

      <TestimonialsSection />

      {/* FAQ */}
      <section className="bg-white py-20 md:py-28">
        <div className="mx-auto w-full max-w-3xl px-5 sm:px-6">
          <h2 className={`text-center ${H2}`}>Questions loan officers ask</h2>
          <div className="mt-12">
            <FaqAccordion items={FAQ} />
          </div>
        </div>
      </section>

      {/* LEARN MORE: guides and pages the sections above used to link to, kept in one quiet list. */}
      <nav aria-labelledby="learn-more-heading" className="border-t border-slate-200 bg-white py-12">
        <div className="mx-auto w-full max-w-5xl px-5 sm:px-6">
          <h2 id="learn-more-heading" className="text-sm font-semibold text-slate-900">
            Learn more
          </h2>
          <ul className="mt-4 grid grid-cols-2 gap-x-6 gap-y-2 text-[13px] sm:text-sm lg:grid-cols-3">
            {LEARN_MORE.map(([label, href]) => (
              <li key={href}>
                <Link href={href} className="text-slate-600 hover:text-slate-900 hover:underline">
                  {label}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      </nav>
      </main>

      <SiteFooter tone="light" />

      <StickyZipBar heroId="hero" />
    </div>
  );
}
