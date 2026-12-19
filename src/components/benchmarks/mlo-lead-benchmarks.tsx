import Link from "next/link";
import { MissedLeadCalculator } from "@/components/benchmarks/missed-lead-calculator";
import { BENCHMARK_DISCLAIMER, LEAD_BENCHMARKS, STAT_STRIP } from "@/lib/lead-benchmarks";
import { REPORT_PATH } from "@/lib/demand-report";

export const BENCHMARKS_ANCHOR = "lead-benchmarks";
const LINK = "font-semibold text-violet-800 underline";

/** `full` adds the source table (demand report); `compact` links to it (/cerebro, /pricing). */
export function MloLeadBenchmarks({ variant }: { variant: "full" | "compact" }) {
  return (
    <section id={BENCHMARKS_ANCHOR} aria-labelledby="lead-benchmarks-heading" className="scroll-mt-24 border-t border-slate-200 bg-slate-50 py-14 text-slate-900 sm:py-16">
      <div className="mx-auto w-full max-w-5xl px-4 sm:px-6">
        <h2 id="lead-benchmarks-heading" className="text-3xl font-semibold text-[#13254a]">2026 Mortgage Lead &amp; Speed-to-Lead Benchmarks</h2>
        <p className="mt-3 max-w-3xl text-slate-700">
          New inquiries come in while you&rsquo;re closing active loans. Here is what published research says about slow replies, and what each study measured.
        </p>

        <dl className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {STAT_STRIP.map((row) => (
            <div key={row.id} className="flex flex-col rounded-2xl border border-slate-200 bg-white p-4">
              <dt className="order-2 mt-1 text-sm text-slate-700">{row.label}</dt>
              <dd className="order-1 text-3xl font-bold text-[#13254a]">{row.figure}</dd>
              <dd className="order-3 mt-2 text-xs">
                <a href={row.url} rel="noopener" className={LINK}>{row.source}</a>
              </dd>
            </div>
          ))}
        </dl>

        {variant === "full" ? (
          <div className="mt-8 overflow-x-auto rounded-2xl border border-slate-200 bg-white" tabIndex={0} role="region" aria-label="Benchmark sources table">
            <table className="w-full min-w-[46rem] text-left text-sm">
              <caption className="sr-only">Mortgage lead response benchmarks, what each source measured and its limits</caption>
              <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-600">
                <tr>
                  {["Figure", "What was measured", "Source", "What it doesn’t show"].map((head) => (
                    <th key={head} scope="col" className="px-4 py-3">{head}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {LEAD_BENCHMARKS.map((row) => (
                  <tr key={row.id} className="border-t border-slate-200 align-top">
                    <th scope="row" className="whitespace-nowrap px-4 py-3 text-base font-bold text-[#13254a]">{row.figure}</th>
                    <td className="px-4 py-3">{row.measured}</td>
                    <td className="px-4 py-3">
                      <a href={row.url} rel="noopener" className={LINK}>{row.source}</a>
                      {row.kind === "vendor-estimate" ? <span className="mt-1 block text-xs font-semibold text-amber-800">Estimate, not a study</span> : null}
                    </td>
                    <td className="px-4 py-3 text-slate-700">{row.limit}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="mt-5 text-sm">
            <Link href={`${REPORT_PATH}#${BENCHMARKS_ANCHOR}`} className={LINK}>See every source and its limits</Link>
          </p>
        )}

        <div className="mt-8">
          <MissedLeadCalculator />
        </div>
        <p className="mt-5 text-xs leading-relaxed text-slate-600">{BENCHMARK_DISCLAIMER}</p>
      </div>
    </section>
  );
}
