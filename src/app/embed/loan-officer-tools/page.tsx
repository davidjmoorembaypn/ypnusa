import { MLO_TOOLS_PATH, OFFICIAL_TOOL_GROUPS } from "@/content/mlo-tools";
import { MARKETING_SITE_URL } from "@/lib/site";

export const dynamic = "force-static";

/** Embeddable list of the official tools only. Every link opens in a new tab, never inside the host's frame. */
export default function EmbedLoanOfficerToolsPage() {
  return (
    <main aria-label="Free official tools for loan officers" className="mx-auto w-full max-w-xl p-4 text-slate-900">
      <h1 className="text-lg font-bold text-[#13254a]">Free official tools for loan officers</h1>
      {OFFICIAL_TOOL_GROUPS.map((group) => (
        <section key={group.id} className="mt-4">
          <h2 className="text-sm font-semibold text-slate-800">{group.heading}</h2>
          <ul className="mt-1 space-y-1 text-sm">
            {group.tools.map((tool) => (
              <li key={tool.href}>
                <a href={tool.href} target="_blank" rel="noopener" className="inline-block py-1 font-semibold text-violet-800 underline">
                  {tool.name}
                </a>{" "}
                <span className="text-slate-600">({tool.by})</span>
              </li>
            ))}
          </ul>
        </section>
      ))}
      <p className="mt-4 text-xs leading-5 text-slate-600">
        List kept by YPN USA. The agencies do not endorse it.{" "}
        <a href={`${MARKETING_SITE_URL}${MLO_TOOLS_PATH}`} target="_blank" rel="noopener nofollow" className="font-semibold text-violet-800 underline">
          Full list with descriptions
        </a>
      </p>
    </main>
  );
}
