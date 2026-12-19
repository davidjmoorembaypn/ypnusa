import Link from "next/link";
import type { SponsorListingRecord } from "@/lib/types";

/**
 * Flat-rate attorney ads, managed at /admin/sponsors. The "Advertisement" labels, the disclosure
 * and the results notice are written here and no setting can remove them. Links carry
 * rel="sponsored nofollow" so a paid link passes no ranking. Never "recommended" or "endorsed".
 */
export type SponsorCardData = Pick<SponsorListingRecord, "firmName" | "attorneyName" | "officeCity" | "officeState" | "website" | "blurb" | "area">;

/** One listing exactly as the public sees it. `sample` is the made-up one on /advertise, which links nowhere. */
export function SponsorCard({ sponsor, sample = false }: { sponsor: SponsorCardData; sample?: boolean }) {
  return (
    <div className="rounded-xl border border-slate-300 bg-white p-4">
      <p className="text-xs font-bold uppercase tracking-wide text-slate-700">Advertisement — Sponsored Directory Listing</p>
      <h3 className="mt-1 break-words font-semibold">{sponsor.firmName}</h3>
      <p className="mt-1 text-sm text-slate-700">Responsible attorney: {sponsor.attorneyName}</p>
      <p className="text-sm text-slate-700">Office: {sponsor.officeCity}, {sponsor.officeState}</p>
      {sponsor.area ? <p className="text-sm text-slate-700">Advertising in: {sponsor.area}</p> : null}
      {sponsor.blurb ? <p className="mt-2 break-words text-sm text-slate-700">{sponsor.blurb}</p> : null}
      {sample ? (
        <p className="mt-3 inline-flex min-h-11 items-center text-sm font-semibold text-violet-800 underline">Visit website</p>
      ) : (
        <a href={sponsor.website} rel="sponsored nofollow noopener noreferrer" target="_blank" className="mt-3 inline-flex min-h-11 items-center text-sm font-semibold text-violet-800 underline">
          Visit website<span className="sr-only"> of {sponsor.firmName} (opens in a new tab)</span>
        </a>
      )}
      <p className="mt-2 text-xs font-semibold text-slate-800">Prior results do not guarantee a similar outcome.</p>
    </div>
  );
}

export function SponsoredAttorneys({ sponsors }: { sponsors: readonly SponsorListingRecord[] }) {
  return (
    <section aria-labelledby="sponsored-attorneys" className="mt-14 rounded-2xl border-2 border-slate-400 bg-slate-100 p-5">
      <p className="text-xs font-bold uppercase tracking-wide text-slate-800">Advertisement — Sponsored Directory Listings</p>
      <h2 id="sponsored-attorneys" className="mt-1 text-xl font-semibold">Sponsored Probate &amp; Estate Attorneys</h2>
      <p className="mt-2 text-sm leading-6 text-slate-700">
        Paid flat-rate advertising placement. YPN USA is not a lawyer referral service and receives no percentage of legal fees. YPN USA has not checked these firms&rsquo; qualifications: look up any attorney&rsquo;s license with the state bar before you hire them.
      </p>
      {sponsors.length ? (
        <ul className="mt-4 grid gap-4 sm:grid-cols-2">
          {sponsors.map((sponsor) => (
            <li key={sponsor.id}><SponsorCard sponsor={sponsor} /></li>
          ))}
        </ul>
      ) : (
        <p className="mt-4 text-sm text-slate-700">No firms are advertising here right now.</p>
      )}
      <p className="mt-4 text-sm font-semibold text-slate-800">Prior results do not guarantee a similar outcome.</p>
      <p className="mt-2 text-sm">
        Law firm? <Link href="/advertise" className="font-semibold text-violet-800 underline">See how advertising here works</Link>.
      </p>
    </section>
  );
}
