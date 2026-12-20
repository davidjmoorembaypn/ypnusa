import Image from "next/image";
import Link from "next/link";
import { AI_BOOK, AUTHOR_NAME, NMLS_CONSUMER_ACCESS_URL, NMLS_ID } from "@/lib/author";

/**
 * Compact, light-theme trust card for loan officer conversion pages (/pricing, /claim-territory).
 * It sits next to the ZIP code check so the person deciding to pay sees who is behind the product.
 * Facts come from src/lib/author.ts and the same bio as /about. Never add a review, award or count
 * here that is not verifiable; an award goes in only once David supplies its proof link. The CA DRE
 * number stays off the site on purpose (removed in #375 at the owner's request); NMLS stays.
 */
export function FounderTrustCard({ className = "" }: { className?: string }) {
  return (
    <aside
      aria-label={`About ${AUTHOR_NAME}, the licensed loan officer behind YPN USA`}
      className={`flex items-start gap-4 rounded-2xl border border-slate-200 bg-white p-4 text-left text-slate-900 shadow-sm sm:p-5 ${className}`}
    >
      <Image
        src="/images/david-j-moore-mba.jpg"
        alt={`Portrait of ${AUTHOR_NAME}`}
        width={96}
        height={112}
        className="h-16 w-16 flex-shrink-0 rounded-xl border border-slate-200 object-cover sm:h-20 sm:w-20"
      />
      <div className="min-w-0 text-sm leading-6">
        <p className="text-base font-semibold text-[#13254a]">{AUTHOR_NAME}</p>
        <p className="text-slate-700">
          Licensed loan officer for 25+ years &middot; over 1,000 home loans closed &middot; formerly with Wells Fargo and JPMorgan Chase
        </p>
        <p className="mt-1 text-xs font-semibold text-slate-800">
          NMLS #{NMLS_ID}
        </p>
        <p className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm font-semibold text-[#13254a]">
          <a href={NMLS_CONSUMER_ACCESS_URL} target="_blank" rel="noopener noreferrer" className="underline underline-offset-2">
            Verify on NMLS Consumer Access
          </a>
          <Link href="/about" className="underline underline-offset-2">
            Full bio
          </Link>
          <Link href="/book" className="underline underline-offset-2">
            Author of {AI_BOOK.shortTitle}
          </Link>
        </p>
      </div>
    </aside>
  );
}
