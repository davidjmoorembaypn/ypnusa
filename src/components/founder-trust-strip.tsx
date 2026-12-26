import Image from "next/image";
import Link from "next/link";
import { AI_BOOK, AI_BOOK_PRICE_LINE, AMAZON_ASSOCIATE_DISCLOSURE, AUTHOR_NAME } from "@/lib/author";
import { FOUNDER_LICENSE } from "@/lib/founder-license";

/**
 * Compact, real-credentials trust signal for conversion pages (homepage,
 * pricing). Pulls from the same verified facts as /about — never invent a
 * review or testimonial here; this is the honest substitute for one.
 */
export function FounderTrustStrip() {
  return (
    <section className="border-y border-slate-200 bg-slate-50 py-10">
      <div className="mx-auto flex w-full max-w-5xl flex-col items-center gap-6 px-4 text-center sm:px-6 md:flex-row md:text-left">
        <Image
          src="/images/david-j-moore-mba.jpg"
          alt={`Portrait of ${AUTHOR_NAME}`}
          width={96}
          height={112}
          className="h-20 w-20 flex-shrink-0 rounded-2xl border border-slate-200 object-cover"
        />
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.25em] text-violet-800">
            Built by a licensed loan officer, not a marketing agency
          </p>
          <p className="mt-2 text-base text-slate-700">
            <span className="font-semibold text-slate-900">{AUTHOR_NAME}</span> &mdash; 25+ years as a
            loan officer, formerly with Wells Fargo and JPMorgan Chase, over 1,000 home loans closed, Fresno
            State MBA, and author of several books on mortgage and real estate.{FOUNDER_LICENSE.nmlsLabel ? ` ${FOUNDER_LICENSE.nmlsLabel}.` : ""}
          </p>
          <p className="mt-3 flex flex-wrap items-center justify-center gap-x-4 gap-y-1 text-xs text-slate-600 md:justify-start">
            <Link href="/about" className="underline hover:text-slate-950">
              Full bio &amp; credentials
            </Link>
            {FOUNDER_LICENSE.nmlsUrl ? (
              <a href={FOUNDER_LICENSE.nmlsUrl} target="_blank" rel="noopener noreferrer" className="underline hover:text-slate-950">
                Verify on NMLS Consumer Access
              </a>
            ) : null}
          </p>
        </div>
        <a
          href={AI_BOOK.url}
          target="_blank"
          rel="sponsored noopener noreferrer"
          className="flex flex-shrink-0 items-center gap-3 rounded-2xl border border-slate-200 bg-white p-3 text-left transition hover:bg-slate-100"
        >
          <Image
            src={AI_BOOK.cover}
            alt={`Cover of ${AI_BOOK.shortTitle} by David Moore`}
            width={64}
            height={95}
            className="h-[95px] w-16 rounded-md object-cover shadow-lg"
          />
          <span className="max-w-[11rem] text-xs leading-5 text-slate-700">
            <span className="block font-semibold text-slate-900">Author of {AI_BOOK.shortTitle}</span>
            {AI_BOOK_PRICE_LINE} &rarr;
            <span className="mt-1 block text-xs text-slate-600">{AMAZON_ASSOCIATE_DISCLOSURE}</span>
          </span>
        </a>
      </div>
    </section>
  );
}
