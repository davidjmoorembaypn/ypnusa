import type { Metadata } from "next";
import Link from "next/link";
import { FLYER_PRINT_CSS, FlyerSheet } from "@/components/flyer/flyer-sheet";
import { PrintButton } from "@/components/flyer/print-button";
import { OpenHouseForm, RemoveOpenHouse } from "@/components/open-house/open-house-form";
import { SessionBar } from "@/components/session-bar";
import { COMARKETING_COMPLIANCE_NOTE } from "@/content/metro-realtor-comarketing";
import { requireSession } from "@/lib/auth";
import { readAgentOnboarding } from "@/lib/db";
import { buildFlyer } from "@/lib/flyer";
import { publicOfficerPageForUser } from "@/lib/officer-profile";
import { partnerAgent } from "@/lib/partner-agents";
import type { PartnerAgentRecord } from "@/lib/types";
import { FIGURES_DAYS, figuresCurrent, openHousePath, openHousesFor, openHouseUrl } from "@/lib/open-house";
import { planNameFor, requireFeatureOrError } from "@/lib/plan-features";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Open house kit",
  robots: { index: false, follow: false },
};

const button = "inline-flex min-h-11 items-center rounded-full bg-violet-700 px-5 text-sm font-semibold text-white hover:bg-violet-800";
const one = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value);

function agentNote(agent: PartnerAgentRecord | undefined): string {
  if (!agent) return "Their details are not sent to the agent. To change that, add the agent's email to this open house.";
  if (agent.status === "confirmed") return `${agent.name} said yes to hearing about visitors. Cerebro asks each buyer first, and sends only their name, phone and email.`;
  if (agent.status === "stopped") return `${agent.name} asked not to get these emails, so buyer details stay with you.`;
  return agent.invites.length > 0
    ? `We emailed ${agent.name} to ask if they want to know who came by. Until they say yes, buyer details stay with you.`
    : `The email to ${agent.name} didn't go out. Press Change something and save to try again. Until they say yes, buyer details stay with you.`;
}

/** One home in, a page and a printable flyer out. */
export default async function OpenHousePage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const session = await requireSession("/dashboard/open-house");
  const params = await searchParams;
  const locked = requireFeatureOrError(session, "open_house_kit") !== null;
  const page = publicOfficerPageForUser(session.sub);
  const profile = readAgentOnboarding(session.sub)?.officerProfile;
  const hasProfile = Boolean(profile?.fullName && profile.nmlsId && profile.phone);
  const homes = openHousesFor(session.sub);
  const editing = homes.find((home) => home.id === one(params.edit));
  const chosen = homes.find((home) => home.id === one(params.flyer));
  const chosenAgent = partnerAgent(chosen?.partnerAgentId);
  const flyer = page && chosen
    ? buildFlyer(page, { address: [chosen.address, chosen.when].filter(Boolean).join(" · "), partnerName: chosen.partnerName, partnerCompany: chosen.partnerCompany, partnerLicense: chosen.partnerLicense }, undefined, openHouseUrl(chosen))
    : null;

  // Pages stay up after a move to a lower plan, so taking one down has to work on every plan.
  const homeList = (canEdit: boolean) =>
    homes.length > 0 ? (
      <section aria-labelledby="homes">
        <h2 id="homes" className="text-lg font-semibold">Your open houses</h2>
        <ul className="mt-3 grid gap-3">
          {homes.map((home) => (
            <li key={home.id} className="rounded-2xl border border-slate-200 bg-white p-5">
              <p className="break-words font-semibold">{home.address}</p>
              <p className="text-sm text-slate-600">{home.when ?? "No date added"}{!canEdit || figuresCurrent(home) ? "" : " · Payment example is hidden. Update your numbers to show it."}</p>
              <div className="mt-3 flex flex-wrap items-center gap-4 text-sm font-semibold text-violet-700">
                {canEdit ? (
                  <>
                    <Link href={`/dashboard/open-house?flyer=${home.id}`} className="inline-flex min-h-11 items-center underline">Page and flyer</Link>
                    <Link href={`/dashboard/open-house?edit=${home.id}`} className="inline-flex min-h-11 items-center underline">Update</Link>
                  </>
                ) : null}
                <RemoveOpenHouse id={home.id} />
              </div>
            </li>
          ))}
        </ul>
      </section>
    ) : null;

  return (
    <main className="min-h-full bg-slate-50 px-4 py-8 text-slate-900 sm:px-6 sm:py-12">
      <style>{FLYER_PRINT_CSS}</style>
      <div className="mx-auto flex max-w-3xl flex-col gap-6">
        <nav className="flex flex-wrap items-center justify-between gap-3 text-sm">
          <Link href="/dashboard" className="font-semibold text-violet-700 hover:text-violet-900">Back to dashboard</Link>
          <SessionBar />
        </nav>
        <header>
          <h1 className="text-3xl font-semibold tracking-tight">Open house kit</h1>
          <p className="mt-2 text-slate-700">Fill in one form. You get a page for the home with your payment example and Cerebro, and a flyer with a code that opens it.</p>
        </header>

        {locked ? (
          <>
          <section className="rounded-2xl border border-violet-200 bg-violet-50 p-6">
            <h2 className="text-lg font-semibold">Part of the {planNameFor("open_house_kit")} plan and higher</h2>
            <p className="mt-2 text-slate-700">The simple <Link href="/dashboard/flyer" className="font-semibold text-violet-700 underline">open house flyer</Link> is still here for you.</p>
            <Link href="/billing" className={`mt-4 ${button}`}>See plans</Link>
          </section>
          {homeList(false)}
          </>
        ) : !page ? (
          <section className="rounded-2xl border border-amber-200 bg-amber-50 p-6">
            <h2 className="text-lg font-semibold text-amber-950">{hasProfile ? "Your ZIP code needs to be locked first" : "First, add your name, NMLS ID and phone"}</h2>
            <p className="mt-2 text-sm text-amber-900">{hasProfile ? "Open house pages go live with your own page, at the first payment on a paid plan." : "They have to show on the page and the flyer."}</p>
            <Link href={hasProfile ? "/billing" : "/onboarding?step=profile"} className={`mt-4 ${button}`}>{hasProfile ? "See plans" : "Complete my profile"}</Link>
          </section>
        ) : chosen && flyer ? (
          <section aria-labelledby="ready">
            <h2 id="ready" className="text-xl font-semibold">{flyer.ok ? "Your page and flyer are ready" : "Your page is ready. The flyer needs a change"}</h2>
            {!flyer.ok ? <ul className="mt-2 list-disc pl-5 text-sm text-rose-900">{flyer.problems.map((problem) => <li key={problem}>{problem}</li>)}</ul> : null}
            <div className="mt-4 flex flex-wrap items-center gap-4">
              {flyer.ok ? <PrintButton label="Print or save as PDF" /> : null}
              <a href={openHousePath(chosen)} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center text-sm font-semibold text-violet-700 underline">See the page</a>
              <Link href={`/dashboard/open-house?edit=${chosen.id}`} className="inline-flex min-h-11 items-center text-sm font-semibold text-violet-700 underline">Change something</Link>
              <Link href="/dashboard/open-house" className="inline-flex min-h-11 items-center text-sm font-semibold text-violet-700 underline">All my open houses</Link>
            </div>
            {flyer.ok ? <FlyerSheet flyer={flyer} profile={page.profile} /> : null}
            <ul className="mt-6 list-disc space-y-1 pl-5 text-sm leading-6 text-slate-700">
              <li>Scan the code with your own phone before you print a stack.</li>
              <li>The payment example comes off the page after {FIGURES_DAYS} days, so an old rate never stays up. Save the form again to put it back.</li>
              <li>Buyers who ask to hear from you are your leads, and you get an email about each one.</li>
              <li>{agentNote(chosenAgent)}</li>
              <li>{COMARKETING_COMPLIANCE_NOTE}</li>
            </ul>
          </section>
        ) : (
          <>
            {!editing ? homeList(true) : null}
            <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6" aria-labelledby="form">
              <h2 id="form" className="mb-4 text-lg font-semibold">{editing ? `Update ${editing.address}` : homes.length ? "Add another" : "Tell us about the home"}</h2>
              <OpenHouseForm key={editing?.id ?? "new"} home={editing} partnerEmail={partnerAgent(editing?.partnerAgentId)?.email} />
            </section>
          </>
        )}
      </div>
    </main>
  );
}
