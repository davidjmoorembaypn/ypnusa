"use client";

import { createContext, useContext, type ReactNode } from "react";

/**
 * True inside the signed-in loan officer area, where the top menu already shows who is signed
 * in and a Sign out button, so page-level session bars stay hidden instead of doubling up.
 */
const DashboardChromeContext = createContext(false);

export function DashboardChromeProvider({ children }: { children: ReactNode }) {
  return <DashboardChromeContext.Provider value={true}>{children}</DashboardChromeContext.Provider>;
}

export function useInDashboardChrome(): boolean {
  return useContext(DashboardChromeContext);
}
