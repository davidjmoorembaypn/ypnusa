import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import { unsubscribeMloDrip } from "@/lib/mlo-drip";
import { unsubscribePastClient } from "@/lib/past-clients/auto-emails";
import { unsubscribeBorrower } from "@/lib/unsubscribe";
import { unsubscribeMonthlyCheck } from "@/lib/website-seo/monthly";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Unsubscribe",
  robots: { index: false, follow: false },
};

async function confirm(formData: FormData) {
  "use server";
  const leadId = String(formData.get("l") ?? "");
  const series = String(formData.get("m") ?? "");
  const token = String(formData.get("t") ?? "");
  // A loan officer leaving the email series (free account or form sign-up), or a borrower leaving Cerebro's messages.
  // "unsubscribed" -> 1, "invalid" -> 0, "not_saved" -> retry (the form is shown again).
  const code = { unsubscribed: "1", invalid: "0", not_saved: "retry" } as const;
  const pastClient = String(formData.get("p") ?? "");
  if (pastClient) {
    const done = code[unsubscribePastClient(pastClient, token)];
    redirect(done === "retry" ? `/unsubscribe?${new URLSearchParams({ p: pastClient, t: token, retry: "1" })}` : `/unsubscribe?done=p${done}`);
  }
  const siteCheck = String(formData.get("s") ?? "");
  if (siteCheck) {
    const done = code[unsubscribeMonthlyCheck(siteCheck, token)];
    redirect(done === "retry" ? `/unsubscribe?${new URLSearchParams({ s: siteCheck, t: token, retry: "1" })}` : `/unsubscribe?done=s${done}`);
  }
  if (series) {
    const done = code[unsubscribeMloDrip(series, token)];
    redirect(done === "retry" ? `/unsubscribe?${new URLSearchParams({ m: series, t: token, retry: "1" })}` : `/unsubscribe?done=m${done}`);
  }
  const done = code[unsubscribeBorrower(leadId, token, "email_unsubscribe_page")];
  redirect(done === "retry" ? `/unsubscribe?${new URLSearchParams({ l: leadId, t: token, retry: "1" })}` : `/unsubscribe?done=${done}`);
}

type Props = { searchParams: Promise<{ l?: string; m?: string; s?: string; p?: string; t?: string; done?: string; retry?: string }> };

const RETRY_NOTE = "We couldn\u2019t save that just now, so nothing has changed yet. Please press the button again in a minute.";

export default async function UnsubscribePage({ searchParams }: Props) {
  const { l, m, s, p, t, done, retry } = await searchParams;
  return (
    <div className="flex min-h-full flex-col bg-[#09081b] text-white">
      <SiteHeader />
      <main id="main-content" className="flex-1">
        <div className="mx-auto flex w-full max-w-xl flex-col gap-5 px-5 py-16">
          <h1 className="text-3xl font-semibold">Unsubscribe</h1>
          {done === "p1" ? (
            <p className="text-white/85">You&rsquo;re unsubscribed. You won&rsquo;t get any more of these check-in emails.</p>
          ) : done === "p0" ? (
            <p className="text-white/85">That link didn&rsquo;t work. Reply to the email you got and ask to be removed, and the loan officer will take you off.</p>
          ) : p && t ? (
            <form action={confirm} className="flex flex-col gap-4">
              {retry ? <p className="text-amber-300">{RETRY_NOTE}</p> : null}
              <p className="text-white/85">Stop check-in emails from your loan officer?</p>
              <input type="hidden" name="p" value={p} />
              <input type="hidden" name="t" value={t} />
              <button type="submit" className="self-start rounded-full bg-cyan-500 px-6 py-3 font-semibold text-[#09081b]">
                Unsubscribe me
              </button>
            </form>
          ) : done === "s1" ? (
            <p className="text-white/85">You&rsquo;re unsubscribed from the monthly website check email. You can turn it back on from the Website SEO check page in your dashboard.</p>
          ) : done === "s0" ? (
            <p className="text-white/85">That link didn&rsquo;t work. Turn the email off on the Website SEO check page in your dashboard, or email support@ypnus.com.</p>
          ) : s && t ? (
            <form action={confirm} className="flex flex-col gap-4">
              {retry ? <p className="text-amber-300">{RETRY_NOTE}</p> : null}
              <p className="text-white/85">Stop the monthly website check email? Your account and other emails are not affected.</p>
              <input type="hidden" name="s" value={s} />
              <input type="hidden" name="t" value={t} />
              <button type="submit" className="self-start rounded-full bg-cyan-500 px-6 py-3 font-semibold text-[#09081b]">
                Unsubscribe me
              </button>
            </form>
          ) : done === "m1" ? (
            <p className="text-white/85">You&rsquo;re unsubscribed from YPN USA&rsquo;s getting-started emails. Your account is unchanged and you can still sign in.</p>
          ) : done === "m0" ? (
            <p className="text-white/85">That link didn&rsquo;t work. Email support@ypnus.com and we&rsquo;ll take you off the list.</p>
          ) : m && t ? (
            <form action={confirm} className="flex flex-col gap-4">
              {retry ? <p className="text-amber-300">{RETRY_NOTE}</p> : null}
              <p className="text-white/85">Stop YPN USA&rsquo;s getting-started emails? Sign-in links and account notices are not affected.</p>
              <input type="hidden" name="m" value={m} />
              <input type="hidden" name="t" value={t} />
              <button type="submit" className="self-start rounded-full bg-cyan-500 px-6 py-3 font-semibold text-[#09081b]">
                Unsubscribe me
              </button>
            </form>
          ) : done === "1" ? (
            <p className="text-white/85">You&rsquo;re unsubscribed. You won&rsquo;t get any more emails, texts or calls from Cerebro about this request.</p>
          ) : done === "0" ? (
            <p className="text-white/85">That link didn&rsquo;t work. Reply to the email you got and ask to be removed, and the loan officer will take you off.</p>
          ) : l && t ? (
            <form action={confirm} className="flex flex-col gap-4">
              {retry ? <p className="text-amber-300">{RETRY_NOTE}</p> : null}
              <p className="text-white/85">Stop all emails, texts and calls from Cerebro, the AI assistant, about your mortgage request?</p>
              <input type="hidden" name="l" value={l} />
              <input type="hidden" name="t" value={t} />
              <button type="submit" className="self-start rounded-full bg-cyan-500 px-6 py-3 font-semibold text-[#09081b]">
                Unsubscribe me
              </button>
            </form>
          ) : (
            <p className="text-white/85">Use the unsubscribe link at the bottom of the email you got.</p>
          )}
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
