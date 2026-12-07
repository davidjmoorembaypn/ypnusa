import type { Metadata } from "next";
import Link from "next/link";
import { AssistantChat } from "@/components/assistant/assistant-chat";
import { SessionBar } from "@/components/session-bar";
import { CompetitorCheck } from "@/components/website-seo/competitor-check";
import { WebsiteSeoCheck } from "@/components/website-seo/website-seo-check";
import { requireSession } from "@/lib/auth";
import { isPaidEntitlement, resolveEntitlement } from "@/lib/entitlements";
import { competitorSearchUrl, type CompetitorComparison } from "@/lib/website-seo/competitors";
import { contextForUser, presentReport, readLastWebsiteCheck, storedReport } from "@/lib/website-seo/officer";

export const metadata: Metadata = {
  title: "Website SEO check",
  description: "Check your own website for local search basics and get plain-words fixes you can paste in.",
  robots: { index: false, follow: false },
};

export const dynamic = "force-dynamic";

const STARTERS = [
  "Which website fix should I do first?",
  "How do I add schema code to my WordPress site?",
  "Write 5 FAQ questions and answers for my website",
] as const;

export default async function WebsiteSeoPage() {
  const session = await requireSession("/dashboard/website-seo");
  const paid = isPaidEntitlement(resolveEntitlement(session));
  const last = readLastWebsiteCheck(session.sub);
  const lastReport = storedReport(last);
  const known = contextForUser(session.sub);
  // Ask for the city only when we don't already know it from the listing address, or when they typed one last time.
  const askPlace = !known.city || Boolean(last?.city);
  const place = contextForUser(session.sub, { city: last?.city, state: last?.state });

  return (
    <main className="min-h-full bg-slate-50 px-4 py-10 text-slate-900 sm:px-6 sm:py-12">
      <div className="mx-auto max-w-4xl">
        <header>
          <div className="flex items-center justify-between gap-3">
            <Link href="/dashboard" className="text-sm font-semibold text-violet-700">
              ← Dashboard
            </Link>
            <SessionBar />
          </div>
          <p className="mt-7 text-xs font-semibold uppercase tracking-[0.25em] text-violet-700">Free check, about a minute</p>
          <h1 className="mt-3 text-3xl font-semibold tracking-tight sm:text-4xl">Website SEO check</h1>
          <p className="mt-4 max-w-3xl text-base leading-7 text-slate-600">
            Enter your own website and we&rsquo;ll check what borrowers and Google see: your title, mobile speed, NMLS ID,
            phone, city, business details for Google, broken links and more. You get a score and a short list of fixes in
            plain words, most important first. Tap &ldquo;Fix it for me&rdquo; and Cerebro writes the fix, ready to copy.
          </p>
          {known.fullName ? (
            <p className="mt-3 text-sm text-slate-500">
              We compare your site with your profile ({known.fullName}
              {known.nmlsId ? `, NMLS #${known.nmlsId}` : ""}
              {known.city ? `, ${known.city}${known.state ? `, ${known.state}` : ""}` : ""}) so your details match
              everywhere.
            </p>
          ) : (
            <p className="mt-3 text-sm text-slate-500">
              <Link href="/onboarding?step=profile" className="font-semibold text-violet-700 underline">
                Add your name, NMLS ID and phone
              </Link>{" "}
              to your profile and we&rsquo;ll check your site against them and write your fixes with them.
            </p>
          )}
        </header>

        <div className="mt-8">
          <WebsiteSeoCheck
            endpoint="/api/website-seo"
            source="dashboard"
            initialUrl={last?.url}
            initialCity={last?.city}
            initialState={last?.state}
            initialReport={last && lastReport ? presentReport(lastReport, paid, last.checkedAt) : null}
            askPlace={askPlace}
            unlockHref={paid ? undefined : "/pricing"}
            unlockLabel="See the plans that include every copy-paste fix"
            canAskCerebro
            fixEnabled
            paid={paid}
            monthlyEmail={last?.monthlyEmail !== false}
          />
        </div>

        <div className="mt-8">
          <CompetitorCheck
            searchUrl={competitorSearchUrl(place.city, place.state)}
            place={place.city ? [place.city, place.state].filter(Boolean).join(", ") : undefined}
            initialUrls={last?.competitorUrls}
            initialComparison={(last?.competitors as CompetitorComparison | undefined) ?? null}
            initialCheckedAt={last?.competitorsCheckedAt}
            hasOwnCheck
          />
        </div>

        <section id="cerebro-chat" aria-label="Cerebro" className="mt-10 scroll-mt-6">
          <AssistantChat
            mode="mlo_dashboard"
            title="Cerebro: help with your website"
            placeholder="Ask Cerebro how to fix something on your website…"
            starterPrompts={STARTERS}
          />
        </section>

        <section className="mt-8 rounded-3xl border border-slate-200 bg-white p-5 text-sm leading-6 text-slate-600 sm:p-6">
          <h2 className="text-base font-semibold text-slate-900">Good to know</h2>
          <ul className="mt-2 list-disc space-y-1 pl-5">
            <li>We only read your public page. Nothing on your website changes until you change it.</li>
            <li>
              Work for a company that runs your website? Send them the fix list; most changes take their web team a few
              minutes.
            </li>
            <li>
              After you fix things, submit your site free in{" "}
              <a href="https://search.google.com/search-console" target="_blank" rel="noopener noreferrer" className="font-semibold text-violet-700 underline">
                Google Search Console
              </a>{" "}
              and{" "}
              <a href="https://www.bing.com/webmasters" target="_blank" rel="noopener noreferrer" className="font-semibold text-violet-700 underline">
                Bing Webmaster Tools
              </a>{" "}
              so they look again sooner.
            </li>
            <li>
              Also get listed on the{" "}
              <Link href="/dashboard/listings" className="font-semibold text-violet-700 underline">
                7 free business listing sites
              </Link>
              , with the same name and phone as your website.
            </li>
          </ul>
        </section>
      </div>
    </main>
  );
}
