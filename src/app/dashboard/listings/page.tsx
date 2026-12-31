import type { Metadata } from "next";
import Link from "next/link";
import { ListingsChecklist } from "@/components/local-listings/listings-checklist";
import { ListingProfileForm } from "@/components/local-listings/listing-profile-form";
import { SessionBar } from "@/components/session-bar";
import { requireSession } from "@/lib/auth";
import { readAgentOnboarding } from "@/lib/db";
import { buildListingPacks, MAIN_LISTING_IDS, packFactsForUser } from "@/lib/listing-packs";
import { normalizeDoneIds, readLocalListings } from "@/lib/local-listings";

export const metadata: Metadata = {
  title: "Free business listings",
  description: "Get on Google and Bing one small step at a time, with every answer written by Cerebro.",
  robots: { index: false, follow: false },
};

export const dynamic = "force-dynamic";

export default async function ListingsPage() {
  const session = await requireSession("/dashboard/listings");
  const record = readLocalListings(session.sub);
  const facts = packFactsForUser(session.sub, record);
  const draft = readAgentOnboarding(session.sub)?.officerProfile;
  const packs = facts ? buildListingPacks(facts, normalizeDoneIds(record?.done)) : null;

  return (
    <main className="min-h-full bg-slate-50 px-4 py-10 text-slate-900 sm:px-6 sm:py-12">
      {/* Once the site opens beside this page (data-beside), everything moves to the left half of the screen. */}
      <div className="mx-auto max-w-2xl lg:has-[[data-beside]]:ml-4 lg:has-[[data-beside]]:mr-auto lg:has-[[data-beside]]:max-w-[calc(50vw-3rem)]">
        <header>
          <div className="flex items-center justify-between gap-3">
            <Link href="/dashboard" className="text-sm font-semibold text-violet-700">
              ← Dashboard
            </Link>
            <SessionBar />
          </div>
          <h1 className="mt-6 text-3xl font-semibold tracking-tight sm:text-4xl">Get on Google and Bing, free</h1>
          <p className="mt-3 max-w-2xl text-base leading-7 text-slate-700">
            Cerebro already wrote your answers. You press one button at a time, and it stays with you the whole way.
          </p>
        </header>

        {packs ? (
          <ListingsChecklist
            initialPacks={packs}
            initialAddress={record?.address}
            initialHideAddress={record?.hideAddress ?? false}
            initialDone={normalizeDoneIds(record?.done)}
            initialWaiting={normalizeDoneIds(record?.waiting)}
            mainIds={MAIN_LISTING_IDS}
          />
        ) : (
          <ListingProfileForm initial={{ fullName: draft?.fullName, nmlsId: draft?.nmlsId, phone: draft?.phone, company: draft?.company }} />
        )}

        <p className="mt-6 text-sm leading-6 text-slate-600">
          Work for a company? Check that it allows you to have your own listing. Keep your NMLS ID in the description;
          Cerebro already put it there. You sign in and enter the codes yourself: YPN USA never sees your passwords.
        </p>
      </div>
    </main>
  );
}
