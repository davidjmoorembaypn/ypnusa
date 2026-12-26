import Link from "next/link";
import { COMPARISON_BLOG_LINKS, cityGuideLinks, comparisonLinks, loanTypeLinks } from "@/lib/seo/contextual-links";
import { MetroAreaIndex } from "@/components/metro-area/metro-area-links";
import { WpFormBridge } from "@/components/wp-form-bridge";
import { WpMarketDirectory } from "@/components/wp-market-directory";
import { StickyCtaBar } from "@/components/sticky-cta-bar";
import { SiteHeader } from "@/components/site-header";
import { SiteFooter } from "@/components/site-footer";
import { Breadcrumbs } from "@/components/seo/breadcrumbs";
import { NextStepBlock } from "@/components/next-step";
import { audienceOf, rewriteCrossSiloLinks, siloSafeHref } from "@/lib/silo-links";
import { HOMEOWNER_NEXT_LINKS, isHomeownerPath, nextStepForWpPage } from "@/lib/cta/next-steps";

/** A homeowner page's related links: its own borrower links, topped up with the borrower hubs. */
function homeownerLinks(links: readonly { href: string; label: string }[]): { href: string; label: string }[] {
  const own = links.filter((l) => isHomeownerPath(l.href.split(/[?#]/)[0]));
  const extra = HOMEOWNER_NEXT_LINKS.filter((l) => !own.some((o) => o.href === l.href));
  return [...own, ...extra].slice(0, 4);
}
import { marketCrumbs } from "@/lib/state-markets";
import { wpPageTrail } from "@/lib/seo/breadcrumbs";
import {
  WP_AUTHOR,
  WP_LOAN_TYPE_PAGES,
  WP_MLO_MARKETING_PAGES,
  WP_VS_PAGES,
  type WpImportedPage,
  WP_TOP_PAGES,
  WP_TERRITORY_PAGES,
} from "@/content/wp-import";
import { FOUNDER_ID, faqJsonLd, jsonLdScript, softwareApplicationJsonLd } from "@/lib/seo";
import { FOUNDER_LICENSE } from "@/lib/founder-license";
import { needsFullPageLoad, prepareWpHtml } from "@/lib/wp-html";
import { COMPARE_PAGES } from "@/content/compare-pages";
import { COMPARISON_GUIDES } from "@/content/comparison-guides";
import "./wp-imported-page.css";

/**
 * Renders a page migrated from ypnus.com's WordPress (see
 * src/content/wp-import/index.ts). Most are self-contained landing pages that
 * bring their own <style> block scoped to a wrapper id/class, so they're dropped
 * in as-is. Pages from the ypnus.com rebuild without their own design
 * (`showTitle`: comparisons, editorial policy, methodology) get the blog's prose
 * layout and a rendered <h1>.
 */

/** Same typography as blog posts (src/app/blog/[slug]/page.tsx), plus the rebuild's ypx-* helpers. */
const PROSE = `space-y-6 text-[15px] leading-7 text-slate-700
  [&_h2]:mt-10 [&_h2]:text-2xl [&_h2]:font-semibold [&_h2]:tracking-tight [&_h2]:text-slate-900
  [&_h3]:mt-6 [&_h3]:text-lg [&_h3]:font-semibold [&_h3]:text-slate-900
  [&_ul]:list-disc [&_ul]:space-y-2 [&_ul]:pl-5
  [&_ol]:list-decimal [&_ol]:space-y-2 [&_ol]:pl-5
  [&_a]:text-violet-700 [&_a]:font-semibold [&_a]:underline [&_a:hover]:text-violet-900
  [&_strong]:font-semibold [&_strong]:text-slate-900
  [&_table]:w-full [&_table]:my-8 [&_table]:border-collapse [&_table]:border [&_table]:border-slate-200 [&_table]:text-sm max-sm:[&_table]:block max-sm:[&_table]:overflow-x-auto
  [&_thead]:bg-slate-50
  [&_th]:border [&_th]:border-slate-200 [&_th]:px-4 [&_th]:py-2.5 [&_th]:text-left [&_th]:font-semibold [&_th]:text-slate-900
  [&_td]:border [&_td]:border-slate-200 [&_td]:px-4 [&_td]:py-2.5 [&_td]:align-top
  [&_.ypx-lead]:text-lg [&_.ypx-lead]:text-slate-800
  [&_.ypx-meta]:text-xs [&_.ypx-meta]:text-slate-500
  [&_.ypx-btn]:inline-flex [&_.ypx-btn]:rounded-full [&_.ypx-btn]:bg-amber-400 [&_.ypx-btn]:px-6 [&_.ypx-btn]:py-3 [&_.ypx-btn]:text-sm [&_.ypx-btn]:text-[#09081b] [&_.ypx-btn]:no-underline
  [&_.ypx-btn-ghost]:bg-transparent [&_.ypx-btn-ghost]:border [&_.ypx-btn-ghost]:border-violet-300 [&_.ypx-btn-ghost]:text-violet-800`;

function absolute(origin: string, href: string) {
  return /^https?:/.test(href) ? href : `${origin}${href}`;
}

/** His loan originator license, once src/lib/founder-license.ts has a verified number. */
function founderLicenseCredential(): typeof WP_AUTHOR.credentials {
  if (!FOUNDER_LICENSE.nmlsUrl) return [];
  return [
    {
      name: "Mortgage Loan Originator License",
      category: "license",
      identifier: FOUNDER_LICENSE.nmlsLabel,
      recognizedBy: "Nationwide Multistate Licensing System (NMLS)",
      recognizedByUrl: FOUNDER_LICENSE.nmlsUrl,
    },
  ];
}

function personJsonLd(origin: string) {
  const a = WP_AUTHOR;
  const alumni = typeof a.alumniOf === "string" ? { name: a.alumniOf } : a.alumniOf;
  return {
    "@type": "Person",
    // One founder entity site-wide: the root layout's Person node.
    "@id": FOUNDER_ID,
    name: a.name,
    jobTitle: a.jobTitle,
    url: absolute(origin, a.url),
    description: a.bio,
    ...(a.knowsAbout.length ? { knowsAbout: a.knowsAbout } : {}),
    ...(a.sameAs.length ? { sameAs: a.sameAs } : {}),
    ...(alumni ? { alumniOf: { "@type": "CollegeOrUniversity", ...alumni } } : {}),
    hasCredential: [...a.credentials, ...founderLicenseCredential()].map((c) => ({
      "@type": "EducationalOccupationalCredential",
      name: c.name,
      credentialCategory: c.category,
      ...(c.identifier ? { identifier: c.identifier } : {}),
      ...(c.recognizedBy
        ? { recognizedBy: { "@type": "Organization", name: c.recognizedBy, ...(c.recognizedByUrl ? { url: c.recognizedByUrl } : {}) } }
        : {}),
    })),
  };
}

/** Sections made of bylined guides; the product and section index pages are not articles. */
const GUIDE_SECTIONS: ReadonlySet<string> = new Set(["/markets", "/mlo-marketing"]);

function pageJsonLd(page: WpImportedPage, url: string, origin: string, sectionPath: string) {
  const graph: Record<string, unknown>[] = [];
  const person = page.authorBox ? personJsonLd(origin) : null;
  if (person) graph.push(person);
  graph.push({
    "@type": "WebPage",
    "@id": `${url}#webpage`,
    url,
    name: page.title,
    description: page.description,
    ...(page.modified ? { dateModified: page.modified } : {}),
    ...(person ? { author: { "@id": person["@id"] }, reviewedBy: { "@id": person["@id"] } } : {}),
    ...(page.reviewedDate ? { lastReviewed: page.reviewedDate } : {}),
  });
  if (page.schemaType === "Article" || (person && GUIDE_SECTIONS.has(sectionPath))) {
    graph.push({
      "@type": "Article",
      "@id": `${url}#article`,
      headline: page.title,
      description: page.description,
      mainEntityOfPage: { "@id": `${url}#webpage` },
      ...(page.date ? { datePublished: page.date } : {}),
      ...(page.modified ? { dateModified: page.modified } : {}),
      ...(person ? { author: { "@id": person["@id"] } } : {}),
      publisher: { "@type": "Organization", name: "YPN USA", url: origin },
      // Google's Article rich result needs an image; the site's social card is the page's.
      image: `${origin}/opengraph-image`,
    });
  }
  return { "@context": "https://schema.org", "@graph": graph };
}

function itemListJsonLd(items: { name: string; href: string }[], origin: string) {
  return {
    "@context": "https://schema.org",
    "@type": "ItemList",
    itemListElement: items.map((item, index) => ({
      "@type": "ListItem",
      position: index + 1,
      name: item.name,
      url: `${origin}${item.href}`,
    })),
  };
}

function formatReviewed(date: string) {
  return new Date(`${date}T12:00:00Z`).toLocaleDateString("en-US", {
    year: "numeric",
    month: "long",
    day: "numeric",
    timeZone: "UTC",
  });
}

function AuthorBox({ reviewedDate }: { reviewedDate?: string }) {
  const a = WP_AUTHOR;
  return (
    <aside aria-label="About the author" className="mt-10 rounded-2xl border border-slate-200 bg-slate-50 p-5 text-sm text-slate-700">
      <p className="font-semibold text-slate-900">
        <Link href={a.url} rel="author" className="text-violet-700 hover:underline">
          {a.name}
        </Link>{" "}
        · {a.jobTitle}
      </p>
      <p className="mt-2 leading-6">{a.bio}</p>
      <p className="mt-2 text-xs text-slate-500">
        {FOUNDER_LICENSE.nmlsUrl ? (
          <>
            {FOUNDER_LICENSE.nmlsLabel} (
            <a href={FOUNDER_LICENSE.nmlsUrl} target="_blank" rel="noopener" className="underline">
              verify
            </a>
            ) ·{" "}
          </>
        ) : null}
        MBA
        {reviewedDate ? (
          <>
            {" "}
            · Reviewed <time dateTime={reviewedDate}>{formatReviewed(reviewedDate)}</time>
          </>
        ) : null}{" "}
        ·{" "}
        <Link href={a.editorialPolicyUrl} className="underline">
          Editorial policy
        </Link>
      </p>
    </aside>
  );
}

/**
 * Section index pages (/vs, /loan-types, ...) were hand-written in WordPress and miss some of
 * their own children. List every page in the section under the copy, so each child is one
 * click from its hub and two from home.
 */
const SECTION_INDEXES: Readonly<Record<string, { heading: string; prefix: string; pages: readonly WpImportedPage[] }>> = {
  "/vs": { heading: "All platform comparisons", prefix: "/vs", pages: WP_VS_PAGES },
  "/loan-types": { heading: "Leads by loan type", prefix: "/loan-types", pages: WP_LOAN_TYPE_PAGES },
  "/mlo-marketing": { heading: "All MLO marketing guides", prefix: "/mlo-marketing", pages: WP_MLO_MARKETING_PAGES },
};

/** Hub pages that also list pages living outside their own section, so none of them sits with one inbound link. */
const CITY_GUIDE_SLUG = /-mortgage-loan-officer$/;
const cleanTitle = (t: string) => t.replace(/\s*[|\u2014-]\s*(Exclusive Leads with )?YPN USA$/, "");
const EXTRA_HUB_LINKS: Readonly<Record<string, { heading: string; links: { href: string; label: string }[] }>> = {
  "/compare": {
    heading: "Every comparison and buyer's guide",
    links: [
      ...COMPARE_PAGES.map((p) => ({ href: p.path, label: p.h1 })),
      ...COMPARISON_GUIDES.map((g) => ({ href: g.path, label: g.h1 })),
      ...WP_VS_PAGES.map((p) => ({ href: `/vs/${p.slug}`, label: cleanTitle(p.title) })),
      { href: "/vs", label: "All platform comparisons" },
    ],
  },
  "/vs": {
    heading: "Before you pick a vendor, work out the cost",
    links: [...COMPARISON_BLOG_LINKS],
  },
  "/markets": {
    heading: "Loan officer city guides",
    links: [
      ...WP_TOP_PAGES.filter((p) => CITY_GUIDE_SLUG.test(p.slug)).map((p) => ({ href: `/${p.slug}`, label: cleanTitle(p.title) })),
      ...WP_TERRITORY_PAGES.map((p) => ({ href: `/territory/${p.slug}`, label: cleanTitle(p.title) })),
    ],
  },
};

export function WpImportedPageView({
  page,
  path,
  sectionPath,
  origin,
}: {
  page: WpImportedPage;
  path: string;
  /** Route section ("" for top-level pages, "/vs", "/markets", ...): picks the breadcrumb hub and the next step. */
  sectionPath: string;
  /** Protocol + host that served this request, for absolute schema URLs. */
  origin: string;
}) {
  const url = `${origin}${path}`;
  // A page that already renders its own author block keeps it; only add ours when missing.
  const wantAuthor = page.authorBox && !page.html.includes("ypx-author");
  // City guides and loan type pages get links that fit the page; the rest keep the imported list.
  const slug = path.split("/").pop() ?? "";
  const related =
    sectionPath === "/markets"
      ? cityGuideLinks(slug)
      : sectionPath === "/loan-types"
        ? loanTypeLinks(slug)
        : sectionPath === "/vs"
          ? comparisonLinks()
          : (page.related ?? []);
  // Homeowner pages (the payment calculator) keep borrower links only: no plans, Cerebro or comparisons.
  const homeowner = isHomeownerPath(path);
  const pathLinks = homeowner
    ? homeownerLinks(related)
    : related.flatMap((l) => {
        const href = siloSafeHref(l.href, "loan-officer");
        return href ? [{ ...l, href }] : [];
      });
  const marketsHub = sectionPath === "" && path === "/markets";
  const showTitle = Boolean(page.showTitle) || marketsHub;
  // Normalized links/assets, and exactly one <h1> on the page.
  const prepared = prepareWpHtml(page.html, showTitle);
  // Imported pages predate the audience silos: keep their links inside the page's own audience.
  const body = { ...prepared, html: rewriteCrossSiloLinks(prepared.html, audienceOf(path)) };
  const nextStep = nextStepForWpPage(sectionPath, path);
  const sectionIndex = sectionPath === "" ? SECTION_INDEXES[path] : undefined;
  const extraHub = sectionPath === "" ? EXTRA_HUB_LINKS[path] : undefined;
  // Landing pages exported with their own <style> block keep their own design, full width.
  const selfStyled = /<style[\s>]/i.test(body.html);
  return (
    <div className="flex min-h-full flex-col bg-white text-slate-900">
      <SiteHeader />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(pageJsonLd(page, url, origin, sectionPath)).replace(/</g, "\\u003c") }}
      />
      {page.softwareApp ? (
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdScript(softwareApplicationJsonLd()) }} />
      ) : null}
      {page.itemList?.length ? (
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdScript(itemListJsonLd(page.itemList, origin)) }} />
      ) : null}
      {page.faq?.length ? (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(faqJsonLd(page.faq)).replace(/</g, "\\u003c") }}
        />
      ) : null}
      <main id="main-content" className="flex-1">
        <div className={`mx-auto w-full ${selfStyled && !showTitle ? "max-w-6xl" : "max-w-3xl"} px-6 pt-4`}>
          <Breadcrumbs items={marketCrumbs(sectionPath, page.slug, wpPageTrail(sectionPath, path, page.title))} tone="light" />
        </div>
        {showTitle ? (
          <article className="mx-auto w-full max-w-3xl px-6 py-10">
            <h1 className="text-3xl font-semibold tracking-tight text-slate-900 sm:text-4xl">{page.title}</h1>
            {marketsHub ? <WpMarketDirectory /> : null}
            <div className={`mt-8 ${marketsHub ? "wp-body" : PROSE}`} dangerouslySetInnerHTML={{ __html: body.html }} />
          </article>
        ) : selfStyled ? (
          <>
            {body.needsTitleH1 ? (
              <div className="mx-auto w-full max-w-3xl px-6 pt-6">
                <h1 className="text-3xl font-semibold tracking-tight text-slate-900 sm:text-4xl">{page.title}</h1>
              </div>
            ) : null}
            {/* Their designs were made for a theme's content column: keep them off the screen edges. */}
            <div className="wp-styled mx-auto w-full max-w-6xl px-6 pb-4 pt-4" dangerouslySetInnerHTML={{ __html: body.html }} />
          </>
        ) : (
          // No stylesheet of its own: give it the site's reading column and typography
          // (wp-imported-page.css) instead of letting it run edge to edge unstyled.
          <article className="mx-auto w-full max-w-3xl px-6 pb-4 pt-6">
            {body.needsTitleH1 ? (
              <h1 className="mb-6 text-3xl font-semibold tracking-tight text-slate-900 sm:text-4xl">{page.title}</h1>
            ) : null}
            <div className="wp-body" dangerouslySetInnerHTML={{ __html: body.html }} />
          </article>
        )}
        {marketsHub ? (
          <nav aria-labelledby="metro-index-heading" className="mx-auto w-full max-w-3xl px-6 pt-10">
            <h2 id="metro-index-heading" className="text-xl font-semibold text-slate-900">
              Top 100 metro mortgage markets
            </h2>
            <div className="mt-3">
              <MetroAreaIndex />
            </div>
          </nav>
        ) : null}
        {sectionIndex ? (
          <nav aria-labelledby="section-index-heading" className="mx-auto w-full max-w-3xl px-6 pt-10">
            <h2 id="section-index-heading" className="text-xl font-semibold text-slate-900">
              {sectionIndex.heading}
            </h2>
            <ul className="mt-3 grid gap-2 sm:grid-cols-2">
              {sectionIndex.pages.map((child) => (
                <li key={child.slug}>
                  <Link href={`${sectionIndex.prefix}/${child.slug}`} className="font-semibold text-violet-700 hover:underline">
                    {child.title.replace(/\s*\|\s*YPN USA$/, "")}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        ) : null}
        {extraHub?.links.length ? (
          <nav aria-labelledby="extra-hub-heading" className="mx-auto w-full max-w-3xl px-6 pt-10">
            <h2 id="extra-hub-heading" className="text-xl font-semibold text-slate-900">
              {extraHub.heading}
            </h2>
            <ul className="mt-3 grid gap-2 sm:grid-cols-2">
              {extraHub.links.map((l) => (
                <li key={l.href}>
                  <Link href={l.href} className="font-semibold text-violet-700 hover:underline">
                    {l.label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        ) : null}
        {nextStep ? (
          <div className="mx-auto w-full max-w-3xl px-6 pt-10">
            <NextStepBlock step={nextStep} source={`wp_page:${sectionPath || "top"}`} />
          </div>
        ) : null}
        {pathLinks.length || wantAuthor ? (
          <div className="mx-auto w-full max-w-3xl px-6 pb-12">
            {pathLinks.length ? (
              <nav aria-label="Related pages" className="mt-10">
                <h2 className="text-xl font-semibold text-slate-900">Keep exploring</h2>
                <ul className="mt-3 space-y-2">
                  {pathLinks.map((l) => (
                    <li key={l.href}>
                      {needsFullPageLoad(l.href) ? (
                        // Interactive imported page: its inline scripts only run on a full load.
                        <a href={l.href} className="font-semibold text-violet-700 hover:underline">
                          {l.label}
                        </a>
                      ) : (
                        <Link href={l.href} className="font-semibold text-violet-700 hover:underline">
                          {l.label}
                        </Link>
                      )}
                    </li>
                  ))}
                </ul>
              </nav>
            ) : null}
            {wantAuthor ? <AuthorBox reviewedDate={page.reviewedDate} /> : null}
          </div>
        ) : null}
      </main>
      <SiteFooter />
      <WpFormBridge />
      {nextStep && !homeowner ? <StickyCtaBar source={`wp_page:${sectionPath || "top"}`} /> : null}
    </div>
  );
}
