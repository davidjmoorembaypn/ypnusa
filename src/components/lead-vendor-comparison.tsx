/** YPN USA vs. shared lead vendors. No vendor prices or resale counts: we have no source for a figure. Moved here from the homepage (Dec 29 2026). */
const COMPARISON: ReadonlyArray<{ feature: string; ypn: string; shared: string }> = [
  {
    feature: "Territory Exclusivity",
    ypn: "1 MLO per ZIP code within YPN USA",
    shared: "The same lead is often sold to several lenders",
  },
  {
    feature: "24/7 AI Borrower Qualification",
    ypn: "Included: Cerebro answers and qualifies day and night",
    shared: "Usually not included; you chase the lead yourself",
  },
  {
    feature: "Co-Branded Client Calculator",
    ypn: "Included, with your name and NMLS #",
    shared: "Rarely offered",
  },
  {
    feature: "Lead Ownership Across Brokerages",
    ypn: "Your leads stay yours if you change companies",
    shared: "Often tied to the vendor or your employer's account",
  },
];

export function LeadVendorComparison() {
  return (
    <div>
      <div className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm">
        <table className="w-full table-fixed border-collapse text-left text-[13px] leading-snug sm:text-sm">
          <caption className="border-b border-slate-200 px-4 py-3 text-left text-base font-semibold text-slate-900">YPN USA vs. shared lead portals</caption>
          <colgroup>
            <col className="w-[30%]" />
            <col className="w-[36%]" />
            <col className="w-[34%]" />
          </colgroup>
          <thead>
            <tr className="align-bottom">
              <th scope="col" className="px-3 py-3 font-semibold text-slate-700 sm:px-4">
                <span className="sr-only">Feature</span>
              </th>
              <th scope="col" className="bg-emerald-50 px-3 py-3 font-bold text-emerald-950 sm:px-4">
                YPN USA
                <span className="block text-xs font-semibold text-emerald-900">$99&ndash;$299/mo</span>
              </th>
              <th scope="col" className="px-3 py-3 font-bold text-slate-900 sm:px-4">
                Shared Lead Vendors
                <span className="block text-xs font-semibold text-slate-700">Usually priced per lead</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {COMPARISON.map((row) => (
              <tr key={row.feature} className="border-t border-slate-200 align-top">
                <th scope="row" className="break-words px-3 py-3 font-semibold text-slate-900 sm:px-4">
                  {row.feature}
                </th>
                <td className="break-words bg-emerald-50 px-3 py-3 font-medium text-emerald-950 sm:px-4">
                  <span aria-hidden className="font-bold text-emerald-700">✓ </span>
                  {row.ypn}
                </td>
                <td className="break-words px-3 py-3 text-slate-800 sm:px-4">
                  <span aria-hidden className="font-bold text-slate-600">✕ </span>
                  {row.shared}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="mt-3 text-xs text-slate-600">
        Shared lead vendor pricing and practices vary by vendor. Exclusivity applies within YPN USA; other lenders can still market in your area.
      </p>
    </div>
  );
}
