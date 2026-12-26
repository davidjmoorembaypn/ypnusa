import Link from "next/link";
import { ShareAndEmbed } from "@/components/embed/share-and-embed";
import { CopyCitation } from "@/components/reports/copy-citation";
import { AuthorReviewerCard } from "@/components/seo/author-reviewer-card";
import { Breadcrumbs } from "@/components/seo/breadcrumbs";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import { ALL_MLO_TOOLS, MLO_TOOLS_CHECKED_ON, MLO_TOOLS_EMBED_PATH, MLO_TOOLS_PATH, OFFICIAL_TOOL_GROUPS, YPN_TOOLS } from "@/content/mlo-tools";
import { homeTrail } from "@/lib/seo/breadcrumbs";
import { jsonLdScript, marketingMetadata } from "@/lib/seo";
import { MARKETING_SITE_URL } from "@/lib/site";

const NAME = "Free tools for mortgage loan officers";

export const metadata = marketingMetadata({
  title: "Free Tools Directory for Loan Officers | YPN USA",
  description: "Free tools for mortgage loan officers in one list: loan limits, FHA and VA condo lookups, license records, market data, calculators and website checks.",
  path: MLO_TOOLS_PATH,
  absoluteTitle: true,
});

const H2 = "text-2xl font-semibold text-[#13254a] lg:text-3xl";
const CARD = "flex h-full flex-col rounded-2xl border border-slate-200 bg-white p-5";
const LINK = "font-semibold text-[#13254a] underline";

export default function FreeToolsPage() {
  const url = `${MARKETING_SITE_URL}${MLO_TOOLS_PATH}`;
  const officialCount = OFFICIAL_TOOL_GROUPS.reduce((n, g) => n + g.tools.length, 0);
  const list = {
    "@context": "https://schema.org",
    "@type": "ItemList",
    "@id": `${url}#tools`,
    name: NAME,
    url,
    numberOfItems: ALL_MLO_TOOLS.length,
    itemListElement: ALL_MLO_TOOLS.map((tool, i) => ({
      "@type": "ListItem",
      position: i + 1,
      name: tool.name,
      description: tool.description,
      url: tool.href.startsWith("/") ? `${MARKETING_SITE_URL}${tool.href}` : tool.href,
    })),
  };
  return (
    <div className="flex min-h-screen flex-col bg-white text-slate-900">
      <SiteHeader />
      <main id="main-content" className="flex-1">
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdScript(list) }} />
        <section className="border-b border-slate-200 bg-slate-50">
          <div className="mx-auto w-full max-w-6xl px-4 py-12 sm:px-6">
            <Breadcrumbs items={homeTrail({ name: "Free tools", href: MLO_TOOLS_PATH })} tone="light" />
            <h1 className="mt-6 max-w-3xl text-balance text-4xl font-semibold leading-tight text-[#13254a] lg:text-5xl">{NAME}</h1>
            <p className="mt-5 max-w-3xl text-lg leading-relaxed text-slate-700">
              {ALL_MLO_TOOLS.length} free tools in one list: {officialCount} official lookups from agencies such as HUD, VA, USDA, FHFA and the CFPB, and {YPN_TOOLS.tools.length} of our own. Nobody
              pays to be listed here, and no link on this page earns a commission.
            </p>
            <nav aria-label="Tool groups" className="mt-6 flex flex-wrap gap-2">
              {[YPN_TOOLS, ...OFFICIAL_TOOL_GROUPS].map((group) => (
                <a
                  key={group.id}
                  href={`#${group.id}`}
                  className="inline-flex min-h-[44px] items-center rounded-full border border-slate-300 bg-white px-4 text-sm font-semibold text-[#13254a] hover:bg-slate-100"
                >
                  {group.heading}
                </a>
              ))}
            </nav>
          </div>
        </section>

        <div className="mx-auto w-full max-w-6xl space-y-14 px-4 py-12 sm:px-6">
          {[YPN_TOOLS, ...OFFICIAL_TOOL_GROUPS].map((group) => (
            <section key={group.id} id={group.id} className="scroll-mt-24">
              <h2 className={H2}>{group.heading}</h2>
              <p className="mt-2 max-w-3xl text-slate-700">{group.intro}</p>
              <ul className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {group.tools.map((tool) => (
                  <li key={tool.href} className={CARD}>
                    <h3 className="text-lg font-semibold">
                      {tool.href.startsWith("/") ? (
                        <Link href={tool.href} className={LINK}>{tool.name}</Link>
                      ) : (
                        <a href={tool.href} className={LINK} target="_blank" rel="noopener">{tool.name}</a>
                      )}
                    </h3>
                    <p className="mt-1 text-xs font-semibold uppercase tracking-wide text-slate-600">{tool.by}</p>
                    <p className="mt-3 text-sm leading-6 text-slate-700">{tool.description}</p>
                  </li>
                ))}
              </ul>
            </section>
          ))}
          <section>
            <h2 className={H2}>How this list is kept</h2>
            <p className="mt-3 max-w-3xl text-slate-700">
              An outside tool is listed only if it is official, free and useful in a loan officer&apos;s week. Last checked {MLO_TOOLS_CHECKED_ON}. These agencies are not connected with YPN USA and do
              not endorse it. If a link breaks or something is missing,{" "}
              <Link href="/contact" className={LINK}>tell us</Link>. For the rules behind your ads and texts, read the{" "}
              <Link href="/blog/mortgage-marketing-compliance-guide-for-loan-officers" className={LINK}>mortgage marketing compliance guide</Link>. To see what a paid plan adds, see{" "}
              <Link href="/pricing" className={LINK}>plans and pricing</Link>.
            </p>
            <div className="mt-6 grid gap-4 md:grid-cols-2">
              <CopyCitation label="Plain text" text={`YPN USA. "${NAME}." ${url}`} />
              <CopyCitation label="HTML link" text={`<a href="${url}">${NAME}</a>, a list kept by YPN USA.`} />
            </div>
          </section>
        </div>

        <ShareAndEmbed
          path={MLO_TOOLS_PATH}
          shareTitle={NAME}
          embed={{
            path: MLO_TOOLS_EMBED_PATH,
            title: "Free official tools for loan officers",
            height: 740,
            text: "Give your branch, class or association members the official lookups on your own page. The list stays current without any work from you.",
            creditText: "Free loan officer tools list by YPN USA",
          }}
        />
        <div className="mx-auto w-full max-w-4xl px-4 py-12 sm:px-6">
          <AuthorReviewerCard path={MLO_TOOLS_PATH} pageName={NAME} reviewed={false} />
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
