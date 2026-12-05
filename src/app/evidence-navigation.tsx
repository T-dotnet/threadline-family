import { createContext, useContext, type ReactNode } from "react";

const EvidenceNavigationContext = createContext<(explanationKey: string) => void>(() => undefined);

export function EvidenceNavigationProvider({ onOpen, children }: { onOpen(explanationKey: string): void; children: ReactNode }) {
  return <EvidenceNavigationContext.Provider value={onOpen}>{children}</EvidenceNavigationContext.Provider>;
}

export function useEvidenceNavigation() {
  return useContext(EvidenceNavigationContext);
}
