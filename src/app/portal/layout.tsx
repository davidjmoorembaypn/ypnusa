import type { ReactNode } from "react";
import { OfficerChrome } from "@/components/dashboard-nav/officer-chrome";

/** The shared loan officer menu (src/components/dashboard-nav) on every page in this section. */
export default function OfficerSectionLayout({ children }: { children: ReactNode }) {
  return <OfficerChrome>{children}</OfficerChrome>;
}
