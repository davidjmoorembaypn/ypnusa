import type { Metadata } from "next";
import Link from "next/link";
import { Breadcrumbs } from "@/components/seo/breadcrumbs";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import { PROBATE_PATH } from "@/content/probate-guide";
import { BUSINESS_EMAIL } from "@/lib/author";
import { marketingMetadata } from "@/lib/seo";

/** Noindex until the owner has set prices and an attorney has reviewed the ad terms. */
export const metadata: Metadata = {
  ...marketingMetadata({
    title: "Advertise Your Probate or Estate Law Firm",
    description: "How flat-rate sponsored listings for probate and estate attorneys work on YPN USA: what we need, how ads are labeled and what we don't allow.",
    path: "/advertise",
  }),
  robots: { index: false, follow: true },
};

const LISTS = [
  ["What we need from your firm", ["Law firm name", "Name of the attorney responsible for the ad", "Office city and state", "Website address", "An optional one-line description"]],
  ["How listings work", ["You pay a flat rate for the placement, agreed in writing before it runs.", "We never charge per lead, per client or per case, and take no part of any legal fee.", "Every listing is labeled “Advertisement”.", "A listing is never called recommended, endorsed or approved."]],
  ["What we don't run", ["Promises or guarantees of a result", "Claims that can't be backed up", "Ads without a named responsible attorney"]],
] as const;

export default function AdvertisePage() {
  return (
    <div className="ypn-light flex min-h-full flex-col bg-slate-50 text-slate-900">
      <SiteHeader tone="light" />
      <main id="main-content" className="mx-auto w-full max-w-3xl px-4 py-12 sm:px-6">
        <Breadcrumbs tone="light" items={[{ name: "Home", href: "/" }, { name: "Advertise", href: "/advertise" }]} />
        <h1 className="mt-6 text-3xl font-semibold tracking-tight sm:text-4xl">Advertise your probate or estate law firm</h1>
        <p className="mt-5 text-lg leading-8 text-slate-700">
          Your firm can appear as a paid, clearly labeled listing on our <Link href={PROBATE_PATH} className="font-semibold text-violet-800 underline">guide to probate and inherited homes</Link>.
        </p>
        {LISTS.map(([title, items]) => (
          <section key={title} className="mt-10">
            <h2 className="text-xl font-semibold">{title}</h2>
            <ul className="mt-3 list-disc space-y-2 pl-6 text-slate-700">{items.map((item) => <li key={item}>{item}</li>)}</ul>
          </section>
        ))}
        <p className="mt-10">
          <a href={`mailto:${BUSINESS_EMAIL}?subject=Law%20firm%20advertising`} className="inline-flex min-h-12 items-center rounded-full bg-slate-900 px-6 text-sm font-semibold text-white">Email us about a listing</a>
        </p>
        <p className="mt-8 text-sm leading-6 text-slate-700">YPN USA is a marketing technology platform. It is not a law firm or a lawyer referral service. Your firm is responsible for making sure its ad follows the advertising rules of every state where it practices.</p>
      </main>
      <SiteFooter tone="light" />
    </div>
  );
}
