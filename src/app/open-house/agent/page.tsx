import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { agentFromLink, answerAsAgent } from "@/lib/partner-agents";
import { publicOfficerPageForUser } from "@/lib/officer-profile";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Open house visitors: your choice", robots: { index: false, follow: false } };

/** Pressing a button is the answer. Opening the link changes nothing, because mail scanners open links too. */
async function answer(formData: FormData) {
  "use server";
  const id = String(formData.get("a") ?? "");
  const token = String(formData.get("t") ?? "");
  const choice = formData.get("choice") === "yes" ? "yes" : "stop";
  const agent = agentFromLink(id, token);
  if (!agent) redirect("/open-house/agent");
  let saved = true;
  try {
    answerAsAgent(agent.id, choice);
  } catch {
    saved = false;
  }
  redirect(`/open-house/agent?${new URLSearchParams({ a: id, t: token, ...(saved ? { done: choice } : { retry: "1" }) })}`);
}

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

export default async function AgentChoicePage({ searchParams }: Props) {
  const { a, t, done, retry } = await searchParams;
  const agent = agentFromLink(a, t);
  const officer = agent ? publicOfficerPageForUser(agent.ownerUserId) : null;
  const button = "inline-flex min-h-11 items-center justify-center rounded-full px-6 text-base font-semibold";
  const hidden = agent ? (
    <>
      <input type="hidden" name="a" value={String(a)} />
      <input type="hidden" name="t" value={String(t)} />
    </>
  ) : null;
  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <main className="mx-auto max-w-xl px-4 py-12">
        <div className="rounded-3xl border border-slate-200 bg-white p-6 sm:p-8">
          {!agent ? (
            <>
              <h1 className="text-2xl font-semibold">That link didn&rsquo;t work</h1>
              <p className="mt-3 text-slate-700">Open it again from the email, or write to support@ypnus.com and we&rsquo;ll sort it out.</p>
            </>
          ) : (
            <>
              <h1 className="text-2xl font-semibold">
                {agent.status === "confirmed" ? "You get open house visitors by email" : agent.status === "stopped" ? "You won\u2019t get any more of these emails" : "Want to know who came by your open house?"}
              </h1>
              {retry ? <p role="alert" className="mt-3 text-rose-800">We couldn&rsquo;t save that just now, so nothing changed. Please press the button again in a minute.</p> : null}
              {done && !retry ? <p role="status" className="mt-3 font-semibold text-emerald-800">Saved.</p> : null}
              <p className="mt-3 text-slate-700">
                {officer ? `${officer.profile.fullName}, a mortgage loan officer (NMLS #${officer.profile.nmlsId}), makes the financing page for your open houses. ` : ""}
                When a visitor agrees to it, we email you their name, phone number and email, for that home only. It&rsquo;s free, and nothing is asked of you in return.
              </p>
              <ul className="mt-4 list-disc space-y-1 pl-5 text-sm leading-6 text-slate-700">
                <li>You never get a visitor&rsquo;s income, credit or price range.</li>
                <li>Please contact them about that home only, and don&rsquo;t add them to a mailing list.</li>
                <li>Every email has a link back here, so you can stop at any time.</li>
              </ul>
              <form action={answer} className="mt-6 flex flex-wrap gap-3">
                {hidden}
                {agent.status !== "confirmed" ? (
                  <button type="submit" name="choice" value="yes" className={`${button} bg-violet-700 text-white hover:bg-violet-800`}>Yes, send me these</button>
                ) : null}
                {agent.status !== "stopped" ? (
                  <button type="submit" name="choice" value="stop" className={`${button} border border-slate-300 hover:bg-slate-50`}>{agent.status === "confirmed" ? "Stop these emails" : "No, don\u2019t email me"}</button>
                ) : null}
              </form>
            </>
          )}
          <p className="mt-8 text-xs leading-5 text-slate-600">YPN USA is a marketing technology platform for loan officers. It is not a lender or broker.</p>
        </div>
      </main>
    </div>
  );
}
