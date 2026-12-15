import type { Metadata } from "next";
import Link from "next/link";
import { Breadcrumbs } from "@/components/seo/breadcrumbs";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import { AI_BOOK, AMAZON_ASSOCIATE_DISCLOSURE, AUTHOR_NAME, BOOK_AMAZON_URL, BOOK_COVER_TITLE, MEDIA_ARCHIVE } from "@/lib/author";
import { FOUNDER_ID, marketingMetadata } from "@/lib/seo";
import { homeTrail } from "@/lib/seo/breadcrumbs";
import { PAGE_SEO } from "@/lib/seo/page-seo";
import { MARKETING_SITE_URL } from "@/lib/site";

export async function generateMetadata(): Promise<Metadata> {
  return marketingMetadata({ ...PAGE_SEO.media, absoluteTitle: true, path: "/media", origin: MARKETING_SITE_URL });
}

const external = { target: "_blank", rel: "noopener noreferrer" } as const;
const linkClass = "font-semibold text-indigo-800 underline underline-offset-2 hover:text-indigo-950";

/**
 * Interviews, video channels and books in one place, so older profiles have one page on
 * ypnus.com to point at. Every address listed was checked live on Dec 15, 2026 (see MEDIA_ARCHIVE).
 * Light section on purpose: the owner asked for dark text on a light background here.
 */
export default function MediaPage() {
  const origin = MARKETING_SITE_URL;
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "CollectionPage",
    "@id": `${origin}/media#page`,
    url: `${origin}/media`,
    name: `Media and interviews: ${AUTHOR_NAME}`,
    about: { "@id": FOUNDER_ID },
    hasPart: [MEDIA_ARCHIVE.featured, ...MEDIA_ARCHIVE.videos, ...MEDIA_ARCHIVE.investor].map((item) => ({
      "@type": "WebPage",
      name: item.title,
      url: item.href,
    })),
  };
  return (
    <>
      <SiteHeader />
      <main id="main-content" className="bg-white text-slate-900">
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }} />
        <div className="mx-auto w-full max-w-3xl px-4 py-16 sm:px-6 md:py-20">
          <Breadcrumbs tone="light" items={homeTrail({ name: "About", href: "/about" }, { name: "Media", href: "/media" })} className="mb-6" />
          <p className="text-xs font-semibold uppercase tracking-[0.3em] text-indigo-800">Media archive</p>
          <h1 className="mt-3 text-balance text-3xl font-semibold leading-tight sm:text-4xl">Media and interviews</h1>
          <p className="mt-5 text-lg text-slate-700">
            Interviews, videos and books from {AUTHOR_NAME}, founder and CEO of YPN USA in Dinuba, California.{" "}
            <Link href="/about" className={linkClass}>
              About David
            </Link>
            .
          </p>

          <h2 className="mt-12 text-2xl font-semibold">Featured interview</h2>
          <div className="mt-4 rounded-2xl border border-slate-200 bg-slate-50 p-5">
            <p className="font-semibold">{MEDIA_ARCHIVE.featured.title}</p>
            <p className="mt-1 text-slate-700">{MEDIA_ARCHIVE.featured.note}</p>
            <a href={MEDIA_ARCHIVE.featured.href} {...external} className={`mt-3 inline-block ${linkClass}`}>
              Watch on YouTube
            </a>
          </div>

          <h2 className="mt-12 text-2xl font-semibold">Video archive</h2>
          <ul className="mt-4 divide-y divide-slate-200 border-y border-slate-200">
            {MEDIA_ARCHIVE.videos.map((item) => (
              <li key={item.href} className="flex flex-col gap-1 py-4 sm:flex-row sm:items-baseline sm:justify-between sm:gap-6">
                <div>
                  <p className="font-semibold">{item.title}</p>
                  <p className="text-sm text-slate-700">{item.note}</p>
                </div>
                <a href={item.href} {...external} className={`shrink-0 text-sm ${linkClass}`}>
                  {item.cta}
                </a>
              </li>
            ))}
          </ul>

          <h2 className="mt-12 text-2xl font-semibold">For real estate investors</h2>
          <ul className="mt-4 divide-y divide-slate-200 border-y border-slate-200">
            {MEDIA_ARCHIVE.investor.map((item) => (
              <li key={item.href} className="flex flex-col gap-1 py-4 sm:flex-row sm:items-baseline sm:justify-between sm:gap-6">
                <div>
                  <p className="font-semibold">{item.title}</p>
                  <p className="text-sm text-slate-700">{item.note}</p>
                </div>
                <a href={item.href} {...external} className={`shrink-0 text-sm ${linkClass}`}>
                  {item.cta}
                </a>
              </li>
            ))}
          </ul>

          <h2 className="mt-12 text-2xl font-semibold">Books</h2>
          <ul className="mt-4 space-y-3 text-slate-800">
            <li>
              <cite className="font-semibold not-italic">{AI_BOOK.shortTitle}</cite> ({AI_BOOK.publisher}, 2026).{" "}
              <Link href="/book" className={linkClass}>
                About the book
              </Link>
            </li>
            <li>
              <cite className="font-semibold not-italic">{BOOK_COVER_TITLE} Even the Gurus Do Not Know About</cite>.{" "}
              <a href={BOOK_AMAZON_URL} {...external} className={linkClass}>
                See it on Amazon
              </a>
            </li>
          </ul>
          <p className="mt-3 text-xs text-slate-600">{AMAZON_ASSOCIATE_DISCLOSURE}</p>

          <div className="mt-12 rounded-2xl border border-slate-200 bg-slate-50 p-6">
            <h2 className="text-xl font-semibold">For mortgage loan officers</h2>
            <p className="mt-2 text-slate-700">
              YPN USA gives one loan officer each ZIP code. A ZIP code locks at the first payment on a paid plan.
            </p>
            <Link
              href="/check-zip"
              className="mt-4 inline-flex min-h-11 items-center justify-center rounded-full bg-indigo-800 px-6 py-3 text-sm font-semibold text-white transition hover:bg-indigo-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:ring-offset-2"
            >
              Check your ZIP code
            </Link>
          </div>
        </div>
      </main>
      <SiteFooter />
    </>
  );
}
