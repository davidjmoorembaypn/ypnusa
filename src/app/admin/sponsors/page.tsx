import type { Metadata } from "next";
import Link from "next/link";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { AdminPanel, BUTTON, BUTTON_LIGHT, CARD, FIELD, Field, when } from "@/components/admin/panel";
import { SPONSOR_PAGE, saveSponsor, updateSponsor, type ControlResult } from "@/lib/admin-controls";
import { requireAdminSession } from "@/lib/auth";
import { readDb } from "@/lib/db";
import type { SponsorListingRecord } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Sponsors", robots: { index: false, follow: false } };

function finish(result: ControlResult): never {
  revalidatePath("/admin/sponsors");
  revalidatePath(SPONSOR_PAGE);
  redirect(`/admin/sponsors?msg=${encodeURIComponent(result.message.slice(0, 400))}`);
}

async function save(formData: FormData) {
  "use server";
  const session = await requireAdminSession("/admin/sponsors");
  const get = (name: string) => formData.get(name);
  finish(
    saveSponsor(session.email, {
      id: get("id"),
      firmName: get("firmName"),
      attorneyName: get("attorneyName"),
      officeCity: get("officeCity"),
      officeState: get("officeState"),
      website: get("website"),
      blurb: get("blurb"),
      area: get("area"),
      exclusive: get("exclusive") === "yes",
    }),
  );
}

const STEPS = ["activate", "pause", "up", "down", "remove"] as const;

async function update(formData: FormData) {
  "use server";
  const session = await requireAdminSession("/admin/sponsors");
  const step = STEPS.find((item) => item === formData.get("step"));
  if (!step) finish({ ok: false, message: "Unknown action." });
  if (step === "remove" && formData.get("confirm") !== "yes") finish({ ok: false, message: "Tick the box to confirm, then press Remove again. Pause keeps the listing for later." });
  finish(updateSponsor(session.email, String(formData.get("id") ?? ""), step));
}

function SponsorForm({ sponsor }: { sponsor?: SponsorListingRecord }) {
  return (
    <form action={save} className="grid gap-4 sm:grid-cols-2">
      <input type="hidden" name="id" value={sponsor?.id ?? ""} />
      <Field label="Law firm name"><input name="firmName" required maxLength={120} defaultValue={sponsor?.firmName} className={FIELD} /></Field>
      <Field label="Responsible attorney"><input name="attorneyName" required maxLength={120} defaultValue={sponsor?.attorneyName} className={FIELD} /></Field>
      <Field label="Office city"><input name="officeCity" required maxLength={80} defaultValue={sponsor?.officeCity} className={FIELD} /></Field>
      <Field label="State (two letters)"><input name="officeState" required maxLength={2} pattern="[A-Za-z]{2}" defaultValue={sponsor?.officeState} className={FIELD} /></Field>
      <Field label="Website"><input name="website" type="url" required maxLength={300} placeholder="https://" defaultValue={sponsor?.website} className={FIELD} /></Field>
      <Field label="Short description (optional)"><input name="blurb" maxLength={200} defaultValue={sponsor?.blurb} className={FIELD} /></Field>
      <Field label="County or metro (optional)"><input name="area" maxLength={100} defaultValue={sponsor?.area} className={FIELD} /></Field>
      <label className="flex items-center gap-2 self-end pb-3 text-sm"><input type="checkbox" name="exclusive" value="yes" defaultChecked={sponsor?.exclusive} className="h-5 w-5" /> Only firm shown for that area</label>
      <div className="sm:col-span-2"><button type="submit" className={BUTTON}>{sponsor ? "Save changes" : "Add listing"}</button></div>
    </form>
  );
}

export default async function AdminSponsorsPage({ searchParams }: { searchParams: Promise<{ msg?: string }> }) {
  await requireAdminSession("/admin/sponsors");
  const { msg } = await searchParams;
  const sponsors = readDb().adminControls.sponsors;

  return (
    <AdminPanel title="Sponsored attorney listings" intro="Flat-rate ads on the probate lending guide. The page always labels them “Advertisement”; that can't be turned off." msg={msg}>
      <p className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm">
        Charge a flat fee only, never per lead, per click-through client or per case. State bars regulate attorney ads and referral services, and federal law (RESPA) bars paying for mortgage referrals. Have an
        attorney review the arrangement before you sell the first listing. <Link href={SPONSOR_PAGE} className="font-semibold underline">See the page</Link>
      </p>
      {sponsors.map((sponsor, index) => (
        <section key={sponsor.id} className={CARD}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-lg font-semibold">{index + 1}. {sponsor.firmName}</h2>
            <span className={`rounded-full px-3 py-1 text-xs font-bold ${sponsor.active ? "bg-emerald-100 text-emerald-900" : sponsor.pending ? "bg-amber-100 text-amber-950" : "bg-slate-200 text-slate-800"}`}>{sponsor.active ? "Active" : sponsor.pending ? "Pending review" : "Paused"}</span>
          </div>
          <p className="mt-1 text-sm text-slate-700">{sponsor.attorneyName} · {sponsor.officeCity}, {sponsor.officeState}{sponsor.area ? ` · ${sponsor.area}${sponsor.exclusive ? " (only firm)" : ""}` : ""}</p>
          {sponsor.application ? (
            <p className="mt-2 rounded-lg bg-slate-50 p-3 text-sm">
              Applied {when(sponsor.application.submittedAt)} for {sponsor.application.plan}. Bar number {sponsor.application.barNumber} ({sponsor.application.barState}): look it up with the state bar before you approve.{" "}
              <a href={`mailto:${sponsor.application.contactEmail}`} className="font-semibold underline">{sponsor.application.contactEmail}</a>
              {sponsor.application.contactPhone ? ` · ${sponsor.application.contactPhone}` : ""}
            </p>
          ) : null}
          <form action={update} className="mt-3 flex flex-wrap items-center gap-2">
            <input type="hidden" name="id" value={sponsor.id} />
            <button name="step" value={sponsor.active ? "pause" : "activate"} className={BUTTON_LIGHT}>{sponsor.active ? "Pause" : sponsor.pending ? "Approve and publish" : "Make active"}</button>
            <button name="step" value="up" disabled={index === 0} aria-label={`Move ${sponsor.firmName} up`} className={`${BUTTON_LIGHT} disabled:opacity-40`}>Up</button>
            <button name="step" value="down" disabled={index === sponsors.length - 1} aria-label={`Move ${sponsor.firmName} down`} className={`${BUTTON_LIGHT} disabled:opacity-40`}>Down</button>
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="confirm" value="yes" className="h-5 w-5" /> Confirm</label>
            <button name="step" value="remove" className={BUTTON_LIGHT}>Remove</button>
          </form>
          <details className="mt-4 border-t border-slate-200 pt-4">
            <summary className="cursor-pointer text-sm font-semibold">Edit details</summary>
            <div className="mt-4"><SponsorForm sponsor={sponsor} /></div>
          </details>
        </section>
      ))}
      <section className={CARD}>
        <h2 className="text-lg font-semibold">Add a listing</h2>
        <p className="mb-4 mt-1 text-sm text-slate-600">New listings start paused. Check the details, then press Make active.</p>
        <SponsorForm />
      </section>
    </AdminPanel>
  );
}
