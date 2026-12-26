import type { Metadata } from "next";
import type { ReactNode } from "react";

export const metadata: Metadata = {
  title: "Central Valley housing monitor (embed)",
  description: "Iframe-friendly data widget from YPN USA, built on public government data.",
  robots: { index: false, follow: false },
};

export default function EmbedDataLayout({ children }: { children: ReactNode }) {
  return <div className="ypn-light min-h-0 bg-white text-slate-900 antialiased">{children}</div>;
}
