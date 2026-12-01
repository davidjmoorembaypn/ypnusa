import { GBP_BASICS, GBP_PLAYBOOK_NOTE, GBP_TIPS } from "@/lib/gbp-playbook";

/**
 * Google Business Profile playbook: the 8 basics plus research-backed tips.
 * "light" sits on the dashboard; "dark" sits on the free GBP Optimizer page.
 */
export function GbpPlaybookCard({ tone = "light", headingLevel = "h2" }: { tone?: "light" | "dark"; headingLevel?: "h2" | "h3" }) {
  const dark = tone === "dark";
  const Heading = headingLevel;
  const muted = dark ? "text-white/70" : "text-slate-600";
  const tips = (
    <ol className="mt-2 space-y-3">
      {GBP_TIPS.map((item, index) => (
        <li key={item.id} className="text-sm leading-6">
          <span className={`font-semibold ${dark ? "text-white" : "text-slate-900"}`}>
            {index + 1}. {item.title}.
          </span>{" "}
          <span className={muted}>{item.tip}</span>
        </li>
      ))}
    </ol>
  );
  return (
    <section
      aria-labelledby="gbp-playbook-title"
      className={
        dark
          ? "mx-auto mt-14 max-w-3xl rounded-3xl border border-white/15 bg-white/5 p-6 text-left"
          : "mt-8 rounded-3xl border border-slate-200 bg-white p-5 sm:p-6"
      }
    >
      <Heading id="gbp-playbook-title" className={dark ? "text-2xl font-semibold" : "text-lg font-semibold"}>
        Google Business Profile: what the data shows
      </Heading>
      <p className={`mt-1 text-sm ${muted}`}>{GBP_PLAYBOOK_NOTE}</p>

      <h3 className={`mt-5 text-sm font-semibold ${dark ? "text-violet-200" : "text-violet-800"}`}>The 8 basics</h3>
      <ul className="mt-2 grid gap-2 sm:grid-cols-2">
        {GBP_BASICS.map((basic) => (
          <li key={basic.id} className={`flex items-start gap-2 text-sm ${dark ? "text-white/85" : "text-slate-800"}`}>
            <span aria-hidden className={dark ? "text-emerald-300" : "text-emerald-600"}>✓</span>
            {basic.label}
          </li>
        ))}
      </ul>

      {dark ? (
        <>
          <h3 className="mt-6 text-sm font-semibold text-violet-200">What moves the needle</h3>
          {tips}
        </>
      ) : (
        <details className="mt-6">
          <summary className="cursor-pointer text-sm font-semibold text-violet-800">What moves the needle ({GBP_TIPS.length} tips)</summary>
          {tips}
        </details>
      )}
    </section>
  );
}
