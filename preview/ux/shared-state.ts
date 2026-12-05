import { seedElliotFamily } from './elliot-family';
import { useCallback, useEffect, useRef, useState } from 'react';

// Browser-origin scoped: these records never read or replace another preview's data.
export const PREVIEW_STORAGE_KEY = 'threadline-preview-shared-care-v1';
const changedEvent = 'threadline-preview-care-changed';
interface PreviewEnvelope { schemaVersion: 1; revision: number; state: any }
const requiredCollections = ['patients', 'users', 'measurementRequests', 'measurementSessions', 'measurementResults', 'instrumentDefinitions', 'reviewReports'];

export function parsePreviewEnvelope(raw: string | null): PreviewEnvelope | null {
  if (!raw) return null;
  try {
    const value = JSON.parse(raw);
    return value?.schemaVersion === 1 && Number.isSafeInteger(value.revision) && value.revision >= 0
      && value.state && requiredCollections.every(key => Array.isArray(value.state[key]))
      && value.state.patients.some((patient: any) => patient?.id === 'ux-client-anika') ? value : null;
  } catch { return null; }
}

export function readPreviewState(fallback: any) {
  try {
    const saved = parsePreviewEnvelope(window.localStorage.getItem(PREVIEW_STORAGE_KEY));
    if (!saved) return fallback;
    if (seedElliotFamily(saved.state)) {
      try { window.localStorage.setItem(PREVIEW_STORAGE_KEY, JSON.stringify({...saved,revision:saved.revision+1})); } catch { /* Keep the migrated view usable if storage is full. */ }
    }
    return saved.state;
  }
  catch { return fallback; }
}

export function usePreviewState(fixture: () => any) {
  const [state, setReactState] = useState<any>(() => readPreviewState(fixture()));
  const stateRef = useRef(state);
  const currentState = useCallback(() => readPreviewState(stateRef.current), []);
  const refresh = useCallback(() => {
    const saved = currentState();
    stateRef.current = saved;
    setReactState(saved);
  }, [currentState]);
  const setState = useCallback((update: any | ((previous: any) => any)) => {
    // Re-read before every write, so a stale tab preserves the other view's changes.
    const raw = window.localStorage.getItem(PREVIEW_STORAGE_KEY);
    const saved = parsePreviewEnvelope(raw);
    if (raw && !saved) throw new Error('The saved preview could not be read. Your existing records have been retained.');
    const next = typeof update === 'function' ? update(saved?.state ?? stateRef.current) : update;
    const envelope: PreviewEnvelope = { schemaVersion: 1, revision: (saved?.revision ?? 0) + 1, state: next };
    // Write before acknowledging success; a full or unavailable store must reject the save.
    window.localStorage.setItem(PREVIEW_STORAGE_KEY, JSON.stringify(envelope));
    stateRef.current = next;
    setReactState(next);
    window.dispatchEvent(new Event(changedEvent));
  }, []);
  useEffect(() => {
    const onStorage = (event: StorageEvent) => {
      if (event.key === PREVIEW_STORAGE_KEY && parsePreviewEnvelope(event.newValue)) refresh();
    };
    window.addEventListener('storage', onStorage);
    window.addEventListener('focus', refresh);
    window.addEventListener(changedEvent, refresh);
    return () => {
      window.removeEventListener('storage', onStorage);
      window.removeEventListener('focus', refresh);
      window.removeEventListener(changedEvent, refresh);
    };
  }, [refresh]);
  return { state, setState, currentState, refresh };
}
