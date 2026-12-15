import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import { confirmFormEmail } from "@/lib/demo-autoreply";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Confirm your email",
  robots: { index: false, follow: false },
};

/**
 * Where the "Yes, send me the emails" link in a form reply lands. The link only shows a button;
 * pressing it records the confirmation, so a mail scanner that opens links cannot confirm for anyone.
 */
async function confirm(formData: FormData) {
  "use server";
  const request = String(formData.get("r") ?? "");
  const token = String(formData.get("t") ?? "");
  const outcome = confirmFormEmail(request, token);
  if (outcome === "not_saved") redirect(`/confirm-email?${new URLSearchParams({ r: request, t: token, retry: "1" })}`);
  redirect(`/confirm-email?done=${outcome === "confirmed" ? "1" : "0"}`);
}

type Props = { searchParams: Promise<{ r?: string; t?: string; done?: string; retry?: string }> };

export default async function ConfirmEmailPage({ searchParams }: Props) {
  const { r, t, done, retry } = await searchParams;
  return (
    <div className="flex min-h-full flex-col bg-[#09081b] text-white">
      <SiteHeader />
      <main id="main-content" className="flex-1">
        <div className="mx-auto flex w-full max-w-xl flex-col gap-5 px-5 py-16">
          <h1 className="text-3xl font-semibold">Confirm your email</h1>
          {done === "1" ? (
            <p className="text-white/85">Thanks, your address is confirmed. Five short emails from YPN USA will arrive over the next two weeks, each with an unsubscribe link. If you unsubscribed from our emails before, or already have an account, that stays as it is; write to support@ypnus.com to change it.</p>
          ) : done === "0" ? (
            <p className="text-white/85">That link didn&rsquo;t work. Email support@ypnus.com and we&rsquo;ll sort it out.</p>
          ) : r && t ? (
            <form action={confirm} className="flex flex-col gap-4">
              {retry ? <p className="text-amber-300">We couldn&rsquo;t save that just now. Please press the button again in a minute.</p> : null}
              <p className="text-white/85">Get five short emails from YPN USA over two weeks, about exclusive ZIP codes, Cerebro and the plans? You can unsubscribe from any of them.</p>
              <input type="hidden" name="r" value={r} />
              <input type="hidden" name="t" value={t} />
              <button type="submit" className="self-start rounded-full bg-cyan-500 px-6 py-3 font-semibold text-[#09081b]">
                Yes, send me the emails
              </button>
            </form>
          ) : (
            <p className="text-white/85">Use the confirm link in the email we sent you.</p>
          )}
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
