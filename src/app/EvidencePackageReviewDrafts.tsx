import { createContext, useContext, useMemo, useSyncExternalStore, type ReactNode } from "react";
import type { StoredEvidenceImport } from "../domain/model";
import { useDemo } from "./use-demo";

type Feedback = { text: string; failed: boolean };
type Draft = { notes: Record<string, string>; pendingId: string | null; feedback: Record<string, Feedback> };
type UpdateDraft = (current: Draft) => Draft;
const emptyDraft: Draft = { notes: {}, pendingId: null, feedback: {} };

function createDraftStore() {
  const drafts = new Map<string, Draft>();
  const listeners = new Set<() => void>();
  const read = (key: string) => drafts.get(key) ?? emptyDraft;
  function update(key: string, action: UpdateDraft) {
    drafts.set(key, action(read(key)));
    listeners.forEach((listener) => listener());
  }
  return {
    read,
    update,
    subscribe(listener: () => void) { listeners.add(listener); return () => { listeners.delete(listener); }; },
    begin(key: string, entryId: string) {
      if (read(key).pendingId !== null) return false;
      update(key, (current) => ({ ...current, pendingId: entryId }));
      return true;
    },
  };
}

type DraftStore = ReturnType<typeof createDraftStore>;
const DraftContext = createContext<{ scope: string; store: DraftStore } | null>(null);
const reviewerScope = (patientId: string, userId?: string, role?: string) => JSON.stringify([patientId, userId ?? null, role ?? null]);

/** Panel-lifetime state survives filtering, and is discarded when patient or reviewer changes. */
export function EvidencePackageReviewDrafts({ patientId, children }: { patientId: string; children: ReactNode }) {
  const { user } = useDemo();
  const scope = reviewerScope(patientId, user?.id, user?.role);
  const value = useMemo(() => ({ scope, store: createDraftStore() }), [scope]);
  return <DraftContext.Provider value={value}>{children}</DraftContext.Provider>;
}

export function useEvidencePackageReviewDraft(item: StoredEvidenceImport, patientId: string, userId?: string, role?: string) {
  const shared = useContext(DraftContext);
  const scope = reviewerScope(patientId, userId, role);
  const local = useMemo(createDraftStore, [scope]);
  const store = shared?.scope === scope ? shared.store : local;
  const key = JSON.stringify([scope, item.id ?? null, item.packageId, item.sourceSystem, item.sourceRecordId, item.sourceVersion]);
  const draft = useSyncExternalStore(store.subscribe, () => store.read(key), () => store.read(key));
  return {
    draft,
    update: (action: UpdateDraft) => store.update(key, action),
    begin: (entryId: string) => store.begin(key, entryId),
  };
}
