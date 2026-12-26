import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { Breadcrumbs } from "@/components/seo/breadcrumbs";
import { FOUNDER_ID, jsonLdScript, marketingMetadata } from "@/lib/seo";
import { PAGE_SEO } from "@/lib/seo/page-seo";
import { homeTrail } from "@/lib/seo/breadcrumbs";
import { founderPersonJsonLd } from "@/lib/seo/founder-credentials";
import { SiteHeader } from "@/components/site-header";
import { SiteFooter } from "@/components/site-footer";
import {
  AUTHOR_NAME,
  AUTHOR_PROFILES,
  AI_BOOK,
  AI_BOOK_PRICE_LINE,
  AMAZON_ASSOCIATE_DISCLOSURE,
  BOOK_AMAZON_URL,
} from "@/lib/author";
import { FOUNDER_LICENSE } from "@/lib/founder-license";
import { MARKETING_SITE_URL } from "@/lib/site";

export async function generateMetadata(): Promise<Metadata> {
  const origin = MARKETING_SITE_URL;
  return marketingMetadata({
    ...PAGE_SEO.about,
    absoluteTitle: true,
    path: "/about",
    origin,
  });
}

const CREDENTIALS: Array<[string, string]> = [
  ["Education", "MBA, California State University, Fresno"],
  ["Experience", "25+ years as a loan officer, formerly with Wells Fargo and JPMorgan Chase; over 1,000 home loans closed"],
  ...(FOUNDER_LICENSE.label ? [["Licensing", FOUNDER_LICENSE.label] as [string, string]] : []),
  ["Author", `Author of several books on mortgage and real estate, including ${AI_BOOK.shortTitle} (2026)`],
  ["Founder", "YPN USA and ToInvested.com"],
];

export default async function AboutPage() {
  const origin = MARKETING_SITE_URL;
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "ProfilePage",
    "@id": `${origin}/about#profile`,
    url: `${origin}/about`,
    name: `${AUTHOR_NAME} — Mortgage Expert & Author`,
    // Always the marketing-site entity id (see layout.tsx's @graph) — this is
    // the canonical Person node regardless of which host served this page.
    mainEntity: { "@id": FOUNDER_ID },
  };
  const bookJsonLd = {
    "@context": "https://schema.org",
    "@type": "Book",
    "@id": `${origin}/about#book-ai-powered-real-estate`,
    name: AI_BOOK.title,
    alternateName: AI_BOOK.shortTitle,
    author: { "@id": FOUNDER_ID },
    publisher: { "@type": "Organization", name: AI_BOOK.publisher },
    datePublished: AI_BOOK.datePublished,
    inLanguage: "en",
    bookFormat: "https://schema.org/EBook",
    isPartOf: { "@type": "BookSeries", name: AI_BOOK.series },
    image: `${origin}${AI_BOOK.cover}`,
    url: `https://www.amazon.com/dp/${AI_BOOK.asin}`,
    identifier: { "@type": "PropertyValue", propertyID: "ASIN", value: AI_BOOK.asin },
    offers: {
      "@type": "Offer",
      price: AI_BOOK.kindlePrice,
      priceCurrency: "USD",
      availability: "https://schema.org/InStock",
      url: `https://www.amazon.com/dp/${AI_BOOK.asin}`,
    },
  };
  return (
    <>
      <SiteHeader />
      <main id="main-content" className="bg-[#09081b] text-white">
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdScript(founderPersonJsonLd()) }} />
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(bookJsonLd) }} />
        <div className="mx-auto grid w-full max-w-5xl gap-10 px-4 py-16 sm:px-6 md:grid-cols-[minmax(0,1fr)_260px] md:py-20">
          <div>
            <Breadcrumbs items={homeTrail({ name: "About", href: "/about" })} className="mb-6" />
            <p className="text-xs font-semibold uppercase tracking-[0.3em] text-violet-300">About the founder</p>
            <h1 className="mt-3 text-balance text-3xl font-semibold leading-tight sm:text-4xl">David Jonathan Moore, MBA</h1>
            <p className="mt-2 text-lg font-semibold text-white">Founder and CEO, YPN INC (YPN USA)</p>
            <p className="text-sm text-white/70">Dinuba, California</p>
            <p className="mt-5 text-lg text-white/85">
              I have been a mortgage loan officer for more than 25 years and have closed over 1,000 home loans,
              including time at Wells Fargo and JPMorgan Chase. I hold an MBA from California State University,
              Fresno.{FOUNDER_LICENSE.nmlsLabel ? ` ${FOUNDER_LICENSE.nmlsLabel}.` : ""}
            </p>
            <p className="mt-4 text-white/80">
              I started YPN USA because loan officers keep paying for leads that are sold to five other people at
              the same time. YPN USA works the other way: one loan officer per ZIP code. While you hold a ZIP code,
              borrower inquiries from YPN USA&rsquo;s pages for that area go to you and nobody else.
            </p>
            <p className="mt-4 text-white/80">
              Cerebro, our AI assistant, answers borrowers at any hour, asks the questions you would ask first, and
              hands you a prepared conversation. It never quotes a rate and never makes a credit decision. That
              stays with you.
            </p>
            <p className="mt-4 text-white/80">
              I also write about real estate and mortgage marketing, and I build tools for real estate investors at{" "}
              <a href="https://toinvested.com" target="_blank" rel="noopener noreferrer" className="text-violet-300 underline hover:text-violet-200">
                ToInvested.com
              </a>
              .
            </p>

            <h2 className="mt-12 text-2xl font-semibold">Credentials</h2>
            <dl className="mt-4 divide-y divide-white/10 rounded-2xl border border-white/10 bg-white/5">
              {CREDENTIALS.map(([label, value]) => (
                <div key={label} className="grid gap-1 px-5 py-4 sm:grid-cols-[140px_1fr]">
                  <dt className="text-xs font-semibold uppercase tracking-wide text-white/70">{label}</dt>
                  <dd className="text-sm text-white/85">{value}</dd>
                </div>
              ))}
            </dl>
            {FOUNDER_LICENSE.nmlsUrl ? (
              <p className="mt-3 text-xs text-white/70">
                Verify licensing at{" "}
                <a href={FOUNDER_LICENSE.nmlsUrl} target="_blank" rel="noopener noreferrer" className="underline hover:text-white">
                  NMLS Consumer Access
                </a>
                .
              </p>
            ) : null}

            <h2 className="mt-12 text-2xl font-semibold">Why YPN USA exists</h2>
            <p className="mt-4 text-white/80">
              Most loan officers rent attention from Realtors and shared lead vendors, then lose their book
              every time they change companies. YPN USA reverses that: one loan officer per ZIP code within YPN USA,
              24/7 AI borrower intake across FHA, VA, conventional, DSCR, HELOC, refinance and jumbo, and
              leads and websites that stay with you for your career.
            </p>

            <h2 className="mt-12 text-2xl font-semibold">Author &amp; speaker</h2>
            <p className="mt-4 text-white/80">
              David is the author of several books on mortgage and real estate. His newest is{" "}
              <a href={AI_BOOK.url} target="_blank" rel="sponsored noopener noreferrer" className="text-violet-300 underline hover:text-violet-200">
                <cite>{AI_BOOK.title}</cite>
              </a>{" "}
              ({AI_BOOK.publisher}, October 31, 2026; {AI_BOOK_PRICE_LINE}), part of the {AI_BOOK.series} series (
              <Link href="/book" className="text-violet-300 underline hover:text-violet-200">
                about the book
              </Link>
              ). He also wrote{" "}
              <cite>Top 9 Online Real Estate Leads Even the Gurus Do Not Know About</cite>{" "}
              (also on{" "}
              <a href={BOOK_AMAZON_URL} target="_blank" rel="noopener noreferrer" className="text-violet-300 underline hover:text-violet-200">
                Amazon
              </a>
              ) and speaks nationwide on mortgage marketing and real estate lead generation.
            </p>
            <p className="mt-2 text-xs text-white/60">{AMAZON_ASSOCIATE_DISCLOSURE}</p>

            <div className="mt-10 flex flex-wrap gap-4 text-sm font-semibold">
              <Link
                href="/check-zip"
                className="inline-flex items-center justify-center rounded-full bg-amber-400 px-7 py-3.5 text-[#09081b] shadow-xl shadow-amber-500/30 transition hover:-translate-y-0.5 hover:brightness-105 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-200"
              >
                Check your ZIP code
              </Link>
              <Link
                href="/pricing"
                className="inline-flex items-center justify-center rounded-full border border-white/35 bg-white/10 px-6 py-3.5 transition hover:-translate-y-0.5 hover:bg-white/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-300"
              >
                See pricing
              </Link>
            </div>

            <p className="mt-8 flex flex-wrap gap-x-4 gap-y-1 text-sm text-white/60">
              <a href={AUTHOR_PROFILES.linkedin} target="_blank" rel="noopener noreferrer" className="underline hover:text-white">LinkedIn</a>
              <a href={AUTHOR_PROFILES.facebook} target="_blank" rel="noopener noreferrer" className="underline hover:text-white">Facebook</a>
              <a href={AUTHOR_PROFILES.orcid} target="_blank" rel="noopener noreferrer" className="underline hover:text-white">ORCID</a>
              <Link href="/media" className="underline hover:text-white">Media and interviews</Link>
            </p>
          </div>

          <div className="order-first md:order-none">
            <Image
              src="/images/david-j-moore-mba.jpg"
              alt={`Portrait of ${AUTHOR_NAME}`}
              width={428}
              height={498}
              priority
              sizes="(min-width: 768px) 260px, 192px"
              className="mx-auto w-48 rounded-2xl border border-white/10 object-cover md:w-full"
            />
          </div>
        </div>
      </main>
      <SiteFooter />
    </>
  );
}
