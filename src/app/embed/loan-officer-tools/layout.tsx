import type { Metadata } from "next";
import type { ReactNode } from "react";

export const metadata: Metadata = {
  title: "Free official tools for loan officers (embed)",
  description: "Iframe-friendly list of free official tools for mortgage loan officers.",
  robots: { index: false, follow: false },
};

export default function EmbedToolsLayout({ children }: { children: ReactNode }) {
  return <div className="ypn-light min-h-0 bg-white text-slate-900 antialiased">{children}</div>;
}
