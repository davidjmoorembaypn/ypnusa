"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { SiteBannerRecord } from "@/lib/types";

const TONE: Record<SiteBannerRecord["kind"], string> = {
  notice: "bg-slate-900 text-white",
  promo: "bg-violet-800 text-white",
  maintenance: "bg-amber-300 text-slate-950",
};

/** Widgets shown inside other people's sites, and the owner's own panel, never carry the banner. */
const HIDDEN = /^\/(embed|admin)(\/|$)/;

/** The site-wide message the owner sets at /admin/site. Server-rendered with the page. */
export function SiteBanner({ banner }: { banner: SiteBannerRecord | null }) {
  const pathname = usePathname();
  if (!banner || HIDDEN.test(pathname)) return null;
  return (
    <aside aria-label="Site announcement" className={`px-4 py-2.5 text-center text-sm font-semibold ${TONE[banner.kind]}`}>
      {banner.text}{" "}
      {banner.linkHref ? (
        banner.linkHref.startsWith("/") ? (
          <Link href={banner.linkHref} className="underline underline-offset-4">
            {banner.linkLabel}
          </Link>
        ) : (
          <a href={banner.linkHref} rel="noopener noreferrer" className="underline underline-offset-4">
            {banner.linkLabel}
          </a>
        )
      ) : null}
    </aside>
  );
}
