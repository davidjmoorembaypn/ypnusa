"use client";

import { createContext, useContext, useState, type ReactNode } from "react";
import type { SeatResult } from "@/lib/zip-seat";

/**
 * The last ZIP code check on this page, shared by the checker, the map and the share card. It holds
 * only what the ledger answered during this visit, so nothing on the page can show an older status.
 */
const SeatContext = createContext<{ seat: SeatResult | null; setSeat: (seat: SeatResult | null) => void }>({
  seat: null,
  setSeat: () => {},
});

export function SeatProvider({ children }: { children: ReactNode }) {
  const [seat, setSeat] = useState<SeatResult | null>(null);
  return <SeatContext.Provider value={{ seat, setSeat }}>{children}</SeatContext.Provider>;
}

export function useSeat() {
  return useContext(SeatContext);
}
