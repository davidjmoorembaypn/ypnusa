import Link from "next/link";
import { EmbedCodeModal } from "@/components/embed/embed-code-modal";
import { ShareLinks } from "@/components/share/share-links";
import { MARKETING_SITE_URL } from "@/lib/site";

/** "Share or embed" block for a data page: share links, a live widget and its copy-paste code. */
export function ShareAndEmbed({
  path,
  shareTitle,
  embed,
}: {
  path: string;
  shareTitle: string;
  embed: { path: string; title: string; height: number; text: string; creditText: string };
}) {
  return (
    <section id="embed" className="scroll-mt-24 border-t border-slate-200 py-12">
      <div className="mx-auto w-full max-w-5xl px-4 sm:px-6">
        <h2 className="text-2xl font-semibold text-[#13254a] lg:text-3xl">Put it on your own site</h2>
        <p className="mt-3 max-w-3xl text-slate-700">{embed.text}</p>
        <iframe
          src={embed.path}
          title={embed.title}
          loading="lazy"
          height={embed.height}
          className="mt-6 w-full max-w-[640px] rounded-2xl border border-slate-200"
        />
        <EmbedCodeModal origin={MARKETING_SITE_URL} path={embed.path} height={embed.height} title={embed.title} creditPath={path} creditText={embed.creditText} />
        <p className="mt-3 max-w-3xl text-sm text-slate-600">
          Free to use. The credit line under the widget is marked nofollow. It tells your readers where the numbers come from. More widgets are on the{" "}
          <Link href="/embed" className="font-semibold text-[#13254a] underline">
            embeddable tools
          </Link>{" "}
          page.
        </p>
        <ShareLinks url={`${MARKETING_SITE_URL}${path}`} title={shareTitle} className="mt-8" />
      </div>
    </section>
  );
}
