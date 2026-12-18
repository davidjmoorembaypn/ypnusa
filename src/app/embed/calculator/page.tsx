import { EmbedAttribution } from "@/components/embed/embed-attribution";
import { ClientCalculatorPreview } from "@/components/homepage/client-calculator-preview";
import { sanitizeEmbedBranding } from "@/lib/embed-branding";
import { compareFromParams } from "@/lib/loan-compare";

/**
 * The co-branded calculator a loan officer pastes into their own or a Realtor partner's site
 * (snippet from the homepage's "Get My Free Embed Code"). ?name= and ?nmls= come from the
 * embedder's snippet: untrusted, validated by sanitizeEmbedBranding and shown as text only.
 * Framing is allowed for /embed/* in next.config.ts. A link with ?mode=compare opens on the
 * three-option comparison with the numbers in the link (plain numbers only: compareFromParams).
 */
export default async function EmbedCalculatorPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const { name, company, nmls } = params;
  const compare = compareFromParams(params);
  const branding = sanitizeEmbedBranding({ company: name ?? company, nmls });
  return (
    <main aria-label="Mortgage calculator embed" className={`mx-auto w-full px-3 py-4 ${compare ? "max-w-5xl" : "max-w-3xl"}`}>
      <ClientCalculatorPreview source="embed" embed={{ name: branding.company, nmls: branding.nmls }} initialCompare={compare} />
      <p className="mt-3 text-center text-[10px] leading-4 text-slate-500">
        Example estimates only, not a rate quote, loan offer or commitment to lend. Equal Housing Opportunity.
      </p>
      <EmbedAttribution tone="light" text="Powered by YPN USA" />
    </main>
  );
}
