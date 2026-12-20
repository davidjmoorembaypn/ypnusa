import Image from "next/image";
import Link from "next/link";
import { AUTHOR_NAME, NMLS_CONSUMER_ACCESS_URL, NMLS_ID } from "@/lib/author";

/**
 * Light, compact founder credentials for conversion points (/claim-territory above the fold,
 * /pricing under the ZIP code check). Verified facts only, the same as /about: no awards,
 * reviews or offers here.
 */
export function CompactTrustStrip({ className = "" }: { className?: string }) {
  return (
    <div
      className={`flex items-center gap-3 rounded-2xl border border-slate-200 bg-white px-4 py-3 text-left text-sm text-slate-700 shadow-sm ${className}`}
      data-testid="compact-trust-strip"
    >
      <Image
        src="/images/david-j-moore-mba.jpg"
        alt={`Portrait of ${AUTHOR_NAME}`}
        width={48}
        height={56}
        className="h-12 w-12 shrink-0 rounded-xl object-cover"
      />
      <p className="leading-5">
        <span className="font-semibold text-slate-900">Built by {AUTHOR_NAME}</span>: 25+ years as a loan officer, over 1,000
        loans closed, formerly Wells Fargo and JPMorgan Chase.{" "}
        <a href={NMLS_CONSUMER_ACCESS_URL} target="_blank" rel="noopener noreferrer" className="font-semibold text-[#13254a] underline">
          NMLS #{NMLS_ID}
        </a>{" "}
        &middot;{" "}
        <Link href="/about" className="font-semibold text-[#13254a] underline">
          Full bio
        </Link>
      </p>
    </div>
  );
}
