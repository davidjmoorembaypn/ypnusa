import { EmbedAttribution } from "@/components/embed/embed-attribution";
import { ClientCalculatorPreview } from "@/components/homepage/client-calculator-preview";
import { sanitizeEmbedBranding } from "@/lib/embed-branding";

/**
 * The co-branded calculator a loan officer pastes into their own or a Realtor partner's site
 * (snippet from the homepage's "Get My Free Embed Code"). ?name= and ?nmls= come from the
 * embedder's snippet: untrusted, validated by sanitizeEmbedBranding and shown as text only.
 * Framing is allowed for /embed/* in next.config.ts.
 */
export default async function EmbedCalculatorPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { name, company, nmls } = await searchParams;
  const branding = sanitizeEmbedBranding({ company: name ?? company, nmls });
  return (
    <main aria-label="Mortgage calculator embed" className="mx-auto w-full max-w-3xl px-3 py-4">
      <ClientCalculatorPreview source="embed" embed={{ name: branding.company, nmls: branding.nmls }} />
      <p className="mt-3 text-center text-[10px] leading-4 text-slate-500">
        Example estimates only, not a rate quote, loan offer or commitment to lend. Equal Housing Opportunity.
      </p>
      <EmbedAttribution tone="light" text="Powered by YPN USA" />
    </main>
  );
}
