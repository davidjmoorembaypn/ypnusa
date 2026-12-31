import type { Metadata } from "next";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { CopySnippet } from "@/components/copy-snippet";
import { readDb } from "@/lib/db";
import { publicOfficerPageForUser } from "@/lib/officer-profile";
import { openHousePath, publicOpenHouse } from "@/lib/open-house";
import { agentFromLink, answerAsAgent } from "@/lib/partner-agents";
import { partnerPagePath, partnerPageUrl, publicPartnerPage } from "@/lib/partner-pages";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Your partner pages", robots: { index: false, follow: false } };

/** Pressing a button is the answer. Opening the link changes nothing, because mail scanners open links too. */
async function answer(formData: FormData) {
  "use server";
  const id = String(formData.get("a") ?? "");
  const token = String(formData.get("t") ?? "");
  const choice = formData.get("choice") === "yes" ? "yes" : "stop";
  const agent = agentFromLink(id, token);
  if (!agent) redirect("/partner/portal");
  let saved = true;
  try {
    answerAsAgent(agent.id, choice, new Date(), true);
    if (agent.pageSlug) revalidatePath(partnerPagePath(agent.pageSlug));
  } catch {
    saved = false;
  }
  redirect(`/partner/portal?${new URLSearchParams({ a: id, t: token, ...(saved ? { done: choice } : { retry: "1" }) })}`);
}

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

const day = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "America/Los_Angeles" });
const button = "inline-flex min-h-11 items-center justify-center rounded-full px-6 text-base font-semibold";
const card = "rounded-3xl border border-slate-200 bg-white p-6 sm:p-8";

/**
 * A real estate agent's own page, opened from the signed link in their emails: no account, no password.
 * Buyers' details never show here, because a link can be forwarded: they are only in the email itself.
 */
export default async function PartnerPortal({ searchParams }: Props) {
  const { a, t, done, retry } = await searchParams;
  const agent = agentFromLink(a, t);
  const officer = agent ? publicOfficerPageForUser(agent.ownerUserId) : null;
  const active = agent?.status === "confirmed" && Boolean(agent.pageAgreedAt);
  const db = readDb();
  const page = agent?.pageSlug && publicPartnerPage(agent.pageSlug) ? agent.pageSlug : null;
  const homes = active ? db.openHouses.filter((home) => home.partnerAgentId === agent.id && publicOpenHouse(home.slug)) : [];
  const shares = active ? db.agentShares.filter((share) => share.partnerAgentId === agent.id).slice(-20).reverse() : [];

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <main className="mx-auto flex max-w-2xl flex-col gap-6 px-4 py-12">
        {!agent ? (
          <section className={card}>
            <h1 className="text-2xl font-semibold">That link didn&rsquo;t work</h1>
            <p className="mt-3 text-slate-700">Open it again from the email, or write to support@ypnus.com and we&rsquo;ll sort it out.</p>
          </section>
        ) : (
          <>
            <section className={card}>
              <h1 className="text-2xl font-semibold">
                {active ? `Welcome, ${agent.name}` : agent.status === "stopped" ? "You\u2019re off this page and won\u2019t get these emails" : "Want to be on this local market page?"}
              </h1>
              {retry ? <p role="alert" className="mt-3 text-rose-800">We couldn&rsquo;t save that just now, so nothing changed. Please press the button again in a minute.</p> : null}
              {done && !retry ? <p role="status" className="mt-3 font-semibold text-emerald-800">Saved.</p> : null}
              {officer ? (
                <p className="mt-3 text-slate-700">
                  {officer.profile.fullName}, a mortgage loan officer (NMLS #{officer.profile.nmlsId}), {active ? "lists you as a local real estate agent" : "would like to list you as a local real estate agent"}
                  {agent.pageZip ? ` on a page about homes and payments in ZIP code ${agent.pageZip}` : ""}. It&rsquo;s free.
                </p>
              ) : (
                <p className="mt-3 text-slate-700">The loan officer&rsquo;s page isn&rsquo;t up right now, so yours isn&rsquo;t either.</p>
              )}
              <ul className="mt-4 list-disc space-y-1 pl-5 text-sm leading-6 text-slate-700">
                <li>Your name, brokerage and license number show on the page only if you say yes.</li>
                <li>When a buyer agrees to it, we email you their name, phone number and email. You never get their income, credit or price range.</li>
                <li>Please contact them only about what they asked for, and don&rsquo;t add them to a mailing list.</li>
                <li>Nothing is asked of you in return. Send buyers to any lender you like: it changes nothing here.</li>
              </ul>
              <form action={answer} className="mt-6 flex flex-wrap gap-3">
                <input type="hidden" name="a" value={String(a)} />
                <input type="hidden" name="t" value={String(t)} />
                {!active ? <button type="submit" name="choice" value="yes" className={`${button} bg-violet-700 text-white hover:bg-violet-800`}>Yes, list me</button> : null}
                {agent.status !== "stopped" ? (
                  <button type="submit" name="choice" value="stop" className={`${button} border border-slate-300 hover:bg-slate-50`}>{active ? "Take my name off and stop emails" : "No, don\u2019t email me"}</button>
                ) : null}
              </form>
            </section>

            {page ? (
              <section className={card}>
                <h2 className="text-xl font-semibold">Your market page</h2>
                <p className="mt-2 text-slate-700">Home values, a payment calculator and answers for ZIP code {agent.pageZip}. Share the link anywhere.</p>
                <p className="mt-3"><a href={partnerPagePath(page)} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center font-semibold text-violet-700 underline">Open the page</a></p>
                <CopySnippet code={partnerPageUrl(page)} label="partner page link" tone="light" buttonLabel="Copy link" />
              </section>
            ) : null}

            {homes.length > 0 ? (
              <section className={card}>
                <h2 className="text-xl font-semibold">Your homes</h2>
                <ul className="mt-3 space-y-2">
                  {homes.map((home) => (
                    <li key={home.id}>
                      <a href={openHousePath(home)} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center font-semibold text-violet-700 underline">{home.address}</a>
                    </li>
                  ))}
                </ul>
              </section>
            ) : null}

            {shares.length > 0 ? (
              <section className={card}>
                <h2 className="text-xl font-semibold">Buyers who asked to hear from you</h2>
                <p className="mt-2 text-sm text-slate-600">Their details are in the emails we sent you.</p>
                <ul className="mt-3 divide-y divide-slate-100">
                  {shares.map((share) => (
                    <li key={share.id} className="flex flex-wrap justify-between gap-2 py-2">
                      <span>{share.openHouseId ? (db.openHouses.find((home) => home.id === share.openHouseId)?.address ?? "An open house") : `Homes in ZIP code ${share.pageZip}`}</span>
                      <span className="text-slate-600">{day.format(new Date(share.at))}</span>
                    </li>
                  ))}
                </ul>
              </section>
            ) : null}
          </>
        )}
        <p className="text-center text-xs leading-5 text-slate-600">YPN USA is a marketing technology platform for loan officers. It is not a lender or broker.</p>
      </main>
    </div>
  );
}
