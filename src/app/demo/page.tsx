import type { Metadata } from "next";
import Link from "next/link";
import { SiteHeader } from "@/components/site-header";
import { SiteFooter } from "@/components/site-footer";
import { OpenAssistantButton } from "@/components/assistant/open-assistant-button";
import { FloatingAssistantLazy } from "@/components/assistant/floating-assistant-lazy";
import { isValidZip, normalizeZip } from "@/lib/territory";

/**
 * The self-serve demo. Every demo request is answered with a link here (see
 * src/lib/demo-autoreply.ts): no call to book, the loan officer tries Cerebro themselves, then
 * checks a ZIP code and starts free. Kept out of search so it doesn't compete with /cerebro.
 */
export const metadata: Metadata = {
  title: "Your self-serve demo",
  description: "Try Cerebro the way a borrower would, see what it does for a loan officer, check your ZIP code and start free.",
  alternates: { canonical: "/demo" },
  robots: { index: false, follow: true },
};

const SAMPLE_QUESTIONS = [
  "Can I buy a house with 3% down?",
  "What would my payment be on a $450,000 home?",
  "I'm self-employed. Can I still qualify?",
];

export default async function DemoPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const params = await searchParams;
  const raw = typeof params.zip === "string" ? normalizeZip(params.zip) : "";
  const zip = raw && isValidZip(raw) ? raw : "";
  const signupHref = `/login?next=${encodeURIComponent(zip ? `/onboarding?zip=${zip}` : "/onboarding")}`;

  const step = "rounded-2xl border border-white/15 bg-white/5 p-6";
  const number = "flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-amber-400 text-sm font-bold text-[#09081b]";
  const cta =
    "inline-flex min-h-[48px] items-center justify-center rounded-full bg-amber-400 px-6 py-3 text-sm font-semibold text-[#09081b] shadow-lg shadow-amber-500/25 transition hover:-translate-y-0.5 hover:brightness-105 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-200";
  const secondary =
    "inline-flex min-h-[48px] items-center justify-center rounded-full border border-white/35 bg-white/10 px-6 py-3 text-sm font-semibold transition hover:bg-white/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-300";

  return (
    <div className="flex min-h-full flex-col bg-[#09081b] text-white">
      <SiteHeader variant="focused" />
      <main id="main-content" className="flex-1">
        <section className="mx-auto w-full max-w-3xl px-5 py-14 md:py-20">
          <p className="text-xs font-semibold uppercase tracking-[0.28em] text-violet-200">Self-serve demo</p>
          <h1 className="mt-3 text-balance text-3xl font-semibold leading-tight md:text-5xl">See YPN USA work in about five minutes</h1>
          <p className="mt-4 max-w-xl text-lg text-white/85">No call to book. Try Cerebro yourself, then check your ZIP code and start free.</p>

          <ol className="mt-10 space-y-5">
            <li className={step}>
              <div className="flex items-start gap-4">
                <span className={number}>1</span>
                <div>
                  <h2 className="text-xl font-semibold">Ask Cerebro what your borrowers ask</h2>
                  <p className="mt-2 text-white/80">
                    Cerebro answers borrowers day or night, asks the qualifying questions and hands the ready ones to you. Try one of these:
                  </p>
                  <ul className="mt-3 space-y-1 text-sm text-white/85">
                    {SAMPLE_QUESTIONS.map((q) => (
                      <li key={q}>&ldquo;{q}&rdquo;</li>
                    ))}
                  </ul>
                  <OpenAssistantButton className={`${cta} mt-5`}>Chat with Cerebro</OpenAssistantButton>
                </div>
              </div>
            </li>

            <li className={step}>
              <div className="flex items-start gap-4">
                <span className={number}>2</span>
                <div>
                  <h2 className="text-xl font-semibold">See what it does for you</h2>
                  <p className="mt-2 text-white/80">
                    Hear a sample borrower reply, then see everything Cerebro does for a loan officer today: lead follow-up, loan-stage
                    tracking and the marketing it drafts for you.
                  </p>
                  <div className="mt-5 flex flex-wrap gap-3">
                    <Link href="/#cerebro" className={secondary}>Hear a sample reply</Link>
                    <Link href="/cerebro" className={secondary}>What Cerebro does</Link>
                  </div>
                </div>
              </div>
            </li>

            <li className={step}>
              <div className="flex items-start gap-4">
                <span className={number}>3</span>
                <div>
                  <h2 className="text-xl font-semibold">Check your ZIP code and start free</h2>
                  <p className="mt-2 text-white/80">
                    Each ZIP code goes to one loan officer, and it locks only when you start a paid plan. The free account needs no card.
                  </p>
                  <div className="mt-5 flex flex-wrap gap-3">
                    <a href={signupHref} className={cta}>{zip ? `Start free with ZIP code ${zip}` : "Start free, no card"}</a>
                    <Link href="/check-zip" className={secondary}>Check a ZIP code</Link>
                    <Link href="/pricing" className={secondary}>See pricing</Link>
                  </div>
                </div>
              </div>
            </li>
          </ol>

          <p className="mt-10 text-sm text-white/75">
            Questions? Email <a href="mailto:support@ypnus.com" className="underline underline-offset-4">support@ypnus.com</a> and you&rsquo;ll
            get an answer.
          </p>
          <p className="mt-6 border-t border-white/15 pt-6 text-xs leading-6 text-white/70">
            YPN Inc. &middot; David J. Moore, MBA, NMLS #787257 &middot; Equal Housing Opportunity. Not a commitment to lend.
          </p>
        </section>
      </main>
      <SiteFooter />
      <FloatingAssistantLazy />
    </div>
  );
}
