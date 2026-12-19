import type { SponsorListingRecord } from "@/lib/types";

/**
 * Flat-rate attorney ads. The "Advertisement" label is written here, on every card, and no
 * setting can remove it. Links carry rel="sponsored nofollow" so a paid link passes no ranking.
 */
export function SponsoredAttorneys({ sponsors }: { sponsors: readonly SponsorListingRecord[] }) {
  if (sponsors.length === 0) return null;
  return (
    <section aria-labelledby="sponsored-attorneys" className="mt-12 rounded-2xl border border-slate-300 bg-white p-5">
      <h2 id="sponsored-attorneys" className="text-lg font-semibold">Sponsored probate and estate attorneys</h2>
      <p className="mt-2 text-sm leading-6 text-slate-700">
        These firms pay YPN USA a flat fee to appear here. A listing is not a recommendation, referral or endorsement, YPN USA is not a lawyer referral service, and it has not checked the firms&rsquo; qualifications. Check any attorney&rsquo;s license with the state bar.
      </p>
      <ul className="mt-4 grid gap-4 sm:grid-cols-2">
        {sponsors.map((sponsor) => (
          <li key={sponsor.id} className="rounded-xl border border-slate-200 p-4">
            <p className="text-xs font-bold uppercase tracking-wide text-slate-700">Advertisement</p>
            <h3 className="mt-1 break-words font-semibold">{sponsor.firmName}</h3>
            <p className="mt-1 text-sm text-slate-700">Responsible attorney: {sponsor.attorneyName}</p>
            <p className="text-sm text-slate-700">{sponsor.officeCity}, {sponsor.officeState}</p>
            {sponsor.blurb ? <p className="mt-2 break-words text-sm text-slate-700">{sponsor.blurb}</p> : null}
            <a href={sponsor.website} rel="sponsored nofollow noopener noreferrer" target="_blank" className="mt-3 inline-flex min-h-11 items-center text-sm font-semibold text-violet-800 underline">
              Visit website<span className="sr-only"> of {sponsor.firmName} (opens in a new tab)</span>
            </a>
          </li>
        ))}
      </ul>
    </section>
  );
}
