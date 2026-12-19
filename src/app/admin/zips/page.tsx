import type { Metadata } from "next";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { AdminPanel, BUTTON, BUTTON_LIGHT, CARD, FIELD, Field, when } from "@/components/admin/panel";
import { MAX_NOTE, priorityZips, saveZipNote, zipNote, type ControlResult } from "@/lib/admin-controls";
import { holdZip, listManualZips, lockZipFor, lookupZip, parseZip, releaseZip, type ZipState } from "@/lib/admin-zips";
import { requireAdminSession } from "@/lib/auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "ZIP codes", robots: { index: false, follow: false } };

const STATE: Record<ZipState, { label: string; tone: string; note: string }> = {
  open: { label: "Open", tone: "bg-emerald-100 text-emerald-900", note: "Nobody has it. Any loan officer can buy it." },
  paid: { label: "Locked (paid)", tone: "bg-violet-100 text-violet-900", note: "A paying customer holds it. It opens when their plan is cancelled in Stripe, so it can't be released here." },
  locked: { label: "Locked by you", tone: "bg-violet-100 text-violet-900", note: "You locked it for this loan officer at no charge." },
  held: { label: "Held", tone: "bg-amber-100 text-amber-900", note: "Nobody owns it and nobody can buy it until you release it." },
};

function finish(zip: string, result: ControlResult): never {
  revalidatePath("/admin/zips");
  revalidatePath(`/zip/${zip}`);
  revalidatePath("/sitemap.xml");
  redirect(`/admin/zips?zip=${zip}&msg=${encodeURIComponent(result.message.slice(0, 400))}`);
}

async function act(formData: FormData) {
  "use server";
  const session = await requireAdminSession("/admin/zips");
  const zip = parseZip(formData.get("zip"));
  if (!zip) redirect(`/admin/zips?msg=${encodeURIComponent("That isn't a U.S. ZIP code.")}`);
  const step = formData.get("step");
  if (step === "note") finish(zip, saveZipNote(session.email, zip, formData.get("priority") === "yes", formData.get("note")));
  if (step === "lock") finish(zip, await lockZipFor(session.email, zip, formData.get("email")));
  if (step === "hold") finish(zip, await holdZip(session.email, zip));
  if (step === "release") {
    if (formData.get("confirm") !== "yes") finish(zip, { ok: false, message: "Tick the box to confirm, then press Release again." });
    finish(zip, await releaseZip(session.email, zip));
  }
  finish(zip, { ok: false, message: "Unknown action." });
}

export default async function AdminZipsPage({ searchParams }: { searchParams: Promise<{ zip?: string; msg?: string }> }) {
  await requireAdminSession("/admin/zips");
  const { zip: rawZip, msg } = await searchParams;
  const zip = rawZip ? parseZip(rawZip) : null;
  const [found, manual] = await Promise.all([zip ? lookupZip(zip) : null, listManualZips()]);
  const note = zip ? zipNote(zip) : null;
  const priority = priorityZips();

  return (
    <AdminPanel title="ZIP code manager" intro="Look up any ZIP code, lock or release it by hand, or mark it as a priority." msg={msg ?? (rawZip && !zip ? "That isn't a U.S. ZIP code." : undefined)}>
      <form method="get" className={`${CARD} flex flex-wrap items-end gap-3`}>
        <div className="w-40">
          <Field label="ZIP code">
            <input name="zip" inputMode="numeric" pattern="\d{5}" maxLength={5} required defaultValue={zip ?? ""} placeholder="93618" className={FIELD} />
          </Field>
        </div>
        <button type="submit" className={BUTTON}>Look up</button>
      </form>

      {found && note ? (
        <section className={CARD} aria-label={`ZIP code ${found.zip}`}>
          <div className="flex flex-wrap items-center gap-3">
            <h2 className="text-xl font-semibold">{found.zip}{found.place ? ` · ${found.place}` : ""}</h2>
            <span className={`rounded-full px-3 py-1 text-xs font-bold ${STATE[found.state].tone}`}>{STATE[found.state].label}</span>
            {note.priority ? <span className="rounded-full bg-sky-100 px-3 py-1 text-xs font-bold text-sky-900">Priority</span> : null}
          </div>
          <p className="mt-2 text-sm text-slate-700">{STATE[found.state].note}</p>
          {found.owner ? <p className="mt-1 text-sm break-all">Held by <strong>{found.owner}</strong> since {when(found.since)}.</p> : null}
          {found.waiting.length ? <p className="mt-1 text-sm break-all">On a trial and waiting to lock it at first payment: {found.waiting.join(", ")}</p> : null}

          {found.state === "open" ? (
            <div className="mt-5 grid gap-5 border-t border-slate-200 pt-5 md:grid-cols-2">
              <form action={act}>
                <input type="hidden" name="zip" value={found.zip} />
                <Field label="Lock it for a loan officer" hint="Their sign-in email. Free to them: it gives the ZIP code, not a paid plan. Release it before they buy it through checkout, or the payment won't attach.">
                  <input name="email" type="email" required maxLength={320} className={FIELD} />
                </Field>
                <button type="submit" name="step" value="lock" className={`${BUTTON} mt-3`}>Lock {found.zip}</button>
              </form>
              <form action={act}>
                <input type="hidden" name="zip" value={found.zip} />
                <p className="text-sm font-semibold">Hold it</p>
                <p className="text-xs text-slate-600">
                  Takes it off sale without giving it to anyone. Visitors see it as unavailable, the same as a taken one, so hold a ZIP code only for a real reason and never to create urgency.
                </p>
                <button type="submit" name="step" value="hold" className={`${BUTTON_LIGHT} mt-3`}>Hold {found.zip}</button>
              </form>
            </div>
          ) : null}

          {found.recordId ? (
            <form action={act} className="mt-5 border-t border-slate-200 pt-5">
              <input type="hidden" name="zip" value={found.zip} />
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" name="confirm" value="yes" className="h-5 w-5" /> Yes, open {found.zip} to everyone again
              </label>
              <button type="submit" name="step" value="release" className={`${BUTTON_LIGHT} mt-3`}>Release {found.zip}</button>
            </form>
          ) : null}

          <form action={act} className="mt-5 border-t border-slate-200 pt-5">
            <input type="hidden" name="zip" value={found.zip} />
            <label className="flex items-center gap-2 text-sm font-semibold">
              <input type="checkbox" name="priority" value="yes" defaultChecked={note.priority} className="h-5 w-5" /> Priority territory
            </label>
            <div className="mt-3">
              <Field label="Private note" hint="Only you see this.">
                <input name="note" defaultValue={note.note} maxLength={MAX_NOTE} className={FIELD} />
              </Field>
            </div>
            <button type="submit" name="step" value="note" className={`${BUTTON_LIGHT} mt-3`}>Save note</button>
          </form>
        </section>
      ) : null}

      <section className={CARD}>
        <h2 className="text-lg font-semibold">Locked or held by you</h2>
        <ul className="mt-2 divide-y divide-slate-100 text-sm">
          {manual.map((row) => (
            <li key={row.zip} className="flex flex-wrap justify-between gap-2 py-2.5">
              <a href={`/admin/zips?zip=${row.zip}`} className="font-semibold underline">{row.zip}</a>
              <span className="break-all text-slate-700">{row.state === "held" ? "Held" : row.owner} · {when(row.since)}</span>
            </li>
          ))}
          {manual.length === 0 ? <li className="py-2 text-slate-600">None yet.</li> : null}
        </ul>
      </section>

      <section className={CARD}>
        <h2 className="text-lg font-semibold">Priority territories</h2>
        <ul className="mt-2 divide-y divide-slate-100 text-sm">
          {priority.map((row) => (
            <li key={row.zip} className="flex flex-wrap justify-between gap-2 py-2.5">
              <a href={`/admin/zips?zip=${row.zip}`} className="font-semibold underline">{row.zip}</a>
              <span className="text-slate-700">{row.note}</span>
            </li>
          ))}
          {priority.length === 0 ? <li className="py-2 text-slate-600">None marked yet.</li> : null}
        </ul>
      </section>
    </AdminPanel>
  );
}
