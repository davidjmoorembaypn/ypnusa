import type { Metadata } from "next";
import Link from "next/link";
import { PartnerForm, TakePageDown } from "@/components/partners/partner-form";
import { SessionBar } from "@/components/session-bar";
import { COMARKETING_COMPLIANCE_NOTE } from "@/content/metro-realtor-comarketing";
import { requireSession } from "@/lib/auth";
import { publicOfficerPageForUser } from "@/lib/officer-profile";
import { MAX_PARTNER_PAGES, partnerPagePath, partnersFor, publicPartnerPage } from "@/lib/partner-pages";
import { planNameFor, requireFeatureOrError } from "@/lib/plan-features";
import type { PartnerAgentRecord } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Agent partners", robots: { index: false, follow: false } };

const button = "mt-4 inline-flex min-h-11 items-center rounded-full bg-violet-700 px-5 text-sm font-semibold text-white hover:bg-violet-800";

function stateOf(agent: PartnerAgentRecord, live: boolean): string {
  if (live) return "Live. Buyers who agree reach you both.";
  if (agent.status === "stopped") return "They asked not to be listed or emailed.";
  if (agent.pageAgreedAt) return "Hidden, because your plan no longer holds this ZIP code.";
  return agent.invites.length > 0 ? "Waiting for their yes. The page is hidden until then." : "Not invited yet: the email didn't go out. Fill in the form again to retry.";
}

/** Invite real estate agents onto a market and payment page the loan officer makes. */
export default async function PartnersPage() {
  const session = await requireSession("/dashboard/partners");
  const locked = requireFeatureOrError(session, "open_house_kit") !== null;
  const page = publicOfficerPageForUser(session.sub);
  const partners = partnersFor(session.sub).filter((agent) => agent.pageSlug);

  return (
    <main className="min-h-full bg-slate-50 px-4 py-8 text-slate-900 sm:px-6 sm:py-12">
      <div className="mx-auto flex max-w-3xl flex-col gap-6">
        <nav className="flex flex-wrap items-center justify-between gap-3 text-sm">
          <Link href="/dashboard" className="font-semibold text-violet-700 hover:text-violet-900">Back to dashboard</Link>
          <SessionBar />
        </nav>
        <header>
          <h1 className="text-3xl font-semibold tracking-tight">Agent partners</h1>
          <p className="mt-2 text-slate-700">Make a free local market and payment page and list a real estate agent on it. Buyers are your leads, and when a buyer agrees, the agent hears about them too.</p>
        </header>

        {partners.length > 0 ? (
          <section aria-labelledby="pages">
            <h2 id="pages" className="text-lg font-semibold">Your agent pages</h2>
            <ul className="mt-3 grid gap-3">
              {partners.map((agent) => {
                const live = Boolean(publicPartnerPage(agent.pageSlug!));
                return (
                  <li key={agent.id} className="rounded-2xl border border-slate-200 bg-white p-5">
                    <p className="break-words font-semibold">{agent.name}{agent.company ? `, ${agent.company}` : ""} · {agent.pageZip}</p>
                    <p className="text-sm text-slate-600">{stateOf(agent, live)}</p>
                    <div className="mt-2 flex flex-wrap items-center gap-4">
                      {live ? <a href={partnerPagePath(agent.pageSlug!)} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center text-sm font-semibold text-violet-700 underline">See the page</a> : null}
                      <TakePageDown id={agent.id} />
                    </div>
                  </li>
                );
              })}
            </ul>
          </section>
        ) : null}

        {locked ? (
          <section className="rounded-2xl border border-violet-200 bg-violet-50 p-6">
            <h2 className="text-lg font-semibold">Part of the {planNameFor("open_house_kit")} plan and higher</h2>
            <Link href="/billing" className={button}>See plans</Link>
          </section>
        ) : !page ? (
          <section className="rounded-2xl border border-amber-200 bg-amber-50 p-6">
            <h2 className="text-lg font-semibold text-amber-950">Your own page has to be live first</h2>
            <p className="mt-2 text-sm text-amber-900">Finish your profile and lock a ZIP code, and agents can join you on it.</p>
            <Link href="/onboarding?step=profile" className={button}>Complete my profile</Link>
          </section>
        ) : (
          <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6" aria-labelledby="form">
            <h2 id="form" className="mb-4 text-lg font-semibold">Invite an agent</h2>
            <PartnerForm zips={page.zips} />
          </section>
        )}

        <section className="text-sm leading-6 text-slate-700">
          <ul className="list-disc space-y-1 pl-5">
            <li>You can have {MAX_PARTNER_PAGES} agent pages at a time. For one home, use the <Link href="/dashboard/open-house" className="font-semibold text-violet-700 underline">open house kit</Link> and add the agent there.</li>
            <li>The agent gets their own page with their links, with no account to set up.</li>
            <li>Offer it whether or not an agent sends you buyers, and never ask for referrals in return.</li>
            <li>{COMARKETING_COMPLIANCE_NOTE}</li>
          </ul>
        </section>
      </div>
    </main>
  );
}
