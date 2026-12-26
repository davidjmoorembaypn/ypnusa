import Link from "next/link";
import { Breadcrumbs } from "@/components/seo/breadcrumbs";
import { TrackedLink } from "@/components/tracked-link";
import { AUTHOR_NAME } from "@/lib/author";
import { FOUNDER_NMLS_PARENTHETICAL } from "@/lib/founder-license";
import { faqJsonLd, jsonLdScript } from "@/lib/seo";
import { MARKETING_SITE_URL, marketingUrl } from "@/lib/site";
import {
  FHA_FLOOR_ONE_UNIT,
  LOAN_LIMITS_CHECKED_ON,
  LOAN_LIMITS_FUNNEL_SOURCE,
  LOAN_LIMITS_HUB_PATH,
  LOAN_LIMIT_SOURCES,
  LOAN_LIMIT_STATES,
  isLoanLimitStateIndexable,
  countiesForState,
  countiesForZip,
  loanLimitStatePath,
  nationalLimits,
  stateSummary,
  usd,
  type CountyLimits,
} from "@/lib/loan-limits";

const INTAKE_HREF = `/embed/intake?funnelSource=${LOAN_LIMITS_FUNNEL_SOURCE}`;
const DISCLAIMER =
  "Marketing technology only — not a commitment to lend. YPN USA is not a lender, broker or bank. Loan limits are public figures, not a rate quote, a credit decision or a promise of approval. A licensed loan officer confirms what applies to your property.";

/**
 * The borrower's ZIP code goes to the intake, which routes the request to the loan officer who holds that ZIP
 * code. A plain form, so it works without JavaScript. No pricing link and no loan-officer marketing copy.
 */
function ZipHandoff({ zip }: { zip?: string }) {
  return (
    <section aria-labelledby="ll-handoff" className="mt-10 rounded-2xl border border-white/10 bg-white/5 p-5">
      <h2 id="ll-handoff" className="text-lg font-semibold text-white">Find the loan officer for your ZIP code</h2>
      <p className="mt-2 text-sm leading-6 text-white/75">
        Loan limits only set the ceiling. A loan officer can tell you what you may qualify for and what applies to the home you want.
      </p>
      <form action="/embed/intake" method="get" className="mt-4">
        <input type="hidden" name="funnelSource" value={LOAN_LIMITS_FUNNEL_SOURCE} />
        <label htmlFor="ll-intake-zip" className="block text-sm font-semibold text-white">ZIP code of the home</label>
        <div className="mt-2 flex flex-wrap gap-3">
          <input
            id="ll-intake-zip"
            autoComplete="postal-code"
            name="zip"
            required
            defaultValue={zip}
            inputMode="numeric"
            pattern="[0-9]{5}"
            maxLength={5}
            title="Five digits"
            className="min-h-12 w-36 rounded-full border border-white/25 bg-white px-5 text-base text-[#17152f]"
          />
          <button type="submit" className="min-h-12 rounded-full bg-white px-6 text-sm font-bold text-[#17152f] transition hover:bg-violet-100">
            Find my local loan officer
          </button>
        </div>
      </form>
      <p className="mt-3 text-sm text-white/70">
        Not sure of the ZIP code?{" "}
        <TrackedLink href={INTAKE_HREF} event="generate_lead_click" eventParams={{ source: LOAN_LIMITS_FUNNEL_SOURCE }} className="text-violet-300 underline hover:text-violet-200">
          Start with a few questions
        </TrackedLink>
      </p>
      <p className="mt-4 text-xs leading-5 text-white/60">
        Each ZIP code on YPN USA is held by one licensed loan officer once it is claimed. If nobody holds yours yet, your request goes to{" "}
        {AUTHOR_NAME}{FOUNDER_NMLS_PARENTHETICAL}. A loan officer can only help with loans in states where they are licensed. {DISCLAIMER}
      </p>
    </section>
  );
}

function ZipLookupForm({ zip }: { zip?: string }) {
  return (
    <form action={`${LOAN_LIMITS_HUB_PATH}/lookup`} method="get" className="mt-3">
      <label htmlFor="ll-lookup-zip" className="block text-sm font-semibold text-white">Look up the limit for a ZIP code</label>
      <div className="mt-2 flex flex-wrap gap-3">
        <input
          id="ll-lookup-zip"
          autoComplete="postal-code"
          name="zip"
          required
          defaultValue={zip}
          inputMode="numeric"
          pattern="[0-9]{5}"
          maxLength={5}
          title="Five digits"
          className="min-h-12 w-36 rounded-full border border-white/25 bg-white px-5 text-base text-[#17152f]"
        />
        <button type="submit" className="min-h-12 rounded-full border border-white/30 px-6 text-sm font-bold text-white transition hover:bg-white/10">
          Show limits
        </button>
      </div>
    </form>
  );
}

function SourceBlock() {
  const s = LOAN_LIMIT_SOURCES;
  return (
    <section aria-labelledby="ll-sources" className="mt-10 text-sm leading-6 text-white/70">
      <h2 id="ll-sources" className="text-lg font-semibold text-white">Sources and method</h2>
      <p className="mt-2">
        Conforming limits come from the Federal Housing Finance Agency&apos;s county lists:{" "}
        <a className="underline hover:text-white" href={s.fhfaCounty2026.url} rel="noopener noreferrer">2026</a> and{" "}
        <a className="underline hover:text-white" href={s.fhfaCounty2027.url} rel="noopener noreferrer">2027</a>
        {" "}(<a className="underline hover:text-white" href={s.fhfa.url} rel="noopener noreferrer">FHFA conforming loan limit values</a>). The FHA one-unit floor is from HUD&apos;s annual announcement of FHA
        limits; each county&apos;s FHA limit is set by HUD and appears in{" "}
        <a className="underline hover:text-white" href={s.hud.url} rel="noopener noreferrer">HUD&apos;s FHA mortgage limits lookup</a>.
        ZIP codes are matched to counties with the{" "}
        <a className="underline hover:text-white" href={s.census.url} rel="noopener noreferrer">Census Bureau&apos;s 2020 ZIP code area to county file</a>, which approximates ZIP codes.
        Figures last checked against these sources on {LOAN_LIMITS_CHECKED_ON}.
      </p>
      <p className="mt-3 text-xs text-white/60">{DISCLAIMER}</p>
    </section>
  );
}

function CountyTable({ rows, baseline }: { rows: readonly CountyLimits[]; baseline: { 2026: number; 2027: number } }) {
  return (
    <div className="mt-4 overflow-x-auto rounded-2xl border border-white/10">
      <table className="w-full min-w-[760px] text-left text-sm">
        <caption className="sr-only">Conforming loan limits by county, 2026 and 2027</caption>
        <thead className="bg-white/5 text-xs uppercase tracking-wide text-white/70">
          <tr>
            <th scope="col" className="px-3 py-2">County</th>
            <th scope="col" className="px-3 py-2">2026 · 1 unit</th>
            <th scope="col" className="px-3 py-2">2027 · 1 unit</th>
            <th scope="col" className="px-3 py-2">2027 · 2 units</th>
            <th scope="col" className="px-3 py-2">2027 · 3 units</th>
            <th scope="col" className="px-3 py-2">2027 · 4 units</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-white/10 text-white/85">
          {rows.map((c) => (
            <tr key={c.fips}>
              <th scope="row" className="px-3 py-2 font-medium text-white">{c.name}</th>
              <td className="px-3 py-2">{usd(c.y2026[0])}{c.y2026[0] > baseline[2026] ? " *" : ""}</td>
              <td className="px-3 py-2">{usd(c.y2027[0])}{c.y2027[0] > baseline[2027] ? " *" : ""}</td>
              <td className="px-3 py-2">{usd(c.y2027[1])}</td>
              <td className="px-3 py-2">{usd(c.y2027[2])}</td>
              <td className="px-3 py-2">{usd(c.y2027[3])}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

const baselines = () => ({ 2026: nationalLimits(2026)[0].baseline, 2027: nationalLimits(2027)[0].baseline });

export const LOAN_LIMIT_HUB_FAQ = () => {
  const b = baselines();
  return [
    {
      q: "What is the 2027 conforming loan limit?",
      a: `For a one-unit home, the 2027 baseline conforming loan limit is ${usd(b[2027])}, up from ${usd(b[2026])} in 2026. In counties FHFA treats as high-cost, the limit is higher, usually up to ${usd(nationalLimits(2027)[0].ceiling)}.`,
    },
    {
      q: "When do the 2027 loan limits start?",
      a: "FHFA's 2027 conforming limits apply to loans delivered to Fannie Mae and Freddie Mac on or after January 1, 2027, and FHA's 2027 limits apply to case numbers assigned on or after January 1, 2027. The 2026 limits apply until then.",
    },
    {
      q: "Is the FHA loan limit the same as the conforming limit?",
      a: `No. HUD sets FHA limits for each county, between a floor and a ceiling. For a one-unit home the 2027 floor is ${usd(FHA_FLOOR_ONE_UNIT[2027])} and the ceiling is 150% of the conforming baseline, the same as the usual high-cost conforming limit. Check the county in HUD's FHA mortgage limits lookup.`,
    },
    {
      q: "What happens if my loan is above the limit?",
      a: "A loan above the conforming limit for the county is a jumbo loan. Jumbo loans are not bought by Fannie Mae or Freddie Mac, so lenders set their own down payment, credit and reserve rules. A loan officer can explain the options for your home.",
    },
  ];
};

function Shell({ children, crumbs }: { children: React.ReactNode; crumbs: Array<{ name: string; href: string }> }) {
  return (
    <div className="mx-auto max-w-4xl px-6 py-12">
      <Breadcrumbs items={crumbs} />
      {children}
    </div>
  );
}

export function LoanLimitsHubPage() {
  const b = baselines();
  const n26 = nationalLimits(2026);
  const n27 = nationalLimits(2027);
  const faq = LOAN_LIMIT_HUB_FAQ();
  const url = marketingUrl(LOAN_LIMITS_HUB_PATH);
  const webPage = {
    "@context": "https://schema.org",
    "@type": "WebPage",
    "@id": `${url}#page`,
    url,
    name: "Conforming and FHA loan limits by county, 2026 and 2027",
    inLanguage: "en-US",
    isPartOf: { "@id": `${MARKETING_SITE_URL}/#website` },
    publisher: { "@id": `${MARKETING_SITE_URL}/#organization` },
    dateModified: LOAN_LIMITS_CHECKED_ON,
    citation: [LOAN_LIMIT_SOURCES.fhfa.url, LOAN_LIMIT_SOURCES.hud.url],
  };
  const crumbs = [
    { name: "Home", href: "/" },
    { name: "Mortgage Loans", href: "/mortgage-loans" },
    { name: "Loan limits", href: LOAN_LIMITS_HUB_PATH },
  ];
  return (
    <Shell crumbs={crumbs}>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdScript(webPage) }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdScript(faqJsonLd(faq)) }} />
      <p className="mt-6 text-xs font-semibold uppercase tracking-[0.25em] text-violet-300">Mortgage guide</p>
      <h1 className="mt-3 text-3xl font-semibold tracking-tight sm:text-4xl">Conforming and FHA loan limits by county, 2026 and 2027</h1>
      <p className="mt-5 text-base leading-7 text-white/75">
        The 2027 baseline conforming loan limit for a one-unit home is {usd(b[2027])}, up from {usd(b[2026])} in 2026. Counties with higher home prices
        have higher limits, usually up to {usd(n27[0].ceiling)} for 2027. Pick your state or look up a ZIP code to see the limit for your county.
      </p>
      <p className="mt-3 text-sm leading-6 text-white/60">
        The 2026 limits apply until the end of the year. The 2027 limits start on January 1, 2027.
      </p>

      <section aria-labelledby="ll-national" className="mt-8">
        <h2 id="ll-national" className="text-lg font-semibold text-white">Conforming limits: baseline and high-cost limit</h2>
        <div className="mt-3 overflow-x-auto rounded-2xl border border-white/10">
          <table className="w-full min-w-[640px] text-left text-sm">
            <caption className="sr-only">National conforming loan limits by number of units</caption>
            <thead className="bg-white/5 text-xs uppercase tracking-wide text-white/70">
              <tr>
                <th scope="col" className="px-3 py-2">Home</th>
                <th scope="col" className="px-3 py-2">2026 baseline</th>
                <th scope="col" className="px-3 py-2">2026 high-cost</th>
                <th scope="col" className="px-3 py-2">2027 baseline</th>
                <th scope="col" className="px-3 py-2">2027 high-cost</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/10 text-white/85">
              {n27.map((row, i) => (
                <tr key={row.units}>
                  <th scope="row" className="px-3 py-2 font-medium text-white">{row.units} {row.units === 1 ? "unit" : "units"}</th>
                  <td className="px-3 py-2">{usd(n26[i].baseline)}</td>
                  <td className="px-3 py-2">{usd(n26[i].ceiling)}</td>
                  <td className="px-3 py-2">{usd(row.baseline)}</td>
                  <td className="px-3 py-2">{usd(row.ceiling)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-2 text-xs text-white/60">The baseline applies in most counties. The high-cost limit, 150% of the baseline, applies in the highest-cost counties. A few counties, such as Maui County in Hawaii, are set slightly higher.</p>
      </section>

      <section aria-labelledby="ll-fha" className="mt-8">
        <h2 id="ll-fha" className="text-lg font-semibold text-white">FHA limits for a one-unit home</h2>
        <div className="mt-3 overflow-x-auto rounded-2xl border border-white/10">
          <table className="w-full min-w-[480px] text-left text-sm">
            <caption className="sr-only">FHA one-unit loan limit floor and ceiling</caption>
            <thead className="bg-white/5 text-xs uppercase tracking-wide text-white/70">
              <tr>
                <th scope="col" className="px-3 py-2">Year</th>
                <th scope="col" className="px-3 py-2">FHA floor</th>
                <th scope="col" className="px-3 py-2">FHA ceiling</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/10 text-white/85">
              <tr><th scope="row" className="px-3 py-2 font-medium text-white">2026</th><td className="px-3 py-2">{usd(FHA_FLOOR_ONE_UNIT[2026])}</td><td className="px-3 py-2">{usd(n26[0].ceiling)}</td></tr>
              <tr><th scope="row" className="px-3 py-2 font-medium text-white">2027</th><td className="px-3 py-2">{usd(FHA_FLOOR_ONE_UNIT[2027])}</td><td className="px-3 py-2">{usd(n27[0].ceiling)}</td></tr>
            </tbody>
          </table>
        </div>
        <p className="mt-2 text-xs leading-5 text-white/60">
          HUD sets each county&apos;s FHA limit between the floor and the ceiling, so it can differ from the conforming limit. Find yours in{" "}
          <a className="underline hover:text-white" href={LOAN_LIMIT_SOURCES.hud.url} rel="noopener noreferrer">HUD&apos;s lookup</a>. Learn how{" "}
          <Link href="/mortgage-loans/fha" className="underline hover:text-white">FHA loans</Link>,{" "}
          <Link href="/mortgage-loans/conventional" className="underline hover:text-white">conventional loans</Link> and{" "}
          <Link href="/mortgage-loans/jumbo" className="underline hover:text-white">jumbo loans</Link> work.
        </p>
      </section>

      <section aria-labelledby="ll-zip" className="mt-8">
        <h2 id="ll-zip" className="text-lg font-semibold text-white">Look up your county</h2>
        <ZipLookupForm />
        <h3 className="mt-6 text-sm font-semibold text-white">Or choose a state</h3>
        <ul className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2 text-sm sm:grid-cols-3">
          {LOAN_LIMIT_STATES.map((s) => (
            <li key={s.slug}>
              <Link href={loanLimitStatePath(s)} className="text-violet-300 underline hover:text-violet-200">{s.name}</Link>
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="ll-faq" className="mt-10">
        <h2 id="ll-faq" className="text-lg font-semibold text-white">Loan limit questions</h2>
        <dl className="mt-3 space-y-4">
          {faq.map((item) => (
            <div key={item.q}>
              <dt className="text-sm font-semibold text-white">{item.q}</dt>
              <dd className="mt-1 text-sm leading-6 text-white/75">{item.a}</dd>
            </div>
          ))}
        </dl>
      </section>

      <ZipHandoff />
      <SourceBlock />
    </Shell>
  );
}

export function LoanLimitsStatePage({ state }: { state: { code: string; name: string; slug: string } }) {
  const rows = countiesForState(state.code);
  const b = baselines();
  const sum = stateSummary(state.code);
  const url = marketingUrl(loanLimitStatePath(state));
  // Previous/next step through the states that are in search, wrapping at the ends, so every listed
  // state page is linked from two listed neighbours plus the hub.
  const pool = isLoanLimitStateIndexable(state.code) ? LOAN_LIMIT_STATES.filter((s) => isLoanLimitStateIndexable(s.code)) : LOAN_LIMIT_STATES;
  const idx = pool.findIndex((s) => s.slug === state.slug);
  const prev = pool.length > 1 ? pool[(idx - 1 + pool.length) % pool.length] : undefined;
  const next = pool.length > 2 ? pool[(idx + 1) % pool.length] : undefined;
  const webPage = {
    "@context": "https://schema.org",
    "@type": "WebPage",
    "@id": `${url}#page`,
    url,
    name: `${state.name} conforming loan limits by county, 2026 and 2027`,
    inLanguage: "en-US",
    isPartOf: { "@id": `${MARKETING_SITE_URL}/#website` },
    publisher: { "@id": `${MARKETING_SITE_URL}/#organization` },
    dateModified: LOAN_LIMITS_CHECKED_ON,
    citation: [LOAN_LIMIT_SOURCES.fhfa.url],
  };
  const crumbs = [
    { name: "Home", href: "/" },
    { name: "Mortgage Loans", href: "/mortgage-loans" },
    { name: "Loan limits", href: LOAN_LIMITS_HUB_PATH },
    { name: state.name, href: loanLimitStatePath(state) },
  ];
  return (
    <Shell crumbs={crumbs}>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdScript(webPage) }} />
      <p className="mt-6 text-xs font-semibold uppercase tracking-[0.25em] text-violet-300">Mortgage guide</p>
      <h1 className="mt-3 text-3xl font-semibold tracking-tight sm:text-4xl">{state.name} conforming loan limits by county, 2026 and 2027</h1>
      <p className="mt-5 text-base leading-7 text-white/75">
        {sum.above2027 === 0
          ? `All ${sum.counties} ${state.name} counties are at the national baseline for 2027, ${usd(b[2027])} for a one-unit home (${usd(b[2026])} in 2026).`
          : `${sum.above2027} of ${sum.counties} ${state.name} counties are above the ${usd(b[2027])} one-unit baseline for 2027, up to ${usd(sum.top.y2027[0])} in ${sum.top.name}. The other ${sum.counties - sum.above2027} are at the baseline.`}{" "}
        {sum.above2026 !== sum.above2027 ? `In 2026, ${sum.above2026} counties were above the ${usd(b[2026])} baseline. ` : ""}
        An asterisk marks a county above the baseline.
      </p>
      {state.code === "CT" ? (
        <p className="mt-3 text-sm leading-6 text-white/60">
          Connecticut now reports by planning region instead of county. FHFA lists the regions below, so ZIP code lookup does not cover Connecticut; ask a loan officer which region applies.
        </p>
      ) : null}
      <section aria-labelledby="ll-table" className="mt-8">
        <h2 id="ll-table" className="text-lg font-semibold text-white">{state.name} {state.code === "CT" ? "planning regions" : "counties"}</h2>
        <CountyTable rows={rows} baseline={b} />
        <p className="mt-2 text-xs text-white/60">Two-, three- and four-unit limits are for 2027. FHA limits for each county are in HUD&apos;s lookup, linked below.</p>
      </section>
      <ZipHandoff />
      <nav aria-label="Other states" className="mt-8 flex flex-wrap justify-between gap-3 text-sm">
        {prev ? <Link href={loanLimitStatePath(prev)} className="text-violet-300 underline hover:text-violet-200">← {prev.name}</Link> : <span />}
        <Link href={LOAN_LIMITS_HUB_PATH} className="text-violet-300 underline hover:text-violet-200">All loan limits</Link>
        {next ? <Link href={loanLimitStatePath(next)} className="text-violet-300 underline hover:text-violet-200">{next.name} →</Link> : <span />}
      </nav>
      <SourceBlock />
    </Shell>
  );
}

export function LoanLimitsLookupPage({ zip }: { zip?: string }) {
  const valid = zip && /^\d{5}$/.test(zip) ? zip : undefined;
  const found = valid ? countiesForZip(valid) : null;
  const b = baselines();
  const crumbs = [
    { name: "Home", href: "/" },
    { name: "Mortgage Loans", href: "/mortgage-loans" },
    { name: "Loan limits", href: LOAN_LIMITS_HUB_PATH },
    { name: "ZIP code lookup", href: `${LOAN_LIMITS_HUB_PATH}/lookup` },
  ];
  const known = found?.filter((r) => r.county) ?? [];
  return (
    <Shell crumbs={crumbs}>
      <h1 className="mt-6 text-3xl font-semibold tracking-tight sm:text-4xl">Loan limits by ZIP code</h1>
      <ZipLookupForm zip={valid} />
      {zip && !valid ? <p className="mt-6 text-sm text-white/75">Enter a five-digit ZIP code.</p> : null}
      {valid && !found ? <p className="mt-6 text-sm text-white/75">We could not find ZIP code {valid}. <Link href={LOAN_LIMITS_HUB_PATH} className="text-violet-300 underline">Browse by state</Link> instead.</p> : null}
      {valid && found && known.length === 0 ? (
        <p className="mt-6 text-sm leading-6 text-white/75">
          ZIP code {valid} is in Connecticut, which now reports loan limits by planning region. See the{" "}
          <Link href={`${LOAN_LIMITS_HUB_PATH}/connecticut`} className="text-violet-300 underline">Connecticut table</Link> or ask a loan officer which region applies.
        </p>
      ) : null}
      {valid && known.length > 0 ? (
        <section aria-labelledby="ll-result" className="mt-8">
          <h2 id="ll-result" className="text-lg font-semibold text-white">
            ZIP code {valid} {known.length > 1 ? `touches ${known.length} counties` : `is in ${known[0].county!.name}, ${known[0].county!.state}`}
          </h2>
          {known.length > 1 ? (
            <p className="mt-2 text-sm leading-6 text-white/70">
              A ZIP code can cross county lines, and the limit depends on the county where the home is. Check the one that matches the property.
            </p>
          ) : null}
          <CountyTable rows={known.map((r) => r.county!)} baseline={b} />
          <p className="mt-2 text-xs text-white/60">
            Share of the ZIP code area&apos;s land: {known.map((r) => `${r.county!.name} ${r.percent}%`).join(", ")}. Two-, three- and four-unit limits are for 2027.
          </p>
          <p className="mt-2 text-xs text-white/60">
            FHA limits for the county are in{" "}
            <a className="underline hover:text-white" href={LOAN_LIMIT_SOURCES.hud.url} rel="noopener noreferrer">HUD&apos;s lookup</a>.
          </p>
        </section>
      ) : null}
      <ZipHandoff zip={valid} />
      <SourceBlock />
    </Shell>
  );
}
