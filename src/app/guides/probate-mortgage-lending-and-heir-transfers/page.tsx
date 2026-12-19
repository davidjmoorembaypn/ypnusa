import type { Metadata } from "next";
import Link from "next/link";
import { CALCULATOR_DISCLAIMER } from "@/components/calculator-disclaimer";
import { CerebroLiveDemo } from "@/components/homepage/cerebro-live-demo";
import { HeirBuyoutEstimator } from "@/components/heir-buyout-estimator";
import { AuthorReviewerCard } from "@/components/seo/author-reviewer-card";
import { Breadcrumbs } from "@/components/seo/breadcrumbs";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import { SponsoredAttorneys } from "@/components/sponsored-attorneys";
import {
  DEADLOCK_PATHS,
  FIRST_30_DAYS,
  PATHS,
  PROBATE_CHECKED_ON,
  PROBATE_DESCRIPTION,
  PROBATE_DISCLAIMER,
  PROBATE_FAQS,
  PROBATE_FUNNEL_SOURCE,
  PROBATE_H1,
  PROBATE_PATH,
  PROBATE_REVIEWED_BY_DAVID,
  PROBATE_SOURCES,
  PROBATE_TITLE,
  SUCCESSOR_DOCUMENTS,
} from "@/content/probate-guide";
import { activeSponsors, demoScenarios } from "@/lib/admin-controls";
import { AUTHOR_NAME, NMLS_ID } from "@/lib/author";
import { isFeatureOn } from "@/lib/feature-flags";
import { faqJsonLd, jsonLdScript, marketingMetadata } from "@/lib/seo";
import { MARKETING_SITE_URL, marketingUrl } from "@/lib/site";

export const metadata: Metadata = {
  ...marketingMetadata({ title: PROBATE_TITLE, description: PROBATE_DESCRIPTION, path: PROBATE_PATH, absoluteTitle: true }),
  robots: { index: true, follow: true },
};

const ARTICLE_ID = `${marketingUrl(PROBATE_PATH)}#article`;
const ARTICLE = {
  "@context": "https://schema.org",
  "@type": "Article",
  "@id": ARTICLE_ID,
  headline: PROBATE_H1,
  description: PROBATE_DESCRIPTION,
  url: marketingUrl(PROBATE_PATH),
  mainEntityOfPage: marketingUrl(PROBATE_PATH),
  datePublished: PROBATE_CHECKED_ON,
  dateModified: PROBATE_CHECKED_ON,
  inLanguage: "en-US",
  isPartOf: { "@id": `${MARKETING_SITE_URL}/#website` },
  author: { "@id": `${MARKETING_SITE_URL}/#organization` },
  publisher: { "@id": `${MARKETING_SITE_URL}/#organization` },
  citation: PROBATE_SOURCES.map(([, url]) => url),
};

const H2 = "mt-14 scroll-mt-24 text-2xl font-semibold tracking-tight sm:text-3xl";
const H3 = "mt-8 text-lg font-semibold";
const P = "mt-3 leading-7 text-slate-700";
const A = "font-semibold text-violet-800 underline";
const CARD = "rounded-2xl border border-slate-200 bg-white p-5";

const CONTENTS = [
  ["first-30-days", "First 30 days"],
  ["garn-st-germain", "Can the lender call the loan?"],
  ["options", "Your four options"],
  ["title", "How title transfers"],
  ["sibling-dispute", "When a sibling won't cooperate"],
  ["estimator", "Buyout vs. sell estimator"],
  ["loan-officer", "Find a loan officer by ZIP code"],
  ["faq", "Questions and answers"],
] as const;

/** The property's ZIP code goes to the borrower form, which routes by it. A plain form, so it works without JavaScript. */
function ZipHandoff({ id }: { id: string }) {
  return (
    <form action="/embed/intake" method="get" className="rounded-2xl bg-slate-900 p-5 text-white sm:p-6">
      <input type="hidden" name="funnelSource" value={PROBATE_FUNNEL_SOURCE} />
      <label htmlFor={id} className="block text-lg font-semibold">
        Enter the property&rsquo;s ZIP code to connect with the licensed loan officer holding that territory
      </label>
      <div className="mt-4 flex flex-wrap gap-3">
        <input id={id} name="zip" required inputMode="numeric" autoComplete="postal-code" pattern="\d{5}" maxLength={5} placeholder="ZIP code" title="Five digits, like 93618" className="min-h-12 w-40 rounded-full border border-slate-300 bg-white px-5 text-base text-slate-900" />
        <button type="submit" className="min-h-12 rounded-full bg-amber-400 px-6 text-sm font-bold text-slate-950">Continue</button>
      </div>
      <p className="mt-3 text-sm leading-6 text-slate-200">
        Free, with no obligation. If no YPN USA loan officer holds that ZIP code yet, your request goes to {AUTHOR_NAME} (NMLS #{NMLS_ID}). A loan officer can only help with loans in states where they are licensed.
      </p>
    </form>
  );
}

export default function ProbateLendingGuidePage() {
  return (
    <div className="ypn-light flex min-h-full flex-col bg-slate-50 text-slate-900">
      <SiteHeader tone="light" />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdScript(ARTICLE) }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdScript(faqJsonLd(PROBATE_FAQS)) }} />
      <main id="main-content" className="mx-auto w-full max-w-4xl px-4 py-12 sm:px-6">
        <Breadcrumbs
          tone="light"
          items={[
            { name: "Home", href: "/" },
            { name: "Guides", href: "/guides" },
            { name: "Probate and inherited homes", href: PROBATE_PATH },
          ]}
        />
        <h1 className="mt-6 text-balance text-3xl font-semibold tracking-tight sm:text-5xl">{PROBATE_H1}</h1>
        <p className="mt-5 text-lg leading-8 text-slate-700">
          Losing someone is hard enough without a mortgage to figure out. This guide explains, in plain English, what happens to the home loan, what an heir can do with the house, and what to do when the family doesn&rsquo;t agree.
        </p>
        {PROBATE_REVIEWED_BY_DAVID ? (
          <AuthorReviewerCard path={PROBATE_PATH} pageName={PROBATE_H1} pageId={ARTICLE_ID} pageType="Article" written={false} className="mt-6" />
        ) : (
          <p className="mt-5 text-sm leading-6 text-slate-700">
            Published by YPN USA, founded by{" "}
            <Link href="/about-david-moore" rel="author" className={A}>{AUTHOR_NAME}</Link> (NMLS #{NMLS_ID}), a loan officer with 25+ years of experience and 2,000+ loans closed. Laws and rules checked{" "}
            <time dateTime={PROBATE_CHECKED_ON}>December 19, 2026</time>. See our <Link href="/editorial-policy" className={A}>editorial policy</Link>.
          </p>
        )}
        <p className="mt-6 rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm font-medium leading-6">{PROBATE_DISCLAIMER}</p>

        <nav aria-label="On this page" className={`${CARD} mt-8`}>
          <p className="font-semibold">On this page</p>
          <ul className="mt-2 grid gap-x-6 sm:grid-cols-2">
            {CONTENTS.map(([id, label]) => (
              <li key={id}><a href={`#${id}`} className="inline-flex min-h-10 items-center text-sm text-violet-800 underline">{label}</a></li>
            ))}
          </ul>
        </nav>

        <h2 id="first-30-days" className={H2}>First 30 days: a checklist for an inherited home with a mortgage</h2>
        <p className={P}>The bills on the house don&rsquo;t stop when the owner dies, and probate doesn&rsquo;t pause them. These steps protect the home while the family works out the rest.</p>
        <ol className="mt-5 grid gap-3 sm:grid-cols-2">
          {FIRST_30_DAYS.map(([title, body], index) => (
            <li key={title} className={CARD}>
              <h3 className="font-semibold">{index + 1}. {title}</h3>
              <p className="mt-2 text-sm leading-6 text-slate-700">{body}</p>
            </li>
          ))}
        </ol>
        <h3 className={H3}>Become a &ldquo;confirmed successor in interest&rdquo;</h3>
        <p className={P}>
          Servicers often won&rsquo;t discuss a loan with anyone but the borrower. Federal servicing rules (12 CFR § 1024.31) fix that for heirs. Once the servicer confirms who you are and that you have an ownership interest, it must treat you as a borrower under those rules. You can get statements and payoff figures and, if the home is your main residence, apply for help with the payments. Being confirmed does not by itself make you personally responsible for the loan.
        </p>
        <p className={P}>Ask the servicer in writing what it needs. It usually comes down to:</p>
        <ul className="mt-3 list-disc space-y-1.5 pl-6 text-slate-700">
          {SUCCESSOR_DOCUMENTS.map((item) => <li key={item}>{item}</li>)}
        </ul>

        <h2 id="garn-st-germain" className={H2}>The Garn&ndash;St. Germain Act: can the lender demand the full balance?</h2>
        <p className={P}>
          Most mortgages have a &ldquo;due-on-sale&rdquo; clause that lets the lender ask for the whole balance when the home changes hands. A federal law, the Garn&ndash;St. Germain Act (12 U.S.C. § 1701j-3), generally blocks that when a home with fewer than five units passes to a relative because the borrower died. The federal regulation adds that the relative lives in the home or is going to.
        </p>
        <p className={P}>It has limits:</p>
        <ul className="mt-3 list-disc space-y-2 pl-6 text-slate-700">
          <li>The payments have to stay current. The law does not stop a foreclosure for missed payments.</li>
          <li>Reverse mortgages (HECMs) are different. They generally come due when the last borrower dies, though an eligible surviving spouse may be able to stay.</li>
          <li>Taking cash out to pay co-heirs means a new loan, with the usual income, credit and appraisal review.</li>
          <li>An heir who isn&rsquo;t a relative, or who plans to rent the home out, may not be covered. Ask an attorney.</li>
        </ul>
        <p className={P}>For more on an heir&rsquo;s rights, read <Link href="/mortgage-loans/life-events/inherited-home" className={A}>mortgages on an inherited home</Link>.</p>

        <h2 id="options" className={H2}>Four mortgage and property paths compared</h2>
        <div className="mt-5 overflow-x-auto rounded-2xl border border-slate-200 bg-white" tabIndex={0} role="region" aria-label="Four paths compared, scrolls sideways">
          <table className="w-full min-w-[44rem] text-left text-sm">
            <thead className="bg-slate-100"><tr>{["Path", "What happens", "The loan", "Watch for"].map((head) => <th key={head} scope="col" className="p-3">{head}</th>)}</tr></thead>
            <tbody>
              {PATHS.map((path) => (
                <tr key={path.name} className="border-t border-slate-200 align-top">
                  <th scope="row" className="w-44 p-3 font-semibold">{path.name}</th>
                  <td className="p-3 leading-6 text-slate-700">{path.what}</td>
                  <td className="p-3 leading-6 text-slate-700">{path.loan}</td>
                  <td className="p-3 leading-6 text-slate-700">{path.watch}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <h2 id="title" className={H2}>How title transfers work</h2>
        <p className={P}>A lender can only make a loan to someone who owns the home or is buying it, so the title usually has to be settled first. How that happens depends on how the owner held the property.</p>
        <div className="mt-5 grid gap-4 sm:grid-cols-2">
          <div className={CARD}>
            <h3 className="font-semibold">If the home was in a living trust</h3>
            <p className="mt-2 text-sm leading-6 text-slate-700">The successor trustee named in the trust signs a deed to the heirs or to a buyer. This usually avoids a probate court case. The title company will ask for a certification of trust and a death certificate.</p>
          </div>
          <div className={CARD}>
            <h3 className="font-semibold">If the home goes through probate</h3>
            <p className="mt-2 text-sm leading-6 text-slate-700">The court appoints an executor (named in the will) or an administrator (when there is no will) and issues Letters Testamentary or Letters of Administration. That person signs the deed once the law or the court allows it.</p>
          </div>
        </div>
        <p className={P}>
          Either way, a title company searches for anything that must be cleared first, such as old liens, unpaid taxes, a missing signature or a misspelled name. Record the new deed with the county, and ask the assessor which change-of-ownership forms are due. Skipping these steps is a common reason a later refinance or sale stalls.
        </p>

        <section aria-labelledby="sibling-dispute" className="mt-14 rounded-3xl border border-violet-200 bg-white p-5 sm:p-8">
          <h2 id="sibling-dispute" className="scroll-mt-24 text-2xl font-semibold tracking-tight sm:text-3xl">What to do when a sibling or family member tries to keep the property after someone dies</h2>
          <p className={P}>One sibling moves in, stops answering, or says the house is theirs. It is common, and there is an order to handle it in.</p>

          <h3 className={H3}>Step 1: Check who controls the property right now</h3>
          <p className={P}><strong>Before it&rsquo;s distributed.</strong> During probate or trust administration, the court-appointed personal representative or the trustee generally controls the property and pays its costs from the estate. An individual sibling doesn&rsquo;t, whatever was promised.</p>
          <p className={P}><strong>After it&rsquo;s distributed.</strong> Siblings who receive title together usually own it as <strong>tenants in common</strong>. Each has a right to use the whole home. One co-owner generally can&rsquo;t evict another, change the locks or shut off the utilities without risking a legal claim.</p>

          <h3 className={H3}>Step 2: If one sibling is living in the house</h3>
          <ul className="mt-3 list-disc space-y-2 pl-6 leading-7 text-slate-700">
            <li><strong>Get an independent licensed appraisal early.</strong> Most fights are really about the number.</li>
            <li><strong>Put it in writing:</strong> how long they can stay, who pays the mortgage, taxes, insurance and utilities, and what happens at the end.</li>
            <li><strong>Save every receipt</strong> for the mortgage, taxes, insurance and necessary repairs. Courts often credit these when they settle accounts between co-owners.</li>
            <li><strong>Don&rsquo;t assume they owe rent.</strong> In many states a co-owner living in the home owes the others rent only if they shut the others out. The law calls that an &ldquo;ouster.&rdquo;</li>
            <li><strong>Talk to a probate attorney early</strong> about a formal written demand for access or rent. In California, Civil Code section 843 sets out such a demand and gives the occupant 60 days to offer shared possession.</li>
          </ul>

          <h3 className={H3}>Step 3: Four ways to break the deadlock</h3>
          <div className="mt-4 overflow-x-auto rounded-xl border border-slate-200" tabIndex={0} role="region" aria-label="Four ways to resolve a sibling dispute, scrolls sideways">
            <table className="w-full min-w-[46rem] text-left text-sm">
              <thead className="bg-slate-100"><tr>{["Path", "How it works", "Rough time", "Rough cost", "Good to know"].map((head) => <th key={head} scope="col" className="p-3">{head}</th>)}</tr></thead>
              <tbody>
                {DEADLOCK_PATHS.map((path) => (
                  <tr key={path.name} className="border-t border-slate-200 align-top">
                    <th scope="row" className="w-40 p-3 font-semibold">{path.name}</th>
                    <td className="p-3 leading-6 text-slate-700">{path.how}</td>
                    <td className="w-24 p-3 leading-6 text-slate-700">{path.time}</td>
                    <td className="w-36 p-3 leading-6 text-slate-700">{path.cost}</td>
                    <td className="p-3 leading-6 text-slate-700">{path.note}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="mt-3 text-xs leading-5 text-slate-700">Times and costs are rough planning ranges, not quotes or statistics. They vary widely by state, county and how much the family disagrees. Ask an attorney or mediator for a written estimate.</p>
        </section>

        <h2 id="estimator" className={H2}>Heir buyout vs. sell estimator</h2>
        <p className={P}>See roughly what each heir&rsquo;s share is, and how large a loan one heir would need to keep the home.</p>
        <HeirBuyoutEstimator />

        <section id="loan-officer" aria-label="Find a loan officer" className="mt-14 scroll-mt-24">
          <ZipHandoff id="probate-zip" />
        </section>

        {isFeatureOn("home_live_demo") ? (
          <section className="mt-14">
            <h2 className="text-2xl font-semibold tracking-tight">See how Cerebro handles the first conversation</h2>
            <p className={P}>Cerebro is the AI assistant on our loan officers&rsquo; pages. This is a demo, so please use made-up details. Tap &ldquo;Inherited Home&rdquo; to see what a loan officer would receive.</p>
            <div className="mt-6"><CerebroLiveDemo scenarios={[...demoScenarios()].sort((a, b) => Number(b.id === "heir") - Number(a.id === "heir"))} source="probate_guide" /></div>
          </section>
        ) : null}

        <h2 id="faq" className={H2}>Questions heirs ask most</h2>
        <div className="mt-5 space-y-3">
          {PROBATE_FAQS.map((item) => (
            <details key={item.q} className={CARD}>
              <summary className="cursor-pointer font-semibold">{item.q}</summary>
              <p className="mt-3 text-sm leading-7 text-slate-700">{item.a}</p>
            </details>
          ))}
        </div>

        <SponsoredAttorneys sponsors={activeSponsors()} />

        <section className="mt-14">
          <h2 className="text-lg font-semibold">Sources</h2>
          <p className="mt-2 text-sm text-slate-700">Rules change, and your state&rsquo;s may differ. Follow the links for the current text.</p>
          <ul className="mt-3 space-y-2 text-sm">
            {PROBATE_SOURCES.map(([label, url]) => (
              <li key={url}><a href={url} rel="noopener noreferrer" target="_blank" className="text-violet-800 underline">{label}</a></li>
            ))}
          </ul>
        </section>

        <section className="mt-10">
          <h2 className="text-lg font-semibold">Related guides</h2>
          <ul className="mt-3 space-y-2 text-sm">
            <li><Link href="/mortgage-loans/life-events/inherited-home" className={A}>Mortgages on an inherited home</Link></li>
            <li><Link href="/mortgage-loans/refi" className={A}>Refinance loans</Link></li>
            <li><Link href="/mortgage-loans/dscr" className={A}>DSCR loans for a rental you keep</Link></li>
            <li><Link href="/guides" className={A}>All guides</Link></li>
          </ul>
        </section>

        <p className="mt-10 rounded-lg border border-slate-200 bg-white px-4 py-3 text-xs leading-5 text-slate-700">
          {CALCULATOR_DISCLAIMER} See <Link href="/licensing-disclosures" className="underline">Licensing &amp; Disclosures</Link>. Equal Housing Opportunity.
        </p>
      </main>
      <SiteFooter tone="light" />
    </div>
  );
}
