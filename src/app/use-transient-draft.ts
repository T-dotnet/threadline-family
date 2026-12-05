import { useEffect, useRef, useState } from "react";
import { beforeAppNavigation } from "./app-navigation";

// Drafts stay in this page's memory only. They are never written to browser storage.
const drafts = new Map<string, unknown>();
let draftOwner: string | null = null;
let protectsUnload = false;

function protectUnload(event: BeforeUnloadEvent) {
  if (!drafts.size) return;
  event.preventDefault();
  event.returnValue = "";
}

function syncUnloadProtection() {
  if (drafts.size && !protectsUnload) {
    window.addEventListener("beforeunload", protectUnload);
    protectsUnload = true;
  } else if (!drafts.size && protectsUnload) {
    window.removeEventListener("beforeunload", protectUnload);
    protectsUnload = false;
  }
}

/** Retains an inline draft across page changes, scoped to the current account. */
export function useTransientDraft<T>({ ownerId, draftKey, initialValue, isDirty, busy = false, discardMessage }: {
  ownerId: string;
  draftKey: string;
  initialValue: T;
  isDirty(value: T): boolean;
  busy?: boolean;
  discardMessage: string;
}) {
  const identity = `${ownerId}:${draftKey}`;
  const [local, setLocal] = useState(() => ({ identity, value: draftOwner === ownerId && drafts.has(draftKey) ? drafts.get(draftKey) as T : initialValue }));
  const current = useRef({ identity, ownerId, draftKey, initialValue, isDirty, busy, discardMessage });
  current.current = { identity, ownerId, draftKey, initialValue, isDirty, busy, discardMessage };
  const value = local.identity === identity ? local.value : draftOwner === ownerId && drafts.has(draftKey) ? drafts.get(draftKey) as T : initialValue;
  const valueRef = useRef(value);
  valueRef.current = value;

  useEffect(() => {
    if (draftOwner !== ownerId) {
      drafts.clear();
      draftOwner = ownerId;
      syncUnloadProtection();
    }
    setLocal((previous) => previous.identity === identity ? previous : { identity, value: drafts.has(draftKey) ? drafts.get(draftKey) as T : initialValue });
  }, [identity, ownerId, draftKey]);

  useEffect(() => {
    const navigating = (event: Event) => { if (current.current.busy) event.preventDefault(); };
    const unloading = (event: BeforeUnloadEvent) => {
      if (current.current.busy) { event.preventDefault(); event.returnValue = ""; }
    };
    window.addEventListener(beforeAppNavigation, navigating);
    window.addEventListener("beforeunload", unloading);
    return () => {
      window.removeEventListener(beforeAppNavigation, navigating);
      window.removeEventListener("beforeunload", unloading);
    };
  }, []);

  function setValue(next: T) {
    const settings = current.current;
    if (draftOwner !== settings.ownerId) { drafts.clear(); draftOwner = settings.ownerId; }
    if (settings.isDirty(next)) drafts.set(settings.draftKey, next);
    else drafts.delete(settings.draftKey);
    valueRef.current = next;
    setLocal({ identity: settings.identity, value: next });
    syncUnloadProtection();
  }

  function clear() {
    const settings = current.current;
    if (draftOwner === settings.ownerId) drafts.delete(settings.draftKey);
    valueRef.current = settings.initialValue;
    setLocal({ identity: settings.identity, value: settings.initialValue });
    syncUnloadProtection();
  }

  function requestDiscard(onDiscard?: () => void) {
    const settings = current.current;
    if (settings.busy || (settings.isDirty(valueRef.current) && !window.confirm(settings.discardMessage))) return false;
    clear();
    onDiscard?.();
    return true;
  }

  return { value, setValue, clear, requestDiscard, dirty: isDirty(value) };
}
