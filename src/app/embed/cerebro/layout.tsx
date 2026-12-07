import type { Metadata } from "next";
import type { ReactNode } from "react";

export const metadata: Metadata = {
  title: "Cerebro (embed)",
  description: "Cerebro AI growth diagnostic in an iframe-friendly surface, embedded from ypnus.com.",
  robots: { index: false, follow: false },
};

/**
 * Iframe-friendly Cerebro surface at https://ypnus.com/embed/cerebro. The old
 * WordPress homepage launcher that pointed at app.ypnus.com is retired (that host
 * has no DNS), and the live homepage does not iframe it. Keep the path stable for
 * any partner page that embeds it.
 */
export default function EmbedCerebroLayout({ children }: { children: ReactNode }) {
  return <div className="min-h-0 bg-[#09081b] text-white antialiased">{children}</div>;
}
