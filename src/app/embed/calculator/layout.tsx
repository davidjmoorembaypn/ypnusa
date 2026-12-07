import type { Metadata } from "next";
import type { ReactNode } from "react";

export const metadata: Metadata = {
  title: "Mortgage payment calculator (embed)",
  description: "Iframe-friendly mortgage payment and buying-power calculator, branded for a loan officer.",
  robots: { index: false, follow: false },
};

export default function EmbedCalculatorLayout({ children }: { children: ReactNode }) {
  return <div className="ypn-light min-h-0 bg-white text-slate-900 antialiased">{children}</div>;
}
