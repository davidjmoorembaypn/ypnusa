import type { Metadata } from "next";
import { SiloNav } from "@/components/silo-nav";
import Link from "next/link";
import { StickyCtaBar } from "@/components/sticky-cta-bar";
import { notFound } from "next/navigation";
import { ShareLinks } from "@/components/share/share-links";
import { SiteHeader } from "@/components/site-header";
import { SiteFooter } from "@/components/site-footer";
import { ALL_BLOG_POSTS, getAnyBlogPost } from "@/content/blog-all";
import { faqForSchema } from "@/content/blog";
import { Breadcrumbs } from "@/components/seo/breadcrumbs";
import { AuthorReviewerCard } from "@/components/seo/author-reviewer-card";
import { FOUNDER_ID, ORGANIZATION_ID, faqJsonLd, jsonLdScript, marketingMetadata, pageTitle, socialImageFor } from "@/lib/seo";
import { homeTrail, topicTrail } from "@/lib/seo/breadcrumbs";
import { AUTHOR_NAME } from "@/lib/author";
import { MARKETING_SITE_URL } from "@/lib/site";
import { getPostCluster, getRelatedPosts, isThinPost } from "@/lib/seo/clusters";
import { BLOG_EXTRA_LINKS } from "@/content/blog-silo-links";
import { FEED_PATH } from "@/lib/blog-feed";
import { clampDescription } from "@/lib/seo/meta-description";
import { rewriteCrossSiloLinks } from "@/lib/silo-links";
import { NextStepBlock } from "@/components/next-step";
import { MetroAreasMentioned } from "@/components/metro-area/metro-area-links";
import { nextStepForCluster } from "@/lib/cta/next-steps";
import { blogImageFor, blogBodyHtml } from "@/lib/blog-images";
import { CostPerFundedLoanCalculator } from "@/components/cost-per-funded-loan-calculator";
import { FirstTimeBuyerLandingExample } from "@/components/blog/first-time-buyer-landing-example";
import { LANDING_PAGE_EXAMPLES } from "@/content/blog-rewrites-2026-11";
import { getParentPillar, getPillar, pillarToc, pillarWordCount } from "@/content/blog-pillars";
import { YouTubeFacade } from "@/components/youtube-facade";

export function generateStaticParams() {
  return ALL_BLOG_POSTS.map((post) => ({ slug: post.slug }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const post = getAnyBlogPost(slug);
  if (!post) return {};
  const origin = MARKETING_SITE_URL;
  const url = `${origin}/blog/${post.slug}`;
  if (isThinPost(post)) {
    const title = post.metaTitle ? pageTitle(post.metaTitle, { absolute: true }) : pageTitle(post.title);
    return { title, robots: { index: false, follow: true }, alternates: { canonical: url } };
  }
  const photo = blogImageFor(post.slug);
  const image = photo ? { url: photo.ogUrl, width: 1200, height: 630, alt: photo.alt } : socialImageFor(origin);
  // Same canonical, title and description rules as every other page (and the same live overrides from
  // the site optimizer); a post then swaps in its own article-type social card.
  const base = marketingMetadata({
    title: post.metaTitle ?? post.title,
    // Blog descriptions stop at 155 characters (CLAUDE.md), tighter than the site-wide 160.
    description: clampDescription(post.description, 155),
    path: `/blog/${post.slug}`,
    absoluteTitle: Boolean(post.metaTitle),
    origin,
  });
  return {
    ...base,
    alternates: { ...base.alternates, types: { "application/atom+xml": FEED_PATH } },
    openGraph: { ...base.openGraph, type: "article", publishedTime: post.date, authors: [post.author], images: [image] },
    twitter: { ...base.twitter, images: [image.url] },
  };
}

function formatDate(iso: string) {
  // Date-only ISO strings (e.g. "2026-06-01") parse as UTC midnight — format in
  // UTC too, or a US timezone west of UTC displays the previous day.
  return new Date(iso).toLocaleDateString("en-US", {
    year: "numeric",
    month: "long",
    day: "numeric",
    timeZone: "UTC",
  });
}

const PROSE = `space-y-6 text-[15px] leading-7 text-slate-700
  [&_h2]:mt-10 [&_h2]:scroll-mt-24 [&_h2]:text-2xl [&_h2]:font-semibold [&_h2]:tracking-tight [&_h2]:text-slate-900
  [&_h3]:mt-6 [&_h3]:text-lg [&_h3]:font-semibold [&_h3]:text-slate-900
  [&_p]:leading-7
  [&_ul]:list-disc [&_ul]:space-y-2 [&_ul]:pl-5
  [&_ol]:list-decimal [&_ol]:space-y-2 [&_ol]:pl-5
  [&_li]:leading-7
  [&_pre]:max-w-full [&_pre]:overflow-x-auto [&_pre]:rounded-xl [&_pre]:bg-slate-100 [&_pre]:p-4 [&_pre]:text-xs
  [&_a]:text-violet-700 [&_a]:font-semibold [&_a]:underline [&_a:hover]:text-violet-900
  [&_strong]:font-semibold [&_strong]:text-slate-900
  [&_blockquote]:border-l-4 [&_blockquote]:border-violet-200 [&_blockquote]:bg-violet-50 [&_blockquote]:px-5 [&_blockquote]:py-3 [&_blockquote]:rounded-r-xl [&_blockquote]:italic
  [&_.btn-primary]:not-italic [&_.btn-primary]:mt-2 [&_.btn-primary]:inline-flex [&_.btn-primary]:rounded-full [&_.btn-primary]:bg-amber-400 [&_.btn-primary]:px-6 [&_.btn-primary]:py-3 [&_.btn-primary]:text-sm [&_.btn-primary]:font-semibold [&_.btn-primary]:text-[#09081b] [&_.btn-primary]:no-underline
  [&_figure]:my-8 [&_figure]:mx-0
  [&_img]:w-full [&_img]:h-auto [&_img]:rounded-2xl [&_img]:shadow-sm
  [&_figcaption]:mt-2 [&_figcaption]:text-center [&_figcaption]:text-xs [&_figcaption]:text-slate-500
  [&_table]:w-full [&_table]:my-8 [&_table]:border-collapse [&_table]:overflow-hidden [&_table]:rounded-xl [&_table]:border [&_table]:border-slate-200 [&_table]:text-sm max-sm:[&_table]:block max-sm:[&_table]:overflow-x-auto
  [&_thead]:bg-slate-50
  [&_th]:border [&_th]:border-slate-200 [&_th]:px-4 [&_th]:py-2.5 [&_th]:text-left [&_th]:font-semibold [&_th]:text-slate-900
  [&_td]:border [&_td]:border-slate-200 [&_td]:px-4 [&_td]:py-2.5 [&_td]:align-top [&_td]:text-slate-700
  [&_[style]]:![font-size:inherit] [&_[style]]:![color:inherit] [&_[style]]:![background:transparent]`;

export default async function BlogPostPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const post = getAnyBlogPost(slug);
  if (!post) notFound();

  const origin = MARKETING_SITE_URL;
  const cluster = getPostCluster(post.slug);
  const productLinks = cluster?.pillarLinks.filter(({ href }) => href.startsWith("/") && !href.startsWith("/blog/")).slice(0, 2) ?? [];
  const related = getRelatedPosts(post.slug, 5);
  const extraLinks = BLOG_EXTRA_LINKS[post.slug];
  // A pillar guide gets a jump-link table of contents, its video and a list of the posts under it;
  // a post under a pillar links up to it.
  const pillar = getPillar(post.slug);
  const parentPillar = pillar ? undefined : getParentPillar(post.slug);
  const toc = pillar ? pillarToc(post.html) : [];
  const pillarChildren = pillar
    ? pillar.children.map((slug) => getAnyBlogPost(slug)).filter((p): p is NonNullable<typeof p> => Boolean(p))
    : [];
  const byFounder = post.author === AUTHOR_NAME;
  const photo = blogImageFor(post.slug);
  // Blog posts are loan officer pages: homeowner links in imported text point to the loan officer page on the same subject.
  const body = rewriteCrossSiloLinks(blogBodyHtml(post.html, Boolean(photo)), "loan-officer");
  const showLeadCalculator = post.slug === "mortgage-lead-channels-ranked-for-2026";
  const firstTableEnd = showLeadCalculator ? /<\/table>\s*<\/figure>/.exec(body) : null;
  // The worked first-time homebuyer example sits after the nine page types, before the rules section.
  const showLandingExample = post.slug === LANDING_PAGE_EXAMPLES.slug;
  const rulesHeading = showLandingExample ? /<h2[^>]*>Rules to check first<\/h2>/.exec(body) : null;
  const calculatorPosition = firstTableEnd
    ? firstTableEnd.index + firstTableEnd[0].length
    : rulesHeading
      ? rulesHeading.index
      : body.length;
  // Home > Topics > Pillar > Post (the plan's trail); Home > Blog > Post when the post has no pillar.
  const crumbs = cluster
    ? topicTrail(cluster, post)
    : homeTrail({ name: "Blog", href: "/blog" }, { name: post.title, href: `/blog/${post.slug}` });
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "BlogPosting",
    "@id": `${MARKETING_SITE_URL}/blog/${post.slug}#article`,
    ...(cluster ? { articleSection: cluster.name } : {}),
    headline: post.title,
    description: post.description,
    datePublished: post.date,
    dateModified: post.updated ?? post.date,
    // The full Person node (with credentials) comes from the author box below.
    author: byFounder
      ? { "@type": "Person", "@id": FOUNDER_ID, name: post.author, url: `${MARKETING_SITE_URL}/about` }
      : { "@type": "Person", name: post.author },
    // Always the marketing-site entity id (see layout.tsx's @graph).
    publisher: { "@id": ORGANIZATION_ID },
    image: photo
      ? [
          { "@type": "ImageObject", url: photo.url, width: photo.width, height: photo.height },
          { "@type": "ImageObject", url: photo.ogUrl, width: 1200, height: 630 },
        ]
      : `${origin}/opengraph-image`,
    ...(pillar
      ? {
          wordCount: pillarWordCount(post.html),
          hasPart: pillarChildren.map((child) => ({
            "@type": "BlogPosting",
            headline: child.title,
            url: `${MARKETING_SITE_URL}/blog/${child.slug}`,
          })),
          ...(pillar.video ? { video: { "@id": `${MARKETING_SITE_URL}/blog/${post.slug}#video` } } : {}),
        }
      : {}),
    ...(parentPillar
      ? { isPartOf: { "@type": "BlogPosting", headline: parentPillar.title, url: `${MARKETING_SITE_URL}/blog/${parentPillar.slug}` } }
      : {}),
    // The page itself, so engines see the post as the main entity of a WebPage on this site.
    mainEntityOfPage: {
      "@type": "WebPage",
      "@id": `${origin}/blog/${post.slug}#webpage`,
      url: `${origin}/blog/${post.slug}`,
      name: post.metaTitle ?? post.title,
      isPartOf: { "@id": `${MARKETING_SITE_URL}/#website` },
    },
  };

  return (
    <div className="flex min-h-full flex-col bg-[#09081b] text-white">
      <SiteHeader />

      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdScript(jsonLd) }} />
      {pillar?.video ? (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: jsonLdScript({
              "@context": "https://schema.org",
              "@type": "VideoObject",
              "@id": `${MARKETING_SITE_URL}/blog/${post.slug}#video`,
              name: pillar.video.title,
              description: pillar.video.description,
              thumbnailUrl: [`https://i.ytimg.com/vi/${pillar.video.id}/hqdefault.jpg`, `https://i.ytimg.com/vi/${pillar.video.id}/maxresdefault.jpg`],
              uploadDate: pillar.video.uploadDate,
              duration: pillar.video.duration,
              embedUrl: `https://www.youtube-nocookie.com/embed/${pillar.video.id}`,
              contentUrl: `https://www.youtube.com/watch?v=${pillar.video.id}`,
              author: { "@type": "Person", "@id": FOUNDER_ID, name: AUTHOR_NAME },
              publisher: { "@id": ORGANIZATION_ID },
            }),
          }}
        />
      ) : null}
      {faqForSchema(post).length ? (
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdScript(faqJsonLd(faqForSchema(post))) }} />
      ) : null}

      <main id="main-content" className="flex-1 bg-white text-slate-900">
        <article className="mx-auto w-full max-w-3xl px-6 py-12 sm:py-16">
          <Breadcrumbs items={crumbs} tone="light" />
          <p className="mt-6 text-xs font-semibold uppercase tracking-wide text-violet-700">
            {formatDate(post.date)} · {post.readingMinutes} min read · {post.author}
          </p>
          <h1 className="mt-3 text-3xl font-semibold tracking-tight text-slate-900 sm:text-4xl">{post.title}</h1>
          {post.byline ? <p className="mt-3 text-sm text-slate-600">{post.byline}</p> : null}
          {photo ? (
            <figure className="mt-8">
              {/* The header photo is this page's largest element: load it first, never lazily. */}
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={photo.src}
                srcSet={photo.srcSet}
                sizes="(min-width: 768px) 720px, 100vw"
                width={photo.width}
                height={photo.height}
                alt={photo.alt}
                fetchPriority="high"
                decoding="async"
                className="aspect-[16/9] w-full rounded-2xl bg-slate-100 object-cover shadow-sm"
              />
            </figure>
          ) : null}
          {parentPillar ? (
            <p className="mt-8 rounded-2xl border border-violet-200 bg-violet-50 p-4 text-[15px] text-slate-800">
              Part of the complete guide:{" "}
              <Link href={`/blog/${parentPillar.slug}`} className="font-semibold text-violet-800 underline underline-offset-4">
                {parentPillar.title}
              </Link>
            </p>
          ) : null}
          {toc.length ? (
            <nav aria-labelledby="toc-heading" className="mt-10 rounded-2xl border border-slate-200 bg-slate-50 p-5">
              <h2 id="toc-heading" className="text-base font-semibold text-slate-900">
                On this page
              </h2>
              <ol className="mt-3 list-decimal space-y-1.5 pl-5 text-[15px]">
                {toc.map((entry) => (
                  <li key={entry.id}>
                    <a href={`#${entry.id}`} className="text-violet-700 underline-offset-4 hover:underline">
                      {entry.text}
                    </a>
                  </li>
                ))}
                {post.faq?.length ? (
                  <li>
                    <a href="#post-faq-heading" className="text-violet-700 underline-offset-4 hover:underline">
                      Frequently asked questions
                    </a>
                  </li>
                ) : null}
              </ol>
            </nav>
          ) : null}
          {pillar?.video ? (
            <figure className="mt-10">
              <YouTubeFacade videoId={pillar.video.id} title={pillar.video.title} tone="light" />
              <figcaption className="mt-3 text-sm text-slate-600">
                Video: {pillar.video.title}, from David Jonathan Moore, MBA on YouTube.
              </figcaption>
            </figure>
          ) : null}
          <div className={`mt-10 ${PROSE}`} dangerouslySetInnerHTML={{ __html: body.slice(0, calculatorPosition) }} />
          {showLeadCalculator ? <CostPerFundedLoanCalculator /> : null}
          {showLandingExample ? <FirstTimeBuyerLandingExample /> : null}
          {calculatorPosition < body.length ? (
            <div className={PROSE} dangerouslySetInnerHTML={{ __html: body.slice(calculatorPosition) }} />
          ) : null}
          {pillarChildren.length ? (
            <nav aria-labelledby="pillar-children-heading" className="mt-12 rounded-2xl border border-slate-200 p-5">
              <h2 id="pillar-children-heading" className="text-lg font-semibold text-slate-900">
                Posts in this guide
              </h2>
              <ul className="mt-3 space-y-2">
                {pillarChildren.map((child) => (
                  <li key={child.slug}>
                    <Link href={`/blog/${child.slug}`} className="font-semibold text-violet-700 underline underline-offset-4 hover:text-violet-900">
                      {child.title}
                    </Link>
                  </li>
                ))}
              </ul>
            </nav>
          ) : null}
          {post.faq?.length ? (
            <section aria-labelledby="post-faq-heading" className="mt-12 scroll-mt-24">
              <h2 id="post-faq-heading" className="text-2xl font-semibold tracking-tight text-slate-900">
                Frequently asked questions
              </h2>
              <dl className="mt-6 space-y-6 text-[15px] leading-7 text-slate-700">
                {post.faq.map((item) => (
                  <div key={item.q}>
                    <dt className="font-semibold text-slate-900">{item.q}</dt>
                    {item.html ? (
                      <dd
                        className="mt-1 [&_a]:font-semibold [&_a]:text-violet-700 [&_a]:underline"
                        dangerouslySetInnerHTML={{ __html: item.html }}
                      />
                    ) : (
                      <dd className="mt-1">{item.a}</dd>
                    )}
                  </div>
                ))}
              </dl>
            </section>
          ) : null}
          {post.closingHtml ? (
            <div
              className="mt-10 rounded-2xl border border-violet-200 bg-violet-50 p-5 text-[15px] text-slate-800 [&_a]:font-semibold [&_a]:text-violet-800 [&_a]:underline"
              dangerouslySetInnerHTML={{ __html: rewriteCrossSiloLinks(post.closingHtml, "loan-officer") }}
            />
          ) : null}
          <ShareLinks url={`${MARKETING_SITE_URL}/blog/${post.slug}`} title={post.title} label={pillar ? "Share this guide" : "Share this post"} className="mt-10" />
          <MetroAreasMentioned text={`${post.title} ${post.html}`} className="mt-10" />
          {extraLinks ? (
            <nav aria-label={extraLinks.heading} className="mt-10 rounded-2xl border border-slate-200 p-5">
              <h2 className="text-lg font-semibold text-slate-900">{extraLinks.heading}</h2>
              <ul className="mt-3 space-y-2">
                {extraLinks.links.map((l) => (
                  <li key={l.href}>
                    <Link href={l.href} className="font-semibold text-violet-700 underline underline-offset-4 hover:text-violet-900">
                      {l.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </nav>
          ) : null}
          {/* Related posts sit inside the article, so each post links to its topic hub and sibling posts. */}
          {cluster ? (
            <section aria-labelledby="related-heading" className="mt-12">
              {productLinks.length ? (
                <nav aria-label={`Tools for ${cluster.name}`} className="mb-7 flex flex-wrap gap-x-6 gap-y-3 border-y border-slate-200 py-4">
                  {productLinks.map(({ label, href }) => (
                    <Link href={href} key={href} className="text-sm font-semibold text-violet-700 underline underline-offset-4 hover:text-violet-900">
                      {label}
                    </Link>
                  ))}
                </nav>
              ) : null}
              <h2 id="related-heading" className="text-xl font-semibold text-slate-900">
                More in{" "}
                <Link href={`/topics/${cluster.slug}`} className="text-violet-700 underline">
                  {cluster.name}
                </Link>
              </h2>
              <ul className="mt-4 space-y-2">
                {related.map((r) => (
                  <li key={r.slug}>
                    <Link href={`/blog/${r.slug}`} className="font-semibold text-violet-700 hover:underline">
                      {r.title}
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
          {post.closingHtml ? null : (
            <NextStepBlock step={nextStepForCluster(cluster?.slug)} source={`blog_post:${cluster?.slug ?? "none"}`} className="mt-12" />
          )}
          {/* No blog post has a recorded review by the founder (audit 2026-12-21), so posts name him as
              author only: "Written by", no reviewedBy. A post by someone else shows no founder card. */}
          {byFounder ? (
            <AuthorReviewerCard
              path={`/blog/${post.slug}`}
              pageName={post.title}
              reviewed={false}
              pageId={`${MARKETING_SITE_URL}/blog/${post.slug}#article`}
              pageType="BlogPosting"
              className="mt-12"
            />
          ) : null}
        </article>
        <div className="mx-auto w-full max-w-3xl px-6 pb-16">
          <SiloNav silo="growth" currentPath={`/blog/${post.slug}`} tone="light" />
        </div>
      </main>

      <SiteFooter />
      <StickyCtaBar source="blog_post" />
    </div>
  );
}
