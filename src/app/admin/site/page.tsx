import type { Metadata } from "next";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { AdminPanel, BUTTON, BUTTON_LIGHT, CARD, FIELD, Field } from "@/components/admin/panel";
import { BANNER_KINDS, bannerSettings, saveBanner, setFeatureFlag, type ControlResult } from "@/lib/admin-controls";
import { requireAdminSession } from "@/lib/auth";
import { FEATURE_FLAGS, isFeatureOn } from "@/lib/feature-flags";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Banner and switches", robots: { index: false, follow: false } };

function finish(result: ControlResult): never {
  redirect(`/admin/site?msg=${encodeURIComponent(result.message.slice(0, 400))}`);
}

async function banner(formData: FormData) {
  "use server";
  const session = await requireAdminSession("/admin/site");
  const result = saveBanner(session.email, {
    on: formData.get("on") === "yes",
    kind: formData.get("kind"),
    text: formData.get("text"),
    linkLabel: formData.get("linkLabel"),
    linkHref: formData.get("linkHref"),
    endsOn: formData.get("endsOn"),
  });
  // The banner sits in the layout every page shares.
  if (result.ok) revalidatePath("/", "layout");
  finish(result);
}

async function flag(formData: FormData) {
  "use server";
  const session = await requireAdminSession("/admin/site");
  const id = String(formData.get("id") ?? "");
  const result = setFeatureFlag(session.email, id, formData.get("turn") === "on");
  if (result.ok) {
    // A switched-off page sends visitors to another one, which may itself be a switch: refresh them all.
    for (const item of FEATURE_FLAGS) if (item.path) revalidatePath(item.path);
    for (const path of ["/", "/cerebro", "/guides/probate-mortgage-lending-and-heir-transfers"]) revalidatePath(path);
    revalidatePath("/sitemap.xml");
  }
  finish(result);
}

export default async function AdminSitePage({ searchParams }: { searchParams: Promise<{ msg?: string }> }) {
  await requireAdminSession("/admin/site");
  const { msg } = await searchParams;
  const now = bannerSettings();

  return (
    <AdminPanel title="Banner and switches" intro="Put a message on every page, or turn parts of the site on and off. No release needed." msg={msg}>
      <form action={banner} className={`${CARD} grid gap-4 sm:grid-cols-2`}>
        <h2 className="text-lg font-semibold sm:col-span-2">Site banner</h2>
        <div className="sm:col-span-2">
          <Field label="Message" hint="The usual ad checks apply: no rates, guarantees or “act now” wording.">
            <input name="text" maxLength={200} defaultValue={now?.text} className={FIELD} />
          </Field>
        </div>
        <Field label="Type">
          <select name="kind" defaultValue={now?.kind ?? "notice"} className={FIELD}>
            {Object.entries(BANNER_KINDS).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
          </select>
        </Field>
        <Field label="Last day to show it (optional)">
          <input name="endsOn" type="date" defaultValue={now?.endsAt ? new Date(now.endsAt).toLocaleDateString("en-CA", { timeZone: "America/Los_Angeles" }) : ""} className={FIELD} />
        </Field>
        <Field label="Link words (optional)"><input name="linkLabel" maxLength={40} defaultValue={now?.linkLabel} placeholder="See plans" className={FIELD} /></Field>
        <Field label="Link address"><input name="linkHref" maxLength={300} defaultValue={now?.linkHref} placeholder="/pricing" className={FIELD} /></Field>
        <label className="flex items-center gap-2 text-sm font-semibold sm:col-span-2">
          <input type="checkbox" name="on" value="yes" defaultChecked={now?.on ?? false} className="h-5 w-5" /> Show the banner on the site
        </label>
        <div className="sm:col-span-2"><button type="submit" className={BUTTON}>Save banner</button></div>
      </form>

      <section className={CARD}>
        <h2 className="text-lg font-semibold">Switches</h2>
        <p className="mt-1 text-sm text-slate-600">
          A page you switch off sends visitors to a related page and leaves the sitemap until you switch it back. Use this for short breaks: a page that stays off for weeks can lose its place in Google.
        </p>
        <ul className="mt-3 divide-y divide-slate-100">
          {FEATURE_FLAGS.map((item) => {
            const on = isFeatureOn(item.id);
            return (
              <li key={item.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <span className="text-sm"><strong>{item.name}</strong><span className="block text-slate-600">{item.note}</span></span>
                <form action={flag} className="flex items-center gap-3">
                  <input type="hidden" name="id" value={item.id} />
                  <span className={`rounded-full px-3 py-1 text-xs font-bold ${on ? "bg-emerald-100 text-emerald-900" : "bg-slate-200 text-slate-800"}`}>{on ? "On" : "Off"}</span>
                  <button name="turn" value={on ? "off" : "on"} aria-label={`Switch ${on ? "off" : "on"}: ${item.name}`} className={BUTTON_LIGHT}>Switch {on ? "off" : "on"}</button>
                </form>
              </li>
            );
          })}
        </ul>
      </section>
    </AdminPanel>
  );
}
