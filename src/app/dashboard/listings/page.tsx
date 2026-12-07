import type { Metadata } from "next";
import Link from "next/link";
import { ListingsChecklist } from "@/components/local-listings/listings-checklist";
import { SessionBar } from "@/components/session-bar";
import { requireSession } from "@/lib/auth";
import { buildListingPacks, packFactsForUser } from "@/lib/listing-packs";
import { normalizeDoneIds, readLocalListings } from "@/lib/local-listings";

export const metadata: Metadata = {
  title: "Free business listings",
  description: "Cerebro fills in your free listings on Google, Bing, Apple Maps, Yelp and more. You only sign in and verify.",
  robots: { index: false, follow: false },
};

export const dynamic = "force-dynamic";

export default async function ListingsPage() {
  const session = await requireSession("/dashboard/listings");
  const record = readLocalListings(session.sub);
  const facts = packFactsForUser(session.sub, record);
  const packs = facts ? buildListingPacks(facts, normalizeDoneIds(record?.done)) : null;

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
          <p className="mt-7 text-xs font-semibold uppercase tracking-[0.25em] text-violet-700">Free, done for you by Cerebro</p>
          <h1 className="mt-3 text-3xl font-semibold tracking-tight sm:text-4xl">Get listed on 7 free sites</h1>
          <p className="mt-4 max-w-3xl text-base leading-7 text-slate-600">
            Borrowers find loan officers on maps and directories. Cerebro has filled in every answer each
            site asks for, sized to each site&rsquo;s limits. You only do what a site requires from the
            business owner: sign in with your own account and enter the code it sends. Prefer to do it in
            chat? Ask Cerebro on your dashboard to &ldquo;get me listed&rdquo; and it walks you through one site at a time.
          </p>
        </header>

        {packs ? (
          <ListingsChecklist
            initialPacks={packs}
            initialAddress={record?.address}
            initialHideAddress={record?.hideAddress ?? false}
            initialDone={normalizeDoneIds(record?.done)}
          />
        ) : (
          <section className="mt-8 rounded-3xl border border-amber-200 bg-amber-50 p-6">
            <h2 className="text-lg font-semibold text-amber-950">First, add your name, NMLS ID and phone</h2>
            <p className="mt-2 text-sm text-amber-900">
              Your listings use the details in your profile, so every site shows the same name and phone.
            </p>
            <Link
              href="/onboarding?step=profile"
              className="mt-4 inline-flex rounded-full bg-violet-700 px-5 py-3 text-sm font-semibold text-white transition hover:bg-violet-800"
            >
              Complete my profile
            </Link>
          </section>
        )}

        <section className="mt-8 rounded-3xl border border-slate-200 bg-white p-5 text-sm leading-6 text-slate-600 sm:p-6">
          <h2 className="text-base font-semibold text-slate-900">Before you start</h2>
          <ul className="mt-2 list-disc space-y-1 pl-5">
            <li>Check that your company allows you to have your own business listing.</li>
            <li>Keep your NMLS ID in the description; Cerebro&rsquo;s answers already include it.</li>
            <li>If you work from home, hide your street address wherever the site lets you.</li>
          </ul>
        </section>
      </div>
    </main>
  );
}
