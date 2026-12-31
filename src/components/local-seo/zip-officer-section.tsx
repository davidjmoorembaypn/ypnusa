import Image from "next/image";
import Link from "next/link";
import { officerLicenseLines } from "@/lib/compliance/guardrails";
import { serializeJsonLd } from "@/lib/local-seo";
import { nmlsLookupUrl } from "@/lib/nmls-lookup";
import { formatUsPhone, officerIntakeHref, officerPagePath, officerPhotoUrl, usPhoneHref, type PublicOfficerPage } from "@/lib/officer-profile";
import { officerPageJsonLd } from "@/lib/seo/officer-page-json-ld";

/** Page data for the loan officer who holds the ZIP code. Only on pages that also show them. */
export function ZipOfficerJsonLd({ owner }: { owner: PublicOfficerPage }) {
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeJsonLd(officerPageJsonLd(owner)) }} />;
}

/** The loan officer who holds this ZIP code, on ZIP code pages without a hand-written borrower page. */
export function ZipOfficerSection({ owner, zip }: { owner: PublicOfficerPage; zip: string }) {
  const { fullName, company, nmlsId, phone, equalHousing } = owner.profile;
  const licenses = [...officerLicenseLines({ name: fullName, ...owner.profile }), equalHousing === "lender" ? "Equal Housing Lender" : "Equal Housing Opportunity"];
  return (
    <section aria-labelledby="zip-officer-heading" className="mx-auto max-w-6xl px-6 pt-12">
      <ZipOfficerJsonLd owner={owner} />
      <div className="flex flex-col gap-6 rounded-3xl border border-slate-200 bg-white p-6 sm:flex-row sm:items-center">
        {owner.photo ? (
          <Image src={officerPhotoUrl(owner.userId, owner.photo)} alt={`Headshot of ${fullName}`} width={96} height={96} unoptimized className="h-24 w-24 shrink-0 rounded-full object-cover" />
        ) : null}
        <div className="min-w-0 flex-1">
          <p className="text-xs font-semibold uppercase tracking-[0.22em] text-violet-700">Your loan officer for {zip}</p>
          <h2 id="zip-officer-heading" className="mt-2 text-2xl font-semibold">
            <Link href={officerPagePath(owner.slug)} className="hover:text-violet-800">
              {fullName}
            </Link>
          </h2>
          <p className="mt-1 text-sm text-slate-600">
            NMLS #{nmlsId}
            {company ? ` · ${company}` : ""} ·{" "}
            <a href={nmlsLookupUrl(nmlsId)} target="_blank" rel="noopener noreferrer" className="font-semibold text-violet-700 underline underline-offset-2 hover:text-violet-900">
              Verify on NMLS Consumer Access
              <span className="sr-only"> (opens in a new tab)</span>
            </a>
          </p>
          <p className="mt-2 text-xs leading-5 text-slate-600">{licenses.join(" · ")}</p>
        </div>
        <div className="flex shrink-0 flex-col gap-3">
          <Link href={officerIntakeHref({ slug: owner.slug, zips: [zip] })} className="inline-flex min-h-[48px] items-center justify-center rounded-full bg-amber-400 px-6 py-3 text-sm font-bold text-[#09081b] hover:brightness-105">
            Start with a few questions
          </Link>
          <a href={usPhoneHref(phone)} className="inline-flex min-h-[48px] items-center justify-center rounded-full border border-slate-300 px-6 py-3 text-sm font-semibold text-slate-900 hover:bg-slate-50">
            Call {formatUsPhone(phone)}
          </a>
        </div>
      </div>
    </section>
  );
}
