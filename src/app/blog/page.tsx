import type { Metadata } from "next";
import { SiloNav } from "@/components/silo-nav";
import Link from "next/link";
import { homeTrail } from "@/lib/seo/breadcrumbs";
import { Breadcrumbs } from "@/components/seo/breadcrumbs";
import { SiteHeader } from "@/components/site-header";
import { SiteFooter } from "@/components/site-footer";
import { INDEXABLE_POSTS, TOPIC_CLUSTERS } from "@/lib/seo/clusters";
import { marketingMetadata } from "@/lib/seo";
import { FEED_PATH } from "@/lib/blog-feed";
import { PAGE_SEO } from "@/lib/seo/page-seo";
import { MARKETING_SITE_URL } from "@/lib/site";
import { LIBRARY_GUIDES, START_HERE_GUIDES } from "@/content/library-guides";
import { needsFullPageLoad } from "@/lib/wp-html";
import { PostThumb } from "@/components/blog/post-thumb";

export async function generateMetadata(): Promise<Metadata> {
  const origin = MARKETING_SITE_URL;
  const base = marketingMetadata({
    ...PAGE_SEO.blog,
    absoluteTitle: true,
    path: "/blog",
    origin,
  });
  return { ...base, alternates: { ...base.alternates, types: { "application/atom+xml": FEED_PATH } } };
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

export default function BlogIndexPage() {
  const posts = INDEXABLE_POSTS;

  return (
    <div className="flex min-h-full flex-col bg-[#09081b] text-white">
      <SiteHeader />

      <main id="main-content" className="flex-1">
        <section className="relative isolate overflow-hidden">
          <div className="ypn-aurora pointer-events-none absolute inset-0" aria-hidden />
          <div className="relative z-10 mx-auto w-full max-w-4xl px-6 py-16 text-center sm:py-20">
            <Breadcrumbs items={homeTrail({ name: "Blog", href: "/blog" })} className="mb-6 flex justify-center" />
            <span className="inline-flex rounded-full border border-white/25 bg-white/10 px-4 py-2 text-xs font-semibold uppercase tracking-[0.28em] text-violet-100">
              YPN USA Blog
            </span>
            <h1 className="mt-6 text-balance text-4xl font-semibold leading-[1.08] lg:text-5xl">
              Practical growth playbooks for loan officers
            </h1>
            <p className="mx-auto mt-5 max-w-2xl text-lg text-white/85">
              No fluff, no recycled listicles — just the systems that actually build a referral pipeline.
            </p>
          </div>
        </section>

        <section className="bg-white py-16 text-slate-900 sm:py-20">
          <div className="mx-auto w-full max-w-4xl px-6">
            <nav aria-label="Browse by topic" className="mb-10 flex flex-wrap gap-3">
              {TOPIC_CLUSTERS.map((c) => (
                <Link key={c.slug} href={`/topics/${c.slug}`} className="inline-flex rounded-full border border-slate-300 px-4 py-2 text-sm font-semibold text-violet-700 hover:bg-violet-50">
                  {c.name}
                </Link>
              ))}
            </nav>
            <section aria-labelledby="start-heading" className="mb-10 rounded-3xl border border-slate-200 bg-slate-50 p-6">
              <h2 id="start-heading" className="text-2xl font-semibold text-slate-900">
                Start here
              </h2>
              <ul className="mt-4 grid gap-x-8 sm:grid-cols-2">
                {START_HERE_GUIDES.map((g) => (
                  <li key={g.href}>
                    <Link href={g.href} className="inline-flex min-h-11 items-center font-semibold text-violet-700 hover:underline">
                      {g.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
            <div className="space-y-6">
              {posts.map((post, i) => (
                <Link
                  key={post.slug}
                  href={`/blog/${post.slug}`}
                  className="grid gap-5 rounded-3xl border border-slate-200 bg-white p-5 shadow-sm transition duration-200 hover:-translate-y-1 hover:shadow-md sm:grid-cols-[220px_1fr] sm:items-center md:p-6"
                >
                  <PostThumb slug={post.slug} title={post.title} eager={i < 2} />
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wide text-violet-600">
                      {formatDate(post.date)} · {post.readingMinutes} min read
                    </p>
                    <h2 className="mt-2 text-2xl font-semibold text-slate-900">{post.title}</h2>
                    <p className="mt-3 text-sm leading-relaxed text-slate-600">{post.description}</p>
                    <span className="mt-4 inline-flex text-sm font-semibold text-violet-700">Read the guide →</span>
                  </div>
                </Link>
              ))}
            </div>
            <section aria-labelledby="library-heading" className="mt-14">
              <h2 id="library-heading" className="text-2xl font-semibold text-slate-900">
                More in-depth guides
              </h2>
              <ul className="mt-4 space-y-2">
                {LIBRARY_GUIDES.map((g) => (
                  <li key={g.href}>
                    {needsFullPageLoad(g.href) ? (
                      // Interactive imported page: its inline scripts only run on a full load.
                      <a href={g.href} className="font-semibold text-violet-700 hover:underline">
                        {g.label}
                      </a>
                    ) : (
                      <Link href={g.href} className="font-semibold text-violet-700 hover:underline">
                        {g.label}
                      </Link>
                    )}
                  </li>
                ))}
              </ul>
            </section>
          </div>
        </section>
        <div className="mx-auto w-full max-w-4xl px-6 pb-16">
          <SiloNav silo="growth" currentPath="/blog" tone="light" />
        </div>
      </main>

      <SiteFooter />
    </div>
  );
}
