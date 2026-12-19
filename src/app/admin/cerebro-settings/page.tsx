import type { Metadata } from "next";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { AdminPanel, BUTTON, BUTTON_LIGHT, CARD, FIELD, Field } from "@/components/admin/panel";
import { demoScenarioEdit, saveDemoScenario, saveOwnerStyle, type ControlResult } from "@/lib/admin-controls";
import { LOCKED_RULES, MAX_OWNER_STYLE } from "@/lib/ai/owner-style";
import { buildSystemPrompt } from "@/lib/ai/prompts";
import { requireAdminSession } from "@/lib/auth";
import { readDb } from "@/lib/db";
import { DEMO_SCENARIOS } from "@/lib/demo-scenarios";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Cerebro settings", robots: { index: false, follow: false } };

function finish(result: ControlResult): never {
  revalidatePath("/admin/cerebro-settings");
  for (const path of ["/", "/cerebro", "/guides/probate-mortgage-lending-and-heir-transfers"]) revalidatePath(path);
  redirect(`/admin/cerebro-settings?msg=${encodeURIComponent(result.message.slice(0, 400))}`);
}

async function saveTone(formData: FormData) {
  "use server";
  const session = await requireAdminSession("/admin/cerebro-settings");
  finish(saveOwnerStyle(session.email, formData.get("style")));
}

async function saveScenario(formData: FormData) {
  "use server";
  const session = await requireAdminSession("/admin/cerebro-settings");
  finish(
    saveDemoScenario(session.email, String(formData.get("id") ?? ""), {
      label: formData.get("label"),
      opener: formData.get("opener"),
      hidden: formData.get("show") !== "yes",
      reset: formData.get("step") === "reset",
    }),
  );
}

const MODES = [
  ["public_site", "On ypnus.com"],
  ["lead_qualification", "With borrowers on a loan officer's page"],
  ["mlo_dashboard", "With loan officers in their dashboard"],
] as const;

export default async function AdminCerebroSettingsPage({ searchParams }: { searchParams: Promise<{ msg?: string }> }) {
  await requireAdminSession("/admin/cerebro-settings");
  const { msg } = await searchParams;

  return (
    <AdminPanel title="Cerebro settings" intro="Change how Cerebro sounds and what the homepage demo asks. The compliance rules stay locked." msg={msg}>
      <section className={CARD}>
        <h2 className="text-lg font-semibold">Locked rules</h2>
        <p className="mt-1 text-sm text-slate-600">Written into the code and sent with every message. Nothing on this page can change or remove them.</p>
        <ul className="mt-3 grid gap-2 text-sm">
          {LOCKED_RULES.map((rule) => (
            <li key={rule} className="rounded-lg bg-slate-100 px-3 py-2"><span aria-hidden>🔒 </span>{rule}</li>
          ))}
        </ul>
      </section>

      <form action={saveTone} className={CARD}>
        <Field label="Tone notes" hint="For example: “Use short sentences. Be warm and neighborly. Mention we're based in the Central Valley when it fits.” Notes about rates, approvals, legal or tax topics are refused.">
          <textarea name="style" rows={6} maxLength={MAX_OWNER_STYLE} defaultValue={readDb().adminControls.ownerStyle} className={FIELD} />
        </Field>
        <button type="submit" className={`${BUTTON} mt-3`}>Save tone</button>
        <p className="mt-2 text-xs text-slate-600">Used in every Cerebro text chat and the homepage demo. Leave it empty for the standard voice. Try the demo after a change.</p>
      </form>

      <section className={CARD}>
        <h2 className="text-lg font-semibold">Homepage demo buttons</h2>
        <p className="mt-1 text-sm text-slate-600">What a visitor taps to play the borrower. The question is sent to Cerebro exactly as written.</p>
        {DEMO_SCENARIOS.map((base) => {
          const now = demoScenarioEdit(base.id);
          return (
            <form key={base.id} action={saveScenario} className="mt-5 grid gap-3 border-t border-slate-200 pt-5">
              <input type="hidden" name="id" value={base.id} />
              <Field label="Button"><input name="label" required maxLength={40} defaultValue={now.label} className={FIELD} /></Field>
              <Field label="Borrower's question"><textarea name="opener" required rows={3} maxLength={400} defaultValue={now.opener} className={FIELD} /></Field>
              <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="show" value="yes" defaultChecked={!now.hidden} className="h-5 w-5" /> Show on the homepage</label>
              <div className="flex flex-wrap gap-2">
                <button type="submit" name="step" value="save" className={BUTTON}>Save button</button>
                {now.edited ? <button type="submit" name="step" value="reset" formNoValidate className={BUTTON_LIGHT}>Back to original</button> : null}
              </div>
            </form>
          );
        })}
      </section>

      <section className={CARD}>
        <h2 className="text-lg font-semibold">Full instructions (view only)</h2>
        <p className="mt-1 text-sm text-slate-600">The built-in instructions behind your tone notes. These change only through a reviewed release.</p>
        {MODES.map(([mode, label]) => (
          <details key={mode} className="mt-3 border-t border-slate-200 pt-3">
            <summary className="cursor-pointer text-sm font-semibold">{label}</summary>
            <pre className="mt-3 max-h-96 overflow-auto whitespace-pre-wrap break-words rounded-lg bg-slate-100 p-3 text-xs">{buildSystemPrompt(mode)}</pre>
          </details>
        ))}
      </section>
    </AdminPanel>
  );
}
