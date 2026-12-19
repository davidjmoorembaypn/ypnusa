import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { Breadcrumbs } from "@/components/seo/breadcrumbs";
import { FOUNDER_ID, jsonLdScript, marketingMetadata } from "@/lib/seo";
import { PAGE_SEO } from "@/lib/seo/page-seo";
import { homeTrail } from "@/lib/seo/breadcrumbs";
import { SiteHeader } from "@/components/site-header";
import { SiteFooter } from "@/components/site-footer";
import {
  AI_BOOK,
  AI_BOOK_PRICE_LINE,
  AMAZON_ASSOCIATE_DISCLOSURE,
  AUTHOR_NAME,
} from "@/lib/author";
import { MARKETING_SITE_URL } from "@/lib/site";
import { BOOKS, amazonUrl } from "@/content/books";
import { TRIAL_DAYS } from "@/lib/pricing";

export async function generateMetadata(): Promise<Metadata> {
  return marketingMetadata({ ...PAGE_SEO.book, absoluteTitle: true, path: "/book" });
}

/** Product page on Amazon without the associate tag, for schema identity (sameAs / offer URL). */
const AMAZON_PRODUCT_URL = `https://www.amazon.com/dp/${AI_BOOK.asin}`;

/** Listing facts only (from the Amazon page), so nothing here describes content we haven't verified. */
const DETAILS: Array<[string, string]> = [
  ["Format", "Kindle eBook"],
  ["Price", AI_BOOK_PRICE_LINE],
  ["Publisher", AI_BOOK.publisher],
  ["Published", "October 31, 2026"],
  ["Series", AI_BOOK.series],
  ["ASIN", AI_BOOK.asin],
];

/**
 * The free tools "The AI Real Estate Advantage" sends readers to. The book prints
 * ypnus.com/book as the one place that lists them all, and its chapter short links
 * (/book-ch1, /book-bonus, ... see src/content/book-links.json) land here when a chapter has
 * no single tool of its own. Links to this site carry no utm tags (they would restart the
 * visit in Google Analytics and lose the "book" source the short link set).
 */
const READER_TOOLS: Array<{ name: string; body: string; href: string; cta: string; external?: boolean }> = [
  {
    name: "ZIP code checker",
    body: "See whether your ZIP code is still open and how much home-buying activity it sees. Checking is free and never holds a ZIP code.",
    href: "/check-zip",
    cta: "Check your ZIP code",
  },
  {
    name: "Cerebro live demo",
    body: "Ask Cerebro, our AI assistant for mortgage loan officers, the questions your borrowers ask. No sign-up needed.",
    href: "/demo",
    cta: "Try Cerebro",
  },
  {
    name: "Co-branded payment calculator",
    body: "Preview a client calculator carrying your name and NMLS ID, then get the embed code for your site or a Realtor partner's.",
    href: "/#calculator-preview",
    cta: "Preview the calculator",
  },
  {
    name: "AI deal analyzer",
    body: "Run a rental property through David's analyzer on ToInvested for cap rate, cash flow and DSCR. A screening tool, not a credit decision.",
    href: "https://toinvested.com/property-analyzer/?utm_source=ypnus&utm_medium=referral&utm_campaign=book_reader_tools",
    cta: "Open the deal analyzer",
    external: true,
  },
];

export default function BookPage() {
  const origin = MARKETING_SITE_URL;
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "Book",
    "@id": `${origin}/book#book`,
    name: AI_BOOK.title,
    alternateName: AI_BOOK.shortTitle,
    author: { "@type": "Person", "@id": FOUNDER_ID, name: AUTHOR_NAME },
    publisher: { "@type": "Organization", name: AI_BOOK.publisher },
    datePublished: AI_BOOK.datePublished,
    isPartOf: { "@type": "BookSeries", name: AI_BOOK.series },
    bookFormat: "https://schema.org/EBook",
    inLanguage: "en",
    url: `${origin}/book`,
    image: `${origin}${AI_BOOK.cover}`,
    identifier: { "@type": "PropertyValue", propertyID: "ASIN", value: AI_BOOK.asin },
    sameAs: AMAZON_PRODUCT_URL,
    offers: {
      "@type": "Offer",
      price: AI_BOOK.kindlePrice,
      priceCurrency: "USD",
      availability: "https://schema.org/InStock",
      url: AMAZON_PRODUCT_URL,
      seller: { "@type": "Organization", name: "Amazon" },
    },
  };

  return (
    <>
      <SiteHeader />
      <main id="main-content" className="bg-[#09081b] text-white">
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdScript(jsonLd) }} />
        <div className="mx-auto w-full max-w-5xl px-4 pt-8 sm:px-6">
          <Breadcrumbs items={homeTrail({ name: "The book", href: "/book" })} />
        </div>
        <aside className="mx-auto mt-8 w-full max-w-5xl px-4 sm:px-6" aria-label="Second edition">
          <Link href="/book/ai-real-estate-advantage" className="font-semibold text-violet-300 underline underline-offset-4">
            Explore The AI Real Estate Advantage (second edition)
          </Link>
          <span className="text-slate-400"> · </span>
          <Link href="/book/ai-lead-follow-up" className="font-semibold text-violet-300 underline underline-offset-4">
            Read the AI lead follow-up sample
          </Link>
        </aside>
        <div className="mx-auto grid w-full max-w-5xl gap-10 px-4 py-12 sm:px-6 md:grid-cols-[240px_minmax(0,1fr)] md:items-center md:py-16">
          <Image
            src={AI_BOOK.cover}
            alt={`Book cover: ${AI_BOOK.shortTitle} by David Jonathan Moore`}
            width={300}
            height={446}
            priority
            sizes="(min-width: 768px) 240px, 192px"
            className="mx-auto w-48 rounded-lg shadow-2xl shadow-black/50 md:w-full"
          />
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.3em] text-violet-300">
              First edition · Kindle · {AI_BOOK.series} series
            </p>
            <h1 className="mt-3 text-balance text-3xl font-semibold leading-tight sm:text-4xl">{AI_BOOK.shortTitle}</h1>
            <p className="mt-2 text-lg text-white/85">
              10 Secret AI-Powered Real Estate Tricks for Investors Who Want to Build Wealth in Today&rsquo;s
              Data-Driven Market
            </p>
            <p className="mt-2 text-sm text-white/70">
              by {AUTHOR_NAME} · {AI_BOOK.publisher}, October 31, 2026
            </p>
            <p className="mt-5 text-white/85">
              David&rsquo;s Kindle guide to using AI in real estate: ten AI-powered techniques for investors who want to
              build wealth in a data-driven market, from a loan officer with 25+ years in lending.
            </p>
            <p className="mt-4 text-base font-semibold text-white">{AI_BOOK_PRICE_LINE}.</p>
            <div className="mt-6 flex flex-wrap gap-4 text-sm font-semibold">
              <a
                href={AI_BOOK.url}
                target="_blank"
                rel="sponsored noopener noreferrer"
                className="inline-flex min-h-[48px] items-center justify-center rounded-full bg-amber-400 px-7 py-3.5 text-[#09081b] shadow-xl shadow-amber-500/30 transition hover:-translate-y-0.5 hover:brightness-105 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-200"
              >
                Get it on Amazon
              </a>
              <Link
                href="/about"
                className="inline-flex min-h-[48px] items-center justify-center rounded-full border border-white/35 bg-white/10 px-6 py-3.5 transition hover:-translate-y-0.5 hover:bg-white/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-300"
              >
                About the author
              </Link>
            </div>
            <p className="mt-4 text-xs text-white/70">
              Opens Amazon in a new tab. {AMAZON_ASSOCIATE_DISCLOSURE}
            </p>
          </div>
        </div>

        <section id="reader-tools" aria-labelledby="reader-tools-heading" className="scroll-mt-24 border-t border-white/10">
          <div className="mx-auto w-full max-w-5xl px-4 py-14 sm:px-6">
            <p className="text-xs font-semibold uppercase tracking-[0.3em] text-violet-300">For readers</p>
            <h2 id="reader-tools-heading" className="mt-3 text-2xl font-semibold sm:text-3xl">
              Free tools from <cite>The AI Real Estate Advantage</cite>
            </h2>
            <p className="mt-3 max-w-2xl text-white/85">
              Every free tool the book points to, in one place. Loan officers start with the ZIP code checker; agents
              start with the calculator.
            </p>
            <ul className="mt-8 grid gap-5 sm:grid-cols-2">
              {READER_TOOLS.map((tool) => (
                <li key={tool.name} className="flex flex-col rounded-2xl border border-white/10 bg-white/5 p-6">
                  <h3 className="text-lg font-semibold">{tool.name}</h3>
                  <p className="mt-2 flex-1 text-sm leading-6 text-white/80">{tool.body}</p>
                  {tool.external ? (
                    <a
                      href={tool.href}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="mt-4 inline-flex min-h-[44px] items-center text-sm font-semibold text-violet-200 underline underline-offset-4 hover:text-white"
                    >
                      {tool.cta} (opens toinvested.com)
                    </a>
                  ) : (
                    <Link
                      href={tool.href}
                      className="mt-4 inline-flex min-h-[44px] items-center text-sm font-semibold text-violet-200 underline underline-offset-4 hover:text-white"
                    >
                      {tool.cta}
                    </Link>
                  )}
                </li>
              ))}
            </ul>
            <p className="mt-6 max-w-2xl text-xs leading-5 text-white/70">
              New accounts include a {TRIAL_DAYS}-day free trial. A ZIP code locks to one licensed loan officer at the first payment
              on a paid plan. Calculator and analyzer results are estimates for education, not a commitment to lend.
            </p>
          </div>
        </section>

        <section id="all-books" aria-labelledby="all-books-heading" className="scroll-mt-24 border-t border-white/10">
          <div className="mx-auto w-full max-w-5xl px-4 py-14 sm:px-6">
            <h2 id="all-books-heading" className="text-2xl font-semibold sm:text-3xl">
              Books for real estate agents, loan officers and investors
            </h2>
            <p className="mt-3 max-w-2xl text-white/85">Five books by {AUTHOR_NAME}, from online lead sources to AI prompts and follow-up workflows.</p>
            <ul className="mt-8 grid gap-5 sm:grid-cols-2">
              {BOOKS.map((book) => (
                <li key={book.asin} className="flex flex-col rounded-2xl border border-white/10 bg-white/5 p-6">
                  <p className="text-sm font-semibold text-violet-300">{book.topic}</p>
                  <h3 className="mt-2 text-lg font-semibold"><cite className="not-italic">{book.title}</cite></h3>
                  <p className="mt-2 flex-1 text-sm leading-6 text-white/80">{book.blurb}</p>
                  <div className="mt-3 flex flex-wrap gap-x-5 text-sm font-semibold text-violet-200">
                    <a href={book.amazonUrl ?? amazonUrl(book.asin)} target="_blank" rel="sponsored noopener noreferrer" className="inline-flex min-h-[44px] items-center underline underline-offset-4 hover:text-white">
                      See it on Amazon<span className="sr-only">: {book.title}</span>
                    </a>
                    {book.page ? (
                      <Link href={book.page.href} className="inline-flex min-h-[44px] items-center underline underline-offset-4 hover:text-white">{book.page.label}</Link>
                    ) : null}
                  </div>
                </li>
              ))}
            </ul>
            <p className="mt-6 text-xs text-white/70">Amazon links open in a new tab. {AMAZON_ASSOCIATE_DISCLOSURE}</p>
          </div>
        </section>

        <section className="border-t border-white/10 bg-[#0b0a20]">
          <div className="mx-auto grid w-full max-w-5xl gap-10 px-4 py-14 sm:px-6 md:grid-cols-2">
            <div>
              <h2 className="text-2xl font-semibold">Book details</h2>
              <dl className="mt-4 divide-y divide-white/10 rounded-2xl border border-white/10 bg-white/5">
                {DETAILS.map(([label, value]) => (
                  <div key={label} className="grid grid-cols-[110px_1fr] gap-3 px-5 py-3 text-sm">
                    <dt className="font-semibold text-white/70">{label}</dt>
                    <dd className="text-white/90">{value}</dd>
                  </div>
                ))}
              </dl>
              <p className="mt-4 text-xs text-white/70">
                Educational content, not financial, legal or tax advice. Price as listed on Amazon; Amazon sets the
                current price.
              </p>
            </div>
            <div>
              <h2 className="text-2xl font-semibold">For loan officers: AI that works your borrowers</h2>
              <p className="mt-3 text-white/85">
                The same ideas power YPN USA. Cerebro, our AI assistant for mortgage loan officers, answers and qualifies
                borrowers on your site day or night and hands the ready ones to you.
              </p>
              <div className="mt-5 flex flex-wrap gap-x-6 gap-y-2 text-sm">
                <Link href="/cerebro" className="font-semibold text-violet-200 underline hover:text-white">
                  Meet Cerebro
                </Link>
                <Link href="/claim-territory" className="font-semibold text-violet-200 underline hover:text-white">
                  Check your ZIP code free
                </Link>
                <Link href="/pricing" className="font-semibold text-violet-200 underline hover:text-white">
                  Pricing
                </Link>
              </div>
            </div>
          </div>
        </section>
      </main>
      <SiteFooter />
    </>
  );
}
