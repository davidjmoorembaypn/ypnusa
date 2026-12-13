import type { FlyerResult } from "@/lib/flyer";
import { formatUsPhone } from "@/lib/officer-profile";
import type { OfficerProfileRecord } from "@/lib/types";

/**
 * Only the flyer prints. Everything that is not the flyer, inside it, or one of its ancestors is
 * removed from the printed page, so the menu, the form and the notes take up no paper and the
 * flyer starts at the top of page one.
 */
export const FLYER_PRINT_CSS = `
@page { size: letter portrait; margin: 0.5in; }
@media print {
  body *:not(#flyer):not(#flyer *):not(:has(#flyer)) { display: none !important; }
  html, body, body *:has(#flyer) { margin: 0 !important; padding: 0 !important; background: #fff !important; min-height: 0 !important; max-width: none !important; }
  #flyer { margin: 0 !important; padding: 0.25in 0 0 !important; border: 0 !important; box-shadow: none !important; break-inside: avoid; }
}
`;

/** The blank margin a scanner needs around the code, in modules (the QR standard asks for 4). */
const QUIET_ZONE = 4;

/** The printable sheet: headline, QR code, the officer's details and the disclosures. */
export function FlyerSheet({
  flyer,
  profile,
}: {
  flyer: Extract<FlyerResult, { ok: true }>;
  profile: Pick<OfficerProfileRecord, "fullName" | "company" | "phone">;
}) {
  const box = flyer.qr.size + QUIET_ZONE * 2;
  return (
    <section
      id="flyer"
      aria-label="Flyer preview"
      className="mt-6 rounded-3xl border border-slate-200 bg-white p-8 text-center text-slate-900 shadow-sm sm:p-12"
    >
      <p className="text-sm font-semibold uppercase tracking-[0.25em] text-violet-800">Home financing</p>
      <p className="mx-auto mt-4 max-w-2xl text-balance text-4xl font-semibold leading-tight sm:text-5xl">{flyer.headline}</p>
      {flyer.address ? <p className="mt-4 text-xl font-medium text-slate-700">{flyer.address}</p> : null}

      <svg
        role="img"
        aria-label="QR code that opens the loan officer's intake form"
        viewBox={`${-QUIET_ZONE} ${-QUIET_ZONE} ${box} ${box}`}
        shapeRendering="crispEdges"
        className="mx-auto mt-8 h-64 w-64 bg-white"
      >
        <path d={flyer.qr.path} stroke="#000000" strokeWidth={1} fill="none" />
      </svg>
      <p className="mx-auto mt-4 max-w-md text-lg text-slate-700">{flyer.scanLine}</p>

      <div className="mx-auto mt-8 max-w-xl border-t border-slate-200 pt-6">
        <p className="text-2xl font-semibold">{profile.fullName}</p>
        <p className="mt-1 text-lg text-slate-700">Mortgage loan officer{profile.company ? ` · ${profile.company}` : ""}</p>
        <p className="mt-1 text-lg font-medium">{formatUsPhone(profile.phone)}</p>
        {flyer.partnerLine ? <p className="mt-4 text-base text-slate-700">{flyer.partnerLine}</p> : null}
      </div>

      <div className="mx-auto mt-8 max-w-2xl text-xs leading-5 text-slate-600">
        {flyer.disclosures.map((line) => (
          <p key={line}>{line}</p>
        ))}
        <p>{flyer.noQuoteLine}</p>
      </div>
    </section>
  );
}
