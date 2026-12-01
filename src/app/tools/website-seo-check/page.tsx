import type { Metadata } from "next";
import Link from "next/link";
import { SiloNav } from "@/components/silo-nav";
import { WebsiteSeoCheck } from "@/components/website-seo/website-seo-check";
import { Breadcrumbs } from "@/components/seo/breadcrumbs";
import { FREE_SIGNUP_HREF } from "@/lib/checkout";
import { serializeJsonLd } from "@/lib/local-seo";
import { faqJsonLd } from "@/lib/seo";
import { homeTrail } from "@/lib/seo/breadcrumbs";
import { PAGE_SEO } from "@/lib/seo/page-seo";
import { MARKETING_SITE_URL } from "@/lib/site";

const PATH = "/tools/website-seo-check";

export async function generateMetadata(): Promise<Metadata> {
  const url = `${MARKETING_SITE_URL}${PATH}`;
  return {
    title: { absolute: PAGE_SEO.websiteSeoCheck.title },
    description: PAGE_SEO.websiteSeoCheck.description,
    alternates: { canonical: url },
    robots: { index: true, follow: true },
    openGraph: { title: PAGE_SEO.websiteSeoCheck.title, description: PAGE_SEO.websiteSeoCheck.description, url, type: "website" },
  };
}

const FAQ = [
  {
    q: "What does the free website SEO checker look at?",
    a: "It reads your home page and checks the basics that help borrowers and search engines find you: a secure connection, your page title and description, your main headline, whether the page fits phones, Google's mobile speed score, your NMLS ID, your phone number, your city, business details for Google (schema), a link to your Google Business Profile, photo descriptions and the amount of helpful text.",
  },
  {
    q: "Does it change anything on my website?",
    a: "No. It only reads your public page, the same way a visitor's browser does. Nothing on your site changes unless you make the changes yourself.",
  },
  {
    q: "Is it really free?",
    a: "Yes. The checker uses your public page and Google's free PageSpeed Insights. A free YPN USA account adds broken-link, sitemap and robots.txt checks, compares your site with your own name, NMLS ID and phone, and saves your results.",
  },
  {
    q: "Will a higher score get me to the top of Google?",
    a: "No one can promise a ranking. A higher score means your page covers the basics that make it easier for Google and borrowers to understand who you are, what you do and where you work.",
  },
];

export default function WebsiteSeoCheckToolPage() {
  const origin = MARKETING_SITE_URL;
  const appJsonLd = {
    "@context": "https://schema.org",
    "@type": "WebApplication",
    "@id": `${origin}${PATH}#app`,
    name: "YPN USA Website SEO Checker for Loan Officers",
    url: `${origin}${PATH}`,
    applicationCategory: "BusinessApplication",
    operatingSystem: "Web",
    isPartOf: { "@id": `${origin}/#organization` },
    isAccessibleForFree: true,
    offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
    description:
      "Free tool that checks a mortgage loan officer's website for local search basics, mobile speed and NMLS ID display, and lists plain-words fixes.",
  };

  return (
    <main className="min-h-screen ypn-aurora px-4 py-10 text-white sm:px-6">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeJsonLd(appJsonLd) }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeJsonLd(faqJsonLd(FAQ)) }} />
      <div className="mx-auto max-w-4xl">
        <nav className="flex items-center justify-between">
          <Link href="/" className="font-bold">
            YPN <span className="text-violet-300">USA</span>
          </Link>
          <Link href="/tools/gbp-optimizer" className="text-sm text-white/65 hover:text-white">
            Google Business Profile Optimizer →
          </Link>
        </nav>
        <header className="mx-auto max-w-3xl py-12 text-center sm:py-14">
          <Breadcrumbs
            items={homeTrail({ name: "Free tools", href: "/embed" }, { name: "Website SEO Checker", href: PATH })}
            className="mb-6 flex justify-center"
          />
          <p className="text-xs font-bold uppercase tracking-[.24em] text-violet-300">Free tool for loan officers</p>
          <h1 className="mt-4 text-4xl font-semibold tracking-tight sm:text-6xl">Website SEO Checker</h1>
          <p className="mx-auto mt-5 max-w-2xl text-lg leading-8 text-white/80">
            See how your mortgage website looks to Google and to borrowers on their phones. Get a score out of 100 and a
            short list of fixes in plain words, most important first.
          </p>
          <p className="mt-3 text-sm text-white/60">No login needed. We only read your public page.</p>
        </header>

        <WebsiteSeoCheck
          endpoint="/api/tools/website-seo-check"
          source="public"
          askPlace
          unlockHref={FREE_SIGNUP_HREF}
          unlockLabel="Create a free account to get it"
        />

        <section className="mx-auto mt-12 max-w-3xl rounded-3xl border border-white/15 bg-white/5 p-6 text-center">
          <h2 className="text-2xl font-semibold">Get the full check, free</h2>
          <p className="mt-3 text-white/80">
            A free YPN USA account adds broken-link, sitemap and robots.txt checks, matches your site against your own
            name, NMLS ID and phone, saves your results, and writes the paste-in fixes with your details.
          </p>
          <div className="mt-6 flex flex-wrap items-center justify-center gap-4">
            <Link href={FREE_SIGNUP_HREF} className="inline-flex rounded-full bg-white px-6 py-3 font-bold text-[#17152f]">
              Create my free account
            </Link>
            <Link href="/pricing" className="inline-flex rounded-full border border-white/25 px-6 py-3 font-semibold text-white/85 hover:bg-white/10">
              See plans →
            </Link>
          </div>
        </section>

        <section className="mx-auto mt-12 max-w-3xl">
          <h2 className="text-2xl font-semibold">Questions</h2>
          <dl className="mt-4 space-y-5">
            {FAQ.map((item) => (
              <div key={item.q}>
                <dt className="font-semibold">{item.q}</dt>
                <dd className="mt-1 leading-7 text-white/80">{item.a}</dd>
              </div>
            ))}
          </dl>
          <p className="mt-8 text-sm text-white/80">
            Learn more in our guide to{" "}
            <Link href="/topics/local-seo-for-loan-officers" className="font-semibold underline hover:text-white">
              local SEO for loan officers
            </Link>
            .
          </p>
        </section>

        <SiloNav silo="growth" currentPath={PATH} className="mx-auto mt-12 max-w-3xl" />
      </div>
    </main>
  );
}
