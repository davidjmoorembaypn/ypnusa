import type { Metadata } from "next";
import Link from "next/link";
import { SessionBar } from "@/components/session-bar";
import { ZipPageForm } from "@/components/zip-page/zip-page-form";
import { requireSession } from "@/lib/auth";
import { neighborhoodAlertsOn, watcherCount } from "@/lib/neighborhood-alerts";
import { officerPagePath, publicOfficerPageForUser } from "@/lib/officer-profile";
import { zipPageSettings } from "@/lib/zip-page-settings";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Your ZIP code page",
  robots: { index: false, follow: false },
};

const LINK = "font-semibold text-violet-700 underline underline-offset-2 hover:text-violet-900";

/** What buyers see on the officer's ZIP code pages: their Google reviews and the payment estimate. */
export default async function ZipPageSettingsPage() {
  const session = await requireSession("/dashboard/zip-page");
  const page = publicOfficerPageForUser(session.sub);
  return (
    <main className="min-h-full bg-slate-50 px-4 py-8 text-slate-900 sm:px-6 sm:py-12">
      <div className="mx-auto flex max-w-3xl flex-col gap-6">
        <nav className="flex flex-wrap items-center justify-between gap-3 text-sm">
          <Link href="/dashboard" className="font-semibold text-violet-700 hover:text-violet-900">Back to dashboard</Link>
          <SessionBar />
        </nav>
        <header>
          <h1 className="text-3xl font-semibold tracking-tight">Your ZIP code page</h1>
          {page ? (
            <p className="mt-2 leading-7 text-slate-700">
              Choose what buyers see on{" "}
              {page.zips.map((zip, i) => (
                <span key={zip}>
                  {i > 0 ? ", " : ""}
                  <Link href={`/zip/${zip}`} className={LINK}>{zip}</Link>
                </span>
              ))}{" "}
              and on <Link href={officerPagePath(page.slug)} className={LINK}>your own page</Link>. Your own page already shows your NMLS ID and a link to your public license record.
            </p>
          ) : (
            <p className="mt-2 leading-7 text-slate-700">
              These show once you hold a ZIP code and your <Link href="/onboarding" className={LINK}>name, NMLS ID and phone</Link> are saved. You can fill this in now.
            </p>
          )}
        </header>
        <ZipPageForm settings={zipPageSettings(session.sub)} watchers={neighborhoodAlertsOn() ? (page?.zips ?? []).map((zip) => ({ zip, count: watcherCount(zip) })) : null} />
      </div>
    </main>
  );
}
